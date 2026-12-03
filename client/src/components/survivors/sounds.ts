import { bell, noise, sfxGraph, tone } from "../blocks/sounds";

/** a voice with a pitch contour [ms, Hz][] and a loudness contour [ms, 0..1][] through formant filters */
function voice(pitch: [number, number][], loud: [number, number][], o: { vol: number; type: OscillatorType; formants: [number, number, number][]; vib?: number; vibHz?: number; rasp?: number; at?: number; rough?: number; roughHz?: number; drive?: number }) {
  const g0 = sfxGraph();
  if (!g0) return;
  const { ctx: a, bus } = g0;
  const t0 = a.currentTime + (o.at ?? 0) / 1000 + 0.02;
  const end = Math.max(pitch[pitch.length - 1]![0], loud[loud.length - 1]![0]) / 1000;
  const osc = a.createOscillator();
  osc.type = o.type;
  osc.frequency.setValueAtTime(pitch[0]![1], t0);
  for (const [ms, f] of pitch.slice(1)) osc.frequency.linearRampToValueAtTime(f, t0 + ms / 1000);
  if (o.vib) {
    const lfo = a.createOscillator();
    const lg = a.createGain();
    lfo.frequency.value = o.vibHz ?? 6;
    lg.gain.value = o.vib;
    lfo.connect(lg).connect(osc.frequency);
    lfo.start(t0);
    lfo.stop(t0 + end + 0.05);
  }
  const amp = a.createGain();
  amp.gain.setValueAtTime(0.0001, t0);
  for (const [ms, v] of loud) amp.gain.linearRampToValueAtTime(Math.max(0.0001, v * o.vol), t0 + ms / 1000);
  const mix = a.createGain();
  mix.gain.value = 1;
  // rough = a fast tremolo (the rattle of a bird's or animal's throat), drive = a bit of clipping for a harsh edge
  let out: AudioNode = amp;
  if (o.rough) {
    const am = a.createGain();
    am.gain.value = 1 - o.rough / 2;
    const lfo = a.createOscillator();
    lfo.type = "square";
    lfo.frequency.value = o.roughHz ?? 60;
    const lg = a.createGain();
    lg.gain.value = o.rough / 2;
    lfo.connect(lg).connect(am.gain);
    lfo.start(t0);
    lfo.stop(t0 + end + 0.05);
    out.connect(am);
    out = am;
  }
  if (o.drive) {
    const ws = a.createWaveShaper();
    const n = 512;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * (1 + o.drive * 6)) / Math.tanh(1 + o.drive * 6);
    }
    ws.curve = curve;
    out.connect(ws);
    out = ws;
  }
  out.connect(mix);
  // formants: parallel band-passes give the throat its colour
  for (const [f, q, gain] of o.formants) {
    const bp = a.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = f;
    bp.Q.value = q;
    const fg = a.createGain();
    fg.gain.value = gain;
    osc.connect(bp).connect(fg).connect(amp);
  }
  if (o.rasp) {
    // a bit of breath / rasp riding on the same loudness
    const src = a.createBufferSource();
    src.buffer = g0.noise;
    src.loop = true;
    const hp = a.createBiquadFilter();
    hp.type = "bandpass";
    hp.frequency.value = 2600;
    hp.Q.value = 0.8;
    const ng = a.createGain();
    ng.gain.value = o.rasp;
    src.connect(hp).connect(ng).connect(amp);
    src.start(t0);
    src.stop(t0 + end + 0.05);
  }
  mix.connect(bus);
  osc.start(t0);
  osc.stop(t0 + end + 0.05);
}
import type { WeaponId } from "./content";

// 🧟 Шмиркленд sound effects — synthesized (no files), through the same graph as the other games.
// Lots of things happen at once, so every sound has a minimum gap and the XP pickups climb a scale.

let vol = 1;
const last = new Map<string, number>();
function gap(key: string, ms: number) {
  const now = performance.now();
  if ((last.get(key) ?? 0) + ms > now) return false;
  last.set(key, now);
  return true;
}

// pentatonic pickups that climb while you keep collecting
const SCALE = [659.25, 739.99, 830.61, 987.77, 1108.73, 1318.51, 1479.98, 1661.22, 1975.53];
let pickStep = 0;
let pickAt = 0;

export const survSound = {
  setVolume(v: number) {
    vol = Math.max(0, Math.min(1, v));
  },
  get volume() {
    return vol;
  },
  gem() {
    if (!vol || !gap("gem", 45)) return;
    const now = performance.now();
    pickStep = now - pickAt < 600 ? Math.min(SCALE.length - 1, pickStep + 1) : 0;
    pickAt = now;
    tone(SCALE[pickStep]!, 70, { type: "sine", vol: 0.025 * vol });
  },
  coin() {
    if (!vol || !gap("coin", 60)) return;
    tone(1568, 60, { type: "square", vol: 0.018 * vol });
    tone(2093, 120, { type: "square", vol: 0.018 * vol, at: 60 });
  },
  food() {
    if (!vol) return;
    [523.25, 659.25, 783.99].forEach((f, i) => tone(f, 120, { type: "triangle", vol: 0.04 * vol, at: i * 70 }));
  },
  kill() {
    if (!vol || !gap("kill", 55)) return;
    tone(180 + Math.random() * 120, 80, { type: "triangle", vol: 0.03 * vol, slide: -90 });
    noise(50, { vol: 0.02 * vol, type: "bandpass", freq: 1400, q: 1 });
  },
  hurt() {
    if (!vol || !gap("hurt", 200)) return;
    tone(220, 160, { type: "sawtooth", vol: 0.045 * vol, slide: -120 });
    noise(120, { vol: 0.04 * vol, type: "lowpass", freq: 900 });
  },
  fire(id: WeaponId) {
    if (!vol || !gap(`w:${id}`, 120)) return;
    const v = vol;
    switch (id) {
      case "tsarvul":
        noise(160, { vol: 0.025 * v, type: "bandpass", freq: 700, freqTo: 1600, q: 2 });
        break;
      case "prase":
        // oink!
        tone(330, 90, { type: "sawtooth", vol: 0.03 * v, slide: 120 });
        tone(400, 120, { type: "sawtooth", vol: 0.03 * v, at: 90, slide: -150 });
        break;
      case "tesla":
        noise(140, { vol: 0.04 * v, type: "highpass", freq: 3500 });
        tone(90, 140, { type: "square", vol: 0.02 * v, slide: 400 });
        break;
      case "kobilitsa":
        noise(300, { vol: 0.02 * v, type: "bandpass", freq: 500, freqTo: 900, q: 1.5 });
        break;
      case "gaida":
        // a short drone with the chanter on top
        tone(146.83, 380, { type: "sawtooth", vol: 0.018 * v });
        tone(587.33, 300, { type: "sawtooth", vol: 0.014 * v, at: 40, slide: 40 });
        break;
      case "banitsa":
      case "rakia":
        noise(120, { vol: 0.02 * v, type: "bandpass", freq: 1200, freqTo: 600, q: 1.2 });
        break;
      case "martenitsa":
        bell(1318.51, 140, 0.012 * v, 0);
        break;
      case "pishtov":
        noise(110, { vol: 0.05 * v, type: "lowpass", freq: 2400, freqTo: 300 });
        tone(140, 80, { type: "square", vol: 0.025 * v, slide: -80 });
        break;
      case "sarp":
        noise(140, { vol: 0.035 * v, type: "bandpass", freq: 2500, freqTo: 6000, q: 2 });
        break;
      case "bradva":
        noise(200, { vol: 0.03 * v, type: "bandpass", freq: 500, freqTo: 1400, q: 1.5 });
        break;
      case "kaval": {
        const notes = [587.33, 659.25, 739.99, 880, 987.77];
        tone(notes[Math.floor(Math.random() * notes.length)]!, 120, { type: "sine", vol: 0.015 * v, send: 0.3 });
        break;
      }
      case "kazan":
        tone(180, 160, { type: "triangle", vol: 0.04 * v, slide: -60 });
        break;
      case "krik":
        tone(90, 260, { type: "sine", vol: 0.08 * v, slide: -40, at: 300 });
        noise(220, { vol: 0.05 * v, type: "lowpass", freq: 900, freqTo: 120, at: 300 });
        break;
      case "plashilo":
        noise(160, { vol: 0.03 * v, type: "bandpass", freq: 900, q: 1 });
        break;
      case "chesan":
      case "kosher":
        break;
    }
  },
  /** 🐓 dawn: кукуригу! (ку-ку-ри-гууу, the last syllable long and wavering) */
  rooster() {
    if (!vol) return;
    // (2026-12-03, owner: "doesn't sound like a rooster") ку – ку – ри – гуууу: three short clipped calls climbing,
    // then the long screechy crow that holds and falls at the end; a square wave through bright, nasal formants,
    // a fast throat rattle and some clipping. A second rooster answers from far away.
    const crow = (at: number, k: number, gain: number) =>
      voice(
        [
          [0, 620 * k], [110, 700 * k],
          [150, 700 * k], [170, 760 * k], [290, 820 * k],
          [320, 860 * k], [350, 980 * k], [450, 1060 * k],
          [480, 1180 * k], [560, 1320 * k], [900, 1300 * k], [1150, 1220 * k], [1380, 1000 * k], [1520, 820 * k],
        ],
        [
          [0, 0], [18, 0.75], [100, 0.6], [125, 0.02],
          [170, 0.02], [188, 0.85], [275, 0.65], [300, 0.02],
          [330, 0.02], [348, 0.9], [440, 0.7], [462, 0.05],
          [485, 0.05], [520, 1], [950, 0.95], [1250, 0.75], [1450, 0.4], [1540, 0],
        ],
        { vol: gain * vol, type: "square", formants: [[1300, 3, 1.3], [2500, 4, 1.1], [3700, 6, 0.6]], vib: 22, vibHz: 7, rasp: 0.12, rough: 0.7, roughHz: 48, drive: 0.5, at },
      );
    crow(0, 1, 0.16);
    crow(1900, 0.93, 0.05);
  },
  /** 🐺 dusk: a wolf howls far away (a second one answers) */
  howl() {
    if (!vol) return;
    voice(
      [[0, 330], [500, 520], [1500, 560], [2300, 470], [2800, 380]],
      [[0, 0], [400, 0.7], [1600, 0.9], [2400, 0.5], [2850, 0]],
      { vol: 0.16 * vol, type: "triangle", formants: [[600, 3, 1.4], [1200, 5, 0.6]], vib: 9, vibHz: 5 },
    );
    voice(
      [[0, 290], [600, 440], [1500, 470], [2100, 400]],
      [[0, 0], [500, 0.4], [1500, 0.5], [2150, 0]],
      { vol: 0.07 * vol, type: "triangle", formants: [[520, 3, 1.4]], vib: 7, vibHz: 4.5, at: 1500 },
    );
  },
  wave() {
    if (!vol) return;
    // a war drum + horn: the next wave
    for (const at of [0, 180, 360]) tone(70, 200, { type: "sine", vol: 0.1 * vol, at, slide: -20 });
    tone(220, 500, { type: "sawtooth", vol: 0.03 * vol, at: 360, attack: 0.05 });
    tone(330, 500, { type: "sawtooth", vol: 0.02 * vol, at: 360, attack: 0.05 });
  },
  streak() {
    if (!vol) return;
    [784, 988, 1175, 1568].forEach((f, i) => tone(f, 120, { type: "square", vol: 0.025 * vol, at: i * 60, send: 0.3 }));
  },
  boom(big = false) {
    if (!vol || !gap("boom", 90)) return;
    tone(big ? 70 : 110, big ? 700 : 260, { type: "sine", vol: (big ? 0.16 : 0.06) * vol, slide: -60 });
    noise(big ? 900 : 260, { vol: (big ? 0.1 : 0.04) * vol, type: "lowpass", freq: 1600, freqTo: 120 });
  },
  zap() {
    if (!vol || !gap("zap", 70)) return;
    noise(90, { vol: 0.035 * vol, type: "highpass", freq: 4500 });
  },
  level() {
    if (!vol) return;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i === 3 ? 360 : 110, { type: "square", vol: 0.03 * vol, at: i * 85, send: 0.3 }));
  },
  chest() {
    if (!vol) return;
    [392, 523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => bell(f, 500, 0.03 * vol, i * 90));
  },
  evolve() {
    if (!vol) return;
    [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      tone(f, 260, { type: "sawtooth", vol: 0.02 * vol, at: i * 70, send: 0.4 });
      bell(f * 2, 400, 0.02 * vol, i * 70);
    });
  },
  boss() {
    if (!vol) return;
    // a low horn, twice
    for (const at of [0, 600]) {
      tone(98, 520, { type: "sawtooth", vol: 0.05 * vol, at, attack: 0.08 });
      tone(146.83, 520, { type: "sawtooth", vol: 0.03 * vol, at, attack: 0.08 });
    }
  },
  event() {
    if (!vol) return;
    bell(880, 400, 0.04 * vol, 0);
    bell(1174.66, 500, 0.04 * vol, 160);
  },
  dash() {
    if (!vol) return;
    noise(180, { vol: 0.035 * vol, type: "bandpass", freq: 1200, freqTo: 4000, q: 1.5 });
  },
  skill() {
    if (!vol) return;
    [392, 587.33, 783.99, 1174.66].forEach((f, i) => tone(f, 200, { type: "triangle", vol: 0.04 * vol, at: i * 50, send: 0.4 }));
    noise(400, { vol: 0.03 * vol, type: "highpass", freq: 3000, at: 100 });
  },
  down() {
    if (!vol) return;
    [392, 349.23, 311.13, 261.63].forEach((f, i) => tone(f, 260, { type: "triangle", vol: 0.05 * vol, at: i * 180 }));
  },
  revive() {
    if (!vol) return;
    [261.63, 392, 523.25, 783.99].forEach((f, i) => bell(f, 400, 0.03 * vol, i * 80));
  },
};
