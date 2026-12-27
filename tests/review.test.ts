// What people say about recordings: it is never lost, never mixed, and never takes the place of what the app said.
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, test } from 'node:test';

const kept = new Map<string, string>();
(globalThis as Record<string, unknown>).__BUILD__ = 'test';
(globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
const { idx, setQuran } = await import('../src/lib/quran.ts');
setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));
const { allSamples, cutSample, forgetSamples, keepSample, loadSamples, parts, samplesFile, soundOf, tidySamples } = await import('../src/lib/samples.ts');
const { save } = await import('../src/lib/store.ts');
const { DEFAULT_WAY } = await import('../src/lib/tajweed/phonetize.ts');
const R = await import('../src/lib/review/reviews.ts');
const { allRecs, dropRecs, isBlind, isHidden, isOver, pcmOf, queue, recitationOf, spansOf, ALL } = await import('../src/lib/review/recs.ts');
const { pack, take, toldOf, inParts } = await import('../src/lib/review/files.ts');
const { untar, BadFile, pcmIn } = await import('../src/lib/review/untar.ts');
const { tar } = await import('../src/lib/tar.ts');
const { groupOf, GROUPS, kindOf, momentOf, nameOfMark } = await import('../src/lib/review/kinds.ts');
type Doubt = import('../src/lib/samples.ts').Doubt; type Sample = import('../src/lib/samples.ts').Sample;

const A = { name: 'A.', seat: '00000000000a' }, B = { name: 'B.', seat: '00000000000b' }, v = idx(112, 1), RATE = 16000;
const tone = (s: number, k = 1) => Int16Array.from({ length: s * RATE }, (_, i) => Math.round(9000 * Math.sin(i * 0.05 * k)));
const doubt = (p: Partial<Doubt> = {}): Doubt => ({ v, w: 1, t: 0.6, kind: 'letter', letter: 0, heard: 'ء', mended: false, ...p });
const make = (doubts: Doubt[] = [], seconds = 2, verse = v) => keepSample({ kind: 'recite', way: DEFAULT_WAY, pace: 0.2, words: [[verse, 0, 0, 0.5, 1], [verse, 1, 0.5, 1, 1]], doubts }, tone(seconds));
const mark = { v, w: 0, kind: 'vowel', letter: 0, said: '\u0650', from: 0.1, to: 0.3 };
/** Another device: nothing of this one is there. */
const elsewhere = async (voice: string) => { await forgetSamples(); await R.forgetReviewing(); save({ voice }); };
beforeEach(async () => { save({ hours: 5, voice: '' }); await loadSamples(); await forgetSamples(); await R.forgetReviewing(); await R.loadReviews(); });

test('kinds of mistakes are those of the judge', () => {
  for (const [kind, g] of [['ikhfa short', 'short'], ['tabii long', 'long'], ['nasal', 'nasal'], ['skipped', 'missed'], ['unsaid', 'missed'], ['other', 'changed'], ['changed', 'changed'], ['letter', 'letter']]) assert.equal(groupOf(kind), g);
  for (const kind of ['', 'nonsense', 'nonsense short', 'short long', 'constructor', '__proto__ short', 'tabii short x']) assert.equal(groupOf(kind), null, kind);
  assert.equal(kindOf('short', 'tabii'), 'tabii short'); assert.equal(kindOf('short'), 'short');
  for (const g of GROUPS) assert.equal(groupOf(kindOf(g.id)), g.id);
  // A word that was left out has its place between its neighbours.
  const [a, b] = momentOf({ words: [[v, 0, 0, 1, 1], [v, 2, 2, 3, 1]], seconds: 3 }, { v, w: 1, kind: 'missed', t: 0 });
  assert.ok(a > 0.8 && a <= 1 && b >= 2 && b < 2.2);
});

test('the store of the app stays in the state it is in', async () => {
  const id = await make([doubt()]);
  await R.say(R.keyOfOwn(id), A, R.judgeMark(nameOfMark(doubt()), 'wrong'));
  const all = await indexedDB.databases();
  assert.equal(all.find((x) => x.name === 'rattil')?.version, 4);
  assert.equal(all.find((x) => x.name === 'rattil-review')?.version, 1);
  // Whoever had recordings before finds them as they were, without a review.
  await loadSamples();
  assert.deepEqual(allSamples()[0].doubts, [doubt()]);
});

test('what the app said is never changed, and two people stand side by side', async () => {
  const d = doubt(), of = nameOfMark(d), id = await make([d]), key = R.keyOfOwn(id);
  await R.say(key, A, R.judgeMark(of, 'wrong')); await R.say(key, B, R.judgeMark(of, 'right'));
  await R.say(key, A, R.putMark(mark, false));
  await R.loadReviews();
  assert.deepEqual(allSamples()[0].doubts, [d]);
  assert.deepEqual(R.reviewOf(key).map((o) => [o.name, o.verdicts[0].app, o.marks.length]), [['A.', 'wrong', 1], ['B.', 'right', 0]]);
  assert.ok(R.reviewOf(key)[0].verdicts[0].at > 1.7e12);
  // The same initials on another device are somebody else.
  await R.say(key, { name: 'A.', seat: B.seat }, R.judgeMark(of, 'unsure'));
  assert.equal(R.reviewOf(key).length, 3);
});

test('putting a mark right says that the app was wrong, and keeps both', async () => {
  const of = nameOfMark(doubt());
  let o = R.putMark(mark, false, 5, undefined, of)(R.opinionOf('own/1', A));
  assert.deepEqual([o.verdicts[0].app, o.marks[0].instead], ['wrong', of]);
  const { id } = o.marks[0];
  o = R.putMark({ ...mark, note: 'x' }, false, 6, id)(o);
  assert.deepEqual([o.marks.length, o.marks[0].id, o.marks[0].note, o.marks[0].instead], [1, id, 'x', of]);
  // Two at the same moment are still two.
  o = R.putMark(mark, false, 6)(R.putMark(mark, false, 6)(o));
  assert.equal(new Set(o.marks.map((m) => m.id)).size, 3);
  assert.equal(R.dropMark(id)(o).marks.length, 2);
});

test('nothing is complete until every mark of the app has been judged', () => {
  const ds = [doubt(), doubt({ w: 0, t: 0.1 })], o = R.judgeMark(nameOfMark(ds[0]), 'right')(R.opinionOf('own/1', A));
  assert.equal(R.finish(ds)(o).done, undefined);
  const all = R.finish(ds, 9)(R.judgeMark(nameOfMark(ds[1]), 'unsure')(o));
  assert.equal(all.done, 9);
  assert.equal(R.reopen(all).done, undefined);
  assert.equal(R.setAside('sound')(all).done, undefined);
});

test('where the marks were hidden, what was marked before is known', () => {
  const same = doubt(), other = doubt({ w: 0, t: 0.1 }), nothing = R.opinionOf('own/1', A);
  let o = R.putMark({ v, w: 1, kind: 'letter', letter: 0, said: 'ء', from: 0.55, to: 0.7 }, true, 1)(nothing);
  o = R.putMark(mark, true, 2)(o);
  o = R.uncover([same, other], 3)(o);
  assert.deepEqual(o.verdicts, [{ of: nameOfMark(same), app: 'right', at: 3, blind: true, from: 0.55, to: 0.7 }]);
  assert.deepEqual([o.first!.marks.length, o.marks.length, o.marks[0].kind, o.marks[0].blind], [2, 1, 'vowel', true]);
  assert.deepEqual(R.unjudged([same, other], o), [other]);
  // What is said now is no longer blind, and the first list stays.
  o = R.judgeMark(nameOfMark(other), 'wrong', 4)(R.putMark(mark, false, 4)(o));
  assert.equal(o.verdicts[1].blind, false); assert.equal(o.marks[1].blind, false);
  assert.equal(R.uncover([same, other], 5)(o), o);
});

test('one recording in three is hidden, and the filter does not give it away', async () => {
  const ids = Array.from({ length: 3000 }, (_, i) => 1.75e12 + i * 7919), share = ids.filter((id) => isBlind({ id })).length / ids.length;
  assert.ok(share > 0.28 && share < 0.39, `${share}`);
  const list = ids.slice(0, 90).map((id, i) => ({ key: `own/${id}`, mine: true, voice: 'own', s: { id, doubts: i % 3 ? [] : [doubt()], words: [[v, 0, 0, 1, 1]] } as unknown as Sample }));
  const some = queue(list, { ...ALL, kind: 'some' }, A), hidden = list.filter((r) => isHidden(r.s, R.opinionOf(r.key, A))).length;
  assert.equal(some.kept, hidden);
  assert.ok(some.list.every((r) => r.s.doubts.length && !isBlind(r.s)));
  // Without a filter, those without marks come up among the others, also near the beginning.
  const q = queue(list, ALL, A).list;
  assert.equal(q.length, 90);
  assert.ok(q.slice(0, 30).some((r) => !r.s.doubts.length) && q.slice(0, 30).some((r) => r.s.doubts.length));
  assert.equal(queue(list, { ...ALL, surah: 2 }, A).list.length, 0);
});

test('making room never takes a reviewed recording', async () => {
  const a = await make([], 1200), b = await make([], 1200), c = await make([], 1200);
  await R.say(R.keyOfOwn(a), A, R.finish([]));
  save({ hours: 0.5 }); // 30 minutes, with 60 there
  await tidySamples();
  const left = allSamples().map((x) => x.id);
  assert.ok(left.includes(a), 'the oldest one is reviewed and stays');
  assert.ok(!left.includes(b));
  assert.ok(await soundOf(a));
  save({ hours: 0.1 }); await tidySamples();
  assert.deepEqual(allSamples().map((x) => x.id), [a]);
  assert.ok(!left.includes(b) && c > b);
});

test('making room takes nothing when nobody can tell what is reviewed', async () => {
  await make([], 1200); await make([], 1200); await make([], 1200);
  save({ hours: 0.5 });
  // A newer version of the app has changed the store of the reviews, and this one cannot open it any more.
  const newer = await new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('rattil-review', 2); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  newer.close();
  await assert.rejects(R.loadReviews());
  await tidySamples();
  assert.equal(allSamples().length, 3);
  await assert.rejects(R.say('own/1', A, R.finish([])), 'what could not be written down is told');
  await new Promise((ok) => { indexedDB.deleteDatabase('rattil-review').onsuccess = ok; });
  await tidySamples();
  assert.equal(allSamples().length, 1);
});

test('the professional begins where the recording does', () => {
  const s = { words: [[5, -1, 0, 1, 1], [5, 2, 1, 2, 1], [5, 3, 2, 3, 1], [6, 0, 3, 4, 1], [6, 1, 4, 5, 1]] as Sample['words'] };
  assert.deepEqual(spansOf(s), [{ v: 5, from: 2, to: 3 }, { v: 6, from: 0, to: 1 }]);
  assert.deepEqual(spansOf(s, { v: 5, w: 3 }), [{ v: 5, from: 3, to: 3 }, { v: 6, from: 0, to: 1 }]);
  assert.deepEqual(spansOf(s, { v: 6, w: 1 }), [{ v: 6, from: 1, to: 1 }]);
});

test('there and back: a file with reviews opens on another device, and comes back with a second opinion', async () => {
  save({ voice: 'aaaaaaaaaaaa' });
  const d = doubt(), id = await make([d]), id2 = await make([], 2, idx(112, 2)), key = R.keyOfOwn(id);
  await R.say(key, A, (o) => R.finish([d])(R.putMark({ ...mark, note: '<img src=x>' }, false, 11, undefined, nameOfMark(d))(o)), 100);
  await R.sayEven([key, R.keyOfOwn(id2)], A, 'holds', true, 'slower at the end');
  const mine = R.opinionOf(key, A), pcm = await soundOf(id), { file } = await pack(allRecs(), true);

  await elsewhere('bbbbbbbbbbbb');
  const own = await make([], 3), first = await take(file);
  assert.deepEqual([first.added, first.reviews, first.evens, first.bad, first.badReviews], [2, 1, 1, 0, 0]);
  const g = allRecs().find((r) => r.s.id === id)!;
  assert.deepEqual([g.key, g.mine, g.voice, g.s.doubts], [`aaaaaaaaaaaa/${id}`, false, 'aaaaaaaaaaaa', [d]]);
  assert.deepEqual(R.opinionOf(g.key, A), mine);
  assert.deepEqual(await pcmOf(g), pcm);
  assert.deepEqual(R.allEvens().map((e) => [e.of, e.answer, e.note, e.blind]), [[[`aaaaaaaaaaaa/${id}`, `aaaaaaaaaaaa/${id2}`], 'holds', 'slower at the end', true]]);
  assert.deepEqual(allSamples().map((x) => x.id), [own], 'recordings from elsewhere are not among those of this device');
  // Once more changes nothing.
  assert.deepEqual([(await take(file)).known, R.reviewOf(g.key).length], [2, 1]);
  await R.say(g.key, B, (o) => R.finish([d])(R.judgeMark(nameOfMark(d), 'right')(o)));
  const back = (await pack(allRecs().filter((r) => !r.mine), false)).file;
  assert.ok(!(await untar(back)).some((e) => e.name.endsWith('.wav')));

  // On the first device again. In the meantime its number has changed.
  await elsewhere('cccccccccccc');
  const again = await take(file); assert.equal(again.added, 2);
  const third = await take(back);
  assert.deepEqual([third.known, third.reviews, third.added], [2, 1, 0]);
  assert.deepEqual(R.reviewOf(g.key).map((o) => [o.name, o.verdicts[0].app]), [['A.', 'wrong'], ['B.', 'right']]);
});

test('when a recording is cut shorter, what was said about it stays with its place', async () => {
  const d = doubt(), gone = doubt({ w: 0, t: 0.2, kind: 'vowel' }), id = await make([gone, d]), key = R.keyOfOwn(id), late = { ...mark, w: 1, from: 0.7, to: 0.9 };
  await R.say(key, A, R.judgeMark(nameOfMark(gone), 'right')); await R.say(key, A, R.judgeMark(nameOfMark(d), 'wrong', 5, { from: 0.55, to: 0.8 }));
  await R.say(key, A, R.putMark(mark, false)); await R.say(key, A, R.putMark(late, true)); await R.say(key, A, R.finish([gone, d]));
  await cutSample(id, [[0, 0.5]]);
  await R.loadReviews();
  const s = allSamples()[0], [o] = R.reviewOf(key);
  assert.deepEqual([s.seconds, s.doubts.length, s.doubts[0].t], [1.5, 1, 0.1]);
  // The mark of the app has another name now, and the verdict knows it. What was said about the first word went with it.
  assert.deepEqual(o.verdicts.map((x) => [x.of, x.app, x.from, x.to]), [[nameOfMark(s.doubts[0]), 'wrong', 0.05, 0.3]]);
  assert.deepEqual(o.marks.map((m) => [m.w, m.from, m.to, m.blind]), [[1, 0.2, 0.4, true]]);
  assert.ok(o.done); assert.equal(R.unjudged(s.doubts, o).length, 0);
  // A recording without a word is gone, and its review as well.
  await cutSample(id, [[0, 1]]);
  assert.deepEqual([allSamples().length, R.reviewOf(key).length], [0, 0]);
  // That one was recited wrong on purpose stays known.
  const other = await make([d]); await R.say(R.keyOfOwn(other), A, R.setAside('purpose')); await cutSample(other, [[0, 2]]);
  assert.deepEqual([allSamples().length, R.isAside(R.keyOfOwn(other))], [0, true]);
});

test('labels that come back find recordings of this device, also when its number has changed', async () => {
  save({ voice: 'aaaaaaaaaaaa' });
  const id = await make([doubt()]), key = R.keyOfOwn(id);
  await R.say(key, B, R.judgeMark(nameOfMark(doubt()), 'right'), 50);
  const { file } = await pack(allRecs(), false);
  await R.forgetReviews([key]);
  save({ voice: 'dddddddddddd' });
  const t = await take(file);
  assert.deepEqual([t.known, t.reviews, t.unknown], [1, 1, 0]);
  assert.equal(R.opinionOf(key, B).verdicts[0].app, 'right');
  // An older one does not replace a newer one.
  await R.say(key, B, R.judgeMark(nameOfMark(doubt()), 'wrong'));
  assert.deepEqual([(await take(file)).older, R.opinionOf(key, B).verdicts[0].app], [1, 'wrong']);
  // Labels of a recording that is not here are told, not lost in silence.
  await forgetSamples();
  const u = await take(file); assert.equal(u.unknown, 1); assert.match(toldOf(u).join(' '), /not here/);
});

test('what was set aside is in no file, can be deleted, and does not come back', async () => {
  save({ voice: 'aaaaaaaaaaaa' });
  const id = await make([]), other = await make([]), key = R.keyOfOwn(id), whole = (await pack(allRecs(), true)).file;
  await R.say(key, A, R.setAside('purpose'));
  assert.ok(R.isAside(key) && isOver(R.opinionOf(key, A)));
  for (const f of [(await pack(allRecs(), true)).file, (await pack(allRecs(), false)).file, await samplesFile(parts()[0])]) {
    const names = (await untar(f)).map((e) => e.name);
    assert.ok(!names.some((n) => n.startsWith(`${id}.`)) && names.includes(`${other}.json`), names.join());
  }
  assert.deepEqual(parts().flat().map((s) => s.id), [other]);
  const said = (await pack(allRecs(), true)).file;
  await dropRecs(allRecs().filter((r) => r.s.id === id));
  assert.deepEqual([allSamples().length, await soundOf(id)], [1, null]);
  assert.equal((await take(whole)).refused, 1);
  // Another device learns of it as well.
  await elsewhere('bbbbbbbbbbbb');
  await take(whole); assert.equal((await take(said)).asides, 1);
  assert.ok(R.isAside(`aaaaaaaaaaaa/${id}`));
  assert.ok(!(await untar((await pack(allRecs(), true)).file)).some((e) => e.name.startsWith(`${id}.`)));
});

test('a file from anybody is checked down to the word', async () => {
  save({ voice: 'aaaaaaaaaaaa' });
  const d = doubt(), id = await make([d]);
  await R.say(R.keyOfOwn(id), A, (o) => R.finish([d])(R.judgeMark(nameOfMark(d), 'right')(o)));
  const parts = await untar((await pack(allRecs(), true)).file), bytes = async (n: string) => new Uint8Array(await parts.find((e) => e.name === n)!.data.arrayBuffer()), wav = await bytes(`${id}.wav`), good = new TextDecoder().decode(await bytes(`${id}.json`));
  await elsewhere('bbbbbbbbbbbb');
  type J = any; // eslint-disable-line @typescript-eslint/no-explicit-any
  const file = (f: (x: J) => void, sound = wav, name = `${id}`) => { const x = JSON.parse(good); f(x); return tar([{ name: `${name}.wav`, data: sound }, { name: `${name}.json`, data: new TextEncoder().encode(JSON.stringify(x)) }]); };
  const broken: [string, (x: J) => void][] = [
    ['a surah that is not there', (x) => { x.words[0].surah = 115; }], ['a verse that is not there', (x) => { x.words[0].ayah = 5; }], ['a word that is not there', (x) => { x.words[0].word = 99; }],
    ['a letter that is not there', (x) => { x.doubted[0].letter = 40; }], ['a kind nobody knows', (x) => { x.doubted[0].kind = 'evil'; }], ['no words', (x) => { x.words = []; }], ['a voice that is a path', (x) => { x.voice = '../own'; }],
    ['the voice of this device’s own', (x) => { x.voice = 'own'; }], ['another number than its name', (x) => { x.id = 5; }], ['too long', (x) => { x.seconds = 1e9; }], ['not a number', (x) => { x.seconds = '2'; }], ['another length than its sound', (x) => { x.seconds = 1.5; }], ['a way that is not there', (x) => { x.way.arid = 3; }],
  ];
  for (const [why, f] of broken) { const t = await take(file(f)); assert.deepEqual([t.bad, t.added], [1, 0], why); }
  assert.equal((await take(file(() => {}, new Uint8Array(500)))).bad, 1, 'no sound in it');
  const odd: [string, (r: J) => void][] = [
    ['a verdict that is none', (r) => { r.app_marks[0].app_was = 'maybe'; }], ['a mark that is not there', (r) => { r.app_marks[0].doubted = 9; }], ['a name of two lines', (r) => { r.by = 'a\nb'; }], ['a name without end', (r) => { r.by = 'x'.repeat(41); }], ['hidden signs', (r) => { r.by = 'a\u202Eb'; }],
    ['a note without end', (r) => { r.marks = [{ ...JSON.parse(good).reviews[0].app_marks[0], id: 1, kind: 'note', note: 'x'.repeat(501), made: r.changed, blind: false, from: 0, to: 1 }]; }], ['complete, and nothing said about a mark', (r) => { r.app_marks = []; }], ['the wrong seat', (r) => { r.seat = 'zz'; }],
  ];
  for (const [why, f] of odd) { const t = await take(file((x) => f(x.reviews[0]))); assert.equal(t.badReviews, 1, why); assert.equal(R.reviewOf(`aaaaaaaaaaaa/${id}`).length, 0, why); assert.match(toldOf(t).join(' '), /left out/); }
  // Something else under the number of a recording that is here changes nothing.
  assert.equal((await take(file((x) => { x.words[0].word = 2; }))).bad, 1);
  // The same review that fits is taken.
  assert.equal((await take(file(() => {}))).reviews, 1);
});

test('a file that is none, or not whole, is refused', async () => {
  const f = tar([{ name: '1.json', data: new Uint8Array(700) }]), b = new Uint8Array(await f.arrayBuffer()), bent = b.slice(); bent[5] ^= 1;
  const huge = b.slice(); huge.set(new TextEncoder().encode('77777777777\0'), 124);
  for (const x of [new Blob(['hello']), new Blob([]), new Blob([b.slice(0, 900)]), new Blob([b.slice(0, 1536)]), new Blob([bent]), new Blob([huge]), tar([{ name: 'x.txt', data: new Uint8Array(3) }])]) await assert.rejects(take(x), BadFile);
  assert.equal(pcmIn(new ArrayBuffer(10)), null);
  assert.equal((await untar(tar([{ name: '../../etc/x', data: new Uint8Array(3) }])))[0].name, '../../etc/x'); // only a name, and nobody looks for it
});

test('recordings from elsewhere never push out those of this device', async () => {
  save({ voice: 'aaaaaaaaaaaa' });
  await make([], 1200); await make([], 1200);
  const { file } = await pack(allRecs(), true);
  await elsewhere('bbbbbbbbbbbb'); save({ hours: 0.5 });
  const own = await make([], 1500);
  assert.equal((await take(file)).added, 2);
  await tidySamples();
  assert.deepEqual(allSamples().map((x) => x.id), [own]);
  await dropRecs(allRecs().filter((r) => !r.mine));
  assert.deepEqual([allRecs().length, R.allGuests().length], [1, 0]);
  assert.equal(inParts(allRecs(), true).length, 1);
});

test('verses that were recited one after the other are one recitation', async () => {
  const s = (id: number, verse: number, voice = 'x') => ({ key: `${voice}/${id}`, mine: false, voice, s: { id, seconds: 4, kind: 'recite', words: [[verse, 0, 0, 1, 1], [verse, 1, 1, 2, 1]], doubts: [] } as unknown as Sample });
  const l = [s(1e6, 10), s(1e6 + 9e3, 11), s(1e6 + 2e4, 12), s(1e6 + 5e5, 13), s(1e6 + 5.1e5, 20), s(1e6 + 1e4, 11, 'y')];
  assert.deepEqual(recitationOf(l[1], l).map((r) => r.s.id), [1e6, 1e6 + 9e3, 1e6 + 2e4]);
  assert.deepEqual(recitationOf(l[5], l), [l[5]]);
  await R.say(l[1].key, A, R.setAside('sound'));
  assert.deepEqual(recitationOf(l[1], l), [l[1]]);
});

test('an answer about a whole recitation is apart from the marks', async () => {
  await R.sayEven(['own/1', 'own/2'], A, 'pace', true); await R.sayEven(['own/1', 'own/2'], B, 'even', false);
  assert.deepEqual([R.evenOf(['own/1', 'own/2'], A)?.answer, R.allEvens().length, R.allReviews().length], ['pace', 2, 0]);
  // Changed after they had seen what was measured.
  await R.sayEven(['own/1', 'own/2'], A, 'both', false);
  assert.equal(R.evenOf(['own/1', 'own/2'], A)?.blind, false);
  await R.sayEven(['own/1', 'own/2'], A, null, false);
  assert.equal(R.allEvens().length, 1);
});

test('the scripts for training read the reviews, and files without sound do not stop them', async (t) => {
  save({ voice: 'aaaaaaaaaaaa' });
  const d = doubt(), a = await make([d]), b = await make([d]), c = await make([]);
  await R.say(R.keyOfOwn(a), A, R.judgeMark(nameOfMark(d), 'wrong')); await R.say(R.keyOfOwn(c), A, R.putMark(mark, false));
  await R.say(R.keyOfOwn(b), A, R.judgeMark(nameOfMark(d), 'unsure'));
  const dir = mkdtempSync(join(tmpdir(), 'own-')), bytes = async (sound: boolean) => new Uint8Array(await (await pack(allRecs(), sound)).file.arrayBuffer());
  writeFileSync(join(dir, 'a.tar'), await bytes(true)); writeFileSync(join(dir, 'b.tar'), await bytes(false));
  const own = new URL('../research/scripts/decide/', import.meta.url).pathname, py = `import sys,types,json\nsys.modules['hear']=types.ModuleType('hear'); sys.path.insert(0,${JSON.stringify(own)}); sys.dont_write_bytecode=True\nimport own\nprint(json.dumps({str(m['id']):m['set'] for m,x in own.rows(sys.argv[1])})); print(len(list(own.rows(sys.argv[2]))))`;
  let out: string[];
  try { execFileSync('python3', ['-c', 'import numpy'], { stdio: 'ignore' }); } catch { t.skip('needs Python with numpy'); return; }
  out = execFileSync('python3', ['-c', py, join(dir, 'a.tar'), join(dir, 'b.tar')]).toString().trim().split('\n');
  assert.deepEqual([JSON.parse(out[0]), out[1]], [{ [a]: 'train', [b]: 'none', [c]: 'mistake' }, '0']);
});
