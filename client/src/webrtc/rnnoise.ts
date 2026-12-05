// AI noise suppression (RNNoise, a small recurrent neural network trained to separate speech from
// everything else — keyboard, fans, breathing, room noise). It runs in an AudioWorklet, i.e. on the
// audio thread, so it keeps working while the window is in the background.
//
// The WASM build comes from @jitsi/rnnoise-wasm (Apache-2.0), loaded lazily: the ~2 MB module is only
// fetched the first time someone joins a call with the feature turned on.

export const RNNOISE_PROCESSOR_NAME = "shmirka-rnnoise";

// RNNoise works on 10 ms frames of 48 kHz mono audio: 480 samples, scaled to the 16-bit range.
//
// "Само глас" (voiceOnly): RNNoise also says, per frame, how likely it is that someone is SPEAKING
// (0..1). Loud clicky keyboards get through the level-based noise gate (a keystroke is as loud as a
// word), but they don't look like speech — so frames are held back 30 ms (lookahead, so a word's
// start isn't clipped) and only let out while speech was detected nearby, with a 350 ms hold that
// bridges the gaps between words. Typing while not talking is then silent; typing WHILE talking is
// still only as quiet as RNNoise makes it.
//
// 2026-12-05 (owner: loud keystrokes and a lighter still came through): RNNoise's speech guess sometimes jumps up
// for ONE frame on a sharp click, which opened the gate. Now (1) opening needs speech in 2 of the 5 frames around
// (a syllable lasts 60+ ms, a click 5–20 ms), (2) CLICK DUCKING: a frame that is not speech-like and is 6 dB+ louder
// than both the frame before and the one two frames later (a short spike) is pushed down to ~10% — this also works
// WHILE talking, between words.
//
// 2026-12-05 later: GTCRN (gtcrn.ts) cleans the voice better, so RNNoise is now mostly the SPEECH DETECTOR of "Само
// глас": with `denoise: false` it still runs (for its speech guess) but lets the original audio through. It only
// denoises itself when GTCRN couldn't start.
const PROCESSOR_SOURCE = `
const FRAME = 480;
const LOOKAHEAD = 4;      // frames (40 ms)
const HOLD = 35;          // frames (350 ms) kept open after the last speech frame
const SPEECH_VAD = 0.5;   // RNNoise speech probability that counts as talking
const OPEN_FRAMES = 2;    // speech frames needed (in this + the lookahead) to OPEN a closed gate
const CLICK_VAD = 0.4;    // a spike below this speech probability may be a click
const CLICK_RATIO = 4;    // ...when it is this many times (6 dB) louder than its neighbours
const CLICK_GAIN = 0.1;
class RnnoiseProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ready = false;
    this.enabled = true;
    this.voiceOnly = true;
    this.denoise = true;
    this.raw = new Float32Array(FRAME);
    this.inBuf = new Float32Array(FRAME);
    this.inFill = 0;
    this.ring = new Float32Array(8192);
    this.ringRead = 0;
    // Silence up front: 10 ms (frame assembly) + the lookahead — guarantees no underrun.
    this.ringWrite = FRAME * (1 + LOOKAHEAD);
    this.queue = [];
    this.hold = 0;
    this.prevE = 0;
    this.gain = 1;
    this.duck = 1 - Math.exp(-1 / (sampleRate * 0.0015));
    this.attack = 1 - Math.exp(-1 / (sampleRate * 0.004));
    this.release = 1 - Math.exp(-1 / (sampleRate * 0.06));
    try {
      const m = createRNNWasmModuleSync();
      this.m = m;
      this.ptr = m._malloc(FRAME * 4);
      this.idx = this.ptr >> 2;
      this.state = m._rnnoise_create();
      this.ready = true;
    } catch (e) {
      this.port.postMessage({ error: String(e) });
    }
    this.port.onmessage = (e) => {
      if (typeof e.data.enabled === "boolean") this.enabled = e.data.enabled;
      if (typeof e.data.voiceOnly === "boolean") this.voiceOnly = e.data.voiceOnly;
      if (typeof e.data.denoise === "boolean") this.denoise = e.data.denoise;
    };
  }
  denoiseFrame() {
    const heap = this.m.HEAPF32;
    for (let i = 0; i < FRAME; i++) heap[this.idx + i] = this.inBuf[i] * 32768;
    this.raw.set(this.inBuf);
    const vad = this.m._rnnoise_process_frame(this.state, this.ptr, this.ptr);
    const data = new Float32Array(FRAME);
    let e = 0;
    for (let i = 0; i < FRAME; i++) {
      const v = this.denoise ? heap[this.idx + i] / 32768 : this.raw[i];
      data[i] = v;
      e += v * v;
    }
    this.queue.push({ data, vad: typeof vad === "number" ? vad : 1, e: e / FRAME });
    if (this.queue.length <= LOOKAHEAD) return;
    const frame = this.queue.shift();
    // A short spike that doesn't sound like speech = a click (keys, lighter, mouse, a tap on the desk).
    const later = this.queue[1] || this.queue[0];
    const around = Math.max(this.prevE, later.e, 1e-9);
    const click = this.voiceOnly && frame.vad < CLICK_VAD && frame.e > 1e-7 && frame.e > around * CLICK_RATIO;
    this.prevE = frame.e;
    // Speech in this frame or the next 40 ms keeps an open gate open; a closed one needs OPEN_FRAMES of them.
    let n = !click && frame.vad >= SPEECH_VAD ? 1 : 0;
    for (let q = 0; q < this.queue.length; q++) if (this.queue[q].vad >= SPEECH_VAD) n++;
    if (n >= (this.hold > 0 ? 1 : OPEN_FRAMES)) this.hold = HOLD;
    else if (this.hold > 0) this.hold--;
    let target = !this.voiceOnly || this.hold > 0 ? 1 : 0;
    if (click) target = Math.min(target, CLICK_GAIN);
    const coef = target > this.gain ? this.attack : click ? this.duck : this.release;
    const size = this.ring.length;
    for (let i = 0; i < FRAME; i++) {
      this.gain += (target - this.gain) * coef;
      this.ring[this.ringWrite] = frame.data[i] * this.gain;
      this.ringWrite = (this.ringWrite + 1) % size;
    }
  }
  process(inputs, outputs) {
    const input = inputs[0] && inputs[0][0];
    const output = outputs[0] && outputs[0][0];
    if (!output) return true;
    if (!input) { output.fill(0); return true; }
    if (!this.ready || !this.enabled) { output.set(input); return true; }
    const size = this.ring.length;
    for (let i = 0; i < input.length; i++) {
      this.inBuf[this.inFill++] = input[i];
      if (this.inFill === FRAME) { this.denoiseFrame(); this.inFill = 0; }
    }
    for (let i = 0; i < output.length; i++) {
      output[i] = this.ring[this.ringRead];
      this.ringRead = (this.ringRead + 1) % size;
    }
    return true;
  }
}
registerProcessor("${RNNOISE_PROCESSOR_NAME}", RnnoiseProcessor);
`;

let sourcePromise: Promise<string> | null = null;

/** Full worklet module source (WASM glue + processor), or rejects if it can't be loaded. */
export function loadRnnoiseWorkletSource(): Promise<string> {
  if (!sourcePromise) {
    sourcePromise = import("@jitsi/rnnoise-wasm/dist/rnnoise-sync.js?raw")
      .then((mod) => {
        // The glue is an ES module that exports its factory; inside a worklet we just need the function.
        const glue = (mod.default as string)
          .replace(/import\.meta\.url/g, '""')
          .replace(/export default createRNNWasmModuleSync;?/, "");
        return glue + "\n" + PROCESSOR_SOURCE;
      })
      .catch((err) => {
        sourcePromise = null; // allow a retry on the next join
        throw err;
      });
  }
  return sourcePromise;
}
