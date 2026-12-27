// Settings, progress and recordings. Everything stays in this browser.
import { useSyncExternalStore } from 'react';
import { db, done, req, roomy, tell, whenTold } from './db.ts';
import { isText, type Text } from './told.ts';
import { DEFAULT_WAY, type Rule, type Way } from './tajweed/phonetize.ts';
import type { Result } from './engine/judge.ts';
import { FAMILIES, RULES, TRAINED, type Family } from './rules.ts';
import { without as shorten, type Span } from './cut.ts';
import { between, checked, eachOf, listOf, oneOf, orNull, shaped, text, whole, yesNo } from './checked.ts';
import type { Edition, TranslationId } from './quran.ts';
import type { Route } from './arabic/course.ts';
import type { Prayer, School } from './prayer/times.ts';

export interface City { name: string; lat: number; lon: number; /** Time zone; left out when it is where the device is. */ tz?: string; /** Country, as two letters. */ cc?: string }
export interface Settings {
  /** The script the pills hang from. It is the larger one, too. */
  lead: 'latin' | 'arabic';
  /** Show the transliteration, the words in Latin letters. */
  showLatin: boolean;
  /** The pills under the letters, with the counts. Without them only what was not right is shown. */
  counts: boolean;
  reciter: string;
  rate: number;
  translation: TranslationId;
  showTranslation: boolean;
  theme: 'auto' | 'light' | 'dark';
  /** The hand the Quran is written in, apart from the pages of the mushaf. */
  font: 'madinah' | 'clear' | 'classic';
  size: number;
  /** The print of the Madinah mushaf that the pages follow. */
  edition: Edition;
  way: Way;
  /** The mushaf: whole pages as they are printed, or one verse after the other, and there with the meaning of new words or of all. */
  flow: 'page' | 'verse';
  help: 'off' | 'new' | 'all';
  /** The mushaf: every second section of a surah is shaded. */
  sections: boolean;
  /** Rule colours that are switched off. */
  hidden: Family[];
  /** The mushaf shows the colours of the rules. Without them it looks as it was printed. */
  tinted: boolean;
  auto: boolean;
  mic: string;
  /** By heart: a wrong word shakes the phone, and it sounds. */
  shake: boolean;
  chime: boolean;
  /** By heart: the first word of each verse is there to help. */
  firsts: boolean;
  /** By heart: every letter and vowel of a word is minded, with a second model. */
  closely: boolean;
  /** By heart: not only the words are minded, but also how they are said. */
  tajweed: boolean;
  city: City | null;
  /** Whose prayer times, and when asr begins. Empty: as usual in that country. And minutes on top of single ones. */
  table: string;
  asr: '' | School;
  tune: Partial<Record<Prayer, number>>;
  /** Where practice and reading were left. */
  at: number;
  part: number;
  readAt: number;
  /** Pages of the mushaf that were left for another place, the last one first. */
  places: number[];
  welcomed: boolean;
  lessons: Record<string, number>;
  /** The explanation that is shown with a verse. */
  tafsir: string;
  /** Where each book was left, as `chapter/number`, and the one that was open last. */
  books: Record<string, string>;
  book: string;
  /** Under the Arabic of a hadith stands the English. */
  inEnglish: boolean;
  /** What the page for learning shows. */
  school: 'tajweed' | 'arabic';
  /** Arabic: what comes first, the steps that are done, and when. */
  route: Route;
  steps: Record<string, number>;
  /** How the meaning of a word is given when it is recalled: in one's own words, written or said, or chosen from a few. */
  answer: 'own' | 'choices';
  /** The installed app looks for newer versions by itself. */
  updates: boolean;
  /** What somebody does is written down, on this device only: see journal.ts. */
  journal: boolean;
  /** Recordings are kept to teach the listening models later: so many hours at most. `voice`: what stands for this device in the files. */
  train: boolean; hours: number; voice: string;
  /** What is recited along in the mushaf is recorded, too. */
  record: boolean;
  /** Which version of the app wrote these settings. */
  since: number;
}
export const DEFAULTS: Settings = {
  lead: 'latin', showLatin: true, counts: true, reciter: 'Husary_64kbps', rate: 1, translation: 'sahih', showTranslation: true, theme: 'auto', font: 'madinah', size: 1, edition: '1441',
  way: DEFAULT_WAY, flow: 'page', help: 'off', sections: true, hidden: [], tinted: false, auto: true, mic: '', shake: true, chime: true, firsts: false, closely: true, tajweed: false, city: null, table: '', asr: '', tune: {},
  at: 0, part: 0, readAt: 0, places: [], welcomed: false, lessons: {}, tafsir: 'mukhtasar-en', books: {}, book: '', inEnglish: true, school: 'tajweed', route: 'both', steps: {}, answer: 'own', updates: true, journal: true, train: false, record: true, hours: 5, voice: '', since: 3,
};
/** The script that leads. Without the transliteration, that is the Arabic. */
export const leadOf = (s: Settings) => (s.showLatin ? s.lead : 'arabic');
const VERSES = 6236, PAGES = 604;
const CHECKS: Parameters<typeof checked<Settings>>[2] = {
  lead: oneOf('latin', 'arabic'), showLatin: yesNo, counts: yesNo, reciter: text, rate: between(0.25, 4), translation: oneOf<TranslationId>('sahih', 'pickthall', 'itani'), showTranslation: yesNo, theme: oneOf('auto', 'light', 'dark'),
  font: oneOf('madinah', 'clear', 'classic'), size: between(0.5, 3), edition: oneOf('1441', '1405'), way: shaped<Way>({ munfasil: oneOf(2, 4, 5), muttasil: oneOf(4, 5), arid: oneOf(2, 4, 6) }),
  flow: oneOf('page', 'verse'), help: oneOf('off', 'new', 'all'), sections: yesNo, hidden: listOf(oneOf(...FAMILIES.map((f) => f.id))), tinted: yesNo, auto: yesNo, mic: text, shake: yesNo, chime: yesNo, firsts: yesNo, closely: yesNo, tajweed: yesNo,
  city: orNull(shaped<City>({ name: text, lat: between(-90, 90), lon: between(-180, 180), tz: text, cc: text }, ['tz', 'cc'])), table: text, asr: oneOf('', 'standard', 'hanafi'), tune: eachOf(whole(-180, 180)),
  at: whole(0, VERSES - 1), part: whole(0, 99), readAt: whole(0, VERSES - 1), places: listOf(whole(1, PAGES)), welcomed: yesNo, lessons: eachOf(between(0, Infinity)), tafsir: text, books: eachOf(text), book: text, inEnglish: yesNo,
  school: oneOf('tajweed', 'arabic'), route: oneOf('both', 'meaning', 'system'), steps: eachOf(between(0, Infinity)), answer: oneOf('own', 'choices'), updates: yesNo, journal: yesNo, train: yesNo, record: yesNo, hours: whole(1, 100), voice: text, since: whole(0, 1e6),
};
type Stored = Record<string, unknown>;
/** Settings that came to mean something else, and since when. Whoever has older ones takes these turns once. One that was published stays as it is, and the last number is `since` in the defaults. */
const TURNS: readonly [since: number, turn: (s: Stored) => void][] = [
  // The clear letters were what everybody had before there was the hand of the mushaf.
  [1, (s) => { if (s.font === 'clear') delete s.font; }],
  // It was that for everybody, also where asr is an hour later.
  [3, (s) => { if (s.asr === 'standard') delete s.asr; }],
];
const read = (stored: string | null): Stored => { try { const x: unknown = JSON.parse(stored ?? '{}'); return typeof x === 'object' && x && !Array.isArray(x) ? { ...x } : {}; } catch { return {}; } }; // damaged
/** Settings as they were stored, in this version or an older one. */
export function settingsFrom(stored: string | null): Settings {
  const kept = read(stored), was = typeof kept.since === 'number' ? kept.since : 0;
  for (const [since, turn] of TURNS) if (was < since) turn(kept);
  return { ...checked(kept, DEFAULTS, CHECKS), since: DEFAULTS.since };
}
/** How settings are stored: what only a newer version of the app knows is left as it is, for the day when that one is back. */
export function settingsText(now: Settings, stored: string | null): string { const was = read(stored); return JSON.stringify({ ...was, ...now, since: Math.max(now.since, typeof was.since === 'number' ? was.since : 0) }); }
const KEY = 'rattil.settings';
/** What is stored now. Another tab may have changed it. Null: there is no storage here, and settings last until the page closes. */
const stored = (): Settings | null => { try { return settingsFrom(localStorage.getItem(KEY)); } catch { return null; } };
let settings: Settings = stored() ?? DEFAULTS, shown: Partial<Settings> = {};
const subs = new Set<() => void>();
const on = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const getSettings = () => settings;
export function save(p: Partial<Settings>) {
  const now = { ...(stored() ?? settings), ...p };
  settings = { ...now, ...shown, ...p };
  try { localStorage.setItem(KEY, settingsText(now, localStorage.getItem(KEY))); } catch { /* private window, or no room */ }
  subs.forEach((f) => f());
}
// What is changed in one tab is changed in all of them.
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) { settings = { ...(stored() ?? settings), ...shown }; subs.forEach((f) => f()); } });
/** Settings for this visit only: the website shows the app in a certain way, and leaves what the reader has chosen alone. */
export const preview = (p: Partial<Settings>) => { shown = { ...shown, ...p }; settings = { ...settings, ...p }; };
/** The settings are as at the beginning again. What was reached stays, and also what the reader would have to look up again. */
export function resetSettings() { const { lessons, steps, welcomed, city, books, hours, voice } = settings; save({ ...DEFAULTS, lessons, steps, welcomed, city, books, hours, voice }); }
export const useSettings = () => useSyncExternalStore(on, getSettings);

// --- attempts and recordings
export interface Attempt {
  /** Time it was made, in ms. */
  id: number;
  verse: number;
  /** Last verse (memory passages can span several), and the words of the first verse for a part of a long verse. */
  to: number;
  part: number;
  /** One verse that was judged at once, by heart, or along with the mushaf, without a word about it. */
  mode: 'practice' | 'memory' | 'along';
  words: number;
  good: number;
  /** Per rule: [right, asked]. */
  rules: Partial<Record<Rule, [number, number]>>;
  tip: Text;
  pace: number;
  seconds: number;
  audio: boolean;
}
let attempts: Attempt[] = [];
const asubs = new Set<() => void>();
const changed = () => asubs.forEach((f) => f());
export const useAttempts = () => useSyncExternalStore((f) => { asubs.add(f); return () => { asubs.delete(f); }; }, () => attempts);

export async function loadProgress() {
  try { attempts = attemptsFrom(await req((await db()).transaction('attempts').objectStore('attempts').getAll())); changed(); } catch { /* no storage: progress lasts until the page closes */ }
}
whenTold('attempts', () => void loadProgress());
export async function recording(id: number): Promise<Int16Array | null> {
  try { return (await req((await db()).transaction('audio').objectStore('audio').get(id) as IDBRequest<Int16Array | undefined>)) ?? null; } catch { return null; }
}

/** Right and asked, for every rule in a result. */
export function tally(r: Result, bounces: number[]): Attempt['rules'] {
  const out: Attempt['rules'] = {};
  const add = (rule: Rule, ok: boolean) => { const t = (out[rule] ??= [0, 0]); t[1]++; if (ok) t[0]++; };
  r.words.forEach((w, i) => {
    if (w.status !== 'ok') return;
    for (const h of w.holds) add(h.rule, h.verdict === 'ok' && !(h.kind === 'nasal' && w.letters.some((l) => l.kind === 'nasal' && l.c === h.c)));
    const missing = w.letters.filter((l) => l.kind === 'bounce').length;
    for (let k = 0; k < bounces[i]; k++) add('qalqalah', k >= missing);
  });
  return out;
}

/** Recordings are kept for so many seconds in all, or an hour a day would soon fill the disk. The oldest go first. */
const KEPT = 2400;
/** Writes an attempt down, or changes the one with the same `id`. What was reached counts for more than how it sounded: it is written first,
 *  and when there is no room for it, recordings make way. */
export async function addAttempt(a: Attempt, pcm: Int16Array | null) {
  attempts = [...attempts.filter((x) => x.id !== a.id), a];
  changed();
  try {
    const d = await db(), write = (x: Attempt) => { const t = d.transaction('attempts', 'readwrite'); t.objectStore('attempts').put(x); return done(t); };
    const bare = { ...a, audio: a.audio && !pcm };
    await write(bare).catch(async () => { await dropAudio(d); await write(bare); });
    roomy(true);
    if (!pcm) { tell('attempts'); return; }
    const t = d.transaction(['attempts', 'audio'], 'readwrite');
    t.objectStore('attempts').put(a); t.objectStore('audio').put(pcm, a.id);
    // Of each passage, keep the first recording and the last three.
    const same = attempts.filter((x) => x.audio && x.verse === a.verse && x.part === a.part && x.to === a.to && x.mode === a.mode), gone = new Set(same.slice(1, -3).map((x) => x.id));
    let all = 0;
    attempts.filter((x) => x.audio).sort((x, y) => y.id - x.id).filter((x, k) => (all += x.seconds) > KEPT && k > 0).forEach((x) => gone.add(x.id));
    for (const x of attempts) if (gone.has(x.id)) { t.objectStore('audio').delete(x.id); t.objectStore('attempts').put({ ...x, audio: false }); }
    await done(t).then(() => without(gone), () => without(new Set([a.id]))); // no room for the recording: the attempt is there without it
    tell('attempts');
    keepSafe();
  } catch { roomy(false); }
}
const without = (ids: Set<number>) => { if (!ids.size) return; attempts = attempts.map((x) => (ids.has(x.id) ? { ...x, audio: false } : x)); changed(); };
async function dropAudio(d: IDBDatabase) {
  const all = attempts.filter((x) => x.audio), t = d.transaction('audio', 'readwrite');
  t.objectStore('audio').clear();
  await done(t);
  without(new Set(all.map((x) => x.id)));
  const u = d.transaction('attempts', 'readwrite');
  for (const x of all) u.objectStore('attempts').put({ ...x, audio: false });
  await done(u);
}
/** Takes stretches out of a recording. When hardly anything is left it goes, and what was reached stays. */
export async function cutRecording(id: number, gone: Span[]) {
  const a = attempts.find((x) => x.id === id), pcm = a && (await recording(id));
  if (!a) return;
  const less = pcm && shorten(pcm, gone), left = !!less && less.length > 16000 / 2, x: Attempt = { ...a, audio: left, seconds: left ? Math.round((less.length / 16000) * 100) / 100 : a.seconds };
  const t = (await db()).transaction(['attempts', 'audio'], 'readwrite');
  t.objectStore('attempts').put(x);
  if (left) t.objectStore('audio').put(less, id); else t.objectStore('audio').delete(id);
  await done(t);
  attempts = attempts.map((y) => (y.id === id ? x : y));
  changed(); tell('attempts');
}
let asked = false;
/** A browser that runs short of space deletes what websites have stored, unless it was asked not to. */
export function keepSafe() { if (asked) return; asked = true; void navigator.storage?.persist?.().catch(() => false); }
const pair = (x: unknown): [number, number] | undefined => (Array.isArray(x) && x.length === 2 && x.every((n) => Number.isInteger(n) && n >= 0) ? (x as [number, number]) : undefined);
/** What fits, of what was stored or comes from a copy. */
export const attemptsFrom = (x: unknown): Attempt[] => listOf(shaped<Attempt>({
  id: between(0, 8.64e15), verse: whole(0, VERSES - 1), to: whole(0, VERSES - 1), part: whole(0, 99), mode: oneOf('practice', 'memory', 'along'), words: whole(0, 1e5), good: whole(0, 1e5),
  rules: (x) => Object.fromEntries(Object.entries(eachOf(pair)(x) ?? {}).filter(([k]) => k in RULES)), tip: (x) => (isText(x) ? x : ''), pace: between(0, 10), seconds: between(0, 1e5), audio: yesNo,
}))(x) ?? [];
export const allAttempts = () => attempts;
/** Adds what a copy has and this device has not. A copy has no recordings. */
export async function addAttempts(list: Attempt[]) {
  const here = new Set(attempts.map((x) => x.id)), news = list.filter((x) => !here.has(x.id)).map((x) => ({ ...x, audio: false }));
  if (!news.length) return;
  attempts = [...attempts, ...news].sort((a, b) => a.id - b.id);
  changed();
  const t = (await db()).transaction('attempts', 'readwrite'), s = t.objectStore('attempts');
  for (const x of news) s.put(x);
  await done(t); tell('attempts');
}
export async function forgetAll() {
  attempts = [];
  changed();
  try { const t = (await db()).transaction(['attempts', 'audio'], 'readwrite'); t.objectStore('attempts').clear(); t.objectStore('audio').clear(); await done(t); tell('attempts'); } catch { /* nothing stored */ }
}

// --- what is due
const DAY = 86_400_000;
export const dayOf = (t: number) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
const STEPS = [1, 3, 7, 30];
/** Midnight some days later, also when the clocks change in between. */
const later = (day: number, n: number) => dayOf(day + (n + 0.5) * DAY);
export interface Standing { rule: Rule; right: number; asked: number; box: number; due: number; seen: number; verse: number; part: number }
/** Each rule comes back tomorrow, then after 3 days, a week and a month, as long as it goes well. */
export function standings(list: Attempt[]): Standing[] {
  const by = new Map<Rule, Standing>();
  for (const a of list) for (const rule of TRAINED) {
    const r = a.rules[rule];
    if (!r) continue;
    const s = by.get(rule) ?? { rule, right: 0, asked: 0, box: -1, due: 0, seen: 0, verse: a.verse, part: a.part };
    const clean = r[0] === r[1], today = dayOf(a.id);
    s.right += r[0]; s.asked += r[1];
    if (!clean) { s.box = 0; s.due = later(today, 1); s.verse = a.verse; s.part = a.part; }
    else if (s.box < 0 || today >= s.due) { s.box = Math.min(3, s.box + 1); s.due = later(today, STEPS[s.box]); }
    s.seen = a.id;
    by.set(rule, s);
  }
  return [...by.values()];
}
export const isDue = (s: Standing, now = Date.now()) => dayOf(now) >= s.due;
export function streak(list: Attempt[]): number {
  const days = new Set(list.map((a) => dayOf(a.id)));
  let n = 0, d = dayOf(Date.now());
  if (!days.has(d)) d = dayOf(d - DAY / 2);
  while (days.has(d)) { n++; d = dayOf(d - DAY / 2); }
  return n;
}
