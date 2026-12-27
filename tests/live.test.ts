// Listening while someone recites, on made-up recitations: what the model would hear if a reading were said just so.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { at, wordsAt } from './quran.ts';
import { model, say } from './say.ts';
import { SYMBOL_ID, V } from '../src/lib/engine/align.ts';
import { judge } from '../src/lib/engine/judge.ts';
import { Session, type Live } from '../src/lib/engine/live.ts';
import { Tracker } from '../src/lib/engine/track.ts';

/** Recites into a session as the microphone would, and listens whenever it is due. */
async function recite(s: Session, pcm: Float32Array, each: (l: Live, t: number) => void = () => {}) {
  for (let i = 0; i < pcm.length; i += 960) {
    s.push(pcm.subarray(i, i + 960));
    if (s.due()) each(await s.listen(), Math.min(pcm.length, i + 960) / 16000);
  }
}

test('live listening follows every word and ends in the same verdict as hearing the whole', async () => {
  for (const [s, a] of [[108, 1], [112, 1], [110, 1], [93, 5], [2, 255]]) {
    const ws = wordsAt(at(s, a)), { post, pcm } = say(ws, undefined, { secs: 1.2 }), session = new Session(ws, model(post));
    const seen: number[] = [];
    let over = -1;
    await recite(session, pcm, (l, t) => { if (l.word !== seen[seen.length - 1]) seen.push(l.word); if (over < 0 && l.finished && l.quiet > 0.7) over = t; });
    assert.deepEqual(seen.filter((w) => w >= 0), ws.map((_, w) => w), `${s}:${a}`);
    assert.ok(over > 0 && over < pcm.length / 16000, `${s}:${a}: ends by itself`);
    assert.ok(session.settled, `${s}:${a}: the pause at the end was enough to hear everything`);
    const live = await session.finish(), whole = judge(ws, post, pcm);
    assert.deepEqual(live.words.map((w) => [w.status, w.letters.length, ...w.holds.map((h) => h.verdict)]), whole.words.map((w) => [w.status, w.letters.length, ...w.holds.map((h) => h.verdict)]), `${s}:${a}`);
    assert.ok(live.words.every((w) => w.status === 'ok'), `${s}:${a}`);
  }
});

test('nothing is left to listen to when the recitation ends', async () => {
  const ws = wordsAt(at(110, 1)), { post, pcm } = say(ws, undefined, { secs: 1.2 });
  let heard = 0;
  const hear = model(post), session = new Session(ws, (m, a, b) => { heard++; return hear(m, a, b); });
  await recite(session, pcm);
  const before = heard;
  await session.finish();
  assert.equal(heard, before);
});

test('a long hold that is much softer than the words is voice, not a pause', async () => {
  const ws = wordsAt(at(110, 1)), { post, pcm } = say(ws, (rule) => (rule === 'muttasil' ? 12 : undefined), { secs: 1.2 });
  const h = judge(ws, post, pcm).words.flatMap((w) => w.holds).find((x) => x.rule === 'muttasil')!;
  for (let i = Math.round((h.t0 + 0.3) * 16000); i < h.t1 * 16000; i++) pcm[i] *= 0.06; // 24 decibels less
  const session = new Session(ws, model(post));
  let longest = 0;
  await recite(session, pcm, (l, t) => { if (t > h.t0 && t < h.t1) longest = Math.max(longest, l.quiet); });
  assert.ok(longest < 0.3, `${longest} s of quiet in the middle of a hold`);
});

test('one word that is read differently does not send the reader back to a similar one', () => {
  // 78:20 was once heard as "wa suwīrati", and the verse was looked for three verses earlier.
  const ws = [17, 18, 19, 20].flatMap((a) => wordsAt(at(78, a))), first = ws.length - 4, { post, pcm } = say(ws);
  const { t0 } = judge(ws, post, pcm).words[first], y = SYMBOL_ID.get('ي')!;
  const hear = (t: number, sound: string) => { post.lp.fill(Math.log(1e-7), t * V, (t + 1) * V); post.lp[t * V + SYMBOL_ID.get(sound)!] = 0; };
  let t = Math.round((t0 + 0.4) / 0.02);
  while (post.lp[t * V + y] < -1) t++;
  hear(t, 'و');
  for (let i = 2; i < 7; i++) hear(t + 5 + i, 'ۦ'); // after the i, before the r
  const r = judge(ws, post, pcm);
  assert.deepEqual(r.words.filter((w) => w.w !== first && w.status !== 'ok').map((w) => w.w), []);
  assert.ok(r.words.every((w) => w.times === 1));
});

test('going back a few words is followed, and breaking off inside a word is forgiven', () => {
  const ws = wordsAt(at(1, 7)), { post, pcm } = say(ws), whole = judge(ws, post, pcm).words, end = pcm.length / 16000 - 0.45;
  /** Two pieces of the recording, given in seconds, with half a second of rest between them. */
  const cut = (...parts: [from: number, to: number][]) => {
    const rest = new Float32Array(25 * V).fill(Math.log(1e-7)), quiet = new Float32Array(8000);
    for (let t = 0; t < 25; t++) rest[t * V] = 0;
    const rows = parts.map(([a, b]) => [Math.round((a + 0.4) / 0.02), Math.round((b + 0.4) / 0.02)]);
    const lp = Float32Array.from(rows.flatMap(([a, b], i) => [...(i ? rest : []), ...post.lp.subarray(a * V, b * V)]));
    const sound = Float32Array.from(rows.flatMap(([a, b], i) => [...(i ? quiet : []), ...pcm.subarray(Math.max(0, a - 20) * 320, (b - 20) * 320)]));
    return judge(ws, { lp, T: lp.length / V }, sound).words;
  };
  const back = cut([-0.4, whole[4].t1 - 0.05], [whole[2].t0 - 0.05, end]);
  assert.deepEqual(back.map((w) => w.status), ws.map(() => 'ok'));
  assert.deepEqual(back.map((w) => w.times), [1, 1, 2, 2, 2, 1, 1, 1, 1]);
  const off = cut([-0.4, (whole[3].t0 + whole[3].t1) / 2], [whole[3].t0 - 0.05, end]);
  assert.deepEqual(off.map((w) => w.status), ws.map(() => 'ok'));
});

test('letting go of what is decided changes nothing', () => {
  const ws = [1, 2, 3, 4, 5, 6, 7].flatMap((a) => wordsAt(at(107, a))), { post } = say(ws), all = new Tracker(ws), lean = new Tracker(ws);
  for (let t = 50; t <= post.T; t += 50) { all.feed(post, t); lean.feed(post, t); lean.settle(t - 20); lean.rewind(t - 15); lean.feed(post, t); }
  all.feed(post); lean.feed(post);
  assert.equal(lean.length, all.length);
  assert.deepEqual(lean.trace(), all.trace());
});

test('something else is not taken for the verse, and the basmala before a short one is fine', () => {
  const fit = (expected: ReturnType<typeof wordsAt>, said: ReturnType<typeof wordsAt>) => { const { post, pcm } = say(said); return judge(expected, post, pcm).fit; };
  const ikhlas = wordsAt(at(112, 1)), kursi = wordsAt(at(2, 255));
  assert.ok(fit(ikhlas, ikhlas) > 0.9);
  assert.ok(fit(ikhlas, [...wordsAt(at(1, 1)), ...ikhlas]) > 0.9);
  assert.ok(fit(kursi, kursi.slice(0, 5)) > 0.9, 'only the beginning');
  assert.ok(fit(ikhlas, wordsAt(at(105, 1))) < 0.45);
  assert.ok(fit(wordsAt(at(109, 2)), wordsAt(at(97, 1))) < 0.45);
});
