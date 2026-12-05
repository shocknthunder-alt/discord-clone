/**
 * A steady tick for the games' music schedulers (2026-12-04, owner: the music crackled and broke up while the tab
 * was in the background). Window timers in a hidden tab fire at most once a second, while the schedulers queue
 * notes only ~0.15 s ahead → late notes, gaps, resyncs. Worker timers are not slowed down that way, so the tick
 * comes from a tiny worker; a plain window timer is the fallback.
 *
 * `lookahead(base)` = how far ahead to queue notes: more while the tab is hidden, as a second safety net.
 */
let worker: Worker | null | undefined;
let nextId = 1;
const handlers = new Map<number, () => void>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    const src = `const t=new Map();onmessage=(e)=>{const[k,id,ms]=e.data;if(k==="start"){clearInterval(t.get(id));t.set(id,setInterval(()=>postMessage(id),ms));}else{clearInterval(t.get(id));t.delete(id);}};`;
    const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
    worker = new Worker(url);
    worker.onmessage = (e: MessageEvent<number>) => handlers.get(e.data)?.();
  } catch {
    worker = null;
  }
  return worker;
}

/** Calls fn every `ms` (also in a background tab); returns a stop function. */
export function startAudioTicker(fn: () => void, ms = 25): () => void {
  const w = getWorker();
  if (!w) {
    const t = window.setInterval(fn, ms);
    return () => window.clearInterval(t);
  }
  const id = nextId++;
  handlers.set(id, fn);
  w.postMessage(["start", id, ms]);
  return () => {
    handlers.delete(id);
    w.postMessage(["stop", id, 0]);
  };
}

/**
 * Seconds of music to queue ahead: at least 0.35 s while visible (a busy game frame or a screen share's encoder can
 * hold the main thread longer than the old 0.15 s — notes came late and the music broke up), 1.2 s while hidden.
 */
export const audioLookahead = (base: number) => (typeof document !== "undefined" && document.hidden ? Math.max(base, 1.2) : Math.max(base, 0.35));

/**
 * The games' AudioContexts ask for a bigger output buffer than the default "interactive" one (~10 ms on Windows):
 * while streaming + playing Шмиркленд the CPU is busy and the tiny buffer ran dry → crackles and silent gaps.
 */
export const GAME_AUDIO_LATENCY = 0.06;
