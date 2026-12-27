// Whisper-style log-mel frames (80 bands, 10 ms steps) from 16 kHz audio, computed as the audio arrives.

const N = 400, HOP = 160, BINS = 201;
export const MELS = 80;
/** Frames of silence the model wants before and after the audio (0.4 s). */
export const PAD = 40;

// Slaney mel filters, stored sparsely.
const FILTERS = (() => {
  const fsp = 200 / 3, mlog = 1000 / fsp, step = Math.log(6.4) / 27;
  const toMel = (f: number) => (f >= 1000 ? mlog + Math.log(f / 1000) / step : f / fsp);
  const toHz = (m: number) => (m >= mlog ? 1000 * Math.exp(step * (m - mlog)) : m * fsp);
  const top = toMel(8000);
  const pt = Array.from({ length: MELS + 2 }, (_, i) => toHz((top * i) / (MELS + 1)));
  return Array.from({ length: MELS }, (_, m) => {
    const w: number[] = []; let from = -1;
    for (let k = 0; k < BINS; k++) {
      const f = (8000 * k) / (BINS - 1);
      const v = Math.min((f - pt[m]) / (pt[m + 1] - pt[m]), (pt[m + 2] - f) / (pt[m + 2] - pt[m + 1]));
      if (v > 0) { if (from < 0) from = k; w.push((v * 2) / (pt[m + 2] - pt[m])); } else if (from >= 0) break;
    }
    return { from: Math.max(0, from), w: Float64Array.from(w) };
  });
})();
const WINDOW = Float64Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));

// 400-point FFT in stages of 4, 4, 5 and 5.
const STAGES = (() => {
  let p = 1;
  return [4, 4, 5, 5].map((R) => {
    const t = N / R, out = new Uint16Array(N), wr = new Float64Array(N), wi = new Float64Array(N);
    for (let i = 0; i < t; i++) for (let q = 0; q < R; q++) {
      const k = i % p, a = (-2 * Math.PI * q * k) / (p * R);
      out[i * R + q] = (i - k) * R + k + q * p;
      wr[i * R + q] = Math.cos(a); wi[i * R + q] = Math.sin(a);
    }
    const dr = new Float64Array(R * R), di = new Float64Array(R * R);
    for (let a = 0; a < R; a++) for (let b = 0; b < R; b++) { dr[a * R + b] = Math.cos((-2 * Math.PI * a * b) / R); di[a * R + b] = Math.sin((-2 * Math.PI * a * b) / R); }
    p *= R;
    return { R, t, out, wr, wi, dr, di };
  });
})();
let xr = new Float64Array(N), xi = new Float64Array(N), yr = new Float64Array(N), yi = new Float64Array(N);
const ur = new Float64Array(5), ui = new Float64Array(5);
function fft() {
  for (const { R, t, out, wr, wi, dr, di } of STAGES) {
    for (let i = 0; i < t; i++) {
      for (let q = 0; q < R; q++) {
        const a = xr[i + q * t], b = xi[i + q * t], c = wr[i * R + q], d = wi[i * R + q];
        ur[q] = a * c - b * d; ui[q] = a * d + b * c;
      }
      for (let o = 0; o < R; o++) {
        let sr = 0, si = 0;
        for (let q = 0; q < R; q++) { const c = dr[o * R + q], d = di[o * R + q]; sr += ur[q] * c - ui[q] * d; si += ur[q] * d + ui[q] * c; }
        const j = out[i * R + o];
        yr[j] = sr; yi[j] = si;
      }
    }
    [xr, yr] = [yr, xr]; [xi, yi] = [yi, xi];
  }
}

/** Log-mel frames of a growing recording. Silence is assumed before its start. */
export class MelStream {
  /** Frames × 80, natural scale (log10 power), from frame `gone` on. */
  data = new Float32Array(MELS * 512);
  frames = 0;
  gone = 0;
  private tail = new Float32Array(0); // samples still needed
  private at = -N / 2; // sample index where `tail` begins, relative to the first real sample

  constructor() { this.reset(); }
  reset() { this.frames = this.gone = 0; this.at = -N / 2; this.tail = new Float32Array(N / 2); }

  /** Forgets what comes before a frame, once that is worth the trouble. */
  drop(before: number) {
    if (before - this.gone < 3000) return;
    this.data.copyWithin(0, (before - this.gone) * MELS, (this.frames - this.gone) * MELS);
    this.gone = before;
  }

  push(x: Float32Array) {
    const buf = new Float32Array(this.tail.length + x.length);
    buf.set(this.tail); buf.set(x, this.tail.length);
    let o = 0;
    const room = Math.floor((buf.length - N) / HOP) + 1;
    const need = (this.frames - this.gone + room) * MELS;
    if (room > 0 && need > this.data.length) {
      const d = new Float32Array(Math.max(this.data.length * 2, need));
      d.set(this.data); this.data = d;
    }
    while (o + N <= buf.length) {
      const two = o + HOP + N <= buf.length;
      for (let i = 0; i < N; i++) { xr[i] = buf[o + i] * WINDOW[i]; xi[i] = two ? buf[o + HOP + i] * WINDOW[i] : 0; }
      fft();
      this.write(two);
      o += two ? 2 * HOP : HOP;
    }
    this.tail = buf.slice(o);
    this.at += o;
  }

  private write(two: boolean) {
    const A = POWER_A, B = POWER_B;
    for (let k = 0; k < BINS; k++) {
      const j = (N - k) % N;
      const ar = (xr[k] + xr[j]) / 2, ai = (xi[k] - xi[j]) / 2, br = (xi[k] + xi[j]) / 2, bi = (xr[j] - xr[k]) / 2;
      A[k] = ar * ar + ai * ai; B[k] = br * br + bi * bi;
    }
    for (const P of two ? [A, B] : [A]) {
      const row = (this.frames++ - this.gone) * MELS;
      for (let m = 0; m < MELS; m++) {
        const { from, w } = FILTERS[m];
        let s = 0;
        for (let i = 0; i < w.length; i++) s += P[from + i] * w[i];
        this.data[row + m] = Math.log10(s > 1e-10 ? s : 1e-10);
      }
    }
  }
}
const POWER_A = new Float64Array(BINS), POWER_B = new Float64Array(BINS);

/** Model input for frames [a, b): bands first, scaled the way Whisper does, with silence around it if asked. */
export function melInput(mel: MelStream, a: number, b: number, padBefore: number, padAfter: number): { data: Float32Array; frames: number } {
  let n = padBefore + (b - a) + padAfter;
  n -= n % 2;
  const out = new Float32Array(MELS * n), first = (a - mel.gone) * MELS;
  let top = -10;
  for (let i = first; i < first + (b - a) * MELS; i++) if (mel.data[i] > top) top = mel.data[i];
  const floor = Math.max(-10, top - 8);
  out.fill((floor + 4) / 4);
  for (let f = 0; f < b - a && padBefore + f < n; f++) for (let m = 0; m < MELS; m++) {
    const v = mel.data[first + f * MELS + m];
    out[m * n + padBefore + f] = ((v > floor ? v : floor) + 4) / 4;
  }
  return { data: out, frames: n };
}
