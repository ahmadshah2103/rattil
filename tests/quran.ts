// What the tests share: the text the app ships, read the way the app reads it.
import { readFileSync } from 'node:fs';
import { read, type Reading } from '../src/lib/tajweed/phonetize.ts';
import { splitBasmala, words, type Word } from '../src/lib/tajweed/text.ts';

const q = JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')) as { surahs: { ayahs: number }[]; text: string[]; hyph: string[] };
export const KEYS = q.surahs.flatMap((s, i) => Array.from({ length: s.ayahs }, (_, a) => [i + 1, a + 1] as const));
export const at = (s: number, a: number) => KEYS.findIndex((k) => k[0] === s && k[1] === a);
/** The verse as it stands in the file, without the basmala of the surah. */
export const textAt = (i: number): string => splitBasmala(...KEYS[i], q.text[i]).text;
export const wordsAt = (i: number): Word[] => words(splitBasmala(...KEYS[i], q.text[i]).text);
export const readingAt = (i: number): Reading => read(wordsAt(i), { hyphens: q.hyph[i].split(',').map((x) => (x ? x.split('.').map(Number) : undefined)) });
