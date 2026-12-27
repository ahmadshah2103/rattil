import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heardOf } from '../src/lib/heard.ts';
import { DEFAULT_WAY, read } from '../src/lib/tajweed/phonetize.ts';
import * as Q from './quran.ts';

const holds = (s: number, a: number) => read(Q.wordsAt(Q.at(s, a)), { way: DEFAULT_WAY }).holds;

test('each hold of a letter gets its own counts', () => {
  // The hold and the hum of lām in الٓمٓ, and the two hums of صُمٌّۢ بُكْمٌ.
  for (const [s, a] of [[2, 1], [2, 18], [19, 1], [42, 2], [45, 32]]) {
    const plan = holds(s, a), heard = plan.map((h, i) => ({ ...h, counts: i }));
    plan.forEach((h, i) => assert.equal(heardOf(h, heard, plan)?.counts, i, `${s}:${a} ${h.rule}`));
  }
});

test('what has not been heard yet has no counts, whatever else was heard of its letter', () => {
  const plan = holds(2, 1), [hold, hum] = plan;
  assert.equal(hold.c, hum.c);
  assert.equal(heardOf(hum, [{ ...hold, counts: 5 }], plan), undefined);
  const [mm, mb] = holds(2, 18);
  assert.equal(mm.c, mb.c);
  assert.equal(heardOf(mb, [{ ...mm, counts: 2 }], holds(2, 18)), undefined);
});

test('a hold that goes by another rule because somebody stopped is still found', () => {
  const plan = holds(112, 1), last = { ...plan[0], rule: 'munfasil' as const };
  assert.equal(heardOf(last, [{ ...plan[0], rule: 'tabii' as const, counts: 2 }], [last])?.counts, 2);
});
