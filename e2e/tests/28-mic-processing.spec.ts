import { expect, test } from "@playwright/test";

// 🎤 The mic chain (2026-12-05): GTCRN cleans, RNNoise detects speech for "Само глас", noise-removing virtual mics
// (NVIDIA Broadcast, Sonar…) skip our cleaning. Runs the real worklets on a synthetic mic in the page.
test("mic chain: GTCRN loads and passes sound; RNNoise only for Само глас; external denoiser skips our cleaning", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/");
  const r = await page.evaluate(async () => {
    const { startMicProcessing } = await import("/src/webrtc/micProcessing.ts");
    const { denoiserOf } = await import("/src/webrtc/denoiseMic.ts");
    // a "voice": 180 Hz buzz with formant-ish overtones, syllables 4 per second
    const ctx = new AudioContext({ sampleRate: 48000 });
    const dest = ctx.createMediaStreamDestination();
    const amp = ctx.createGain();
    amp.gain.value = 0;
    for (const [f, a] of [[180, 0.3], [360, 0.2], [720, 0.12], [1400, 0.06]] as const) {
      const o = ctx.createOscillator();
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = a;
      o.connect(g).connect(amp);
      o.start();
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 4;
    const lg = ctx.createGain();
    lg.gain.value = 0.5;
    lfo.connect(lg).connect(amp.gain);
    lfo.start();
    amp.connect(dest);
    const level = async (track: MediaStreamTrack) => {
      const c2 = new AudioContext();
      const an = c2.createAnalyser();
      c2.createMediaStreamSource(new MediaStream([track])).connect(an);
      const buf = new Float32Array(2048);
      let peak = 0;
      for (let i = 0; i < 20; i++) {
        await new Promise((res) => setTimeout(res, 50));
        an.getFloatTimeDomainData(buf);
        for (const v of buf) peak = Math.max(peak, Math.abs(v));
      }
      void c2.close();
      return peak;
    };
    const opts = { aiSuppressionEnabled: true, voiceOnlyEnabled: false, highpassEnabled: true, noiseGateEnabled: false, noiseGateSensitivity: 40 };
    const until = async (h: { chain: () => string[] }, part: string) => {
      for (let i = 0; i < 100 && !h.chain().includes(part); i++) await new Promise((res) => setTimeout(res, 100));
      return h.chain();
    };
    const a = startMicProcessing(dest.stream, opts);
    const chainA = await until(a, "gtcrn");
    const peakA = await level(a.outputTrack);
    a.setVoiceOnlyEnabled(true);
    const chainA2 = await until(a, "rnnoise:vad");
    a.destroy();
    const b = startMicProcessing(dest.stream, { ...opts, voiceOnlyEnabled: true, externalDenoiser: true });
    const chainB = await until(b, "rnnoise:vad");
    await new Promise((res) => setTimeout(res, 1500));
    const chainB2 = b.chain();
    b.destroy();
    return {
      chainA,
      chainA2,
      chainB2,
      chainB,
      peakA,
      labels: [
        "Microphone (NVIDIA Broadcast)",
        "SteelSeries Sonar - Microphone (SteelSeries Sonar Virtual Audio Device)",
        "Microphone (AMD Noise Suppression)",
        "Krisp Microphone (Krisp Audio)",
        "Microphone (Realtek(R) Audio)",
        "Headset Microphone (HyperX Cloud II)",
      ].map(denoiserOf),
    };
  });
  console.log(JSON.stringify(r));
  expect(r.chainA).toEqual(["highpass", "gtcrn", "gate"]);
  expect(r.peakA).toBeGreaterThan(0.02); // the voice gets through GTCRN
  expect(r.chainA2).toEqual(["highpass", "gtcrn", "rnnoise:vad", "gate"]);
  expect(r.chainB2).toEqual(["highpass", "rnnoise:vad", "gate"]); // no GTCRN for NVIDIA Broadcast & co.
  expect(r.labels).toEqual(["NVIDIA Broadcast", "SteelSeries Sonar", "AMD Noise Suppression", "Krisp", null, null]);
});
