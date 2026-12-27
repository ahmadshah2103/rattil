// Words that a teacher says one by one, each with the vowel at its end. In a recitation the words run into each other: cut out of it, a
// word begins with the end of the one before. The sounds are in public/words/, made by scripts/build-words.ts.
import WORDS from './spoken.json' with { type: 'json' };
import { idx, wordsOf } from './quran.ts';
import { read } from './tajweed/phonetize.ts';
import type { Word } from './tajweed/text.ts';

/** How a word sounds on its own. Two words that sound the same share a recording. */
export const alone = (x: Word): string => read([x], { open: true }).words[0].say;

let all: Map<string, string> | null = null;
/** The recording of a word, if there is one. A recording is named after the place of its word: surah-verse-word, the first word is 0. */
export function spokenOf(x: Word): string | null {
  all ??= new Map((WORDS as string[]).map((id) => { const [s, a, w] = id.split('-').map(Number); return [alone(wordsOf(idx(s, a))[w]), `words/${id}`]; }));
  return all.get(alone(x)) ?? null;
}
