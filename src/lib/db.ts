// The store on this device: what was recited, the recordings, what was learned of the Arabic language, the journal, the khatmahs, what is
// known by heart, and the recordings that are kept for training. How data of older versions is brought along: see steps.ts.
import { useSyncExternalStore } from 'react';
import { keepBefore } from './before.ts';
import { DATA, STEPS, take } from './steps.ts';

export const req = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
/** Only when a transaction is over has something been written. When the disk is full, it is the transaction that fails, after all its requests went well. */
export const done = (t: IDBTransaction) => new Promise<void>((ok, no) => { t.oncomplete = () => ok(); t.onabort = t.onerror = () => no(t.error ?? new Error('Nothing was written.')); });

/** Opens the store as it is, whatever version it has. Null when there is none yet. */
const asIs = () => new Promise<IDBDatabase | null>((ok, no) => {
  const r = indexedDB.open('rattil');
  let none = false;
  // It would be made now, and empty. That is not for here.
  r.onupgradeneeded = () => { none = true; r.transaction!.abort(); };
  r.onsuccess = () => ok(r.result);
  r.onerror = (e) => { if (none) { e.preventDefault(); ok(null); } else no(r.error); };
});
/** Opens it in the state of today. Older data takes the steps up to it, all of them or none. */
const today = (steps = STEPS) => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('rattil', steps.length);
  let why: unknown = null;
  r.onupgradeneeded = (e) => take(r.result, r.transaction!, e.oldVersion, (x) => { why ??= x; }, steps);
  r.onsuccess = () => ok(r.result);
  r.onerror = (e) => { e.preventDefault(); no(why ?? r.error); };
});

/** Why nothing can be saved. `newer`: the data was written by a newer version of the app, and this one leaves it alone. `stuck`: older data could not be brought along, and is still there as it was. */
export type Trouble = '' | 'full' | 'newer' | 'stuck';
/** `build`: what is running now. Before a build does anything with the data for the first time, it puts a copy aside. */
export async function start(build: string, steps = STEPS): Promise<IDBDatabase> {
  const was = await asIs();
  if (was && was.version > steps.length) { was.close(); say('newer'); throw new Error('The data is newer than the app.'); }
  if (was) await keepBefore(was, build).catch(() => {}); // no room for it: the steps are safe without it
  if (was?.version === steps.length) return was;
  was?.close();
  try { return await today(steps); } catch (e) { if (was) say('stuck'); throw e; }
}
let dbp: Promise<IDBDatabase> | null = null;
export const db = () => (dbp ??= start(__BUILD__).then((d) => {
  // A newer version of the app in another tab must not have to wait for this one.
  d.onversionchange = () => { d.close(); dbp = null; };
  d.onclose = () => { dbp = null; };
  return d;
}).catch((e: unknown) => { if (trouble !== 'newer' && trouble !== 'stuck') dbp = null; throw e; }));
export { DATA };

// What one tab writes, the others read again.
const line = typeof window === 'undefined' || typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('rattil');
type Told = 'attempts' | 'memory' | 'khatmah' | 'hifz' | 'samples';
export const tell = (what: Told) => line?.postMessage(what);
export const whenTold = (what: Told, f: () => void) => line?.addEventListener('message', (e) => { if (e.data === what) f(); });

let trouble: Trouble = '';
const subs = new Set<() => void>();
function say(x: Trouble) { if (trouble !== x) { trouble = x; subs.forEach((f) => f()); } }
/** Says whether what was reached could be written down. */
export function roomy(yes: boolean) { if (trouble !== 'newer' && trouble !== 'stuck') say(yes ? '' : 'full'); }
export const useTrouble = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => trouble);
