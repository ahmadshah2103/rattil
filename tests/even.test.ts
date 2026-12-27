// Whether a whole recitation is even: holds of one kind side by side, and the pace from verse to verse.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { holdsIn, LIMITS, paceIn, type Take } from '../src/lib/review/even.ts';
import { heardIn, runsOf, soundIn } from '../src/lib/review/lengths.ts';

/** A verse of `n` words at this pace, with holds of so many counts. */
const take = (v: number, pace: number, counts: number[] = [], n = 6, target = 4): Take => ({ key: `${v}`, v, from: 0, to: n - 1, pace, t0: 0, t1: 9, holds: counts.map((c, i) => ({ key: `${v}`, v, w: i, c: 0, rule: target === 2 ? 'tabii' : 'munfasil', target, counts: c, t0: i, t1: i + c * pace })) });

test('the same proportions at another pace are the same', () => {
  for (const pace of [0.12, 0.25, 0.5]) {
    const all = [1, 2, 3, 4].map((v) => take(v, pace, [4, 4.2, 3.8]));
    assert.deepEqual(holdsIn(all).map((k) => k.uneven), [false]);
    const p = paceIn(all)!; assert.ok(!p.drifts && !p.list.some((x) => x.jump) && Math.abs(p.drift) < 1e-9);
  }
});
test('four counts, and then two, are noted', () => {
  const [k] = holdsIn([take(1, 0.2, [4, 4.1, 3.9]), take(2, 0.2, [4, 2])]);
  assert.ok(k.uneven); assert.equal(k.usual, 4);
  assert.deepEqual(k.list.filter((h) => h.off).map((h) => [h.v, h.counts]), [[2, 2]]);
});
test('always two is as even as always four', () => assert.equal(holdsIn([take(1, 0.2, [2, 2.1, 1.9, 2])])[0].uneven, false));
test('two kinds are never compared, and too few say nothing', () => {
  assert.equal(holdsIn([take(1, 0.2, [4, 4]), take(2, 0.2, [2, 2], 6, 2)]).length, 0);
  assert.deepEqual(holdsIn([take(1, 0.2, [4, 4, 4]), take(2, 0.2, [2, 2, 2], 6, 2)]).map((k) => k.uneven), [false, false]);
});
test('a slow drift is told apart from a jump', () => {
  const drift = paceIn(Array.from({ length: 10 }, (_, i) => take(i, 0.2 * 1.05 ** i)))!;
  assert.ok(drift.drifts && drift.drift > 0.5 && !drift.list.some((x) => x.jump));
  const jump = paceIn([0.2, 0.2, 0.2, 0.3, 0.2, 0.2, 0.2].map((p, i) => take(i, p)))!;
  assert.ok(!jump.drifts, 'one verse does not make a drift');
  assert.deepEqual(jump.list.map((x) => x.jump), [false, false, false, true, true, false, false]);
  assert.ok(Math.abs(jump.list[3].slower - 0.5) < 1e-9);
  assert.ok(paceIn([0.4, 0.3, 0.25, 0.2].map((p, i) => take(i, p)))!.drift < 0, 'faster at the end');
});
test('short verses and too few of them say nothing about the pace', () => {
  assert.equal(paceIn([take(1, 0.2), take(2, 0.2)]), null);
  assert.equal(paceIn([1, 2, 3, 4].map((v) => take(v, 0.2, [], LIMITS.words - 1))), null);
});

test('a recording is heard again in parts, and moments are those of the whole', () => {
  const runs = runsOf({ words: [[3, -1, 0, 1, 1], [3, 0, 1, 2, 1], [3, 1, 2, 3, 1], [3, 0, 4, 5, 1], [4, 0, 5, 6, 1]] });
  assert.deepEqual(runs.map((r) => [r.v, r.from, r.to, r.t0, r.t1]), [[3, 0, 1, 1, 3], [3, 0, 0, 4, 5], [4, 0, 0, 5, 6]]);
  const { pcm, at } = soundIn(new Int16Array(16000 * 7), runs, 1);
  assert.ok(at >= 3.5 && at <= 4 && pcm.length > 16000);
  const hold = { c: 2, rule: 'tabii', target: 2, counts: 2.1, t0: 0.5, t1: 0.9, verdict: 'ok' }, res = { fit: 0.9, pace: 0.2, words: [{ w: 0, t0: 0.2, t1: 1, status: 'ok', holds: [hold], bounces: [], letters: [] }] };
  const h = heardIn('own/1', runs[1], at, res as unknown as Parameters<typeof heardIn>[3])!;
  assert.deepEqual(h.sounds.get('3/0/2'), [at + 0.5, at + 0.9]);
  assert.equal(h.take.holds[0].counts, 2.1);
  assert.equal(heardIn('own/1', runs[1], at, { ...res, fit: 0.2 } as unknown as Parameters<typeof heardIn>[3]), null);
});
