// A khatmah: the Quran read from its beginning to its end. Each one has a bookmark, like the ribbon in a printed mushaf, and several can go
// on side by side. The bookmark is a verse, so it stays right in another print. It moves on when a page has been open long enough to be
// read and is then turned, or when the reader puts it somewhere. Looking something up elsewhere never moves it.
import { between, listOf, oneOf, orNull, shaped, text, whole } from './checked.ts';
import { jot } from './journal.ts';
import { PAGES } from './print.ts';
import { firstOf, lastOf, pageOf, Q, VERSES } from './quran.ts';
import { Shelf } from './shelf.ts';
import { dayOf } from './store.ts';
import { daysBetween } from './arabic/fsrs.ts';

/** So many pages every day, or finished on a day (its midnight). */
export type Goal = { pages: number } | { until: number };
export interface Khatmah {
  /** When it was begun, in ms. */
  id: number;
  name: string;
  /** The next verse to be read. After the last one, it is finished. */
  at: number;
  goal: Goal | null;
  /** What was set for the day on which was read last: from one verse up to before another. It stays the same all day. */
  today: { day: number; from: number; to: number };
  /** The last steps of the bookmark, for the way back: when, and where it was before. */
  log: { t: number; from: number; how: 'read' | 'moved' }[];
  /** When it was finished, or 0. */
  done: number;
}
const time = between(0, 8.64e15), verse = whole(0, VERSES);
const shelf = new Shelf<Khatmah>('khatmah', shaped<Khatmah>({
  id: time, name: text, at: verse, goal: orNull((x) => shaped<{ pages: number }>({ pages: whole(1, PAGES) })(x) ?? shaped<{ until: number }>({ until: time })(x)),
  today: shaped<Khatmah['today']>({ day: time, from: verse, to: verse }), log: listOf(shaped<Khatmah['log'][number]>({ t: time, from: verse, how: oneOf('read', 'moved') })), done: time,
}));
export const loadKhatmahs = () => shelf.load();
export const khatmahsFrom = (x: unknown) => shelf.from(x);
export const addKhatmahs = (list: Khatmah[]) => shelf.add(list, (x, here) => lastRead(x) > lastRead(here));
export const forgetKhatmahs = () => shelf.clear();
export const khatmahOf = (id: number) => shelf.get(id);
const lastRead = (k: Khatmah) => Math.max(k.id, k.done, k.log.at(-1)?.t ?? 0);
/** Those that go on, the one that was read last first, and then those that are finished. */
export const allKhatmahs = () => shelf.all().sort((a, b) => +!!a.done - +!!b.done || lastRead(b) - lastRead(a));
export function useKhatmahs(): Khatmah[] { shelf.use(); return allKhatmahs(); }

/** The page of the bookmark. */
export const pageAt = (k: Khatmah) => pageOf(Math.min(k.at, VERSES - 1));
/** Pages that are still to be read, the one with the bookmark among them. */
export const pagesLeft = (at: number) => (at >= VERSES ? 0 : PAGES - pageOf(at) + 1);
/** So many pages a day it takes. 0: nothing was set. */
export function perDay(goal: Goal | null, at: number, now = Date.now()): number {
  if (!goal || at >= VERSES) return 0;
  return 'pages' in goal ? Math.min(goal.pages, pagesLeft(at)) : Math.ceil(pagesLeft(at) / (dayOf(goal.until) < dayOf(now) ? 1 : daysBetween(now, goal.until) + 1));
}
/** The day on which it is finished that way. */
export function lastDay(goal: Goal, at: number, now = Date.now()): number {
  const d = new Date(dayOf(now));
  d.setDate(d.getDate() + Math.ceil(pagesLeft(at) / perDay(goal, at, now)) - 1);
  return d.getTime();
}
const portion = (goal: Goal | null, at: number, now: number): Khatmah['today'] => { const n = perDay(goal, at, now); return { day: dayOf(now), from: at, to: n ? lastOf(Math.min(PAGES, pageOf(at) + n - 1)) + 1 : at }; };
/** What is set for today. */
export const todayOf = (k: Khatmah, now = Date.now()) => (k.today.day === dayOf(now) ? k.today : portion(k.goal, k.at, now));
/** Pages that are left for today, and how many there were. Without a goal there are none. */
export function leftToday(k: Khatmah, now = Date.now()): { left: number; of: number } {
  const { from, to } = todayOf(k, now), pages = (a: number, b: number) => (b > a ? pageOf(b - 1) - pageOf(a) + 1 : 0);
  return { left: pages(k.at, to), of: pages(from, to) };
}

const change = (k: Khatmah) => { void shelf.put([k]); return k; };
export function begin(name: string, page: number, goal: Goal | null, now = Date.now()): Khatmah {
  const at = firstOf(page), k = change({ id: now, name: name.trim(), at, goal, today: portion(goal, at, now), log: [], done: 0 });
  jot({ kind: 'khatmah', id: k.id, v: at, how: 'begun' });
  return k;
}
/** Only the steps that anybody would take back are kept. */
const STEPS = 60;
/** Everything before verse `to` has been read. `ms`: how long those pages were open. */
export function readTo(id: number, to: number, how: 'read' | 'moved', ms = 0, now = Date.now()) {
  const k = shelf.get(id);
  if (!k || to === k.at) return;
  jot({ kind: 'khatmah', id, v: k.at, to, how, ms: Math.round(ms) });
  change({ ...k, at: to, today: todayOf(k, now), log: [...k.log, { t: now, from: k.at, how }].slice(-STEPS), done: to >= VERSES ? now : 0 });
}
/** The last step is taken back. */
export function undo(id: number) {
  const k = shelf.get(id), last = k?.log.at(-1);
  if (!k || !last) return;
  jot({ kind: 'khatmah', id, v: k.at, to: last.from, how: 'undone' });
  change({ ...k, at: last.from, log: k.log.slice(0, -1), done: 0 });
}
/** Another name, or another goal, which counts from now on. */
export function set(id: number, x: { name?: string; goal?: Goal | null }, now = Date.now()) {
  const k = shelf.get(id);
  if (k) change({ ...k, ...x, ...(x.goal !== undefined && { today: portion(x.goal, k.at, now) }) });
}
export const remove = (id: number) => { void shelf.put([], [id]); };

/** Letters that nobody reads faster in a second. A page of the mushaf has more than 500. */
const FAST = 30;
let letters: Uint16Array | null = null;
/** So long it takes at the least to read the verses [from, to), in ms. */
export function takes(from: number, to: number): number {
  letters ??= Uint16Array.from(Q.text, (t) => t.match(/[\u0621-\u064A\u0671]/g)?.length ?? 0);
  let n = 0;
  for (let v = from; v < to; v++) n += letters[v];
  return (1000 * n) / FAST;
}
