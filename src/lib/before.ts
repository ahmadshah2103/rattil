// Copies that the app makes by itself. Before a new build of it touches the data for the first time, everything but the recordings is put
// aside, in a store of its own, just as the build before left it. So there is a way back, whatever a new version may do wrong.
import { DATA } from './steps.ts';

/** Kept by the build called `id` before it did anything. `text`: a copy, in the form of the files that people save (copy.ts). */
export interface Before { id: string; at: number; data: number; text: string }
const MANY = 5;
const NAME = 'rattil-before', PLACE = 'copies';

const got = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function inside<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => Promise<T> | T): Promise<T> {
  const o = indexedDB.open(NAME, 1);
  o.onupgradeneeded = () => void o.result.createObjectStore(PLACE, { keyPath: 'id' });
  const d = await got(o);
  try {
    const t = d.transaction(PLACE, mode), end = new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onabort = () => no(t.error ?? new Error('Nothing was written.')); }), x = await f(t.objectStore(PLACE));
    await end;
    return x;
  } finally { d.close(); }
}
const kept = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
/** The parts of a copy, and where in the store each of them is. */
export const PARTS = { attempts: 'attempts', memory: 'memory', khatmahs: 'khatmah', hifz: 'hifz', journal: 'journal' } as const;
export const COPY = 'Rattil copy';

/** Puts aside what is in the store now, once for every build. */
export async function keepBefore(d: IDBDatabase, id: string, now = Date.now()): Promise<void> {
  if (await inside('readonly', (s) => got(s.getKey(id)))) return;
  const parts = Object.entries(PARTS).filter(([, place]) => d.objectStoreNames.contains(place)), out: Record<string, unknown[]> = {};
  if (!parts.length) return;
  // All of it is read at one time, so that the parts fit together.
  const t = d.transaction(parts.map(([, place]) => place));
  await Promise.all(parts.map(async ([name, place]) => { out[name] = await got(t.objectStore(place).getAll()) as unknown[]; }));
  if (!Object.values(out).some((x) => x.length)) return;
  let settings: unknown = {};
  try { settings = JSON.parse(kept('rattil.settings') ?? '{}'); } catch { /* damaged */ }
  const text = JSON.stringify({ what: COPY, data: d.version, made: new Date(now).toISOString(), settings, ...out });
  await inside('readwrite', async (s) => {
    s.put({ id, at: now, data: d.version, text } satisfies Before);
    // The oldest go first. The last one that was made before the data changed its form stays longer: a mistake in that may show late.
    const all = (await got(s.getAll()) as Before[]).sort((a, b) => b.at - a.at), other = all.find((x) => x.data !== DATA);
    for (const x of all.slice(MANY)) if (x !== other) s.delete(x.id);
  });
}
/** All that were kept, the last one first. */
export const allBefore = () => inside('readonly', async (s) => (await got(s.getAll()) as Before[]).sort((a, b) => b.at - a.at)).catch((): Before[] => []);
export const forgetBefore = () => inside('readwrite', (s) => void s.clear()).catch(() => {});
