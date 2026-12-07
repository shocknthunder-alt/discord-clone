import { expect, test } from "@playwright/test";

/**
 * Soundboard sources up to an hour (2026-12-07): only a window around the picked place is pulled out
 * (`captureWindow`, 2× playback into a 2× rate context). A 12-min file with one beep at 7:00 —
 * the window 6:56..7:20 must have the beep at 4 s, at full rate, without decoding the whole file.
 * Extra files (mp3, webm…) with the same beep: SB_FILES=a.mp3;b.webm
 */

function wav(seconds: number, rate: number, beepAt: number): Buffer {
  const n = seconds * rate;
  const b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = Math.round(beepAt * rate); i < Math.round((beepAt + 0.3) * rate); i++) b.writeInt16LE(Math.round(12000 * Math.sin((2 * Math.PI * 1000 * i) / rate)), 44 + i * 2);
  return b;
}

test("дълъг файл: изважда се само парче около мястото, точно", async ({ page }) => {
  test.setTimeout(120_000);
  const files: [string, Buffer][] = [["long.wav", wav(720, 22050, 420)]];
  const fs = await import("node:fs");
  for (const f of (process.env.SB_FILES ?? "").split(";").filter(Boolean)) files.push([f.split(/[\\/]/).pop()!, fs.readFileSync(f)]);
  await page.goto("/login");
  for (const [name, bytes] of files) {
    await page.route(`**/__sb/${name}`, (r) => r.fulfill({ body: bytes, contentType: name.endsWith(".wav") ? "audio/wav" : name.endsWith(".mp3") ? "audio/mpeg" : "audio/webm" }));
    const res = await page.evaluate(async (name) => {
      const m = (await import("/src/utils/longAudio.ts" as string)) as typeof import("../../client/src/utils/longAudio");
      const blob = await (await fetch(`/__sb/${name}`)).blob();
      const url = URL.createObjectURL(blob);
      const duration = await m.mediaDuration(url);
      const t0 = performance.now();
      const buf = await m.captureWindow(url, 416, 440);
      const ms = performance.now() - t0;
      const d = buf.getChannelData(0);
      let first = -1;
      for (let i = 0; i < d.length; i++)
        if (Math.abs(d[i]) > 0.03) {
          first = i;
          break;
        }
      let peak = 0;
      for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
      return { duration, rate: buf.sampleRate, len: buf.duration, beep: first / buf.sampleRate, ms, peak };
    }, name);
    console.log(name, JSON.stringify(res));
    expect(res.duration).toBeGreaterThan(715);
    expect(res.rate).toBeGreaterThanOrEqual(44100);
    expect(res.len).toBeGreaterThan(23);
    expect(Math.abs(res.beep - 4)).toBeLessThan(0.15);
    expect(res.ms).toBeLessThan(18_000);
  }
});
