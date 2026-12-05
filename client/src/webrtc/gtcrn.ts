// GTCRN (2026-12-05, owner wanted better noise suppression): a tiny modern speech-enhancement network (MIT,
// github.com/Xiaobin-Rong/gtcrn), built for the browser by @sapphi-red/web-noise-suppressor (MIT). Measured on the
// Microsoft DNS-Challenge clips against RNNoise: cleaner voice in noise (+2.7 dB SI-SDR on average, doors +4..8 dB),
// ~10× less damage to clean speech, ~32 ms delay, 0.2 MB wasm, less CPU. RNNoise stays as the speech detector of
// "Само глас" and as the fallback.
//
// The package's worklet compiles its wasm asynchronously and outputs SILENCE until then, with no signal when it is
// ready — so its source is patched to post "ready", and the node is only put into the mic chain after that.

export const GTCRN_PROCESSOR_NAME = "@sapphi-red/web-noise-suppressor/gtcrn";

const READY_FROM = "this.processor=o(t,{bufferSize:128,maxChannels:e.processorOptions.maxChannels,sampleRate}),this.destroyed&&this.destroy()";
const READY_TO = READY_FROM + ',this.port.postMessage("ready")';

let assets: Promise<{ source: string; wasm: ArrayBuffer }> | null = null;

function loadAssets() {
  if (!assets) {
    assets = Promise.all([
      import("@sapphi-red/web-noise-suppressor/gtcrnWorklet.js?raw"),
      import("@sapphi-red/web-noise-suppressor/gtcrn.wasm?url"),
    ])
      .then(async ([src, url]) => {
        const raw = src.default as string;
        if (!raw.includes(READY_FROM)) throw new Error("GTCRN worklet changed (ready hook not found)");
        const wasm = await (await fetch(url.default as string)).arrayBuffer();
        return { source: raw.split(READY_FROM).join(READY_TO), wasm };
      })
      .catch((err) => {
        assets = null; // try again on the next join
        throw err;
      });
  }
  return assets;
}

/** A ready GTCRN node (mono, 48 kHz context), or rejects (the caller keeps RNNoise then). */
export async function createGtcrnNode(ctx: AudioContext, timeoutMs = 8000): Promise<AudioWorkletNode> {
  if (ctx.sampleRate !== 48000 && ctx.sampleRate !== 16000) throw new Error(`GTCRN needs 48 kHz (got ${ctx.sampleRate})`);
  const { source, wasm } = await loadAssets();
  const url = URL.createObjectURL(new Blob([source], { type: "application/javascript" }));
  try {
    await ctx.audioWorklet.addModule(url);
  } finally {
    URL.revokeObjectURL(url);
  }
  const node = new AudioWorkletNode(ctx, GTCRN_PROCESSOR_NAME, {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [1],
    channelCount: 1,
    channelCountMode: "explicit",
    processorOptions: { wasmBinary: wasm.slice(0), maxChannels: 1 },
  });
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("GTCRN did not start")), timeoutMs);
    node.port.onmessage = (e) => {
      if (e.data === "ready") {
        clearTimeout(t);
        resolve();
      }
    };
  }).catch((err) => {
    node.port.postMessage("destroy");
    throw err;
  });
  return node;
}
