// Words of the Quran that the English listener hardly knows. It has learned from audiobooks, podcasts and videos, and there somebody who says
// “Allah” is written down as “a law”, and a prophet as “profit”. These words are expected while it listens (`reader.ts`).

/** Such a word as it is written, how the model misspells it, and the real words that it takes it for. */
interface Known { name: string; heard: string[]; real?: string[]; /** Expected only where it can be the answer, because the other word is common. */ asked?: true }
const KNOWN: Known[] = [
  { name: 'Allah', heard: ['ala', 'alla', 'allaw', 'al ah', 'a la'], real: ['a law'] },
  { name: 'Muhammad', heard: ['mohammed', 'mohammad', 'muhammed', 'mohamed', 'mahomet'] },
  { name: 'Quran', heard: ['koran', 'coran'] },
  { name: 'Pharaoh', heard: ['ferrow', 'farrow', 'pharao', 'faro'] },
  { name: 'Gabriel', heard: [] },
  { name: 'Ishmael', heard: ['ishmel', 'ismail'] },
  { name: 'prophet', heard: [], real: ['profit'] },
  { name: 'prophets', heard: [], real: ['profits'] },
  { name: 'worshippers', heard: ['worshipers'] },
  { name: 'alms', heard: [], real: ['arms'], asked: true },
];
/** How much better a known word fits for each of its units, only because it is expected. With 3 “Allah” was found once more in 43 times, but it was
 *  also heard 18 times instead of 4 where nobody had said it. See research/english.md. */
export const BONUS = 2;

const word = (w: string) => new RegExp(`\\b${w}\\b`, 'gi');
const among = (w: string, phrases: string[]) => phrases.some((p) => word(w).test(p));
/** The words to expect where these phrases may be said: not a prophet where profit is an answer. */
export const expected = (phrases: string[]) => KNOWN.filter(({ name, real = [], asked }) => !real.some((r) => among(r.split(' ').at(-1)!, phrases)) && (!asked || among(name, phrases))).map((k) => k.name.toLowerCase());
/** The other ways in which the model may write a phrase with such words: “of a law” for “of Allah”. */
export const misread = (phrase: string) => KNOWN.flatMap(({ name, heard, real = [] }) => (word(name).test(phrase) ? [...heard, ...real].map((h) => phrase.replace(word(name), h)) : []));
/** What was read, with these words as they are written. A real word like “a law” is changed only when nothing more is said than a small word before it,
 *  and never when it is part of an answer. */
export function named(text: string, phrases: string[]): string {
  const now = expected(phrases);
  for (const { name, heard, real = [] } of KNOWN) {
    for (const h of [name, ...heard]) text = text.replace(word(h), name);
    if (now.includes(name.toLowerCase())) for (const h of real) text = text.replace(new RegExp(`^((?:(?:a|and|by|for|from|in|o|of|oh|the|to|with) )*)${h}$`, 'i'), `$1${name}`);
  }
  return text;
}
