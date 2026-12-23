// Desktop app only: turns the raw PCM the native shell captures for the shared window/screen
// (16-bit stereo 48 kHz, see desktop/appAudio.js) into a MediaStreamTrack that can be added to the
// screen-share stream next to the video.
//
// "native-all" (Windows 10: the whole PC's sound, the call's voices included): the voices this page plays are fed
// into the worklet as a reference and taken back out of the capture (see appAudioWorklet.ts), so viewers don't
// hear themselves.
import { PCM_WORKLET_SOURCE } from "./appAudioWorklet";
import { useVoiceStore } from "../store/voiceStore";


let context: AudioContext | null = null;
let unsubscribe: (() => void) | null = null;
let lastError = "";
let stopVoiceRef: (() => void) | null = null;
let aecInfo: { delayMs: number; conf: number; erle: number } | null = null;

/** How the voice removal is doing (null = not running): delay found, its confidence, dB taken out. */
export function nativeVoiceRemovalInfo() {
  return aecInfo;
}

// Feeds every peer's voice (at the volume this page plays it) into the worklet's input.
function feedVoices(ctx: AudioContext, node: AudioWorkletNode) {
  const bus = ctx.createGain();
  bus.channelCount = 1;
  bus.channelCountMode = "explicit";
  bus.connect(node);
  const wired = new Map<string, { stream: MediaStream; src: MediaStreamAudioSourceNode; gain: GainNode }>();
  const sync = () => {
    const s = useVoiceStore.getState();
    const seen = new Set<string>();
    for (const peer of s.peers.values()) {
      if (!peer.audioStream || peer.audioStream.getAudioTracks().length === 0) continue;
      seen.add(peer.socketId);
      let w = wired.get(peer.socketId);
      if (w && w.stream !== peer.audioStream) {
        w.src.disconnect();
        w.gain.disconnect();
        w = undefined;
      }
      if (!w) {
        try {
          const src = ctx.createMediaStreamSource(peer.audioStream);
          const gain = ctx.createGain();
          src.connect(gain).connect(bus);
          w = { stream: peer.audioStream, src, gain };
          wired.set(peer.socketId, w);
        } catch {
          continue;
        }
      }
      // same as VoiceAudioBridge's <audio>: volume 0..100 %, muted / deafened = silent
      const vol = s.isDeafened || peer.localMuted ? 0 : Math.min(Math.max(peer.localVolume, 0), 100) / 100;
      w.gain.gain.value = vol;
    }
    for (const [id, w] of wired) {
      if (seen.has(id)) continue;
      w.src.disconnect();
      w.gain.disconnect();
      wired.delete(id);
    }
  };
  sync();
  const unsub = useVoiceStore.subscribe(sync);
  return () => {
    unsub();
    for (const w of wired.values()) {
      w.src.disconnect();
      w.gain.disconnect();
    }
    wired.clear();
    bus.disconnect();
  };
}

/** Why the last startNativeAppAudio() gave no track ("" = it worked). */
export function nativeAppAudioError() {
  return lastError;
}

/** Starts feeding the native capture into a new audio track. Resolves null if it can't be set up. */
export async function startNativeAppAudio(opts: { removeVoices?: boolean } = {}): Promise<MediaStreamTrack | null> {
  const desktop = window.shmirkaDesktop;
  lastError = "";
  if (!desktop || typeof desktop.onAppAudio !== "function") {
    lastError = "no onAppAudio";
    return null;
  }
  releaseLocal();
  try {
    const ctx = new AudioContext({ sampleRate: 48000 });
    const url = URL.createObjectURL(new Blob([PCM_WORKLET_SOURCE], { type: "application/javascript" }));
    try {
      await ctx.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }
    const removeVoices = !!opts.removeVoices;
    const node = new AudioWorkletNode(ctx, "shmirka-pcm-player", {
      numberOfInputs: removeVoices ? 1 : 0,
      outputChannelCount: [2],
      processorOptions: { aec: removeVoices },
    });
    if (removeVoices) {
      stopVoiceRef = feedVoices(ctx, node);
      aecInfo = { delayMs: -1, conf: 0, erle: 0 };
      let logged = -2;
      node.port.onmessage = (e) => {
        aecInfo = e.data;
        const d = Math.round(aecInfo?.delayMs ?? -1);
        if (Math.abs(d - logged) > 2) {
          logged = d;
          console.info("[stream-aec]", aecInfo);
        }
      };
    }
    const destination = ctx.createMediaStreamDestination();
    node.connect(destination);
    context = ctx;
    unsubscribe = desktop.onAppAudio((data) => {
      // Copy into a fresh ArrayBuffer and hand it over to the audio thread.
      const copy = data.slice().buffer;
      node.port.postMessage(copy, [copy]);
    });
    const track = destination.stream.getAudioTracks()[0] ?? null;
    if (!track) lastError = "no track";
    return track;
  } catch (err) {
    console.warn("native app audio unavailable", err);
    lastError = [(err as Error)?.name, (err as Error)?.message].filter(Boolean).join(": ").slice(0, 80) || "error";
    stopNativeAppAudio();
    return null;
  }
}

// Tears down the page side only (the shell keeps capturing) — used when (re)starting.
function releaseLocal() {
  stopVoiceRef?.();
  stopVoiceRef = null;
  aecInfo = null;
  unsubscribe?.();
  unsubscribe = null;
  void context?.close();
  context = null;
}

/** Stops the page side and tells the shell to stop capturing. */
export function stopNativeAppAudio() {
  releaseLocal();
  // Older installed desktop shells don't have this method; never let that break leaving a call.
  try {
    window.shmirkaDesktop?.stopAppAudio?.();
  } catch {
    // ignore
  }
}
