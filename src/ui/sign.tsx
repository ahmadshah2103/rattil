// The sign beside a page of the mushaf, at the line in which a juz begins or an eighth of one: a rosette with as many full petals as eighths
// of the juz lie behind, all of them where a juz begins, and its number. Where a quarter begins, buds grow out of it. The head of the page says the same in words.
import { memo, useDeferredValue, useImperativeHandle, useLayoutEffect, useRef, type CSSProperties, type Ref } from 'react';
import { DIGITS } from './digits.ts';
import { BEHIND, BUD, EIGHTHS } from './ornament.ts';
import { rowsOf } from '../lib/print.ts';
import { eighthOn, PARTS, type Eighth } from '../lib/quran.ts';

/** A number, drawn. As text it would cost a third of a second on each page in WebKit. */
function Digits({ n }: { n: number }) {
  const all = [...String(n)].map((d) => DIGITS[+d]), wide = all.reduce((s, d) => s + d[0], 0), k = n > 9 ? 0.34 : 0.4;
  let x = -wide / 2;
  return <g className="digits" transform={`translate(50 70) scale(${k}) translate(0 23)`}>{all.map(([w, d], i) => { x += w; return <path key={i} d={d} transform={`translate(${(x - w).toFixed(1)} 0)`} />; })}</g>;
}
/** The sign of this page, and beside which of its lines it stands, from 0. */
export function signOn(page: number): { x: Eighth; line: number } | null {
  const x = eighthOn(page);
  return x && { x, line: rowsOf(page).findIndex((r) => r.is === 'words' && r.pieces.some((p) => p.v === x.verse)) };
}
const Sign = memo(function Sign({ page, side = 'right' }: { page: number; side?: string }) {
  const at = signOn(page);
  if (!at) return null;
  const { x, line } = at, full = x.part ? PARTS.indexOf(x.part) : 8;
  return (
    <span className={`eighth ${side}${full === 8 ? ' whole' : ''}`} data-p={page} style={{ '--l': line } as CSSProperties} aria-hidden="true">
      <svg viewBox="0 0 100 140">
        {full % 2 === 0 && <><path d={BUD} /><path d={BUD} transform="matrix(1 0 0 -1 0 140)" /></>}
        <path className="behind" d={BEHIND} />
        {EIGHTHS.map((d, i) => <path key={i} className={i < full ? 'full' : 'bare-petal'} d={d} />)}
        <circle cx="50" cy="70" r="25" /><circle className="thin" cx="50" cy="70" r="21.6" />
        <Digits n={x.juz} />
      </svg>
    </span>
  );
});

/** On a page that is moved up and down, it moves along. */
export const SignOn = ({ page }: { page: number }) => signOn(page) && <div className="stand"><Sign page={page} /></div>;

/** What the pager tells: page `to`, counted as the pager does, is about to be in view, from one side or the other. `falls`: it goes there by itself. Or `null`: the pages lie flat. */
export type Lifted = { to: number; dir: 1 | -1; falls: boolean } | null;
/**
 * The signs of the pages in view, beside them. They are no part of the pages: each would be a layer of its own there, and all that lies over
 * it another one, and then WebKit turns a page four times slower. Those of the pages next to them are drawn already and only cannot be seen. As
 * soon as a page is lifted, the one under it shows its sign. On the side to which it falls, that is when it comes down.
 * `at`: the page or the pair of pages in view, counted from 0.
 */
export function Signs({ at, two, count, hands }: { at: number; two: boolean; count: number; hands: Ref<(x: Lifted) => void> }) {
  const box = useRef<HTMLDivElement>(null), lifted = useRef<Lifted>(null), later = useDeferredValue(at);
  const put = () => {
    const x = lifted.current;
    for (const el of box.current!.querySelectorAll<HTMLElement>('.eighth')) {
      const p = +el.dataset.p!, slot = two ? (p - 1) >> 1 : p - 1, under = !x || !two || (x.dir > 0) === (p % 2 === 0); // it lies under the one that is lifted
      el.toggleAttribute('data-on', slot === (!x ? at : under || x.falls ? x.to : x.to - x.dir));
      el.toggleAttribute('data-late', !under && x!.falls);
    }
  };
  useImperativeHandle(hands, () => (x) => { lifted.current = x; put(); });
  useLayoutEffect(put);
  const slots = [...new Set([at, later - 1, later, later + 1])].filter((k) => k >= 0 && k < count).sort((a, b) => a - b);
  return <div ref={box} className="signs"><div className="spread"><div className="stand">{slots.flatMap((k) => (two ? [2 * k + 1, 2 * k + 2] : [k + 1])).map((p) => <Sign key={p} page={p} side={two && p % 2 === 0 ? 'left' : 'right'} />)}</div></div></div>;
}
