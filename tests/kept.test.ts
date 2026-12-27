import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setQuran } from '../src/lib/quran.ts';

setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));

/** As much of the browser's cache as the app uses. */
class Box {
  m = new Map<string, Response>();
  key = (r: string | Request) => (typeof r === 'string' ? r : r.url);
  async match(r: string | Request) { return this.m.get(this.key(r))?.clone(); }
  async put(r: string | Request, x: Response) { const b = await x.arrayBuffer(); this.m.set(this.key(r), new Response(b, { status: 200, headers: x.headers })); }
  async delete(r: string | Request) { return this.m.delete(this.key(r)); }
  async keys() { return [...this.m.keys()].map((u) => new Request(u)); }
  async matchAll() { return [...this.m.values()].map((x) => x.clone()); }
}
const boxes = new Map<string, Box>(), kept = new Map<string, string>();
const caches = { open: async (n: string) => { let b = boxes.get(n); if (!b) boxes.set(n, (b = new Box())); return b; } };
let down = false, asked: string[] = [], slow = 0;
Object.assign(globalThis, {
  self: globalThis, caches,
  localStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) },
  fetch: async (u: string, o?: { signal?: AbortSignal }) => { asked.push(u); if (slow) await new Promise((r) => setTimeout(r, slow)); if (o?.signal?.aborted) throw new Error('stopped'); if (down) throw new Error('no connection'); return new Response(new Uint8Array(1000), { headers: { 'content-length': '1000' } }); },
});
const K = await import('../src/lib/kept.ts'), { audioUrl } = await import('../src/lib/reciters.ts'), { AUDIO_CACHE, HEARD, stamped } = await import('../src/lib/native.ts');
const box = async () => (await caches.open(AUDIO_CACHE)), R = 'Husary_64kbps', DAY = 86_400_000;
const until = async (f: () => boolean) => { for (let i = 0; i < 400 && !f(); i++) await new Promise((r) => setTimeout(r, 5)); assert.ok(f()); };
const file = (at?: number) => { const r = new Response(new Uint8Array(500), { headers: { 'content-length': '500' } }); return at === undefined ? r : stamped(r, at); };
const url = (s: number, a: number) => audioUrl(R, (s === 1 ? 0 : 6221) + a - 1);

test('an earlier version: whole surahs count as saved, the rest as heard now', async () => {
  const b = await box();
  for (let a = 1; a <= 4; a++) await b.put(url(112, a), file());
  await b.put(url(1, 1), file()); await b.put(url(1, 2), file());
  await K.tidy();
  assert.deepEqual(K.savedOf(R), [112]);
  assert.equal(b.m.size, 6); // nothing is deleted at once
  assert.ok(Number(b.m.get(url(1, 1))!.headers.get(HEARD)) > 0);
  assert.equal(b.m.get(url(112, 1))!.headers.get(HEARD), null);
});
test('what was only heard goes before a week is over, what was saved stays', async () => {
  const b = await box(), now = Date.now();
  await K.tidy(now + 6 * DAY); assert.equal(b.m.size, 6);
  await K.tidy(now + 6.8 * DAY);
  assert.deepEqual([...b.m.keys()].sort(), [1, 2, 3, 4].map((a) => url(112, a)));
  await b.put(url(1, 3), file(now + 90 * DAY)); await K.tidy(now); // the clock was wrong then
  assert.equal(Number(b.m.get(url(1, 3))!.headers.get(HEARD)), now);
});
test('saving a surah loads what is missing, and counts it', async () => {
  asked = []; K.saveSurah(R, 1);
  assert.equal(K.jobOf(K.keyOf(R, 1))?.of, 7);
  await until(() => K.isSaved(R, 1) && !K.jobOf(K.keyOf(R, 1)));
  assert.equal(asked.length, 6); // the third verse was there
  const h = await K.count(), v = h.voices.get(R)!;
  assert.deepEqual([...v.surahs], [[112, 2000], [1, 6500]]); assert.equal(v.bytes, 8500); assert.deepEqual(h.heard, { n: 0, bytes: 0 });
  assert.deepEqual(JSON.parse(kept.get('rattil.saved')!), { [R]: [1, 112] });
});
test('without a connection the one that stopped says so, the others go back', async () => {
  down = true; K.saveSurah(R, 113); K.saveSurah(R, 114);
  assert.equal(K.jobOf(K.keyOf(R, 114))?.is, 'waits');
  await until(() => K.jobOf(K.keyOf(R, 113))?.is === 'failed');
  assert.equal(K.jobOf(K.keyOf(R, 114)), undefined); assert.equal(K.isSaved(R, 113), false);
  down = false; K.saveSurah(R, 113); await until(() => K.isSaved(R, 113));
  assert.equal(K.jobOf(K.keyOf(R, 113)), undefined);
});
test('one after the other; whoever cancels one does not stop the next', async () => {
  slow = 10; K.saveSurah(R, 2); K.saveSurah(R, 114); K.saveSurah(R, 114);
  await until(() => (K.jobOf(K.keyOf(R, 2))?.n ?? 0) > 3);
  assert.equal(K.jobOf(K.keyOf(R, 114))?.is, 'waits');
  K.stop(K.keyOf(R, 2)); await until(() => K.isSaved(R, 114)); slow = 0;
  assert.equal(K.isSaved(R, 2), false); assert.equal(K.jobOf(K.keyOf(R, 2)), undefined);
  const h = await K.count(); assert.ok(h.heard.n >= 4); // it stays for a week, so that it need not come twice
  await K.dropHeard(); assert.equal((await K.count()).heard.n, 0); assert.equal(K.isSaved(R, 114), true);
});
test('deleting', async () => {
  await K.dropSurahs(R, [112, 113]);
  assert.deepEqual(K.savedOf(R), [1, 114]); assert.equal((await box()).m.size, 7 + 6);
  await K.dropSurahs(R, [1, 114]); assert.equal((await box()).m.size, 0); assert.equal(kept.get('rattil.saved'), '{}');
});
