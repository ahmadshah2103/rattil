// Recordings that are kept so that the listening models can be taught better one day. Only when somebody switches it on, only on this
// device, and only until they delete them. They leave it when they are saved to a file, and never by themselves.
//
// To teach a model it takes the sound, which words belong to it and when each was said, whose voice it is (so that nobody is in the lesson and
// in the test), and what was really wrong. The last one only a person can say, so what they answer counts most. What else a model may want
// to know can be found out from the sound at any time. The form of the files is described in `research/data.md`.
import { between, listOf, oneOf, shaped, text, whole, yesNo } from './checked.ts';
import { db, done, req } from './db.ts';
import { place, VERSES, wordsOf } from './quran.ts';
import type { Result } from './engine/judge.ts';
import { RATE } from './engine/measure.ts';
import { moved, rest, without, type Span } from './cut.ts';
import { Shelf } from './shelf.ts';
import { getSettings, save } from './store.ts';
import type { Rec } from './review/recs.ts';
import { cutReview, forgetReviews, isAside, keyOfOwn, reviewedNow } from './review/reviews.ts';
import { DEFAULT_WAY, type Way } from './tajweed/phonetize.ts';

/** A word of verse `v`, and when it was said, in seconds of this recording. `w` is −1 for what belongs to no verse, like the basmala before a surah. `share`: how much of it was made out, up to 1. */
export type Heard = [v: number, w: number, from: number, to: number, share: number];
/** What the app thought was wrong. `by`: the letter that the second model doubted, with what it heard; the first one doubts whole words. */
export interface Doubt { v: number; w: number; t: number; kind: string; mended: boolean; letter?: number; heard?: string }
/** What they say about a word themselves. `right`: it had been marked, and was right. `wrong`: it had been marked, and rightly so. `missed`: it was wrong, and had not been marked. */
export interface Answer { v: number; w: number; is: 'right' | 'wrong' | 'missed' }
export interface Sample {
  /** When it was made. */
  id: number;
  kind: 'heart' | 'recite' | 'along';
  /** Which models listened. */
  ears: string;
  way: Way; pace: number; seconds: number;
  words: Heard[]; doubts: Doubt[]; answers: Answer[];
  /** Whether they find that a verse was judged rightly, when they were asked. */
  fair?: boolean;
}
const number = between(-1e9, 1e9), verse = whole(0, VERSES - 1), at = whole(-1, 1000);
const shelf = new Shelf<Sample>('samples', shaped<Sample>({
  id: between(0, 8.64e15), kind: oneOf('heart', 'recite', 'along'), ears: text, way: shaped<Way>(Object.fromEntries(Object.keys(DEFAULT_WAY).map((k) => [k, (x: unknown) => x as never])) as never), pace: number, seconds: number,
  words: listOf((x) => (Array.isArray(x) && x.length === 5 && x.every((n) => typeof n === 'number') ? (x as Heard) : undefined)),
  doubts: listOf(shaped<Doubt>({ v: verse, w: at, t: number, kind: text, mended: yesNo, letter: whole(0, 1000), heard: text }, ['letter', 'heard'])),
  answers: listOf(shaped<Answer>({ v: verse, w: at, is: oneOf('right', 'wrong', 'missed') })), fair: yesNo,
}, ['fair']));
export const loadSamples = () => shelf.load();
export const useSamples = () => shelf.use();
export const allSamples = () => shelf.all().sort((a, b) => a.id - b.id);
export const EARS = 'tajweed-v2-int7, decide-int7';

/** One hour of sound, in bytes. */
export const HOUR = 3600 * RATE * 2;
const store = async (mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest | void) => { const t = (await db()).transaction('sounds', mode), r = f(t.objectStore('sounds')); const x = r && (await req(r)); if (mode === 'readwrite') await done(t); return x as unknown; };
let last = 0;
/** Keeps a recording. Gives back its number, or 0 when it is too short to be of use or there is no room. */
export async function keepSample(x: Omit<Sample, 'id' | 'seconds' | 'ears' | 'answers'>, pcm: Int16Array): Promise<number> {
  if (pcm.length < RATE || !x.words.length) return 0;
  const id = (last = Math.max(last + 1, Date.now())), s: Sample = { ...x, id, ears: EARS, answers: [], seconds: Math.round((pcm.length / RATE) * 100) / 100 };
  // A phone that is nearly full must not lose what its owner has reached.
  const e = await navigator.storage?.estimate?.().catch(() => null);
  if (e?.quota && e.quota - (e.usage ?? 0) < pcm.byteLength + SPARE) return 0;
  try { await store('readwrite', (st) => void st.put(pcm.slice(), id)); } catch { return 0; }
  await shelf.put([s]);
  await tidy();
  return id;
}
const SPARE = 200e6;
/** When there are more hours than they want to keep, the oldest go first, and those that somebody has said something about go last. One that
 *  was reviewed (review/reviews.ts) never goes by itself, or the work on it would be lost. When nobody can tell which these are, all stay. */
async function tidy() {
  let much = shelf.all().reduce((n, x) => n + x.seconds, 0) - getSettings().hours * 3600;
  if (much <= 0) return;
  const gone: number[] = [], reviewed = await reviewedNow().catch(() => null);
  if (!reviewed) return;
  for (const x of allSamples().filter((x) => !reviewed.has(keyOfOwn(x.id))).sort((a, b) => +(a.answers.length > 0 || a.fair !== undefined) - +(b.answers.length > 0 || b.fair !== undefined) || a.id - b.id)) { if (much <= 0) break; gone.push(x.id); much -= x.seconds; }
  await shelf.put([], gone);
  await store('readwrite', (st) => { for (const id of gone) st.delete(id); }).catch(() => {});
}
export const tidySamples = tidy;
const change = (id: number, f: (x: Sample) => Sample) => { const x = shelf.get(id); if (x) void shelf.put([f(x)]); };
/** The recitation is over: only now it is certain what was doubted. `t`: seconds since it began, of which this recording has a part. */
export const doubted = (id: number, doubts: Doubt[]) => change(id, (x) => ({ ...x, doubts }));
/** They say something about a word. It is about the last time they said it. */
export function answer(v: number, w: number, is: Answer['is'], now = Date.now()) {
  const has = (x: { v: number; w: number }) => x.v === v && x.w === w, x = allSamples().reverse().find((x) => now - x.id < DAY && x.kind !== 'recite' && (x.doubts.some(has) || x.words.some((y) => y[0] === v && y[1] === w)));
  if (x) change(x.id, (o) => ({ ...o, answers: [...o.answers.filter((a) => !has(a)), { v, w, is }] }));
}
const DAY = 86_400_000;
export const judged = (id: number, fair: boolean) => change(id, (x) => ({ ...x, fair }));
/** A verse as it was judged on its own page. `from`: the first of its words that were asked for. */
export const verseSample = (v: number, from: number, r: Result, way: Way): Parameters<typeof keepSample>[0] => ({
  kind: 'recite', way, pace: r.pace, words: r.words.filter((w) => w.times > 0 && w.t0 >= 0).map((w) => [v, from + w.w, w.t0, Math.min(w.t1, r.seconds), 1]),
  doubts: r.words.flatMap((w) => {
    const at = { v, w: from + w.w, t: Math.max(0, w.t0), mended: false };
    return [...(w.status === 'ok' ? [] : [{ ...at, kind: w.status }]), ...w.letters.map((l) => ({ ...at, kind: l.kind, letter: l.c, heard: l.heard })), ...w.holds.filter((h) => h.verdict !== 'ok').map((h) => ({ ...at, t: h.t0, kind: `${h.rule} ${h.verdict}`, letter: h.c }))];
  }),
});
/** The sound of a recording. */
export const soundOf = async (id: number) => ((await store('readonly', (st) => st.get(id)).catch(() => undefined)) as Int16Array | undefined) ?? null;
/** A recording without these stretches, and without what was known about them. */
export function shorter(x: Sample, gone: Span[]): Sample {
  // A word goes when its middle does.
  const words = x.words.flatMap(([v, w, a, b, share]): Heard[] => { const mid = moved((a + b) / 2, gone); return mid === null ? [] : [[v, w, moved(a, gone) ?? mid, moved(b, gone) ?? mid, share]]; }), here = (y: { v: number; w: number }) => words.some((z) => z[0] === y.v && z[1] === y.w);
  return { ...x, words, doubts: x.doubts.flatMap((d) => { const t = moved(d.t, gone); return t === null ? [] : [{ ...d, t }]; }), answers: x.answers.filter(here), seconds: short(rest(x.seconds, gone)) };
}
/** Takes recordings away. What was said about them in a review is up to who asks for this. */
export async function dropSamples(ids: number[]) { await store('readwrite', (st) => { for (const id of ids) st.delete(id); }).catch(() => {}); await shelf.put([], ids); }
/** Takes stretches out of a recording, and the whole of it away when no word is left. What was said about it in a review goes along. */
export async function cutSample(id: number, gone: Span[]) {
  const x = shelf.get(id), pcm = x && (await soundOf(id));
  if (!x) return;
  const less = pcm && without(pcm, gone), y = shorter(x, gone);
  if (!less || less.length < RATE / 2 || !y.words.some((w) => w[1] >= 0)) { await dropSamples([id]); if (!isAside(keyOfOwn(id))) await forgetReviews([keyOfOwn(id)]).catch(() => {}); return; }
  await store('readwrite', (st) => void st.put(less, id));
  await shelf.put([y]);
  await cutReview(keyOfOwn(id), x.doubts, gone);
}
export async function forgetSamples() { const keys = allSamples().map((x) => keyOfOwn(x.id)); await shelf.clear(); await store('readwrite', (st) => void st.clear()).catch(() => {}); await forgetReviews(keys).catch(() => {}); }

// --- as files
/** Files of this size are still easy to move, and to open. */
export const PART = 1.5 * HOUR;
/** A number that says that two recordings are of the same device, and nothing else. */
export function who() { let { voice } = getSettings(); if (!voice) save({ voice: (voice = Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => x.toString(16).padStart(2, '0')).join('')) }); return voice; }
/** What goes into which file. What somebody has set aside is in none. */
export function parts(): Sample[][] {
  const out: Sample[][] = [];
  let n = Infinity;
  for (const x of allSamples().filter((x) => !isAside(keyOfOwn(x.id)))) { const b = x.seconds * RATE * 2; if (n + b > PART) { out.push([]); n = 0; } out[out.length - 1].push(x); n += b; }
  return out;
}
const plain = (v: number) => { const { s, a } = place(v); return [s, a] as const; };
const short = (n: number) => Math.round(n * 100) / 100;
/** One recording as it is written into a file: verses by surah and number, words counted from 1, and each with its text. */
export function described(x: Sample, voice: string) {
  const word = (v: number, w: number) => { const [surah, ayah] = plain(v); return { surah, ayah, word: w + 1, ...(w >= 0 ? { text: wordsOf(v)[w]?.text } : {}) }; };
  return {
    id: x.id, made: new Date(x.id).toISOString(), voice, kind: x.kind, models: x.ears, way: x.way, count_seconds: Math.round(x.pace * 1000) / 1000, seconds: x.seconds, rate: RATE,
    words: x.words.map(([v, w, from, to, share]) => ({ ...word(v, w), from: short(from), to: short(to), share })),
    doubted: x.doubts.map(({ v, w, t, kind, mended, letter, heard }) => ({ ...word(v, w), at: t, kind, mended, ...(letter === undefined ? {} : { letter: letter + 1, heard }) })),
    answers: x.answers.map(({ v, w, is }) => ({ ...word(v, w), is })), ...(x.fair === undefined ? {} : { judged_rightly: x.fair }),
  };
}
export const ABOUT = `Recitations of the Quran, kept with Rattil by the person who recited them, to teach listening models.

For every recording there are two files with the same number: the sound (WAV, 16 kHz, one voice) and what is known about it (JSON).

voice        the same for all recordings of one device: never put one voice into both training and test
way          how long the holds are in the reading that was chosen, in counts; count_seconds: how long one count takes them
words        what was recited, in order, and when, in seconds; word 0 belongs to no verse (what is said before one); share: how much of it was made out
doubted      what the app thought was wrong: a word that was skipped or other, or one letter of it with what was heard; mended: they put it right
answers      what the person said about a word: "right" (it had been marked, and was right), "wrong" (it had been marked, and rightly so),
             "missed" (it was wrong, and had not been marked)
judged_rightly  whether they found that a verse was judged rightly
reviews      what people said who listened to it later, each by themselves. This counts more than all of the above:
  by, seat     who, as they call themselves, and a number of their device
  complete     true: they went through all of it, and every word without a mark was right. Otherwise nothing is known about those words
  app_marks    what they say about "doubted", by its place there (from 1): app_was "right" (it was a mistake), "wrong" (it was none) or "unsure"
  marks        mistakes that they marked themselves: word, letter (from 1), kind, said (what was heard), from and to (seconds), note;
               instead_of: the place in "doubted" of a mark that this one puts right
  blind        they did not know what the app thinks. first: what they had marked before they saw it

Words that nobody has said anything about are not proof that all was right.

recitations.jsonl  whether whole recitations were even, a line for each: "even", or what was not ("holds", "pace", "both"), or "unsure".
             This is about consistency and style. Never use it as a label for a single sound
set-aside.jsonl    recordings that must not be used, by voice and id: "sound" (nothing can be told from it) or "purpose" (recited wrong on
             purpose). They are not in these files. If you have one from elsewhere, delete it
`;
/** One of the files, ready to be saved. */
export async function samplesFile(list: Sample[]): Promise<Blob> {
  const { pack } = await import('./review/files.ts');
  return (await pack(list.map((s): Rec => ({ key: keyOfOwn(s.id), mine: true, voice: who(), s })), true)).file;
}
