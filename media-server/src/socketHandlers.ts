import type { Server as IOServer, Socket } from "socket.io";
import type * as mediasoup from "mediasoup";
import { getOrCreateRoom, getRoom, removeRoomIfEmpty } from "./room.js";
import { bridgeKick, bridgeOnProducer, bridgeStatus, parseDiscordLink, setBridgeConfig } from "./discordBridge.js";
import { env } from "./env.js";

/** the server (from the main API, with the caller's own token) — only when the caller owns it */
async function ownedServer(serverId: string, userId: string, token: string): Promise<{ voiceChannels: { id: string; name: string }[] } | null> {
  try {
    const r = await fetch(`${env.API_URL}/api/servers/${encodeURIComponent(serverId)}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!r.ok) return null;
    const { server } = (await r.json()) as { server: { ownerId: string; voiceChannels: { id: string; name: string }[] } };
    return server.ownerId === userId ? server : null;
  } catch {
    return null;
  }
}

function roomName(roomId: string) {
  return `sfu:${roomId}`;
}

interface SocketRoomState {
  roomId: string;
  userId: string;
}

// Socket.IO instance id -> which SFU room it's in, so disconnect cleanup doesn't need the
// client to tell us (it may not get the chance on a dropped connection).
const socketRooms = new Map<string, SocketRoomState>();

export function registerMediaSocket(io: IOServer, socket: Socket) {
  const userId: string = socket.data.userId;

  socket.on("sfu:join", async ({ roomId }: { roomId: string }, ack: (res: unknown) => void) => {
    try {
      const room = await getOrCreateRoom(roomId);
      room.getOrCreatePeer(userId, socket.id);
      socketRooms.set(socket.id, { roomId, userId });
      await socket.join(roomName(roomId));

      ack({
        rtpCapabilities: room.router.rtpCapabilities,
        producers: room.listProducers(userId),
      });
      bridgeKick();
    } catch (err) {
      console.error("sfu:join failed", err);
      ack({ error: "join-failed" });
    }
  });

  socket.on(
    "sfu:create-transport",
    async ({ roomId }: { roomId: string }, ack: (res: unknown) => void) => {
      try {
        const room = getRoom(roomId);
        const peer = room?.peers.get(userId);
        if (!room || !peer) return ack({ error: "no-room" });

        const transport = await room.createWebRtcTransport(peer);
        ack({
          id: transport.id,
          iceParameters: transport.iceParameters,
          iceCandidates: transport.iceCandidates,
          dtlsParameters: transport.dtlsParameters,
        });
      } catch (err) {
        console.error("sfu:create-transport failed", err);
        ack({ error: "create-transport-failed" });
      }
    },
  );

  socket.on(
    "sfu:connect-transport",
    async (
      { roomId, transportId, dtlsParameters }: { roomId: string; transportId: string; dtlsParameters: mediasoup.types.DtlsParameters },
      ack: (res: unknown) => void,
    ) => {
      try {
        const peer = getRoom(roomId)?.peers.get(userId);
        const transport = peer?.transports.get(transportId);
        if (!transport) return ack({ error: "no-transport" });
        await transport.connect({ dtlsParameters });
        ack({ ok: true });
      } catch (err) {
        console.error("sfu:connect-transport failed", err);
        ack({ error: "connect-transport-failed" });
      }
    },
  );

  socket.on(
    "sfu:produce",
    async (
      {
        roomId,
        transportId,
        kind,
        rtpParameters,
        appData,
      }: {
        roomId: string;
        transportId: string;
        kind: mediasoup.types.MediaKind;
        rtpParameters: mediasoup.types.RtpParameters;
        appData: Record<string, unknown>;
      },
      ack: (res: unknown) => void,
    ) => {
      try {
        const room = getRoom(roomId);
        const peer = room?.peers.get(userId);
        const transport = peer?.transports.get(transportId);
        if (!room || !peer || !transport) return ack({ error: "no-transport" });

        // At most one live producer per (peer, appData.type) — a peer should never have two
        // simultaneous "mic" producers, for instance. Without this, a client re-producing
        // (e.g. after a reconnect that didn't fully tear down the old send transport) left
        // the stale producer alongside the new live one; anyone consuming both ends up with
        // two audio tracks for the same person, one of them dead, in one MediaStream — which
        // is exactly the "they hear me but I can't hear them" pattern this was causing.
        const staleProducerIds: string[] = [];
        for (const existing of peer.producers.values()) {
          if ((existing.appData as Record<string, unknown>).type === appData?.type) {
            staleProducerIds.push(existing.id);
          }
        }
        for (const staleId of staleProducerIds) {
          const stale = peer.producers.get(staleId);
          stale?.close();
          peer.producers.delete(staleId);
          socket.to(roomName(roomId)).emit("sfu:producer-closed", { producerId: staleId });
        }

        const producer = await transport.produce({
          kind,
          rtpParameters,
          appData: { ...appData, userId },
          // Each key-frame request makes the sharer's encoder emit one huge frame and starves the
          // next ones (the mushy picture after a hiccup). Several viewers asking within a second
          // get one key frame, not one each.
          ...(kind === "video" ? { keyFrameRequestDelay: 1000 } : {}),
        });
        peer.producers.set(producer.id, producer);
        bridgeOnProducer(room, userId, producer);

        producer.on("transportclose", () => {
          peer.producers.delete(producer.id);
        });

        socket.to(roomName(roomId)).emit("sfu:new-producer", {
          producerId: producer.id,
          userId,
          kind: producer.kind,
          appData: producer.appData,
        });

        ack({ id: producer.id });
      } catch (err) {
        console.error("sfu:produce failed", err);
        ack({ error: "produce-failed" });
      }
    },
  );

  socket.on(
    "sfu:consume",
    async (
      {
        roomId,
        transportId,
        producerId,
        rtpCapabilities,
      }: {
        roomId: string;
        transportId: string;
        producerId: string;
        rtpCapabilities: mediasoup.types.RtpCapabilities;
      },
      ack: (res: unknown) => void,
    ) => {
      try {
        const room = getRoom(roomId);
        const peer = room?.peers.get(userId);
        const transport = peer?.transports.get(transportId);
        if (!room || !peer || !transport) return ack({ error: "no-transport" });

        if (!room.router.canConsume({ producerId, rtpCapabilities })) {
          return ack({ error: "cannot-consume" });
        }

        // Starts paused: the client needs the consumer's track wired up to a <video>/<audio>
        // element before resuming, or the first frames/packets arrive into nothing.
        const consumer = await transport.consume({ producerId, rtpCapabilities, paused: true });
        peer.consumers.set(consumer.id, consumer);

        // Without this, a simulcast consumer (screen share) starts at mediasoup's default —
        // the LOWEST spatial layer, climbing only as its own bandwidth estimate allows, which
        // can take a while and stayed low for a while in practice (reported as the stream
        // looking blurry/low-res despite the sharer having picked "High" quality). Explicitly
        // requesting the top layer up front means it opens at full quality and only steps
        // down from there if real congestion forces it to — the direction viewers actually
        // want, rather than ramping up from worst-case.
        if (consumer.type === "simulcast") {
          // Matches the 3-layer simulcast setup screen-share producers always use (see
          // SfuMediaManager.startScreenShare) — index 2 is the top layer. Not derived from
          // consumer.rtpParameters.encodings, which describes the consumer's own single
          // output stream, not how many layers the producer actually offers.
          await consumer.setPreferredLayers({ spatialLayer: 2, temporalLayer: 2 });
        }

        consumer.on("transportclose", () => peer.consumers.delete(consumer.id));
        consumer.on("producerclose", () => {
          peer.consumers.delete(consumer.id);
          socket.emit("sfu:producer-closed", { producerId });
        });

        ack({
          id: consumer.id,
          producerId,
          kind: consumer.kind,
          rtpParameters: consumer.rtpParameters,
        });
      } catch (err) {
        console.error("sfu:consume failed", err);
        ack({ error: "consume-failed" });
      }
    },
  );

  socket.on(
    "sfu:resume-consumer",
    async ({ roomId, consumerId }: { roomId: string; consumerId: string }, ack: (res: unknown) => void) => {
      try {
        const peer = getRoom(roomId)?.peers.get(userId);
        const consumer = peer?.consumers.get(consumerId);
        if (!consumer) return ack({ error: "no-consumer" });
        await consumer.resume();
        ack({ ok: true });
      } catch (err) {
        console.error("sfu:resume-consumer failed", err);
        ack({ error: "resume-failed" });
      }
    },
  );

  // A viewer stopped watching a screen share: stop sending it to them (saves their download and
  // the server's upload — streams are only pulled while someone actually watches).
  socket.on("sfu:close-consumer", ({ roomId, consumerId }: { roomId: string; consumerId: string }) => {
    const peer = getRoom(roomId)?.peers.get(userId);
    const consumer = peer?.consumers.get(consumerId);
    if (!consumer) return;
    consumer.close();
    peer?.consumers.delete(consumerId);
  });

  socket.on(
    "sfu:close-producer",
    ({ roomId, producerId }: { roomId: string; producerId: string }) => {
      const peer = getRoom(roomId)?.peers.get(userId);
      const producer = peer?.producers.get(producerId);
      if (!producer) return;
      producer.close();
      peer?.producers.delete(producerId);
      socket.to(roomName(roomId)).emit("sfu:producer-closed", { producerId });
    },
  );

  // 🔗 Discord bridge settings — the server's owner only
  socket.on("bridge:get", async ({ serverId }: { serverId: string }, ack: (res: unknown) => void) => {
    if (typeof ack !== "function") return;
    if (!(await ownedServer(String(serverId), userId, socket.data.token))) return ack({ error: "Само собственикът." });
    const st = bridgeStatus();
    ack({ status: { ...st, config: st.config?.serverId === serverId ? st.config : null, otherServer: !!st.config && st.config.serverId !== serverId } });
  });
  socket.on(
    "bridge:set",
    async (
      {
        serverId,
        voiceChannelId,
        discordLink,
        enabled,
        clear,
        pairs,
      }: {
        serverId: string;
        voiceChannelId: string;
        discordLink: string;
        enabled: boolean;
        clear?: boolean;
        /** 2026-12-09: several pairs (older pages send only the single one above) */
        pairs?: { voiceChannelId: string; discordLink: string }[];
      },
      ack: (res: unknown) => void,
    ) => {
      if (typeof ack !== "function") return;
      const server = await ownedServer(String(serverId), userId, socket.data.token);
      if (!server) return ack({ error: "Само собственикът." });
      if (clear) {
        setBridgeConfig(null);
        return ack({ status: bridgeStatus() });
      }
      const rows = Array.isArray(pairs) && pairs.length ? pairs.slice(0, 25) : [{ voiceChannelId, discordLink }];
      const out: { voiceChannelId: string; discordChannelId: string }[] = [];
      let guildId: string | null = null;
      for (const [i, r] of rows.entries()) {
        const n = rows.length > 1 ? ` (ред ${i + 1})` : "";
        if (!server.voiceChannels.some((c) => c.id === r?.voiceChannelId)) return ack({ error: `Няма такъв гласов канал${n}.` });
        const link = parseDiscordLink(String(r?.discordLink ?? ""));
        if (!link) return ack({ error: `Постави линка на Discord канала (десен бутон → Copy Link)${n}.` });
        if (guildId && link.guildId !== guildId) return ack({ error: `Всички Discord канали трябва да са от един и същ Discord сървър${n}.` });
        guildId = link.guildId;
        if (out.some((p) => p.discordChannelId === link.channelId)) return ack({ error: `Този Discord канал вече е в списъка${n}.` });
        out.push({ voiceChannelId: r.voiceChannelId, discordChannelId: link.channelId });
      }
      const first = out[0]!;
      setBridgeConfig({ enabled: !!enabled, serverId, voiceChannelId: first.voiceChannelId, guildId: guildId!, discordChannelId: first.discordChannelId, pairs: out });
      ack({ status: bridgeStatus() });
    },
  );

  socket.on("sfu:leave", async () => {
    await leaveCurrentRoom(io, socket);
  });

  socket.on("disconnect", async () => {
    await leaveCurrentRoom(io, socket);
  });
}

async function leaveCurrentRoom(io: IOServer, socket: Socket) {
  const state = socketRooms.get(socket.id);
  if (!state) return;
  socketRooms.delete(socket.id);

  const room = getRoom(state.roomId);
  if (!room) return;

  const closedProducerIds = room.closePeer(state.userId, socket.id);
  // closePeer returns undefined when this socket no longer owns the peer — the user already
  // reconnected (refresh, dropped connection) and a newer socket took over. This stale
  // socket's disconnect lands late, and announcing "peer-left" for that userId anyway made
  // everyone drop the audio/video of someone who had in fact just rejoined, leaving each side
  // stuck in a different "instance" of the call until the next full rejoin.
  if (!closedProducerIds) return;
  for (const producerId of closedProducerIds) {
    io.to(roomName(state.roomId)).emit("sfu:producer-closed", { producerId });
  }
  io.to(roomName(state.roomId)).emit("sfu:peer-left", { userId: state.userId });
  removeRoomIfEmpty(state.roomId);
  bridgeKick();
}
