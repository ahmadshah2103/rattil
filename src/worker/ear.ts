/// <reference lib="webworker" />
// The English listener, off the main thread. A question names what may be said; what was said is told while it is being said.
import * as ort from 'onnxruntime-web/wasm';
import { Resampler } from '../lib/engine/resample.ts';
import { Ear } from '../lib/ear/ear.ts';
import { named } from '../lib/ear/names.ts';
import { Reading } from '../lib/ear/reader.ts';

export type ToEar =
  | { t: 'load'; base: string }
  /** Something is asked now, with number `n`. `rate`: samples in a second of the sound that comes. */
  | { t: 'ask'; n: number; phrases: string[]; rate: number }
  | { t: 'audio'; pcm: Float32Array }
  /** Nothing is asked any more. */
  | { t: 'rest' };
export type FromEar =
  | { t: 'ready' }
  | { t: 'failed'; message: string }
  /** `text`: what was said since the question, or since the last pause. `fits`: which of the phrases that is, if any. `pause`: whether they
   *  have stopped speaking, for a moment or for good. `silent`: seconds since anything was said. */
  | { t: 'heard'; n: number; text: string; fits: string | null; pause: 'no' | 'short' | 'long'; silent: number };

/** Seconds in one frame of what the model hears. */
const FRAME = 0.04;
/** Seconds of quiet that end an answer that fits, and any other one. */
const SHORT = 0.24, LONG = 0.68;
const post = (m: FromEar) => self.postMessage(m);
interface Asked { n: number; phrases: string[]; /** Not yet while the model is on its way. */ reading?: Reading }
let ear: Ear | null = null, asked: Asked | null = null, res: Resampler | null = null, rate = 0, silent = 0, busy = false;
let before: Float32Array[] = [];

async function load(base: string) {
  const file = async (name: string) => { const r = await fetch(new URL(`model/${name}`, base)); if (!r.ok) throw new Error(`The listener could not be loaded (${r.status}).`); return r.arrayBuffer(); };
  const root = base.endsWith('/') || /\.[a-z0-9]+$/i.test(base.split('/').pop() ?? '') ? base : `${base}/`;
  ort.env.wasm.wasmPaths = new URL('ort/', root).href;
  ort.env.wasm.numThreads = 1;
  ort.env.logLevel = 'error';
  const [model, tables] = await Promise.all([file('english.onnx'), file('english.bin')]);
  ear = await Ear.open(new Uint8Array(model), tables);
}
/** Whoever speaks at once is heard from the beginning, even while the model is still on its way. */
const WAIT = 200;
async function go() {
  if (busy || !ear || !asked) return;
  busy = true;
  try {
    for (;;) {
      const q: Asked | null = asked;
      if (!q) break;
      if (!q.reading) { ear.reset(); q.reading = new Reading(ear.reader, q.phrases); }
      for (const x of before.splice(0)) ear.push(x);
      const r: Reading = q.reading, at = r.frames;
      if (!(await ear.step(r))) break;
      if (asked !== q) continue;
      const text = named(r.free(), q.phrases), quiet = r.quiet * FRAME, best = r.closest(), fits = text && best && best.by >= 0 ? named(best.text, q.phrases) : null;
      const pause = !text || quiet < SHORT ? 'no' : quiet < LONG ? 'short' : 'long';
      silent = text ? quiet : silent + (r.frames - at) * FRAME;
      post({ t: 'heard', n: q.n, text, fits, pause, silent });
      if (pause === 'long') q.reading = new Reading(ear.reader, q.phrases);
    }
  } catch (e) { post({ t: 'failed', message: e instanceof Error ? e.message : String(e) }); }
  busy = false;
}
self.onmessage = (e: MessageEvent<ToEar>) => {
  const m = e.data;
  if (m.t === 'load') load(m.base).then(() => { post({ t: 'ready' }); void go(); }, (e) => post({ t: 'failed', message: e instanceof Error ? e.message : String(e) }));
  else if (m.t === 'rest') { asked = null; before = []; }
  else if (m.t === 'audio') { if (!asked || !res) return; before.push(res.push(m.pcm)); if (before.length > WAIT) before.shift(); void go(); }
  else {
    if (!res || rate !== m.rate) { rate = m.rate; res = new Resampler(rate, 16000); }
    before = []; silent = 0;
    asked = { n: m.n, phrases: m.phrases };
    void go();
  }
};
