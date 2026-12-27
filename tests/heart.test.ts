// Reciting by heart: what is expected, what is noticed, and what is not.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { model, say } from './say.ts';
import { SYMBOL_ID } from '../src/lib/engine/align.ts';
import { Finder, isSure, type Match } from '../src/lib/engine/find.ts';
import { Session, type Live } from '../src/lib/engine/live.ts';
import { at, courseFrom, fresh, keyIn, keyOf, leads, merge, type Course } from '../src/lib/heart.ts';
import { idx, Q, setQuran, VERSES, wordsOf } from '../src/lib/quran.ts';
import { spell, words, type Word } from '../src/lib/tajweed/text.ts';

type Said = Parameters<typeof spell>[0];

setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));
const listFor = (texts: string[]): Word[] => { const ws = texts.flatMap((t) => words(t)); ws.forEach((w, i) => { if (ws[i + 1]) w.next = ws[i + 1].text; }); return ws; };
const verse = (s: number, a: number) => wordsOf(idx(s, a));
const BASMALA = wordsOf(0), REFUGE = [verse(113, 1)[1], ...verse(16, 98).slice(4)];

/** Recites these words while the course is expected. */
async function recite(c: Course, said: Said[]): Promise<{ live: Live; s: Session }> {
  const { post, pcm } = say(listFor(said.map((ws) => spell(ws))), undefined, { secs: 1.2 }), s = new Session(listFor(c.texts), model(post), undefined, undefined, c.plan);
  for (let i = 0; i < pcm.length; i += 960) { s.push(pcm.subarray(i, i + 960)); if (s.due()) await s.listen(); }
  return { live: await s.close(), s };
}
const found = ((): ((s: Session) => Match[]) => {
  const b = readFileSync(new URL('../public/data/sounds.bin', import.meta.url)), finder = new Finder(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  return (s) => (s.astray < 0 ? [] : finder.since(s.posterior(), s.astray));
})();
const slips = (c: Course, live: Live) => (live.slips ?? []).map((x) => { const { v, w } = c.words[x.w]; return `${v}.${w} ${x.kind}${x.mended ? ' mended' : ''}`; });

test('a course has the words that the engine counts, from wherever it begins', () => {
  for (let v = 0; v < VERSES; v++) {
    const ws = wordsOf(v);
    for (let k = 0; k < ws.length; k += k ? 9 : 1) assert.equal(words(spell(ws.slice(k))).length, ws.length - k, `${v}.${k}`);
  }
  for (const [s, a, w] of [[1, 1, 0], [112, 1, 0], [2, 282, 100], [9, 1, 0], [18, 10, 3], [114, 6, 2]]) {
    const v = idx(s, a), c = courseFrom({ v, w });
    assert.equal(listFor(c.texts).length, c.words.length);
    assert.deepEqual(c.words[c.plan.first], { v, w }, `${s}:${a}.${w}`);
    assert.ok(c.plan.free.every((k) => c.words[k].w === -1) && c.words.every((x, k) => x.w >= 0 || c.plan.free.includes(k)));
    assert.ok(c.plan.heads.every((k) => c.words[k].w <= 0));
  }
});
test('who goes on may begin again with what came just before', () => {
  const v = idx(18, 10), c = courseFrom({ v, w: 2 }, idx(18, 9)), { first, free } = c.plan;
  assert.ok(c.words.slice(0, first).some((x) => x.v === v - 1), 'the verse before is there');
  assert.ok(first - free.length <= 16);
  assert.equal(courseFrom({ v, w: 2 }).words.find((x) => x.w >= 0)!.v, v, 'but nothing from before the recitation');
  const long = courseFrom({ v: idx(2, 282), w: 100 });
  assert.deepEqual(long.words.find((x) => x.w >= 0), { v: idx(2, 282), w: 84 });
});

test('what is recited right shows word by word, and nothing is held against it', async () => {
  const c = courseFrom({ v: idx(108, 1), w: 0 });
  const { live } = await recite(c, [verse(108, 1), verse(108, 2), verse(108, 3)]);
  assert.deepEqual(slips(c, live), []);
  const done = merge(fresh(idx(108, 1)), c, live);
  assert.equal(done.said.size, 10);
  assert.deepEqual(done.next, { v: idx(109, 1), w: 0 });
});
test('seeking refuge and the basmala belong to no verse', async () => {
  const v = idx(112, 1), c = courseFrom({ v, w: 0 }), { live } = await recite(c, [REFUGE, BASMALA, verse(112, 1), verse(112, 2)]);
  assert.deepEqual(slips(c, live), []);
  const done = merge(fresh(v), c, live);
  assert.deepEqual([...done.said].sort((a, b) => a - b), [0, 1, 2, 3].map((w) => keyOf(v, w)).concat(keyOf(v + 1, 0), keyOf(v + 1, 1)));
});
test('a word that is left out is noticed, and which one', async () => {
  const v = idx(107, 1), c = courseFrom({ v, w: 0 }), first = verse(107, 1);
  const { live } = await recite(c, [[first[0], first[1], first[3], ...first.slice(4)], verse(107, 2), verse(107, 3)]);
  assert.deepEqual(slips(c, live), [`${v}.2 skipped`]);
});
test('a verse that is left out is noticed word by word', async () => {
  const v = idx(109, 1), c = courseFrom({ v, w: 0 });
  const { live } = await recite(c, [verse(109, 1), verse(109, 2), verse(109, 4), verse(109, 5)]);
  assert.deepEqual(slips(c, live), verse(109, 3).map((_, w) => `${v + 2}.${w} skipped`));
});
test('another word is noticed in its place, and what follows is right again', async () => {
  const v = idx(114, 1), c = courseFrom({ v, w: 0 });
  const { live } = await recite(c, [verse(113, 1), verse(114, 2), verse(114, 3)]);
  assert.deepEqual(slips(c, live), [`${v}.3 other`]);
  assert.equal(merge(fresh(v), c, live).said.size, 8);
});
test('whoever goes back and says it right has mended it', async () => {
  const v = idx(114, 1), c = courseFrom({ v, w: 0 });
  const { live } = await recite(c, [verse(113, 1), verse(114, 2), verse(114, 1), verse(114, 2), verse(114, 3)]);
  assert.deepEqual(slips(c, live), [`${v}.3 other mended`]);
});
test('a surah may be passed over', async () => {
  const c = courseFrom({ v: idx(108, 1), w: 0 });
  const { live } = await recite(c, [verse(108, 1), verse(108, 2), verse(108, 3), BASMALA, verse(110, 1), verse(110, 2)]);
  assert.deepEqual(slips(c, live), []);
  assert.deepEqual(merge(fresh(idx(108, 1)), c, live).next, { v: idx(110, 3), w: 0 });
});
test('two verses that go on alike: what was taken for a jump leaves no mistakes behind', async () => {
  const c = courseFrom({ v: idx(100, 1), w: 0 }), v = idx(100, 4), mixed = [verse(100, 5)[0], ...verse(100, 4).slice(1)]; // the first word of 100:5 for that of 100:4
  const { live } = await recite(c, [verse(100, 1), verse(100, 2), verse(100, 3), mixed, verse(100, 5), verse(100, 6)]);
  assert.deepEqual(slips(c, live), [`${v}.0 other`]);
});
test('a surah that begins with a single letter shows it at once', async () => {
  const c = courseFrom({ v: idx(50, 1), w: 0 }), { live } = await recite(c, [BASMALA, verse(50, 1).slice(0, 1)]);
  assert.deepEqual([slips(c, live), live.said.filter((w) => c.words[w].w >= 0).map((w) => c.words[w].w)], [[], [0]]);
});
test('alif lām rā is not alif lām mīm', async () => {
  const c = courseFrom({ v: idx(2, 1), w: 0 }), v = idx(2, 1);
  const wrong = await recite(c, [verse(10, 1).slice(0, 1), verse(2, 2)]), right = await recite(c, [verse(2, 1), verse(2, 2)]);
  assert.deepEqual(slips(c, wrong.live), [`${v}.0 other`]);
  assert.deepEqual(slips(c, right.live), []);
});
test('what is not expected at all is no mistake, but the reciter is somewhere else', async () => {
  const c = courseFrom({ v: idx(78, 1), w: 0 }), { live, s } = await recite(c, [verse(112, 1), verse(112, 2), verse(112, 3), verse(112, 4)]);
  assert.deepEqual([slips(c, live), live.said], [[], []]);
  assert.ok(s.astray >= 0);
  const to = courseFrom({ v: idx(112, 1), w: 0 });
  s.expect(listFor(to.texts), to.plan);
  const there = await s.close();
  assert.deepEqual(slips(to, there), []);
  assert.equal(merge(fresh(idx(112, 1)), to, there).said.size, 15, 'what they had said by then counts');
});

test('a jump that was certain stays so when another surah follows', async () => {
  const v = idx(108, 1), c = courseFrom({ v, w: 0 }), { live, s } = await recite(c, [verse(108, 1), verse(108, 3), verse(112, 1), verse(112, 2)]);
  assert.deepEqual(slips(c, live), [0, 1, 2].map((w) => `${v + 1}.${w} skipped`));
  assert.deepEqual(merge(fresh(v), c, live).next, { v: idx(109, 1), w: 0 });
  assert.deepEqual(leads(found(s), live.anywhere), { v: idx(112, 1), w: 0 }, 'they are at the new one, and not at the verse after the jump again');
});

test('a stop in between: the words said before stay, and so do the mistakes', () => {
  const v = idx(114, 1), c = courseFrom({ v, w: 0 }), n = c.plan.first, live = { said: [n, n + 1, n + 2, n + 3], slips: [{ w: n + 3, t: 9, kind: 'other' as const, mended: false }], place: n + 3 };
  const one = merge(fresh(v), c, live);
  assert.deepEqual([one.said.size, one.slips.size, one.next, one.first], [4, 1, { v: v + 1, w: 0 }, v]);
  const d = courseFrom(one.next, one.first), k = d.words.findIndex((x) => x.v === v && x.w === 3);
  assert.ok(k > 0 && k < d.plan.first);
  const two = merge(one, d, { said: [k, d.plan.first], slips: [], place: d.plan.first });
  assert.equal(two.slips.get(keyOf(v, 3))!.mended, true, 'said again, and right this time');
  assert.deepEqual([two.said.size, two.next], [5, { v: v + 1, w: 1 }]);
  assert.equal(keyIn(d, d.plan.free[0]), -1);
  assert.deepEqual(at(keyOf(6235, 2)), { v: 6235, w: 2 });
  assert.equal(merge(one, d, null), one);
});
test('the end of the Quran is an end', () => {
  const v = VERSES - 1, c = courseFrom({ v, w: 0 }), n = c.plan.first;
  assert.deepEqual(merge(fresh(v), c, { said: [n, n + 1, n + 2], slips: [], place: n + 2 }).next, { v: VERSES, w: 0 });
  assert.equal(courseFrom({ v: VERSES, w: 0 }).words.every((x) => x.w === -1), true);
});

const match = (from: number, score = 1, n = 20, w0 = 0): Match => ({ from, to: from, w0, score, n } as Match);
test('a place is only sure when it fits well, and no other nearly as well', () => {
  assert.equal(isSure([]), false);
  assert.equal(isSure([match(50)]), true);
  assert.equal(isSure([match(50, 0.7)]), false);
  assert.equal(isSure([match(50, 1, 6)]), false, 'too little was heard');
  assert.equal(isSure([match(50, 0.95), match(900, 0.93)]), false);
  assert.equal(isSure([match(50, 0.95), match(50, 0.94)]), true, 'the same place once more is no other');
});
test('where to go when somebody is not where they were expected', () => {
  const far = [match(idx(18, 10))];
  assert.deepEqual(leads(far, true), { v: idx(18, 10), w: 0 }, 'at the beginning and after a surah: there');
  assert.equal(leads(far, false), null, 'in the middle of a surah: they may not know how it goes on');
  assert.deepEqual(leads([match(idx(67, 1))], false), { v: idx(67, 1), w: 0 }, 'who begins another surah means it');
  assert.deepEqual(leads([match(idx(18, 10), 1, 40)], false), { v: idx(18, 10), w: 0 }, 'and so does who goes on elsewhere for long');
  assert.equal(leads([match(idx(16, 98), 1, 20, 4)], true), null, 'seeking refuge is no verse');
  assert.ok(SYMBOL_ID.size && Q.text.length === VERSES);
});
