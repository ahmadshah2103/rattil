import { useLayoutEffect, useRef } from 'react';
import { Art, readTones } from './strand.ts';
import type { Family } from '../lib/rules.ts';

/** A pill on its own, to show a length: in a list, or beside another one. `value`: how many of its counts are full. */
export function Pill({ family, n, value = n, act = '', k = 1 }: { family: Family; n: number; value?: number; act?: string; k?: number }) {
  const svg = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const e = svg.current!, bounce = family === 'bounce';
    const draw = () => {
      e.replaceChildren(); readTones(e);
      const art = new Art(e, { n: bounce ? 1 : n, act, bounce, hue: family }, k, false, false), w = art.long(value), h = 2 * art.pill.h + 2;
      art.draw({ v: value, live: 0, give: 0, loud: 0, t: 0, tone: 1, hop: 0, pointer: null, neck: null });
      e.setAttribute('viewBox', `0 ${-h / 2} ${w} ${h}`); e.setAttribute('width', w.toFixed(1)); e.setAttribute('height', String(h));
    };
    draw();
    document.fonts.addEventListener('loadingdone', draw);
    return () => document.fonts.removeEventListener('loadingdone', draw);
  }, [family, n, value, act, k]);
  return <svg ref={svg} className={`alone-pill${k < 0.85 ? ' tiny' : ''}`} aria-hidden="true" />;
}
