import { extractYoutubeId, SocketEvents, type MusicState, type VoicePeerInfo } from "@discord-clone/shared";
import { requestDesktopScreenSource } from "../store/screenPickerStore";
import { nativeAppAudioError, nativeVoiceRemovalInfo, startNativeAppAudio, stopNativeAppAudio } from "./appAudio";
import { mixGameAudio, stopGameAudioMix } from "./gameAudioTap";
import { closePopout } from "./streamPopouts";
import { useCallback, useMemo } from "react";
import { connectMediaSocket, disconnectMediaSocket } from "../socket/mediaSocket";
import { getSocket } from "../socket/socket";
import { tr } from "../i18n";
import { getAuthToken, useAuthStore } from "../store/authStore";
import { useMusicStore } from "../store/musicStore";
import { useVoiceStore, type RemoteStreamStats } from "../store/voiceStore";
import {
  getAutoGainControlEnabled,
  getEchoCancellationEnabled,
  getHighpassFilterEnabled,
  getNoiseGateEnabled,
  getAiNoiseSuppressionEnabled,
  getNoiseGateSensitivity,
  getNoiseSuppressionEnabled,
  getPreferredMicDeviceId,
  setPreferredMicDeviceId,
  setAutoGainControlEnabled as persistAutoGainControlEnabled,
  setEchoCancellationEnabled as persistEchoCancellationEnabled,
  setHighpassFilterEnabled as persistHighpassFilterEnabled,
  setNoiseGateEnabled as persistNoiseGateEnabled,
  setAiNoiseSuppressionEnabled as persistAiNoiseSuppressionEnabled,
  setNoiseGateSensitivity as persistNoiseGateSensitivity,
  setNoiseSuppressionEnabled as persistNoiseSuppressionEnabled,
  getVoiceOnlyEnabled,
  setVoiceOnlyEnabled as persistVoiceOnlyEnabled,
  getAutoDenoiseMic,
} from "./devicePrefs";
import { denoiserOf, findDenoiseMic, isDenoiseMicDead, markDenoiseMicDead, watchForDeadMic } from "./denoiseMic";
import { micHealth, startMicProcessing, type MicProcessingHandle } from "./micProcessing";
import { SfuMediaManager } from "./SfuMediaManager";
import { playMuteSound, playSelfJoinSound, playStreamStartSound, playVoiceJoinSound, playVoiceLeaveSound } from "../utils/voiceSounds";
import { unlockMusicAudio } from "../music/musicPlayerEngine";
import { SELF_STREAM_KEY, useWatchStore } from "../store/watchStore";

// Module-level singleton: join/leave/mute/screenshare can be triggered from different
// components (ChannelList, FloatingVoiceHud), all of which must share the same manager
// and live connections rather than each hook instance getting its own.
let activeMediaManager: SfuMediaManager | null = null;
let activeMicProcessing: MicProcessingHandle | null = null;

// Looks up a roster entry by userId to resolve a RemotePeer's socketId — the SFU's own
// callbacks carry userId (the only identifier shared between it and the Render roster;
// the two servers' socket ids are otherwise unrelated), while voiceStore.peers is still
// keyed by the Render voice socketId everywhere else.
function upsertPeerMediaByUserId(userId: string, partial: Record<string, unknown>) {
  for (const peer of useVoiceStore.getState().peers.values()) {
    if (peer.userId !== userId) continue;
    useVoiceStore.getState().upsertPeer({ socketId: peer.socketId, ...partial });
  }
}

/**
 * Media already arriving from the SFU for this person. Needed when someone re-appears in the
 * roster under a NEW socket id (their connection to the main server blipped and they rejoined)
 * while their SFU audio never stopped: the SFU won't announce those streams again, so without
 * this they'd be in the channel but silent for everyone until they refreshed.
 */
function existingMediaFor(userId: string) {
  return activeMediaManager?.mediaFor(userId) ?? {};
}

let lastScreenShareLabel: string | null = null;
/** Who just dropped out of the roster (userId → when, and what we were showing of them). */
const recentlyLeft = new Map<string, { at: number; watching: boolean; bigCam: boolean }>();
let reconnectHandler: (() => void) | null = null;
/** Who is streaming (by userId), so a re-sent "started" (their connection blipped) doesn't ding again. */
const streamingUsers = new Set<string>();

/** The server's roster replaces ours (after a reconnect): drop who's gone, add/refresh the rest. */
function applyPeerSnapshot(peers: VoicePeerInfo[]) {
  const store = useVoiceStore.getState();
  const ids = new Set(peers.map((p) => p.socketId));
  for (const socketId of Array.from(store.peers.keys())) {
    if (!ids.has(socketId) && !socketId.startsWith("discord:")) store.removePeer(socketId);
  }
  for (const peer of peers) {
    if (peer.isScreenSharing && peer.userId) streamingUsers.add(peer.userId);
    store.upsertPeer({
      socketId: peer.socketId,
      userId: peer.userId,
      username: peer.username,
      avatarUrl: peer.avatarUrl,
      isMuted: peer.isMuted,
      isDeafened: peer.isDeafened,
      isScreenSharing: peer.isScreenSharing,
      screenShareLabel: peer.screenShareLabel,
      ...existingMediaFor(peer.userId),
    });
  }
}

// Single source of truth for whether the mic should actually be sending: manual mute
// always wins, otherwise voice-activation mode transmits continuously and push-to-talk
// transmits only while its bound key is held. Called from every place one of those three
// inputs changes (mute toggle, deafen, mode switch, key press/release) instead of each of
// them duplicating this logic.
function applyMicTransmitState() {
  const { localStream, isMuted, micMode, isPushToTalkActive } = useVoiceStore.getState();
  if (!localStream) return;
  const shouldTransmit = !isMuted && (micMode === "voice-activation" || isPushToTalkActive);
  // (2026-12-23) Push-to-talk no longer switches the RAW mic off between presses: the cleaning chain (GTCRN, the
  // "voice only" detector, the gate) then sat on silence and needed a moment to wake up on every press → the first
  // syllable was cut ("choppy" for a friend on PTT). The raw mic follows mute only; PTT pauses the producer (= its
  // processed track is disabled, nothing is sent).
  localStream.getAudioTracks().forEach((t) => (t.enabled = !isMuted));
  activeMediaManager?.setMicEnabled(shouldTransmit);
}

let pttKeydownHandler: ((e: KeyboardEvent) => void) | null = null;
let pttKeyupHandler: ((e: KeyboardEvent) => void) | null = null;
let pttGlobalUnsubscribe: (() => void) | null = null;
let pttMouseDown: ((e: MouseEvent) => void) | null = null;
let pttMouseUp: ((e: MouseEvent) => void) | null = null;

/** Extra mouse buttons as push-to-talk "keys" (same names the desktop app sends). */
function pttMouseCode(button: number): string | null {
  return button === 1 ? "Mouse3" : button === 3 ? "Mouse4" : button === 4 ? "Mouse5" : null;
}

// Shared by the window key events (browser + focused desktop app) and the desktop app's
// system-wide key events (game in the foreground). Duplicates are harmless: both are no-ops
// when the state already matches.
/** Keep sending this long after the key is let go: releasing mid-word cut the last syllable off. */
const PTT_RELEASE_MS = 250;
let pttReleaseTimer: ReturnType<typeof setTimeout> | null = null;
function handlePushToTalkKey(code: string, down: boolean) {
  const { micMode, pushToTalkKey, isPushToTalkActive } = useVoiceStore.getState();
  if (micMode !== "push-to-talk" || !pushToTalkKey || code !== pushToTalkKey) return;
  if (down) {
    if (pttReleaseTimer) clearTimeout(pttReleaseTimer);
    pttReleaseTimer = null;
    if (isPushToTalkActive) return;
    useVoiceStore.getState().setPushToTalkActive(true);
    applyMicTransmitState();
    return;
  }
  if (!isPushToTalkActive || pttReleaseTimer) return;
  pttReleaseTimer = setTimeout(() => {
    pttReleaseTimer = null;
    useVoiceStore.getState().setPushToTalkActive(false);
    applyMicTransmitState();
  }, PTT_RELEASE_MS);
}

function attachPushToTalkListeners() {
  if (pttKeydownHandler) return; // already attached for this call
  pttKeydownHandler = (e: KeyboardEvent) => handlePushToTalkKey(e.code, true);
  pttKeyupHandler = (e: KeyboardEvent) => handlePushToTalkKey(e.code, false);
  window.addEventListener("keydown", pttKeydownHandler);
  window.addEventListener("keyup", pttKeyupHandler);
  pttMouseDown = (e: MouseEvent) => {
    const code = pttMouseCode(e.button);
    if (code && code === useVoiceStore.getState().pushToTalkKey) {
      e.preventDefault();
      handlePushToTalkKey(code, true);
    }
  };
  pttMouseUp = (e: MouseEvent) => {
    const code = pttMouseCode(e.button);
    if (code && code === useVoiceStore.getState().pushToTalkKey) {
      e.preventDefault(); // the Back button would otherwise navigate
      handlePushToTalkKey(code, false);
    }
  };
  window.addEventListener("mousedown", pttMouseDown);
  window.addEventListener("mouseup", pttMouseUp);
  pttGlobalUnsubscribe = window.shmirkaDesktop?.onGlobalKey(handlePushToTalkKey) ?? null;
}

function detachPushToTalkListeners() {
  if (pttKeydownHandler) window.removeEventListener("keydown", pttKeydownHandler);
  if (pttKeyupHandler) window.removeEventListener("keyup", pttKeyupHandler);
  pttGlobalUnsubscribe?.();
  if (pttMouseDown) window.removeEventListener("mousedown", pttMouseDown);
  if (pttMouseUp) window.removeEventListener("mouseup", pttMouseUp);
  pttMouseDown = null;
  pttMouseUp = null;
  pttKeydownHandler = null;
  pttKeyupHandler = null;
  pttGlobalUnsubscribe = null;
}

function micConstraints() {
  return {
    echoCancellation: getEchoCancellationEnabled(),
    noiseSuppression: getNoiseSuppressionEnabled(),
    autoGainControl: getAutoGainControlEnabled(),
    // 48kHz mono is the Opus "fullband" sweet spot — higher than the browser's
    // default capture rate, paired with the bitrate tuning in mediasoupConfig.ts.
    sampleRate: { ideal: 48000 },
    channelCount: 1,
  };
}

/**
 * 🎤 If this computer has a noise-removing virtual mic (NVIDIA Broadcast, SteelSeries Sonar, AMD Noise Suppression,
 * Krisp — denoiseMic.ts), open it instead (setting on by default). Returns the stream to use + the remover's name.
 */
async function preferDenoiseMic(stream: MediaStream): Promise<{ stream: MediaStream; denoiser: string | null }> {
  const own = denoiserOf(stream.getAudioTracks()[0]?.label);
  if (own) return { stream, denoiser: own }; // already chosen by hand (or it's the system default)
  if (!getAutoDenoiseMic()) return { stream, denoiser: null };
  const found = await findDenoiseMic();
  if (!found) return { stream, denoiser: null };
  try {
    const s = await navigator.mediaDevices.getUserMedia({
      // its own AI removes the noise — the browser's mild suppression on top would only dull the voice
      audio: { deviceId: { exact: found.deviceId }, ...micConstraints(), noiseSuppression: false },
    });
    stream.getTracks().forEach((t) => t.stop());
    console.info(`[mic] using ${found.name} (${found.label})`);
    return { stream: s, denoiser: found.name };
  } catch (err) {
    console.warn(`[mic] ${found.name} couldn't be opened — the usual mic stays`, err);
    return { stream, denoiser: null };
  }
}

let stopDeadMicWatch: (() => void) | null = null;

/** A virtual mic whose program is closed sends exact silence: go back to the usual mic (and say so). */
function armDeadMicWatch(stream: MediaStream, denoiser: string | null) {
  stopDeadMicWatch?.();
  stopDeadMicWatch = null;
  useVoiceStore.getState().setMicDenoiser(denoiser);
  if (!denoiser) return;
  const track = stream.getAudioTracks()[0];
  stopDeadMicWatch = watchForDeadMic(stream, () => {
    if (useVoiceStore.getState().localStream !== stream) return;
    markDenoiseMicDead(track?.getSettings().deviceId);
    const notice = `🎤 ${denoiser} не праща звук (програмата затворена ли е?) — върнах обикновения микрофон с нашия филтър.`;
    useVoiceStore.getState().setScreenShareNotice(notice);
    setTimeout(() => {
      if (useVoiceStore.getState().screenShareNotice === notice) useVoiceStore.getState().setScreenShareNotice(null);
    }, 12_000);
    void recoverMic(`${denoiser} is silent`);
  });
}

function startProcessing(stream: MediaStream, denoiser: string | null = null) {
  return startMicProcessing(stream, {
    externalDenoiser: !!denoiser,
    highpassEnabled: getHighpassFilterEnabled(),
    aiSuppressionEnabled: getAiNoiseSuppressionEnabled(),
    voiceOnlyEnabled: getVoiceOnlyEnabled(),
    noiseGateEnabled: getNoiseGateEnabled(),
    noiseGateSensitivity: getNoiseGateSensitivity(),
  });
}

/*
 * Mic watchdog. A headset/USB mic that sleeps, is unplugged/replugged, or a Windows default-device
 * switch (common after being AFK) ENDS or silences the captured track — and a browser, unlike
 * Discord, never re-opens it by itself: you kept hearing everyone while sending silence (your own
 * speaking ring stayed dark) until a restart. Watch the track and re-open the mic in place: new
 * capture → new processing → the SAME SFU producer gets the new track (no re-join, no blip for
 * the others).
 */
let micWatchTimer: ReturnType<typeof setInterval> | null = null;
let micRecovering = false;
let micMutedSince: number | null = null;
let onDeviceChange: (() => void) | null = null;

function watchMicTrack(track: MediaStreamTrack | undefined) {
  if (!track) return;
  micMutedSince = null;
  track.addEventListener("ended", () => void recoverMic("ended"));
  track.addEventListener("mute", () => {
    micMutedSince = Date.now();
  });
  track.addEventListener("unmute", () => {
    micMutedSince = null;
  });
}

async function recoverMic(reason: string) {
  const state = useVoiceStore.getState();
  if (micRecovering || !state.activeVoiceChannelId || !activeMediaManager) return;
  micRecovering = true;
  console.warn(`[mic] re-opening the microphone (${reason})`);
  try {
    const saved = getPreferredMicDeviceId();
    // a noise-removing mic that went silent is skipped for the rest of the session
    const preferred = saved && !isDenoiseMicDead(saved) ? saved : null;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { ...(preferred ? { deviceId: { exact: preferred } } : {}), ...micConstraints() },
      });
    } catch {
      // The chosen mic is gone — take the system default rather than staying silent.
      stream = await navigator.mediaDevices.getUserMedia({ audio: micConstraints() });
    }
    let denoiser: string | null;
    ({ stream, denoiser } = await preferDenoiseMic(stream));
    if (!useVoiceStore.getState().activeVoiceChannelId || !activeMediaManager) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    const processing = startProcessing(stream, denoiser);
    await activeMediaManager.replaceMicTrack(processing.outputTrack);
    const old = useVoiceStore.getState().localStream;
    activeMicProcessing?.destroy();
    activeMicProcessing = processing;
    old?.getTracks().forEach((t) => t.stop());
    useVoiceStore.getState().setLocalStream(stream);
    armDeadMicWatch(stream, denoiser);
    watchMicTrack(stream.getAudioTracks()[0]);
    applyMicTransmitState(); // keeps mute / push-to-talk as they were
  } catch (err) {
    console.error("[mic] re-opening failed", err);
  } finally {
    micRecovering = false;
  }
}

function startMicWatchdog() {
  stopMicWatchdog();
  watchMicTrack(useVoiceStore.getState().localStream?.getAudioTracks()[0]);
  micWatchTimer = setInterval(() => {
    const track = useVoiceStore.getState().localStream?.getAudioTracks()[0];
    if (!track) return;
    if (track.readyState === "ended") void recoverMic("ended");
    // "muted" = the device delivers no audio at all (asleep / taken away) — not our mute button.
    else if (micMutedSince && Date.now() - micMutedSince > 4000) void recoverMic("no audio from device");
  }, 3000);
  // A mic plugged in/out or the Windows default changed: if our device vanished, re-open.
  let pending: ReturnType<typeof setTimeout> | null = null;
  onDeviceChange = () => {
    if (pending) clearTimeout(pending);
    pending = setTimeout(async () => {
      const track = useVoiceStore.getState().localStream?.getAudioTracks()[0];
      if (!track) return;
      const id = track.getSettings().deviceId;
      const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      const stillThere = devices.some((d) => d.kind === "audioinput" && d.deviceId === id);
      if (track.readyState === "ended" || track.muted || (id && !stillThere)) void recoverMic("device changed");
    }, 1500);
  };
  navigator.mediaDevices.addEventListener("devicechange", onDeviceChange);
}

function stopMicWatchdog() {
  if (micWatchTimer) clearInterval(micWatchTimer);
  micWatchTimer = null;
  micMutedSince = null;
  if (onDeviceChange) navigator.mediaDevices.removeEventListener("devicechange", onDeviceChange);
  onDeviceChange = null;
}

/** The screen/window (+ its sound) to stream. */
function captureDisplay(quality: "low" | "standard" | "high"): Promise<MediaStream> {
  return navigator.mediaDevices.getDisplayMedia({
    video: {
      width: { ideal: quality === "high" ? 3840 : quality === "low" ? 1280 : 1920 },
      height: { ideal: quality === "high" ? 2160 : quality === "low" ? 720 : 1080 },
      // Both modes capture 60 fps; they differ in what the encoder sacrifices (see SfuMediaManager).
      frameRate: { ideal: 60, max: 60 },
    },
    // Capture the shared tab/system audio too (e.g. a YouTube clip) — without this the viewer
    // only ever gets video. echoCancellation/noiseSuppression/autoGainControl are mic-tuned and
    // distort music or video playback, so they're off for this stream.
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      // Keep this app's own sound (the friends' voices) out of the shared system audio, or
      // viewers would hear themselves with an echo. Chromium-only option, not in the DOM types.
      restrictOwnAudio: true,
    } as MediaTrackConstraints,
    // Chrome: pre-tick "Share system audio" in its picker (ignored elsewhere).
    systemAudio: "include",
  } as DisplayMediaStreamOptions);
}

/** Live numbers about the screen share being sent (null when not sharing). */
/** Why my current share has no sound (short code + detail; "" = it has sound / unknown). Shown in 📊. */
let screenAudioWhy = "";
/** How my share's sound is captured (📊): app = the shared program only, all-but-us = whole PC except Shmirka (Win 11),
 *  whole = the whole PC (Win 10), loopback = Chromium's whole-system loopback, browser = the browser's own. */
let screenAudioMode = "";

export async function getScreenShareStats() {
  const stats = await (activeMediaManager?.getScreenStats() ?? Promise.resolve(null));
  if (stats && !stats.audio && screenAudioWhy) stats.audioWhy = screenAudioWhy;
  if (stats) stats.voiceRemoval = nativeVoiceRemovalInfo();
  if (stats && screenAudioMode) stats.audioMode = screenAudioMode;
  return stats;
}

/** Voice tracks of the call for a clip: the others' mics and/or your own (processed, silent when muted). */
export function getClipVoiceTracks(opts: { others: boolean; mine: boolean }): MediaStreamTrack[] {
  const out: MediaStreamTrack[] = [];
  if (opts.others && activeMediaManager) out.push(...activeMediaManager.voiceAudioTracks());
  const mine = activeMicProcessing?.outputTrack;
  if (opts.mine && mine && mine.readyState === "live") out.push(mine);
  return out;
}

/** New encoder for your running screen share, same capture; viewers keep watching. */
export function refreshScreenShare(): Promise<boolean> {
  return activeMediaManager?.refreshScreenVideo() ?? Promise.resolve(false);
}

/**
 * Watch / stop watching a screen share. Streams are only downloaded while watched — nothing is
 * shown or heard by default. Your own share (SELF_STREAM_KEY) is just a local preview.
 */
export function watchStream(key: string) {
  useWatchStore.getState().watch(key);
  if (key === SELF_STREAM_KEY) return;
  const userId = useVoiceStore.getState().peers.get(key)?.userId;
  if (!userId) return;
  void activeMediaManager?.watchScreen(userId);
  // "LIVE" with nothing behind it: the streamer's app still says it is sharing, but the media server
  // has no screen from them (their stream died without a stop — dropped connection, crash). Don't
  // leave the viewer clicking at nothing: after a few seconds take the LIVE away here.
  const manager = activeMediaManager;
  setTimeout(() => {
    if (!manager || activeMediaManager !== manager || !manager.isReady || manager.hasScreenFrom(userId)) return;
    const peer = useVoiceStore.getState().peers.get(key);
    if (!peer || peer.screenStream || !useWatchStore.getState().watching.has(key)) return;
    console.warn(`[sfu] ${peer.username} shows LIVE but the media server has no screen from them`);
    useWatchStore.getState().unwatch(key);
    closePopout(key);
    useVoiceStore.getState().upsertPeer({ socketId: key, isScreenSharing: false, screenShareLabel: null });
  }, 5000);
}

/** Streamer side: if the share died on its own (media server restart, dropped connection, the
 *  capture ended) while the app still says "live", stop it properly so the others are told. */
let shareWatchdog: ReturnType<typeof setInterval> | null = null;
/** The media link is down and being re-joined: the share is sent again afterwards, don't stop it. */
let sfuReconnecting = false;
function stopShareWatchdog() {
  if (shareWatchdog) clearInterval(shareWatchdog);
  shareWatchdog = null;
}
function startShareWatchdog(stop: () => void) {
  stopShareWatchdog();
  let misses = 0;
  shareWatchdog = setInterval(() => {
    const st = useVoiceStore.getState();
    if (!st.isScreenSharing || !activeMediaManager) return stopShareWatchdog();
    if (activeMediaManager.screenShareAlive || sfuReconnecting) {
      misses = 0;
      return;
    }
    // three checks in a row (~9 s): a quick encoder refresh / ICE hiccup is not a dead stream
    if (++misses < 3) return;
    stopShareWatchdog();
    console.warn("[sfu] the screen share died without a stop — stopping it");
    stop();
    useVoiceStore
      .getState()
      .setScreenShareNotice(tr("Стриймът ти прекъсна (връзката с гласовия сървър падна). Пусни го отново.", "Your stream dropped (the connection to the voice server was lost). Start it again."));
  }, 3000);
}

export function stopWatchingStream(key: string) {
  useWatchStore.getState().unwatch(key);
  closePopout(key);
  if (key === SELF_STREAM_KEY) return;
  const userId = useVoiceStore.getState().peers.get(key)?.userId;
  if (userId) activeMediaManager?.unwatchScreen(userId);
}

/** A watched stream that stopped showing frames: re-attach / re-consume it (see SfuMediaManager.healScreen). */
export function healScreenStream(userId: string, black = false) {
  return activeMediaManager?.healScreen(userId, black) ?? Promise.resolve("none" as const);
}
if (import.meta.env.DEV) {
  const w = window as unknown as Record<string, unknown>;
  w.__healScreen = healScreenStream;
  w.__reconsumeScreen = (userId: string) => activeMediaManager?.reconsumeScreen(userId);
}

/** Viewer: the picture stays black even after a fresh consumer → ask the streamer's app to restart its encoder. */
export function askStreamerToHeal(userId: string) {
  getSocket()?.emit(SocketEvents.StreamHealRequest, { toUserId: userId });
}

/**
 * Streamer: a viewer gets no picture. Restart the encoder (= stop + start the share without the picker); a capture
 * that died on its own (track ended / gives no frames) can't be fixed from here → tell the streamer. At most once in 20 s.
 */
let lastHealAt = 0;
let healTimes: number[] = [];
export function registerStreamHeal(socket: { on: (ev: string, fn: (p: { fromUsername?: string }) => void) => void }) {
  socket.on(SocketEvents.StreamHealRequested, (p) => {
    if (!useVoiceStore.getState().isScreenSharing || !activeMediaManager) return;
    if (Date.now() - lastHealAt < 20_000) return;
    lastHealAt = Date.now();
    healTimes = [...healTimes.filter((t) => lastHealAt - t < 150_000), lastHealAt];
    // Asked again soon after a restart = the capture itself gives black frames (a restarted encoder didn't help).
    const again = healTimes.length >= 2;
    const who = typeof p?.fromUsername === "string" ? p.fromUsername : tr("Зрител", "A viewer");
    void activeMediaManager
      .healOwnScreen()
      .then((ok) => {
        console.warn(`[stream] ${who} saw a black picture → encoder ${ok ? "restarted" : "could not be restarted"}`);
        if (!ok || again) {
          useVoiceStore
            .getState()
            .setScreenShareNotice(
              tr(
                `${who} вижда черен екран${ok ? " и рестартът на енкодера не помогна" : ", а заснемането спря да дава кадри"}. Спри стрийма и го пусни пак (по-добре сподели прозореца на играта / Borderless режим).`,
                `${who} sees a black picture and the capture stopped giving frames. Stop and restart the share.`,
              ),
            );
        }
      })
      .catch((err) => console.warn("[stream] heal failed", err));
  });
}

/**
 * 🩺 Voice report: the last ~2 minutes of the call as seen from THIS computer + a verdict (network on the way to the
 * server / one person's connection / this PC is too busy / all fine). People paste it in chat when the call stutters.
 */
export function voiceReport(): string | null {
  const m = activeMediaManager;
  if (!m) return null;
  const h = m.voiceHistory;
  const s = useVoiceStore.getState();
  const names = new Map<string, string>();
  for (const peers of s.channelOccupants.values()) for (const p of peers) names.set(p.userId, p.username);
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  const max = (a: number[]) => (a.length ? Math.max(...a) : 0);
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const lines: string[] = [];
  const secs = Math.round((h.length * 2.5));
  lines.push(`🩺 Отчет за гласа · ${new Date().toLocaleString("bg-BG")} · последните ${secs} с`);
  lines.push(`Приложение: ${window.shmirkaDesktop ? "десктоп" : "браузър"} · ${navigator.userAgent.match(/(Chrome|Firefox|Edg|Electron)\/[\d.]+/g)?.join(" ") ?? navigator.userAgent.slice(0, 60)}`);
  const link = m.voiceLink;
  const rtts = h.map((x) => x.rtt).filter((x): x is number => x !== null);
  lines.push(
    `Връзка: ${link ? `${link.protocol}${link.relay ? " през TURN relay" : ""} (${link.candidate})` : "?"} · пинг сега ${rtts.length ? Math.round(rtts[rtts.length - 1]) : "?"} ms, най-много ${Math.round(max(rtts))} ms${link?.outKbps ? ` · качване ~${link.outKbps} kbps` : ""}`,
  );
  if (h.length < 3) {
    lines.push("Още няма достатъчно данни — изчакай 10 секунди в разговора и натисни пак.");
    return lines.join("\n");
  }
  // Per person: how their voice arrives here.
  const ids = new Set<string>();
  for (const x of h) for (const id of Object.keys(x.peers)) ids.add(id);
  const bad: string[] = [];
  let allLoss: number[] = [];
  let allConceal: number[] = [];
  let allJitter: number[] = [];
  lines.push("Как чувам другите (загуба на пакети · насичане = дупки, запълнени от браузъра · трептене):");
  for (const id of ids) {
    const xs = h.map((x) => x.peers[id]).filter((x): x is NonNullable<typeof x> => !!x);
    const loss = xs.map((x) => x.loss);
    const conceal = xs.map((x) => x.conceal);
    const jit = xs.map((x) => x.jitter);
    allLoss = allLoss.concat(loss);
    allConceal = allConceal.concat(conceal);
    allJitter = allJitter.concat(jit);
    const choppy = conceal.filter((c) => c > 0.03).length;
    if (choppy >= 2) bad.push(id);
    lines.push(
      `  · ${names.get(id) ?? id}: загуба ср. ${pct(avg(loss))} / макс ${pct(max(loss))} · насичане макс ${pct(max(conceal))} (${choppy} от ${xs.length} момента) · трептене макс ${Math.round(max(jit))} ms`,
    );
  }
  if (ids.size === 0) lines.push("  · никой не е говорил, докато мерих");
  const micLoss = h.map((x) => x.micLoss).filter((x): x is number => x !== null);
  const micJit = h.map((x) => x.micJitter).filter((x): x is number => x !== null);
  lines.push(
    `Моят микрофон (${s.micMode === "push-to-talk" ? `push-to-talk, клавиш ${s.pushToTalkKey ?? "няма"}` : "гласова активация"}${s.isMuted ? ", заглушен" : ""}) до сървъра: загуба ср. ${pct(avg(micLoss))} / макс ${pct(max(micLoss))} · трептене макс ${Math.round(max(micJit))} ms`,
  );
  const lags = h.map((x) => x.lag);
  const mh = micHealth();
  lines.push(
    `Компютър: най-дълго засичане на страницата ${Math.round(max(lags))} ms (над 150 ms: ${lags.filter((l) => l > 150).length} пъти) · микрофонна обработка ${mh.live ? `${mh.chain.join(" → ")}, скорост ${(mh.worst * 100).toFixed(0)}%${mh.gtcrnDropped ? " (GTCRN спрян — компютърът не смогваше)" : ""}` : "изкл."}`,
  );
  // Verdict.
  const v: string[] = [];
  const lossy = max(allLoss) > 0.03 || avg(allLoss) > 0.01 || max(micLoss) > 0.03;
  const choppyAll = ids.size > 0 && bad.length === ids.size;
  const pcBusy = lags.filter((l) => l > 150).length >= 2 || max(lags) > 400 || mh.gtcrnDropped || (mh.live && mh.worst < 0.95);
  if (link && link.protocol === "TCP") v.push("Връзката е през TCP (UDP е спрян — firewall/антивирус/рутер). При TCP всяка загуба забавя всичко → насичане. Разреши UDP за Shmirka / браузъра.");
  if (lossy && (choppyAll || ids.size <= 1)) v.push("Губят се пакети между ТОЗИ компютър и сървъра — най-често Wi-Fi (пробвай кабел или по-близо до рутера), някой у вас тегли/стриймва, или доставчикът.");
  else if (bad.length > 0 && !choppyAll) v.push(`Насича само ${bad.map((id) => names.get(id) ?? id).join(", ")} — проблемът е в неговата/нейната връзка, не в твоята.`);
  if (!lossy && choppyAll && max(allJitter) > 60) v.push("Пакетите пристигат, но неравномерно (голямо трептене) — типично за Wi-Fi или натоварена мрежа.");
  if (pcBusy) v.push("Компютърът засича (страницата закъснява) — игра/процесорът е на 100%. Затвори излишни програми, в Шмирката изключи AI шумопотискането (Настройки → Глас).");
  if (!v.length) v.push(bad.length || lossy ? "Има малко загуби, но нищо сериозно в този прозорец — натисни пак ВЕДНАГА след като насече." : "Всичко изглежда наред в последните 2 минути. Ако насече пак — натисни веднага след това.");
  lines.push("Извод: " + v.join(" "));
  return lines.join("\n");
}

/** Someone else's screen share as it arrives here (null when not receiving it). */
export function getReceivedStreamStats(userId: string) {
  return activeMediaManager?.getReceivedScreenStats(userId) ?? Promise.resolve(null);
}

/** userId → when their last deafen blip played (the mute event right after it stays quiet). */
const lastDeafenBlip = new Map<string, number>();

export function useVoiceChannel() {
  // Only the (stable) actions are used from here. Subscribing to the whole store would re-render
  // every component that calls this hook on each ping / speaking / stats update.
  const store = useMemo(() => useVoiceStore.getState(), []);

  const joinVoiceChannel = useCallback(async (voiceChannelId: string) => {
    const socket = getSocket();
    const token = getAuthToken();
    if (!socket || !token) return;

    // Joining is the click that satisfies the browser's autoplay policy — unlock the shared
    // music player now so the queue is audible without anyone touching it.
    // Never let the music player's state be able to block joining a call.
    try {
      unlockMusicAudio();
    } catch (err) {
      console.warn("music unlock failed", err);
    }

    const preferredMicId = getPreferredMicDeviceId();
    const audioConstraints = micConstraints();
    let localStream: MediaStream;
    try {
      localStream = await navigator.mediaDevices.getUserMedia({
        audio: { ...(preferredMicId ? { deviceId: { exact: preferredMicId } } : {}), ...audioConstraints },
      });
    } catch (err) {
      const name = (err as DOMException).name;
      if (preferredMicId && (name === "NotFoundError" || name === "OverconstrainedError")) {
        // The saved microphone isn't available any more (unplugged, renamed, a different
        // browser profile) — `exact` made that fatal and joining just silently failed.
        // Forget it and fall back to the system default.
        setPreferredMicDeviceId(null);
        try {
          localStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
        } catch (retryErr) {
          window.alert("Couldn't access a microphone. Plug one in (or allow microphone access) and try again.");
          throw retryErr;
        }
      } else {
        window.alert(
          name === "NotAllowedError"
            ? "Microphone access is blocked. Allow it for this site in the browser's address bar and try again."
            : "Couldn't access a microphone. Plug one in and try again.",
        );
        throw err;
      }
    }
    let micDenoiser: string | null;
    ({ stream: localStream, denoiser: micDenoiser } = await preferDenoiseMic(localStream));
    store.setLocalStream(localStream);
    store.setActiveVoiceChannel(voiceChannelId);
    playSelfJoinSound();
    useWatchStore.getState().clear(); // a fresh call watches nothing until you click Watch

    // Our own highpass + noise gate, layered on top of the browser's native
    // echo/noise/gain correction above — this is what actually gets sent to the SFU. The
    // raw localStream is untouched (still used for the self-speaking-indicator and for
    // mute, which this graph transparently respects — see micProcessing.ts).
    activeMicProcessing?.destroy();
    activeMicProcessing = startProcessing(localStream, micDenoiser);
    armDeadMicWatch(localStream, micDenoiser);

    const mediaSocket = connectMediaSocket(token);
    // Set once the first SFU join worked; from then on a dropped link is repaired by re-joining.
    let sfuUp = false;
    let recoverSfu: (reason: string) => void = () => {};
    const manager = new SfuMediaManager(mediaSocket, {
      onMediaLost: (reason) => recoverSfu(reason),
      onAudioStream: (userId, stream, appData) => {
        if (userId.startsWith("discord:")) {
          // 🔗 someone from the Discord bridge: not in our roster, a tile of their own (socketId = userId)
          const store = useVoiceStore.getState();
          if (!stream || stream.getAudioTracks().length === 0) store.removePeer(userId);
          else
            store.upsertPeer({
              socketId: userId,
              userId,
              username: `${appData?.name ?? store.peers.get(userId)?.username.replace(/ · Discord$/, "") ?? "Discord"} · Discord`,
              avatarUrl: appData?.avatar ?? store.peers.get(userId)?.avatarUrl ?? null,
              audioStream: stream,
            });
          return;
        }
        upsertPeerMediaByUserId(userId, { audioStream: stream });
      },
      onScreenStream: (userId, stream) => {
        // null also means "you stopped watching" — that must not hide the fact they're still live
        // (isScreenSharing is driven by the share started/stopped events and onScreenAvailable).
        upsertPeerMediaByUserId(userId, stream ? { screenStream: stream, isScreenSharing: true } : { screenStream: null });
      },
      onScreenAvailable: (userId) => {
        upsertPeerMediaByUserId(userId, { isScreenSharing: true });
      },
      onScreenNotice: (text) => useVoiceStore.getState().setScreenShareNotice(text),
      onCameraStream: (userId, stream) => {
        upsertPeerMediaByUserId(userId, { cameraStream: stream });
      },
      onQualityChange: (quality) => {
        useVoiceStore.getState().setConnectionQuality(quality);
      },
      onPeerQualityChange: (userId, lossQuality) => {
        for (const peer of useVoiceStore.getState().peers.values()) {
          if (peer.userId !== userId) continue;
          useVoiceStore.getState().setPeerQuality(peer.socketId, lossQuality);
        }
      },
      onLocalRtt: (rttMs) => {
        useVoiceStore.getState().setLocalRtt(rttMs);
        // Tell the others OUR ping; each person's tile shows their own number, not ours.
        const channelId = useVoiceStore.getState().activeVoiceChannelId;
        if (channelId) getSocket()?.emit(SocketEvents.VoicePing, { voiceChannelId: channelId, rttMs });
      },
    });
    activeMediaManager = manager;

    // The Render roster join has to fully land BEFORE the SFU join starts consuming
    // anyone's existing audio/video. onAudioStream/onScreenStream resolve a stream to a
    // roster entry by userId (see upsertPeerMediaByUserId) — if the SFU hands back an
    // already-live peer's stream before that peer's roster entry (with its userId) exists
    // in voiceStore yet, the lookup finds nothing and the stream is silently dropped,
    // never retried. Since the SFU connection and this one are two unrelated servers with
    // independent round-trip times, that race was winnable either way, which is exactly
    // why reports of "they can't hear me" / "I can't hear them" kept flipping direction
    // depending on timing. Registering listeners and awaiting the initial roster snapshot
    // before touching the SFU at all removes the race instead of narrowing it.
    let rosterLoaded = false;
    const rosterReady = new Promise<void>((resolve) => {
      socket.once(SocketEvents.VoicePeers, ({ peers }: { peers: VoicePeerInfo[] }) => {
        rosterLoaded = true;
        streamingUsers.clear();
        for (const peer of peers) {
          if (peer.isScreenSharing && peer.userId) streamingUsers.add(peer.userId); // already live: no ding
          useVoiceStore.getState().upsertPeer({
            socketId: peer.socketId,
            userId: peer.userId,
            username: peer.username,
            avatarUrl: peer.avatarUrl,
            isMuted: peer.isMuted,
            isDeafened: peer.isDeafened,
            isScreenSharing: peer.isScreenSharing,
            screenShareLabel: peer.screenShareLabel,
          });
        }
        resolve();
      });
    });
    // These listeners cover everything that lives on the Render socket — roster, screen
    // share labels, music sync — none of which has anything to do with the SFU. They're
    // registered before touching the SFU at all (below) specifically so a slow, flaky, or
    // fully unreachable media-server can never block them: this used to run AFTER the SFU
    // join, so a hung media-server connection meant every one of these listeners silently
    // never got attached — no peer-left notifications, no music sync, no quality badge,
    // nothing, even though none of it actually depends on the SFU working.
    socket.on(
      SocketEvents.VoicePeerJoined,
      ({
        userId,
        username,
        avatarUrl,
        socketId,
      }: {
        userId: string;
        username: string;
        avatarUrl: string | null;
        socketId: string;
      }) => {
        // Same person back under a new connection (their link to the server blipped): take over
        // the old entry's media instead of showing a second, silent copy, and don't "ding".
        const stale = Array.from(useVoiceStore.getState().peers.values()).filter(
          (p) => p.userId === userId && p.socketId !== socketId,
        );
        const left = recentlyLeft.get(userId);
        recentlyLeft.delete(userId);
        const back = left && Date.now() - left.at < 90_000;
        const watch = useWatchStore.getState();
        const wasWatching = (back && left.watching) || stale.some((p) => watch.watching.has(p.socketId));
        const wasBigCam = (back && left.bigCam) || stale.some((p) => watch.bigCams.has(p.socketId));
        for (const p of stale) {
          closePopout(p.socketId);
          useVoiceStore.getState().removePeer(p.socketId);
        }
        useVoiceStore.getState().upsertPeer({ socketId, userId, username, avatarUrl, ...existingMediaFor(userId) });
        // Keep watching their stream / their enlarged camera under the new id.
        if (wasWatching) watch.watch(socketId);
        if (wasBigCam && !useWatchStore.getState().bigCams.has(socketId)) watch.toggleCam(socketId);
        if (stale.length === 0 && !back) playVoiceJoinSound();
      },
    );

    // Our own connection to the main server dropped and came back (Wi-Fi blip, server restart,
    // a PC busy with a game missing the heartbeat): the server forgot us, so everyone else stopped
    // seeing — and hearing — us while the SFU audio kept flowing. Join the roster again with the
    // same state; the SFU side is untouched.
    if (reconnectHandler) socket.off("connect", reconnectHandler);
    reconnectHandler = () => {
      const state = useVoiceStore.getState();
      if (state.activeVoiceChannelId !== voiceChannelId) return;
      // Still offline when we clicked join: the buffered join goes out by itself on connect.
      if (!rosterLoaded) return;
      socket.once(SocketEvents.VoicePeers, ({ peers }: { peers: VoicePeerInfo[] }) => {
        applyPeerSnapshot(peers);
        const now = useVoiceStore.getState();
        if (now.isMuted) socket.emit(SocketEvents.VoiceMute, { voiceChannelId, isMuted: true });
        if (now.isDeafened) socket.emit(SocketEvents.VoiceDeafen, { voiceChannelId, isDeafened: true });
        if (now.isScreenSharing) {
          socket.emit(SocketEvents.ScreenShareStart, { voiceChannelId, label: lastScreenShareLabel });
        }
      });
      socket.emit(SocketEvents.VoiceJoin, { voiceChannelId });
    };
    socket.on("connect", reconnectHandler);

    socket.on(SocketEvents.VoicePeerLeft, ({ socketId }: { socketId: string }) => {
      const peer = useVoiceStore.getState().peers.get(socketId);
      if (peer?.userId) {
        const watch = useWatchStore.getState();
        recentlyLeft.set(peer.userId, {
          at: Date.now(),
          watching: watch.watching.has(socketId),
          bigCam: watch.bigCams.has(socketId),
        });
      }
      closePopout(socketId);
      useVoiceStore.getState().removePeer(socketId);
      // A connection blip shows up as left + joined again: only ding if they're really gone.
      const leftUserId = peer?.userId;
      if (leftUserId) {
        const back = () => {
          const st = useVoiceStore.getState();
          return st.activeVoiceChannelId !== voiceChannelId || Array.from(st.peers.values()).some((p) => p.userId === leftUserId);
        };
        setTimeout(() => {
          if (!back()) playVoiceLeaveSound();
        }, 1200);
        // Back within the reconnect window with the same share = not a new stream (no ding).
        setTimeout(() => {
          if (!back()) streamingUsers.delete(leftUserId);
        }, 90_000);
      }
    });

    socket.on(SocketEvents.VoicePing, ({ socketId, rttMs }: { socketId: string; rttMs: number | null }) => {
      useVoiceStore.getState().setPeerRtt(socketId, rttMs);
    });

    socket.on(
      SocketEvents.VoicePeerState,
      ({ userId, isMuted, isDeafened }: { userId: string; isMuted?: boolean; isDeafened?: boolean }) => {
        let sound: { kind: "mute" | "deafen"; on: boolean } | null = null;
        for (const peer of useVoiceStore.getState().peers.values()) {
          if (peer.userId !== userId) continue;
          // Only real changes (a re-join re-sends the same state). Deafen also sends a mute: one deafen blip then.
          if (isDeafened !== undefined && isDeafened !== peer.isDeafened) sound = { kind: "deafen", on: !isDeafened };
          else if (isMuted !== undefined && isMuted !== peer.isMuted && !sound) {
            const recentDeafen = Date.now() - (lastDeafenBlip.get(userId) ?? 0) < 1500;
            if (!recentDeafen) sound = { kind: "mute", on: !isMuted };
          }
          useVoiceStore.getState().upsertPeer({
            socketId: peer.socketId,
            ...(isMuted !== undefined ? { isMuted } : {}),
            ...(isDeafened !== undefined ? { isDeafened } : {}),
          });
        }
        if (sound) {
          if (sound.kind === "deafen") lastDeafenBlip.set(userId, Date.now());
          playMuteSound(sound.kind, sound.on, false);
        }
      },
    );

    socket.on(
      SocketEvents.ScreenShareStarted,
      ({ socketId, label }: { socketId: string; label: string | null }) => {
        // isScreenSharing has to be set here, not just screenShareLabel — the UI's "someone
        // is sharing" indicator reads isScreenSharing directly, and it would otherwise only
        // ever flip true once the SFU consumer for the screen track happens to arrive
        // (onScreenStream below), which is a separate, best-effort path that can lag behind
        // or — for a peer who joined the voice channel after this share already started —
        // never fire the "started" transition at all, leaving a share that's actually live
        // showing no indicator whatsoever.
        // Only for people already in the roster: the server sends this to the whole room, the streamer
        // included — upserting our OWN socket id made a nameless "?" person with LIVE (seen in the
        // streamer's in-game overlay, so in the stream). The roster carries isScreenSharing anyway.
        const sharer = useVoiceStore.getState().peers.get(socketId);
        if (!sharer) return;
        useVoiceStore.getState().upsertPeer({ socketId, screenShareLabel: label, isScreenSharing: true });
        if (sharer.userId && !streamingUsers.has(sharer.userId)) {
          streamingUsers.add(sharer.userId);
          playStreamStartSound();
        }
      },
    );

    socket.on(
      SocketEvents.VoiceStreamStats,
      ({ socketId, stats }: { socketId: string; stats: RemoteStreamStats | null }) => {
        useVoiceStore.getState().setRemoteStreamStats(socketId, stats);
      },
    );

    socket.on(SocketEvents.ScreenShareStopped, ({ socketId }: { socketId: string }) => {
      useVoiceStore.getState().setRemoteStreamStats(socketId, null);
      const stopped = useVoiceStore.getState().peers.get(socketId);
      if (!stopped) return; // our own share (see ScreenShareStarted)
      if (stopped.userId) streamingUsers.delete(stopped.userId);
      // Forget the watch now — the voice panel used to do it, but only while it was on screen: a share
      // that ended while you were in a text channel stayed "watched", and its next share then had no
      // Watch button in the middle (only the LIVE badge in the channel list worked).
      if (useWatchStore.getState().watching.has(socketId)) stopWatchingStream(socketId);
      useVoiceStore.getState().upsertPeer({
        socketId,
        screenStream: null,
        isScreenSharing: false,
        screenShareLabel: null,
      });
    });

    socket.on(SocketEvents.MusicState, ({ state }: { voiceChannelId: string; state: MusicState }) => {
      useMusicStore.getState().setState(state);
    });

    socket.on(SocketEvents.MusicAddError, ({ reason }: { reason: string }) => {
      useMusicStore.getState().setAddError(reason);
    });

    socket.emit(SocketEvents.VoiceJoin, { voiceChannelId });
    await rosterReady;

    // Room joins only once the media socket is actually connected — on a fresh connect
    // this can race the "connect" event, mediaSocket.connected covers the reconnect case.
    // Capped at 8s: an unreachable media-server would otherwise hang this forever, and
    // everything registered above already works independent of it either way.
    const mediaSocketConnected = await new Promise<boolean>((resolve) => {
      if (mediaSocket.connected) {
        resolve(true);
        return;
      }
      const timeout = setTimeout(() => resolve(false), 8000);
      mediaSocket.once("connect", () => {
        clearTimeout(timeout);
        resolve(true);
      });
      // Doesn't resolve the promise on its own (the socket keeps retrying under the hood),
      // but logs immediately instead of waiting out the full timeout in silence — e.g. a
      // JWT mismatch between Render and the media-server surfaces as connect_error, not a
      // hang, and this makes that visible in devtools right away.
      mediaSocket.once("connect_error", (err) => {
        console.error("SFU media socket connect_error", err.message);
      });
    });

    // SFU join + mic. If the media server was unreachable (or the join failed), keep trying in
    // the background instead of leaving a call where you hear nobody / nobody hears you / the
    // stream button does nothing until you leave and rejoin.
    const startSfu = async (): Promise<boolean> => {
      if (activeMediaManager !== manager || !activeMicProcessing) return true; // left meanwhile
      try {
        await manager.join(voiceChannelId);
        await manager.produceMic(activeMicProcessing.outputTrack);
        attachPushToTalkListeners();
        applyMicTransmitState(); // starts silent if push-to-talk mode is active, per the mode
        startMicWatchdog();
        useVoiceStore.getState().setScreenShareNotice(null);
        sfuUp = true;
        return true;
      } catch (err) {
        console.error("SFU join/produce failed", err);
        return false;
      }
    };
    const retrySfu = (attempt: number) => {
      if (activeMediaManager !== manager) return;
      useVoiceStore
        .getState()
        .setScreenShareNotice(tr("Няма връзка с гласовия сървър — опитвам отново… (ако не мине, излез и влез пак в канала)", "No connection to the voice server — retrying… (if it doesn't come back, leave and rejoin the channel)"));
      const run = async () => {
        if (activeMediaManager !== manager) return;
        if (!mediaSocket.connected) {
          mediaSocket.once("connect", () => void run());
          return;
        }
        if (!(await startSfu()) && attempt < 5) setTimeout(() => retrySfu(attempt + 1), 3000 * (attempt + 1));
      };
      void run();
    };

    /*
     * The link to the media server dropped (Wi-Fi blip, a PC busy with a game missing the heartbeat,
     * a network card asleep) or the WebRTC link itself died. The media server forgets you the moment
     * its socket drops: the others lose your voice and you theirs, the ping vanishes — and before this
     * nothing ever re-joined, so the friend sat in a silent call until they left and came back.
     * Now: re-join as soon as the socket is back (or right away when only WebRTC died), with retries.
     */
    let recovering = false;
    let recoverAgain = false;
    const lostNotice = tr("Връзката с гласовия сървър прекъсна — свързвам отново…", "Lost the connection to the voice server — reconnecting…");
    recoverSfu = (reason: string) => {
      if (activeMediaManager !== manager || !sfuUp) return;
      if (recovering) {
        recoverAgain = true;
        return;
      }
      recovering = true;
      sfuReconnecting = true;
      console.warn(`[sfu] re-joining the media server (${reason})`);
      useVoiceStore.getState().setScreenShareNotice(lostNotice);
      const attempt = async (n: number) => {
        if (activeMediaManager !== manager) return;
        if (!mediaSocket.connected) {
          recovering = false; // the "connect" handler below starts again
          return;
        }
        recoverAgain = false;
        try {
          await manager.rejoin(activeMicProcessing?.outputTrack ?? null);
          if (activeMediaManager !== manager) return;
          applyMicTransmitState(); // mute / push-to-talk as they were
          if (useVoiceStore.getState().screenShareNotice === lostNotice) useVoiceStore.getState().setScreenShareNotice(null);
          console.log("[sfu] re-joined the media server");
          recovering = false;
          sfuReconnecting = false;
          if (recoverAgain) recoverSfu("lost again while re-joining");
        } catch (err) {
          console.error("[sfu] re-join failed", err);
          if (n >= 12) {
            recovering = false;
            sfuReconnecting = false;
            useVoiceStore
              .getState()
              .setScreenShareNotice(tr("Не успях да се свържа отново с гласовия сървър — излез и влез пак в канала.", "Couldn't reconnect to the voice server — leave and rejoin the channel."));
            return;
          }
          setTimeout(() => void attempt(n + 1), Math.min(2000 * (n + 1), 10_000));
        }
      };
      void attempt(0);
    };
    mediaSocket.on("disconnect", (why) => {
      if (activeMediaManager !== manager || !sfuUp || why === "io client disconnect") return;
      console.warn(`[sfu] media socket disconnected (${why})`);
      sfuReconnecting = true;
      useVoiceStore.getState().setLocalRtt(null);
      useVoiceStore.getState().setScreenShareNotice(lostNotice);
    });
    mediaSocket.on("connect", () => recoverSfu("media socket reconnected"));

    if (!mediaSocketConnected) {
      console.error("SFU media socket did not connect within 8s — retrying in the background");
      retrySfu(0);
      return;
    }
    if (!(await startSfu())) retrySfu(1);
  }, [store]);

  const leaveVoiceChannel = useCallback(() => {
    const socket = getSocket();
    const { activeVoiceChannelId, localStream, localScreenStream, localCameraStream } = useVoiceStore.getState();

    if (socket && activeVoiceChannelId) {
      socket.emit(SocketEvents.VoiceLeave, { voiceChannelId: activeVoiceChannelId });
      socket.off(SocketEvents.VoicePeers);
      socket.off(SocketEvents.VoicePeerJoined);
      socket.off(SocketEvents.VoicePeerLeft);
      socket.off(SocketEvents.VoicePeerState);
      socket.off(SocketEvents.VoicePing);
      socket.off(SocketEvents.VoiceStreamStats);
      socket.off(SocketEvents.ScreenShareStarted);
      socket.off(SocketEvents.ScreenShareStopped);
      socket.off(SocketEvents.MusicState);
      socket.off(SocketEvents.MusicAddError);
    }
    if (socket && reconnectHandler) socket.off("connect", reconnectHandler);
    reconnectHandler = null;
    lastScreenShareLabel = null;
    streamingUsers.clear();

    // Every teardown step is isolated: one failing must never leave the user stuck in the call.
    const safely = (step: () => void) => {
      try {
        step();
      } catch (err) {
        console.warn("voice teardown step failed", err);
      }
    };
    safely(stopMicWatchdog);
    safely(stopShareWatchdog);
    sfuReconnecting = false;
    safely(() => activeMediaManager?.leave());
    activeMediaManager = null;
    safely(() => activeMicProcessing?.destroy());
    activeMicProcessing = null;
    safely(disconnectMediaSocket);
    safely(detachPushToTalkListeners);

    safely(() => localStream?.getTracks().forEach((t) => t.stop()));
    safely(() => localScreenStream?.getTracks().forEach((t) => t.stop()));
    safely(stopNativeAppAudio);
    safely(stopGameAudioMix);
    safely(() => localCameraStream?.getTracks().forEach((t) => t.stop()));

    useVoiceStore.getState().reset();
    useMusicStore.getState().setState(null);
  }, []);

  const toggleMute = useCallback(() => {
    const socket = getSocket();
    const { activeVoiceChannelId, localStream, isMuted } = useVoiceStore.getState();
    if (!socket || !activeVoiceChannelId || !localStream) return;

    const next = !isMuted;
    store.setMuted(next);
    applyMicTransmitState();
    socket.emit(SocketEvents.VoiceMute, { voiceChannelId: activeVoiceChannelId, isMuted: next });
    playMuteSound("mute", !next, true);
  }, [store]);

  const toggleDeafen = useCallback(() => {
    const socket = getSocket();
    const { activeVoiceChannelId, isDeafened } = useVoiceStore.getState();
    if (!socket || !activeVoiceChannelId) return;

    const next = !isDeafened;
    store.setDeafened(next);
    playMuteSound("deafen", !next, true);
    socket.emit(SocketEvents.VoiceDeafen, { voiceChannelId: activeVoiceChannelId, isDeafened: next });

    // Deafening also mutes the mic (nobody can hear you if you can't hear them anyway),
    // and un-deafening restores it — mirrors Discord's behavior. In push-to-talk mode,
    // un-deafening doesn't make the mic live again by itself — same as voice-activation,
    // it just clears the manual-mute override and goes back to needing the key held.
    store.setMuted(next);
    applyMicTransmitState();
    socket.emit(SocketEvents.VoiceMute, { voiceChannelId: activeVoiceChannelId, isMuted: next });
  }, [store]);

  const setMicMode = useCallback((mode: "voice-activation" | "push-to-talk") => {
    store.setMicMode(mode);
    applyMicTransmitState();
  }, [store]);

  const setPushToTalkKey = useCallback((code: string | null) => {
    store.setPushToTalkKey(code);
  }, [store]);

  const toggleCamera = useCallback(async () => {
    const { activeVoiceChannelId, isCameraOn, localCameraStream } = useVoiceStore.getState();
    if (!activeVoiceChannelId || !activeMediaManager) return;

    if (isCameraOn) {
      activeMediaManager.stopCamera();
      localCameraStream?.getTracks().forEach((t) => t.stop());
      store.setLocalCameraStream(null);
      store.setCameraOn(false);
      return;
    }

    try {
      const cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
        audio: false,
      });
      store.setLocalCameraStream(cameraStream);
      store.setCameraOn(true);
      await activeMediaManager.startCamera(cameraStream.getVideoTracks()[0]!);
      // The camera can be unplugged or revoked from the browser UI.
      cameraStream.getVideoTracks()[0]!.onended = () => {
        if (useVoiceStore.getState().isCameraOn) void toggleCamera();
      };
    } catch (err) {
      store.setLocalCameraStream(null);
      store.setCameraOn(false);
      const name = (err as DOMException).name;
      window.alert(
        name === "NotAllowedError"
          ? "Camera access is blocked. Allow it for this site in the browser's address bar and try again."
          : name === "NotFoundError"
            ? "No camera was found."
            : "Couldn't start the camera.",
      );
    }
  }, [store]);

  const toggleScreenShare = useCallback(async () => {
    const socket = getSocket();
    const { activeVoiceChannelId, isScreenSharing } = useVoiceStore.getState();
    if (!socket || !activeVoiceChannelId || !activeMediaManager) return;

    if (isScreenSharing) {
      stopShareWatchdog();
      activeMediaManager.stopScreenShare();
      stopNativeAppAudio();
      stopGameAudioMix();
      store.setLocalScreenStream(null);
      store.setScreenSharing(false);
      store.setScreenShareStartedAt(null);
      store.setScreenShareNotice(null);
      socket.emit(SocketEvents.ScreenShareStop, { voiceChannelId: activeVoiceChannelId });
      return;
    }

    // SfuMediaManager.startScreenShare encodes THREE simulcast layers simultaneously (for
    // per-viewer quality adaptation), which is real sustained CPU work on the sharer's own
    // machine — at 4K60 that was enough to drop frames at the SOURCE regardless of any
    // viewer's network. Standard (1080p, the safe default) still outresolves the
    // ~1100px-wide display area; High (4K) is opt-in for people whose hardware can handle
    // three layers of it, picked in Settings → Screen Share Quality.
    if (!activeMediaManager.isReady) {
      store.setScreenShareNotice(
        tr("Стриймът не може да тръгне: няма връзка с гласовия сървър. Излез и влез пак в канала (или рефрешни).", "The stream can't start: no connection to the voice server. Leave and rejoin the channel (or refresh)."),
      );
      return;
    }

    const quality = useVoiceStore.getState().screenShareQuality;
    const mode = useVoiceStore.getState().screenShareMode;
    let desktopAudioMode: "native" | "native-all" | "loopback" | "none" | undefined;
    // Our own PCM track (the desktop app's capture): per-app / all-but-ours ("native") or the whole output ("native-all").
    const nativeLike = () => desktopAudioMode === "native" || desktopAudioMode === "native-all";
    let desktopIsScreen = false;
    let desktopChoiceId: string | null = null;
    // Desktop app: pick the screen/window ourselves (browsers show their own native picker).
    if (window.shmirkaDesktop) {
      const choice = await requestDesktopScreenSource();
      if (!choice) return; // cancelled
      desktopChoiceId = choice.id;
      desktopIsScreen = choice.id.startsWith("screen:");
      desktopAudioMode = await window.shmirkaDesktop.selectScreenSource(choice.id, choice.audio);
    }
    screenAudioWhy = "";
    let captureError = "";
    let screenStream: MediaStream;
    try {
      screenStream = await captureDisplay(quality);
    } catch (err) {
      const name = (err as DOMException)?.name;
      if (name === "NotAllowedError" && !window.shmirkaDesktop) return; // cancelled in the browser picker
      console.error("screen capture failed", err);
      captureError = [name, (err as Error)?.message].filter(Boolean).join(": ").slice(0, 80);
      if (nativeLike()) stopNativeAppAudio();
      // Retries without the size/fps/audio wishes. On some PCs the sound part (no playback device, a broken
      // loopback driver, own-audio exclusion not supported) or the 60 fps / size constraints make the whole
      // capture fail. Desktop app: first once more WITH sound (plain constraints; per-app sound doesn't even
      // ride on getDisplayMedia), only then video alone — it used to drop the sound at once.
      let retried: MediaStream | null = null;
      if (window.shmirkaDesktop && desktopChoiceId && desktopAudioMode && desktopAudioMode !== "none") {
        try {
          desktopAudioMode = await window.shmirkaDesktop.selectScreenSource(desktopChoiceId, true);
          retried = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: desktopAudioMode === "loopback" });
        } catch (errA) {
          console.error("screen capture retry with sound failed", errA);
          if (nativeLike()) stopNativeAppAudio();
        }
      }
      try {
        if (retried) {
          screenStream = retried;
        } else {
          if (window.shmirkaDesktop && desktopChoiceId) {
            await window.shmirkaDesktop.selectScreenSource(desktopChoiceId, false);
          }
          screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
          desktopAudioMode = "none";
          screenAudioWhy = `capture:${captureError}`;
        }
      } catch (err2) {
        const name2 = (err2 as DOMException)?.name;
        if (name2 === "NotAllowedError" && !window.shmirkaDesktop) return;
        console.error("screen capture retry failed", err2);
        const detail = [name, (err as Error)?.message].filter(Boolean).join(": ").slice(0, 160);
        store.setScreenShareNotice(
          `${tr("Заснемането на екрана не тръгна", "Screen capture didn't start")} (${detail || tr("грешка", "error")}). ${tr("Опитай друг екран/прозорец", "Try another screen/window")}${
            window.shmirkaDesktop ? tr(" или рестартирай приложението", " or restart the app") : ""
          }.`,
        );
        return;
      }
    }
    // Desktop app with per-app capture: add the shared program's own sound as the stream's audio track.
    if (nativeLike()) {
      // (2026-12-25) The voice filter runs in BOTH native modes: "all sound but ours" (Win 11 screen) still carried the
      // voices for a friend — audio software that re-plays our sound through its own process (SteelSeries Sonar,
      // Voicemeeter, Nahimic, …) isn't "us" to Windows. The filter subtracts only once it has locked onto the voices
      // in the capture; a capture without them leaves it searching and touches nothing.
      const appAudioTrack = await startNativeAppAudio({ removeVoices: true });
      if (appAudioTrack) screenStream.addTrack(appAudioTrack);
      else screenAudioWhy = `native:${nativeAppAudioError() || "?"}`;
    }
    screenAudioMode = !window.shmirkaDesktop
      ? "browser"
      : desktopAudioMode === "native-all"
        ? "whole"
        : desktopAudioMode === "native"
          ? desktopIsScreen
            ? "all-but-us"
            : "app"
          : desktopAudioMode ?? "";
    if (!screenAudioWhy && screenStream.getAudioTracks().length === 0) {
      screenAudioWhy = !window.shmirkaDesktop
        ? "browser"
        : desktopAudioMode === undefined
          ? "oldshell"
          : desktopAudioMode === "loopback"
            ? "loopback"
            : desktopAudioMode === "none"
              ? "off"
              : "unknown";
    }
    // 🎮 a whole screen never carries our own app's sound (that keeps the voices out) — so the games' music and
    // effects are mixed in here. A window of another program, or a desktop "loopback" / "native-all" (whole system,
    // our games included), needs nothing.
    const wholeScreen = window.shmirkaDesktop
      ? desktopAudioMode === "native" && desktopIsScreen
      : screenStream.getVideoTracks()[0]?.getSettings().displaySurface === "monitor";
    if (wholeScreen) mixGameAudio(screenStream);
    store.setLocalScreenStream(screenStream, desktopIsScreen || screenStream.getVideoTracks()[0]?.getSettings().displaySurface === "monitor");
    store.setScreenSharing(true);
    // Browsers only hand over audio if the picker option for it was ticked and the surface
    // supports it (a Chrome tab, or the entire screen on Windows) — never for a plain window,
    // and Firefox never. Viewers silently get a video with no sound, so tell the sharer.
    const sharedSurface = screenStream.getVideoTracks()[0]?.getSettings().displaySurface;
    store.setScreenShareNotice(
      screenStream.getAudioTracks().length > 0
        ? null
        : sharedSurface === "window"
          ? tr("Стриймът е БЕЗ звук: браузърът не дава звук от прозорец (напр. игра). Спри и сподели „Цял екран“ с отметка „Share system audio“ — или ползвай десктоп приложението, което хваща звука само на играта.", "The stream has NO sound: browsers don't give sound from a window (e.g. a game). Stop and share \"Entire screen\" with \"Share system audio\" ticked — or use the desktop app, which captures just the game's sound.")
          : tr("Стриймът е БЕЗ звук. Спри и сподели отново, като отметнеш „Share audio“ / „Share system audio“ в прозореца за избор.", "The stream has NO sound. Stop and share again with \"Share audio\" / \"Share system audio\" ticked in the picker."),
    );
    try {
      await activeMediaManager.startScreenShare(screenStream, quality, mode, useVoiceStore.getState().screenShareSimulcast);
    } catch (err) {
      console.error("screen share produce failed", err);
      screenStream.getTracks().forEach((t) => t.stop());
      stopNativeAppAudio();
      stopGameAudioMix();
      store.setLocalScreenStream(null);
      store.setScreenSharing(false);
      store.setScreenShareNotice(tr("Стриймът не тръгна (гласовият сървър го отказа). Опитай пак; ако пак не става — излез и влез в канала.", "The stream didn't start (the voice server refused it). Try again; if it still fails — leave and rejoin the channel."));
      return;
    }
    store.setScreenShareStartedAt(Date.now());

    const displaySurface = screenStream.getVideoTracks()[0]?.getSettings().displaySurface;
    const label =
      displaySurface === "monitor"
        ? "Entire Screen"
        : displaySurface === "window"
          ? "a Window"
          : displaySurface === "browser"
            ? "a Browser Tab"
            : null;
    socket.emit(SocketEvents.ScreenShareStart, { voiceChannelId: activeVoiceChannelId, label });
    lastScreenShareLabel = label;

    screenStream.getVideoTracks()[0].onended = () => {
      void toggleScreenShare();
    };
    startShareWatchdog(() => {
      if (useVoiceStore.getState().isScreenSharing) void toggleScreenShare();
    });
  }, [store]);

  const setScreenShareQuality = useCallback((quality: "low" | "standard" | "high") => {
    store.setScreenShareQuality(quality);
  }, [store]);

  const setScreenShareMode = useCallback((mode: "smooth" | "sharp") => {
    store.setScreenShareMode(mode);
  }, [store]);

  // Native browser constraints — changing these mid-call would need re-acquiring the mic
  // track, so (like the mic device picker above) they just persist and take effect next
  // join, kept consistent with that existing behavior/messaging.
  const setEchoCancellationEnabled = useCallback((enabled: boolean) => {
    persistEchoCancellationEnabled(enabled);
  }, []);
  const setNoiseSuppressionEnabled = useCallback((enabled: boolean) => {
    persistNoiseSuppressionEnabled(enabled);
  }, []);
  const setAutoGainControlEnabled = useCallback((enabled: boolean) => {
    persistAutoGainControlEnabled(enabled);
  }, []);

  // Our own Web Audio nodes — these DO apply live to whatever call is already active.
  const setHighpassFilterEnabled = useCallback((enabled: boolean) => {
    persistHighpassFilterEnabled(enabled);
    activeMicProcessing?.setHighpassEnabled(enabled);
  }, []);
  const setAiNoiseSuppressionEnabled = useCallback((enabled: boolean) => {
    persistAiNoiseSuppressionEnabled(enabled);
    activeMicProcessing?.setAiSuppressionEnabled(enabled);
  }, []);
  const setVoiceOnlyEnabled = useCallback((enabled: boolean) => {
    persistVoiceOnlyEnabled(enabled);
    activeMicProcessing?.setVoiceOnlyEnabled(enabled);
  }, []);
  const setNoiseGateEnabled = useCallback((enabled: boolean) => {
    persistNoiseGateEnabled(enabled);
    activeMicProcessing?.setNoiseGateEnabled(enabled);
  }, []);
  const setNoiseGateSensitivity = useCallback((sensitivity: number) => {
    persistNoiseGateSensitivity(sensitivity);
    activeMicProcessing?.setNoiseGateSensitivity(sensitivity);
  }, []);

  const addMusic = useCallback((url: string) => {
    const { activeVoiceChannelId } = useVoiceStore.getState();
    if (!activeVoiceChannelId) return;
    // Plain text is a valid input now (title search) — only reject something that looks
    // like a URL but isn't a YouTube link we can parse, catching that instantly instead of
    // waiting on a round trip to the server just to find out the same thing.
    const looksLikeUrl = /^https?:\/\//i.test(url.trim());
    if (looksLikeUrl && !extractYoutubeId(url)) {
      useMusicStore.getState().setAddError("invalid-url");
      return;
    }
    useMusicStore.getState().setAddError(null);
    getSocket()?.emit(SocketEvents.MusicAdd, { voiceChannelId: activeVoiceChannelId, url });
  }, []);

  const removeMusic = useCallback((itemId: string) => {
    const { activeVoiceChannelId } = useVoiceStore.getState();
    if (!activeVoiceChannelId) return;
    getSocket()?.emit(SocketEvents.MusicRemove, { voiceChannelId: activeVoiceChannelId, itemId });
  }, []);

  const playMusic = useCallback(() => {
    const { activeVoiceChannelId } = useVoiceStore.getState();
    if (!activeVoiceChannelId) return;
    getSocket()?.emit(SocketEvents.MusicPlay, { voiceChannelId: activeVoiceChannelId });
  }, []);

  const pauseMusic = useCallback(() => {
    const { activeVoiceChannelId } = useVoiceStore.getState();
    if (!activeVoiceChannelId) return;
    getSocket()?.emit(SocketEvents.MusicPause, { voiceChannelId: activeVoiceChannelId });
  }, []);

  const skipMusic = useCallback(() => {
    const { activeVoiceChannelId } = useVoiceStore.getState();
    if (!activeVoiceChannelId) return;
    getSocket()?.emit(SocketEvents.MusicSkip, { voiceChannelId: activeVoiceChannelId });
  }, []);

  const seekMusic = useCallback((positionSeconds: number) => {
    const { activeVoiceChannelId } = useVoiceStore.getState();
    if (!activeVoiceChannelId) return;
    getSocket()?.emit(SocketEvents.MusicSeek, { voiceChannelId: activeVoiceChannelId, positionSeconds });
  }, []);

  return {
    joinVoiceChannel,
    leaveVoiceChannel,
    toggleMute,
    toggleDeafen,
    toggleScreenShare,
    toggleCamera,
    setMicMode,
    setPushToTalkKey,
    setScreenShareQuality,
    setScreenShareMode,
    setEchoCancellationEnabled,
    setNoiseSuppressionEnabled,
    setAutoGainControlEnabled,
    setHighpassFilterEnabled,
    setAiNoiseSuppressionEnabled,
    setNoiseGateEnabled,
    setNoiseGateSensitivity,
    setVoiceOnlyEnabled,
    addMusic,
    removeMusic,
    playMusic,
    pauseMusic,
    skipMusic,
    seekMusic,
  };
}
