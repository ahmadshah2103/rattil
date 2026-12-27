// The English listener: sound comes in, and what was said comes out, while it is being said. Its large part runs with ONNX Runtime.
import * as ort from 'onnxruntime-web/wasm';
import { BANDS, Bands, SILENT } from './bands.ts';
import { Reader, Reading, WIDE, type State } from './reader.ts';

/** Frames that are heard at once, and by how many it goes on: 0.45 s and 0.32 s. */
const LONG = 45, STEP = 32;
/** Samples of silence before somebody speaks. The first sound would be missed without them. */
const BEFORE = 4800;
/** The softest noise that a microphone could tell from silence. */
const HISS = 4e-5;
/** How loud speech is in the recordings the model has learned from, as the logarithm of its strongest frame, and how far below that it is lifted.
 *  Some microphones are twenty times as quiet, and then it would understand little. By `FADE` in each step it forgets how loud somebody was. */
const LOUD = 5, LIFT = 7, FADE = 0.03;

export class Ear {
  private session: ort.InferenceSession;
  private state: State[];
  readonly reader: Reader;
  private bands = new Bands();
  /** How loud the voice is. It is kept from one word to the next. */
  private loud = LOUD - LIFT / 2;
  private mind: Record<string, ort.Tensor> = {};

  private constructor(session: ort.InferenceSession, reader: Reader) { this.session = session; this.reader = reader; this.state = reader.state; this.reset(); }
  static async open(model: Uint8Array, tables: ArrayBuffer): Promise<Ear> {
    return new Ear(await ort.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }), new Reader(tables));
  }
  /** Forgets what it has heard. */
  reset() {
    this.bands = new Bands();
    this.push(new Float32Array(BEFORE));
    this.mind = Object.fromEntries(this.state.map((s) => { const n = s.dims.reduce((a, b) => a * b, 1); return [s.in, s.whole ? new ort.Tensor('int64', new BigInt64Array(n), s.dims) : new ort.Tensor('float32', new Float32Array(n), s.dims)]; }));
  }
  private level(x: Float32Array) {
    let top = -Infinity;
    for (let f = 0; f < x.length; f += BANDS) { let s = 0; for (let b = 0; b < BANDS; b++) s += Math.exp(x[f + b]); if (s > top) top = s; }
    this.loud = Math.max(Math.log(top), this.loud - FADE, LOUD - LIFT);
    const by = LOUD - this.loud;
    for (let i = 0; i < x.length; i++) x[i] = Math.max(x[i] + by, SILENT);
  }
  /** No room is as still as nothing but zeros, and out of those the model makes words. */
  push(x: Float32Array) { this.bands.push(x.map((v) => v + (Math.random() - 0.5) * HISS)); }
  /** Listens to what has come in, in steps of 0.32 s. Gives false when there is not enough for one. */
  async step(to: Reading): Promise<boolean> {
    const x = this.bands.take(LONG, STEP);
    if (!x) return false;
    this.level(x);
    const out = await this.session.run({ x: new ort.Tensor('float32', x, [1, LONG, BANDS]), ...this.mind });
    this.mind = Object.fromEntries(this.state.map((s) => [s.in, out[s.out] as ort.Tensor]));
    const heard = out[this.session.outputNames[0]].data as Float32Array;
    for (let t = 0; t + WIDE <= heard.length; t += WIDE) to.hear(heard.subarray(t, t + WIDE));
    return true;
  }
}
