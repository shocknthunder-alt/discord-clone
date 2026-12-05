// 📊 How evenly a <video> really shows its frames (2026-12-05, owner: a stream looks choppy only for them in full
// screen, the G-Sync change didn't help, and the stats were hidden). A fps number hides stutter — 60 fps with
// frames bunched in pairs looks choppy — so this measures the gaps between shown frames (requestVideoFrameCallback):
// how many are much longer than normal ("jumps") and the longest one.

export interface FrameCadence {
  /** frames shown per second */
  fps: number;
  /** gaps over 1.8 × the usual gap (each one = a visible jerk) */
  jumps: number;
  /** the longest gap in ms */
  worstMs: number;
  /** the usual (median) gap in ms */
  usualMs: number;
}

type RvfcVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: (now: number, meta: { expectedDisplayTime?: number }) => void) => number;
  cancelVideoFrameCallback?: (h: number) => void;
};

/** Calls `report` every `everyMs` with what the last period looked like; returns stop. */
export function watchFrameCadence(video: HTMLVideoElement, report: (c: FrameCadence) => void, everyMs = 2000): () => void {
  const v = video as RvfcVideo;
  if (!v.requestVideoFrameCallback) return () => {};
  let gaps: number[] = [];
  let last = 0;
  let handle = 0;
  let periodStart = performance.now();
  const tick = (_now: number, meta: { expectedDisplayTime?: number }) => {
    const t = meta?.expectedDisplayTime ?? performance.now();
    if (last) gaps.push(t - last);
    last = t;
    handle = v.requestVideoFrameCallback!(tick);
  };
  handle = v.requestVideoFrameCallback(tick);
  const id = window.setInterval(() => {
    const now = performance.now();
    const sorted = [...gaps].sort((a, b) => a - b);
    const usual = sorted.length ? sorted[Math.floor(sorted.length / 2)]! : 0;
    const worst = sorted.length ? sorted[sorted.length - 1]! : 0;
    report({
      fps: Math.round((gaps.length * 1000) / (now - periodStart)),
      jumps: usual ? gaps.filter((g) => g > usual * 1.8).length : 0,
      worstMs: Math.round(worst),
      usualMs: Math.round(usual * 10) / 10,
    });
    gaps = [];
    periodStart = now;
  }, everyMs);
  return () => {
    window.clearInterval(id);
    if (handle) v.cancelVideoFrameCallback?.(handle);
  };
}

/** One line of advice from what arrives (rx) and what is shown (c). */
export function cadenceHint(c: FrameCadence, rx: { fps: number; droppedFrames: number; freezes: number; jitterMs?: number } | null, bg = false): string {
  if (rx && rx.fps < 25) return bg ? "Low frame rate arriving — the streamer's PC or upload." : "Пристигат малко кадри — проблемът е при стриймващия (компютър или качване), не при теб.";
  if (rx && c.fps < rx.fps - 5) return bg ? "More frames arrive than are shown — this PC can't keep up." : "Пристигат повече кадри, отколкото се показват — този компютър не смогва да ги покаже.";
  if (c.jumps >= 3 && rx && (rx.freezes > 0 || (rx.jitterMs ?? 0) > 30))
    return bg ? "Frames arrive unevenly — the network or the streamer's PC." : "Кадрите пристигат неравномерно — мрежата или компютърът на стриймващия.";
  if (c.jumps >= 3) return bg ? "Frames arrive but are shown unevenly — display sync (G-Sync/FreeSync, refresh rate) or the GPU." : "Кадрите пристигат, но се показват неравномерно — честотата на монитора, G-Sync/FreeSync или видеокартата.";
  return bg ? "Smooth here." : "Тук е гладко.";
}
