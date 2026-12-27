// How older data becomes data of this version. What is on a device was written by the version of the app that was there at that time. When
// a later one stores something in another way, it adds a step to the end of this list, and older data takes all the steps it has not taken yet.
//
//  - A step that was published stays as it is, for good: somebody's data may still have to take it.
//  - A step knows the data only as it was then. It uses none of the types or checks of today, which may change once more.
//  - All steps are taken together or not at all (db.ts). When one fails, everything is there as it was before.
//  - Copies that were saved as a file take the same steps when they are loaded (copy.ts).
//  - tests/steps.test.ts has data of every version. Add some of the new one.
//
// A new setting needs no step, it begins with its default. Settings that change their meaning have steps of their own: see `TURNS` in store.ts.

/** What there is of each kind. The names are those of the places in the store. Sound is never changed, it has no part in this. */
export const PLACES = ['attempts', 'memory', 'journal', 'khatmah', 'hifz', 'samples'] as const;
export type Place = (typeof PLACES)[number];
/** An entry as it was stored. */
export type Old = Record<string, unknown>;
export interface Step {
  /** Makes new places to store things in. */
  build?(d: IDBDatabase): void;
  /** What becomes of each entry. Without a change it gives back the same one, and null when there is no use for it any more. */
  change?: Partial<Record<Place, (x: Old) => Old | null>>;
}
export const STEPS: readonly Step[] = [
  { build: (d) => { d.createObjectStore('attempts', { keyPath: 'id' }); d.createObjectStore('audio'); } },
  { build: (d) => void d.createObjectStore('memory', { keyPath: 'id' }) },
  { build: (d) => void d.createObjectStore('journal', { autoIncrement: true }) },
  { build: (d) => { for (const x of ['khatmah', 'hifz', 'samples']) d.createObjectStore(x, { keyPath: 'id' }); d.createObjectStore('sounds'); } },
];
/** The number of the state that this version of the app stores. It is also the version of the database. */
export const DATA = STEPS.length;
/** Copies of the first versions do not say which state they are in. Up to this one, no entry had to be changed. */
export const FIRST = 4;

/** All that has to be done to entries of one kind that are in the state `from`, or null when nothing is. */
function changer(place: Place, from: number, steps: readonly Step[]): ((x: Old) => Old | null) | null {
  const list = steps.slice(from).flatMap((s) => s.change?.[place] ?? []);
  return list.length ? (x) => list.reduce<Old | null>((y, f) => y && f(y), x) : null;
}
/** Entries of a copy, brought to the state of today. */
export function brought(place: Place, list: unknown, from: number, steps = STEPS): unknown {
  const f = changer(place, from, steps);
  return f && Array.isArray(list) ? list.flatMap((x: unknown) => (typeof x === 'object' && x ? f(x as Old) ?? [] : [])) : list;
}
/** Takes a database through all the steps after `from`, within the one transaction in which it gets its new version. `fail` is told what went wrong, and then nothing has changed. */
export function take(d: IDBDatabase, t: IDBTransaction, from: number, fail: (e: unknown) => void, steps = STEPS) {
  const safe = (f: () => void) => { try { f(); } catch (e) { fail(e); try { t.abort(); } catch { /* it is over already */ } } };
  safe(() => { for (const s of steps.slice(from)) s.build?.(d); });
  for (const place of PLACES) {
    const f = changer(place, from, steps);
    if (!f || !d.objectStoreNames.contains(place)) continue;
    const s = t.objectStore(place), keys = s.getAllKeys(), all = s.getAll();
    all.onsuccess = () => safe(() => (all.result as Old[]).forEach((x, i) => {
      const key = keys.result[i], y = f(x);
      if (y === x) return;
      // An entry that has its number inside may get another one.
      if (!y || (s.keyPath !== null && indexedDB.cmp(y[s.keyPath as string], key) !== 0)) s.delete(key);
      if (y) s.put(y, s.keyPath === null ? key : undefined);
    }));
  }
}
