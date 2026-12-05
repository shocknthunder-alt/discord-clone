/**
 * 🎮🔊 The games' own sound in a screen share (2026-12-04, owner: viewers didn't hear the games).
 *
 * A shared SCREEN never carries this app's own sound on purpose (desktop: process loopback minus our process;
 * browsers: `restrictOwnAudio`) so viewers don't hear their own voices back. The games play inside the app, so
 * their music and effects were cut out with the voices. Each game's AudioContext registers its output here; while
 * a screen is shared, `mixGameAudio` mixes those outputs into the stream's audio track (voices stay out).
 */
type Source = { ctx: AudioContext; out: AudioNode };
type Tap = { dest: MediaStreamAudioDestinationNode; node: MediaStreamAudioSourceNode };

const sources = new Set<Source>();
let mixer: { ctx: AudioContext; dest: MediaStreamAudioDestinationNode; original: MediaStreamTrack; taps: Map<Source, Tap> } | null = null;

function tap(s: Source) {
  if (!mixer || mixer.taps.has(s) || s.ctx.state === "closed") return;
  try {
    const dest = s.ctx.createMediaStreamDestination();
    s.out.connect(dest);
    const node = mixer.ctx.createMediaStreamSource(dest.stream);
    node.connect(mixer.dest);
    mixer.taps.set(s, { dest, node });
  } catch (err) {
    console.warn("game audio tap failed", err);
  }
}

function untap(s: Source) {
  const t = mixer?.taps.get(s);
  if (!t) return;
  try {
    s.out.disconnect(t.dest);
  } catch {
    // the game's context is already gone
  }
  t.node.disconnect();
  t.dest.stream.getTracks().forEach((x) => x.stop());
  mixer!.taps.delete(s);
}

/** A game's audio graph: `out` = what the player hears (after its volume / compressor). Returns unregister. */
export function registerGameAudio(ctx: AudioContext, out: AudioNode): () => void {
  const s: Source = { ctx, out };
  sources.add(s);
  tap(s);
  return () => {
    untap(s);
    sources.delete(s);
  };
}

/**
 * Replaces the stream's audio track with (that track + every game's sound). Call only when the shared audio leaves
 * this app out (a whole screen). Returns false if nothing was changed.
 */
export function mixGameAudio(stream: MediaStream): boolean {
  stopGameAudioMix();
  const original = stream.getAudioTracks()[0];
  if (!original) return false;
  let ctx: AudioContext | null = null;
  try {
    ctx = new AudioContext({ sampleRate: 48000, latencyHint: "playback" }); // nobody hears it here: a big buffer is safest
    const dest = ctx.createMediaStreamDestination();
    ctx.createMediaStreamSource(new MediaStream([original])).connect(dest);
    const mixed = dest.stream.getAudioTracks()[0];
    if (!mixed) throw new Error("no mixed track");
    mixer = { ctx, dest, original, taps: new Map() };
    for (const s of sources) tap(s);
    stream.removeTrack(original);
    stream.addTrack(mixed);
    return true;
  } catch (err) {
    console.warn("game audio mix unavailable", err);
    mixer = null;
    void ctx?.close();
    return false; // the original track stays in the stream as it was
  }
}

/** The share ended: drop the mixer and stop the original capture track it held. */
export function stopGameAudioMix() {
  if (!mixer) return;
  for (const s of [...mixer.taps.keys()]) untap(s);
  mixer.original.stop();
  void mixer.ctx.close();
  mixer = null;
}
