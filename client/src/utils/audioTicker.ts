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

/** Seconds of music to queue ahead: `base` while visible, at least 1.2 s while the tab is hidden. */
export const audioLookahead = (base: number) => (typeof document !== "undefined" && document.hidden ? Math.max(base, 1.2) : base);
