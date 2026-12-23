// AudioWorklet source for the desktop app's native stream sound (see appAudio.ts).
//
// Input 0 (optional) = the call's voices exactly as this page plays them (the "reference").
// Port messages = the PCM the desktop shell captured (16-bit stereo 48 kHz).
// Output = that PCM, played out through a small ring buffer.
//
// 🎙️➖ Voice removal (`processorOptions.aec`, used for "native-all" = Windows 10 whole-PC loopback, which also
// holds the call's voices): the voices reach the capture over a purely DIGITAL path (our <audio> elements →
// Windows mixer → loopback → IPC), so the echo is the reference delayed by D and scaled. D (tens to hundreds
// of ms, changes when the ring buffer drops audio) is found with GCC-PHAT on 8 kHz copies of both signals, and
// a short filter (T taps round D, per channel) = the LEAST-SQUARES fit over the last few seconds (exponentially
// forgotten correlations, solved 4× a second). Averaging over seconds is what makes it work under a loud game:
// the game's own sound is uncorrelated with the voices and averages out (an adaptive per-block filter got
// "taught" by it and removed only a few dB).
export const PCM_WORKLET_SOURCE = `
const N = 16384, HALF = 8192, MASKD = N - 1;
const DEC = 6;                 // 48 kHz -> 8 kHz for the delay search
const MAXLAG = 6400;           // 800 ms at 8 kHz
const T = 32;                  // filter taps round the delay (±0.33 ms: the delay search is ±3 samples)
const REFN = 131072, MASKR = REFN - 1; // 2.7 s of reference at 48 kHz
const EST_EVERY = 24000;       // look for the delay every 0.5 s
const LAMBDA = 1 - 1 / (48000 * 3); // correlations forget with a 3 s time constant
const SOLVE_EVERY = 12000;     // new filter 4× a second
const BLEND = 480;             // and fade over 10 ms from the old one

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

class PcmPlayer extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.capacity = sampleRate * 2; // 2 s ring buffer per channel
    this.left = new Float32Array(this.capacity);
    this.right = new Float32Array(this.capacity);
    this.read = 0;
    this.write = 0;
    this.size = 0;
    this.maxLatency = Math.round(sampleRate * 0.25);
    this.aec = !!(options && options.processorOptions && options.processorOptions.aec);
    if (this.aec) this.setupAec();
    this.port.onmessage = (e) => {
      const pcm = new Int16Array(e.data);
      for (let i = 0; i + 1 < pcm.length; i += 2) {
        this.left[this.write] = pcm[i] / 32768;
        this.right[this.write] = pcm[i + 1] / 32768;
        this.write = (this.write + 1) % this.capacity;
        if (this.size < this.capacity) this.size++;
        else this.read = (this.read + 1) % this.capacity;
      }
      // Never drift: if the sender got ahead, drop the oldest audio instead of adding delay.
      if (this.size > this.maxLatency) {
        const drop = this.size - Math.round(this.maxLatency / 2);
        this.read = (this.read + drop) % this.capacity;
        this.size -= drop;
        // The capture now runs 'drop' samples closer to the voices: follow at once.
        if (this.aec && this.delay >= 0) this.moveDelay(this.delay - drop);
      }
    };
  }

  setupAec() {
    this.ref = new Float32Array(REFN);
    this.refPos = 0;
    this.dRef = new Float32Array(N);
    this.dOut = new Float32Array(N);
    this.dPos = 0;
    this.accR = 0; this.accO = 0; this.accN = 0;
    this.dRefE = 0;            // energy of the 8 kHz reference over the last ~1 s (running)
    this.fft = makeFft(N);
    this.xr = new Float64Array(N); this.xi = new Float64Array(N);
    this.yr = new Float64Array(N); this.yi = new Float64Array(N);
    this.sr = new Float64Array(N); this.si = new Float64Array(N); // smoothed cross spectrum
    this.sHave = 0;
    this.stage = 0;
    this.sinceEst = 0;
    this.delay = -1;           // 48 kHz samples, -1 = not found yet
    this.cand = -1; this.candN = 0;
    this.rx = new Float64Array(T);       // autocorrelation of the (delayed) reference, lags 0..T-1
    this.px = [new Float64Array(T), new Float64Array(T)]; // capture × reference, per channel
    this.w = [new Float64Array(T), new Float64Array(T)];
    this.wOld = [new Float64Array(T), new Float64Array(T)];
    this.blend = BLEND;
    this.sinceSolve = 0;
    this.fed = 0;                         // reference energy seen since the last reset (enough to trust a solve?)
    this.A = new Float64Array(T * T);
    this.conf = 0;
    this.inE = 0; this.outE = 0; this.statN = 0;
    this.lastReport = 0;
  }

  moveDelay(d) {
    if (d < 0) d = 0;
    const delta = d - this.delay;
    if (delta === 0) return;
    const had = this.delay >= 0;
    this.delay = d;
    // tap k = lag (off + k); new off = off + delta -> w'[k] = w[k + delta] (keeps cancelling meanwhile)
    for (let c = 0; c < 2; c++) {
      const w = this.w[c], old = w.slice();
      for (let k = 0; k < T; k++) { const j = k + delta; w[k] = had && j >= 0 && j < T ? old[j] : 0; }
      this.wOld[c].set(w);
      this.px[c].fill(0);
    }
    this.rx.fill(0);
    this.fed = 0;
    this.blend = BLEND;
  }

  // Least squares: (R + loading) w = p, R the Toeplitz matrix of rx. Cholesky, T = 32 -> a few thousand ops.
  solve() {
    const rx = this.rx, A = this.A;
    if (rx[0] < 0.02 || this.fed < 0.2) return;
    const load = rx[0] * 1e-4 + 1e-10;
    for (let i = 0; i < T; i++) for (let j = 0; j < T; j++) A[i * T + j] = rx[Math.abs(i - j)] + (i === j ? load : 0);
    for (let j = 0; j < T; j++) {
      let s = A[j * T + j];
      for (let k = 0; k < j; k++) s -= A[j * T + k] * A[j * T + k];
      if (s <= 0) return;
      const d = Math.sqrt(s);
      A[j * T + j] = d;
      for (let i = j + 1; i < T; i++) {
        let t = A[i * T + j];
        for (let k = 0; k < j; k++) t -= A[i * T + k] * A[j * T + k];
        A[i * T + j] = t / d;
      }
    }
    for (let c = 0; c < 2; c++) {
      const p = this.px[c], z = new Float64Array(T), w = new Float64Array(T);
      for (let i = 0; i < T; i++) { let t = p[i]; for (let k = 0; k < i; k++) t -= A[i * T + k] * z[k]; z[i] = t / A[i * T + i]; }
      for (let i = T - 1; i >= 0; i--) { let t = z[i]; for (let k = i + 1; k < T; k++) t -= A[k * T + i] * w[k]; w[i] = t / A[i * T + i]; }
      let bad = false;
      for (let k = 0; k < T; k++) if (!(Math.abs(w[k]) < 8)) bad = true;
      if (bad) continue;
      this.wOld[c].set(this.w[c]);
      this.w[c].set(w);
    }
    this.blend = 0;
  }

  // One heavy step per render quantum, so no single quantum takes long.
  estimateStep() {
    const fft = this.fft;
    if (this.stage === 1) {
      // snapshot: X = last N reference samples, Y = last HALF capture samples (first half zero)
      const end = this.dPos;
      for (let i = 0; i < N; i++) {
        this.xr[i] = this.dRef[(end - N + i) & MASKD]; this.xi[i] = 0;
        this.yr[i] = i < HALF ? 0 : this.dOut[(end - N + i) & MASKD]; this.yi[i] = 0;
      }
      fft(this.xr, this.xi, false);
      this.stage = 2;
    } else if (this.stage === 2) {
      fft(this.yr, this.yi, false);
      this.stage = 3;
    } else if (this.stage === 3) {
      const a = this.sHave ? 0.55 : 0;
      for (let k = 0; k < N; k++) {
        // Y * conj(X)
        const cr = this.yr[k] * this.xr[k] + this.yi[k] * this.xi[k];
        const ci = this.yi[k] * this.xr[k] - this.yr[k] * this.xi[k];
        const m = Math.hypot(cr, ci) + 1e-12;
        this.sr[k] = a * this.sr[k] + (1 - a) * (cr / m);
        this.si[k] = a * this.si[k] + (1 - a) * (ci / m);
      }
      this.sHave = 1;
      for (let k = 0; k < N; k++) {
        const m = Math.hypot(this.sr[k], this.si[k]) + 1e-12;
        this.xr[k] = this.sr[k] / m; this.xi[k] = this.si[k] / m;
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
      this.conf = conf;
      this.stage = 0;
      if (conf < 9) return;
      const d48 = bi * DEC;
      if (this.delay < 0) {
        if (conf >= 14 || (this.cand >= 0 && Math.abs(this.cand - d48) <= 12)) { this.moveDelay(d48); this.cand = -1; }
        else this.cand = d48;
        if (this.delay < 0) this.delay = -1;
        return;
      }
      if (Math.abs(d48 - this.delay) <= 24) { this.cand = -1; return; }
      if (this.cand >= 0 && Math.abs(this.cand - d48) <= 12) { this.moveDelay(d48); this.cand = -1; }
      else this.cand = d48;
    }
  }

  process(inputs, outputs) {
    const out = outputs[0];
    const l = out[0];
    const r = out[1] || out[0];
    const input = inputs[0];
    const inL = input && input[0];
    const inR = input && input[1];
    for (let i = 0; i < l.length; i++) {
      let yl = 0, yr = 0;
      if (this.size > 0) {
        yl = this.left[this.read];
        yr = this.right[this.read];
        this.read = (this.read + 1) % this.capacity;
        this.size--;
      }
      if (this.aec) {
        const x = inL ? (inR ? (inL[i] + inR[i]) * 0.5 : inL[i]) : 0;
        const pos = this.refPos;
        this.ref[pos & MASKR] = x;
        this.refPos = pos + 1;
        // 8 kHz copies
        this.accR += x; this.accO += (yl + yr) * 0.5; this.accN++;
        if (this.accN === DEC) {
          const xr = this.accR / DEC;
          const old = this.dRef[(this.dPos - 8000) & MASKD];
          this.dRefE += xr * xr - old * old;
          if (this.dRefE < 0) this.dRefE = 0;
          this.dRef[this.dPos & MASKD] = xr;
          this.dOut[this.dPos & MASKD] = this.accO / DEC;
          this.dPos++;
          this.accR = 0; this.accO = 0; this.accN = 0;
        }
        if (this.delay >= 0) {
          const ref = this.ref, m = pos - Math.max(0, this.delay - (T >> 1)); // u[k] = ref[m - k]
          const x0 = ref[m & MASKR];
          const rx = this.rx, p0 = this.px[0], p1 = this.px[1];
          const w0 = this.w[0], w1 = this.w[1];
          let e0 = 0, e1 = 0;
          for (let k = 0; k < T; k++) {
            const u = ref[(m - k) & MASKR];
            rx[k] = LAMBDA * rx[k] + x0 * u;
            p0[k] = LAMBDA * p0[k] + yl * u;
            p1[k] = LAMBDA * p1[k] + yr * u;
            e0 += w0[k] * u; e1 += w1[k] * u;
          }
          this.fed += x0 * x0;
          if (this.blend < BLEND) {
            const o0 = this.wOld[0], o1 = this.wOld[1];
            let f0 = 0, f1 = 0;
            for (let k = 0; k < T; k++) { const u = ref[(m - k) & MASKR]; f0 += o0[k] * u; f1 += o1[k] * u; }
            const a = this.blend / BLEND;
            e0 = f0 + (e0 - f0) * a; e1 = f1 + (e1 - f1) * a;
            this.blend++;
          }
          if (x0 * x0 > 1e-8) { this.inE += yl * yl + yr * yr; this.outE += (yl - e0) ** 2 + (yr - e1) ** 2; this.statN++; }
          yl -= e0; yr -= e1;
        }
      }
      l[i] = yl;
      r[i] = yr;
    }
    if (this.aec) {
      this.sinceEst += l.length;
      if (this.delay >= 0 && (this.sinceSolve += l.length) >= SOLVE_EVERY && this.stage === 0) { this.sinceSolve = 0; this.solve(); }
      if (this.stage > 0) this.estimateStep();
      else if (this.sinceEst >= EST_EVERY) {
        this.sinceEst = 0;
        // only when the voices actually said something in the last second
        if (this.dRefE > 8000 * 1e-6) this.stage = 1;
      }
      if (this.refPos - this.lastReport >= sampleRate * 2) {
        this.lastReport = this.refPos;
        const erle = this.statN > 0 && this.outE > 0 ? 10 * Math.log10(this.inE / this.outE) : 0;
        this.port.postMessage({ delayMs: this.delay >= 0 ? this.delay / 48 : -1, conf: Math.round(this.conf), erle: Math.round(erle * 10) / 10 });
        this.inE = 0; this.outE = 0; this.statN = 0;
      }
    }
    return true;
  }
}
registerProcessor("shmirka-pcm-player", PcmPlayer);
`;
