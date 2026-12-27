// What somebody does in the app, written down as it happens: what they repeat, where they go wrong, whether they write an answer or
// choose one, and always at which place. It stays on this device, and nothing is sent anywhere. Nothing is made of it yet: it is there
// so that a later version can show people how they learn, also for the time before that version came.
// Kinds and their parts may be added, but what is here keeps its meaning. What was searched for, and sound, are never written down.
import { db, done, req } from './db.ts';
import { getSettings } from './store.ts';
import type { Result } from './engine/judge.ts';
import type { Rule } from './tajweed/phonetize.ts';

/** `v` is always a verse, counted from 0 through the whole Quran, and `w` one of its words, counted from 0. Times are in milliseconds, or in seconds where the name says so. */
export type Doing =
  /** The app was opened. */
  | { kind: 'start'; app: string; on: string }
  /** A page was open and in view for so long. `at` is when it was opened. */
  | { kind: 'visit'; ms: number }
  /** A verse, or some words of it, was played. `round`: for which time in a row. */
  | { kind: 'listen'; v: number; from?: number; to?: number; reciter: string; rate: number; round: number }
  /** A verse was recited and judged. A verse that is said again has another entry. */
  | Said
  /** By heart, over one or more verses in the mushaf. `again`: words they went back to. `wrong`: words left out or said otherwise, and whether they put it right themselves. Where only one letter was doubted, which one and what was heard. */
  | { kind: 'heart'; v: number; to: number; words: number; seconds: number; pace: number; again: [v: number, w: number][]; wrong: [v: number, w: number, how: 'skipped' | 'other', mended: boolean, letter?: number, heard?: string][] }
  /** Along with the mushaf, over one or more verses, and nobody was told what was wrong. The parts mean the same as in `heart`. */
  | { kind: 'along'; v: number; to: number; words: number; seconds: number; pace: number; again: [v: number, w: number][]; wrong: [v: number, w: number, how: 'skipped' | 'other', mended: boolean, letter?: number, heard?: string][] }
  /** By heart or along with the mushaf, how one of these verses was said. Only there when the tajweed is minded too, and nobody was told while they recited. */
  | Quiet
  /** By heart, they went on in another verse, which is like this one: from word `w` of `v` to word `tw` of `to`. */
  | { kind: 'strayed'; v: number; w: number; to: number; tw: number }
  /** They looked at a hidden word. */
  | { kind: 'peek'; v: number; w: number }
  /** They say that these words were right, although they had been marked as wrong. */
  | { kind: 'right'; words: [v: number, w: number][] }
  /** They say that this word was wrong, although nobody had noticed. */
  | { kind: 'wrong'; v: number; w: number }
  /** Something was asked and answered. `of`: `w:` and a word of the dictionary, `r:` and a rule of the language, `l:` and a lesson of tajweed,
   *  `s:` and a sound, `v:` and a verse. `what`: the meaning of a word, the word for a meaning in the line or among a few, the order of the
   *  meanings, a rule, or a sound. `by`: written, spoken, chosen, or only looked up and judged by themselves. `own`: it could have been written
   *  or spoken, so a choice was the easier way they took. `said`: what they wrote, or what the microphone heard. `asked`, `wanted`, `picked`: the
   *  question, the right answer and theirs, where `of` does not say it. `tries`: how often they tried. `mine`: they were told that it is wrong, and say it was right. */
  | { kind: 'ask'; of: string; v?: number; w?: number; what: 'meaning' | 'word' | 'which' | 'order' | 'rule' | 'sound'; by: 'keys' | 'voice' | 'choice' | 'look'; own?: true; said?: string; asked?: string; wanted?: string; picked?: string; right: boolean; mine?: true; tries?: number; ms: number }
  /** A line was to be said from its meaning. `wrong`: words that were not right at first. `peeks`: hidden words they looked at. */
  | { kind: 'say'; v: number; from: number; to: number; by: 'voice' | 'choice' | 'look' | 'skip'; wrong: number[]; peeks: number; ms: number }
  /** What there is about a word was opened. */
  | { kind: 'word'; v: number; w: number }
  /** A verse was found by its sound. */
  | { kind: 'found'; v: number; to: number; score: number }
  /** The bookmark of a khatmah went from verse `v` to `to`: by reading, for so many ms, or it was put there, or taken back. `id`: which khatmah. */
  | { kind: 'khatmah'; id: number; v: number; to?: number; how: 'begun' | 'read' | 'moved' | 'undone'; ms?: number }
  /** By heart, a whole verse was said, and what that came to. `cold`: neither read nor heard shortly before, and the first time that day. Only then it is proof. */
  | { kind: 'hifz'; v: number; how: 'clean' | 'doubt' | 'lost'; cold: boolean; slips: number; peeks: number }
  /** A lesson or a step was gone through to its end. */
  | { kind: 'done'; id: string };
export interface Said {
  kind: 'recite'; v: number;
  /** The words that were asked for: a long verse is recited in parts. */
  from: number; to: number;
  /** Its words were hidden. */
  heart: boolean;
  /** Listening went on by itself from verse to verse. */
  free: boolean;
  /** Only some of its words were said again, and only they are meant here. */
  some: boolean;
  /** How well it fits the verse at all, up to 1. Below 0.45 it was something else, and the rest means little. */
  fit: number; seconds: number;
  /** Seconds of one count. */
  pace: number;
  /** Words that were said more than once, and how often. */
  again: [w: number, times: number][];
  wrong: [w: number, how: 'missed' | 'changed' | 'unsaid'][];
  /** Holds that were too short or too long: counts that belong there, and counts that were heard. */
  holds: [w: number, rule: Rule, asked: number, heard: number][];
  letters: [w: number, kind: 'vowel' | 'letter' | 'nasal' | 'bounce', expected: string, heard: string][];
  /** For every rule: how often it was right, and how often it was asked for. */
  rules: Partial<Record<Rule, [number, number]>>;
}
/** `words`: those that were said, and were the right ones. The rest means the same as in `Said`. */
export interface Quiet extends Pick<Said, 'v' | 'fit' | 'pace' | 'holds' | 'letters' | 'rules'> { kind: 'tajweed'; words: number[] }
export const KINDS = ['start', 'visit', 'listen', 'recite', 'heart', 'along', 'tajweed', 'peek', 'right', 'wrong', 'ask', 'say', 'word', 'found', 'khatmah', 'hifz', 'strayed', 'done'] as const satisfies readonly Doing['kind'][];
/** `in`: the address of the page they were on, like `learn/arabic/1.2-4`. */
export type Entry = Doing & { at: number; in: string };

const tenth = (n: number) => Math.round(n * 10) / 10;
/** How these words were said, in short. `at`: the number of a word in its verse. */
const soundOf = (r: Result, ws: Result['words'], at: (w: { w: number }) => number): Pick<Said, 'fit' | 'pace' | 'holds' | 'letters'> => ({
  fit: Math.round(r.fit * 100) / 100, pace: Math.round(r.pace * 1000) / 1000,
  holds: ws.flatMap((w) => w.holds.filter((h) => h.verdict !== 'ok').map((h) => [at(w), h.rule, h.target, tenth(h.counts)] as Said['holds'][number])),
  letters: ws.flatMap((w) => w.letters.map((l) => [at(w), l.kind, l.expected, l.heard] as Said['letters'][number])),
});
/** What the judge says about a recitation, in short. `from`: the first of the words that were asked for. */
export function saidOf(r: Result, x: Pick<Said, 'v' | 'from' | 'to' | 'heart' | 'free' | 'some' | 'rules'>): Said {
  const ws = x.some ? r.words.filter((w) => w.status !== 'unsaid') : r.words, at = (w: { w: number }) => x.from + w.w;
  return {
    kind: 'recite', ...x, ...soundOf(r, ws, at), seconds: tenth(r.seconds),
    again: ws.flatMap((w) => (w.times > 1 ? [[at(w), w.times] as [number, number]] : [])),
    wrong: ws.flatMap((w) => (w.status === 'ok' ? [] : [[at(w), w.status] as Said['wrong'][number]])),
  };
}
/** The same by heart, for the words of one verse that were right. `at`: the number of a word in its verse. */
export const quietOf = (r: Result, v: number, at: (w: { w: number }) => number, rules: Said['rules']): Quiet => ({ kind: 'tajweed', v, words: r.words.map(at), ...soundOf(r, r.words, at), rules });

/** More than so many entries are not kept, and the oldest go first. That is some years. */
const MANY = 400_000;
/** What is written down together. */
const SOON = 1500;
let queue: Entry[] = [], timer: ReturnType<typeof setTimeout> | undefined, here = '';
export function jot(e: Doing, at = Date.now(), where = here) {
  if (!getSettings().journal || typeof indexedDB === 'undefined') return;
  queue.push({ at, in: where, ...e });
  timer ??= setTimeout(() => void flush(), SOON);
}
/** Writes down what is waiting. */
export async function flush(): Promise<void> {
  clearTimeout(timer); timer = undefined;
  const list = queue;
  queue = [];
  if (!list.length) return;
  try { const t = (await db()).transaction('journal', 'readwrite'), s = t.objectStore('journal'); for (const e of list) s.add(e); await done(t); } catch { /* no room, or no storage: the app works without it */ }
}
/** All entries, the oldest first. */
export async function journal(): Promise<Entry[]> {
  await flush();
  try { return await req((await db()).transaction('journal').objectStore('journal').getAll() as IDBRequest<Entry[]>); } catch { return []; }
}
/** So many entries are read at a time, from the end backwards. */
const CHUNK = 4000;
/** The entries since this moment, the oldest first. */
export async function journalSince(t: number): Promise<Entry[]> {
  await flush();
  try {
    const s = (await db()).transaction('journal').objectStore('journal'), last = await req(s.openKeyCursor(null, 'prev'));
    let out: Entry[] = [], end = last ? (last.key as number) + 1 : 0;
    while (end > 0) {
      const part = await req(s.getAll(IDBKeyRange.bound(end - CHUNK, end, false, true)) as IDBRequest<Entry[]>);
      out = part.concat(out); end -= CHUNK;
      if (!part.length || part[0].at < t) break;
    }
    return out.filter((e) => e.at >= t);
  } catch { return []; }
}
/** Another number whenever something else than new entries at the end has changed. */
let turn = 1;
/** The entries from number `from` on, for somebody who has read those before. `fresh`: they have to begin again, and this is all. */
export async function journalFrom(from: number, was: number): Promise<{ list: Entry[]; next: number; turn: number; fresh: boolean }> {
  await flush();
  const fresh = was !== turn, now = turn;
  try {
    const s = (await db()).transaction('journal').objectStore('journal'), last = await req(s.openKeyCursor(null, 'prev')), next = last ? (last.key as number) + 1 : 0, first = fresh ? 0 : from;
    return { list: next > first ? await req(s.getAll(IDBKeyRange.bound(first, next, false, true)) as IDBRequest<Entry[]>) : [], next, turn: now, fresh };
  } catch { return { list: [], next: from, turn: was, fresh: false }; }
}
/** So many of the last entries are looked at, to find what somebody does now. */
const NEW = 3000;
/** How the last verses were said, the oldest first. */
export async function lately(): Promise<(Said | Quiet)[]> {
  await flush();
  try {
    const s = (await db()).transaction('journal').objectStore('journal'), last = await req(s.openKeyCursor(null, 'prev'));
    return last ? (await req(s.getAll(IDBKeyRange.lowerBound((last.key as number) - NEW)) as IDBRequest<Entry[]>)).filter((e) => e.kind === 'recite' || e.kind === 'tajweed') : [];
  } catch { return []; }
}
/** Adds entries of a copy that are not here yet. */
export async function addEntries(list: Entry[]): Promise<void> {
  const name = (e: Entry) => `${e.at} ${JSON.stringify(e)}`, old = new Set((await journal()).map(name)), t = (await db()).transaction('journal', 'readwrite'), s = t.objectStore('journal');
  for (const e of list) if (!old.has(name(e))) s.add(e);
  await done(t);
  turn++;
}
export async function forgetJournal(): Promise<void> {
  queue = []; turn++;
  try { const t = (await db()).transaction('journal', 'readwrite'); t.objectStore('journal').clear(); await done(t); } catch { /* nothing stored */ }
}

// --- how long a page is open
/** Whoever only passes a page has not been there. */
const PASSING = 1000;
let since = 0;
function leave() {
  const ms = Date.now() - since;
  if (since && ms >= PASSING) jot({ kind: 'visit', ms }, since);
  since = 0;
}
/** Another page is open now. */
export function visit(address: string) {
  const to = address.replace(/^#\/?/, '') || 'today';
  if (to === here && since) return;
  leave();
  here = to;
  if (!document.hidden) since = Date.now();
}
/** `app`: the version of the app, `on`: what it runs on. */
export function openJournal(app: string, on: string) {
  jot({ kind: 'start', app, on });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { leave(); void flush(); } else if (!since) since = Date.now(); });
  addEventListener('pagehide', () => { leave(); void flush(); });
  // Once each time the app is opened is often enough to look whether there is too much.
  setTimeout(() => void tidy().catch(() => {}), 20_000);
}
async function tidy() {
  const s = (await db()).transaction('journal', 'readwrite').objectStore('journal'), n = await req(s.count());
  if (n <= MANY) return;
  const keys = await req(s.getAllKeys(null, n - MANY));
  s.delete(IDBKeyRange.upperBound(keys[keys.length - 1]));
}
