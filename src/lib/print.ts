// The pages of the printed Madinah mushaf: 604 pages of 15 lines, with every word on the line where the print that was chosen has it.
import { basmalaOf, edition, firstOf, linesOf, place, Q, wordsOf } from './quran.ts';
import { NAMES } from './names.ts';
import { signs, words, type Word } from './tajweed/text.ts';

export const PAGES = 604;
/**
 * What stands on a line: a word, the number that closes a verse (`w` is −1) or a sign of its own, for a quarter or a prostration (−2).
 * `spell`: how the page writes each character of the word, `after`: the sign for stopping or going on.
 */
export interface Piece { v: number; w: number; spell: string[]; after: string }
export const written = (p: Piece) => p.spell.join('') + p.after;
/** `middle`: a line that the print does not fill, when it is short: on the first two pages, and the last of a surah. */
export type Row = { is: 'name' | 'basmala'; surah: number; text: string } | { is: 'words'; pieces: Piece[]; middle: boolean };

const arabic = (n: number) => String(n).replace(/\d/g, (d) => String.fromCharCode(0x660 + +d));
export const mark = (v: number) => `\u06DD${arabic(place(v).a)}`;

const SIGN = /[\u064B-\u0652\u08F0-\u08F2]/, STEPPED: Record<string, string> = { '\u064B': '\u08F0', '\u064C': '\u08F1', '\u064D': '\u08F2' };
const HOLD = '\u034F';
const SINGLE: Record<string, string> = { '\u064B': '\u064E', '\u064C': '\u064F', '\u064D': '\u0650' };
/**
 * A word the way the letters of the page want it spelt, one entry for each character of ours. The letters are the same. The print has
 * signs of its own for a double vowel that runs into the next word, and it tells a last yāʾ from one that stands for a long ā.
 * Signs on one letter are put into an order of its own by the browser, and a few words then come out wrong, as فَٱدَّٰرَٰٔتُمْ in 2:72, with its
 * hamza below the rāʾ. `HOLD` is not seen, and keeps the signs before it and after it apart.
 */
export function printed(word: string, next: string): string[] {
  const c = [...word], out = [...c];
  const throat = !next || /^[\u0621-\u0626\u0671\u0647\u0639\u062D\u063A\u062E]/.test(next); // letters that leave a double vowel as it is
  c.forEach((x, i) => {
    const after = c[i + 1] ?? '', before = c[i - 1] ?? '';
    if (x === '\u0640' && after === '\u06E5') { out[i] = `${HOLD}\u08F3`; out[i + 1] = ''; }
    else if (x === '\u0654' && before === '\u0670') out[i] = HOLD + x; // on the small alif: 2:72
    else if (x === '\u0640' && after === '\u0670' && before === '\u064E' && c[i - 2] === '\u0623') out[i] = ''; // nothing joins an alif: 43:58
    else if (x === '\u06EA') out[i] = '\u065C';
    else if (x === '\u06EB') out[i] = '\u06EC';
    else if (STEPPED[x]) out[i] = after === '\u06E2' || after === '\u06ED' ? SINGLE[x] : throat ? x : STEPPED[x];
  });
  c.forEach((x, i) => {
    if (x !== '\u0649' || c[i + 1] === '\u0670') return;
    let k = i - 1;
    while (c[k] === '\u0651' || c[k] === '\u06E2' || c[k] === '\u06ED') k--;
    if (out[k] === '\u0650' || SIGN.test(c[i + 1] ?? '') || /[\u0653\u0654]/.test(c[i + 1] ?? '')) out[i] = '\u064A';
  });
  return out;
}

const spellings = new WeakMap<Word, string[]>();
/** A word of the Quran, spelt in this way. */
export const spellOf = (w: Word): string[] => { let s = spellings.get(w); if (!s) spellings.set(w, s = printed(w.text, w.next)); return s; };
/** The signs after a word, for stopping or going on. The small sīn of a breathless pause stands above a sukūn, not under it: 69:28, 75:27, 83:14. */
export const signsOn = (w: Word): string => (w.sakt && w.text.endsWith('\u0652') ? HOLD : '') + signs(w);
/** A sentence, spelt in this way. */
export const spelt = (text: string): string =>
  words(text).map((w) => spellOf(w).join('') + signsOn(w)).join(' ');

/** What stands at the head of a surah. */
export const headOf = (s: number) => `سُورَةُ ${NAMES[s - 1]}`;

const cache = new Map<string, Row[]>();
export function rowsOf(page: number): Row[] {
  const key = `${edition()}/${page}`, hit = cache.get(key);
  if (hit) return hit;
  const counts = [...linesOf(page)].map((x) => parseInt(x, 36)), rows: Row[] = [];
  let v = firstOf(page), w = 0;
  for (let l = 0; l < counts.length; l++) {
    if (!counts[l]) {
      // The surah that comes next: its name, then the basmala. They may stand on two pages.
      const s = place(v).s, two = counts[l + 1] === 0, basmala = basmalaOf(s);
      const name = (): Row => ({ is: 'name', surah: s, text: headOf(s) }), open = (): Row => ({ is: 'basmala', surah: s, text: printed(basmala, '').join('') });
      if (!basmala) rows.push(name());
      else if (two) { rows.push(name(), open()); l++; }
      else rows.push(l === counts.length - 1 ? name() : open());
      continue;
    }
    const pieces: Piece[] = [];
    for (let k = 0; k < counts[l]; k++) {
      const x = wordsOf(v)[w];
      if (!x) { pieces.push({ v, w: -1, spell: [mark(v)], after: '' }); v++; w = 0; continue; }
      if (x.rub) pieces.push({ v, w: -2, spell: ['\u06DE'], after: '' });
      pieces.push({ v, w, spell: spellOf(x), after: signsOn(x) });
      if (x.sajdah) pieces.push({ v, w: -2, spell: ['\u06E9'], after: '' });
      w++;
    }
    rows.push({ is: 'words', pieces, middle: page < 3 || (w === 0 && (v === Q.text.length || place(v).a === 1)) });
  }
  cache.set(key, rows);
  if (cache.size > 40) cache.delete(cache.keys().next().value!);
  return rows;
}

/** The width of a line of print, in parts of the size of the letters. */
export const WIDE = 15.8;
const TIGHT = 0.16, GAP = 0.34, MOST = 1.1;
/** With more space than this between its words a line falls apart, and stands in the middle instead. It is one line, near the very end. */
const LOOSE = 1.65;
/**
 * How a line fills the page from edge to edge: `k` narrows or widens its letters a little, and what is left goes between the words.
 * `n`: how wide its words are together, `gaps`: how many spaces, `middle`: whether it stands in the middle when it is short.
 * Returns the space between two words as well, in parts of the size of the letters.
 */
export function fit(n: number, gaps: number, middle: boolean): { k: number; gap: number; middle: boolean } {
  if (middle && n + gaps * GAP < WIDE * 0.84) return { k: 1, gap: GAP, middle };
  const wish = (WIDE - gaps * GAP) / n, k = wish >= 1 ? Math.min(wish, MOST) : Math.min(1, (WIDE - gaps * TIGHT) / n);
  const gap = gaps ? (WIDE / k - n) / gaps : 0;
  return gap > LOOSE ? { k: 1, gap: GAP, middle: true } : { k, gap, middle: false };
}
