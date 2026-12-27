// By heart, how each verse was said is noted quietly. And of all that is noted, only what keeps coming back is shown.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { model, say } from './say.ts';
import { paceAt, type Vote } from '../src/lib/engine/measure.ts';
import { Session, type Aside } from '../src/lib/engine/live.ts';
import { habits } from '../src/lib/habits.ts';
import { courseFrom, type Course } from '../src/lib/heart.ts';
import { quietOf, type Quiet } from '../src/lib/journal.ts';
import { idx, setQuran, wordsOf } from '../src/lib/quran.ts';
import { tally } from '../src/lib/store.ts';
import { spell, words, type Word } from '../src/lib/tajweed/text.ts';

setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));
const listFor = (texts: string[]): Word[] => { const ws = texts.flatMap((t) => words(t)); ws.forEach((w, i) => { if (ws[i + 1]) w.next = ws[i + 1].text; }); return ws; };
/** Recites verses `a` to `b` of a surah by heart. Gives what was noted while they recited, and what at the end. */
async function recite(c: Course, s: number, a: number, b: number, counts?: (rule: string) => number | undefined) {
  const { post, pcm } = say(listFor(Array.from({ length: b - a + 1 }, (_, k) => spell(wordsOf(idx(s, a + k))))), counts, { secs: 2.4 }), x = new Session(listFor(c.texts), model(post), undefined, undefined, c.plan), live: Aside[] = [];
  for (let i = 0; i < pcm.length; i += 960) { x.push(pcm.subarray(i, i + 960)); if (x.due()) { await x.listen(); live.push(...x.asides()); } }
  await x.close();
  return { live, end: x.asides(true) };
}
const noted = (c: Course, { from, result }: Aside): Quiet => quietOf(result, c.words[from].v, (w) => c.words[from + w.w].w, tally(result, result.words.map((w) => w.bounces.length)));

test('each verse is judged once, soon after it was said, and what is right is not doubted', async () => {
  const c = courseFrom({ v: idx(109, 1), w: 0 }), { live, end } = await recite(c, 109, 1, 6), all = [...live, ...end].map((x) => noted(c, x));
  assert.deepEqual(all.map((x) => x.v), [1, 2, 3, 4, 5, 6].map((a) => idx(109, a)));
  assert.equal(end.length, 0, 'the last one is over when it is quiet');
  for (const x of all) {
    assert.deepEqual(x.words, wordsOf(x.v).map((_, w) => w));
    assert.deepEqual([x.holds, x.letters], [[], []]);
  }
});
test('a hold that is too short is noted at its word, and becomes a habit when it always is', async () => {
  const c = courseFrom({ v: idx(109, 1), w: 0 }), { live, end } = await recite(c, 109, 1, 6, (rule) => (rule === 'munfasil' ? 2 : undefined)), all = [...live, ...end].map((x) => noted(c, x));
  const short = all.flatMap((x) => x.holds.map(([w, rule]) => `${wordsOf(x.v)[w].text} ${rule}`));
  assert.ok(short.length >= 5 && short.every((x) => x.endsWith('munfasil')), short.join());
  const [h, ...rest] = habits(all);
  assert.deepEqual(rest, []);
  assert.deepEqual([h.rule, h.how, h.off], ['munfasil', 'short', short.length]);
  assert.equal(h.at[0][0], all.findLast((x) => x.holds.length)!.v, 'the last time comes first');
});
test('who begins in the middle of a verse has their words noted where they stand', async () => {
  const v = idx(2, 282), c = courseFrom({ v, w: 100 }), said = wordsOf(v).slice(100, 112), { post, pcm } = say(listFor([spell(said)]), undefined, { secs: 2 });
  const x = new Session(listFor(c.texts), model(post), undefined, undefined, c.plan);
  for (let i = 0; i < pcm.length; i += 960) { x.push(pcm.subarray(i, i + 960)); if (x.due()) await x.listen(); }
  await x.close();
  const all = x.asides(true).map((a) => noted(c, a));
  assert.equal(all.length, 1);
  assert.ok(all[0].v === v && all[0].words.every((w) => w >= 100 && w < 112) && all[0].words.length >= 10, all[0].words.join());
});

const one = (v: number, off: Quiet['holds'], rules: Quiet['rules'], letters: Quiet['letters'] = []): Quiet => ({ kind: 'tajweed', v, words: wordsOf(v).map((_, w) => w), fit: 1, pace: 0.2, holds: off, letters, rules });
test('what happens once, or seldom, is no habit, and what was put right is none any more', () => {
  const at = (a: number) => idx(109, a), bad = (a: number, w: number) => one(at(a), [[w, 'munfasil', 4, 2]], { munfasil: [0, 1] }), good = (a: number) => one(at(a), [], { munfasil: [1, 1] });
  assert.deepEqual(habits([bad(2, 0), bad(2, 0)]), []);
  assert.deepEqual(habits([bad(2, 0), bad(2, 0), bad(2, 0), bad(2, 0)]), [], 'always the same word');
  assert.deepEqual(habits([bad(2, 0), bad(3, 2), bad(4, 0)]), [], 'three times');
  assert.equal(habits([bad(2, 0), bad(3, 2), bad(4, 0), bad(5, 0)]).length, 1);
  assert.deepEqual(habits([bad(2, 0), bad(3, 2), bad(4, 0), bad(5, 0), ...Array.from({ length: 7 }, () => good(2))]), [], 'four of eleven');
  assert.deepEqual(habits([...Array.from({ length: 20 }, () => bad(2, 0)), ...Array.from({ length: 20 }, () => good(3))]), [], 'long ago');
});
test('a letter that is mostly said as another is a habit, and one that is doubted now and then is not', () => {
  const v = idx(112, 1), w = wordsOf(v).findIndex((x) => x.text.includes('ح')), v2 = idx(1, 2), w2 = wordsOf(v2).findIndex((x) => x.text.includes('ح')), v3 = idx(1, 3), w3 = wordsOf(v3).findIndex((x) => x.text.includes('ح'));
  const off = [one(v, [], {}, [[w, 'letter', 'ح', 'ه']]), one(v2, [], {}, [[w2, 'letter', 'ح', 'ه']]), one(v3, [], {}, [[w3, 'letter', 'ح', 'خ'], [w3 + 1, 'letter', 'ح', 'ه']])];
  assert.deepEqual(habits(off).map((h) => [h.letter, h.how, h.off, h.asked]), [['ح', 'ه', 4, 4]]);
  const fine = Array.from({ length: 6 }, () => one(v2, [], {}));
  assert.deepEqual(habits([...off, ...fine]), []);
});

test('the pace at a moment follows who slows down, and one odd vowel does not turn it', () => {
  const votes: Vote[] = [...Array.from({ length: 12 }, (_, i) => ({ u: 0.15, w: 1, t: i * 0.5 })), ...Array.from({ length: 12 }, (_, i) => ({ u: 0.25, w: 1, t: 8 + i * 0.7 }))];
  const early = paceAt(votes, 1, 0.19), late = paceAt(votes, 14, 0.19);
  assert.ok(early < 0.17 && late > 0.23, `${early} ${late}`);
  assert.ok(Math.abs(paceAt([{ u: 0.4, w: 1, t: 5 }], 5, 0.2) - 0.2) < 0.11);
});
