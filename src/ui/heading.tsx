// The head of a surah: its name in an ornament, one line of the page high. The name is that of the 1441H print, in the hand of its
// calligrapher. Until that is loaded the font writes it.
import { useId } from 'react';
import { EM, useAround } from '../lib/plates.ts';
import { headOf } from '../lib/print.ts';
import { useSettings } from '../lib/store.ts';
import { BETWEEN as GAP, inkOf, spaced } from './pen.ts';
import { BETWEEN, FIELD, FLOWERS, HEART, LEAVES, PETALS, RIM, STAR, STEM } from './ornament.ts';

/** Room for the letters, in the size of the page's: the height between the lines, and the width between the lobes. */
const HIGH = 1.47, WIDE = 5.05, LARGE = 1.14;
/** Names have the same size and the same base line, unless one reaches so high or so low that it would touch the ornament. */
function fit(surah: number) {
  const { width, above, below, base } = inkOf(surah), size = Math.min(LARGE, HIGH / (above + below), WIDE / width), room = HIGH / 2;
  const down = Math.min(room - below * size, Math.max(above * size - room, LARGE * 0.255)); // where the base line is, below the middle
  return { fontSize: `${size.toFixed(3)}em`, wordSpacing: spaced(GAP), transform: `translateY(${(down / size - base).toFixed(3)}em)` };
}

/** `down`: by how much the ornament stands lower than the middle of its line. */
export function Heading({ surah, down = 0 }: { surah: number; down?: number }) {
  useSettings(); // the two prints have letters of their own
  const name = useAround()?.name(surah), id = useId(), left = `${id}l`, quarter = `${id}q`, half = `${id}h`;
  return (
    <div className="heading" style={down ? { top: `${down}em` } : undefined} lang="ar" dir="rtl">
      <svg viewBox="0 0 888 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <g id={quarter}><path className="orn-stem" d={STEM} /><path d={LEAVES + FLOWERS} /></g>
          <g id={left}>
            <use href={`#${quarter}`} /><use href={`#${quarter}`} transform="matrix(1 0 0 -1 0 100)" /><path d={BETWEEN} />
            <circle className="orn-line orn-plain" cx="49" cy="50" r="33.5" /><path className="orn-petals" d={PETALS} /><circle className="orn-line orn-plain" cx="49" cy="50" r="17.5" /><path d={STAR} /><path className="orn-plain" d={HEART} />
          </g>
          <path id={half} d={FIELD} />
        </defs>
        <rect className="orn-line orn-tint" x="1.4" y="3.5" width="885.2" height="93" rx="9" /><rect className="orn-line orn-beads" x="5.6" y="7.7" width="876.8" height="84.6" rx="5.5" /><rect className="orn-line orn-thin" x="9.8" y="11.9" width="868.4" height="76.2" rx="3" />
        <use href={`#${left}`} /><use href={`#${left}`} transform="matrix(-1 0 0 1 888 0)" />
        <g className="orn-outer"><use href={`#${half}`} /><use href={`#${half}`} transform="matrix(-1 0 0 1 888 0)" /></g>
        <g className="orn-inner"><use href={`#${half}`} /><use href={`#${half}`} transform="matrix(-1 0 0 1 888 0)" /></g>
        <path className="orn-line orn-thin" d={RIM} /><path className="orn-line orn-thin" d={RIM} transform="matrix(-1 0 0 1 888 0)" />
      </svg>
      {name ? <svg className="name" viewBox={`0 0 ${EM.toFixed(1)} ${EM.toFixed(1)}`} role="img" aria-label={headOf(surah)}><path d={name.d} transform={`translate(${name.x} 0)`} /></svg> : <b style={fit(surah)}>{headOf(surah)}</b>}
    </div>
  );
}
