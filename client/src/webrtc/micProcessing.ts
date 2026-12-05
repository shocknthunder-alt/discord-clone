// Builds a Web Audio processing chain for the local mic — highpass filter + a noise gate —
// and produces a second MediaStream carrying the *processed* output, which is what actually
// gets sent to the SFU. The raw getUserMedia stream is left completely alone (still used for
// local self-speaking-indicator detection, and muting still works by disabling its track,
// which correctly propagates silence through this graph too — see controls.destroy below).
//
// The gate runs inside an AudioWorklet, i.e. on the audio thread. The previous version measured
// the level from requestAnimationFrame, which the browser stops while the window is in the
// background (minimised, behind a fullscreen game) — the gate then froze open and every breath
// and keystroke went out. The worklet also delays the audio by a few ms ("lookahead") so the gate
// is already open when a word starts, which lets the threshold be stricter without clipping words.

import { createGtcrnNode } from "./gtcrn";
import { loadRnnoiseWorkletSource, RNNOISE_PROCESSOR_NAME } from "./rnnoise";

export interface MicProcessingOptions {
  aiSuppressionEnabled: boolean;
  /** Only let audio out while RNNoise detects speech (keyboard clicks between words are cut). */
  voiceOnlyEnabled: boolean;
  highpassEnabled: boolean;
  noiseGateEnabled: boolean;
  noiseGateSensitivity: number; // 0-100, see devicePrefs.ts
  /**
   * The mic itself already removes noise (NVIDIA Broadcast, SteelSeries Sonar, AMD Noise Suppression, Krisp — see
   * denoiseMic.ts): our AI cleaning is skipped so the voice isn't cleaned twice; "Само глас" still works.
   */
  externalDenoiser?: boolean;
}

export interface MicProcessingHandle {
  outputTrack: MediaStreamTrack;
  setHighpassEnabled: (enabled: boolean) => void;
  setAiSuppressionEnabled: (enabled: boolean) => void;
  setVoiceOnlyEnabled: (enabled: boolean) => void;
  setNoiseGateEnabled: (enabled: boolean) => void;
  setNoiseGateSensitivity: (sensitivity: number) => void;
  destroy: () => void;
  /** what the audio goes through right now, e.g. ["highpass", "gtcrn", "rnnoise:vad", "gate"] (diagnostics, tests) */
  chain: () => string[];
}

// sensitivity 0 -> -30dB (only loud, clearly-intentional speech opens the gate)
// sensitivity 100 -> -60dB (opens easily, picks up quieter speech too)
function sensitivityToThresholdDb(sensitivity: number): number {
  const clamped = Math.min(Math.max(sensitivity, 0), 100);
  return -60 + ((100 - clamped) / 100) * 30;
}

// The gate closes this far BELOW the level that opened it (hysteresis): speech has to be
// clearly above the threshold to open, but may trail off quietly without being chopped, while
// breathing hovering around the threshold doesn't make the gate flutter.
const CLOSE_BELOW_OPEN_DB = 6;

const GATE_WORKLET_SOURCE = `
class GateProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.enabled = true;
    this.openDb = -40;
    this.closeDb = -46;
    this.isOpen = false;
    this.holdLeft = 0;
    this.gain = 1;
    this.power = 0;
    // 20 ms level window, 5 ms attack, 80 ms release, 200 ms hold, 25 ms lookahead.
    this.levelCoef = Math.exp(-1 / (sampleRate * 0.02));
    this.attackCoef = 1 - Math.exp(-1 / (sampleRate * 0.005));
    this.releaseCoef = 1 - Math.exp(-1 / (sampleRate * 0.08));
    this.holdSamples = Math.round(sampleRate * 0.2);
    this.delay = new Float32Array(Math.round(sampleRate * 0.025) + 1);
    this.pos = 0;
    this.port.onmessage = (e) => {
      const m = e.data;
      if (typeof m.enabled === "boolean") this.enabled = m.enabled;
      if (typeof m.openDb === "number") this.openDb = m.openDb;
      if (typeof m.closeDb === "number") this.closeDb = m.closeDb;
    };
  }
  process(inputs, outputs) {
    const input = inputs[0] && inputs[0][0];
    const output = outputs[0] && outputs[0][0];
    if (!output) return true;
    if (!input) { output.fill(0); return true; }
    const n = input.length;
    const len = this.delay.length;
    for (let i = 0; i < n; i++) {
      const x = input[i];
      // Level is measured on the live (undelayed) signal...
      this.power = this.power * this.levelCoef + x * x * (1 - this.levelCoef);
      const db = this.power > 1e-12 ? 10 * Math.log10(this.power) : -120;
      if (!this.isOpen) {
        if (db > this.openDb) { this.isOpen = true; this.holdLeft = this.holdSamples; }
      } else if (db > this.closeDb) {
        this.holdLeft = this.holdSamples;
      } else if (--this.holdLeft <= 0) {
        this.isOpen = false;
      }
      const target = !this.enabled || this.isOpen ? 1 : 0;
      this.gain += (target - this.gain) * (target === 1 ? this.attackCoef : this.releaseCoef);
      // ...but applied to the delayed one, so the gate is open before the word reaches the output.
      this.delay[this.pos] = x;
      this.pos = (this.pos + 1) % len;
      output[i] = this.delay[this.pos] * this.gain;
    }
    return true;
  }
}
registerProcessor("shmirka-gate", GateProcessor);
`;

/**
 * A context's clock against the wall clock: getOutputTimestamp pairs them exactly (currentTime alone moves in
 * whole device buffers — ±2% over 2 s). Audio that could not be made in time = the context falls behind.
 */
export function audioClock(ctx: AudioContext): { wall: number; audio: number } {
  // Chrome's own glitch counter where it exists: "audio" = the time actually played (total − dropped)
  const ps = (ctx as { playbackStats?: { totalDuration: number; underrunDuration: number } }).playbackStats;
  if (ps && typeof ps.totalDuration === "number") return { wall: ps.totalDuration * 1000, audio: ps.totalDuration - ps.underrunDuration };
  const ts = ctx.getOutputTimestamp?.();
  if (ts && ts.performanceTime && ts.contextTime !== undefined) return { wall: ts.performanceTime, audio: ts.contextTime };
  return { wall: performance.now(), audio: ctx.currentTime };
}

/** set when GTCRN overloaded this PC's audio: skipped until the page reloads */
let gtcrnTooHeavy = false;

/** 📋 for the performance report: the live mic chain and how well its audio thread keeps up */
const health = { chain: [] as string[], speed: 1, worst: 1, live: false, gtcrnDropped: false };
export function micHealth() {
  return { ...health, chain: [...health.chain], gtcrnDropped: gtcrnTooHeavy };
}

export function startMicProcessing(rawStream: MediaStream, options: MicProcessingOptions): MicProcessingHandle {
  // RNNoise needs 48 kHz; the browser resamples the mic to it if the device runs at another rate.
  // 30 ms instead of the ~10 ms default (2026-12-05): GTCRN runs its network in one go every 16 ms, and on a PC
  // busy with a game a 10 ms buffer ran dry — the friend's voice came out choppy while he played.
  const audioContext = new AudioContext({ sampleRate: 48000, latencyHint: 0.03 });
  if (audioContext.state === "suspended") void audioContext.resume();
  const source = audioContext.createMediaStreamSource(rawStream);

  const highpass = audioContext.createBiquadFilter();
  highpass.type = "highpass";
  highpass.frequency.value = 100;

  const destination = audioContext.createMediaStreamDestination();

  let highpassEnabled = options.highpassEnabled;
  let noiseGateEnabled = options.noiseGateEnabled;
  let thresholdDb = sensitivityToThresholdDb(options.noiseGateSensitivity);
  let aiEnabled = options.aiSuppressionEnabled;
  let voiceOnly = options.voiceOnlyEnabled;
  const external = !!options.externalDenoiser;
  let aiNode: AudioWorkletNode | null = null; // RNNoise: speech detector for "Само глас" (+ cleaning when GTCRN is missing)
  let gtcrnNode: AudioWorkletNode | null = null; // GTCRN: the cleaning
  let gateNode: AudioWorkletNode | null = null;
  let destroyed = false;

  function pushGateSettings() {
    gateNode?.port.postMessage({
      enabled: noiseGateEnabled,
      openDb: thresholdDb,
      closeDb: thresholdDb - CLOSE_BELOW_OPEN_DB,
    });
  }

  // The highpass is a real bypass (reconnected in/out of the chain), not just a flag, since
  // a disabled BiquadFilterNode still processes audio — only unrouting it is a true no-op.
  // Until the gate worklet has loaded (a few ms) — or if it can't load — audio flows straight
  // through ungated, so the mic is never silent.
  let chainNow: string[] = [];
  function connectGraph() {
    chainNow = [];
    source.disconnect();
    highpass.disconnect();
    gateNode?.disconnect();
    aiNode?.disconnect();
    gtcrnNode?.disconnect();
    let head: AudioNode = highpassEnabled ? highpass : source;
    if (highpassEnabled) {
      source.connect(highpass);
      chainNow.push("highpass");
    }
    // GTCRN cleans; RNNoise after it only decides "is someone talking" for Само глас (and cleans by itself only when
    // GTCRN couldn't start); then the gate cleans up whatever faint residue is left.
    const clean = aiEnabled && !external;
    if (gtcrnNode && clean) {
      head.connect(gtcrnNode);
      head = gtcrnNode;
      chainNow.push("gtcrn");
    }
    const rnnDenoise = clean && !gtcrnNode;
    if (aiNode && aiEnabled && (rnnDenoise || voiceOnly)) {
      aiNode.port.postMessage({ denoise: rnnDenoise, voiceOnly });
      head.connect(aiNode);
      head = aiNode;
      chainNow.push(rnnDenoise ? "rnnoise" : "rnnoise:vad");
    }
    if (gateNode) {
      head.connect(gateNode);
      gateNode.connect(destination);
      chainNow.push("gate");
    } else {
      head.connect(destination);
    }
  }
  connectGraph();

  const moduleUrl = URL.createObjectURL(new Blob([GATE_WORKLET_SOURCE], { type: "application/javascript" }));
  audioContext.audioWorklet
    .addModule(moduleUrl)
    .then(() => {
      if (destroyed) return;
      gateNode = new AudioWorkletNode(audioContext, "shmirka-gate", {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        channelCount: 1,
        channelCountMode: "explicit",
      });
      pushGateSettings();
      connectGraph();
    })
    .catch((err) => console.warn("noise gate unavailable — mic is sent ungated", err))
    .finally(() => URL.revokeObjectURL(moduleUrl));

  // Loaded separately and lazily; until (or unless) it is ready the audio simply skips it.
  void loadRnnoiseWorkletSource()
    .then(async (source) => {
      const url = URL.createObjectURL(new Blob([source], { type: "application/javascript" }));
      try {
        await audioContext.audioWorklet.addModule(url);
      } finally {
        URL.revokeObjectURL(url);
      }
      if (destroyed) return;
      const node = new AudioWorkletNode(audioContext, RNNOISE_PROCESSOR_NAME, {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        channelCount: 1,
        channelCountMode: "explicit",
      });
      node.port.onmessage = (e) => {
        if (e.data?.error) {
          console.warn("AI noise suppression failed to start — falling back", e.data.error);
          aiNode = null;
          connectGraph();
        }
      };
      node.port.postMessage({ voiceOnly });
      aiNode = node;
      connectGraph();
    })
    .catch((err) => console.warn("AI noise suppression unavailable", err));

  // 🩺 if the audio thread still can't keep up (its clock falls behind the wall clock = audio dropped) while GTCRN
  // is on, GTCRN goes for the rest of the session and RNNoise cleans instead (lighter, no bursts).
  let { wall: lastWall, audio: lastAudio } = audioClock(audioContext);
  let strikes = 0;
  const watch = window.setInterval(() => {
    const { wall, audio } = audioClock(audioContext);
    const ratio = wall > lastWall ? (audio - lastAudio) / ((wall - lastWall) / 1000) : 1;
    lastWall = wall;
    lastAudio = audio;
    if (audioContext.state === "running" && !destroyed) {
      health.live = true;
      health.chain = [...chainNow];
      health.speed = ratio;
      health.worst = Math.min(health.worst, ratio);
    }
    if (!gtcrnNode || audioContext.state !== "running" || !(aiEnabled && !external)) return;
    if (ratio < 0.95) strikes += 1;
    else strikes = Math.max(0, strikes - 0.25);
    if (strikes >= 3) {
      console.warn(`GTCRN too heavy here (audio ran at ${Math.round(ratio * 100)}% of real time) — RNNoise cleans instead`);
      gtcrnTooHeavy = true;
      gtcrnNode.disconnect();
      gtcrnNode.port.postMessage("destroy");
      gtcrnNode = null;
      connectGraph();
    }
  }, 2000);

  if (!external && !gtcrnTooHeavy)
    void createGtcrnNode(audioContext)
      .then((node) => {
        if (destroyed) {
          node.port.postMessage("destroy");
          return;
        }
        gtcrnNode = node;
        connectGraph();
      })
      .catch((err) => console.warn("GTCRN unavailable — RNNoise cleans instead", err));

  const outputTrack = destination.stream.getAudioTracks()[0];

  return {
    outputTrack,
    setHighpassEnabled: (enabled) => {
      highpassEnabled = enabled;
      connectGraph();
    },
    setAiSuppressionEnabled: (enabled) => {
      aiEnabled = enabled;
      connectGraph();
    },
    setVoiceOnlyEnabled: (enabled) => {
      voiceOnly = enabled;
      connectGraph(); // RNNoise joins / leaves the chain with Само глас when GTCRN cleans
    },
    setNoiseGateEnabled: (enabled) => {
      noiseGateEnabled = enabled;
      pushGateSettings();
    },
    setNoiseGateSensitivity: (sensitivity) => {
      thresholdDb = sensitivityToThresholdDb(sensitivity);
      pushGateSettings();
    },
    chain: () => [...chainNow],
    destroy: () => {
      destroyed = true;
      health.live = false;
      window.clearInterval(watch);
      source.disconnect();
      highpass.disconnect();
      gateNode?.disconnect();
      aiNode?.disconnect();
      gtcrnNode?.disconnect();
      gtcrnNode?.port.postMessage("destroy");
      outputTrack?.stop(); // the SFU producer no longer stops it (stopTracks: false)
      void audioContext.close();
    },
  };
}
