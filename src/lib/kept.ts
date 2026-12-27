// What has been downloaded to this device: recitations, surah by surah, and books of tafsir. Whatever somebody saves stays until they delete
// it. What they have only heard goes after a week, because EveryAyah and Quran Foundation, to whom it belongs, allow no longer than that
// (https://api-docs.quran.foundation/legal/developer-terms/). A download goes on while the reader is on another page.
import { useEffect, useSyncExternalStore } from 'react';
import { audioUrl, reciterOf, timings } from './reciters.ts';
import { forget, keep, keptOf, packedOf, type Shelf } from './books.ts';
import { AUDIO_CACHE, HEARD, stamped } from './native.ts';
import { Q, startOf } from './quran.ts';

const has = () => typeof self !== 'undefined' && 'caches' in self;

// --- what is on its way ---------------------------------------------------------------------------------------------------------------------
/** `n` of `of` files have come. `waits`: others come first. */
export interface Job { n: number; of: number; is: 'waits' | 'busy' | 'failed' }
type Work = (on: (n: number) => void, signal: AbortSignal) => Promise<void>;
const jobs = new Map<string, Job>(), works = new Map<string, Work>(), subs = new Set<() => void>();
let turn = 0, busy: { key: string; stop: AbortController } | null = null;
const changed = () => { turn++; subs.forEach((f) => f()); };
const on = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const jobOf = (key: string) => jobs.get(key);
const put = (key: string, j: Partial<Job>) => { const was = jobs.get(key); if (was) { jobs.set(key, { ...was, ...j }); changed(); } };
function add(key: string, of: number, work: Work) {
  if (jobs.get(key)?.is === 'busy' || jobs.get(key)?.is === 'waits') return;
  jobs.delete(key); jobs.set(key, { n: 0, of, is: 'waits' }); works.set(key, work); changed();
  void next();
}
async function next() {
  if (busy) return;
  const key = [...jobs].find(([, j]) => j.is === 'waits')?.[0];
  if (!key) return;
  const stop = new AbortController(); busy = { key, stop }; put(key, { is: 'busy' });
  try {
    await works.get(key)!((n) => { if (!stop.signal.aborted) put(key, { n }); }, stop.signal);
    if (!stop.signal.aborted) { jobs.delete(key); works.delete(key); }
  } catch {
    // Without a connection, or without room, the others would not come either. Only the one that stopped says so.
    if (!stop.signal.aborted) for (const [k, j] of jobs) if (k === key) jobs.set(k, { ...j, is: 'failed' }); else if (j.is === 'waits') { jobs.delete(k); works.delete(k); }
  }
  busy = null; changed(); void next();
}
/** Whoever stops a download keeps what has come so far, for a week. */
export function stop(...keys: string[]) { for (const key of keys) { jobs.delete(key); works.delete(key); if (busy?.key === key) busy.stop.abort(); } changed(); }

// --- recitations ----------------------------------------------------------------------------------------------------------------------------
/** The surahs that somebody has saved, of each reciter. */
const SAVED = 'rattil.saved', WEEK = 7 * 86_400_000, HALF_A_DAY = 43_200_000;
type Saved = Record<string, number[]>;
let saved: Saved | null = null;
/** Null before anything was ever saved in this way. */
function read(): Saved | null {
  if (saved) return saved;
  try {
    const x = JSON.parse(localStorage.getItem(SAVED) ?? 'null') as unknown;
    if (x && typeof x === 'object' && !Array.isArray(x)) saved = Object.fromEntries(Object.entries(x).map(([r, l]) => [r, Array.isArray(l) ? l.filter((s) => Number.isInteger(s) && s >= 1 && s <= 114) as number[] : []]));
  } catch { /* nothing is saved then */ }
  return saved;
}
function write(x: Saved) { saved = Object.fromEntries(Object.entries(x).filter(([, l]) => l.length)); try { localStorage.setItem(SAVED, JSON.stringify(saved)); } catch { /* no storage here */ } }
export const isSaved = (reciter: string, surah: number) => !!read()?.[reciter]?.includes(surah);
export const savedOf = (reciter: string) => read()?.[reciter] ?? [];
const mark = (reciter: string, surah: number, yes: boolean) => { const x = read() ?? {}, l = (x[reciter] ?? []).filter((s) => s !== surah); write({ ...x, [reciter]: yes ? [...l, surah].sort((a, b) => a - b) : l }); };

export const keyOf = (reciter: string, surah: number) => `${reciter}/${surah}`;
export function saveSurah(reciter: string, surah: number) {
  const { ayahs } = Q.surahs[surah - 1], from = startOf[surah - 1];
  void navigator.storage?.persist?.().catch(() => false); // so that the system does not clear it away when room is short
  add(keyOf(reciter, surah), ayahs, async (step, signal) => {
    const c = await caches.open(AUDIO_CACHE); let i = 0, n = 0;
    const one = async () => {
      while (i < ayahs && !signal.aborted) {
        const url = audioUrl(reciter, from + i++);
        if (!(await c.match(url))) { const r = await fetch(url, { mode: 'cors', signal }); if (!r.ok) throw new Error(String(r.status)); await c.put(url, stamped(r)); }
        step(++n);
      }
    };
    await Promise.all([one(), one(), one()]);
    if (!signal.aborted) { mark(reciter, surah, true); await count(); }
  });
}
export async function dropSurahs(reciter: string, surahs: number[]) {
  stop(...surahs.map((s) => keyOf(reciter, s)));
  const c = await caches.open(AUDIO_CACHE);
  for (const s of surahs) { mark(reciter, s, false); for (let a = 0; a < Q.surahs[s - 1].ayahs; a++) await c.delete(audioUrl(reciter, startOf[s - 1] + a)); }
  await count();
}

/** What is here of a reciter: bytes of each saved surah. */
export interface Voice { id: string; surahs: Map<number, number>; bytes: number }
/** `heard`: verses that were only heard, and will go. */
interface Here { voices: Map<string, Voice>; heard: { n: number; bytes: number } }
let here: Here | null = null;
const FILE = /\/data\/([^/]+)\/(\d{3})(\d{3})\.mp3$/;
export async function count(): Promise<Here> {
  const all: Here = { voices: new Map(), heard: { n: 0, bytes: 0 } };
  if (has()) {
    const c = await caches.open(AUDIO_CACHE), [keys, answers] = await Promise.all([c.keys(), c.matchAll()]);
    keys.forEach((k, i) => {
      const m = FILE.exec(k.url), size = Number(answers[i]?.headers.get('content-length')) || 0; if (!m) return;
      if (!isSaved(m[1], +m[2])) { all.heard.n++; all.heard.bytes += size; return; }
      const v = all.voices.get(m[1]) ?? { id: m[1], surahs: new Map<number, number>(), bytes: 0 }; all.voices.set(m[1], v);
      v.surahs.set(+m[2], (v.surahs.get(+m[2]) ?? 0) + size); v.bytes += size;
    });
  }
  here = all; changed();
  return all;
}
/** Deletes what was heard more than a week ago. It comes twice a day, so it takes what would be too old before the next time. */
export async function tidy(now = Date.now()): Promise<void> {
  if (!has()) return;
  const c = await caches.open(AUDIO_CACHE), keys = await c.keys();
  if (!read()) {
    // Before this, nothing told what was saved from what was heard. A surah that is here to its last verse was most likely saved.
    const n = new Map<string, number>(), x: Saved = {};
    for (const k of keys) { const m = FILE.exec(k.url); if (m) n.set(`${m[1]}/${+m[2]}`, (n.get(`${m[1]}/${+m[2]}`) ?? 0) + 1); }
    for (const [k, l] of n) { const [r, s] = k.split('/'); if (l === Q.surahs[+s - 1]?.ayahs) (x[r] ??= []).push(+s); }
    write(x);
  }
  for (const k of keys) {
    const m = FILE.exec(k.url); if (m && isSaved(m[1], +m[2])) continue;
    const r = await c.match(k), at = Number(r?.headers.get(HEARD));
    if (!r) continue;
    if (!at || at > now) await c.put(k, stamped(r, now)); else if (now - at > WEEK - HALF_A_DAY) await c.delete(k);
  }
  if (here) await count();
}
export async function dropHeard() {
  const c = await caches.open(AUDIO_CACHE);
  for (const k of await c.keys()) { const m = FILE.exec(k.url); if (!m || !isSaved(m[1], +m[2])) await c.delete(k); }
  await count();
}
export function startKept() {
  let last = 0;
  const go = () => { if (Date.now() - last > HALF_A_DAY) { last = Date.now(); void tidy().catch(() => { last = 0; }); } };
  setTimeout(go, 6000); setInterval(go, 3_600_000);
}

/** How many bytes a surah takes, about: from how long it is recited, or null where that is not known. */
const sizes = new Map<string, number[] | null>();
export function useSizes(reciter: string): number[] | null {
  useEffect(() => {
    if (sizes.has(reciter) || !reciterOf(reciter).timed) return;
    const kbps = Number(/_(\d+)kbps/.exec(reciter)?.[1]);
    void timings(reciter).then((t) => { sizes.set(reciter, Q.surahs.map((s, k) => { let n = 0; for (let a = 0; a < s.ayahs; a++) n += (t(startOf[k] + a).at(-1)?.[3] ?? 0) + 0.5; return n * kbps * 125; })); changed(); }, () => {});
  }, [reciter]);
  useSyncExternalStore(on, () => turn);
  return sizes.get(reciter) ?? null;
}

// --- books of tafsir: only the page in a browser has to load them, the apps bring them along ---------------------------------------------------
const books = new Map<string, number>();
export const bookKey = (id: string) => `book/${id}`;
/** How many of its files are here. */
export const filesHere = (id: string) => books.get(id) ?? 0;
export async function countBook(s: Shelf, id: string) { const n = await keptOf(s, id); if (n !== books.get(id)) { books.set(id, n); changed(); } }
export function saveBook(s: Shelf, id: string) {
  const { files } = packedOf(s, id);
  add(bookKey(id), files, async (step, signal) => { const n = await keep(s, id, step, signal); books.set(id, n); if (!signal.aborted && n < files) throw new Error('Some are missing'); });
}
export async function dropBook(id: string) { stop(bookKey(id)); await forget(id); books.set(id, 0); changed(); }

/** Null until it is known. Whoever uses it is drawn anew with every step of a download. */
export function useVoices(): Here | null {
  useEffect(() => { void count().catch(() => {}); }, []);
  useSyncExternalStore(on, () => turn);
  return here;
}
export const useJobs = () => useSyncExternalStore(on, () => turn);
