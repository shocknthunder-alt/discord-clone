/**
 * 🔗 Discord bridge (2026-12-07): a Discord bot sits in ONE Discord voice channel and links it with
 * ONE of our voice channels, only while there are people on both sides (the owner turns it on).
 * (2026-12-09) The owner can list several pairs (Discord channel ↔ ours, same Discord server): Discord lets a
 * bot be in only one voice channel per server, so it sits in the pair that has people on both sides and
 * follows them when they move (another pair wanted + this one empty for 3 s = switch).
 *
 *  Discord → us: every Discord speaker becomes a virtual peer "discord:<id>" in the SFU room with its
 *    own audio producer on a mediasoup DirectTransport; Discord's Opus packets are re-wrapped in RTP
 *    as they are (no decoding), so our clients get one tile + own volume per Discord person.
 *  us → Discord: each of our mics is consumed on the same DirectTransport, decoded, mixed every 20 ms,
 *    encoded once and played by the bot. Discord-sourced producers are never mixed back (no echo).
 *
 * Config (which channels, on/off) lives in bridge.json next to the server; the bot token in the env
 * (DISCORD_BOT_TOKEN), never in the repo.
 */
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import type { Server as IOServer } from "socket.io";
import type * as mediasoup from "mediasoup";
import { Client, Events, GatewayIntentBits } from "discord.js";
import {
  AudioPlayerStatus,
  EndBehaviorType,
  NoSubscriberBehavior,
  StreamType,
  VoiceConnectionStatus,
  createAudioPlayer,
  createAudioResource,
  entersState,
  joinVoiceChannel,
  type AudioPlayer,
  type AudioReceiveStream,
  type VoiceConnection,
} from "@discordjs/voice";
import opusPkg from "@discordjs/opus";
import { env } from "./env.js";
import { getOrCreateRoom, getRoom, removeRoomIfEmpty, type Room } from "./room.js";

const { OpusEncoder } = opusPkg as unknown as { OpusEncoder: new (rate: number, ch: number) => { encode(b: Buffer): Buffer; decode(b: Buffer): Buffer } };

export interface BridgePair {
  voiceChannelId: string;
  discordChannelId: string;
}
export interface BridgeConfig {
  enabled: boolean;
  serverId: string;
  /** = pairs[0] (older settings pages read these) */
  voiceChannelId: string;
  guildId: string;
  discordChannelId: string;
  /** all pairs (2026-12-09); missing = only the one above */
  pairs?: BridgePair[];
}
export interface BridgePairStatus extends BridgePair {
  discordChannelName: string | null;
  discordPeople: string[];
  ourCount: number;
  active: boolean;
}

export function pairsOf(c: BridgeConfig | null): BridgePair[] {
  if (!c) return [];
  if (c.pairs?.length) return c.pairs;
  return [{ voiceChannelId: c.voiceChannelId, discordChannelId: c.discordChannelId }];
}

export interface BridgeStatus {
  botReady: boolean;
  botName: string | null;
  inviteUrl: string | null;
  config: BridgeConfig | null;
  guildOk: boolean;
  discordChannelName: string | null;
  discordPeople: string[];
  ourCount: number;
  active: boolean;
  error: string | null;
  pairs: BridgePairStatus[];
}

const CONFIG_FILE = process.env.BRIDGE_FILE || path.resolve(process.cwd(), "bridge.json");
const PT = 100;
const FRAME_BYTES = 960 * 2 * 2; // 20 ms, 48 kHz, stereo, s16
/** Discord: View Channel + Connect + Speak */
const INVITE_PERMS = 1024 + 1048576 + 2097152;
const PREFIX = "discord:";
const BRIDGE_SOCKET = "discord-bridge";

let io: IOServer | null = null;
let client: Client | null = null;
let cfg: BridgeConfig | null = null;
let lastError: string | null = null;

interface DiscordPeer {
  userId: string;
  name: string;
  producer: mediasoup.types.Producer;
  stream: AudioReceiveStream | Readable;
  ssrc: number;
  seq: number;
  ts: number;
  lastAt: number;
}
interface OurMic {
  consumer: mediasoup.types.Consumer;
  decoder: InstanceType<typeof OpusEncoder>;
  fifo: Buffer[];
  bytes: number;
  primed: boolean;
}
interface Active {
  pair: BridgePair;
  conn: VoiceConnection | null;
  player: AudioPlayer | null;
  out: Readable;
  encoder: InstanceType<typeof OpusEncoder>;
  room: Room;
  transport: mediasoup.types.DirectTransport;
  discord: Map<string, DiscordPeer>;
  pendingDiscord: Set<string>;
  mics: Map<string, OurMic>;
  timer: NodeJS.Timeout | null;
  idle: number;
  paused: boolean;
  stopped: boolean;
}
let active: Active | null = null;
/** e2e only (BRIDGE_FAKE=1): a pretend Discord person playing a tone; what we would send to Discord is only counted */
const FAKE = process.env.BRIDGE_FAKE === "1";
let fakeOut = { frames: 0, loud: 0 };
let starting = false;
let lastWanted = 0;

function loadConfig() {
  try {
    cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8")) as BridgeConfig;
  } catch {
    cfg = null;
  }
}

export function bridgeConfigured() {
  return !!env.DISCORD_BOT_TOKEN;
}

export function initDiscordBridge(server: IOServer) {
  io = server;
  loadConfig();
  if (FAKE) {
    console.log("[bridge] FAKE mode (tests)");
    setInterval(() => void evaluate(), 500);
    return;
  }
  if (!env.DISCORD_BOT_TOKEN) {
    console.log("[bridge] no DISCORD_BOT_TOKEN — Discord bridge off");
    return;
  }
  client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates] });
  client.on(Events.ClientReady, (c) => {
    console.log(`[bridge] bot ready as ${c.user.tag}`);
    lastError = null;
    void evaluate();
  });
  client.on(Events.VoiceStateUpdate, () => void evaluate());
  client.on(Events.Error, (e) => {
    lastError = String(e?.message ?? e);
    console.error("[bridge] client error", e);
  });
  client.login(env.DISCORD_BOT_TOKEN).catch((e) => {
    lastError = `Ботът не влезе в Discord: ${String(e?.message ?? e)}`;
    console.error("[bridge] login failed", e);
  });
  setInterval(() => void evaluate(), 3000);
}

/** Someone joined / left one of our rooms, or produced a mic: re-check soon. */
export function bridgeKick() {
  setTimeout(() => void evaluate(), 200);
}

export function bridgeOnProducer(room: Room, userId: string, producer: mediasoup.types.Producer) {
  if (!active || active.room !== room || userId.startsWith(PREFIX)) return;
  if ((producer.appData as { type?: string }).type !== "mic") return;
  void consumeMic(active, producer);
}

/** e2e: which Discord channel the pretend person is in (default = the first pair's) */
let fakeIn: string | null = null;
export function bridgeFakeMove(discordChannelId: string | null) {
  fakeIn = discordChannelId;
  bridgeKick();
}

function discordIds(discordChannelId: string): string[] {
  if (FAKE) return cfg && discordChannelId === (fakeIn ?? pairsOf(cfg)[0]?.discordChannelId) ? ["123456789"] : [];
  if (!client?.isReady() || !cfg) return [];
  const guild = client.guilds.cache.get(cfg.guildId);
  if (!guild) return [];
  const ids: string[] = [];
  for (const vs of guild.voiceStates.cache.values()) {
    if (vs.channelId !== discordChannelId || vs.id === client.user.id) continue;
    if (vs.member?.user.bot) continue;
    ids.push(vs.id);
  }
  return ids;
}

function ourCount(voiceChannelId: string): number {
  if (!cfg) return 0;
  const room = getRoom(voiceChannelId);
  if (!room) return 0;
  let n = 0;
  for (const id of room.peers.keys()) if (!id.startsWith(PREFIX)) n++;
  return n;
}

let evaluating = false;
async function evaluate() {
  if (evaluating) return;
  evaluating = true;
  try {
    const on = !!cfg?.enabled && (FAKE || !!client?.isReady());
    // pairs with people on both sides, the fullest first
    const wanted = on
      ? pairsOf(cfg)
          .map((p) => ({ p, n: ourCount(p.voiceChannelId) + discordIds(p.discordChannelId).length, ok: ourCount(p.voiceChannelId) > 0 && discordIds(p.discordChannelId).length > 0 }))
          .filter((x) => x.ok)
          .sort((a, b) => b.n - a.n)
          .map((x) => x.p)
      : [];
    const same = (a: BridgePair, b: BridgePair) => a.discordChannelId === b.discordChannelId && a.voiceChannelId === b.voiceChannelId;
    const curWanted = !!active && wanted.some((p) => same(p, active!.pair));
    if (curWanted) lastWanted = Date.now();
    if (!active && !starting && wanted[0]) {
      lastWanted = Date.now();
      await start(wanted[0]);
    } else if (active && !curWanted && wanted.length && Date.now() - lastWanted > 3000) stop("people moved to another pair");
    else if (active && !curWanted && Date.now() - lastWanted > 12_000) stop("nobody on one side");
    else if (active) await syncDiscord(active);
  } catch (e) {
    lastError = String((e as Error)?.message ?? e);
    console.error("[bridge] evaluate", e);
  } finally {
    evaluating = false;
  }
}

async function start(pair: BridgePair) {
  if (FAKE && cfg) return startFake(pair);
  if (!client?.isReady() || !cfg) return;
  const guild = client.guilds.cache.get(cfg.guildId);
  if (!guild) {
    lastError = "Ботът не е в този Discord сървър — покани го с линка.";
    return;
  }
  starting = true;
  try {
    console.log(`[bridge] starting ${pair.discordChannelId} ↔ ${pair.voiceChannelId}`);
    const conn = joinVoiceChannel({
      channelId: pair.discordChannelId,
      guildId: cfg.guildId,
      adapterCreator: guild.voiceAdapterCreator,
      selfDeaf: false,
      selfMute: false,
    });
    try {
      await entersState(conn, VoiceConnectionStatus.Ready, 20_000);
    } catch (e) {
      conn.destroy();
      throw new Error(`Не успях да вляза в Discord канала (права Connect/Speak?): ${String((e as Error)?.message ?? e)}`);
    }
    const room = await getOrCreateRoom(pair.voiceChannelId);
    const transport = await room.router.createDirectTransport();
    const player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Play, maxMissedFrames: Infinity } });
    const out = new Readable({ objectMode: true, read() {} });
    player.play(createAudioResource(out, { inputType: StreamType.Opus }));
    conn.subscribe(player);
    const a: Active = {
      pair,
      conn,
      player,
      out,
      encoder: new OpusEncoder(48000, 2),
      room,
      transport,
      discord: new Map(),
      pendingDiscord: new Set(),
      mics: new Map(),
      timer: null,
      idle: 0,
      paused: false,
      stopped: false,
    };
    active = a;
    player.on("error", (e) => console.error("[bridge] player", e.message));
    conn.on(VoiceConnectionStatus.Disconnected, async () => {
      try {
        await Promise.race([entersState(conn, VoiceConnectionStatus.Signalling, 5000), entersState(conn, VoiceConnectionStatus.Connecting, 5000)]);
      } catch {
        if (active === a) stop("discord voice disconnected");
      }
    });
    conn.on(VoiceConnectionStatus.Destroyed, () => {
      if (active === a) stop("discord voice destroyed");
    });
    // our mics
    for (const peer of room.peers.values()) {
      if (peer.userId.startsWith(PREFIX)) continue;
      for (const p of peer.producers.values()) if ((p.appData as { type?: string }).type === "mic") await consumeMic(a, p);
    }
    await syncDiscord(a);
    startMixer(a);
    lastError = null;
    console.log("[bridge] live");
  } catch (e) {
    lastError = String((e as Error)?.message ?? e);
    console.error("[bridge] start failed", e);
    if (active) stop("start failed");
  } finally {
    starting = false;
  }
}

function stop(reason: string) {
  const a = active;
  if (!a) return;
  console.log(`[bridge] stopping (${reason})`);
  active = null;
  a.stopped = true;
  if (a.timer) clearTimeout(a.timer);
  for (const id of [...a.discord.keys()]) removeDiscordPeer(a, id);
  for (const m of a.mics.values()) m.consumer.close();
  a.mics.clear();
  a.transport.close();
  a.out.push(null);
  a.player?.stop(true);
  if (a.conn && a.conn.state.status !== VoiceConnectionStatus.Destroyed) a.conn.destroy();
  removeRoomIfEmpty(a.room.id);
}

/* ───────── Discord → us ───────── */

async function syncDiscord(a: Active) {
  const ids = new Set(discordIds(a.pair.discordChannelId));
  for (const id of [...a.discord.keys()]) if (!ids.has(id)) removeDiscordPeer(a, id);
  for (const id of ids) if (!a.discord.has(id) && !a.pendingDiscord.has(id)) await addDiscordPeer(a, id);
}

async function addDiscordPeer(a: Active, id: string) {
  if ((!client && !FAKE) || !cfg) return;
  a.pendingDiscord.add(id);
  try {
    const guild = client?.guilds.cache.get(cfg.guildId);
    const member = FAKE ? null : (guild?.members.cache.get(id) ?? (await guild?.members.fetch(id).catch(() => null)));
    if (a.stopped) return;
    const name = (member?.displayName ?? member?.user.username ?? (FAKE ? "Тест Иван" : "Discord")).slice(0, 40);
    const avatar = member?.displayAvatarURL({ size: 64, extension: "png" }) ?? null;
    const userId = PREFIX + id;
    const peer = a.room.getOrCreatePeer(userId, BRIDGE_SOCKET);
    const ssrc = (Math.random() * 0xffffffff) >>> 0;
    const producer = await a.transport.produce({
      kind: "audio",
      rtpParameters: {
        codecs: [{ mimeType: "audio/opus", payloadType: PT, clockRate: 48000, channels: 2, parameters: { useinbandfec: 1, "sprop-stereo": 1 }, rtcpFeedback: [] }],
        encodings: [{ ssrc }],
      },
      appData: { type: "mic", userId, bridge: "discord", name, avatar },
    });
    peer.producers.set(producer.id, producer);
    const stream = a.conn ? a.conn.receiver.subscribe(id, { end: { behavior: EndBehaviorType.Manual } }) : fakeTone();
    const dp: DiscordPeer = { userId, name, producer, stream, ssrc, seq: (Math.random() * 65535) | 0, ts: (Math.random() * 0xffffffff) >>> 0, lastAt: 0 };
    stream.on("data", (pkt: Buffer) => sendRtp(dp, pkt));
    stream.on("error", () => {});
    a.discord.set(id, dp);
    io?.to(`sfu:${a.room.id}`).emit("sfu:new-producer", { producerId: producer.id, userId, kind: "audio", appData: producer.appData });
    console.log(`[bridge] + discord ${name}`);
  } catch (e) {
    console.error("[bridge] add discord peer", e);
  } finally {
    a.pendingDiscord.delete(id);
  }
}

function sendRtp(dp: DiscordPeer, opus: Buffer) {
  if (dp.producer.closed) return;
  const now = performance.now();
  const gap = dp.lastAt ? now - dp.lastAt : 0;
  // a pause in speech: move the clock on by the real time, so the browser's jitter buffer stays sane
  dp.ts = (dp.ts + (gap > 60 ? Math.round(gap / 20) * 960 : 960)) >>> 0;
  dp.seq = (dp.seq + 1) & 0xffff;
  dp.lastAt = now;
  const h = Buffer.alloc(12);
  h[0] = 0x80;
  h[1] = PT | (gap > 60 || gap === 0 ? 0x80 : 0);
  h.writeUInt16BE(dp.seq, 2);
  h.writeUInt32BE(dp.ts, 4);
  h.writeUInt32BE(dp.ssrc, 8);
  try {
    dp.producer.send(Buffer.concat([h, opus]));
  } catch {
    /* closed meanwhile */
  }
}

function removeDiscordPeer(a: Active, id: string) {
  const dp = a.discord.get(id);
  if (!dp) return;
  a.discord.delete(id);
  dp.stream.destroy();
  const producerId = dp.producer.id;
  dp.producer.close();
  a.room.closePeer(dp.userId, BRIDGE_SOCKET);
  io?.to(`sfu:${a.room.id}`).emit("sfu:producer-closed", { producerId });
  io?.to(`sfu:${a.room.id}`).emit("sfu:peer-left", { userId: dp.userId });
  console.log(`[bridge] - discord ${dp.name}`);
}

/* ───────── us → Discord ───────── */

function rtpPayload(b: Buffer): Buffer | null {
  if (b.length < 12) return null;
  const cc = b[0]! & 0x0f;
  let off = 12 + cc * 4;
  if (b[0]! & 0x10) {
    if (b.length < off + 4) return null;
    off += 4 + b.readUInt16BE(off + 2) * 4;
  }
  let end = b.length;
  if (b[0]! & 0x20) end -= b[end - 1]!;
  return end > off ? b.subarray(off, end) : null;
}

async function consumeMic(a: Active, producer: mediasoup.types.Producer) {
  if (a.mics.has(producer.id) || a.stopped) return;
  try {
    const consumer = await a.transport.consume({ producerId: producer.id, rtpCapabilities: a.room.router.rtpCapabilities });
    const mic: OurMic = { consumer, decoder: new OpusEncoder(48000, 2), fifo: [], bytes: 0, primed: false };
    a.mics.set(producer.id, mic);
    consumer.on("rtp", (pkt: Buffer) => {
      const payload = rtpPayload(pkt);
      if (!payload || payload.length < 3) return;
      try {
        const pcm = mic.decoder.decode(payload);
        mic.fifo.push(pcm);
        mic.bytes += pcm.length;
      } catch {
        /* a broken packet */
      }
    });
    const drop = () => a.mics.delete(producer.id);
    consumer.on("producerclose", drop);
    consumer.on("transportclose", drop);
  } catch (e) {
    console.error("[bridge] consume mic", e);
  }
}

/** pull exactly one 20 ms frame out of a mic's FIFO */
function takeFrame(m: OurMic): Buffer | null {
  // keep the delay low: more than 120 ms waiting = drop the oldest
  while (m.bytes > FRAME_BYTES * 6) {
    const old = m.fifo.shift()!;
    m.bytes -= old.length;
  }
  if (!m.primed) {
    if (m.bytes < FRAME_BYTES * 2) return null;
    m.primed = true;
  }
  if (m.bytes < FRAME_BYTES) {
    m.primed = false;
    return null;
  }
  const out = Buffer.alloc(FRAME_BYTES);
  let o = 0;
  while (o < FRAME_BYTES) {
    const head = m.fifo[0]!;
    const n = Math.min(head.length, FRAME_BYTES - o);
    head.copy(out, o, 0, n);
    o += n;
    if (n === head.length) m.fifo.shift();
    else m.fifo[0] = head.subarray(n);
  }
  m.bytes -= FRAME_BYTES;
  return out;
}

function startMixer(a: Active) {
  let next = performance.now();
  const mix = new Int32Array(FRAME_BYTES / 2);
  const tick = () => {
    if (a.stopped) return;
    next += 20;
    const frames: Buffer[] = [];
    for (const m of a.mics.values()) {
      const f = takeFrame(m);
      if (f) frames.push(f);
    }
    if (frames.length) {
      mix.fill(0);
      for (const f of frames) for (let i = 0; i < mix.length; i++) mix[i]! += f.readInt16LE(i * 2);
      const pcm = Buffer.alloc(FRAME_BYTES);
      for (let i = 0; i < mix.length; i++) pcm.writeInt16LE(Math.max(-32768, Math.min(32767, mix[i]!)), i * 2);
      a.idle = 0;
      if (a.paused) {
        a.player?.unpause();
        a.paused = false;
      }
      const enc = a.encoder.encode(pcm);
      if (!a.player) {
        fakeOut.frames++;
        let peak = 0;
        for (let i = 0; i < mix.length; i += 7) peak = Math.max(peak, Math.abs(mix[i]!));
        if (peak > 1500) fakeOut.loud++;
      } else if (a.out.readableLength < 5) a.out.push(enc);
    } else if (++a.idle > 15 && !a.paused && a.player?.state.status === AudioPlayerStatus.Playing) {
      // nobody of ours sends anything: stop "speaking" in Discord (no green ring all the time)
      a.player.pause(true);
      a.paused = true;
    }
    a.timer = setTimeout(tick, Math.max(0, next - performance.now()));
  };
  a.timer = setTimeout(tick, 20);
}

/* ───────── e2e fake ───────── */

async function startFake(pair: BridgePair) {
  starting = true;
  try {
    const room = await getOrCreateRoom(pair.voiceChannelId);
    const transport = await room.router.createDirectTransport();
    const a: Active = {
      pair,
      conn: null,
      player: null,
      out: new Readable({ objectMode: true, read() {} }),
      encoder: new OpusEncoder(48000, 2),
      room,
      transport,
      discord: new Map(),
      pendingDiscord: new Set(),
      mics: new Map(),
      timer: null,
      idle: 0,
      paused: false,
      stopped: false,
    };
    active = a;
    for (const peer of room.peers.values()) {
      if (peer.userId.startsWith(PREFIX)) continue;
      for (const p of peer.producers.values()) if ((p.appData as { type?: string }).type === "mic") await consumeMic(a, p);
    }
    await syncDiscord(a);
    startMixer(a);
    console.log("[bridge] FAKE live");
  } finally {
    starting = false;
  }
}

/** 440 Hz, Opus packets every 20 ms — like a Discord receive stream */
function fakeTone(): Readable {
  const enc = new OpusEncoder(48000, 2);
  let n = 0;
  const r = new Readable({ objectMode: true, read() {} });
  const t = setInterval(() => {
    const pcm = Buffer.alloc(FRAME_BYTES);
    for (let i = 0; i < 960; i++, n++) {
      const v = Math.round(8000 * Math.sin((2 * Math.PI * 440 * n) / 48000));
      pcm.writeInt16LE(v, i * 4);
      pcm.writeInt16LE(v, i * 4 + 2);
    }
    r.push(enc.encode(pcm));
  }, 20);
  r.on("close", () => clearInterval(t));
  return r;
}

export function bridgeFakeOut() {
  return { ...fakeOut, active: !!active, mics: active?.mics.size ?? 0, pair: active?.pair ?? null };
}

/* ───────── owner settings ───────── */

export function parseDiscordLink(s: string): { guildId: string; channelId: string } | null {
  const m = /discord(?:app)?\.com\/channels\/(\d{5,25})\/(\d{5,25})/.exec(s.trim());
  return m ? { guildId: m[1]!, channelId: m[2]! } : null;
}

export function setBridgeConfig(next: BridgeConfig | null) {
  cfg = next;
  if (next) fs.writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2));
  else fs.rmSync(CONFIG_FILE, { force: true });
  // keep a running bridge whose pair is still listed
  const cur = active?.pair;
  const kept = !!next?.enabled && !!cur && pairsOf(next).some((p) => p.discordChannelId === cur.discordChannelId && p.voiceChannelId === cur.voiceChannelId);
  if (active && !kept) stop("config changed");
  bridgeKick();
}

export function bridgeStatus(): BridgeStatus {
  const ready = !!client?.isReady();
  const guild = ready && cfg ? client!.guilds.cache.get(cfg.guildId) : undefined;
  const pairs: BridgePairStatus[] = pairsOf(cfg).map((p) => ({
    ...p,
    discordChannelName: guild?.channels.cache.get(p.discordChannelId)?.name ?? null,
    discordPeople: discordIds(p.discordChannelId).map((id) => guild?.members.cache.get(id)?.displayName ?? id),
    ourCount: ourCount(p.voiceChannelId),
    active: !!active && active.pair.discordChannelId === p.discordChannelId && active.pair.voiceChannelId === p.voiceChannelId,
  }));
  // the old single-pair fields: the running pair, else the first
  const main = pairs.find((p) => p.active) ?? pairs[0];
  const ch = main ? { name: main.discordChannelName } : undefined;
  const people = main?.discordPeople ?? [];
  return {
    botReady: ready,
    botName: ready ? client!.user!.tag : null,
    inviteUrl: ready ? `https://discord.com/oauth2/authorize?client_id=${client!.user!.id}&scope=bot&permissions=${INVITE_PERMS}` : null,
    config: cfg,
    guildOk: !!guild,
    discordChannelName: ch?.name ?? null,
    discordPeople: people,
    ourCount: main?.ourCount ?? 0,
    active: !!active,
    error: !env.DISCORD_BOT_TOKEN ? "На гласовия сървър няма DISCORD_BOT_TOKEN." : lastError,
    pairs,
  };
}
