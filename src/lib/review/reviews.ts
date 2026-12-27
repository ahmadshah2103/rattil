// What people say about recordings that were kept for training (samples.ts), once they have listened to them: which marks of the app are
// right, and what it had missed. Recordings that came in a file from another device are here as well, apart from those of this one.
//
//  - A mark of the app is never changed. What a person says stands beside it, with who said it and when.
//  - Several people can review one recording. Each has an opinion of their own, and none takes the place of another.
//  - Words without a mark are right only when somebody said that everything else is (`done`).
//
// All of it is in a store of its own, like the copies in before.ts: the store of the app (db.ts) does not know about it, stays in the
// state it is in, and is opened by a version of the app without this page just as well.
import { useSyncExternalStore } from 'react';
import { moved, type Span } from '../cut.ts';
import { done, req } from '../db.ts';
import type { Doubt, Sample } from '../samples.ts';
import { groupOf, nameOfMark } from './kinds.ts';

/** A mistake, as a person marks it. `kind`: see kinds.ts. `said`: the letter or vowel that was heard instead, '' for none. `from`, `to`: seconds of the recording. */
export interface Mark { v: number; w: number; kind: string; letter?: number; said?: string; note?: string; from: number; to: number }
/** `id`: tells apart those of one person. `blind`: made before they saw what the app thinks. `instead`: a mark of the app that this one puts right (`nameOfMark`). */
export interface Own extends Mark { id: number; at: number; blind: boolean; instead?: string }
/** What a person says about one mark of the app, `of`. `from`, `to`: the moment, when they corrected it. */
export interface Verdict { of: string; app: 'right' | 'wrong' | 'unsure'; at: number; blind: boolean; from?: number; to?: number }
/** `sound`: nothing can be told from it. `purpose`: it was recited wrong on purpose. Such recitation is not collected and not used. */
export type Aside = 'sound' | 'purpose';
export interface Opinion {
  /** The name or the initials that they typed. */
  name: string;
  /** A number that says that two reviews were made on the same device, and nothing else. Two people may have the same initials. */
  seat: string;
  /** When they last changed something. */
  at: number;
  verdicts: Verdict[]; marks: Own[];
  /** What they had marked before they saw the marks of the app, where those were hidden at first. */
  first?: { at: number; marks: Mark[] };
  /** Since when everything else is right. */
  done?: number;
  aside?: Aside;
}
export interface Review { key: string; by: Opinion[] }
/** A recording from a file. `voice`: whose it is, by the number of their device. */
export interface Guest { key: string; voice: string; added: number; s: Sample }
/** Whether a whole recitation was even. This is never mixed with the marks on single sounds. `of`: its recordings, in order. */
export interface Even { key: string; of: string[]; name: string; seat: string; at: number; answer: 'even' | 'holds' | 'pace' | 'both' | 'unsure'; note?: string; blind: boolean }

/** The recordings of this device have their number after this. The others have the number of their device there. */
export const OWN = 'own';
export const keyOfOwn = (id: number) => `${OWN}/${id}`;
export const isSame = (a: Pick<Opinion, 'name' | 'seat'>, b: Pick<Opinion, 'name' | 'seat'>) => a.name === b.name && a.seat === b.seat;
/** Whether there is anything in it. Who takes back all that they said has said nothing. */
export const says = (o: Opinion) => o.verdicts.length > 0 || o.marks.length > 0 || !!o.first || o.done !== undefined || o.aside !== undefined;

// --- the store
type Place = 'reviews' | 'evens' | 'guests' | 'sounds';
/** Each made the store what it is in the version of its number. Like those in steps.ts, one that was published stays as it is. */
const BUILDS: ((d: IDBDatabase) => void)[] = [
  (d) => { for (const x of ['reviews', 'evens', 'guests']) d.createObjectStore(x, { keyPath: 'key' }); d.createObjectStore('sounds'); },
];
const NAME = 'rattil-review';
let open: Promise<IDBDatabase> | null = null;
const db = () => (open ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open(NAME, BUILDS.length);
  r.onupgradeneeded = (e) => BUILDS.slice(e.oldVersion).forEach((f) => f(r.result));
  r.onsuccess = () => { const d = r.result; d.onversionchange = () => { d.close(); open = null; }; d.onclose = () => { open = null; }; ok(d); };
  r.onerror = () => no(r.error);
}).catch((e: unknown) => { open = null; throw e; }));
async function inside<T>(places: Place[], mode: IDBTransactionMode, f: (at: (p: Place) => IDBObjectStore) => Promise<T> | T): Promise<T> {
  const t = (await db()).transaction(places, mode), over = mode === 'readwrite' ? done(t) : null;
  over?.catch(() => {}); // it is waited for below, unless `f` fails first
  try { const x = await f((p) => t.objectStore(p)); await over; return x; } catch (e) { try { t.abort(); } catch { /* it is over already */ } throw e; }
}
const get = <T>(s: IDBObjectStore, key: string) => req(s.get(key) as IDBRequest<T | undefined>), all = <T>(s: IDBObjectStore) => req(s.getAll() as IDBRequest<T[]>);

const reviews = new Map<string, Review>(), guests = new Map<string, Guest>(), evens = new Map<string, Even>();
let turn = 0;
const subs = new Set<() => void>(), changed = () => { turn++; subs.forEach((f) => f()); };
/** Another number whenever something has changed. */
export const useReviews = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => turn);
// What one tab writes, the others read again.
const line = typeof window === 'undefined' || typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(NAME);
line?.addEventListener('message', () => void loadReviews().catch(() => {}));
const told = () => { changed(); line?.postMessage(''); };

/** Reads everything but the sound. It fails when that is not possible: then nobody may act as if there were no reviews. */
export async function loadReviews(): Promise<void> {
  const [r, g, e] = await inside(['reviews', 'guests', 'evens'], 'readonly', (at) => Promise.all([all<Review>(at('reviews')), all<Guest>(at('guests')), all<Even>(at('evens'))]));
  for (const [m, list] of [[reviews, r], [guests, g], [evens, e]] as [Map<string, unknown>, { key: string }[]][]) { m.clear(); for (const x of list) m.set(x.key, x); }
  changed();
}
export const reviewOf = (key: string): Opinion[] => reviews.get(key)?.by ?? [];
export const isReviewed = (key: string) => reviewOf(key).some(says);
/** Somebody said that it is of no use, or must not be used. */
export const isAside = (key: string) => reviewOf(key).some((o) => o.aside);
export const allReviews = () => [...reviews.values()];
export const allGuests = () => [...guests.values()];
export const allEvens = () => [...evens.values()];
/** The recordings that somebody has reviewed, as they are in the store at this moment, also when another tab wrote them. */
export const reviewedNow = async () => new Set((await inside(['reviews'], 'readonly', (at) => all<Review>(at('reviews')))).filter((r) => r.by.some(says)).map((r) => r.key));

/** Changes one entry. It is read and written at one time, so what another tab has just written is not lost. */
async function change<T extends { key: string }>(place: 'reviews' | 'evens', m: Map<string, T>, key: string, f: (x: T | undefined) => T | null): Promise<void> {
  const now = await inside([place], 'readwrite', async (at) => { const x = f(await get<T>(at(place), key)); if (x) at(place).put(x); else at(place).delete(key); return x; });
  if (now) m.set(key, now); else m.delete(key);
  told();
}
export type Who = Pick<Opinion, 'name' | 'seat'>;
const nothing = (who: Who): Opinion => ({ name: who.name, seat: who.seat, at: 0, verdicts: [], marks: [] });
/** What one person said about a recording. */
export const opinionOf = (key: string, who: Who) => reviewOf(key).find((o) => isSame(o, who)) ?? nothing(who);
/** They say something more, or something else. It fails when it could not be written down. */
export const say = (key: string, who: Who, f: (o: Opinion) => Opinion, now = Date.now()) => change('reviews', reviews, key, (r) => {
  const by = r?.by ?? [], was = by.find((o) => isSame(o, who)), o = { ...f(was ?? nothing(who)), name: who.name, seat: who.seat, at: Math.max(now, (was?.at ?? 0) + 1) };
  return { key, by: was ? by.map((x) => (x === was ? o : x)) : [...by, o] };
});
export const evenKey = (of: string[], who: Who) => `${who.seat}/${who.name}|${of.join(' ')}`;
export const evenOf = (of: string[], who: Who) => evens.get(evenKey(of, who));
/** `answer`: null takes it back. */
export const sayEven = (of: string[], who: Who, answer: Even['answer'] | null, blind: boolean, note?: string, now = Date.now()) => {
  const key = evenKey(of, who);
  return change('evens', evens, key, (x) => (answer ? { key, of, name: who.name, seat: who.seat, at: Math.max(now, (x?.at ?? 0) + 1), answer, blind: x ? x.blind && blind : blind, ...(note ? { note } : {}) } : null));
};

// --- what a person does
export const judgeMark = (of: string, app: Verdict['app'] | null, now = Date.now(), moment?: { from: number; to: number }) => (o: Opinion): Opinion => {
  const rest = o.verdicts.filter((x) => x.of !== of), was = o.verdicts.find((x) => x.of === of);
  return { ...o, verdicts: app ? [...rest, { of, app, at: now, blind: false, ...(moment ?? (was?.from !== undefined ? { from: was.from, to: was.to } : {})) }] : rest };
};
/** Adds a mark of their own, or changes the one with this number. One that takes the place of a mark of the app says that the app was wrong there. */
export const putMark = (m: Mark, blind: boolean, now = Date.now(), id?: number, instead?: string) => (o: Opinion): Opinion => {
  const was = o.marks.find((x) => x.id === id), n: Own = { ...m, id: was?.id ?? Math.max(now, ...o.marks.map((x) => x.id + 1)), at: now, blind: was ? was.blind && blind : blind, ...((instead ??= was?.instead) ? { instead } : {}) };
  const next = { ...o, marks: was ? o.marks.map((x) => (x === was ? n : x)) : [...o.marks, n] };
  return instead && !was ? judgeMark(instead, 'wrong', now)(next) : next;
};
export const dropMark = (id: number) => (o: Opinion): Opinion => ({ ...o, marks: o.marks.filter((x) => x.id !== id) });
/** Whether a person marked the same thing as the app. */
const agrees = (d: Doubt, m: Mark) => d.v === m.v && d.w === m.w && groupOf(d.kind) === groupOf(m.kind) && (d.letter === undefined || m.letter === undefined || d.letter === m.letter);
/** They have listened without knowing what the app thinks, and now they see it. Where both marked the same, the app was right, and nobody had told them. */
export const uncover = (doubts: Doubt[], now = Date.now()) => (o: Opinion): Opinion => {
  if (o.first) return o;
  const marks: Mark[] = o.marks.map(({ id: _, at: __, blind: ___, instead: ____, ...m }) => m), verdicts = [...o.verdicts], left = [...o.marks];
  for (const d of doubts) {
    const k = left.findIndex((m) => agrees(d, m)), m = left[k];
    if (!m) continue;
    verdicts.push({ of: nameOfMark(d), app: 'right', at: now, blind: true, from: m.from, to: m.to });
    // The same mark need not be there twice, unless they said more than the app.
    if (m.note || (m.said !== undefined && m.said !== d.heard)) left[k] = { ...m, instead: nameOfMark(d) }; else left.splice(k, 1);
  }
  return { ...o, verdicts, marks: left, first: { at: now, marks } };
};
/** Marks of the app that they have not said anything about. What belongs to no word cannot be judged. */
export const unjudged = (doubts: Doubt[], o: Pick<Opinion, 'verdicts'>) => doubts.filter((d) => d.w >= 0 && !o.verdicts.some((x) => x.of === nameOfMark(d)));
/** Everything that has no mark is right. This is not true as long as nobody has said what the marks of the app are worth. */
export const finish = (doubts: Doubt[], now = Date.now()) => (o: Opinion): Opinion => (unjudged(doubts, o).length ? o : { ...o, done: now });
export const reopen = (o: Opinion): Opinion => { const { done: _, aside: __, ...rest } = o; return rest; };
export const setAside = (aside: Aside) => (o: Opinion): Opinion => { const { done: _, ...rest } = o; return { ...rest, aside }; };

/** Puts together what people here said with what comes from elsewhere. Of what one person said, the last counts. */
export function joined(here: Opinion[], come: Opinion[]): { by: Opinion[]; news: number; older: number } {
  const by = [...here];
  let news = 0, older = 0;
  for (const o of come) { const k = by.findIndex((x) => isSame(x, o)); if (k < 0) by.push(o); else if (o.at > by[k].at) by[k] = o; else { if (o.at < by[k].at) older++; continue; } news++; }
  return { by, news, older };
}
export async function mergeReview(key: string, come: Opinion[]): Promise<{ news: number; older: number }> {
  let x = joined([], []);
  if (come.length) await change('reviews', reviews, key, (r) => { x = joined(r?.by ?? [], come); return { key, by: x.by }; });
  return x;
}
/** Gives back whether it was new. */
export async function mergeEven(e: Even): Promise<boolean> { let news = false; await change('evens', evens, e.key, (x) => { news = !x || e.at > x.at; return news ? e : x!; }); return news; }

// --- recordings from elsewhere
export const guestSound = (key: string) => inside(['sounds'], 'readonly', (at) => get<Int16Array>(at('sounds'), key));
/** A recording, its sound and what was said about it: all of it, or nothing. */
export async function addGuest(g: Guest, pcm: Int16Array, come: Opinion[]): Promise<number> {
  const { review, news } = await inside(['guests', 'sounds', 'reviews'], 'readwrite', async (at) => {
    const was = await get<Review>(at('reviews'), g.key), x = joined(was?.by ?? [], come);
    at('guests').put(g); at('sounds').put(pcm, g.key);
    if (come.length) at('reviews').put({ key: g.key, by: x.by });
    return { review: come.length ? { key: g.key, by: x.by } : null, news: x.news };
  });
  guests.set(g.key, g); if (review) reviews.set(g.key, review);
  told();
  return news;
}
/** Takes recordings from elsewhere away. That one was set aside stays known, so that it does not come back with the next file. */
export async function dropGuests(keys: string[]): Promise<void> {
  await inside(['guests', 'sounds'], 'readwrite', (at) => { for (const k of keys) { at('guests').delete(k); at('sounds').delete(k); } });
  for (const k of keys) guests.delete(k);
  await forgetReviews(keys.filter((k) => !isAside(k)));
  told();
}
/** What a person said about a recording, once these stretches are taken out of it. `doubts`: the marks of the app, as they were before. */
export function shifted(o: Opinion, doubts: Doubt[], gone: Span[]): Opinion {
  // The name of a mark of the app says when it was, so it gets a new one.
  const name = new Map(doubts.flatMap((d) => { const t = moved(d.t, gone); return t === null ? [] : [[nameOfMark(d), nameOfMark({ ...d, t })]]; }));
  /** Its beginning and its end, or null when its middle is gone. */
  const at = (x: { from: number; to: number }) => { const mid = moved((x.from + x.to) / 2, gone); return mid === null ? null : { from: moved(x.from, gone) ?? mid, to: moved(x.to, gone) ?? mid }; };
  const marks = <T extends Mark>(l: T[]) => l.flatMap((m) => { const y = at(m); return y ? [{ ...m, ...y }] : []; });
  return {
    ...o, verdicts: o.verdicts.flatMap((x) => { const of = name.get(x.of), { from, to, ...rest } = x, y = from !== undefined && to !== undefined ? at({ from, to }) : null; return of ? [{ ...rest, of, ...y }] : []; }),
    marks: marks(o.marks).map(({ instead, ...m }) => ({ ...m, ...(instead && name.has(instead) ? { instead: name.get(instead) } : {}) })), ...(o.first ? { first: { ...o.first, marks: marks(o.first.marks) } } : {}),
  };
}
export const cutReview = async (key: string, doubts: Doubt[], gone: Span[]): Promise<void> => { if (reviews.has(key)) await change('reviews', reviews, key, (r) => r ? { key, by: r.by.map((o) => shifted(o, doubts, gone)) } : null); };
/** For recordings that are gone. */
export async function forgetReviews(keys: string[]): Promise<void> {
  if (!keys.length) return;
  await inside(['reviews'], 'readwrite', (at) => { for (const k of keys) at('reviews').delete(k); });
  for (const k of keys) reviews.delete(k);
  told();
}
/** All reviews, all recordings from elsewhere, and who reviewed. */
export async function forgetReviewing(): Promise<void> {
  try { localStorage.removeItem(HERE); } catch { /* no storage */ }
  me = null;
  try { await inside(['reviews', 'evens', 'guests', 'sounds'], 'readwrite', (at) => { for (const p of ['reviews', 'evens', 'guests', 'sounds'] as const) at(p).clear(); }); } catch { /* nothing stored */ }
  reviews.clear(); guests.clear(); evens.clear();
  told();
}

// --- who reviews
const HERE = 'rattil.review';
interface Me extends Who { /** The page was opened on this device, so Settings leads there. */ shown: boolean }
let me: Me | null = null;
export function reviewer(): Me {
  if (me) return me;
  let x: Partial<Me> | null = null;
  try { x = JSON.parse(localStorage.getItem(HERE) ?? 'null') as Partial<Me> | null; } catch { /* no storage, or damaged */ }
  const seat = typeof x?.seat === 'string' && /^[0-9a-f]{12}$/.test(x.seat) ? x.seat : '';
  return (me = { name: typeof x?.name === 'string' ? x.name.slice(0, LONGEST_NAME) : '', seat, shown: x?.shown === true });
}
export const LONGEST_NAME = 40;
export function setReviewer(p: Partial<Pick<Me, 'name' | 'shown'>>) {
  const was = reviewer(), seat = was.seat || Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => x.toString(16).padStart(2, '0')).join('');
  me = { ...was, ...p, seat };
  me.name = me.name.trim().slice(0, LONGEST_NAME);
  try { localStorage.setItem(HERE, JSON.stringify(me)); } catch { /* it lasts until the page closes */ }
  changed();
}
