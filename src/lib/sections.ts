// The Quran divided by what its verses are about. The mushaf shades every second section of a surah, so that one sees where a subject ends.
// The division is from a doctoral thesis, and is still being reviewed (README, Sources). Whoever shows it has to keep it up to date: the app
// brings a copy, and looks once a day whether there is a later one.
import { useSyncExternalStore } from 'react';
import built from './sections.json' with { type: 'json' };
import { rowsOf } from './print.ts';
import { Q } from './quran.ts';
import { getSettings } from './store.ts';

/** For each surah, the verses with which a section begins. The first one is always 1. */
export interface Sections { version: string; starts: number[][] }
const HOME = 'https://raw.githubusercontent.com/ashamsITQAN/unwan/main/', KEY = 'rattil.sections', DAY = 86_400_000;

const VERSION = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
export const versionOf = (x: unknown): string => { const v = (x as { version?: unknown } | null)?.version; return typeof v === 'string' && VERSION.test(v) ? v : ''; };
/**
 * The sections in the published file, or null when it is not what it should be. `ayahs`: how many verses each surah has. Letters or a
 * basmala that open a surah belong to no subject, and go with the first one here. Longer stretches without any are left as they are.
 */
export function sectionsIn(x: unknown, ayahs: readonly number[]): Sections | null {
  const version = versionOf(x), topics = (x as { topics?: unknown } | null)?.topics;
  if (!version || !Array.isArray(topics) || topics.length > 5000) return null;
  const starts = ayahs.map(() => [] as number[]), next = ayahs.map(() => 1), n = (y: unknown) => (Number.isInteger(y) ? (y as number) : 0);
  for (const t of topics as ({ surah?: unknown; from?: unknown; to?: unknown } | null)[]) {
    const s = n(t?.surah), a = n(t?.from), b = n(t?.to), list = starts[s - 1];
    if (!list || a < next[s - 1] || b < a || b > ayahs[s - 1]) return null;
    if (a > next[s - 1] && (list.length || a > 3)) list.push(next[s - 1]);
    list.push(list.length ? a : 1);
    next[s - 1] = b + 1;
  }
  if (starts.some((l) => !l.length)) return null;
  starts.forEach((l, s) => { if (next[s] <= ayahs[s]) l.push(next[s]); });
  return { version, starts };
}
/** The same for what was kept on the device. */
export function isSections(x: unknown, ayahs: readonly number[]): x is Sections {
  const l = (x as Sections | null)?.starts;
  return !!versionOf(x) && Array.isArray(l) && l.length === ayahs.length && l.every((s, k) => Array.isArray(s) && s[0] === 1 && s.every((a, i) => Number.isInteger(a) && a <= ayahs[k] && (!i || a > s[i - 1])));
}

let now: Sections = built, shaded: Uint8Array | null = null;
/** How many verses each surah has. */
const counts = () => Q.surahs.map((s) => s.ayahs);
const subs = new Set<() => void>();
/** The sections as they are now. Another object when a later version has come. */
export const useSections = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => now);
const later = (a: string, b: string) => { const x = a.split('.').map(Number), y = b.split('.').map(Number), k = x.findIndex((n, i) => n !== y[i]); return k >= 0 && x[k] > y[k]; };
const take = (x: Sections) => { now = x; shaded = null; subs.forEach((f) => f()); };
/** Whether a verse is in a section that is shaded: the second one of its surah, the fourth, and so on. */
export function isShaded(v: number): boolean {
  if (!shaded) {
    const all: number[] = [], n = counts();
    now.starts.forEach((l, s) => { let k = -1; for (let a = 1; a <= n[s]; a++) { if (l[k + 1] === a) k++; all.push(k % 2); } });
    shaded = Uint8Array.from(all);
  }
  return shaded[v] === 1;
}

/** A stretch of a page that is shaded, from one row to another. `after`: it begins behind the number of this verse, or with the row (−1). `until`: it ends with that number, or with the row. */
export interface Shade { from: number; to: number; after: number; until: number }
export function shadesOf(page: number): Shade[] {
  const out: Shade[] = [];
  let is: Shade | null = null, row = 0;
  rowsOf(page).forEach((r, l) => {
    if (r.is !== 'words') return;
    r.pieces.forEach((p, i) => {
      const on = isShaded(p.v);
      if (on && !is) out.push(is = { from: l, to: l, after: i ? p.v - 1 : -1, until: -1 });
      else if (!on && is) { is.to = i ? l : row; is.until = i ? p.v - 1 : -1; is = null; }
    });
    row = l;
  });
  if (is) (is as Shade).to = row;
  return out;
}

/** Looks for a later version, at most once a day, and only while the sections are shown. */
async function look(): Promise<void> {
  if (!getSettings().sections || document.hidden || !navigator.onLine) return;
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { asked?: number } | null;
    if (Date.now() - (kept?.asked ?? 0) < DAY) return;
    const get = async (f: string) => { const r = await fetch(HOME + f, { cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<unknown>; };
    if (later(versionOf(await get('version.json')), now.version)) { const x = sectionsIn(await get('data/unwan.json'), counts()); if (x) take(x); }
    localStorage.setItem(KEY, JSON.stringify({ ...now, asked: Date.now() }));
  } catch { /* the next time, then */ }
}
/** Once the Quran is there. */
export function startSections() {
  try { const x: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (isSections(x, counts()) && later(x.version, now.version)) take({ version: x.version, starts: x.starts }); } catch { /* then those that came with the app */ }
  if (!import.meta.env?.PROD) return;
  setTimeout(look, 9000); setInterval(look, 3_600_000);
  document.addEventListener('visibilitychange', () => void look());
}
