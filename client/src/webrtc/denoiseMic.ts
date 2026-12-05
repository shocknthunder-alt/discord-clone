// 🎤 Microphones that already remove noise (2026-12-05, owner: "if they have NVIDIA, use it by itself; if not, our
// filter"). NVIDIA Broadcast, SteelSeries Sonar, AMD Noise Suppression and Krisp all add a virtual microphone to
// Windows. When one exists, the call opens IT instead of the usual mic (setting `audioAutoDenoiseMic`, on by
// default) and our own AI cleaning steps aside so the voice isn't cleaned twice. If that virtual mic sends pure
// digital silence (its program is closed), the call goes back to the usual mic for this session.

const RULES: { name: string; re: RegExp }[] = [
  { name: "NVIDIA Broadcast", re: /nvidia broadcast|rtx voice/i },
  { name: "SteelSeries Sonar", re: /sonar.*micro|micro.*sonar/i },
  { name: "AMD Noise Suppression", re: /amd noise suppression/i },
  { name: "Krisp", re: /krisp/i },
];

/** The noise remover behind a microphone's name, or null for an ordinary mic. */
export function denoiserOf(label: string | undefined | null): string | null {
  if (!label) return null;
  return RULES.find((r) => r.re.test(label))?.name ?? null;
}

const dead = new Set<string>(); // virtual mics that sent only silence this session

export function markDenoiseMicDead(deviceId: string | undefined) {
  if (deviceId) dead.add(deviceId);
}

/** The best noise-removing microphone on this computer (NVIDIA first), or null. Needs mic permission (labels). */
export async function findDenoiseMic(): Promise<{ deviceId: string; label: string; name: string } | null> {
  let devices: MediaDeviceInfo[];
  try {
    devices = await navigator.mediaDevices.enumerateDevices();
  } catch {
    return null;
  }
  const mics = devices.filter((d) => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default" && d.deviceId !== "communications" && !dead.has(d.deviceId));
  for (const rule of RULES) {
    const m = mics.find((d) => rule.re.test(d.label));
    if (m) return { deviceId: m.deviceId, label: m.label, name: rule.name };
  }
  return null;
}

/**
 * Watches a virtual mic for a while: true = it sends only exact zeros (its program isn't running). Only counts time
 * while the track is enabled (muted / push-to-talk released also give zeros). Resolves false once real sound shows up.
 */
export function watchForDeadMic(stream: MediaStream, onDead: () => void): () => void {
  const track = stream.getAudioTracks()[0];
  if (!track) return () => {};
  let ctx: AudioContext | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  const stop = () => {
    if (timer) clearInterval(timer);
    timer = null;
    void ctx?.close();
    ctx = null;
  };
  try {
    ctx = new AudioContext();
    const an = ctx.createAnalyser();
    an.fftSize = 2048;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Float32Array(an.fftSize);
    let silentMs = 0;
    const started = Date.now();
    timer = setInterval(() => {
      if (track.readyState === "ended" || Date.now() - started > 90_000) return stop();
      if (!track.enabled) return;
      if (ctx?.state === "suspended") void ctx.resume();
      an.getFloatTimeDomainData(buf);
      let peak = 0;
      for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i]!));
      if (peak > 0) return stop(); // real sound (even a quiet room isn't exact zero)
      silentMs += 250;
      if (silentMs >= 3000) {
        stop();
        onDead();
      }
    }, 250);
  } catch {
    stop();
  }
  return stop;
}

export const isDenoiseMicDead = (deviceId: string) => dead.has(deviceId);
