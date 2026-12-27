// Makes src-tauri/src/known.bin, the sound that the native app tries its model on before it relies on it (src-tauri/src/listen.rs),
// and what the model hears in it. Nobody's voice is in it: a few vowels and consonants are made up here. node scripts/native-check.ts
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SYMBOLS, V } from '../src/lib/engine/align.ts';
import { MELS, MelStream, melInput } from '../src/lib/engine/mel.ts';
import { ANSWERS, ASKED, INNER, keepInner } from '../src/lib/engine/decide.ts';
import { nodeBands, nodeDecide } from './node-model.ts';

const root = join(import.meta.dirname, '..'), RATE = 16000;
/** Sounds in a row: seconds, how strong the voice and the breath are, and where the mouth lets sound through. */
const SAID: [number, number, number, number[]][] = [
  [0.2, 0, 0, []], [0.35, 1, 0, [720, 1250, 2500]], [0.18, 0.35, 0, [260, 1100, 2400]], [0.3, 1, 0, [300, 2300, 3000]], [0.16, 0, 0.5, [5200, 6500]], [0.3, 1, 0, [330, 800, 2400]], [0.07, 0, 0, []], [0.03, 0, 0.6, [1800, 3400]],
  [0.3, 1, 0, [700, 1200, 2500]], [0.2, 0.3, 0, [240, 900, 2200]], [0.25, 1, 0, [310, 2250, 2950]], [0.14, 0, 0.4, [2600, 3600]], [0.3, 1, 0, [720, 1300, 2500]], [0.22, 0, 0, []],
];
const sound = new Float32Array(Math.round(SAID.reduce((n, x) => n + x[0], 0) * RATE)), seen = new Array(80).fill(0);
let at = 0, seed = 7, phase = 0;
for (const [seconds, voice, breath, mouth] of SAID) for (let n = Math.round(seconds * RATE), i = 0; i < n; i++, at++) {
  const edge = Math.min(1, i / 160, (n - i) / 160), through = (f: number) => mouth.reduce((q, m, k) => q + 1 / (1 + k) / (1 + ((f - m) / (60 + m * 0.05)) ** 2), 0);
  phase += (125 + 12 * Math.sin(at / 4000)) / RATE;
  let v = 0;
  if (voice) for (let k = 1; k <= 30; k++) { if (!(i % 80)) seen[k] = through(k * 125); v += (seen[k] / Math.sqrt(k)) * Math.sin(2 * Math.PI * k * phase); }
  if (breath) for (const m of mouth) { seed = (seed * 16807) % 2147483647; v += (seed / 2147483647 - 0.5) * Math.sin((2 * Math.PI * m * i) / RATE) * 2; }
  sound[at] = v * edge * (voice || breath) * 0.12;
}
const mel = new MelStream();
mel.push(sound);
const FRAMES = mel.frames - (mel.frames % 2), { data, frames } = melInput(mel, 0, FRAMES, 0, 0);
let low = Infinity, high = -Infinity;
for (const v of data) { low = Math.min(low, v); high = Math.max(high, v); }
// What the model hears is taken from the sound as it is stored.
const steps = Uint8Array.from(data, (v) => Math.round(((v - low) / (high - low)) * 255));
const { lp, T, inner } = await (await nodeBands(join(root, 'public/model/tajweed-v2-int7.onnx')))(Float32Array.from(steps, (v) => low + ((high - low) * v) / 255));
const bestOf = (x: Float32Array, of: number, n: number) => Uint8Array.from({ length: n }, (_, t) => { let b = 0; for (let k = 1; k < of; k++) if (x[t * of + k] > x[t * of + b]) b = k; return b; }), best = bestOf(lp, V, T);
writeFileSync(join(root, 'src-tauri/src/known.bin'), Buffer.concat([Buffer.from(Float32Array.of(frames, low, high).buffer), steps, best]));
// The second model is asked about some moments of the same sound, as if a sound were in the middle of each.
const n = 20, rows = new Int8Array(inner!.length), x = new Int8Array(n * ASKED), gaps = new Float32Array(2 * n).fill(0.2);
keepInner(inner!, rows, 0);
for (let i = 0; i < n; i++) for (let m = 0; m < ASKED / INNER; m++) { const t = 25 + i * 5 + (m < 9 ? [-8, -5, -3, -1, 0, 1, 3, 5, 8][m] : 0); x.set(rows.subarray(t * INNER, (t + 1) * INNER), i * ASKED + m * INNER); }
const said = bestOf((await (await nodeDecide(join(root, 'public/model/decide-int7.onnx')))({ x, g: gaps, n }))!, ANSWERS, n);
writeFileSync(join(root, 'src-tauri/src/asked.bin'), Buffer.concat([new Uint8Array(x.buffer), Buffer.from(gaps.buffer), said]));
console.log(`${frames} frames of ${MELS} bands. Heard: ${[...best].filter((x, i) => x && x !== best[i - 1]).map((x) => SYMBOLS[x]).join(' ')}. Decided: ${[...said].map((x) => SYMBOLS[x] ?? '-').join(' ')}`);
