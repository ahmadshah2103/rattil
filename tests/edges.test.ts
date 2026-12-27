// Where one word ends and the next one begins inside a recitation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { between } from '../src/lib/edges.ts';

const RATE = 16000;
let seed = 1;
const noise = () => (seed = (seed * 16807) % 2147483647) / 1073741824 - 1;
/** A voice at 120 Hz with two resonances, like a vowel. */
const vowel = (f1: number, f2: number, loud: number) => (t: number) => { let x = 0; for (let k = 1; k < 30; k++) { const f = 120 * k; x += (Math.exp(-(((f - f1) / 120) ** 2)) + 0.5 * Math.exp(-(((f - f2) / 160) ** 2))) * Math.sin(2 * Math.PI * f * t); } return x * loud; };
const parts = (...p: [seconds: number, f: (t: number) => number][]) => Float32Array.from(p.flatMap(([s, f]) => Array.from({ length: Math.round(s * RATE) }, (_, i) => f(i / RATE) + noise() * 1e-4)));
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) <= 0.021, `${a.toFixed(3)} is not ${b.toFixed(3)}`);

test('a vowel that runs into a hiss ends where the hiss begins', () => {
  const x = parts([0.5, vowel(700, 1200, 0.2)], [0.15, () => noise() * 0.1], [0.4, vowel(300, 2200, 0.2)]), e = between(x, 0.38, 0.56);
  near(e.end, 0.5);
  near(e.begin, 0.5);
});
test('between two vowels with a closed mouth between them, each keeps what is its own', () => {
  const x = parts([0.5, vowel(700, 1200, 0.2)], [0.07, () => 0], [0.4, vowel(300, 2200, 0.2)]), e = between(x, 0.4, 0.58);
  near(e.end, 0.5);
  assert.ok(e.begin >= e.end && e.begin <= 0.59);
});
test('before a pause a word may die away, and the next one still begins on its first sound', () => {
  const x = parts([0.5, vowel(700, 1200, 0.2)], [0.6, () => 0], [0.4, vowel(300, 2200, 0.2)]), e = between(x, 0.4, 1.12);
  near(e.begin, 1.1);
  assert.ok(e.end > 1 && e.end < e.begin);
});
