// How large text is in the letters of the printed page, in parts of their size. It was measured beforehand (scripts/lines.py): a page is
// there at once, without asking the browser about any of its words.
import sizes from '../fonts/lines.json';
import { edition } from '../lib/quran.ts';
import { fit, headOf } from '../lib/print.ts';

const STEP = 0.017;
const now = () => sizes[edition()];
/** How a line fills the page, see print.ts. `l`: its number on that page, `gaps`: the spaces between its words, `middle`: whether it may stand in the middle. */
export const lineOf = (page: number, l: number, gaps: number, middle: boolean) => fit(parseInt(now().lines[page - 1].slice(2 * l, 2 * l + 2), 36) * STEP, gaps, middle);
/** What a space between two words needs to be this wide. These letters have next to none of their own: on the page, the line spreads them. */
export const spaced = (gap: number) => `${(gap - now().space).toFixed(3)}em`;
export const BETWEEN = 0.3;
/** The head of a surah: how wide it is, how far its ink reaches above and below the base line, and how far that line is below the middle of the row. */
export function inkOf(surah: number) {
  const { space, base, heads } = now(), [wide, above, below] = heads[surah - 1];
  return { width: wide + (BETWEEN - space) * (headOf(surah).split(' ').length - 1), above, below, base };
}

/** The letters that go with each print, see styles.css. */
const letters = () => `100px 'Rattil Print${edition() === '1441' ? ' New' : ''}${document.documentElement.classList.contains('level') ? ' Level' : ''}'`;
/** Whether the letters of the print have arrived. The browser takes its time to answer that, so it is asked only until they have. */
const here = new Set<string>();
export const arrived = () => { const f = letters(); if (!here.has(f) && document.fonts.check(f, 'بِسْمِ')) here.add(f); return here.has(f); };
export const arrive = () => document.fonts.load(letters(), 'بِسْمِ').then(() => {}, () => { /* then the page has other letters */ });
