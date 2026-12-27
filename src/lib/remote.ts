// Texts that do not come with the app: the English words of the Quran and the books of hadith. Whoever they belong to corrects them now and
// then, and wants the corrections to reach every reader. So once a day the app asks its server (server/) which of the files it has are not
// the newest any more, and loads only those, straight from the storage. They stay on this device and are there without the internet.
//
// A file counts only when its fingerprint is right. Until then, and whenever something fails, the one before stays. A newer one is used from
// the next start on, so that nothing changes under somebody who is reading.
import { useEffect, useSyncExternalStore } from 'react';
import { native } from './native.ts';
import { unwrap } from './parcel.ts';
import { SERVER } from './server.ts';

export const WORDS = 'words', HADITH = ['riyad', 'bukhari', 'muslim', 'abudawud', 'tirmidhi', 'nasai', 'ibnmajah', 'adab', 'shamail', 'qudsi'] as const;
export interface Here { id: string; hash: string; bytes: Uint8Array<ArrayBuffer> }
/** `looking`: it is not known yet whether it is here. `far`: so much of it has come, from 0 to 1. */
export interface State { is: 'looking' | 'away' | 'coming' | 'failed' | 'here'; far: number; file: Here | null }
interface Fresh { id: string; hash: string; size: number; url: string }
interface Answer { files: Fresh[]; gone?: string[] }

// --- on this device -----------------------------------------------------------------------------------------------------------------------
let opened: Promise<IDBDatabase> | null = null;
const store = () => (opened ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open('rattil-files', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id' });
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opened = null; }; ok(r.result); }; r.onerror = () => no(r.error);
}).catch((e) => { opened = null; throw e; }));
const act = async <T,>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const t = (await store()).transaction('files', mode), r = f(t.objectStore('files'));
  return new Promise((ok, no) => { t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error ?? r.error); });
};

// --- what the pages see -------------------------------------------------------------------------------------------------------------------
const START: State = { is: 'looking', far: 0, file: null }, states = new Map<string, State>(), subs = new Set<() => void>();
export const stateOf = (id: string) => states.get(id) ?? START;
const set = (id: string, s: Partial<State>) => { states.set(id, { ...stateOf(id), ...s }); subs.forEach((f) => f()); };
const on = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const looked = new Map<string, Promise<void>>();
/** The file as it is on this device. */
export async function look(id: string): Promise<Here | null> {
  let p = looked.get(id);
  if (!p) {
    p = act<Here | undefined>('readonly', (s) => s.get(id)).catch(() => undefined).then((f) => { if (stateOf(id).is === 'looking') set(id, f ? { is: 'here', far: 1, file: f } : { is: 'away' }); });
    looked.set(id, p);
  }
  await p;
  return stateOf(id).file; // it may have come since
}

// --- from the server ----------------------------------------------------------------------------------------------------------------------
const hex = async (b: Uint8Array<ArrayBuffer>) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
/** What is newer than what we have. Of a file that we do not have, whatever there is. */
async function ask(have: Record<string, string>): Promise<Answer> {
  const r = await fetch(`${SERVER}/v1/status?${new URLSearchParams(Object.entries(have).map(([id, h]) => [id, h.slice(0, 16)]))}`, { cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`The server says ${r.status}`);
  const x = await r.json() as Answer;
  if (!Array.isArray(x.files)) throw new Error('The server says something else');
  return x;
}
async function load({ id, hash, size, url }: Fresh, far: (n: number) => void): Promise<Here> {
  const stop = new AbortController(); let wait = setTimeout(() => stop.abort(), 30_000); // so long without a single byte
  try {
    const r = await fetch(url, { /* It is kept here. The browser's own cache would hold all of it a second time. */ cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: stop.signal });
    if (!r.ok || !r.body) throw new Error(`The storage says ${r.status}`);
    const bytes = new Uint8Array(size), from = r.body.getReader(); let n = 0;
    for (let x = await from.read(); !x.done; x = await from.read()) {
      clearTimeout(wait); wait = setTimeout(() => stop.abort(), 30_000);
      if (n + x.value.length > size) { stop.abort(); throw new Error('It is longer than it should be'); }
      bytes.set(x.value, n); n += x.value.length; far(n / size);
    }
    if (n !== size || (await hex(bytes)) !== hash) throw new Error('It is not what it should be');
    return { id, hash, bytes };
  } finally { clearTimeout(wait); }
}
const keep = (f: Here) => act('readwrite', (s) => s.put(f)).catch(() => {}); // there is no room: then it is here until the app closes
const jobs = new Map<string, Promise<Here>>();
/** Books that somebody has deleted. They do not come back by themselves, only when they are opened. */
const UNWANTED = 'rattil.unwanted';
const unwanted = (): string[] => { try { const x = JSON.parse(localStorage.getItem(UNWANTED) ?? '[]') as unknown; return Array.isArray(x) ? x.filter((y) => typeof y === 'string') : []; } catch { return []; } };
const want = (id: string, yes: boolean) => { const l = unwanted(); if (l.includes(id) === yes) try { localStorage.setItem(UNWANTED, JSON.stringify(yes ? l.filter((x) => x !== id) : [...l, id])); } catch { /* no storage here */ } };
async function away(id: string) { await act('readwrite', (s) => s.delete(id)); looked.delete(id); set(id, { is: 'away', far: 0, file: null }); }
export async function drop(id: string) { want(id, false); await away(id); }
/** Brings a file that is not here yet. */
export function get(id: string): Promise<Here> {
  want(id, true);
  let p = jobs.get(id);
  if (!p) {
    p = (async () => {
      const mine = await look(id); if (mine) return mine;
      set(id, { is: 'coming', far: 0 });
      const f = (await ask({ [id]: '' })).files.find((x) => x.id === id); if (!f) throw new Error('The server does not have it');
      let last = 0; const file = await load(f, (n) => { if (n - last > 0.02) { last = n; set(id, { far: n }); } });
      await keep(file); set(id, { is: 'here', far: 1, file });
      return file;
    })();
    p.catch(() => set(id, { is: 'failed', far: 0 })).finally(() => jobs.delete(id));
    jobs.set(id, p);
  }
  return p;
}
/** A file, and what brings it. `wanted`: it is brought at once. */
export function useRemote(id: string | null, wanted = true): State & { bring: () => void } {
  const s = useSyncExternalStore(on, () => (id ? stateOf(id) : START));
  useEffect(() => { if (id) void (wanted ? get(id) : look(id)).catch(() => {}); }, [id, wanted]);
  return { ...s, bring: () => { if (id) void get(id).catch(() => {}); } };
}
/** Which of these are here. Another list whenever that changes. */
export function useHere(ids: readonly string[]): string[] {
  useEffect(() => { for (const id of ids) void look(id); }, [ids]);
  return useSyncExternalStore(on, () => ids.filter((id) => stateOf(id).is === 'here').join(' ')).split(' ').filter(Boolean);
}

// --- parts of a file, unpacked: the last ones stay in memory ---------------------------------------------------------------------------------
const MOST = 60, parts = new Map<string, Promise<unknown>>();
export function part<T>(f: Here, name: string | number): Promise<T> {
  const key = `${f.hash}/${name}`; let p = parts.get(key) as Promise<T> | undefined;
  if (p) parts.delete(key); else { p = unwrap<T>(f.bytes, String(name)); p.catch(() => parts.delete(key)); }
  parts.set(key, p); if (parts.size > MOST) parts.delete(parts.keys().next().value!);
  return p;
}

// --- once a day -----------------------------------------------------------------------------------------------------------------------------
const KEY = 'rattil.files', DAY = 86_400_000; let tried = 0;
/** They pay for what they load, or have asked for little. */
const dear = () => { const c = (navigator as { connection?: { saveData?: boolean; type?: string } }).connection; return !!c?.saveData || c?.type === 'cellular'; };
/** Whatever has changed is loaded and put beside the one that is in use. What the server has taken back is deleted. */
export async function refresh(): Promise<void> {
  const ids = [WORDS, ...HADITH], mine = (await Promise.all(ids.map(look))).filter((f) => !!f);
  // Files may have been renewed since the start: what counts is what is stored.
  const kept = await act<Here[]>('readonly', (s) => s.getAll()).catch(() => mine), { files, gone } = kept.length ? await ask(Object.fromEntries(kept.map((f) => [f.id, f.hash]))) : { files: [], gone: [] };
  for (const id of gone ?? []) if (kept.some((f) => f.id === id)) await away(id);
  for (const f of files) if (kept.some((k) => k.id === f.id)) await keep(await load(f, () => {}));
}
async function daily() {
  const now = Date.now(); let last = 0; try { last = Number(localStorage.getItem(KEY)) || 0; } catch { /* no storage here */ }
  if (navigator.onLine === false || now - tried < 600_000) return;
  tried = now;
  try {
    if (now - last > DAY || last > now) { await refresh(); try { localStorage.setItem(KEY, String(now)); } catch { /* the same */ } }
    if (dear()) return;
    // The words are small and wanted nearly everywhere. The books come by themselves only where the app was installed to stay.
    const no = unwanted();
    for (const id of native ? [WORDS, ...HADITH] : [WORDS]) if (!no.includes(id) && !(await look(id))) await get(id);
  } catch { /* the next time */ }
}
export function startRemote() {
  setTimeout(() => void daily(), 4000);
  addEventListener('online', () => void daily());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void daily(); });
  // Whatever could not come is tried again as soon as there is a connection.
  addEventListener('online', () => { for (const [id, s] of states) if (s.is === 'failed') void get(id).catch(() => {}); });
}
