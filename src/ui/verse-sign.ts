// The sign at the end of a verse, in the gold of the ornament over a surah and of the rosettes beside a page: a field with a lobed
// edge and a tip at the top and at the bottom.
import { DIGITS } from './digits.ts';

const LOBES = 16, FAR = 108.1, ROUND = 21.2, TIP = 'M-50 -98C-32 -110 -33 -126 -24 -136C-15 -146 -4 -152 0 -169C4 -152 15 -146 24 -136C33 -126 32 -110 50 -98Z';
const at = (i: number) => { const a = (i * 2 * Math.PI) / LOBES; return `${(FAR * Math.sin(a)).toFixed(1)} ${(-FAR * Math.cos(a)).toFixed(1)}`; };
const EDGE = `M${at(0)}${Array.from({ length: LOBES }, (_, i) => `A${ROUND} ${ROUND} 0 0 1 ${at(i + 1)}`).join('')}Z`;
/** Around its middle, in twentieths of a point of the 1441H print, where it is as wide as the sign of that print. */
export const VERSE = `<g transform="translate(0 9)"><path class="o-tips" d="${TIP}"/><path class="o-tips" transform="scale(1 -1)" d="${TIP}"/><path class="o-lobes" d="${EDGE}"/><circle class="o-field" r="99"/></g>`;
/** With its number, for a page that is written with a font. In the drawings of the print the number is there already. */
export function verseSign(verse: number): string {
  const all = [...String(verse)].map((d) => DIGITS[+d]), wide = all.reduce((s, d) => s + d[0], 0), k = verse > 99 ? 1 : 1.25;
  let x = -wide / 2;
  return `<use href="#verse-sign"/><g transform="translate(0 9) scale(${k}) translate(0 23)">${all.map(([w, d]) => { x += w; return `<path d="${d}" transform="translate(${(x - w).toFixed(1)} 0)"/>`; }).join('')}</g>`;
}
