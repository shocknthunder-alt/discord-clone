import { getAppPrefs } from "./appPrefs";
import { useVoiceStore } from "../store/voiceStore";

// Served from client/public/sounds — Vite serves anything under public/ as-is at the root path.
function play(url: string, volume = 0.25) {
  const audio = new Audio(url);
  audio.volume = volume;
  // Autoplay can still be blocked in edge cases (e.g. a fresh tab that never had any
  // interaction at all) — failing silently beats throwing an unhandled rejection over a
  // notification sound.
  audio.play().catch(() => {});
}

const TRR = "/sounds/trr.mp3";

/** Someone else joined my voice channel. */
export function playVoiceJoinSound() {
  if (!getAppPrefs().joinSound) return;
  play("/sounds/voice-join.mp3");
}

/** Someone else left my voice channel. */
export function playVoiceLeaveSound() {
  if (!getAppPrefs().leaveSound) return;
  play("/sounds/voice-leave.mp3", 0.15);
}

/** Someone in my voice channel started a stream. */
export function playStreamStartSound() {
  if (!getAppPrefs().streamSound) return;
  play("/sounds/stream-start.mp3", 0.15);
}

/** Settings preview, regardless of the toggle's saved state. */
export function previewSound(which: "leave" | "stream") {
  play(which === "leave" ? "/sounds/voice-leave.mp3" : "/sounds/stream-start.mp3", 0.15);
}

/** I joined a voice channel ("Trr"). */
export function playSelfJoinSound() {
  if (!getAppPrefs().selfJoinSound) return;
  play(TRR);
}

let lastNotify = 0;
/**
 * "Trr" for a new message / notification. At most one every 1.5 s (a burst of messages
 * is one sound), and silent while deafened.
 */
export function playNotifySound() {
  if (!getAppPrefs().notifySound) return;
  if (useVoiceStore.getState().isDeafened) return;
  const now = Date.now();
  if (now - lastNotify < 1500) return;
  lastNotify = now;
  play(TRR);
}

/** @mentions: the same "Trr" (only when mention alerts are on). */
export function playMentionSound() {
  if (!getAppPrefs().mentionAlerts) return;
  playNotifySound();
}

let muteCtx: AudioContext | null = null;
let muteIdle: ReturnType<typeof setTimeout> | null = null;
/**
 * Mute / deafen (and back): short synth blips, falling = off, rising = on again. My own are a bit louder than
 * the others'; others' are silent while I'm deafened. `force` = Settings preview.
 */
export function playMuteSound(kind: "mute" | "deafen", on: boolean, self: boolean, force = false) {
  if (!force && !getAppPrefs().muteSound) return;
  if (!self && !force && useVoiceStore.getState().isDeafened) return;
  try {
    muteCtx ??= new AudioContext();
    const ctx = muteCtx;
    void ctx.resume().catch(() => {});
    const notes = kind === "mute" ? [740, 494] : [587, 440, 294];
    if (!on) notes.reverse();
    const vol = self ? 0.16 : 0.09;
    const t0 = ctx.currentTime + 0.02;
    notes.forEach((f, i) => {
      const t = t0 + i * 0.075;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      osc.connect(g).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.12);
    });
    // Don't keep an idle audio context running (see the 2026-12-07 idle-cost notes).
    if (muteIdle) clearTimeout(muteIdle);
    muteIdle = setTimeout(() => void ctx.suspend().catch(() => {}), 3000);
  } catch {
    // no WebAudio — no blip
  }
}
