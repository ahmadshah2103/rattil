// What a teacher recorded for beginners: the names of the letters, syllables, and words of the Quran said on their own. Nothing of a
// verse around them is in there. The sounds are in public/voice/, made by scripts/build-voice.ts.
import WORDS from './voice.json' with { type: 'json' };
import { LETTERS, type Letter } from './letters.ts';
import { idx, wordsOf } from './quran.ts';
import { read } from './tajweed/phonetize.ts';
import type { Word } from './tajweed/text.ts';

/** `id`: the name of the file. `ar`: how it is written, `la`: how it is read. */
export interface Sound { id: string; ar: string; la: string }
export interface Spoken extends Sound { verse: number; w: number; word: Word }

const A = '\u064E', I = '\u0650', U = '\u064F', REST = '\u0652';
/** What comes after the letter: the end of the file name, how it is written, how it is read, and what a hamza sits on before it. */
const SYLLABLES = {
  short: [['a', A, 'a', 'أ'], ['i', I, 'i', 'إ'], ['u', U, 'u', 'أ']],
  long: [['aa', `${A}ا`, 'ā', 'ء'], ['ii', `${I}ي`, 'ī', 'إ'], ['uu', `${U}و`, 'ū', 'أ']],
  glide: [['aw', `${A}و${REST}`, 'aw', 'أ'], ['ay', `${A}ي${REST}`, 'ay', 'أ']],
  tanwin: [['an', '\u064Bا', 'an', 'ء'], ['in', '\u064D', 'in', 'ء'], ['un', '\u064C', 'un', 'ء']],
} as const;
export type Kind = keyof typeof SYLLABLES;
/** The letters in the order of the book, which counts them from 01. */
const BOOK = 'ابتثجحخدذرزسشصضطظعغفقكلمنوهءي';
const number = (l: Letter) => `${BOOK.indexOf(l.ar) + 1}`.padStart(2, '0');

export const nameOf = (l: Letter): Sound => ({ id: number(l), ar: l.ar, la: l.name });
/** A letter with each vowel. A lone alif has no sound, so there are none of it. */
export const syllablesOf = (l: Letter, kind: Kind): Sound[] => l.ar === 'ا' ? [] : SYLLABLES[kind].map(([end, sign, la, seat]) => (
  { id: number(l) + end, ar: l.ar === 'ء' ? seat + (end === 'an' ? '\u064B' : sign) : l.ar + sign, la: l.la + la }));
export const allSyllables = (kind: Kind): Sound[] => LETTERS.flatMap((l) => syllablesOf(l, kind));

let pool: Spoken[] | null = null;
/** The words, as they are written in the Quran, and read with the vowel at their end. */
export function spoken(): Spoken[] {
  return (pool ??= (WORDS as string[]).map((id) => {
    const [s, a, w] = id.split('-').map(Number), verse = idx(s, a), word = wordsOf(verse)[w];
    return { id, verse, w, word, ar: word.text, la: read([word], { open: true }).words[0].say };
  }));
}
const DOUBLED = /\u0651/, TANWIN = /[\u064B-\u064D]/;
/** With no more signs than a beginner knows by then: no small alif, for instance. */
export const plainly = (x: Spoken) => !/[\u0653-\u0670\u06D6-\u06ED\u0640]/.test(x.ar);
export const doubles = (x: Spoken) => DOUBLED.test(x.ar) || TANWIN.test(x.ar);

/** Words to begin with, from easy to harder. */
const FIRST = 'خَلَقَ رَفَعَ جَمَعَ أَبَدًا كُتُبٌ هُدًى قَالَ كَانَ أَيْنَ كَيْفَ يَوْمٍ خَيْرٌ طَعَامٍ نَبَاتًا سِرَاجًا لِسَانًا كَرِيمٍ نَعِيمٍ قَرِيبًا صُبْحًا عَبْدًا يُسْرًا يَهْدِى أَعُوذُ نَعْبُدُ أَفْلَحَ خَلَقْنَا يَعْلَمُونَ جَنَّةٍ مَسْرُورًا'.split(' ');
/** Further words that show a letter well. */
const MORE = 'بَصِيرًا تَجْرِى أَنتَ ثَقُلَتْ تُحَدِّثُ وَجَدَ يَخْرُجُ أَخْرَجَ حُبًّا حِسَابًا لَوْحٍ أَحَدٌ ذَرَّةٍ أَذِنَ أَمْرٍ زِدْنِى أَنزَلْنَا شَهِيدٌ عَشْرٍ نَفْسٍ صَفًّا يَضْحَكُونَ يَحُضُّ طَيْرًا سُطِحَتْ مُحِيطٌ عَظِيمٍ حَافِظٌ غُلْبًا فَرَغْتَ فَعَلَ يُقَالُ لَكُمْ مَلِكِ قَوْلٌ وُجُوهٌ وَهَبَ كَأْسًا شَىْءٍ أَنْعَمْتَ'.split(' ');
const wordOf = (t: string): Spoken => spoken().find((x) => x.ar === t)!;
/** A table of sounds to listen to. `sign`: stands for it on a button. `sets`: what belongs together, as the syllables of one letter do. */
export interface Chart { id: string; sign: string; name: string; sets: Sound[][] }
/** The tables of a reading unit. Of several, each goes with the sentence at the same place in `body` (lessons.ts). */
export function chartsOf(unit: string): Chart[] {
  const by = (kind: Kind) => LETTERS.map((l) => syllablesOf(l, kind)).filter((x) => x.length), alone = (x: Sound[]) => x.map((y) => [y]);
  const brief = spoken().filter((x) => plainly(x) && x.word.clusters.length <= 3);
  switch (unit) {
    case 'letters': case 'shapes': return [{ id: unit, sign: '', name: 'The letters', sets: alone(LETTERS.map(nameOf)) }];
    case 'short': return [{ id: 'short', sign: 'بَ', name: 'Short vowels', sets: by('short') }];
    case 'long': return [{ id: 'long', sign: 'بَا', name: 'Long vowels', sets: by('long') }, { id: 'glide', sign: 'بَوْ', name: 'aw and ay', sets: by('glide') }, { id: 'rest', sign: 'قُلْ', name: 'No vowel', sets: alone(brief.filter((x) => x.ar.endsWith(REST))) }];
    case 'double': return [{ id: 'twice', sign: 'رَبَّ', name: 'Doubled', sets: alone(brief.filter((x) => DOUBLED.test(x.ar) && !TANWIN.test(x.ar))) }, { id: 'tanwin', sign: 'بًا', name: 'Tanwīn', sets: by('tanwin') }];
    default: return [{ id: 'words', sign: '', name: 'Words', sets: alone(FIRST.map(wordOf)) }];
  }
}
/** Up to three words with this letter: at the beginning, in the middle and at the end. */
export function wordsWith(l: Letter): Spoken[] {
  const forms = l.ar === 'ء' ? 'ءأإؤئ' : l.ar, out: Spoken[] = [], end = (x: Spoken) => x.word.clusters.length - 1;
  // At the end of a word, the letter ya has no dots here. After “a” it is an alif, though. An alif that only carries a tanwin is not heard.
  const has = (x: Spoken, k: number) => (forms.includes(x.word.clusters[k].base) && !(l.ar === 'ا' && k === end(x) && TANWIN.test(x.ar))) || (l.ar === 'ي' && k === end(x) && x.ar.endsWith(`${I}ى`));
  const chosen = [...FIRST, ...MORE].map(wordOf), others = spoken().filter((x) => plainly(x) && end(x) > 1);
  for (const some of [chosen, others]) for (const at of [(x: Spoken) => has(x, 0), (x: Spoken) => x.word.clusters.some((_, k) => k > 0 && k < end(x) && has(x, k)), (x: Spoken) => has(x, end(x))]) {
    const hit = (some === chosen || out.length < 2) && some.find((x) => at(x) && !out.includes(x));
    if (hit) out.push(hit);
  }
  return out;
}
