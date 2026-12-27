// Listening that goes on from verse to verse, on made-up recitations.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { after, model, say, until, type Sound } from './say.ts';
import { Rounds, type Over } from '../src/lib/engine/rounds.ts';
import { refuge } from '../src/lib/heart.ts';
import { idx, pieces, Q, setQuran, VERSES, wordsOf } from '../src/lib/quran.ts';
import { before, further, keyOf, orderFrom, whole, type Order } from '../src/lib/spot.ts';
import { DEFAULT_WAY } from '../src/lib/tajweed/phonetize.ts';
import { words, type Word } from '../src/lib/tajweed/text.ts';
import type { Text } from '../src/worker/engine.ts';

setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));
/** The words of a verse as somebody says it, who may leave some of them out. */
const verse = (s: number, a: number, from = 0, to?: number) => words(whole(idx(s, a), from, to).text);
/** One recitation, with so much quiet after it. */
const one = (ws: Word[], secs = 1.4, counts?: (rule: string) => number | undefined) => say(ws, counts, { secs });
const FREE = [words(refuge()), wordsOf(0)];
const listOf = (o: Order) => o.verses.map(({ text, before: b, opens, was }: Text) => { const own = words(text), bas = b ? words(b) : []; return { ws: [...bas, ...own], before: bas.length, opens, was }; });

interface Told { over: Over; key: string; t: number }
/** Recites to the listening that goes on, which begins at this verse. What was judged, and which verse is open at the end. */
async function recite(s: number, a: number, sound: Sound, was: (key: string) => boolean | undefined = () => undefined) {
  const o = orderFrom([idx(s, a), 0], was), { post, pcm } = sound, whole = model(post), told: Told[] = [], open: string[] = [], lit: string[] = [];
  // Every round has a clock of its own, and the made-up model knows the whole recording.
  const r: Rounds = new Rounds(listOf(o), o.k, (m, a, b) => { const from = 2 * Math.round(r['began'] * 50); return whole(m, a + from, b + from); }, DEFAULT_WAY, undefined, FREE);
  const name = (k: number) => { const [v] = o.at[k]; for (let q = 1; ; q++) if (idx(q, 1) > v || q > 114) return `${q - 1}:${v - idx(q - 1, 1) + 1}`; else if (q === 114) return `114:${v - idx(114, 1) + 1}`; };
  let k = o.k;
  for (let i = 0; i < pcm.length; i += 960) {
    r.push(pcm.subarray(i, i + 960));
    if (!r.due()) continue;
    const x = await r.listen();
    for (const y of x.over) told.push({ over: y, key: name(y.k), t: (i + 960) / 16000 });
    if (x.k !== k) open.push(name(k = x.k));
    const at = x.live.word < 0 ? '' : `${name(x.k)}/${x.live.word}`;
    if (at && at !== lit[lit.length - 1]) lit.push(at);
  }
  for (const y of await r.finish()) told.push({ over: y, key: name(y.k), t: pcm.length / 16000 });
  return { told, open, lit, k: name(k) };
}
const clean = (o: Over) => o.result.words.every((w) => w.status === 'ok' && !w.letters.length && w.holds.every((h) => h.verdict === 'ok'));
const keys = (x: { told: Told[] }) => x.told.map((y) => y.key + (clean(y.over) ? '' : '!') + (y.over.part ? ' part' : ''));

test('verse after verse, and nobody touches anything', async () => {
  const x = await recite(1, 1, after(one(verse(1, 1)), one(verse(1, 2)), one(verse(1, 3)), one(verse(1, 4))));
  assert.deepEqual(keys(x), ['1:1', '1:2', '1:3', '1:4']);
  assert.equal(x.k, '1:5');
  // Each word is lit when it is said, in every verse.
  assert.deepEqual(x.lit, [1, 2, 3, 4].flatMap((a) => verse(1, a).map((_, w) => `1:${a}/${w}`)));
});
test('two verses in one breath are two verses', async () => {
  const x = await recite(112, 1, after(one(verse(112, 1), 0.1), one(verse(112, 2))));
  assert.deepEqual(keys(x), ['112:1', '112:2']);
});
test('a verse that was not right stays open, and its words light up again', async () => {
  const x = await recite(1, 1, after(one(verse(1, 1), 1.6, (r) => (r === 'tabii' ? 5 : undefined)), one(verse(1, 1)), one(verse(1, 2))));
  assert.deepEqual(keys(x), ['1:1!', '1:1', '1:2']);
  assert.deepEqual(x.lit, [...[0, 1, 2, 3].map((w) => `1:1/${w}`), ...[0, 1, 2, 3].map((w) => `1:1/${w}`), ...[0, 1, 2, 3].map((w) => `1:2/${w}`)]);
  const long = x.told[0].over.result.words.flatMap((w) => w.holds.filter((h) => h.verdict === 'long').map(() => w.w));
  assert.deepEqual(long, [1, 2], 'both holds that were too long are noted, not only the first');
});
test('who says a verse again that was right is practising it', async () => {
  const x = await recite(112, 1, after(one(verse(112, 1)), one(verse(112, 1)), one(verse(112, 2))));
  assert.deepEqual(keys(x), ['112:1', '112:1', '112:2']);
});
test('a part that is said again is put in its place', async () => {
  const x = await recite(1, 5, after(one(verse(1, 5), 1.6, (r) => (r === 'arid' ? 1 : undefined)), one(verse(1, 5, 2), 2)));
  assert.equal(x.told.length, 2);
  assert.deepEqual(x.told.map((y) => y.over.part), [false, true]);
  assert.deepEqual(x.told[1].over.result.words.map((w) => w.times > 0), [false, false, true, true]);
});
test('back to the verse before, to the beginning of the surah, and on from where they were', async () => {
  const back = await recite(112, 1, after(one(verse(112, 1)), one(verse(112, 2)), one(verse(112, 1)), one(verse(112, 2)), one(verse(112, 3))));
  assert.deepEqual(keys(back), ['112:1', '112:2', '112:1', '112:2', '112:3']);
  const home = await recite(108, 1, after(one(verse(108, 1)), one(verse(108, 2)), one(verse(108, 3)), one(verse(108, 1)), one(verse(108, 2)), one(verse(108, 3))));
  assert.deepEqual(keys(home), ['108:1', '108:2', '108:3', '108:1', '108:2', '108:3']);
  // 1:5 is open, and they say 1:3 once more: two verses back.
  const two = await recite(1, 2, after(one(verse(1, 2)), one(verse(1, 3)), one(verse(1, 4)), one(verse(1, 3)), one(verse(1, 4)), one(verse(1, 5))));
  assert.deepEqual(keys(two), ['1:2', '1:3', '1:4', '1:3', '1:4', '1:5']);
});
test('the basmala of al-Fātiḥah is a verse, and before any other surah it is not judged', async () => {
  const again = await recite(1, 1, after(one(verse(1, 1)), one(verse(1, 2)), one(verse(1, 1)), one(verse(1, 2))));
  assert.deepEqual(keys(again), ['1:1', '1:2', '1:1', '1:2']);
  const others = await recite(112, 1, after(one(words(refuge())), one(wordsOf(0), 1.4, (r) => (r === 'tabii' ? 5 : undefined)), one(verse(112, 1))));
  assert.deepEqual(keys(others), ['112:1']);
});
test('a pause in the middle, and nothing at all', async () => {
  const ws = verse(2, 21), rest = await recite(2, 21, say(ws, undefined, { w: 3, secs: 2 }));
  assert.equal(rest.told.length, 1);
  assert.ok(rest.told[0].over.result.words.every((w) => w.status === 'ok'));
  const none = await recite(1, 1, { ...one(verse(1, 1), 1), post: { ...one(verse(1, 1), 1).post, lp: one(verse(1, 1), 1).post.lp.map((_, i) => (i % 251 ? Math.log(1e-7) : 0)) } });
  assert.deepEqual([none.told.length, none.k], [0, '1:1']);
});
test('who leaves a verse in the middle and goes on is told what was missing', async () => {
  const x = await recite(1, 6, after(one(verse(1, 6, 0, 2), 0.3), one(verse(1, 7))));
  assert.deepEqual(x.told.map((y) => y.key), ['1:6', '1:7']);
  assert.deepEqual(x.told[0].over.result.words.map((w) => w.status), ['ok', 'ok', 'missed']);
});
test('the microphone is closed in the middle of a verse', async () => {
  const s = one(verse(1, 7)), x = await recite(1, 7, until(s, 4)), [y] = x.told;
  assert.equal(x.told.length, 1);
  const said = y.over.result.words.filter((w) => w.status !== 'unsaid').length;
  assert.ok(said > 1 && said < y.over.result.words.length, `${said} words`);
});
test('after the end of a surah the next one waits to be begun', async () => {
  const x = await recite(112, 4, after(one(verse(112, 4)), one(verse(113, 1))));
  assert.deepEqual(keys(x), ['112:4', '113:1']);
});

test('long verses are cut where one stops, and the parts are the verse', () => {
  let parts = 0, long = 0, bare = 0;
  for (let v = 0; v < VERSES; v++) {
    const ws = wordsOf(v), ps = pieces(v);
    assert.deepEqual(ps.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)), ws.map((_, w) => w), `${v}`);
    if (ws.length <= 14) assert.equal(ps.length, 1, `${v}`);
    for (const [a, b] of ps) {
      parts++;
      if (b - a > 15) long++;
      assert.ok(b - a < 20, `${v}: ${b - a + 1} words`);
      if (b === ws.length - 1) continue;
      assert.ok(!ws[b].pause.includes('\u06D9'), `${v}: no stop after word ${b}`);
      if (!ws[b].pause) bare++;
    }
  }
  assert.ok(long < parts * 0.02 && bare < parts * 0.08, `${long} long ones, ${bare} without a sign, of ${parts}`);
  // The longest verse of the Quran: nothing ends with “or”, and one man and two women stay together.
  const v = idx(2, 282), ends = pieces(v).map(([, b]) => wordsOf(v)[b]);
  assert.equal(ends.length, 13);
  assert.ok(ends.slice(0, -1).every((w) => w.pause || w.text === 'تَرْتَابُوٓا۟'), ends.map((w) => w.text).join(' '));
});
test('verses in their order, from the beginning of the surah on', () => {
  const o = orderFrom([idx(2, 255), 0], (k) => (k === keyOf([idx(2, 255), 1]) ? true : undefined));
  assert.equal(keyOf(o.at[0]), keyOf([idx(2, 1), 0]));
  assert.deepEqual([...o.at[o.k]], [idx(2, 255), 0]);
  assert.equal(o.at.length, o.verses.length);
  assert.equal(o.verses[o.k + 1].was, true);
  assert.deepEqual([o.verses[0].opens, o.verses[1].opens, o.verses[0].before.length > 0], [true, false, true]);
  // More comes when the end is near, and only then.
  const n = o.at.length;
  assert.deepEqual(further(o, o.k), []);
  assert.ok(further(o, n - 3).length > 20 && o.at.length === o.verses.length && o.at.length > n);
  const end = orderFrom([VERSES - 1, 0], () => undefined);
  assert.deepEqual([...end.at[end.at.length - 1]], [VERSES - 1, 0]);
  assert.deepEqual(further(end, end.k), []);
  // Together the parts of a long verse are the verse.
  assert.equal(o.at.flatMap(([v], i) => (v === idx(2, 255) ? words(o.verses[i].text) : [])).length, wordsOf(idx(2, 255)).length);
  assert.equal(before().length, 2);
  assert.ok(Q.text.length === VERSES);
});
