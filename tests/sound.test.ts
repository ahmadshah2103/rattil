import assert from 'node:assert/strict';
import { test } from 'node:test';

// The Android app hands the sound over as `Microphone`. Here the test plays that part.
const told: string[] = [];
let hand = (_: string | ArrayBuffer) => {}, answer: string | null = '48000';
const phone = {
  onmessage: null as ((e: { data: string | ArrayBuffer }) => void) | null,
  postMessage(x: string) { told.push(x); hand = (data) => phone.onmessage?.({ data }); if (x === 'open' && answer) queueMicrotask(() => hand(answer!)); },
};
Object.assign(globalThis, { Microphone: phone, window: globalThis, document: { visibilityState: 'visible' } });
const { hearing, openSound } = await import('../src/lib/sound.ts');
const piece = (v: number) => new Int16Array(1920).fill(v).buffer;

test('the sound of the phone reaches the listener, all of it, once it begins', async () => {
  const got: Float32Array[] = [], s = await openSound({ onSound: (x) => got.push(x), onLost: () => assert.fail() });
  assert.equal(s.rate, 48000);
  assert.ok(hearing());
  hand(piece(100));
  assert.equal(got.length, 0, 'not before it begins');
  const begun = s.begin();
  hand(piece(16384)); hand(piece(-16384));
  await begun;
  assert.deepEqual(got.map((x) => [x.length, x[0]]), [[1920, 0.5], [1920, -0.5]]);
  assert.equal(s.elapsed(), 0.08);
  s.close();
  assert.deepEqual(told, ['open', 'close']);
  assert.ok(!hearing());
  hand(piece(1));
  assert.equal(got.length, 2, 'and not after it was closed');
});

test('a closed recording does not take the microphone from the next one', async () => {
  const a = await openSound({ onSound() {}, onLost() {} }), b = await openSound({ onSound() {}, onLost() {} });
  told.length = 0;
  a.close();
  assert.deepEqual(told, []);
  assert.ok(hearing());
  b.close();
  assert.deepEqual(told, ['close']);
});

test('a phone that keeps the microphone away says why', async () => {
  answer = 'denied';
  await assert.rejects(openSound({ onSound() {}, onLost() {} }), { why: 'denied' });
  answer = 'busy';
  await assert.rejects(openSound({ onSound() {}, onLost() {} }), { why: 'other' });
  assert.ok(!hearing());
});
