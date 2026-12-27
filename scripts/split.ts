// Tanzil writes four places of the Quran as two words where others, such as Quran.com and the Quranic Arabic Corpus, count one.
/** The verse, and the place of the first of the two, counted from 0. */
export const SPLIT: Record<string, number> = { '2:181': 2, '8:6': 3, '13:37': 7, '37:130': 2 };
/** The place that word `w` of Tanzil's text has with the others. */
export const srcWord = (k: string, w: number) => (SPLIT[k] !== undefined && w > SPLIT[k] ? w - 1 : w);
