// Streaming sample-rate conversion with a windowed-sinc filter. Browsers do this too, but not all of them for a live microphone.
export class Resampler {
  private step: number;
  private half: number;
  private cut: number;
  private buf: Float32Array<ArrayBufferLike> = new Float32Array(0);
  private pos: number;
  private table: Float32Array;
  private static RES = 64;

  constructor(from: number, to: number) {
    this.step = from / to;
    this.cut = Math.min(1, to / from) * 0.94;
    this.half = Math.ceil(16 / this.cut);
    this.pos = 0;
    this.buf = new Float32Array(this.half);
    // half of the symmetric filter, finely sampled
    const n = this.half * Resampler.RES;
    this.table = Float32Array.from({ length: n + 2 }, (_, i) => {
      const x = i / Resampler.RES;
      if (x >= this.half) return 0;
      const a = Math.PI * x * this.cut, w = 0.42 + 0.5 * Math.cos((Math.PI * x) / this.half) + 0.08 * Math.cos((2 * Math.PI * x) / this.half);
      return (x === 0 ? 1 : Math.sin(a) / a) * w * this.cut;
    });
  }

  push(x: Float32Array): Float32Array {
    if (this.step === 1) return x;
    const b = new Float32Array(this.buf.length + x.length);
    b.set(this.buf); b.set(x, this.buf.length);
    const out: number[] = [];
    const H = this.half, R = Resampler.RES;
    // `pos` is measured from sample H of the buffer
    while (Math.floor(this.pos) + 2 * H < b.length) {
      const c = this.pos + H, i0 = Math.ceil(c - H), i1 = Math.floor(c + H);
      let s = 0;
      for (let i = i0; i <= i1; i++) { const d = Math.abs(i - c) * R, k = d | 0, f = d - k; s += b[i] * (this.table[k] * (1 - f) + (this.table[k + 1] ?? 0) * f); }
      out.push(s);
      this.pos += this.step;
    }
    const drop = Math.max(0, Math.floor(this.pos));
    this.buf = b.slice(drop);
    this.pos -= drop;
    return Float32Array.from(out);
  }
}
