// Desktop app only: turns the raw PCM the native shell captures for the shared window/screen
// (16-bit stereo 48 kHz, see desktop/appAudio.js) into a MediaStreamTrack that can be added to the
// screen-share stream next to the video.
//
// Voice removal (every native mode: Windows 10 whole-PC capture, or audio software re-playing our sound): the voices
// this page plays are fed into the worklet, one person per input, and taken back out of the capture (see
// appAudioWorklet.ts), so viewers don't hear themselves.
import { PCM_WORKLET_SOURCE, VOICE_SLOTS } from "./appAudioWorklet";
import { useVoiceStore } from "../store/voiceStore";


let context: AudioContext | null = null;
let unsubscribe: (() => void) | null = null;
let lastError = "";
let stopVoiceRef: (() => void) | null = null;
export type VoiceRemovalInfo = {
  delayMs: number;
  conf: number;
  /** dB of the voices taken out (the weakest voice that was heard), -1 = nobody talked in the last 2 s. */
  erle: number;
  /** voices whose delay was found */
  found?: number;
  voices?: { slot: number; delayMs: number; erle: number; lvl: number }[];
};
let aecInfo: VoiceRemovalInfo | null = null;

/** How the voice removal is doing (null = not running): delay found, its confidence, dB taken out. */
export function nativeVoiceRemovalInfo() {
  return aecInfo;
}

// Feeds every peer's voice (at the volume this page plays it) into its OWN worklet input: each person's <audio>
// element is its own playout pipeline with its own delay, so the worklet finds and removes them one by one.
// More people than inputs share the last one.
function feedVoices(ctx: AudioContext, node: AudioWorkletNode) {
  const wired = new Map<string, { stream: MediaStream; src: MediaStreamAudioSourceNode; gain: GainNode; slot: number }>();
  const used = new Map<number, number>(); // slot -> people in it
  const takeSlot = () => {
    for (let s = 0; s < VOICE_SLOTS - 1; s++) if (!used.get(s)) return s;
    return VOICE_SLOTS - 1;
  };
  const unwire = (w: { src: MediaStreamAudioSourceNode; gain: GainNode; slot: number }) => {
    w.src.disconnect();
    w.gain.disconnect();
    const n = (used.get(w.slot) ?? 1) - 1;
    used.set(w.slot, n);
    if (n <= 0) node.port.postMessage({ reset: w.slot });
  };
  const sync = () => {
    const s = useVoiceStore.getState();
    const seen = new Set<string>();
    for (const peer of s.peers.values()) {
      if (!peer.audioStream || peer.audioStream.getAudioTracks().length === 0) continue;
      seen.add(peer.socketId);
      let w = wired.get(peer.socketId);
      if (w && w.stream !== peer.audioStream) {
        unwire(w);
        wired.delete(peer.socketId);
        w = undefined;
      }
      if (!w) {
        try {
          const slot = takeSlot();
          const src = ctx.createMediaStreamSource(peer.audioStream);
          const gain = ctx.createGain();
          gain.channelCount = 1;
          gain.channelCountMode = "explicit";
          src.connect(gain).connect(node, 0, slot);
          used.set(slot, (used.get(slot) ?? 0) + 1);
          if (used.get(slot) === 1) node.port.postMessage({ reset: slot });
          w = { stream: peer.audioStream, src, gain, slot };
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
      unwire(w);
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
      numberOfInputs: removeVoices ? VOICE_SLOTS : 0,
      channelCount: 1,
      channelCountMode: "explicit",
      outputChannelCount: [2],
      processorOptions: { aec: removeVoices },
    });
    if (removeVoices) {
      stopVoiceRef = feedVoices(ctx, node);
      aecInfo = { delayMs: -1, conf: 0, erle: -1 };
      let logged = -2;
      node.port.onmessage = (e) => {
        aecInfo = e.data;
        const d = aecInfo?.found ?? (aecInfo && aecInfo.delayMs >= 0 ? 1 : 0);
        if (d !== logged) {
          logged = d;
          console.info("[stream-aec]", JSON.stringify(aecInfo));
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
