// What the English listener hears of the sound: the loudness in 80 bands, every 10 ms, as Kaldi computes it. The sound comes in with 16 kHz.
const N = 400, HOP = 160, FFT = 512, HALF = FFT / 2;
export const BANDS = 80;
const LOW = 20, HIGH = 7600;
/** What stands for no sound at all. The model knows nothing below it, but it is only cut off there once the voice has been lifted (`ear.ts`). */
export const SILENT = Math.log(1.1920929e-7);
const mel = (hz: number) => 1127 * Math.log(1 + hz / 700);
const WINDOW = Float64Array.from({ length: N }, (_, i) => (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1))) ** 0.85);
const FILTERS = (() => {
  const low = mel(LOW), step = (mel(HIGH) - low) / (BANDS + 1);
  return Array.from({ length: BANDS }, (_, b) => {
    const left = low + b * step, w: number[] = [];
    let from = -1;
    for (let i = 0; i < HALF; i++) {
      const m = mel((i * 16000) / FFT), v = Math.min((m - left) / step, (left + 2 * step - m) / step);
      if (v > 0) { if (from < 0) from = i; w.push(v); }
    }
    return { from, w: Float64Array.from(w) };
  });
})();
const COS = Float64Array.from({ length: HALF }, (_, i) => Math.cos((2 * Math.PI * i) / FFT)), SIN = Float64Array.from({ length: HALF }, (_, i) => -Math.sin((2 * Math.PI * i) / FFT));
const TURNED = Uint16Array.from({ length: FFT }, (_, i) => { let r = 0; for (let b = 1, x = i; b < FFT; b <<= 1, x >>= 1) r = (r << 1) | (x & 1); return r; });
const re = new Float64Array(FFT), im = new Float64Array(FFT), power = new Float64Array(HALF);
function fft() {
  for (let size = 2; size <= FFT; size <<= 1) {
    const h = size >> 1, by = FFT / size;
    for (let a = 0; a < FFT; a += size) for (let k = 0; k < h; k++) {
      const i = a + k, j = i + h, c = COS[k * by], s = SIN[k * by], x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c;
      re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y;
    }
  }
}

export class Bands {
  /** Frames × 80, of those that have not been taken yet. */
  private out: number[] = [];
  private buf = new Float32Array((N - HOP) / 2); // before the first sound there is silence

  push(x: Float32Array) {
    const b = new Float32Array(this.buf.length + x.length);
    b.set(this.buf); b.set(x, this.buf.length);
    let o = 0;
    for (; o + N <= b.length; o += HOP) this.frame(b, o);
    this.buf = b.slice(o);
  }
  private frame(b: Float32Array, o: number) {
    let mean = 0;
    for (let i = 0; i < N; i++) mean += b[o + i];
    mean /= N;
    re.fill(0); im.fill(0);
    for (let i = 0; i < N; i++) re[TURNED[i]] = (b[o + i] - mean - 0.97 * (b[o + Math.max(0, i - 1)] - mean)) * WINDOW[i];
    fft();
    for (let i = 0; i < HALF; i++) power[i] = re[i] * re[i] + im[i] * im[i];
    for (const { from, w } of FILTERS) {
      let s = 0;
      for (let i = 0; i < w.length; i++) s += power[from + i] * w[i];
      this.out.push(Math.log(Math.max(s, 1e-20)));
    }
  }
  /** The next `n` frames, if there are as many. The first `by` of them do not come again. */
  take(n: number, by: number): Float32Array | null {
    if (this.out.length < n * BANDS) return null;
    const x = Float32Array.from(this.out.slice(0, n * BANDS));
    this.out.splice(0, by * BANDS);
    return x;
  }
}
