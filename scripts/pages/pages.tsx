// Draws pages of the mushaf one below the other, exactly as the app does, so that a script can photograph them. Only for `npm run pages`.
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import '../../src/styles.css';
import { Leaf } from '../../src/ui/leaf.tsx';
import { arrive } from '../../src/ui/pen.ts';
import { prepareLetters } from '../../src/ui/letters.ts';
import { loadFonts } from '../../src/ui/fonts.ts';
import { loadQuran, type Edition } from '../../src/lib/quran.ts';
import { DEFAULTS, save } from '../../src/lib/store.ts';
import { FAMILIES } from '../../src/lib/rules.ts';

/** The size of the letters, in pixels, and the height of a line: that of the print. */
export const SIZE = 32, LINE = 1.7232;
/** `plates`: the 1441H print in the letters of the King Fahd Complex. The others are written with a font. */
export type Look = 'plates' | Edition;
/** What stands on a page, and where: line, verse and word (−1 is a verse's number, −2 a sign), left, right. */
export interface Placed { line: number; v: number; w: number; left: number; right: number }
export interface Sheet { page: number; top: number; left: number; width: number; height: number; line: number; pieces: Placed[] }

const css = document.createElement('style');
// Black on white. What the app draws between and beside the lines is not part of this picture.
// Some systems move the edges of letters onto whole pixels. With geometricPrecision they look the same everywhere.
css.textContent = `html, body { background: #fff !important; margin: 0; } #root { width: ${Math.round(17 * SIZE)}px; } .leaf { --f: ${SIZE}px; --lh: ${LINE}; --pad: ${0.6 * SIZE}px; --span: ${17 * SIZE}px; --ink: #000; --ink2: #000; color: #000; content-visibility: visible !important; }
.leaf, .leaf * { text-rendering: geometricPrecision !important; } .leaf::before { display: none !important; } * { animation: none !important; transition: none !important; }`;
document.head.append(css);
const root = createRoot(document.getElementById('root')!);
const ready = Promise.all([loadQuran(), prepareLetters(), loadFonts()]);

async function draw(look: Look, from: number, count: number): Promise<Sheet[]> {
  const edition = look === 'plates' ? '1441' : look;
  await ready;
  document.documentElement.dataset.edition = edition;
  save({ edition, way: DEFAULTS.way, tinted: look !== 'plates', hidden: FAMILIES.map((f) => f.id), sections: false });
  flushSync(() => root.render(<>{Array.from({ length: count }, (_, k) => <Leaf key={`${look}${from + k}`} page={from + k} way={DEFAULTS.way} />)}</>));
  await arrive();
  await document.fonts.ready;
  // The names of the surahs and the letters of the print come from files of their own.
  const missing = () => document.querySelector('.heading:not(:has(.name))') ?? (look === 'plates' && document.querySelector('.leaf:not(:has(.exact))'));
  for (let i = 0; missing(); i++) { if (i > 3000) throw new Error('the letters did not come'); await new Promise((r) => setTimeout(r, 10)); }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return [...document.querySelectorAll('.leaf')].map((leaf, k) => {
    const b = leaf.querySelector('.print')!.getBoundingClientRect(), pieces: Placed[] = [];
    leaf.querySelectorAll('.print > .ln').forEach((ln) => {
      const line = Math.round((ln.getBoundingClientRect().top - b.top) / (SIZE * LINE));
      for (const el of ln.querySelectorAll<HTMLElement>('.vw, .mark')) { const c = el.getBoundingClientRect(); pieces.push({ line, v: +(el.dataset.v ?? -1), w: el.className.startsWith('vw') ? +el.dataset.w! : el.dataset.v ? -1 : -2, left: c.left - b.left, right: c.right - b.left }); }
    });
    return { page: from + k, top: b.top + scrollY, left: b.left, width: b.width, height: b.height, line: SIZE * LINE, pieces };
  });
}
Object.assign(window, { draw });
