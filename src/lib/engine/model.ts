// Runs the listening model (24 MB), and the small one that decides about single sounds (3 MB, see decide.ts), with ONNX Runtime compiled to
// WebAssembly. The installed app has them run in Rust instead.
import type * as OrtWasm from 'onnxruntime-web/wasm';
import { MELS, melInput, PAD, type MelStream } from './mel.ts';
import { V } from './align.ts';
import { ANSWERS, ASKED, INNER, type Decide } from './decide.ts';
import type { Hearing } from './live.ts';
import { appBase } from './base.ts';

export { appBase };

type Ort = typeof OrtWasm;
type Session = OrtWasm.InferenceSession;

let ort: Ort | null = null, session: Session | null = null, decider: Promise<Session> | null = null;
let providers: string[] = ['wasm'];
/** In the installed app the models run outside of the page, several times faster. */
export interface Outside {
  /** Takes the scaled bands. Gives the log probabilities of all rows, and after them what the model has made of the sound inside. */
  hear(mel: Float32Array): Promise<Float32Array>;
  decide: Decide;
}
let outside: Outside | null = null, instead = async () => {}, from = '';
/** `own` loads the engine of the page, in case the other one stops. */
export const hearOutside = (f: Outside, own: typeof instead) => { outside = f; instead = own; };
/** All numbers of `T` rows, taken apart. */
const apart = (x: Float32Array): Hearing => { const T = x.length / (V + INNER); return { lp: x.slice(0, T * V), T, inner: x.subarray(T * V) }; };
export const threads = () => (self.crossOriginIsolated ? Math.min(4, Math.max(1, Math.floor((navigator.hardwareConcurrency || 2) / 2))) : 1);

const gpuHere = () => typeof navigator !== 'undefined' && !!(navigator as Navigator & { gpu?: unknown }).gpu;

async function loadOrt(wasmOnly = false): Promise<Ort> {
  if (ort && (!wasmOnly || providers[0] === 'wasm')) return ort;
  if (!wasmOnly && gpuHere()) {
    try {
      ort = await import('onnxruntime-web/webgpu') as unknown as Ort;
      providers = ['webgpu', 'wasm'];
      return ort;
    } catch { /* the WebGPU build is missing: the WebAssembly one still hears */ }
  }
  ort = await import('onnxruntime-web/wasm');
  providers = ['wasm'];
  return ort;
}

function prepare(runtime: Ort, base: string) {
  runtime.env.wasm.wasmPaths = new URL('ort/', base).href;
  runtime.env.wasm.numThreads = threads();
  runtime.env.logLevel = 'error';
}

async function createSession(bytes: Uint8Array, base: string): Promise<Session> {
  const opts = { graphOptimizationLevel: 'all' as const, enableCpuMemArena: true };
  let runtime = await loadOrt();
  prepare(runtime, base);
  try {
    return await runtime.InferenceSession.create(bytes, { ...opts, executionProviders: providers });
  } catch (e) {
    if (providers[0] !== 'webgpu') throw e;
    runtime = await loadOrt(true);
    prepare(runtime, base);
    return await runtime.InferenceSession.create(bytes, { ...opts, executionProviders: ['wasm'] });
  }
}

export async function loadModel(base: string, onProgress: (done: number, total: number) => void): Promise<void> {
  if (session) return;
  from = appBase(base);
  const runtime = await loadOrt();
  prepare(runtime, from);
  const res = await fetch(new URL('model/tajweed-v2-int7.onnx', from));
  if (!res.ok || !res.body) throw new Error(`The listening model could not be loaded (${res.status}).`);
  const total = Number(res.headers.get('content-length')) || 23_700_000;
  let bytes = new Uint8Array(total), done = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { value, done: end } = await reader.read();
    if (end) break;
    if (done + value.length > bytes.length) { const more = new Uint8Array(2 * (done + value.length)); more.set(bytes); bytes = more; }
    bytes.set(value, done);
    done += value.length;
    onProgress(done, Math.max(total, done));
  }
  session = await createSession(bytes.subarray(0, done), from);
}
export const ready = () => session !== null || outside !== null;

/** Hears frames [a, b) of the recording. Row t of the result is output frame a/2 + t. */
export async function hear(mel: MelStream, a: number, b: number): Promise<Hearing> {
  const { data, frames } = melInput(mel, a, b, PAD, PAD);
  if (outside) {
    const x = await outside.hear(data).catch(() => null);
    if (x) return apart(x);
    outside = null;
    await instead();
    return hear(mel, a, b);
  }
  const runtime = ort ?? await loadOrt();
  const out = await session!.run({
    mel: new runtime.Tensor('float32', data, [1, MELS, frames]),
    riwaya: new runtime.Tensor('int64', BigInt64Array.of(0n), [1]),
  });
  const [lp, inner] = [out.logprobs, out.inner].map((x) => { const y = Float32Array.from(x.data as Float32Array); x.dispose(); return y; });
  return { lp, T: lp.length / V, inner };
}

/** The second opinion about single sounds. Its model is loaded when it is asked for the first time. */
export const decide: Decide = async (q) => {
  if (outside) return outside.decide(q).catch(() => null);
  try {
    decider ??= fetch(new URL('model/decide-int7.onnx', from)).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return createSession(new Uint8Array(await r.arrayBuffer()), from); });
    decider.catch(() => { decider = null; });
    const runtime = ort ?? await loadOrt();
    const { said } = await (await decider).run({ x: new runtime.Tensor('int8', q.x, [q.n, ASKED / INNER, INNER]), g: new runtime.Tensor('float32', q.g, [q.n, 2]) }), y = Float32Array.from(said.data as Float32Array);
    said.dispose();
    return y.length === q.n * ANSWERS ? y : null;
  } catch { return null; }
};
