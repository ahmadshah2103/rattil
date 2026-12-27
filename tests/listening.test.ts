// The judge and the search, on made-up recitations: what the model would hear if a reading were said just so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { at, KEYS, readingAt, wordsAt } from './quran.ts';
import { after, say } from './say.ts';
import { frameOf, SYMBOL_ID, V, type Posterior } from '../src/lib/engine/align.ts';
import { Finder, pack } from '../src/lib/engine/find.ts';
import { judge } from '../src/lib/engine/judge.ts';
import { weigh } from '../src/lib/engine/weigh.ts';
import { read, type Phone } from '../src/lib/tajweed/phonetize.ts';
import type { Word } from '../src/lib/tajweed/text.ts';

test('a clean recitation has every word and no note', () => {
  for (const [s, a] of [[108, 1], [110, 1], [112, 1], [1, 7], [107, 1]]) {
    const ws = wordsAt(at(s, a)), { post, pcm } = say(ws), r = judge(ws, post, pcm);
    assert.deepEqual(r.words.map((w) => w.status), ws.map(() => 'ok'), `${s}:${a}`);
    assert.deepEqual(r.words.flatMap((w) => w.holds).filter((h) => h.verdict !== 'ok').map((h) => `${h.rule} ${h.counts.toFixed(1)}`), [], `${s}:${a}`);
    assert.equal(r.words.flatMap((w) => w.letters).length, 0);
  }
});

test('a hold of two counts instead of four is noticed', () => {
  const ws = wordsAt(at(110, 1)), { post, pcm } = say(ws, (rule) => (rule === 'muttasil' ? 2 : undefined)), r = judge(ws, post, pcm);
  const h = r.words.flatMap((w) => w.holds).find((x) => x.rule === 'muttasil')!;
  assert.equal(h.verdict, 'short');
  assert.ok(Math.abs(h.counts - 2) < 0.7, `counted ${h.counts}`);
});

test('quiet does not count as part of a hold', () => {
  const held = (s: number, a: number, w: number, rest: { w?: number; secs: number }) => { const ws = wordsAt(at(s, a)), { post, pcm } = say(ws, undefined, rest); return judge(ws, post, pcm).words[w].holds.at(-1)!; };
  for (const secs of [1, 3, 8]) { // the last word ends in a long vowel, and the recording goes on for a while
    const h = held(93, 5, 3, { secs });
    assert.equal(h.verdict, 'ok', `${secs} s`);
    assert.ok(Math.abs(h.counts - 2) < 0.6, `${secs} s after the end: counted ${h.counts}`);
  }
  for (const secs of [0.5, 2, 5]) { // a rest in the middle, after a word that ends in one
    const h = held(95, 6, 2, { w: 2, secs });
    assert.equal(h.verdict, 'ok', `${secs} s`);
    assert.ok(Math.abs(h.counts - 2) < 0.6, `rest of ${secs} s: counted ${h.counts}`);
  }
});

test('a word left out is named, and only that word', () => {
  const ws = wordsAt(at(109, 2)), { post, pcm } = say(ws.filter((_, i) => i !== 1)), r = judge(ws, post, pcm);
  assert.deepEqual(r.words.filter((w) => w.status !== 'ok').map((w) => w.w), [1]);
});

test('the shipped sounds match the text and the rules', () => {
  const made = pack(KEYS.map((_, i) => wordsAt(i))), kept = readFileSync(new URL('../public/data/sounds.bin', import.meta.url));
  assert.ok(kept.equals(made), 'out of date. Run: node scripts/build-sounds.ts');
});

test('a verse is found from its sounds', () => {
  const kept = readFileSync(new URL('../public/data/sounds.bin', import.meta.url)), finder = new Finder(kept.buffer.slice(kept.byteOffset, kept.byteOffset + kept.byteLength) as ArrayBuffer);
  for (const [s, a] of [[2, 255], [24, 35], [36, 9], [67, 3], [108, 2], [112, 4]]) {
    const i = at(s, a), m = finder.find(say(wordsAt(i)).post, 1)[0];
    assert.deepEqual([m.from, m.to], [i, i], `${s}:${a}`);
    assert.ok(m.score > 0.95);
  }
});

test('a letter or a vowel said as another one is named, with what was heard', () => {
  const verse = wordsAt(at(1, 7)), swap = (w: number, from: string, to: string) => verse.map((x, i) => (i === w ? { ...x, text: x.text.replace(from, to), clusters: x.clusters.map((c) => ({ ...c, base: c.base === from ? to : c.base, marks: c.marks.replace(from, to) })) } : x));
  for (const [w, wrote, said] of [[0, 'ص', 'س'], [3, 'ع', 'ء'], [2, '\u064E', '\u0650']] as const) {
    const ws = swap(w, wrote, said === 'ء' ? 'أ' : said), { post, pcm } = say(ws), r = judge(verse, post, pcm);
    assert.ok(r.words.every((x) => x.status === 'ok'), `${wrote}: ${r.words.map((x) => x.status)}`);
    assert.ok(r.words[w].letters.some((l) => l.expected === wrote && l.heard === said), `${wrote} said as ${said}`);
    assert.deepEqual(r.words.filter((x) => x.w !== w && x.letters.length).map((x) => x.w), []);
  }
});

test('another word in its place is told apart from a slip', () => {
  const ws = wordsAt(at(112, 1)), { post, pcm } = say(ws.map((x, i) => (i === 3 ? wordsAt(at(114, 1))[2] : x))), r = judge(ws, post, pcm);
  assert.deepEqual(r.words.slice(0, 3).map((x) => x.status), ['ok', 'ok', 'ok']);
  assert.notEqual(r.words[3].status, 'ok');
});

test('every hold that is too long is noted, even when they all are', () => {
  // The basmala, with two long vowels of two counts each. Both are held for four.
  const ws = wordsAt(at(1, 1)), { post, pcm } = say(ws, (rule) => (rule === 'tabii' ? 4 : undefined)), r = judge(ws, post, pcm);
  assert.deepEqual(r.words.flatMap((w) => w.holds).filter((h) => h.rule === 'tabii').map((h) => h.verdict), ['long', 'long']);
  assert.ok(r.words.every((w) => w.status === 'ok'));
});

test('a stop in a room that echoes is a stop, although it is never silent', () => {
  // The end of 2:282: many stop after the first name of Allah, for a moment only, and lengthen it as one does before a stop.
  const ws = wordsAt(at(2, 282)).slice(-8), stop = 2, x = after(say(ws.slice(0, stop), (rule) => (rule === 'arid' ? 6 : undefined), { secs: 0.1 }), say(ws.slice(stop)));
  for (let i = 0; i < x.pcm.length; i++) if (Math.abs(x.pcm[i]) < 0.001) x.pcm[i] = 0.2 * Math.sin(i * 0.09);
  const r = judge(ws, x.post, x.pcm), h = r.words[stop - 1].holds[0];
  assert.deepEqual([h.rule, h.verdict], ['arid', 'ok']);
  assert.ok(r.words.every((w) => w.status === 'ok'));
});

test('the letters that open a surah are told apart by their names', () => {
  const word = (s: number, a = 1) => wordsAt(at(s, a)).slice(0, 1), openings = [2, 7, 10, 13, 19, 20, 26, 27, 36, 38, 40, 50, 68].map((s) => word(s));
  for (const asked of openings) for (const said of openings) {
    // What is said before and after belongs to other words, so a longer opening may have the shorter one in it.
    const letters = (ws: Word[]) => ws[0].clusters.map((k) => k.base).join(''), same = letters(said) === letters(asked);
    if (!same && letters(said).includes(letters(asked))) continue;
    const { post, pcm } = say(said), { words: [w], fit } = judge(asked, post, pcm);
    assert.equal(fit > 0.45 && w.status === 'ok' && !w.letters.length, same, `${said[0].text} for ${asked[0].text}: ${w.status}`);
    if (same) assert.equal(w.named, undefined);
  }
  // Alif lām rā, where alif lām mīm is written: the third letter, and which one was said instead.
  const { post, pcm } = say(word(10)), [w] = judge(word(2), post, pcm).words;
  assert.deepEqual([w.named?.c, w.named?.heard], [2, 'ر']);
});

test('the weighing of a sound equals counting every way to cut the recording', () => {
  // Three sounds, eight frames of random evidence: sum over all paths, one by one.
  const ids = ['ب', '\u064E', 'ل'].map((s) => SYMBOL_ID.get(s)!), T = 8, lp = new Float32Array(T * V);
  let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < T; t++) { const x = Array.from({ length: V }, () => rnd() ** 4), sum = x.reduce((a, b) => a + b); x.forEach((v, i) => { lp[t * V + i] = Math.log(v / sum); }); }
  const p = (t: number, v: number) => (1 - 1e-4) * Math.exp(lp[t * V + v]) + 1e-4 / V;
  const total = (seq: number[]) => { // states: a gap, then every sound and its own gap
    const go = (t: number, s: number): number => {
      const here = p(t, s % 2 ? seq[(s - 1) / 2] : 0);
      if (t === T - 1) return s >= 2 * seq.length - 1 ? here : 0;
      const to = s % 2 ? [s, s + 1, ...(seq[(s + 1) / 2] !== seq[(s - 1) / 2] ? [s + 2] : [])] : s ? [s, s - 1, s + 1] : [0, 1];
      return here * to.filter((x) => x <= 2 * seq.length).reduce((a, x) => a + go(t + 1, x), 0);
    };
    return go(0, 0) + go(0, 1);
  };
  const phones = ids.map((_, i) => ({ s: ['ب', '\u064E', 'ل'][i], kind: i === 1 ? 'vowel' : 'cons', w: 0, c: i })) as unknown as Phone[];
  const got = weigh({ lp, T }, phones, [{ a: 1, b: 1, best: 0 }, { a: 3, b: 3, best: 0 }, { a: 5, b: 5, best: 0 }], 0, T), base = total(ids);
  const vowels = ['\u064F', '\u0650', 'ا', 'ۥ', 'ۦ'].map((s) => SYMBOL_ID.get(s)!).filter((v) => v !== SYMBOL_ID.get('ا'));
  const best = Math.max(Math.log(total([ids[0], ids[2]]) / base) - 2, ...vowels.map((v) => Math.log(total([ids[0], v, ids[2]]) / base)));
  assert.ok(Math.abs(got[1].by - best) < 1e-6, `${got[1].by} and ${best}`);
});
