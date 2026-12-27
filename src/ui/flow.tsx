// A list without an end, like all verses of the Quran one below the other. Only those near the view are written. How high the others are is not
// known before they are, so nothing is counted from the top of the list: all is laid out from one thing that keeps its place on the screen.
// Whatever is written above it, or changes there, moves away upwards. Once the view is still, everything is put where it belongs.
import { memo, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { Lane } from './lane.ts';

/** Where the view is: at `i`, whose top is so many points below the bars at the top, or above them when that is negative. */
export interface Place { i: number; off: number }
/** Without `off`: where such a thing rests, see `rest`. */
export type Goal = { i: number; off?: number };
export interface FlowHands {
  /** Goes there. `gently`: what is near already is scrolled to. */
  show(p: Goal, gently?: boolean): void;
  /** This one keeps its place when the lines are set anew, and not the first one in view. `top`: its upper edge does, however much is added below. */
  hold(i: number, top?: boolean): void;
  place(): Place;
}
interface Props {
  count: number;
  /** Roughly how high one is, in points. */
  guess: (i: number) => number;
  draw: (i: number) => ReactNode;
  start: Goal;
  /** Where the top of one of this height belongs in a view of that height, from the top of the view. */
  rest?: (high: number, view: number) => number;
  /** So much of the view is covered at the top and at the bottom. */
  over: number; under: number;
  /** What is in view now, from one to another. Not more often than needed to follow it. */
  onMove?: (from: number, to: number, at: Place) => void;
  /** So many screens are written above and below the view. */
  above?: number; below?: number;
  label: string;
  className?: string;
  hands: Ref<FlowHands>;
}
/** What was written stays for so many screens more. While nothing moves, that far is written ahead, one by one, so that whoever pushes the
 *  list meets what is there already. `REST`: milliseconds between two of them. */
const MORE = 0.9, REST = 90;
/** So much of a screen above and below the view has to be written in any case. */
const FIRST = 0.2;
/** Milliseconds without a movement until the view counts as still, and between two reports of where it is. */
const STILL = 160, TELL = 180;
/** Of the first one in view at least so much is to be seen: less is only the space between two. */
const LEAST = 24;

export const Flow = memo(function Flow({ count, guess, draw, start, rest = () => over, over, under, onMove, above: ABOVE = 0.7, below: BELOW = 1.3, label, className = '', hands }: Props) {
  const box = useRef<HTMLDivElement>(null), room = useRef<HTMLDivElement>(null), props = useRef({ over, under, onMove, rest });
  props.current = { over, under, onMove, rest };
  const [lane] = useState(() => new Lane(count, guess));
  const [[from, to], setRange] = useState(() => lane.around(start.i, start.off ?? 0, innerHeight * Math.min(ABOVE, FIRST), innerHeight)); // the rest is written once this is there
  const me = useRef({ from, to, at: { i: start.i, off: start.off ?? 0, high: 0, rests: start.off === undefined }, put: -1, tops: new Map<number, number>(), moving: false, touched: false, idle: 0, told: 0, telling: 0, next: 0, width: 0, view: 0 });
  me.current.from = from; me.current.to = to;

  const parts = () => [...room.current!.children] as HTMLElement[];
  const [does] = useState(() => {
    const top = (i: number) => me.current.tops.get(i)!;
    const put = (el: HTMLElement, y: number) => { const i = +el.dataset.i!; if (me.current.tops.get(i) !== y) { me.current.tops.set(i, y); el.style.top = `${y}px`; } };
    const home = (high: number, view: number) => props.current.rest(high, view) - props.current.over;
    /** Lays out what is written, from the one that keeps its place. */
    const lay = () => {
      const m = me.current, el = box.current;
      if (!el?.offsetWidth) return;
      if (m.at.i < m.from || m.at.i > m.to) return; // it goes to a place that is about to be written
      if (m.width !== el.offsetWidth) { if (m.width) lane.forget(); m.width = el.offsetWidth; }
      const all = parts(), { at } = m;
      for (const x of all) lane.measured(+x.dataset.i!, x.offsetHeight);
      for (const i of m.tops.keys()) if (i < m.from || i > m.to) m.tops.delete(i);
      const high = lane.size(at.i);
      // What rests keeps its place while bars come and go. Only a view of quite another size sets it anew.
      if (at.rests) { if (at.high !== high || Math.abs(el.clientHeight - m.view) > 100) { at.off = home(high, el.clientHeight); m.view = el.clientHeight; } }
      else if (at.off < 0 && at.high && at.high !== high) at.off *= high / at.high; // as far within it as before
      at.high = high;
      let y = el.scrollTop + props.current.over + at.off;
      const k = at.i - m.from;
      for (let i = k; i < all.length; i++) { put(all[i], y); y += lane.size(m.from + i); }
      size(y);
      y = top(at.i);
      for (let i = k - 1; i >= 0; i--) { y -= lane.size(m.from + i); put(all[i], y); }
      if (!m.moving || !m.from) settle();
    };
    const size = (end: number) => { const m = me.current; room.current!.style.height = `${end + lane.between(m.to + 1, count) + props.current.under}px`; };
    /** The view is still, or at the beginning: all of it goes where it belongs, and the view goes along, so nothing is seen of it. */
    const settle = () => {
      const m = me.current, d = Math.round(props.current.over + lane.between(0, m.from) - top(m.from)), at = box.current!.scrollTop;
      if (!d) return;
      for (const x of parts()) put(x, top(+x.dataset.i!) + d);
      size(top(m.to) + lane.size(m.to));
      box.current!.scrollTop = at + d;
      m.put = box.current!.scrollTop;
      m.at.off = top(m.at.i) - box.current!.scrollTop - props.current.over;
    };
    /** What is in view: the first one, and the last. */
    const seen = (): [number, number] => {
      const m = me.current, a = box.current!.scrollTop + props.current.over, b = box.current!.scrollTop + box.current!.clientHeight - props.current.under;
      let i = m.from, j;
      while (i < m.to && top(i) + lane.size(i) <= a + LEAST) i++;
      for (j = i; j < m.to && top(j + 1) < b - 40;) j++;
      return [i, j];
    };
    const tell = () => { const m = me.current; clearTimeout(m.telling); m.telling = 0; m.told = performance.now(); if (!box.current?.offsetWidth) return; const [a, b] = seen(); props.current.onMove?.(a, b, { i: a, off: top(a) - box.current.scrollTop - props.current.over }); };
    /** Writes what the view comes near to. */
    const need = () => {
      const m = me.current, h = box.current!.clientHeight, [a, b] = lane.around(m.at.i, m.at.off, h * ABOVE, h * BELOW);
      if (a >= m.from && b <= m.to) return;
      // Only what is about to be seen has to be there at once. What is farther away comes one by one, or else a frame would have to wait for many of them.
      const [c, d] = lane.around(m.at.i, m.at.off, h * Math.min(ABOVE, FIRST), h * Math.min(BELOW, 1 + FIRST)), [e, f] = lane.around(m.at.i, m.at.off, h * (ABOVE + MORE), h * (BELOW + MORE));
      setRange([Math.max(e, Math.min(c, a < m.from ? m.from - 1 : m.from)), Math.min(f, Math.max(d, b > m.to ? m.to + 1 : m.to))]);
    };
    /** Nothing moves: one more is written, above or below, whichever is nearer to the view. */
    const ahead = () => {
      const m = me.current;
      clearTimeout(m.next);
      m.next = window.setTimeout(() => {
        const h = box.current?.offsetWidth ? box.current.clientHeight : 0;
        if (!h || m.moving || m.touched) return;
        const [c, d] = lane.around(m.at.i, m.at.off, h * (ABOVE + MORE), h * (BELOW + MORE));
        if (d > m.to) setRange([m.from, m.to + 1]); else if (c < m.from) setRange([m.from - 1, m.to]); else return;
        ahead();
      }, REST);
    };
    const still = () => { const m = me.current; if (m.touched) { m.idle = window.setTimeout(still, STILL); return; } m.moving = false; if (!box.current?.offsetWidth) return; settle(); tell(); ahead(); };
    const scrolled = () => {
      const m = me.current, el = box.current!;
      if (!el.offsetWidth) return;
      if (Math.abs(el.scrollTop - m.put) < 1) { m.put = -1; return; } // the list itself has put it there
      m.put = -1;
      m.moving = true;
      clearTimeout(m.next);
      clearTimeout(m.idle); m.idle = window.setTimeout(still, STILL);
      const y = el.scrollTop + props.current.over, last = top(m.to) + lane.size(m.to);
      if (y < top(m.from) || y >= last) { m.at = { i: lane.at(el.scrollTop), off: 0, high: 0, rests: false }; if (m.at.i < m.from || m.at.i > m.to) { m.moving = false; go(m.at); return; } } // farther than anything is written
      const [i] = seen();
      m.at = { i, off: top(i) - y, high: lane.size(i), rests: false };
      need();
      if (performance.now() - m.told > TELL) tell(); else m.telling ||= window.setTimeout(tell, TELL);
    };
    const go = ({ i, off: at }: Goal) => {
      const m = me.current, h = box.current!.clientHeight, off = at ?? home(lane.size(i), h);
      m.at = { i, off, high: 0, rests: at === undefined };
      const next = lane.around(i, off, h * ABOVE, h * BELOW);
      if (next[0] < m.from || next[1] > m.to) setRange(next); else lay();
      clearTimeout(m.telling); m.telling = window.setTimeout(tell, 40);
      ahead();
    };
    const show = (p: Goal, gently = false) => {
      const m = me.current, el = box.current!, h = el.clientHeight;
      if (!el.offsetWidth) { m.at = { i: p.i, off: p.off ?? 0, high: 0, rests: p.off === undefined }; setRange(lane.around(p.i, p.off ?? 0, innerHeight * ABOVE, innerHeight * BELOW)); return; }
      const y = m.tops.has(p.i) ? top(p.i) - props.current.over - (p.off ?? home(lane.size(p.i), h)) : NaN;
      if (gently && Math.abs(y - el.scrollTop) < h * 1.5) { el.scrollTo({ top: y, behavior: 'smooth' }); return; }
      m.moving = false;
      go(p);
    };
    const hold = (i: number, edge = false) => { const m = me.current; if (m.tops.has(i)) m.at = { i, off: top(i) - box.current!.scrollTop - props.current.over, high: edge ? 0 : lane.size(i), rests: false }; };
    return { lay, scrolled, need, tell, show, hold, seen, ahead };
  });
  useImperativeHandle(hands, () => ({ show: does.show, hold: does.hold, place: () => ({ i: me.current.at.i, off: me.current.at.off }) }), [does]);

  // Every change in what is written, before it is seen. Later it can still change in height, with a font or a translation that comes.
  const sizes = useRef<ResizeObserver>(null);
  useLayoutEffect(() => {
    const m = me.current, ro = (sizes.current = new ResizeObserver(() => { does.lay(); if (box.current?.offsetWidth) does.need(); }));
    ro.observe(box.current!);
    const el = box.current!, down = () => { m.touched = true; }, up = () => { m.touched = false; };
    el.addEventListener('touchstart', down, { passive: true });
    for (const e of ['touchend', 'touchcancel']) el.addEventListener(e, up, { passive: true });
    return () => { ro.disconnect(); clearTimeout(m.idle); clearTimeout(m.telling); clearTimeout(m.next); m.telling = 0; m.moving = m.touched = false; m.tops.clear(); el.removeEventListener('touchstart', down); for (const e of ['touchend', 'touchcancel']) el.removeEventListener(e, up); };
  }, [does]);
  useLayoutEffect(() => { for (const x of parts()) sizes.current!.observe(x); does.lay(); }, [from, to, does, over, under]);
  useEffect(() => { does.tell(); const t = setTimeout(does.ahead, 600); return () => clearTimeout(t); }, [does]);
  return (
    <div ref={box} className="pane" data-now="" role="group" aria-label={label} onScroll={does.scrolled}>
      <div ref={room} className={`lane ${className}`}>{Array.from({ length: to - from + 1 }, (_, k) => <div key={from + k} data-i={from + k}>{draw(from + k)}</div>)}</div>
    </div>
  );
});
