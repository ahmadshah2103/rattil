// The Quran's text, structure and word data, as the pages use them. Verses are numbered 0–6235 throughout.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { part, useRemote, WORDS } from './remote.ts';
import { getSettings } from './store.ts';
import { splitBasmala, words, type Word } from './tajweed/text.ts';
import { read, type Reading, type Way } from './tajweed/phonetize.ts';

export interface Surah { ar: string; name: string; en: string; place: 'Makkah' | 'Madinah'; order: number; ayahs: number }
/** The prints of the Madinah mushaf that are here, by their year: the latest one, and the first. */
export type Edition = '1441' | '1405';
/** `page`: the first verse of every page. `lines`: how much stands on each line. `signs`: where it has other signs for stopping than the text. `bows`: over which words of a prostration it draws a line. */
interface Print { page: number[]; lines: string[]; signs: [verse: number, word: number, signs: string][]; bows: [verse: number, first: number, last: number][] }
interface Data { surahs: Surah[]; text: string[]; hyph: string[]; prints: Record<Edition, Print>; juz: number[]; rub: number[]; sajdah: number[]; /** Verses that are recited in parts, and the last word of each part but the last. */ cuts: number[][] }

export let Q: Data;
export let startOf: number[] = [];
/** The print that the reader chose. */
export const edition = (): Edition => getSettings().edition;
let stops = new Map<Edition, Map<number, [word: number, signs: string][]>>(), cuts = new Map<number, number[]>();
const parts = new Map<number, [number, number][]>();

const get = async <T,>(path: string): Promise<T> => {
  const r = await fetch(new URL(path, document.baseURI.split('#')[0]));
  if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`);
  return r.json() as Promise<T>;
};

export function setQuran(data: Data) {
  Q = data;
  let n = 0;
  startOf = Q.surahs.map((s) => { const a = n; n += s.ayahs; return a; });
  stops = new Map((Object.keys(Q.prints) as Edition[]).map((e) => {
    const m = new Map<number, [number, string][]>();
    for (const [v, w, t] of Q.prints[e].signs) { const x = m.get(v); if (x) x.push([w, t]); else m.set(v, [[w, t]]); }
    return [e, m];
  }));
  cuts = new Map(Q.cuts.map(([v, ...ends]) => [v, ends]));
}
export const loadQuran = async () => setQuran(await get<Data>('data/quran.json'));

export const VERSES = 6236;
/** Verse index from surah and verse numbers (both from 1). */
export const idx = (s: number, a: number) => startOf[s - 1] + a - 1;
export function place(i: number): { s: number; a: number; surah: Surah } {
  let lo = 0, hi = 113;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (startOf[m] <= i) lo = m; else hi = m - 1; }
  return { s: lo + 1, a: i - startOf[lo] + 1, surah: Q.surahs[lo] };
}
export const ref = (i: number) => { const p = place(i); return `${p.s}:${p.a}`; };
/** Where a verse is recited, or a part of a long one. */
export const link = (i: number, part = 0) => `#/recite/${ref(i).replace(':', '/')}${part ? `/${part + 1}` : ''}`;
/** Name and number of a verse. A name with a hyphen stays on one line. */
export const nameOf = (i: number) => place(i).surah.name.replace('-', '-\u2060');
export const title = (i: number) => `${nameOf(i)} ${ref(i)}`;

/** The verse as the text has it, without the basmala that opens a surah. */
const textOf = (i: number) => { const p = place(i); return splitBasmala(p.s, p.a, Q.text[i]).text; };
/** The basmala that opens a surah. The prints write the same one everywhere, while the text joins two of them to the verse before. */
export const basmalaOf = (s: number) => (s === 1 || s === 9 ? '' : Q.text[0]);

/** What depends on the print is kept for each of them. */
const inPrint = (i: number) => (edition() === '1441' ? i : i + VERSES);
const wordCache = new Map<number, Word[]>();
/** The words of a verse, with the signs for stopping that the print has. */
export function wordsOf(i: number): Word[] {
  const key = inPrint(i);
  let w = wordCache.get(key);
  if (!w) {
    w = words(textOf(i));
    if (i + 1 < Q.text.length) w[w.length - 1].next = textOf(i + 1).replace(/^\u06DE\s*/, '');
    for (const [k, t] of stops.get(edition())!.get(i) ?? []) w[k].pause = t;
    wordCache.set(key, w); if (wordCache.size > 1500) wordCache.delete(wordCache.keys().next().value!);
  }
  return w;
}
export const hyphensOf = (i: number): (number[] | undefined)[] => Q.hyph[i].split(',').map((x) => (x ? x.split('.').map(Number) : undefined));

const readCache = new Map<string, Reading>();
/** The verse read in one breath. */
export function readingOf(i: number, way: Way): Reading {
  const k = `${i}/${way.munfasil}${way.muttasil}${way.arid}`;
  let r = readCache.get(k);
  if (!r) { r = read(wordsOf(i), { way, hyphens: hyphensOf(i) }); readCache.set(k, r); if (readCache.size > 800) readCache.delete(readCache.keys().next().value!); }
  return r;
}

/** Long verses are recited in parts, each a phrase of about a breath (scripts/build-cuts.ts): the first and the last word of every part. */
export function pieces(i: number): [from: number, to: number][] {
  let out = parts.get(i);
  if (!out) { const ends = [...(cuts.get(i) ?? []), wordsOf(i).length - 1]; parts.set(i, out = ends.map((e, k) => [k ? ends[k - 1] + 1 : 0, e])); }
  return out;
}

/** Into how many parts it is cut, without looking at its words. */
export const partsOf = (i: number) => (cuts.get(i)?.length ?? 0) + 1;
/** Roughly how many words a verse has, or a part of it. A long list asks this of every verse there is, so its text is not taken apart for it. */
export function roughly(i: number, part?: number): number {
  const t = Q.text[i], ends = cuts.get(i);
  let n = 1;
  for (let k = t.indexOf(' '); k >= 0; k = t.indexOf(' ', k + 1)) { const c = t.charCodeAt(k + 1); if (c < 0x6d6 || c > 0x6ed) n++; } // a sign that stands by itself is no word
  return part === undefined || !ends ? n : Math.max(1, (ends[part] ?? n - 1) - (part ? ends[part - 1] : -1));
}

/** The pages of the print: the first verse of one, the last, how much stands on its lines, and the page of a verse. */
export const firstOf = (page: number) => Q.prints[edition()].page[page - 1];
export const lastOf = (page: number) => (Q.prints[edition()].page[page] ?? VERSES) - 1;
/** Whether the print draws a line over this word, because it speaks of prostrating. */
export const bows = (v: number, w: number) => Q.prints[edition()].bows.some(([at, a, b]) => at === v && w >= a && w <= b);
export const linesOf = (page: number) => Q.prints[edition()].lines[page - 1];
export const pageOf = (i: number) => { const at = Q.prints[edition()].page; let p = 0; while (p + 1 < at.length && at[p + 1] <= i) p++; return p + 1; };
export const juzOf = (i: number) => { let p = 0; while (p + 1 < Q.juz.length && Q.juz[p + 1] <= i) p++; return p + 1; };
export const PARTS = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'];
/** A juz has two hizb, and each of them has four quarters. So there are 240 places like that, and no page has two of them. `part`: which part of the juz is over there, empty where a juz begins. */
export interface Eighth { verse: number; juz: number; part: string }
export const eighthOf = (k: number): Eighth => ({ verse: Q.rub[k], juz: (k >> 3) + 1, part: PARTS[k % 8] });
/** The one that begins with this verse, or on this page. */
export const eighthAt = (v: number) => { const k = Q.rub.indexOf(v); return k < 0 ? null : eighthOf(k); };
export const eighthOn = (page: number) => { const a = firstOf(page), b = lastOf(page), k = Q.rub.findIndex((v) => v >= a); return k >= 0 && Q.rub[k] <= b ? eighthOf(k) : null; };
export const nameOfEighth = (x: Eighth) => (x.part ? `${x.part} of juz ${x.juz}` : `Juz ${x.juz}`);

// --- loaded when first needed
export const TRANSLATIONS = [
  { id: 'sahih', name: 'Saheeh International' },
  { id: 'pickthall', name: 'Pickthall' },
  { id: 'itani', name: 'Talal Itani' },
] as const;
export type TranslationId = (typeof TRANSLATIONS)[number]['id'];

const jobs = new Map<string, Promise<unknown>>(), done = new Map<string, unknown>();
function lazy<T>(path: string): Promise<T> {
  let j = jobs.get(path);
  if (!j) { j = get<T>(path).then((x) => { done.set(path, x); return x; }); j.catch(() => jobs.delete(path)); jobs.set(path, j); }
  return j as Promise<T>;
}
// What did not come. It is asked for again when the connection is back, or when the reader wants it.
const lost = new Set<string>(), heard = new Set<() => void>(); let turn = 0;
const tell = () => { for (const f of [...heard]) f(); }, hear = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
const askAgain = () => { if (lost.size) { lost.clear(); turn++; tell(); } };
if (typeof window !== 'undefined') addEventListener('online', askAgain);
/** `null` as long as nothing of these is missing, or else what asks for it again. */
export const useMissing = (...paths: string[]) => (useSyncExternalStore(hear, () => paths.some((p) => lost.has(p))) ? askAgain : null);
export function useLazy<T>(path: string | null): T | null {
  const [v, set] = useState<T | null>(() => (path ? (done.get(path) as T) ?? null : null)), n = useSyncExternalStore(hear, () => turn);
  useEffect(() => {
    let live = true;
    if (path) lazy<T>(path).then((x) => { if (lost.delete(path)) tell(); if (live) set(x); }, () => { if (live) { lost.add(path); tell(); } });
    return () => { live = false; };
  }, [path, n]);
  return v;
}
export const useTranslation = (id: TranslationId) => useLazy<string[]>(`data/tr/${id}.json`);
/** The Quran word for word in English, a line for each verse, from the server (remote.ts). `said`: what single words say where the translation has one phrase for some of them, by verse and word. */
export interface English { words: string[]; said: Record<string, string> }
export let english: English | null = null;
export const setEnglish = (e: English) => (english = e);
const meaning = (i: number, w: number) => english?.words[i].split('|')[w] ?? '';
/** What each word means, as soon as it is `wanted`. */
export function useGloss(wanted = true) {
  const { file } = useRemote(wanted ? WORDS : null), [, came] = useState(false);
  useEffect(() => { let on = true; if (file && !english) void part<English>(file, 'en').then((e) => { setEnglish(e); if (on) came(true); }); return () => { on = false; }; }, [file]);
  return wanted && english ? meaning : null;
}

/** What the King Fahd Complex says about words that need it: from which word of the verse to which, and in Arabic what they mean there. */
export type Rare = [from: number, to: number, says: string];
export const useRare = () => useLazy<Record<number, Rare[]>>('data/gharib.json');

/** Saheeh International marks its notes with [n]-style brackets; they are kept, only stray spaces go. */
export const tidy = (t: string) => t.replace(/\s+([,.;:!?])/g, '$1');
