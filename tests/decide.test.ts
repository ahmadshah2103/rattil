// By heart, the second opinion: the first model hears what is written, although something else was said, and the second one hears that.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { after, model, say } from './say.ts';
import { SYMBOL_ID, SYMBOLS, V } from '../src/lib/engine/align.ts';
import { against, ANSWERS, ASKED, INNER, type Decide } from '../src/lib/engine/decide.ts';
import { Session, type Hear } from '../src/lib/engine/live.ts';
import { Mind } from '../src/lib/engine/mind.ts';
import { courseFrom } from '../src/lib/heart.ts';
import { idx, setQuran, wordsOf } from '../src/lib/quran.ts';
import { read } from '../src/lib/tajweed/phonetize.ts';
import { spell, words, type Word } from '../src/lib/tajweed/text.ts';

setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));
const listFor = (texts: string[]): Word[] => { const ws = texts.flatMap((t) => words(t)); ws.forEach((w, i) => { if (ws[i + 1]) w.next = ws[i + 1].text; }); return ws; };

/** What was really said stands in the inner numbers, one for each sound: here the second model only has to read it. */
const reader = (asked: number[]): Decide => async ({ x, n }) => {
  asked.push(n);
  const out = new Float32Array(n * ANSWERS).fill(Math.log(1e-6));
  for (let i = 0; i < n; i++) { const now = x.subarray(i * ASKED + 4 * INNER, i * ASKED + 4 * INNER + V); out[i * ANSWERS + (now.some((v) => v > 0) ? now.indexOf(Math.max(...now)) : V)] = Math.log(0.999); }
  return out;
};
/** Recites 112:1–4 by heart, with other sounds in some places: the word, the sound of it that is meant, and what was said instead. `apart`: with a stop after every verse. */
async function recite(other: [w: number, was: string, said: string][], second = true, apart = false) {
  const from = idx(112, 1), c = courseFrom({ v: from, w: 0 }), texts = [0, 1, 2, 3].map((k) => spell(wordsOf(from + k))), ws = listFor(texts), ends = texts.map((_, k) => words(texts.slice(0, k + 1).join(' ')).length);
  const { post, pcm } = apart ? after(...texts.map((t) => say(listFor([t]), undefined, { secs: 1.2 }))) : say(ws, undefined, { secs: 1.2 }), R = read(ws, apart ? { breaths: ends.map((e, k) => [k ? ends[k - 1] : 0, e - 1]) } : {}), asked: number[] = [];
  const truth: number[] = [], heard: number[] = [];
  for (let t = 0; t < post.T; t++) { let best = 0; for (let v = 1; v < V; v++) if (post.lp[t * V + v] > post.lp[t * V + best]) best = v; heard.push(best); truth.push(best); }
  const rows = heard.flatMap((v, t) => (v ? [t] : []));
  assert.equal(rows.length, R.phones.length);
  for (const [w, was, said] of other) { const k = R.phones.findLastIndex((p) => p.w === w && p.s === was); assert.ok(k >= 0, `${was} in word ${w}`); truth[rows[k]] = said ? SYMBOL_ID.get(said)! : 0; }
  const first = model(post), hear: Hear = async (m, a, b) => {
    const h = await first(m, a, b), inner = new Float32Array(h.T * INNER);
    for (let t = 0; t < h.T; t++) if (h.lp[t * V] < -1) inner[t * INNER + truth[a / 2 + t]] = 1;
    return { ...h, inner };
  };
  const s = new Session(listFor(c.texts), hear, undefined, undefined, c.plan, undefined, second ? reader(asked) : undefined);
  for (let i = 0; i < pcm.length; i += 960) { s.push(pcm.subarray(i, i + 960)); if (s.due()) await s.listen(); }
  const live = await s.close();
  return { asked, slips: (live.slips ?? []).map((x) => { const { v, w } = c.words[x.w]; return [v - from + 1, w, x.kind, x.odd?.other]; }) };
}

test('nothing is said about a recitation that is right, and every sound was asked about', async () => {
  const { slips, asked } = await recite([]);
  assert.deepEqual(slips, []);
  assert.ok(asked.reduce((a, b) => a + b, 0) >= read(listFor([1, 2, 3, 4].map((a) => spell(wordsOf(idx(112, a)))))).phones.length);
});
test('a letter that the first model did not notice is noted by the second one, and only that word', async () => {
  // 112:3 yalid with a k instead of its l; yūlad stays as it is
  const other: [number, string, string][] = [[7, 'ل', 'ك']];
  assert.deepEqual((await recite(other)).slips, [[3, 1, 'other', 'ك']]);
  assert.deepEqual((await recite(other, false)).slips, []);
});
test('a stop between two verses is no wrong ending, although the next one begins with a vowel', async () => {
  // aḥad, a pause, allāhu: read on it would be aḥaduni-llāhu, and that a would stand where the i belongs
  assert.deepEqual((await recite([], true, true)).slips, []);
});
test('the vowel that begins the next word is not taken for the end of the word before', () => {
  // 78:2 ends with al-ʿaẓīm, and 78:3 begins with alladhī: after a short stop there is an a between the two
  const ws = listFor([78, 78].map((x, i) => spell(wordsOf(idx(x, 2 + i))))), R = read(ws, { breaths: [[0, 5]], open: true }), next = R.phones.findIndex((p) => p.w === 3), k = next - 1;
  assert.equal(R.phones[k].kind, 'vowel');
  const at = { phones: R.phones, k, w: 2, a: 100, b: 140 }, odds = [{ by: 9, other: 'َ' }, { by: -9, other: '' }, { by: -9, other: '' }];
  const minds = () => new Mind(ws, { free: [], first: 0, heads: [] });
  assert.equal(minds().join({ ...at, start: 'َ' }, odds), false);
  assert.equal(minds().join({ ...at, start: '' }, odds), true);
});
test('letters that many do not keep apart are not doubted', () => {
  const p = read(wordsOf(idx(112, 2))).phones, k = p.findIndex((x) => x.s === 'ص'), said = new Float32Array(p.length * ANSWERS).fill(Math.log(1e-6));
  p.forEach((x, i) => { said[i * ANSWERS + SYMBOL_ID.get(x.s)!] = Math.log(0.999); });
  said[k * ANSWERS + SYMBOL_ID.get('ص')!] = Math.log(1e-6); said[k * ANSWERS + SYMBOL_ID.get('س')!] = Math.log(0.999);
  const odds = against(said, p, 0, p.length);
  assert.ok(odds.every((x) => !x || x.by < 0), 'ṣ and s');
  said[k * ANSWERS + SYMBOL_ID.get('س')!] = Math.log(1e-6); said[k * ANSWERS + SYMBOL_ID.get('ب')!] = Math.log(0.999);
  assert.deepEqual(against(said, p, 0, p.length).flatMap((x, i) => (x && x.by > 0 ? [[i, x.other]] : [])), [[k, 'ب']]);
  assert.ok(SYMBOLS.length === V);
});
