// Who is heard, and how far they are: a cough is no letter, a talk is no verse, and a hum that is still going on is the right one.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { at, wordsAt } from './quran.ts';
import { after, model, say } from './say.ts';
import { Ahead } from '../src/lib/engine/ahead.ts';
import { V } from '../src/lib/engine/align.ts';
import { INNER } from '../src/lib/engine/decide.ts';
import { judge } from '../src/lib/engine/judge.ts';
import { Session, type Hear } from '../src/lib/engine/live.ts';
import { Reciter } from '../src/lib/engine/reciter.ts';
import { Rounds } from '../src/lib/engine/rounds.ts';
import { idx, setQuran } from '../src/lib/quran.ts';
import { DEFAULT_WAY, read } from '../src/lib/tajweed/phonetize.ts';
import { words } from '../src/lib/tajweed/text.ts';

setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));

/** So many rows of the same inner numbers. */
const rows = (n: number, x: Float32Array) => { const out = new Float32Array(n * INNER); for (let i = 0; i < n; i++) out.set(x, i * INNER); return out; };
/** Inner numbers for which `f` is large: each one points the way that raises it. */
const towards = (f: (x: Float32Array) => number, by: number) => {
  const none = f(new Float32Array(INNER));
  return Float32Array.from({ length: INNER }, (_, i) => { const x = new Float32Array(INNER); x[i] = 1; return by * Math.sign(f(x) - none); });
};
const sure = (x: Float32Array) => { const r = new Reciter(); r.take(0, x); return r.sure(0); };
const VOICE = towards(sure, 0.5), NOISE = towards((x) => -sure(x), 0.5);
const hears = (hear: Hear, inner: (row: number) => Float32Array): Hear => async (m, a, b) => { const h = await hear(m, a, b), all = new Float32Array(h.T * INNER); for (let t = 0; t < h.T; t++) all.set(inner(a / 2 + t), t * INNER); return { ...h, inner: all }; };

test('what sounds like letters in a cough is no letter, and in a voice it is', () => {
  for (const [x, stays] of [[VOICE, true], [NOISE, false]] as const) {
    const lp = new Float32Array(4 * V).fill(Math.log(1e-4)), r = new Reciter();
    for (let t = 0; t < 4; t++) { lp[t * V] = Math.log(0.05); lp[t * V + 7] = Math.log(0.95); }
    r.take(0, rows(4, x)); r.hush(lp, 0, 4, 0);
    for (let t = 0; t < 4; t++) assert.equal(lp[t * V + 7] > lp[t * V], stays);
  }
});
test('the same sounds light up the words of a voice, and none for a noise', async () => {
  const ws = wordsAt(at(112, 1)), { post, pcm } = say(ws, undefined, { secs: 1.2 });
  for (const [x, words] of [[VOICE, ws.length], [NOISE, 0]] as const) {
    const s = new Session(ws, hears(model(post), () => x)), lit = new Set<number>();
    for (let i = 0; i < pcm.length; i += 960) { s.push(pcm.subarray(i, i + 960)); if (s.due()) { const l = await s.listen(); if (l.word >= 0) lit.add(l.word); } }
    assert.equal(lit.size, words);
  }
});
test('somebody who talks does not begin the verse, and who recites it after that does', async () => {
  const own = wordsAt(at(112, 1)), talk = say(words('كَيْفَ حَالُكَ يَا أَحْمَدُ أَنَا هُنَا'), undefined, { secs: 1.4 }), verse = say(own, undefined, { secs: 1.4 });
  for (const [sound, begun] of [[talk, false], [after(talk, verse), true]] as const) {
    const whole = model(sound.post), lit = new Set<number>();
    const r: Rounds = new Rounds([{ ws: own, before: 0, opens: true, was: undefined }], 0, (m, a, b) => { const from = 2 * Math.round(r['began'] * 50); return whole(m, a + from, b + from); }, DEFAULT_WAY, undefined, []);
    for (let i = 0; i < sound.pcm.length; i += 960) { r.push(sound.pcm.subarray(i, i + 960)); if (r.due()) { const x = await r.listen(); if (x.live.word >= 0) lit.add(x.live.word); } }
    assert.equal(lit.size > 0, begun);
    assert.equal(lit.has(own.length - 1), begun);
  }
});

// صُمٌّۢ بُكْمٌ: a hum, a short u, and another hum. The letters are only known when the second one is over.
const R = read(wordsAt(idx(2, 18))), first = R.holds.find((h) => h.rule === 'ghunnah')!, next = R.holds.find((h) => h.rule === 'iqlab')!;
const kinds = (x: Float32Array) => { const a = new Ahead(); a.take(0, x); return a['kinds'](0); };
const LIKE = [0, 1, 2, 3, 4, 5].map((k) => towards((x) => kinds(x)[k], 0.6));
const hum = 1, u = 4;
test('the second hum is known while it lasts', () => {
  const a = new Ahead(), parts = [[hum, 30], [u, 7], [hum, 20]] as const;
  a.take(0, Float32Array.from(parts.flatMap(([k, n]) => [...rows(n, LIKE[k])])));
  const k = first.p1 - 1;
  assert.deepEqual(a.look(R.phones, k, 0, 28), [], 'the first one is going on');
  const seen = a.look(R.phones, k, 0, 57);
  assert.equal(next.p0, k + 2);
  assert.equal(seen.length, next.p1 - k - 1, 'as far as the end of the second');
  assert.ok(Math.abs(seen[0] - 30) <= 2 && Math.abs(seen[1] - 37) <= 2, `${seen}`);
});
test('a hum that lasts long is not the next one', () => {
  const a = new Ahead();
  a.take(0, rows(120, LIKE[hum]));
  assert.deepEqual(a.look(R.phones, first.p1 - 1, 0, 120), []);
});
test('who recites fast holds a hum for less time, and that is right', () => {
  const ws = wordsAt(idx(2, 18)), hums = (counts: number, pace: number) => { const { post, pcm } = say(ws, (r) => (r === 'ghunnah' || r === 'iqlab' || r === 'ikhfa' ? counts : undefined), undefined, pace); return judge(ws, post, pcm).words.flatMap((w) => w.holds.filter((h) => h.kind === 'nasal').map((h) => h.verdict)); };
  assert.deepEqual(new Set(hums(2.6, 0.13)), new Set(['ok']));
  assert.deepEqual(new Set(hums(2, 0.25)), new Set(['ok']));
  assert.ok(hums(0.2, 0.25).includes('short'));
});
