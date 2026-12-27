// AudioWorklet source for the desktop app's native stream sound (see appAudio.ts).
//
// Inputs 0..SLOTS-1 (optional) = the call's voices exactly as this page plays them (the "references"), ONE PERSON
// PER INPUT (appAudio.ts feedVoices; more people than inputs share the last one).
// Port messages = the PCM the desktop shell captured (16-bit stereo 48 kHz, ArrayBuffer) or {reset: slot}.
// Output = that PCM, played out through a small ring buffer.
//
// 🎙️➖ Voice removal (`processorOptions.aec`): when the capture also holds the call's voices (Windows 10 whole-PC
// loopback, or audio software like Sonar / Voicemeeter re-playing our sound), the path is DIGITAL (<audio> element →
// Windows mixer → loopback → IPC), so each person's echo is their reference delayed by D and scaled. Every person
// has their own <audio> element = their own playout pipeline, so D is DIFFERENT per person (2026-12-27: one delay
// for everyone removed at most one voice; FakeTaxi's 📊 showed −0 dB). Per slot: D is found with GCC-PHAT on 8 kHz
// copies, and a filter of T taps round D = the LEAST-SQUARES fit over the last few seconds (exponentially forgotten
// correlations, Levinson solve 4× a second). Averaging over seconds is what makes it work under a loud game: the game
// is uncorrelated with the voices and averages out. Ring-buffer underruns / drops shift the capture against the
// references: both are followed at once (moveDelay).
// The reported dB is measured on the CORRELATION with each voice (how much of that voice is left), not on the whole
// sound — under a loud game the whole sound barely changes even when the voices are gone.
export const VOICE_SLOTS = 6;

export const PCM_WORKLET_SOURCE = `
const N = 16384, HALF = 8192, MASKD = N - 1;
const DEC = 6;                 // 48 kHz -> 8 kHz for the delay search
const MAXLAG = 6400;           // 800 ms at 8 kHz
const T = 96;                  // filter taps round the delay (±1 ms; the delay search is ±3 samples)
const HT = T >> 1;
const MOVE = 24;               // re-centre when the delay found is this far off (well inside ±HT)
const REFN = 131072, MASKR = REFN - 1; // 2.7 s of reference at 48 kHz
const SLOTS = ${VOICE_SLOTS};
const EST_EVERY = 24000;       // look for a delay every 0.5 s (one slot at a time, the ones that talked)
const LAMBDA = 1 - 1 / (48000 * 3); // correlations forget with a 3 s time constant
const LAMBDA_Q = Math.pow(LAMBDA, 128);
const SOLVE_EVERY = 12000;     // new filter 4× a second per slot
const BLEND = 480;             // and fade over 10 ms from the old one
const QUIET = 1e-5;            // |sample| below this = the reference is silent

function makeFft(n) {
  const bits = Math.round(Math.log2(n));
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
    rev[i] = r;
  }
  const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = Math.sin((2 * Math.PI * i) / n); }
  return function fft(re, im, inverse) {
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    const sgn = inverse ? 1 : -1;
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let start = 0; start < n; start += size) {
        for (let k = 0; k < half; k++) {
          const wr = cos[k * step], wi = sgn * sin[k * step];
          const a = start + k, b = a + half;
          const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
          re[b] = re[a] - xr; im[b] = im[a] - xi;
          re[a] += xr; im[a] += xi;
        }
      }
    }
  };
}

function makeSlot() {
  return {
    ref: new Float32Array(REFN),
    dRef: new Float32Array(N), dRefE: 0, accR: 0,
    sr: new Float64Array(N), si: new Float64Array(N), sHave: 0,
    delay: -1, cand: -1, conf: 0,
    rx: new Float64Array(T),
    px: [new Float64Array(T), new Float64Array(T)],
    w: [new Float64Array(T), new Float64Array(T)],
    wOld: [new Float64Array(T), new Float64Array(T)],
    blend: BLEND, sinceSolve: 0, fed: 0, lastLoud: -1e9, pk: HT,
    e0: 0, e1: 0, u: 0,
    cb: 0, ca: 0, uu: 0, es: 0, ys: 0,
  };
}

function clearSlot(S) {
  S.dRef.fill(0); S.dRefE = 0; S.accR = 0;
  S.sr.fill(0); S.si.fill(0); S.sHave = 0;
  S.delay = -1; S.cand = -1; S.conf = 0;
  S.rx.fill(0);
  for (let c = 0; c < 2; c++) { S.px[c].fill(0); S.w[c].fill(0); S.wOld[c].fill(0); }
  S.blend = BLEND; S.sinceSolve = 0; S.fed = 0; S.lastLoud = -1e9; S.pk = HT;
  S.cb = 0; S.ca = 0; S.uu = 0; S.es = 0; S.ys = 0;
}

class PcmPlayer extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.capacity = sampleRate * 2; // 2 s ring buffer per channel
    this.left = new Float32Array(this.capacity);
    this.right = new Float32Array(this.capacity);
    this.read = 0;
    this.write = 0;
    this.size = 0;
    this.started = false;
    this.maxLatency = Math.round(sampleRate * 0.25);
    this.aec = !!(options && options.processorOptions && options.processorOptions.aec);
    if (this.aec) this.setupAec();
    this.port.onmessage = (e) => {
      if (!(e.data instanceof ArrayBuffer)) {
        if (this.aec && e.data && typeof e.data.reset === "number" && this.slots[e.data.reset]) clearSlot(this.slots[e.data.reset]);
        return;
      }
      const pcm = new Int16Array(e.data);
      for (let i = 0; i + 1 < pcm.length; i += 2) {
        this.left[this.write] = pcm[i] / 32768;
        this.right[this.write] = pcm[i + 1] / 32768;
        this.write = (this.write + 1) % this.capacity;
        if (this.size < this.capacity) this.size++;
        else this.read = (this.read + 1) % this.capacity;
      }
      this.started = true;
      // Never drift: if the sender got ahead, drop the oldest audio instead of adding delay.
      if (this.size > this.maxLatency) {
        const drop = this.size - Math.round(this.maxLatency / 2);
        this.read = (this.read + drop) % this.capacity;
        this.size -= drop;
        // The capture now runs 'drop' samples closer to the voices: follow at once.
        if (this.aec) for (const S of this.slots) if (S.delay >= 0) this.moveDelay(S, S.delay - drop);
      }
    };
  }

  setupAec() {
    this.slots = [];
    for (let s = 0; s < SLOTS; s++) this.slots.push(makeSlot());
    this.refPos = 0;
    this.dOut = new Float32Array(N);
    this.dPos = 0;
    this.accO = 0; this.accN = 0;
    this.fft = makeFft(N);
    this.xr = new Float64Array(N); this.xi = new Float64Array(N);
    this.yr = new Float64Array(N); this.yi = new Float64Array(N);
    this.stage = 0;
    this.est = 0;              // slot being estimated
    this.estRR = 0;
    this.solveRR = 0;
    this.sinceEst = 0;
    this.act = [];
    this.f = new Float64Array(T); this.g = new Float64Array(T); this.r = new Float64Array(T);
    this.x = [new Float64Array(T), new Float64Array(T)];
    this.lastReport = 0;
  }

  moveDelay(S, d) {
    if (d < 0) d = 0;
    if (d > REFN - T - 512) { clearSlot(S); return; }
    const delta = d - S.delay;
    if (delta === 0) return;
    S.delay = d;
    // tap k = lag (off + k); new off = off + delta -> w'[k] = w[k + delta] (keeps cancelling meanwhile)
    for (let c = 0; c < 2; c++) {
      const w = S.w[c], old = w.slice();
      for (let k = 0; k < T; k++) { const j = k + delta; w[k] = j >= 0 && j < T ? old[j] : 0; }
      S.wOld[c].set(w);
      S.px[c].fill(0);
    }
    S.pk = Math.max(0, Math.min(T - 1, S.pk - delta));
    S.rx.fill(0);
    S.fed = 0;
    S.blend = BLEND;
  }

  // Least squares: (R + loading) w = p, R the symmetric Toeplitz matrix of rx -> Levinson recursion, O(T²).
  solve(S) {
    const rx = S.rx;
    if (rx[0] < 0.02 || S.fed < 0.2) return;
    const r = this.r, f = this.f, g = this.g;
    r.set(rx);
    r[0] += rx[0] * 1e-3 + 1e-10;
    const x0 = this.x[0], x1 = this.x[1], p0 = S.px[0], p1 = S.px[1];
    f[0] = 1 / r[0]; x0[0] = p0[0] / r[0]; x1[0] = p1[0] / r[0];
    for (let k = 1; k < T; k++) {
      let ef = 0;
      for (let i = 0; i < k; i++) ef += r[k - i] * f[i];
      const den = 1 - ef * ef; // f satisfies R_k f = e_1, the backward vector is f reversed (symmetric Toeplitz)
      if (!(den > 1e-9)) return;
      for (let i = 0; i <= k; i++) {
        const fi = i < k ? f[i] : 0, bi = i > 0 ? f[k - i] : 0;
        g[i] = (fi - ef * bi) / den;
      }
      for (let i = 0; i <= k; i++) f[i] = g[i];
      let e0 = 0, e1 = 0;
      for (let i = 0; i < k; i++) { e0 += r[k - i] * x0[i]; e1 += r[k - i] * x1[i]; }
      x0[k] = 0; x1[k] = 0;
      const a0 = p0[k] - e0, a1 = p1[k] - e1;
      for (let i = 0; i <= k; i++) { x0[i] += a0 * f[k - i]; x1[i] += a1 * f[k - i]; }
    }
    for (let k = 0; k < T; k++) if (!(Math.abs(x0[k]) < 8) || !(Math.abs(x1[k]) < 8)) return;
    let pk = 0, best = -1;
    for (let k = 0; k < T; k++) {
      S.wOld[0][k] = S.w[0][k]; S.wOld[1][k] = S.w[1][k];
      S.w[0][k] = x0[k]; S.w[1][k] = x1[k];
      const m = Math.abs(x0[k]) + Math.abs(x1[k]);
      if (m > best) { best = m; pk = k; }
    }
    S.pk = pk;
    S.blend = 0;
  }

  // One heavy step per render quantum, so no single quantum takes long.
  estimateStep() {
    const fft = this.fft, S = this.slots[this.est];
    if (this.stage === 1) {
      // snapshot: X = last N reference samples, Y = last HALF capture samples (first half zero)
      const end = this.dPos;
      for (let i = 0; i < N; i++) {
        this.xr[i] = S.dRef[(end - N + i) & MASKD]; this.xi[i] = 0;
        this.yr[i] = i < HALF ? 0 : this.dOut[(end - N + i) & MASKD]; this.yi[i] = 0;
      }
      fft(this.xr, this.xi, false);
      this.stage = 2;
    } else if (this.stage === 2) {
      fft(this.yr, this.yi, false);
      this.stage = 3;
    } else if (this.stage === 3) {
      const a = S.sHave ? 0.55 : 0;
      for (let k = 0; k < N; k++) {
        // Y * conj(X)
        const cr = this.yr[k] * this.xr[k] + this.yi[k] * this.xi[k];
        const ci = this.yi[k] * this.xr[k] - this.yr[k] * this.xi[k];
        const m = Math.hypot(cr, ci) + 1e-12;
        S.sr[k] = a * S.sr[k] + (1 - a) * (cr / m);
        S.si[k] = a * S.si[k] + (1 - a) * (ci / m);
      }
      S.sHave = 1;
      for (let k = 0; k < N; k++) {
        const m = Math.hypot(S.sr[k], S.si[k]) + 1e-12;
        this.xr[k] = S.sr[k] / m; this.xi[k] = S.si[k] / m;
      }
      this.stage = 4;
    } else if (this.stage === 4) {
      fft(this.xr, this.xi, true);
      let best = -1, bi = 0, sum2 = 0;
      for (let d = 0; d <= MAXLAG; d++) {
        const v = this.xr[d];
        sum2 += v * v;
        if (v > best) { best = v; bi = d; }
      }
      const rms = Math.sqrt(sum2 / (MAXLAG + 1)) + 1e-12;
      const conf = best / rms;
      S.conf = conf;
      this.stage = 0;
      if (conf < 9) return;
      const d48 = bi * DEC;
      if (S.delay < 0) {
        if (conf >= 14 || (S.cand >= 0 && Math.abs(S.cand - d48) <= 12)) {
          S.delay = d48; S.cand = -1; S.pk = HT;
          for (let c = 0; c < 2; c++) { S.w[c].fill(0); S.wOld[c].fill(0); S.px[c].fill(0); }
          S.rx.fill(0); S.fed = 0; S.blend = BLEND;
        } else S.cand = d48;
        return;
      }
      if (Math.abs(d48 - S.delay) <= MOVE) { S.cand = -1; return; }
      if (conf >= 14 || (S.cand >= 0 && Math.abs(S.cand - d48) <= 12)) { this.moveDelay(S, d48); S.cand = -1; }
      else S.cand = d48;
    }
  }

  process(inputs, outputs) {
    const out = outputs[0];
    const l = out[0];
    const r = out[1] || out[0];
    const aec = this.aec;
    const slots = this.slots;
    let missing = 0;
    const act = this.act;
    if (aec) {
      // slots whose voice can still be in the capture right now (silent ones only decay their statistics)
      act.length = 0;
      for (let s = 0; s < SLOTS; s++) {
        const S = slots[s];
        if (S.delay < 0) continue;
        if (this.refPos - S.lastLoud <= S.delay + T + 256) act.push(S);
        else for (let k = 0; k < T; k++) { S.rx[k] *= LAMBDA_Q; S.px[0][k] *= LAMBDA_Q; S.px[1][k] *= LAMBDA_Q; }
      }
    }
    for (let i = 0; i < l.length; i++) {
      let yl = 0, yr = 0;
      if (this.size > 0) {
        yl = this.left[this.read];
        yr = this.right[this.read];
        this.read = (this.read + 1) % this.capacity;
        this.size--;
      } else if (this.started) missing++;
      if (aec) {
        const pos = this.refPos;
        for (let s = 0; s < SLOTS; s++) {
          const inp = inputs[s];
          const x = inp && inp[0] ? inp[0][i] : 0;
          const S = slots[s];
          S.ref[pos & MASKR] = x;
          S.accR += x;
          if (x > QUIET || x < -QUIET) S.lastLoud = pos;
        }
        this.refPos = pos + 1;
        // 8 kHz copies
        this.accO += (yl + yr) * 0.5; this.accN++;
        if (this.accN === DEC) {
          const dp = this.dPos;
          for (let s = 0; s < SLOTS; s++) {
            const S = slots[s];
            const xr = S.accR / DEC;
            const old = S.dRef[(dp - 8000) & MASKD];
            S.dRefE += xr * xr - old * old;
            if (S.dRefE < 0) S.dRefE = 0;
            S.dRef[dp & MASKD] = xr;
            S.accR = 0;
          }
          this.dOut[dp & MASKD] = this.accO / DEC;
          this.dPos = dp + 1;
          this.accO = 0; this.accN = 0;
        }
        if (act.length) {
          let E0 = 0, E1 = 0;
          for (let a = 0; a < act.length; a++) {
            const S = act[a];
            const ref = S.ref, m = pos - Math.max(0, S.delay - HT); // u[k] = ref[m - k]
            const x0 = ref[m & MASKR];
            const rx = S.rx, p0 = S.px[0], p1 = S.px[1];
            const w0 = S.w[0], w1 = S.w[1];
            let e0 = 0, e1 = 0;
            for (let k = 0; k < T; k++) {
              const u = ref[(m - k) & MASKR];
              rx[k] = LAMBDA * rx[k] + x0 * u;
              p0[k] = LAMBDA * p0[k] + yl * u;
              p1[k] = LAMBDA * p1[k] + yr * u;
              e0 += w0[k] * u; e1 += w1[k] * u;
            }
            S.fed += x0 * x0;
            if (S.blend < BLEND) {
              const o0 = S.wOld[0], o1 = S.wOld[1];
              let f0 = 0, f1 = 0;
              for (let k = 0; k < T; k++) { const u = ref[(m - k) & MASKR]; f0 += o0[k] * u; f1 += o1[k] * u; }
              const b = S.blend / BLEND;
              e0 = f0 + (e0 - f0) * b; e1 = f1 + (e1 - f1) * b;
              S.blend++;
            }
            S.e0 = e0; S.e1 = e1; S.u = ref[(m - S.pk) & MASKR];
            E0 += e0; E1 += e1;
          }
          const yM = (yl + yr) * 0.5, rM = (yl - E0 + yr - E1) * 0.5, yy = yl * yl + yr * yr;
          for (let a = 0; a < act.length; a++) {
            const S = act[a], u = S.u;
            if (u * u > 1e-10) { S.cb += yM * u; S.ca += rM * u; S.uu += u * u; S.es += S.e0 * S.e0 + S.e1 * S.e1; S.ys += yy; }
          }
          yl -= E0; yr -= E1;
        }
      }
      l[i] = yl;
      r[i] = yr;
    }
    if (aec) {
      // an underrun = the capture now arrives 'missing' samples later than the voices: follow at once
      if (missing > 0) for (const S of slots) if (S.delay >= 0) this.moveDelay(S, S.delay + missing);
      let solved = false;
      for (let n = 0; n < SLOTS; n++) if (slots[n].delay >= 0) slots[n].sinceSolve += l.length;
      if (this.stage === 0) {
        for (let n = 0; n < SLOTS && !solved; n++) {
          const s = (this.solveRR + n) % SLOTS, S = slots[s];
          if (S.delay >= 0 && S.sinceSolve >= SOLVE_EVERY) { S.sinceSolve = 0; this.solve(S); this.solveRR = s + 1; solved = true; }
        }
      }
      this.sinceEst += l.length;
      if (this.stage > 0) this.estimateStep();
      else if (!solved && this.sinceEst >= EST_EVERY) {
        this.sinceEst = 0;
        // only a slot whose voice actually said something in the last second
        for (let n = 0; n < SLOTS; n++) {
          const s = (this.estRR + n) % SLOTS;
          if (slots[s].dRefE > 8000 * 1e-6) { this.est = s; this.estRR = s + 1; this.stage = 1; break; }
        }
      }
      if (this.refPos - this.lastReport >= sampleRate * 2) {
        this.lastReport = this.refPos;
        const voices = [];
        let conf = 0, minErle = 99, found = 0, firstDelay = -1;
        for (let s = 0; s < SLOTS; s++) {
          const S = slots[s];
          conf = Math.max(conf, S.conf);
          if (S.delay >= 0) { found++; if (firstDelay < 0) firstDelay = S.delay / 48; }
          if (S.delay >= 0 && S.uu > 1) {
            const erle = Math.max(-10, Math.min(40, S.ca !== 0 ? 20 * Math.log10(Math.abs(S.cb) / Math.abs(S.ca)) : 40));
            const lvl = S.ys > 0 && S.es > 0 ? 10 * Math.log10(S.es / S.ys) : -99;
            voices.push({ slot: s, delayMs: Math.round(S.delay / 4.8) / 10, erle: Math.round(erle * 10) / 10, lvl: Math.round(lvl) });
            if (lvl > -40) minErle = Math.min(minErle, erle);
          }
          S.cb = 0; S.ca = 0; S.uu = 0; S.es = 0; S.ys = 0;
        }
        this.port.postMessage({ delayMs: firstDelay, conf: Math.round(conf), erle: minErle === 99 ? -1 : Math.round(minErle * 10) / 10, found, voices });
      }
    }
    return true;
  }
}
registerProcessor("shmirka-pcm-player", PcmPlayer);
`;
