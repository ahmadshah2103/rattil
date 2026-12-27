// Tafsir and hadith. Every surah of a tafsir is a small packed file that comes with the app and is loaded when it is opened (see
// scripts/build-books.ts). A book of hadith is one file from the server (remote.ts), and stays on this device.
import { useEffect, useMemo, useState } from 'react';
import { native } from './native.ts';
import { useLazy, useMissing } from './quran.ts';
import { get, type Here, look, part, type State, useRemote } from './remote.ts';

/** `v`: the fingerprint of its texts. `size`: of all its files, in bytes. */
interface Packed { v: string; files: number; size: number }
export interface Tafsir extends Packed { id: string; name: string; ar: string; lang: 'en' | 'ar'; by: string; note: string; from: string; url: string }
/** `n`: so many texts. `x`: so many of them are explained in the encyclopedia. */
export interface Chapter { id: number; en: string; ar: string; n: number; from: string; to: string; x: number }
/** What is known of a book before it is here. `at`: how sunnah.com calls it. `v`: it comes with the app like a tafsir, and only in Arabic. */
export interface Book { id: string; name: string; ar: string; by: string; at: string; from: string; size: number; v?: string; files?: number }
/** A book that is here. `key`: this edition of it. */
export interface Full extends Book { graders: string[]; chapters: Chapter[]; key: string; file: Here | null }
export interface Shelf { tafsir: Tafsir[]; hadith: Book[]; topics: Packed & { count: number; each: number; from: string; url: string } }
const SHELF = 'books/index.json';
export const useShelf = () => useLazy<Shelf>(SHELF);
/** The list of all books did not come: this asks for it again. */
export const useNoShelf = () => useMissing(SHELF);

/** The texts of a surah, and for each verse which of them is about it, or -1. */
export interface Notes { t: string[]; of: number[] }
/** `h`: the heading of the section that begins here. `t`: in Arabic. `e`: in English. `g`: who judged the chain of narrators, and how. `x`: entries of the encyclopedia. */
export interface Text { n: string; h?: string; t: string; e?: string; g?: [number, string][]; x?: number[] }
/** A hadith of the encyclopedia: in English, in Arabic, explained, what is learned from it, and where it stands in the books. */
export interface Entry { id: number; t: string; en: string; ar: string; ex: string; l: string[]; g: string; by: string; at: [book: string, chapter: number, n: string][] }
export interface Topics { ids: number[]; titles: string[]; topics: [id: number, name: string, parent: number, entries: number[]][]; forty: number[] }

const base = () => new URL('books/', document.baseURI.split('#')[0]);
const urlOf = (book: string, name: string | number, v: string) => new URL(`${book}/${name}.pack${native ? '' : `?v=${v}`}`, base()).href;
async function unpack<T>(r: Response): Promise<T> {
  if (!r.ok) throw new Error(String(r.status));
  const b = await r.arrayBuffer(), z = new Uint8Array(b, 0, Math.min(2, b.byteLength));
  // A server may have unpacked it on the way.
  return (z[0] === 0x1f && z[1] === 0x8b ? new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))) : new Response(b)).json() as Promise<T>;
}
const MOST = 40, open = new Map<string, Promise<unknown>>();
/** A file of a book, unpacked. The last ones stay in memory. */
export function pack<T>(book: string, name: string | number, v: string): Promise<T> {
  const url = urlOf(book, name, v);
  let p = open.get(url) as Promise<T> | undefined;
  if (p) open.delete(url); else { p = fetch(url).then((r) => unpack<T>(r)); p.catch(() => open.delete(url)); }
  open.set(url, p);
  if (open.size > MOST) open.delete(open.keys().next().value!);
  return p;
}
/** `null` while it is on its way. `again`: it could not be loaded, and this tries once more. */
export function usePack<T>(book: string | null, name: string | number, v = ''): { data: T | null; again: (() => void) | null } {
  const key = book === null || !v ? '' : `${book}/${name}/${v}`, [got, set] = useState<{ key: string; data: T | null; failed: boolean }>({ key: '', data: null, failed: false }), [turn, setTurn] = useState(0);
  useEffect(() => {
    if (!key || book === null) return;
    let on = true;
    pack<T>(book, name, v).then((data) => on && set({ key, data, failed: false }), () => on && set({ key, data: null, failed: true }));
    return () => { on = false; };
  }, [key, turn]);
  const mine = got.key === key;
  return { data: mine ? got.data : null, again: mine && got.failed ? () => { set({ key: '', data: null, failed: false }); setTurn((n) => n + 1); } : null };
}
// --- books of hadith ----------------------------------------------------------------------------------------------------------------------
type List = Pick<Full, 'graders' | 'chapters'>;
const lists = new Map<string, List>();
const fullOf = async (b: Book, file: Here): Promise<Full> => { let l = lists.get(file.hash); if (!l) { l = await part<List>(file, 'index'); lists.set(file.hash, l); } return { ...b, ...l, key: file.hash, file }; };
/** A book if it is here, or null. `bring`: it is loaded first. */
export const bookOf = async (b: Book, bring = false): Promise<Full | null> => { if (b.v) return { ...b, ...await pack<List>(b.id, 'index', b.v), key: b.v, file: null }; const f = bring ? await get(b.id) : await look(b.id); return f && fullOf(b, f); };
/** `wanted`: the book is loaded if it is not here. */
export function useBook(b: Book | undefined, wanted: boolean): { book: Full | null; state: State & { bring: () => void } } {
  const ours = !!b?.v, mine = usePack<List>(b?.v ? b.id : null, 'index', b?.v);
  const far = useRemote(b && !ours ? b.id : null, wanted), state = ours ? { is: mine.data ? 'here' as const : mine.again ? 'failed' as const : 'coming' as const, far: 0, file: null, bring: () => mine.again?.() } : far, { file } = state, l = file && lists.get(file.hash), [, set] = useState('');
  useEffect(() => { let on = true; if (b && file && !lists.has(file.hash)) void fullOf(b, file).then(() => on && set(file.hash)); return () => { on = false; }; }, [b, file]);
  return { book: useMemo(() => (b?.v ? mine.data && { ...b, ...mine.data, key: b.v, file: null } : b && file && l ? { ...b, ...l, key: file.hash, file } : null), [b, file, l, mine.data]), state };
}
export const chapterIn = (b: Full, chapter: number) => (b.file ? part<Text[]>(b.file, chapter) : pack<Text[]>(b.id, chapter, b.key));
export function useChapter(b: Full | null, chapter: number): Text[] | null {
  const key = b ? `${b.key}/${chapter}` : '', [got, set] = useState<{ key: string; l: Text[] | null }>({ key: '', l: null });
  useEffect(() => { let on = true; if (b && b.chapters.some((c) => c.id === chapter)) void chapterIn(b, chapter).then((l) => on && set({ key, l })); return () => { on = false; }; }, [key]);
  return got.key === key ? got.l : null;
}

/** An entry of the encyclopedia by its place. */
export async function entry(t: Shelf['topics'], at: number): Promise<Entry> { return (await pack<Entry[]>('topics', Math.floor(at / t.each), t.v))[at % t.each]; }

// --- keeping a book on this device: the service worker keeps every file that is asked for ---------------------------------------------------
export const canKeep = () => !native && 'serviceWorker' in navigator && !!navigator.serviceWorker.controller && 'caches' in self;
const filesOf = (s: Shelf, id: string): (string | number)[] => id === 'topics' ? ['list', ...Array.from({ length: Math.ceil(s.topics.count / s.topics.each) }, (_, k) => k)] : id === 'malik' ? ['index', ...Array.from({ length: packedOf(s, id).files - 1 }, (_, k) => k + 1)] : Array.from({ length: 114 }, (_, k) => k + 1);
export const packedOf = (s: Shelf, id: string): Packed => (id === 'topics' ? s.topics : s.tafsir.find((t) => t.id === id) ?? s.hadith.find((b) => b.id === id && b.v) as Packed);
export async function keptOf(s: Shelf, id: string): Promise<number> {
  const c = await caches.open('rattil-books'), have = new Set((await c.keys()).map((r) => r.url)), v = packedOf(s, id).v;
  return filesOf(s, id).filter((f) => have.has(urlOf(id, f, v))).length;
}
export async function forget(id: string) { const c = await caches.open('rattil-books'), at = new URL(`${id}/`, base()).href; for (const r of await c.keys()) if (r.url.startsWith(at)) await c.delete(r); }
/** Gives back how many of its files are here in the end. */
export async function keep(s: Shelf, id: string, on: (n: number) => void, signal: AbortSignal): Promise<number> {
  const c = await caches.open('rattil-books'), v = packedOf(s, id).v, todo = filesOf(s, id); let n = 0;
  const one = async () => { for (let f = todo.shift(); f !== undefined && !signal.aborted; f = todo.shift()) { const url = urlOf(id, f, v); if (!(await c.match(url))) { const r = await fetch(url, { signal }); if (!r.ok) throw new Error(String(r.status)); await r.arrayBuffer(); } on(++n); } };
  await Promise.all([one(), one(), one(), one()]);
  return keptOf(s, id);
}

// --- searching ---------------------------------------------------------------------------------------------------------------------------
/** Letters without their signs, and with the same look for what is often written in several ways. */
export const bare = (t: string) => t.replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]/g, '').replace(/[آأإٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه').replace(/ـ/g, '');
/** A text in Arabic with the heading above it. */
export const arabicOf = (h: Text) => (h.h ? `${h.h} ${h.t}` : h.t);
/** The texts of chapters as the search compares them. To unpack them takes far longer than to look through them, so they stay while somebody searches. */
const folded = new Map<string, Promise<string[]>>();
let gone: ReturnType<typeof setTimeout> | undefined;
export function foldedOf(b: Full, chapter: number, arabic: boolean): Promise<string[]> {
  const key = `${b.key}/${chapter}/${arabic}`;
  let p = folded.get(key);
  if (!p) { p = chapterIn(b, chapter).then((l) => l.map((h) => (arabic ? bare(arabicOf(h)) : latin(h.e ?? '')))); p.catch(() => folded.delete(key)); folded.set(key, p); }
  return p;
}
/** Somebody searches, or has stopped to. */
export function searching(on: boolean) { clearTimeout(gone); if (!on) gone = setTimeout(() => folded.clear(), 60_000); }
export const latin = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[ʿʾ‘’'`´“”"]/g, '').toLowerCase();
export const isArabic = (t: string) => /[\u0621-\u064a]/.test(t);
const NAMES: [string, RegExp][] = [['bukhari', /^(sahih )?(al )?bukhari$/], ['muslim', /^(sahih )?muslim$/], ['abudawud', /^(sunan )?abu? ?da(wu|wo|oo|u|)d$/], ['tirmidhi', /^(jami |sunan )?(at )?tirmi(dh|z|d)i$/], ['nasai', /^(sunan )?(an )?nasa?i$/], ['ibnmajah', /^(sunan )?ibn majah?$/], ['malik', /^(muwatta )?(imam )?malik$|^(al )?muwatta$/], ['riyad', /^riya(d|dh)( .*)?$|^riyadh?us ?salihin$/], ['adab', /^(al )?adab( al mufrad)?$/], ['shamail', /^(ash )?shamail$/], ['qudsi', /^(hadith )?qudsi$/]];
/** “Bukhari 52”, “muslim 8a” or “muslim 715ad”: the book and the number. */
export function cited(q: string): { book: string; n: string } | null {
  const m = /^(.+?)\s*[:#]?\s*(\d+[a-z]{0,2})$/.exec(latin(q).replace(/-/g, ' ').trim()), name = m?.[1].replace(/\s+(no|number|hadith)\.?$/, '').trim();
  const b = name && NAMES.find(([, r]) => r.test(name));
  return b ? { book: b[0], n: m![2] } : null;
}
/** The chapter that has this number. In Muslim a text can stand far from its neighbours: 274l comes after 421. So the chapters whose first and
 *  last number lie around it are only the first to be looked through. */
export async function chapterWith<C extends Pick<Chapter, 'id' | 'from' | 'to'>>(chapters: C[], n: string, load: (id: number) => Promise<Text[]>): Promise<C | null> {
  const k = parseInt(n), near = (c: C) => parseInt(c.from) <= k && k <= parseInt(c.to);
  for (const c of [...chapters.filter(near), ...chapters.filter((c) => !near(c))]) if ((await load(c.id)).some((t) => holds(t, n))) return c;
  return null;
}
/** Whether a text has this number: “272–273” holds both. */
export const holds = (t: Text, n: string) => t.n === n || t.n.split(', ').some((x) => { const [a, b] = x.split('–'); return x === n || (b ? parseInt(a) <= parseInt(n) && parseInt(n) <= parseInt(b) : /^\d+$/.test(n) && parseInt(x) === parseInt(n)); });
