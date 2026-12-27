// Data of every version of the app has to arrive in this one, whole. And when something goes wrong on the way, it is still there as it was.
import 'fake-indexeddb/auto';
import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { allBefore, keepBefore } from '../src/lib/before.ts';
import { start as open } from '../src/lib/db.ts';
import { brought, DATA, FIRST, STEPS, type Old, type Step } from '../src/lib/steps.ts';
import { attemptsFrom, DEFAULTS, settingsFrom, settingsText } from '../src/lib/store.ts';
import { keptFrom } from '../src/lib/arabic/memory.ts';
import { khatmahsFrom } from '../src/lib/khatmah.ts';
import { knownFrom } from '../src/lib/hifz.ts';

const store = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
const got = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
/** Stores that a test has open. A store that is still open cannot be deleted. */
let opened: IDBDatabase[] = [];
const start: typeof open = async (...x) => { const d = await open(...x); opened.push(d); return d; };
beforeEach(async () => { opened.forEach((d) => d.close()); opened = []; store.clear(); for (const { name } of await indexedDB.databases()) await got(indexedDB.deleteDatabase(name!)); });

const PCM = Int16Array.from({ length: 160 }, (_, i) => i * 7);
/** What each version wrote, word for word. The first one had practice, the second Arabic, the third the journal, and the fourth khatmahs, memorization and recordings for training. */
const WRITTEN: Record<number, Record<string, [entry: unknown, key?: number][]>> = {
  1: { attempts: [[{ id: 1700000000000, verse: 7, to: 7, part: 0, mode: 'practice', words: 4, good: 3, rules: { ghunnah: [1, 2] }, tip: 'Hold it longer', pace: 0.21, seconds: 6.2, audio: true }], [{ id: 1700000100000, verse: 0, to: 6, part: 0, mode: 'memory', words: 29, good: 29, rules: {}, tip: '', pace: 0.2, seconds: 31, audio: false }]], audio: [[PCM, 1700000000000]] },
  2: { memory: [[{ id: 'w:Alla`h', s: 3.2, d: 5, last: 1700000000000, due: 1700300000000, n: 2, lost: 0 }], [{ id: 'v:3', s: 0, d: 0, last: 1700000000000, due: Infinity, n: 1, lost: 0 }]] },
  3: { journal: [[{ at: 1700000000000, in: 'today', kind: 'start', app: '1.0.0', on: 'app on mac' }], [{ at: 1700000005000, in: 'mushaf/2/1', kind: 'peek', v: 7, w: 0 }]] },
  4: { khatmah: [], hifz: [], samples: [], sounds: [[PCM, 1700000200000]] },
};
/** A store as that version left it. It is made in the way it was made then. */
async function old(version: number) {
  const r = indexedDB.open('rattil', version);
  r.onupgradeneeded = () => {
    const d = r.result;
    d.createObjectStore('attempts', { keyPath: 'id' }); d.createObjectStore('audio');
    if (version > 1) d.createObjectStore('memory', { keyPath: 'id' });
    if (version > 2) d.createObjectStore('journal', { autoIncrement: true });
    if (version > 3) { for (const x of ['khatmah', 'hifz', 'samples']) d.createObjectStore(x, { keyPath: 'id' }); d.createObjectStore('sounds'); }
  };
  const d = await got(r);
  for (let v = 1; v <= version; v++) for (const [place, list] of Object.entries(WRITTEN[v])) { const s = d.transaction(place, 'readwrite').objectStore(place); for (const [x, key] of list) await got(s.add(x, key)); }
  d.close();
}
/** A store has its entries in the order of their numbers or names. */
const inOrder = (list: unknown[]) => [...list].sort((a, b) => { const [x, y] = [a, b].map((e) => (e as Old).id as string | number); return x < y ? -1 : x > y ? 1 : 0; });
/** All that is in a store. */
async function all(d: IDBDatabase) {
  const out: Record<string, unknown[]> = {};
  for (const p of d.objectStoreNames) { const s = d.transaction(p).objectStore(p); out[p] = (await got(s.getAll())) as unknown[]; }
  return out;
}

for (let version = 1; version <= FIRST; version++) test(`data of state ${version} is all there after the update`, async () => {
  await old(version);
  const d = await start('new'), now = await all(d);
  assert.equal(d.version, DATA);
  for (let v = 1; v <= version; v++) for (const [place, list] of Object.entries(WRITTEN[v])) assert.deepEqual(now[place], inOrder(list.map(([x]) => x)), place);
  // The app takes them, too, and leaves none of them out.
  assert.equal(attemptsFrom(now.attempts).length, 2);
  if (version > 1) assert.equal(keptFrom(now.memory).length, 2);
  for (const p of ['attempts', 'audio', 'memory', 'journal', 'khatmah', 'hifz', 'samples', 'sounds']) assert.ok(now[p], `${p} is missing`);
});
test('a device without any data begins with an empty store, and nothing is put aside', async () => {
  const d = await start('new');
  assert.equal(d.version, DATA); assert.deepEqual(await allBefore(), []);
});

/** Steps of a later version: seconds become milliseconds, one kind gets another number, what is empty goes, and there is a new place. */
const LATER: Step[] = [...STEPS,
  { build: (d) => void d.createObjectStore('notes', { keyPath: 'id' }), change: { attempts: (x) => ({ ...x, ms: (x.seconds as number) * 1000 }), journal: (x) => (x.kind === 'start' ? null : x) } },
  { change: { attempts: ({ seconds: _, ...x }) => ({ ...x, long: (x.ms as number) > 10_000 }), memory: (x) => ({ ...x, id: `ar:${x.id as string}` }) } }];
test('steps change what is stored, one after another, and leave the rest alone', async () => {
  await old(4);
  const d = await start('later', LATER), now = await all(d);
  assert.equal(d.version, DATA + 2);
  assert.deepEqual((now.attempts as Old[]).map((x) => [x.id, x.ms, x.long, 'seconds' in x, x.good]), [[1700000000000, 6200, false, false, 3], [1700000100000, 31000, true, false, 29]]);
  assert.deepEqual((now.memory as Old[]).map((x) => x.id), ['ar:v:3', 'ar:w:Alla`h']);
  assert.deepEqual((now.journal as Old[]).map((x) => x.kind), ['peek']);
  assert.deepEqual(await got(d.transaction('journal').objectStore('journal').getAllKeys()), [2]);
  assert.deepEqual(now.audio, [PCM]); assert.deepEqual(now.notes, []);
});
test('when a step fails, everything is as it was before, and the old version still opens it', async () => {
  await old(4);
  const broken: Step[] = [...LATER, { change: { hifz: () => null, journal: () => { throw new Error('a mistake in the step'); } } }];
  await assert.rejects(start('broken', broken), /a mistake in the step/);
  const d = await start('old'), now = await all(d);
  assert.equal(d.version, 4);
  assert.deepEqual(now.attempts, WRITTEN[1].attempts.map(([x]) => x)); assert.deepEqual(now.memory.length, 2); assert.equal(now.notes, undefined);
});
test('data of a newer version is left alone', async () => {
  await old(4);
  (await start('later', LATER)).close();
  await assert.rejects(start('old'), /newer/);
  const d = await start('later', LATER);
  assert.equal(((await all(d)).attempts as Old[])[0].ms, 6200);
});

test('before a new build touches the data, a copy is put aside, once', async () => {
  await old(3);
  store.set('rattil.settings', '{"theme":"dark","since":3}');
  (await start('b1')).close(); (await start('b1')).close();
  const [one, ...more] = await allBefore(), copy = JSON.parse(one.text);
  assert.equal(more.length, 0);
  assert.deepEqual([one.id, one.data, copy.what, copy.data, copy.settings.theme], ['b1', 3, 'Rattil copy', 3, 'dark']);
  assert.equal(attemptsFrom(copy.attempts).length, 2); assert.equal(copy.journal.length, 2); assert.equal(copy.khatmahs, undefined);
  assert.equal(keptFrom(copy.memory).length, 2);
});
test('five copies are kept, and the last one from before the data changed its form', async () => {
  await old(3);
  let d = await start('b0');
  for (let i = 1; i < 9; i++) await keepBefore(d, `b${i}`, Date.now() + i * 1000);
  assert.deepEqual((await allBefore()).map((b) => [b.id, b.data]), [['b8', 4], ['b7', 4], ['b6', 4], ['b5', 4], ['b4', 4], ['b0', 3]]);
});

test('entries of an old copy take the same steps', () => {
  const list = WRITTEN[1].attempts.map(([x]) => x);
  assert.deepEqual((brought('attempts', [...list, null, 3], 4, LATER) as Old[]).map((x) => [x.ms, x.long]), [[6200, false], [31000, true]]);
  assert.deepEqual((brought('attempts', [{ id: 1, ms: 20_000, seconds: 20 }], 5, LATER) as Old[])[0].long, true); // only the steps that it has not taken yet
  assert.equal(brought('attempts', list, 4), list); assert.equal(brought('khatmah', undefined, 4, LATER), undefined);
  assert.deepEqual([khatmahsFrom(undefined), knownFrom(undefined)], [[], []]);
});
test('settings that only a newer version knows are still there when it comes back', () => {
  const newer = JSON.stringify({ ...DEFAULTS, theme: 'dark', since: 9, zoom: { a: 1 } }), text = settingsText({ ...settingsFrom(newer), size: 1.3 }, newer), x = JSON.parse(text);
  assert.deepEqual([x.since, x.zoom, x.size, x.theme], [9, { a: 1 }, 1.3, 'dark']);
  assert.deepEqual(settingsFrom(settingsText(DEFAULTS, null)), DEFAULTS);
});
