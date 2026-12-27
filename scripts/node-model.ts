// The listening model in Node, for tests: same runtime and weights as in the browser.
import * as ort from 'onnxruntime-web/wasm';
import { readFileSync } from 'node:fs';
import { MELS, melInput, PAD } from '../src/lib/engine/mel.ts';
import { V } from '../src/lib/engine/align.ts';
import { ASKED, INNER, type Decide } from '../src/lib/engine/decide.ts';
import type { Hear } from '../src/lib/engine/live.ts';

/** Runs the model on bands that are already scaled, with all frames of a band one after another. */
export async function nodeBands(path: string) {
  ort.env.wasm.numThreads = 1;
  const s = await ort.InferenceSession.create(readFileSync(path), { executionProviders: ['wasm'] });
  return async (data: Float32Array) => {
    const out = await s.run({ mel: new ort.Tensor('float32', data, [1, MELS, data.length / MELS]), riwaya: new ort.Tensor('int64', BigInt64Array.of(0n), [1]) });
    const lp = Float32Array.from(out.logprobs.data as Float32Array);
    return { lp, T: lp.length / V, inner: Float32Array.from(out.inner.data as Float32Array) };
  };
}
export async function nodeDecide(path: string): Promise<Decide> {
  ort.env.wasm.numThreads = 1;
  const s = await ort.InferenceSession.create(readFileSync(path), { executionProviders: ['wasm'] });
  return async ({ x, g, n }) => Float32Array.from((await s.run({ x: new ort.Tensor('int8', x, [n, ASKED / INNER, INNER]), g: new ort.Tensor('float32', g, [n, 2]) })).said.data as Float32Array);
}
export async function nodeModel(path: string): Promise<Hear> {
  const run = await nodeBands(path);
  return (mel, a, b) => run(melInput(mel, a, b, PAD, PAD).data);
}
