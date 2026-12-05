/**
 * 🦇 Шмирколет — its own music and sounds, all synthesized (no files). A night-time, dreamy sound: a
 * warm pad, a music box / kalimba / celesta arpeggio, a soft flute melody, a round bass and lo-fi
 * brushed drums, everything through a big generated reverb. Every place has its own song (key, tempo,
 * instruments); the layers come in as the flight goes on (calm in the menu → full band later), and the
 * sound effects are tuned to the song's scale, so every point "rings in tune".
 */

import { GAME_AUDIO_LATENCY, audioLookahead, startAudioTicker } from "../../utils/audioTicker";
import { registerGameAudio } from "../../webrtc/gameAudioTap";

type Inst = "box" | "kalimba" | "celesta" | "pluck";

interface Song {
  name: string;
  bpm: number;
  /** 4 chords × 2 bars: [bass root, ...voicing] */
  chords: string[][];
  /** 8 bars × 8 eighth notes: note, "-" hold, "." rest */
  melody: string[];
  arp: Inst;
  /** pentatonic notes for the sound effects (low → high) */
  scale: string[];
  swing: number;
  tone: number; // music low-pass
  /** bars per chord (default 2 → 4 chords; 1 → 8 chords) */
  chordBars?: 1 | 2;
  /** the melody instrument (default: the flute) */
  lead?: Inst;
  /** sleigh bells instead of the shaker */
  bells?: boolean;
}

const SONGS: Song[] = [
  {
    // Нощното село: D major, a music box and a wooden flute, unhurried and warm
    name: "Приспивна",
    bpm: 84,
    chords: [
      ["D2", "D3", "F#3", "A3", "C#4"],
      ["B1", "B2", "D3", "F#3", "A3"],
      ["G1", "G2", "B2", "D3", "F#3"],
      ["A1", "A2", "C#3", "E3", "A3"],
    ],
    melody: [
      "F#5 - - E5 D5 - A4 -",
      "B4 - D5 - E5 - - .",
      "F#5 - A5 - G5 F#5 E5 -",
      "D5 - - - . . . .",
      "G5 - F#5 - E5 - D5 -",
      "B4 - D5 E5 F#5 - - .",
      "E5 - - D5 C#5 - A4 -",
      "D5 - - - - - . .",
    ],
    arp: "box",
    scale: ["D5", "E5", "F#5", "A5", "B5", "D6", "E6", "F#6", "A6"],
    swing: 0.08,
    tone: 7000,
  },
  {
    // Мъртвата гора: A minor, a kalimba and a low breathy flute, mysterious
    name: "Мъгла",
    bpm: 76,
    chords: [
      ["A1", "A2", "E3", "B3", "C4"],
      ["F1", "F2", "C3", "E3", "A3"],
      ["D2", "D3", "F3", "A3", "E4"],
      ["E1", "E2", "B2", "D3", "G#3"],
    ],
    melody: [
      "E5 - - . C5 - B4 -",
      "A4 - - - . . E4 -",
      "F4 - A4 - C5 - E5 -",
      "D5 - C5 - A4 - - .",
      "D5 - - F5 E5 - D5 -",
      "C5 - A4 - - . . .",
      "B4 - - C5 D5 - E5 -",
      "E5 - - - - . . .",
    ],
    arp: "kalimba",
    scale: ["A4", "C5", "D5", "E5", "G5", "A5", "C6", "D6", "E6"],
    swing: 0.12,
    tone: 4200,
  },
  {
    // Коледен Пирин (2026-12-04, owner: a Christmas tune there): "Jingle Bells" (J. Pierpont, 1857 — public
    // domain), the chorus; one melody step = a quarter of the tune. Celesta lead, music box, sleigh bells.
    name: "Коледа",
    bpm: 100,
    chordBars: 1,
    chords: [
      ["C2", "C3", "E3", "G3", "C4"],
      ["C2", "C3", "E3", "G3", "C4"],
      ["F1", "F2", "A2", "C3", "F3"],
      ["G1", "G2", "B2", "D3", "F3"],
      ["C2", "C3", "E3", "G3", "C4"],
      ["C2", "C3", "E3", "G3", "C4"],
      ["F1", "F2", "A2", "C3", "F3"],
      ["G1", "G2", "B2", "D3", "F3"],
    ],
    melody: [
      "E5 E5 E5 - E5 E5 E5 -",
      "E5 G5 C5 D5 E5 - - -",
      "F5 F5 F5 F5 F5 E5 E5 E5",
      "E5 D5 D5 E5 D5 - G5 -",
      "E5 E5 E5 - E5 E5 E5 -",
      "E5 G5 C5 D5 E5 - - -",
      "F5 F5 F5 F5 F5 E5 E5 E5",
      "G5 G5 F5 D5 C5 - - .",
    ],
    arp: "box",
    lead: "celesta",
    bells: true,
    scale: ["C5", "D5", "E5", "G5", "A5", "C6", "D6", "E6", "G6"],
    swing: 0,
    tone: 7500,
  },
  {
    // Звездното небе: F# minor, a soft synth pluck, flute and fuller drums, wistful and wide
    name: "Звезди",
    bpm: 100,
    chords: [
      ["F#1", "F#2", "C#3", "G#3", "A3"],
      ["D2", "D3", "A3", "C#4", "F#4"],
      ["A1", "A2", "E3", "A3", "C#4"],
      ["E1", "E2", "B2", "E3", "G#3"],
    ],
    melody: [
      "C#5 - - A4 C#5 - E5 -",
      "F#5 - E5 - C#5 - - .",
      "D5 - - C#5 A4 - F#4 -",
      "A4 - - - B4 - C#5 -",
      "E5 - - C#5 E5 - A5 -",
      "G#5 - F#5 - E5 - - .",
      "B4 - - C#5 E5 - G#5 -",
      "F#5 - - - - . . .",
    ],
    arp: "pluck",
    scale: ["F#5", "G#5", "A5", "C#6", "E6", "F#6", "G#6", "A6", "C#7"],
    swing: 0.05,
    tone: 8000,
  },
];

const SEMI: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function hz(name: string) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) return 0;
  const midi = 12 * (Number(m[3]) + 1) + SEMI[m[1]!]! + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
  return 440 * Math.pow(2, (midi - 69) / 12);
}
const split = (s: string) => s.trim().split(/\s+/);

class BatAudio {
  private ctx: AudioContext | null = null;
  private unregister: (() => void) | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private musicIn!: GainNode;
  private tone!: BiquadFilterNode;
  private sfx!: GainNode;
  private verb!: GainNode; // send → reverb
  private delay!: GainNode; // send → echo
  private noise!: AudioBuffer;
  /** stops the scheduler tick (a worker timer: keeps time in a background tab) */
  private timer: (() => void) | null = null;
  private nextTime = 0;
  private step = 0; // 0..127 (8 bars of 16ths)
  private song = 0;
  private pendingSong: number | null = null;
  /** 0 menu (pad + arp) · 1 bass + shaker · 2 drums · 3 melody · 4 everything */
  private layer = 0;
  private musicVol = 0.5;
  private musicOn = true;
  sfxOn = true;

  private ac(): AudioContext | null {
    try {
      if (!this.ctx) {
        const ctx = new AudioContext({ latencyHint: GAME_AUDIO_LATENCY });
        this.ctx = ctx;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.ratio.value = 3;
        comp.connect(ctx.destination);
        this.unregister = registerGameAudio(ctx, comp); // 🎮 heard in my screen share too
        this.master = ctx.createGain();
        this.master.gain.value = 0.9;
        this.master.connect(comp);
        this.musicBus = ctx.createGain();
        this.musicBus.gain.value = this.musicOn ? this.musicVol : 0;
        this.musicBus.connect(this.master);
        this.tone = ctx.createBiquadFilter();
        this.tone.type = "lowpass";
        this.tone.frequency.value = 8000;
        this.tone.Q.value = 0.4;
        this.tone.connect(this.musicBus);
        this.musicIn = ctx.createGain();
        this.musicIn.connect(this.tone);
        this.sfx = ctx.createGain();
        this.sfx.gain.value = 0.8;
        this.sfx.connect(this.master);
        // a big soft room: generated impulse response (stereo noise, decaying)
        const conv = ctx.createConvolver();
        const len = Math.floor(ctx.sampleRate * 3.2);
        const ir = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const d = ir.getChannelData(ch);
          for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
        }
        conv.buffer = ir;
        const verbOut = ctx.createGain();
        verbOut.gain.value = 0.55;
        this.verb = ctx.createGain();
        this.verb.connect(conv).connect(verbOut);
        verbOut.connect(this.musicBus);
        // a gentle echo
        this.delay = ctx.createGain();
        const dl = ctx.createDelay(2);
        dl.delayTime.value = 0.42;
        const fb = ctx.createGain();
        fb.gain.value = 0.32;
        const damp = ctx.createBiquadFilter();
        damp.type = "lowpass";
        damp.frequency.value = 2400;
        this.delay.connect(dl);
        dl.connect(damp).connect(fb).connect(dl);
        damp.connect(this.musicBus);
        const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const nd = nb.getChannelData(0);
        for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
        this.noise = nb;
      }
      if (this.ctx.state === "suspended") void this.ctx.resume();
      return this.ctx;
    } catch {
      return null;
    }
  }

  /* ───── settings ───── */

  setMusic(on: boolean, vol: number) {
    this.musicOn = on;
    this.musicVol = vol;
    if (this.ctx) this.musicBus.gain.setTargetAtTime(on ? vol : 0, this.ctx.currentTime, 0.1);
  }

  /** Where the flight is: which song and how full the band is. */
  setScene(song: number, layer: number) {
    if (song !== this.song && song !== this.pendingSong) this.pendingSong = song;
    this.layer = layer;
  }

  /** Muffled after a crash, clear again when flying. */
  setMuffled(on: boolean) {
    if (!this.ctx) return;
    const s = SONGS[this.song]!;
    this.tone.frequency.setTargetAtTime(on ? 650 : s.tone, this.ctx.currentTime, on ? 0.12 : 0.4);
  }

  start() {
    const ctx = this.ac();
    if (!ctx || this.timer !== null) return;
    this.preload();
    this.nextTime = ctx.currentTime + 0.1;
    this.tone.frequency.setTargetAtTime(SONGS[this.song]!.tone, ctx.currentTime, 0.2);
    this.timer = startAudioTicker(() => this.pump(), 25);
  }

  stop() {
    this.timer?.();
    this.timer = null;
  }

  dispose() {
    this.stop();
    this.unregister?.();
    this.unregister = null;
    void this.ctx?.close();
    this.ctx = null;
    this.samples.clear();
  }

  private pump() {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    if (this.nextTime < now - 0.3) this.nextTime = now + 0.05;
    const ahead = now + audioLookahead(0.15);
    while (this.nextTime < ahead) {
      // a new place: change song on the next bar line
      if (this.pendingSong !== null && this.step % 16 === 0) {
        this.song = this.pendingSong;
        this.pendingSong = null;
        this.step = 0;
        this.tone.frequency.setTargetAtTime(SONGS[this.song]!.tone, this.nextTime, 0.5);
        this.chime(this.nextTime);
      }
      const s = SONGS[this.song]!;
      const len = 60 / s.bpm / 4;
      const swing = this.step % 2 === 1 ? s.swing * len : 0;
      this.playStep(s, this.step, this.nextTime + swing, len);
      this.nextTime += len;
      this.step = (this.step + 1) % 128;
    }
  }

  private playStep(s: Song, step: number, t: number, len: number) {
    const bar = Math.floor(step / 16);
    const st = step % 16;
    const cb = s.chordBars ?? 2;
    const chord = s.chords[Math.floor(bar / cb)]!;
    const root = hz(chord[0]!);
    const voicing = chord.slice(1).map(hz);
    const L = this.layer;

    // pad: a new chord every 2 bars, long and soft
    if (st === 0 && bar % cb === 0) for (const f of voicing) this.pad(f, t, len * 16 * cb);

    // arpeggio: 8ths in the menu, 16ths later; up and down the chord across two octaves
    const notes = [...voicing, ...voicing.map((f) => f * 2)];
    const order = [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1, 2, 3];
    const sixteenth = L >= 4;
    if (sixteenth || st % 2 === 0) {
      const f = notes[order[st]! % notes.length]! * 2;
      this.inst(s.arp, f, t, sixteenth && st % 2 ? 0.55 : 1);
    }

    // bass: root on 1, a soft fifth on the "and" of 3
    if (L >= 1) {
      if (st === 0) this.bass(root, t, len * 7);
      if (st === 10) this.bass(root * 1.5, t, len * 3);
      if (st === 14 && bar % 2 === 1) this.bass(root * 2, t, len * 2);
    }

    // drums: shaker 8ths, then a soft kick + brushed snare, an open hat at the top
    if (s.bells) {
      if (L >= 1 && st % 2 === 0) this.sleigh(t, st % 4 === 0 ? 1 : 0.6);
      else if (L >= 3) this.sleigh(t, 0.35);
    } else if (L >= 1 && st % 2 === 0) this.shaker(t, st % 4 === 2 ? 1 : 0.55);
    if (L >= 2) {
      if (st === 0 || st === 8 || (st === 11 && bar % 2 === 1)) this.kick(t);
      if (st === 4 || st === 12) this.brush(t);
    }
    if (L >= 4 && st === 14) this.hat(t);

    // melody (8ths): the flute (or the song's own lead)
    if (L >= 3 && st % 2 === 0) {
      const toks = split(s.melody[bar]!);
      const i = st / 2;
      const tok = toks[i]!;
      if (tok !== "." && tok !== "-") {
        let n = 1;
        while (toks[i + n] === "-") n++;
        const f = hz(tok);
        if (s.lead) this.inst(s.lead, f, t, 1.1);
        else this.flute(f, t, len * 2 * n * 0.95);
      }
    }
  }

  /* ───── instruments ───── */

  private envGain(t: number, peak: number, attack: number, hold: number, release: number) {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.setValueAtTime(Math.max(0.0002, peak), t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
    return g;
  }

  private send(node: AudioNode, verb: number, delay = 0) {
    node.connect(this.musicIn);
    if (verb > 0) {
      const v = this.ctx!.createGain();
      v.gain.value = verb;
      node.connect(v).connect(this.verb);
    }
    if (delay > 0) {
      const d = this.ctx!.createGain();
      d.gain.value = delay;
      node.connect(d).connect(this.delay);
    }
  }

  private osc(type: OscillatorType, f: number, t: number, end: number, dest: AudioNode, detune = 0) {
    const o = this.ctx!.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.detune.value = detune;
    o.connect(dest);
    o.start(t);
    o.stop(end + 0.05);
    return o;
  }

  private pad(f: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const g = this.envGain(t, 0.018, 1.4, Math.max(0, dur - 1.4), 2.2);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.linearRampToValueAtTime(1300, t + dur * 0.5);
    lp.frequency.linearRampToValueAtTime(700, t + dur + 2);
    lp.connect(g);
    const end = t + dur + 2.3;
    this.osc("sawtooth", f, t, end, lp, -8);
    this.osc("sawtooth", f, t, end, lp, 8);
    this.osc("triangle", f / 2, t, end, lp);
    this.send(g, 0.9);
  }

  private inst(kind: Inst, f: number, t: number, vel: number) {
    const ctx = this.ctx!;
    if (kind === "box") {
      // music box: a bright tine with a slightly out-of-tune overtone
      const g = this.envGain(t, 0.05 * vel, 0.003, 0, 1.3);
      this.osc("sine", f, t, t + 1.4, g);
      const g2 = this.envGain(t, 0.016 * vel, 0.002, 0, 0.4);
      this.osc("sine", f * 3.01, t, t + 0.5, g2);
      g2.connect(g);
      this.send(g, 0.7, 0.25);
    } else if (kind === "kalimba") {
      const g = this.envGain(t, 0.06 * vel, 0.002, 0, 0.9);
      const o = this.osc("triangle", f, t, t + 1, g);
      o.frequency.setValueAtTime(f * 1.02, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
      const g2 = this.envGain(t, 0.02 * vel, 0.001, 0, 0.12);
      this.osc("sine", f * 5.4, t, t + 0.2, g2);
      g2.connect(g);
      this.send(g, 0.8, 0.3);
    } else if (kind === "celesta") {
      const g = this.envGain(t, 0.045 * vel, 0.002, 0, 1.8);
      this.osc("sine", f, t, t + 1.9, g);
      const g2 = this.envGain(t, 0.014 * vel, 0.002, 0, 0.6);
      this.osc("sine", f * 2, t, t + 0.7, g2);
      g2.connect(g);
      this.send(g, 0.9, 0.35);
    } else {
      // soft synth pluck through a closing filter
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(3200, t);
      lp.frequency.exponentialRampToValueAtTime(500, t + 0.35);
      const g = this.envGain(t, 0.04 * vel, 0.004, 0, 0.6);
      lp.connect(g);
      this.osc("sawtooth", f, t, t + 0.7, lp, -5);
      this.osc("square", f, t, t + 0.7, lp, 5);
      this.send(g, 0.6, 0.4);
    }
  }

  private flute(f: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const g = this.envGain(t, 0.05, 0.09, Math.max(0, dur - 0.09), 0.35);
    const o = this.osc("sine", f, t, t + dur + 0.4, g);
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.2;
    const vd = ctx.createGain();
    vd.gain.setValueAtTime(0, t);
    vd.gain.linearRampToValueAtTime(f * 0.006, t + 0.35);
    vib.connect(vd).connect(o.frequency);
    vib.start(t);
    vib.stop(t + dur + 0.45);
    const og = this.envGain(t, 0.006, 0.1, dur, 0.3);
    this.osc("triangle", f * 2, t, t + dur + 0.4, og);
    og.connect(g);
    // breath
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = f * 2;
    bp.Q.value = 2;
    const ng = this.envGain(t, 0.012, 0.05, Math.max(0, dur - 0.1), 0.2);
    n.connect(bp).connect(ng);
    n.start(t, Math.random() * 0.5);
    n.stop(t + dur + 0.3);
    ng.connect(g);
    this.send(g, 0.75, 0.3);
  }

  private bass(f: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 380;
    const g = this.envGain(t, 0.09, 0.02, Math.max(0, dur - 0.1), 0.25);
    lp.connect(g);
    this.osc("sine", f, t, t + dur + 0.3, lp);
    this.osc("triangle", f, t, t + dur + 0.3, lp, 4);
    this.send(g, 0.1);
  }

  private noiseHit(t: number, peak: number, decay: number, type: BiquadFilterType, freq: number, q: number, verb: number, dest?: AudioNode) {
    const ctx = this.ctx!;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = this.envGain(t, peak, 0.002, 0, decay);
    n.connect(f).connect(g);
    n.start(t, Math.random() * 0.8);
    n.stop(t + decay + 0.05);
    if (dest) g.connect(dest);
    else this.send(g, verb);
  }

  private kick(t: number) {
    const ctx = this.ctx!;
    const g = this.envGain(t, 0.32, 0.003, 0.02, 0.22);
    const o = this.osc("sine", 110, t, t + 0.3, g);
    o.frequency.setValueAtTime(120, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.14);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 900;
    g.connect(lp);
    this.send(lp, 0.05);
  }

  private brush(t: number) {
    this.noiseHit(t, 0.06, 0.2, "bandpass", 2400, 0.8, 0.35);
  }

  private shaker(t: number, vel: number) {
    this.noiseHit(t, 0.018 * vel, 0.05, "highpass", 7000, 0.7, 0.15);
  }

  /** Sleigh bells: a shiver of high noise and a few tiny metal tines. */
  private sleigh(t: number, vel: number) {
    this.noiseHit(t, 0.03 * vel, 0.08, "bandpass", 8500, 1.4, 0.2);
    for (let k = 0; k < 3; k++) {
      const tt = t + k * 0.012;
      const g = this.envGain(tt, 0.006 * vel, 0.001, 0, 0.09);
      this.osc("sine", 5200 + Math.random() * 2600, tt, tt + 0.1, g);
      this.send(g, 0.25);
    }
  }

  private hat(t: number) {
    this.noiseHit(t, 0.02, 0.28, "highpass", 8000, 0.5, 0.3);
  }

  /** A soft glittering chime when the song changes (a new place). */
  private chime(t: number) {
    const s = SONGS[this.song]!;
    s.scale.slice(3, 8).forEach((n, i) => this.inst("celesta", hz(n), t + i * 0.07, 0.8));
  }

  /* ───── sound effects ───── */

  private sfxOut(node: AudioNode, verb = 0.25) {
    node.connect(this.sfx);
    if (verb > 0 && this.verb) {
      const v = this.ctx!.createGain();
      v.gain.value = verb;
      node.connect(v).connect(this.verb);
    }
  }

  flap() {
    const ctx = this.ac();
    if (!ctx || !this.sfxOn) return;
    const t = ctx.currentTime;
    // a soft whoosh of a wing
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 1.2;
    const p = 0.9 + Math.random() * 0.2;
    bp.frequency.setValueAtTime(1400 * p, t);
    bp.frequency.exponentialRampToValueAtTime(420 * p, t + 0.11);
    const g = this.envGain(t, 0.11, 0.006, 0.01, 0.1);
    n.connect(bp).connect(g);
    n.start(t, Math.random() * 0.8);
    n.stop(t + 0.15);
    this.sfxOut(g, 0.05);
    // and a tiny "puff" of a voice
    const og = this.envGain(t, 0.025, 0.004, 0, 0.07);
    const o = this.osc("sine", 520 * p, t, t + 0.1, og);
    o.frequency.exponentialRampToValueAtTime(330 * p, t + 0.08);
    this.sfxOut(og, 0);
  }

  point(score: number) {
    const ctx = this.ac();
    if (!ctx || !this.sfxOn) return;
    const t = ctx.currentTime;
    const sc = SONGS[this.song]!.scale;
    // climbs the scale with the score, then starts over
    const i = (score - 1) % (sc.length - 2);
    for (const [k, n] of [
      [0, sc[i]!],
      [0.07, sc[i + 2]!],
    ] as const) {
      const f = hz(n);
      const g = this.envGain(t + k, 0.07, 0.002, 0, 0.7);
      this.osc("sine", f, t + k, t + k + 0.8, g);
      const g2 = this.envGain(t + k, 0.02, 0.002, 0, 0.25);
      this.osc("triangle", f * 2, t + k, t + k + 0.3, g2);
      g2.connect(g);
      this.sfxOut(g, 0.45);
    }
  }

  firefly() {
    const ctx = this.ac();
    if (!ctx || !this.sfxOn) return;
    const t = ctx.currentTime;
    const sc = SONGS[this.song]!.scale;
    const f = hz(sc[4 + Math.floor(Math.random() * 5)]!) * 2;
    for (let k = 0; k < 3; k++) {
      const g = this.envGain(t + k * 0.045, 0.03 / (k + 1), 0.002, 0, 0.5);
      this.osc("sine", f * (k === 1 ? 1.5 : k === 2 ? 2 : 1), t + k * 0.045, t + k * 0.045 + 0.55, g);
      this.sfxOut(g, 0.6);
    }
  }

  /** ✨ the golden firefly: a bright run up the scale + a low "whoom" as time slows */
  gold() {
    const ctx = this.ac();
    if (!ctx || !this.sfxOn) return;
    const t = ctx.currentTime;
    const sc = SONGS[this.song]!.scale;
    sc.forEach((n, k) => {
      const f = hz(n) * 2;
      const g = this.envGain(t + k * 0.04, 0.045, 0.002, 0, 0.7);
      this.osc("sine", f, t + k * 0.04, t + k * 0.04 + 0.8, g);
      this.sfxOut(g, 0.7);
    });
    const g = this.envGain(t, 0.12, 0.02, 0.1, 0.9);
    const o = this.osc("sine", 220, t, t + 1.1, g);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.9);
    this.sfxOut(g, 0.3);
  }

  /** 🛡️ a shield appears: a glassy rising shimmer */
  shieldUp() {
    const ctx = this.ac();
    if (!ctx || !this.sfxOn) return;
    const t = ctx.currentTime;
    const sc = SONGS[this.song]!.scale;
    [0, 2, 4, 7].forEach((i, k) => {
      const f = hz(sc[i]!);
      const g = this.envGain(t + k * 0.06, 0.05, 0.004, 0.05, 0.6);
      this.osc("triangle", f, t + k * 0.06, t + k * 0.06 + 0.7, g);
      this.osc("sine", f * 2.01, t + k * 0.06, t + k * 0.06 + 0.7, g);
      this.sfxOut(g, 0.6);
    });
  }

  /** 🛡️ the shield takes the hit: a bubble pop + glass */
  shieldPop() {
    const ctx = this.ac();
    if (!ctx || !this.sfxOn) return;
    const t = ctx.currentTime;
    const g = this.envGain(t, 0.2, 0.002, 0, 0.12);
    const o = this.osc("sine", 900, t, t + 0.15, g);
    o.frequency.exponentialRampToValueAtTime(180, t + 0.1);
    this.sfxOut(g, 0.2);
    this.noiseHitSfx(t, 0.12, 0.25, 6000);
    for (let k = 0; k < 5; k++) {
      const tt = t + 0.02 + k * 0.03;
      const gg = this.envGain(tt, 0.025, 0.001, 0, 0.3);
      this.osc("sine", 2400 + Math.random() * 2400, tt, tt + 0.35, gg);
      this.sfxOut(gg, 0.5);
    }
  }

  private noiseHitSfx(t: number, peak: number, decay: number, freq: number) {
    const ctx = this.ctx!;
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = freq;
    const g = this.envGain(t, peak, 0.002, 0, decay);
    n.connect(f).connect(g);
    n.start(t, Math.random() * 0.5);
    n.stop(t + decay + 0.05);
    this.sfxOut(g, 0.3);
  }

  hit() {
    const ctx = this.ac();
    if (!ctx || !this.sfxOn) return;
    const t = ctx.currentTime;
    const g = this.envGain(t, 0.28, 0.003, 0.02, 0.3);
    const o = this.osc("sine", 180, t, t + 0.4, g);
    o.frequency.exponentialRampToValueAtTime(46, t + 0.28);
    this.sfxOut(g, 0.15);
    const n = ctx.createBufferSource();
    n.buffer = this.noise;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 900;
    const ng = this.envGain(t, 0.14, 0.002, 0, 0.2);
    n.connect(lp).connect(ng);
    n.start(t);
    n.stop(t + 0.25);
    this.sfxOut(ng, 0.1);
    // 2026-12-04: the owner's own "whoo" recording (was a sad little "boop-boop")
    void this.playSample("/sounds/bat/whoo.mp3", 0.9, t + 0.05);
  }

  private samples = new Map<string, Promise<AudioBuffer | null>>();
  /** A short recorded sound (fetched + decoded once), through the effects bus. */
  private async playSample(url: string, gain: number, at: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    let p = this.samples.get(url);
    if (!p) {
      p = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => ctx.decodeAudioData(b))
        .catch(() => null);
      this.samples.set(url, p);
    }
    const buf = await p;
    if (!buf || this.ctx !== ctx || !this.sfxOn) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g);
    this.sfxOut(g, 0.1);
    src.start(Math.max(at, ctx.currentTime));
  }

  /** load the recorded sounds early, so the first crash isn't silent */
  preload() {
    const ctx = this.ac();
    if (!ctx) return;
    for (const url of ["/sounds/bat/whoo.mp3"]) {
      if (this.samples.has(url)) continue;
      this.samples.set(
        url,
        fetch(url)
          .then((r) => r.arrayBuffer())
          .then((b) => ctx.decodeAudioData(b))
          .catch(() => null),
      );
    }
  }

  land() {
    const ctx = this.ac();
    if (!ctx || !this.sfxOn) return;
    const t = ctx.currentTime;
    const g = this.envGain(t, 0.12, 0.003, 0, 0.16);
    const o = this.osc("sine", 120, t, t + 0.2, g);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
    this.sfxOut(g, 0.1);
  }

  record() {
    const ctx = this.ac();
    if (!ctx || !this.sfxOn) return;
    const t = ctx.currentTime;
    const sc = SONGS[this.song]!.scale;
    [0, 2, 3, 5, 7, 8].forEach((i, k) => {
      const f = hz(sc[i]!);
      const g = this.envGain(t + k * 0.08, 0.06, 0.002, 0, 0.9);
      this.osc("sine", f, t + k * 0.08, t + k * 0.08 + 1, g);
      const og = this.envGain(t + k * 0.08, 0.015, 0.002, 0, 0.25);
      this.osc("triangle", f * 2, t + k * 0.08, t + k * 0.08 + 0.3, og);
      og.connect(g);
      this.sfxOut(g, 0.6);
    });
  }

  songName(i: number) {
    return SONGS[i % SONGS.length]!.name;
  }
}

export const batAudio = new BatAudio();
