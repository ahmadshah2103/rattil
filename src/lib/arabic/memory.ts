// What was learned of the Arabic language, and when it comes back. `w:` and a key of the dictionary is a word, `r:` and a name a rule,
// `v:` and a number a verse that was read and understood without help. Everything stays in this browser.
import { useSyncExternalStore } from 'react';
import { db, done, req, roomy, tell, whenTold } from '../db.ts';
import { between, listOf, shaped, text, whole } from '../checked.ts';
import { dayOf } from '../store.ts';
import { after, chance, daysBetween, type Grade, type Trace } from './fsrs.ts';

export interface Kept extends Trace { id: string }
let all = new Map<string, Kept>(), turn = 0;
const subs = new Set<() => void>();
const changed = () => { turn++; subs.forEach((f) => f()); };
const watch = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** Another number whenever something was learned. */
export const useMemory = () => useSyncExternalStore(watch, () => turn);
export async function loadMemory() {
  try { all = new Map(keptFrom(await req((await db()).transaction('memory').objectStore('memory').getAll())).map((k) => [k.id, k])); changed(); } catch { /* no storage: it lasts until the page closes */ }
}
whenTold('memory', () => void loadMemory());
const time = between(0, Infinity);
/** What fits, of what was stored or comes from a copy. A file has no word for “never”, and says null. */
export const keptFrom = (x: unknown): Kept[] => listOf(shaped<Kept>({ id: text, s: time, d: time, last: time, due: (x) => (x === null ? Infinity : time(x)), n: whole(0, 1e6), lost: whole(0, 1e6) }))(x) ?? [];
export const allKept = () => [...all.values()];
/** Takes over what a copy knows better: what was learned there later than here. */
export async function addKept(list: Kept[]) { const news = list.filter((k) => !((all.get(k.id)?.last ?? -1) >= k.last)); for (const k of news) all.set(k.id, k); if (news.length) await write(news); }
async function write(list: Kept[], gone: string[] = []) {
  changed();
  try { const t = (await db()).transaction('memory', 'readwrite'), m = t.objectStore('memory'); for (const k of list) m.put(k); for (const id of gone) m.delete(id); await done(t); roomy(true); tell('memory'); } catch { roomy(false); }
}
export const traceOf = (id: string) => all.get(id);
export const knows = (key: string) => all.has(`w:${key}`);
export const knowsRule = (id: string) => all.has(`r:${id}`);
export const hasRead = (v: number) => all.has(`v:${v}`);
export const wordsKnown = () => { let n = 0; for (const id of all.keys()) if (id[0] === 'w') n++; return n; };
/** Writes down how it went. What is met for the first time begins here. */
export function answer(id: string, g: Grade, now = Date.now()) { const k: Kept = { ...after(all.get(id) ?? null, g, now), id }; all.set(id, k); void write([k]); }
/** Words that somebody knew before. */
export function knewAll(keys: string[], now = Date.now()) { const list = keys.filter((k) => !knows(k)).map((k): Kept => ({ ...after(null, 4, now), id: `w:${k}` })); for (const k of list) all.set(k.id, k); void write(list); }
/** Brings back what was dropped by mistake. */
export function keep(k: Kept) { all.set(k.id, k); void write([k]); }
export function drop(ids: string[]) { for (const id of ids) all.delete(id); void write([], ids); }
export function readVerse(v: number, now = Date.now()) { const k: Kept = { id: `v:${v}`, s: 0, d: 0, last: now, due: Infinity, n: 1, lost: 0 }; all.set(k.id, k); void write([k]); }
export async function forgetArabic() { all = new Map(); changed(); try { const t = (await db()).transaction('memory', 'readwrite'); t.objectStore('memory').clear(); await done(t); tell('memory'); } catch { /* nothing stored */ } }

/** What is due today, first what is most likely to be forgotten. */
export function due(now = Date.now()): Kept[] {
  const today = dayOf(now), risk = (k: Kept) => chance(k.s, daysBetween(k.last, now));
  return [...all.values()].filter((k) => k.due <= today).sort((a, b) => risk(a) - risk(b));
}
/** The next day on which something comes back, and how much it is. */
export function nextDue(now = Date.now()): { day: number; n: number } | null {
  const today = dayOf(now);
  let day = Infinity, n = 0;
  for (const k of all.values()) if (k.due > today && k.due <= day) { if (k.due < day) { day = k.due; n = 0; } n++; }
  return Number.isFinite(day) ? { day, n } : null;
}
/** For tests. */
export const setMemory = (list: Kept[]) => { all = new Map(list.map((k) => [k.id, k])); changed(); };
