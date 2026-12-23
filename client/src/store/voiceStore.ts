import type { VoicePeerInfo } from "@discord-clone/shared";
import type { ScreenShareStats } from "../webrtc/SfuMediaManager";
import { create } from "zustand";
import {
  getMicMode,
  getPeerVolume,
  getPreferredSpeakerDeviceId,
  getPushToTalkKey,
  DEFAULT_PEER_VOLUME,
  getScreenShareQuality,
  getScreenShareSimulcast,
  setScreenShareSimulcast as persistScreenShareSimulcast,
  getScreenShareMode,
  setScreenShareMode as persistScreenShareMode,
  type ScreenShareMode,
  setMicMode as persistMicMode,
  setPeerVolume,
  setPreferredSpeakerDeviceId,
  setPushToTalkKey as persistPushToTalkKey,
  setScreenShareQuality as persistScreenShareQuality,
  type MicMode,
  type ScreenShareQuality,
} from "../webrtc/devicePrefs";

export interface RemotePeer {
  userId: string;
  username: string;
  avatarUrl: string | null;
  socketId: string;
  audioStream: MediaStream | null;
  screenStream: MediaStream | null;
  cameraStream: MediaStream | null;
  isMuted: boolean;
  isDeafened: boolean;
  isScreenSharing: boolean;
  screenShareLabel: string | null;
  // Local-only: this viewer's personal volume/mute for this peer, never synced to the
  // server or other clients (distinct from isMuted, which reflects the peer's own mic).
  localVolume: number;
  localMuted: boolean;
  // Per-peer, since in a mesh call quality to one person is independent of quality to
  // another — a single global indicator can't represent that.
  connectionQuality: ConnectionQuality;
  // Quality judged from packet loss on what this peer sends us (rttMs is THEIR own ping to the SFU).
  lossQuality: ConnectionQuality;
  rttMs: number | null;
}

export type ConnectionQuality = "good" | "medium" | "poor" | "unknown";

interface VoiceState {
  activeVoiceChannelId: string | null;
  localStream: MediaStream | null;
  localScreenStream: MediaStream | null;
  /** Our share is a whole monitor — watching it on that same monitor makes a hall of mirrors. */
  localScreenIsMonitor: boolean;
  localCameraStream: MediaStream | null;
  isCameraOn: boolean;
  isMuted: boolean;
  isDeafened: boolean;
  isScreenSharing: boolean;
  // Shown to the sharer when the capture came back without an audio track.
  screenShareNotice: string | null;
  /** 🎤 the noise-removing mic the call uses (NVIDIA Broadcast, Sonar…; denoiseMic.ts) — null = ordinary mic + our filter */
  micDenoiser: string | null;
  setMicDenoiser: (name: string | null) => void;
  peers: Map<string, RemotePeer>;
  preferredSpeakerId: string;
  connectionQuality: ConnectionQuality;
  // This client's own ping to the SFU.
  localRttMs: number | null;
  // Diagnostics other people's screen shares report about themselves (keyed by socket id).
  remoteStreamStats: Map<string, RemoteStreamStats>;
  // Lightweight roster per voice channel (name/avatar/mute, no media) — covers channels
  // the local user hasn't joined, so the sidebar can show who's already in them.
  channelOccupants: Map<string, VoicePeerInfo[]>;
  micMode: MicMode;
  pushToTalkKey: string | null;
  // Whether the push-to-talk key is currently held — irrelevant in voice-activation mode.
  isPushToTalkActive: boolean;
  screenShareQuality: ScreenShareQuality;
  screenShareMode: ScreenShareMode;
  screenShareSimulcast: boolean;
  // When the local screen share began (ms since epoch) — drives the LIVE timer.
  screenShareStartedAt: number | null;

  setActiveVoiceChannel: (id: string | null) => void;
  setLocalStream: (stream: MediaStream | null) => void;
  setLocalScreenStream: (stream: MediaStream | null, isMonitor?: boolean) => void;
  setMuted: (muted: boolean) => void;
  setDeafened: (deafened: boolean) => void;
  setScreenSharing: (sharing: boolean) => void;
  setLocalCameraStream: (stream: MediaStream | null) => void;
  setCameraOn: (on: boolean) => void;
  setScreenShareNotice: (notice: string | null) => void;
  upsertPeer: (peer: Partial<RemotePeer> & { socketId: string }) => void;
  removePeer: (socketId: string) => void;
  setPeerLocalVolume: (socketId: string, volume: number) => void;
  setPeerLocalMuted: (socketId: string, muted: boolean) => void;
  setPreferredSpeakerId: (deviceId: string) => void;
  setConnectionQuality: (quality: ConnectionQuality) => void;
  setPeerQuality: (socketId: string, lossQuality: ConnectionQuality) => void;
  setPeerRtt: (socketId: string, rttMs: number | null) => void;
  setLocalRtt: (rttMs: number | null) => void;
  setRemoteStreamStats: (socketId: string, stats: RemoteStreamStats | null) => void;
  setChannelOccupants: (voiceChannelId: string, peers: VoicePeerInfo[]) => void;
  setMicMode: (mode: MicMode) => void;
  setPushToTalkKey: (code: string | null) => void;
  setPushToTalkActive: (active: boolean) => void;
  setScreenShareQuality: (quality: ScreenShareQuality) => void;
  setScreenShareMode: (mode: ScreenShareMode) => void;
  setScreenShareSimulcast: (on: boolean) => void;
  setScreenShareStartedAt: (at: number | null) => void;
  reset: () => void;
}

export interface RemoteStreamStats extends ScreenShareStats {
  targetFps: number;
}

function emptyPeer(socketId: string): RemotePeer {
  return {
    userId: "",
    username: "",
    avatarUrl: null,
    socketId,
    audioStream: null,
    screenStream: null,
    cameraStream: null,
    isMuted: false,
    isDeafened: false,
    isScreenSharing: false,
    screenShareLabel: null,
    localVolume: DEFAULT_PEER_VOLUME,
    localMuted: false,
    connectionQuality: "unknown",
    lossQuality: "good",
    rttMs: null,
  };
}

const QUALITY_RANK: Record<ConnectionQuality, number> = { good: 0, medium: 1, poor: 2, unknown: 0 };

// A peer's displayed quality = the worse of their own ping to the SFU and the packet loss we see
// on what they send. Until their first ping arrives it stays "unknown" (connecting).
function withCombinedQuality(peer: RemotePeer): RemotePeer {
  if (peer.rttMs === null) return { ...peer, connectionQuality: peer.lossQuality === "good" ? "unknown" : peer.lossQuality };
  const rttQuality: ConnectionQuality = peer.rttMs > 300 ? "poor" : peer.rttMs > 150 ? "medium" : "good";
  const worst = QUALITY_RANK[rttQuality] >= QUALITY_RANK[peer.lossQuality] ? rttQuality : peer.lossQuality;
  return { ...peer, connectionQuality: worst };
}

export const useVoiceStore = create<VoiceState>((set) => ({
  activeVoiceChannelId: null,
  localStream: null,
  localScreenStream: null,
  localScreenIsMonitor: false,
  localCameraStream: null,
  isCameraOn: false,
  isMuted: false,
  isDeafened: false,
  isScreenSharing: false,
  screenShareNotice: null,
  micDenoiser: null,
  setMicDenoiser: (micDenoiser) => set({ micDenoiser }),
  peers: new Map(),
  preferredSpeakerId: getPreferredSpeakerDeviceId() ?? "",
  connectionQuality: "unknown",
  localRttMs: null,
  remoteStreamStats: new Map(),
  channelOccupants: new Map(),
  micMode: getMicMode(),
  pushToTalkKey: getPushToTalkKey(),
  isPushToTalkActive: false,
  screenShareQuality: getScreenShareQuality(),
  screenShareMode: getScreenShareMode(),
  screenShareSimulcast: getScreenShareSimulcast(),
  screenShareStartedAt: null,

  setActiveVoiceChannel: (id) => set({ activeVoiceChannelId: id }),
  setLocalStream: (stream) => set({ localStream: stream }),
  setLocalScreenStream: (stream, isMonitor = false) => set({ localScreenStream: stream, localScreenIsMonitor: !!stream && isMonitor }),
  setMuted: (muted) => set({ isMuted: muted }),
  setDeafened: (deafened) => set({ isDeafened: deafened }),
  setScreenSharing: (sharing) => set({ isScreenSharing: sharing }),
  setLocalCameraStream: (stream) => set({ localCameraStream: stream }),
  setCameraOn: (on) => set({ isCameraOn: on }),
  setScreenShareNotice: (screenShareNotice) => set({ screenShareNotice }),

  upsertPeer: (partial) =>
    set((s) => {
      const peers = new Map(s.peers);
      const existing = peers.get(partial.socketId);
      const merged = { ...(existing ?? emptyPeer(partial.socketId)), ...partial };
      // Only on first sight of this peer (this session) — once localVolume is live in the
      // store, later upserts (mute toggles, screen-share labels, ...) must not stomp back
      // over a volume the user may have just adjusted. userId is what the saved volume is
      // keyed by, so there's nothing to look up until it's actually known.
      if (!existing && partial.userId) {
        merged.localVolume = getPeerVolume(partial.userId);
      }
      peers.set(partial.socketId, merged);
      return { peers };
    }),

  removePeer: (socketId) =>
    set((s) => {
      const peers = new Map(s.peers);
      peers.delete(socketId);
      const remoteStreamStats = new Map(s.remoteStreamStats);
      remoteStreamStats.delete(socketId);
      return { peers, remoteStreamStats };
    }),

  setRemoteStreamStats: (socketId, stats) =>
    set((s) => {
      const remoteStreamStats = new Map(s.remoteStreamStats);
      if (stats) remoteStreamStats.set(socketId, stats);
      else remoteStreamStats.delete(socketId);
      return { remoteStreamStats };
    }),

  setPeerLocalVolume: (socketId, volume) =>
    set((s) => {
      const peers = new Map(s.peers);
      const existing = peers.get(socketId);
      if (existing) {
        peers.set(socketId, { ...existing, localVolume: volume });
        if (existing.userId) setPeerVolume(existing.userId, volume);
      }
      return { peers };
    }),

  setPeerLocalMuted: (socketId, muted) =>
    set((s) => {
      const peers = new Map(s.peers);
      const existing = peers.get(socketId);
      if (existing) peers.set(socketId, { ...existing, localMuted: muted });
      return { peers };
    }),

  setPreferredSpeakerId: (deviceId) => {
    setPreferredSpeakerDeviceId(deviceId || null);
    set({ preferredSpeakerId: deviceId });
  },

  setConnectionQuality: (quality) => set({ connectionQuality: quality }),

  setPeerQuality: (socketId, lossQuality) =>
    set((s) => {
      const existing = s.peers.get(socketId);
      if (!existing || existing.lossQuality === lossQuality) return s; // unchanged: no re-render
      const peers = new Map(s.peers);
      peers.set(socketId, withCombinedQuality({ ...existing, lossQuality }));
      return { peers };
    }),

  setPeerRtt: (socketId, rttMs) =>
    set((s) => {
      const existing = s.peers.get(socketId);
      if (!existing || existing.rttMs === rttMs) return s; // unchanged: no re-render
      const peers = new Map(s.peers);
      peers.set(socketId, withCombinedQuality({ ...existing, rttMs }));
      return { peers };
    }),

  setLocalRtt: (rttMs) => set({ localRttMs: rttMs }),

  setChannelOccupants: (voiceChannelId, peers) =>
    set((s) => {
      const channelOccupants = new Map(s.channelOccupants);
      channelOccupants.set(voiceChannelId, peers);
      return { channelOccupants };
    }),

  setMicMode: (mode) => {
    persistMicMode(mode);
    set({ micMode: mode, isPushToTalkActive: false });
  },

  setPushToTalkKey: (code) => {
    persistPushToTalkKey(code);
    set({ pushToTalkKey: code });
  },

  setPushToTalkActive: (active) => set({ isPushToTalkActive: active }),

  setScreenShareQuality: (quality) => {
    persistScreenShareQuality(quality);
    set({ screenShareQuality: quality });
  },

  setScreenShareMode: (mode) => {
    persistScreenShareMode(mode);
    set({ screenShareMode: mode });
  },

  setScreenShareSimulcast: (on) => {
    persistScreenShareSimulcast(on);
    set({ screenShareSimulcast: on });
  },

  setScreenShareStartedAt: (at) => set({ screenShareStartedAt: at }),

  reset: () =>
    set({
      activeVoiceChannelId: null,
      localStream: null,
      localScreenStream: null,
      localCameraStream: null,
      isCameraOn: false,
      isMuted: false,
      screenShareNotice: null,
      micDenoiser: null,
      isDeafened: false,
      isScreenSharing: false,
      screenShareStartedAt: null,
      remoteStreamStats: new Map(),
      peers: new Map(),
      connectionQuality: "unknown",
      isPushToTalkActive: false,
    }),
}));

/** My mic is actually going out (not muted, and in push-to-talk mode the key is held). */
export const isTransmitting = (s: { isMuted: boolean; micMode: string; isPushToTalkActive: boolean }) =>
  !s.isMuted && (s.micMode !== "push-to-talk" || s.isPushToTalkActive);
