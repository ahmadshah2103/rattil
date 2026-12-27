import assert from 'node:assert/strict';
import { test } from 'node:test';
import { voiced } from '../src/lib/voiced.ts';

const RATE = 16000;
/** Pieces of sound in a row: seconds and loudness. A little noise is always there. */
function sound(...pieces: [number, number][]): Int16Array {
  let seed = 3;
  const out: number[] = [];
  for (const [sec, loud] of pieces) for (let i = 0; i < sec * RATE; i++) { seed = (seed * 16807) % 2147483647; out.push((seed / 2147483647 - 0.5) * 60 + loud * Math.sin(i / 9)); }
  return Int16Array.from(out);
}
const near = (x: number, want: number, by = 0.1) => assert.ok(Math.abs(x - want) < by, `${x} is not about ${want}`);

test('an own recording is played from shortly before the first word', () => {
  const [a, z] = voiced(sound([3, 0], [1, 6000], [0.4, 0], [2, 9000], [1.5, 0]));
  near(a, 2.75); near(z, 6.8);
});
test('a click before the first word does not count as voice', () => {
  const [a] = voiced(sound([1, 0], [0.03, 20000], [1, 0], [2, 6000]));
  near(a, 1.78);
});
test('a recording without a pause, or without a voice, is played whole', () => {
  assert.deepEqual(voiced(sound([2, 6000])), [0, 2]);
  const [a, z] = voiced(new Int16Array(RATE)); assert.deepEqual([a, z], [0, 1]);
  assert.deepEqual(voiced(new Int16Array(0)), [0, 0]);
});
