/**
 * Long soundboard sources (up to an hour, 2026-12-07): decoding a whole hour would need ~1.3 GB of
 * samples, so only a short window is pulled out. A media element plays the window at 2× (no pitch
 * keeping) into an AudioContext running at 2× the rate; the captured samples are then the original
 * audio at the normal rate — any format the browser plays, exact position, half the waiting.
 */

/** Duration of a media file without decoding it (some webm files report Infinity until sought to the end). */
export function mediaDuration(url: string): Promise<number> {
  return new Promise((resolve, reject) => {
    const a = new Audio();
    a.preload = "metadata";
    const done = (d: number) => {
      a.removeAttribute("src");
      a.load();
      resolve(d);
    };
    a.onloadedmetadata = () => {
      if (Number.isFinite(a.duration)) return done(a.duration);
      a.ondurationchange = () => {
        if (Number.isFinite(a.duration)) done(a.duration);
      };
      a.currentTime = 1e9;
    };
    a.onerror = () => reject(new Error("not audio"));
    setTimeout(() => reject(new Error("timeout")), 15_000);
    a.src = url;
  });
}

const RATE = 2;

export async function captureWindow(url: string, from: number, to: number, onProgress?: (k: number) => void): Promise<AudioBuffer> {
  let ctx: AudioContext;
  try {
    ctx = new AudioContext({ sampleRate: 48000 * RATE });
  } catch {
    ctx = new AudioContext();
  }
  const outRate = Math.round(ctx.sampleRate / RATE);
  const el = new Audio();
  el.preload = "auto";
  el.src = url;
  (el as HTMLAudioElement & { preservesPitch: boolean }).preservesPitch = false;
  const src = ctx.createMediaElementSource(el);
  const proc = ctx.createScriptProcessor(4096, 2, 2);
  const mute = ctx.createGain();
  mute.gain.value = 0;
  src.connect(proc);
  proc.connect(mute);
  mute.connect(ctx.destination);
  const left: Float32Array[] = [];
  const right: Float32Array[] = [];
  let recording = false;
  proc.onaudioprocess = (e) => {
    if (!recording) return;
    left.push(new Float32Array(e.inputBuffer.getChannelData(0)));
    right.push(new Float32Array(e.inputBuffer.getChannelData(e.inputBuffer.numberOfChannels > 1 ? 1 : 0)));
  };
  try {
    await ctx.resume();
    await new Promise<void>((resolve, reject) => {
      el.onerror = () => reject(new Error("not audio"));
      el.onloadedmetadata = () => {
        el.currentTime = from;
      };
      el.onseeked = () => resolve();
      setTimeout(() => reject(new Error("timeout")), 20_000);
    });
    el.playbackRate = RATE;
    await el.play();
    recording = true;
    await new Promise<void>((resolve) => {
      const tick = setInterval(() => {
        onProgress?.(Math.min(1, (el.currentTime - from) / (to - from)));
        if (el.currentTime >= to || el.ended) {
          clearInterval(tick);
          resolve();
        }
      }, 100);
      el.onended = () => {
        clearInterval(tick);
        resolve();
      };
    });
    recording = false;
    el.pause();
    const n = left.reduce((s, c) => s + c.length, 0);
    if (n < outRate * 0.5) throw new Error("empty");
    const want = Math.min(n, Math.round((to - from) * outRate));
    const buf = new AudioBuffer({ numberOfChannels: 2, length: want, sampleRate: outRate });
    for (const [ch, parts] of [left, right].entries()) {
      const out = buf.getChannelData(ch);
      let o = 0;
      for (const p of parts) {
        if (o >= want) break;
        out.set(p.subarray(0, want - o), o);
        o += p.length;
      }
    }
    return buf;
  } finally {
    el.pause();
    proc.disconnect();
    src.disconnect();
    el.removeAttribute("src");
    el.load();
    void ctx.close();
  }
}

export function fmtTime(s: number): string {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
