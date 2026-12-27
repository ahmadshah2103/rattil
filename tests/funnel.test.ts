// What joins a word to its meaning: as wide as the word above, gathered below, and standing on the pill.
import test from 'node:test';
import assert from 'node:assert/strict';
import { funnelPath } from '../src/ui/pour.ts';

/** A pill of this size around a middle at height 0, as src/ui/under.tsx has it. */
const pill = (w: number, high = 26, round = Math.min(14, high / 2, w / 2)) => ({ a: 0, b: w, r0: round, r1: round, top: (y: number) => -high / 2 + (y < round ? round - Math.sqrt(Math.max(0, round * round - (round - y) ** 2)) : y > w - round ? round - Math.sqrt(Math.max(0, round * round - (y - w + round) ** 2)) : 0) });
/** All points of a path, those that pull its curves as well. */
function points(d: string): [number, number][] {
  const n = d.match(/-?\d+\.\d+/g)!.map(Number), all: [number, number][] = [];
  for (let i = 0; i < n.length; i += 2) all.push([n[i], n[i + 1]]);
  return all;
}

test('whatever the word and the pill are, it begins as wide as the word and ends on the pill', () => {
  for (const word of [6, 18, 40, 95, 240]) for (const w of [32, 47, 92, 148, 300]) for (const off of [-30, 0, 24]) for (const high of [26, 44]) {
    const l = w / 2 - word / 2 + off, r = l + word, line = -high / 2 - 11, y = line - 15, on = pill(w, high), d = funnelPath(l, r, y, line, on), p = points(d), name = `word ${word}, pill ${w} × ${high}, ${off} beside it`;
    assert.doesNotMatch(d, /NaN|Infinity/, name);
    assert.equal(p.length, 16, name);
    const [first, last, left, right, waistL, waistR] = [p[0], p[15], p[6], p[9], p[3], p[12]];
    assert.ok(Math.abs(first[0] - l) < 0.02 && Math.abs(last[0] - r) < 0.02 && first[1] === last[1], `${name}: the mouth`);
    for (const foot of [left, right]) assert.ok(foot[0] >= -0.01 && foot[0] <= w + 0.01 && Math.abs(foot[1] - on.top(foot[0])) < 0.02, `${name}: ${foot} is not on the pill`);
    assert.ok(waistR[0] - waistL[0] >= 7.9 && waistR[0] - waistL[0] <= Math.max(8.1, Math.min(word, w)), `${name}: the waist is ${(waistR[0] - waistL[0]).toFixed(1)} wide`);
  }
});
test('where there is no room, nothing is drawn', () => assert.equal(funnelPath(0, 60, -30, -12, pill(80)), ''));
