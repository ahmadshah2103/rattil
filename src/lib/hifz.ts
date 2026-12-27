// What is known by heart, verse by verse. Reciting is practice most of the time, and practice is no proof: right after reading a page
// anybody can say it. So a verse counts only when all of it was said with its words hidden, the first time that day, and when it was
// neither open nor heard shortly before. One that is right on three separate days, some of them apart, is memorized. After that it comes
// back at growing distances, like the words of the Arabic course, and one that was lost falls a step.
import { between, shaped, whole, yesNo } from './checked.ts';
import { jot } from './journal.ts';
import { firstOf, lastOf, pageOf, place, Q, startOf, VERSES, wordsOf } from './quran.ts';
import { Shelf } from './shelf.ts';
import { dayOf } from './store.ts';
import { after, chance, daysBetween, type Trace } from './arabic/fsrs.ts';

/** `clean`: every word was right and none was looked at. `doubt`: one word was wrong. `lost`: more, or some were looked at. */
export type How = 'clean' | 'doubt' | 'lost';
interface State extends Trace {
  /** On so many days it was clean since it was last lost, and the longest distance between two of them, in days. */
  run: number; far: number;
  /** When it was clean last, or 0. */
  clean: number;
}
/** `id`: the verse. `told`: they said that they know it, and it has not been recited since. */
export interface Known extends State { id: number; told: boolean; /** What it was before today, so that the last word on it can be changed. */ was: State | null }
const time = between(0, 8.64e15), count = whole(0, 1e6);
const state = { s: between(0, 1e6), d: between(0, 10), last: time, due: time, n: count, lost: count, run: count, far: count, clean: time };
const shelf = new Shelf<Known>('hifz', shaped<Known>({ ...state, id: whole(0, VERSES - 1), told: yesNo, was: (x) => (x === null ? null : shaped<State>(state)(x)) }));
export const loadHifz = () => shelf.load();
export const useHifz = () => shelf.use();
export const allKnown = () => shelf.all();
export const knownFrom = (x: unknown) => shelf.from(x);
export const addKnown = (list: Known[]) => shelf.add(list, (x, here) => x.last > here.last);
export const forgetHifz = () => { open.clear(); return shelf.clear(); };

/** How far a verse has come. `told`: only by their word. */
export type Stage = 'none' | 'told' | 'learning' | 'recalled' | 'memorized';
/** Clean on so many days, and some of them so many days apart. */
const DAYS = 3, APART = 3;
export const stageOf = (k: Known | undefined): Stage => (!k ? 'none' : k.told ? 'told' : k.run >= DAYS && k.far >= APART ? 'memorized' : k.run ? 'recalled' : 'learning');
export const stage = (v: number) => stageOf(shelf.get(v));
export const knownOf = (v: number) => shelf.get(v);

// --- what was open or heard shortly before is still in the ear
/** Whoever only passes a page has not read it. And after so long, it takes more than the ear. */
export const GLANCE = 10_000;
const EAR = 30 * 60_000;
const open = new Map<number, number>();
/** The verses [a, b] were there to be read or heard, until now. */
export function exposed(a: number, b: number, now = Date.now()) { for (let v = a; v <= b; v++) open.set(v, now); }
/** Whether it was said by heart today, and counted. */
export const isTried = (v: number, now = Date.now()) => { const k = shelf.get(v); return !!k && !k.told && dayOf(k.last) === dayOf(now); };
export const isCold = (v: number, now = Date.now()) => now - (open.get(v) ?? -Infinity) > EAR;

/** What a verse came to. In a long one, one word in forty more may be wrong. */
export const howOf = (slips: number, peeks: number, words: number): How => (peeks || slips > 1 + Math.floor(words / 40) ? 'lost' : slips ? 'doubt' : 'clean');
function next(k: State | null, how: How, now: number): State {
  const t = after(k, how === 'clean' ? 3 : how === 'doubt' ? 2 : 1, now), { run = 0, far = 0, clean = 0 } = k ?? {};
  if (how === 'doubt') return { ...t, run, far, clean };
  if (how === 'lost') return { ...t, run: run >= DAYS && far >= APART ? 1 : 0, far: 0, clean };
  return { ...t, run: run + 1, far: run && clean ? Math.max(far, daysBetween(clean, now)) : 0, clean: now };
}
const bare = ({ s, d, last, due, n, lost, run, far, clean }: State): State => ({ s, d, last, due, n, lost, run, far, clean });
export interface Tried { v: number; slips: number; peeks: number }
/**
 * Verses that were said by heart from their first word to their last. Gives back which of them counted, and what they came to. `since`: when
 * the recitation began. The others were practice, and so is all of it when it was `helped`: the first word of each verse stood there.
 */
export function prove(list: Tried[], since: number, now = Date.now(), helped = false): Map<number, How> {
  const out = new Map<number, How>(), put: Known[] = [];
  for (const { v, slips, peeks } of list) {
    const old = shelf.get(v), how = howOf(slips, peeks, wordsOf(v).length), cold = !helped && isCold(v, since) && !isTried(v, now);
    jot({ kind: 'hifz', v, how, cold, slips, peeks }, now);
    if (!cold) continue;
    const was = old ? bare(old) : null;
    put.push({ ...next(was, how, now), id: v, told: false, was });
    out.set(v, how);
  }
  if (put.length) void shelf.put(put);
  return out;
}
/** It came to something else after all: a word that was marked had been right, or one that was not had been wrong. Only on the same day. */
export function amend({ v, slips, peeks }: Tried, now = Date.now()) {
  const k = shelf.get(v);
  if (k && !k.told && dayOf(k.last) === dayOf(now)) void shelf.put([{ ...next(k.was, howOf(slips, peeks, wordsOf(v).length), k.last), id: v, told: false, was: k.was }]);
}

/** Pages a day that are gone over, of what they only said they know. */
const TOLD = 3;
/** They know these verses already. Each comes back once within the next weeks, and until then only their word stands for it. */
export function tell(verses: number[], now = Date.now()) {
  const news = verses.filter((v) => !shelf.get(v)), pages = [...new Set(allKnown().filter((k) => k.told).map((k) => pageOf(k.id)))], put: Known[] = [];
  const order = [...new Set(news.map(pageOf))].filter((p) => !pages.includes(p)), today = new Date(dayOf(now));
  for (const v of news) {
    const d = new Date(today), at = order.indexOf(pageOf(v));
    d.setDate(d.getDate() + 1 + Math.floor((at < 0 ? 0 : pages.length + at) / TOLD));
    put.push({ ...after(null, 4, now), due: d.getTime(), n: 0, run: 0, far: 0, clean: 0, id: v, told: true, was: null });
  }
  if (put.length) void shelf.put(put);
}
/** They do not know them after all. What was recited stays. */
export function untell(verses: number[]) { const gone = verses.filter((v) => shelf.get(v)?.told); if (gone.length) void shelf.put([], gone); }

// --- what there is to do
/** The words were hidden from the first verse on, and neighbours are recited together. */
export interface Passage { from: number; to: number; words: number }
/** What is due today, in passages. The first is the one with the word that is most likely to be lost. */
export function due(now = Date.now()): Passage[] {
  const today = dayOf(now), list = allKnown().filter((k) => k.due <= today).sort((a, b) => a.id - b.id), out: (Passage & { risk: number })[] = [];
  for (const k of list) {
    const risk = chance(k.s, daysBetween(k.last, now)), last = out.at(-1), words = wordsOf(k.id).length;
    if (last && k.id - last.to <= 2 && place(k.id).s === place(last.to).s) { last.to = k.id; last.words += words; last.risk = Math.min(last.risk, risk); } else out.push({ from: k.id, to: k.id, words, risk });
  }
  return out.sort((a, b) => a.risk - b.risk).map(({ from, to, words }) => ({ from, to, words }));
}
/** The next day on which something is due, or 0. */
export function nextDue(now = Date.now()): number { const today = dayOf(now); return allKnown().reduce((m, k) => (k.due > today && (!m || k.due < m) ? k.due : m), 0); }

/**
 * The verse to learn next: the one after those they recited last. At the end of a surah it goes on with the one after it, or with the one before
 * it for somebody who learns from the end of the Quran on, as many do. Null when nothing is known yet, or everything.
 */
export function upNext(): number | null {
  const mine = allKnown(), said = mine.filter((k) => !k.told), from = (said.length ? said : mine).reduce<Known | null>((a, b) => (!a || b.last > a.last || (b.last === a.last && b.id > a.id) ? b : a), null);
  if (!from) return null;
  const none = (v: number) => stage(v) === 'none';
  let { s } = place(from.id), v = from.id, way = 0;
  for (let k = 0; k < 114; k++) {
    for (const end = startOf[s - 1] + Q.surahs[s - 1].ayahs; v < end; v++) if (none(v)) return v;
    if (!way) way = s === 114 || (!none(startOf[s]) && s > 1) ? -1 : 1;
    s += way;
    if (s < 1 || s > 114) break;
    v = startOf[s - 1];
  }
  const v0 = Array.from({ length: VERSES }, (_, x) => x).find(none);
  return v0 ?? null;
}

/** How far a page has come: as far as the verse on it that has come least. `begun`: some of it is there. */
export type PageStage = 'none' | 'begun' | 'told' | 'recalled' | 'memorized';
export function pageStage(p: number): PageStage {
  const all = new Set<Stage>();
  for (let v = firstOf(p), end = lastOf(p); v <= end; v++) all.add(stage(v));
  return all.size === 1 && all.has('none') ? 'none' : all.has('none') || all.has('learning') ? 'begun' : all.has('told') ? 'told' : all.has('recalled') ? 'recalled' : 'memorized';
}
/** The page has a verse on it that is due. */
export function pageDue(p: number, now = Date.now()) { const today = dayOf(now); for (let v = firstOf(p), end = lastOf(p); v <= end; v++) if ((shelf.get(v)?.due ?? Infinity) <= today) return true; return false; }
/** Verses, and words, of each kind. */
export function sums(): Record<Exclude<Stage, 'none'>, { verses: number; words: number }> {
  const out = { told: { verses: 0, words: 0 }, learning: { verses: 0, words: 0 }, recalled: { verses: 0, words: 0 }, memorized: { verses: 0, words: 0 } };
  for (const k of allKnown()) { const x = out[stageOf(k) as Exclude<Stage, 'none'>]; x.verses++; x.words += wordsOf(k.id).length; }
  return out;
}

// --- one passage after the other
/** What is gone through: what is due, places from anywhere, or those where something goes wrong. */
export type Round = 'due' | 'test' | 'weak';
let round: { is: Round; left: number[]; gone: Set<number> } = { is: 'due', left: [], gone: new Set() };
/** `left`: the verses of the round, when it is one that somebody has put together. */
export function beginRound(is: Round, left: number[] = []) { round = { is, left, gone: new Set() }; }
/** The verse with which it goes on after the passage that began with `from`. */
export function nextUp(from: number): number | null {
  round.gone.add(from);
  if (round.is === 'due') return due().find((x) => ![...round.gone].some((v) => v >= x.from && v <= x.to))?.from ?? null;
  if (round.is === 'weak') return round.left.find((v) => !round.gone.has(v)) ?? null;
  if (round.left[0] === undefined || round.gone.has(round.left[0])) { const v = trial(); round.left = v === null ? [] : [v]; }
  return round.left[0] === undefined || round.gone.has(round.left[0]) ? null : round.left[0];
}

// --- a test, as a teacher gives one: from anywhere in what is known
let turns: Map<string, number> | null = null;
/** The last three words of a verse with those that come before it, which may lead on to more than one place. */
const lead = (v: number) => Q.text[v].split(' ').slice(-2).join(' ').replace(/[\u06D6-\u06ED]/g, '');
/** A verse to go on from. Where the words before it also stand elsewhere, with something else after them, it is easy to go astray: such places come up more often. */
export function trial(random = Math.random): number | null {
  const all = allKnown().filter((k) => stageOf(k) !== 'learning' && place(k.id).a > 1 && firstOf(pageOf(k.id)) !== k.id).map((k) => k.id);
  if (!all.length) { const first = allKnown().find((k) => stageOf(k) !== 'learning'); return first ? first.id : null; }
  if (!turns) { turns = new Map(); for (let v = 0; v < VERSES; v++) { const x = lead(v); turns.set(x, (turns.get(x) ?? 0) + 1); } }
  const weight = all.map((v): number => (turns!.get(lead(v - 1))! > 1 ? 3 : 1)), sum = weight.reduce((a, b) => a + b);
  let x = random() * sum;
  return all[Math.max(0, weight.findIndex((w) => (x -= w) < 0))];
}
