// The verses, one below the other, for the thumb to move. Each is written as it always is, with all that stands under its letters, so nothing
// opens or grows when they come to rest: the one in the middle is bright, and that is the one that is recited. Across the ends of the surahs.
import { createContext, memo, use, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { Flow, type FlowHands } from './flow.tsx';
import { headOf } from '../lib/print.ts';
import { place, Q, roughly, title } from '../lib/quran.ts';
import { numbered, numberOf, spotsInAll, type Spot } from '../lib/spot.ts';

/** What passes the middle while the verses are moved. */
export class Passing {
  at: Spot | null = null;
  private subs = new Set<() => void>();
  watch = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
  now = () => this.at;
  tell(x: Spot | null) { if (this.at !== x) { this.at = x; this.subs.forEach((f) => f()); } }
}

const calm = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)');
/** What stays free above and below the verse, for the edges where the text fades away. */
const OVER = 30, UNDER = 34;
/** So far down the view, as a share of it, the first verse of all begins, and so much is left under the last one: each can stand in the middle. */
const EDGE = 0.42;
/** Milliseconds without a movement until the verse in the middle is the open one. */
const REST = 130;
/** Roughly how high a part is, before it is seen: by its words. */
const guess = (n: number) => { const [i, p] = numbered(n); return 130 + 46 * roughly(i, p) + (p || place(i).a > 1 ? 0 : 90); };

const Hands = createContext<Motion>(null!);
/** One of them. `open`: it is the one that is recited. */
export function Item({ at, open, still, children }: { at: Spot; open: boolean; still: boolean; children: ReactNode }) {
  const motion = use(Hands), el = useRef<HTMLDivElement>(null), n = numberOf(at), { s, a } = place(at[0]);
  useLayoutEffect(() => motion.written(n, el.current!), [motion, n]);
  // Another verse than the open one: whatever is pressed on it, it comes to the middle.
  const hold = (e: PointerEvent | MouseEvent) => { if (!open) e.stopPropagation(); };
  return (
    <div ref={el} className="one" role="group" aria-label={title(at[0])} data-open={open || undefined} onPointerDownCapture={hold}
      onClickCapture={(e) => { if (open) return; e.preventDefault(); e.stopPropagation(); if (!still) motion.tapped(n); }}>
      {a === 1 && !at[1] && <Gate s={s} />}
      {children}
    </div>
  );
}
const Gate = memo(function Gate({ s }: { s: number }) {
  return <div className="gate"><span className="ar">{headOf(s)}</span><span>{Q.surahs[s - 1].name}</span></div>;
});

/** `still`: somebody recites, so no other verse opens. `more`: changes when something was added below the open verse, and is empty if there is
 *  nothing. `draw`: always the same function. What it draws knows by itself what the open verse is. */
export function River({ at, still, more, passing, draw, onOpen }: { at: Spot; still: boolean; more: string; passing: Passing; draw: (n: number) => ReactNode; onOpen: (x: Spot) => void }) {
  const n = numberOf(at), stage = useRef<HTMLElement>(null), hands = useRef<FlowHands>(null), [start] = useState({ i: n }), [high, setHigh] = useState(() => Math.round(innerHeight * 0.7)), [motion] = useState(() => new Motion(passing, n));
  useLayoutEffect(() => { motion.set(still, onOpen); });
  useLayoutEffect(() => {
    const el = stage.current!, look = () => { const h = el.clientHeight; if (h) setHigh((was) => (Math.abs(h - was) > 100 ? h : was)); }, // bars that come and go move nothing
       ro = new ResizeObserver(look), end = motion.begin(el.querySelector<HTMLElement>('.pane')!, hands.current!);
    look(); ro.observe(el);
    return () => { ro.disconnect(); end(); };
  }, [motion]);
  useLayoutEffect(() => { motion.open(n); }, [motion, n]);
  useLayoutEffect(() => { if (still) motion.home(); }, [motion, still]);
  useLayoutEffect(() => { if (more) return motion.added(); }, [motion, more]);
  useLayoutEffect(() => { motion.again(); }, [motion, high]);
  const edge = Math.round(high * EDGE);
  return (
    <section className={`stage${still ? ' still' : ''}`} ref={stage}>
      <Hands value={motion}><Flow count={spotsInAll()} guess={guess} draw={draw} start={start} rest={rest} over={edge} under={edge} above={0.95} below={1.15} label="Verses" className="stream" hands={hands} /></Hands>
    </section>
  );
}
/** One that fits stands in the middle, and a long one begins at the top. */
const rest = (h: number, view: number) => { const free = view - OVER - UNDER; return Math.round(h < free ? OVER + (free - h) / 2 : OVER); };

/** Knows which verse is in the middle, lights it, and opens it when they rest. */
class Motion {
  private box: HTMLElement | null = null; private flow?: FlowHands; private readonly passing: Passing;
  private still = false; private onOpen: (x: Spot) => void = () => {};
  private readonly all = new Map<number, HTMLElement>();
  /** The one that is open, and the one that is lit. While the page itself moves them, that is where it goes. */
  private n: number; private lit = -1; private led = false;
  private last = 0; private timer = 0;
  constructor(passing: Passing, n: number) { this.passing = passing; this.n = n; }

  set(still: boolean, onOpen: (x: Spot) => void) { this.still = still; this.onOpen = onOpen; }
  written(n: number, el: HTMLElement) { this.all.set(n, el); el.toggleAttribute('data-near', n === this.lit); return () => { if (this.all.get(n) === el) this.all.delete(n); }; }
  private light(n: number) { if (n === this.lit) return; this.all.get(this.lit)?.removeAttribute('data-near'); this.all.get(n)?.setAttribute('data-near', ''); this.lit = n; }
  /** The verse was opened: from here, by a button, or by whoever recites. */
  open(n: number) {
    const was = this.lit;
    this.n = n; this.light(n);
    if (was >= 0 && was !== n) this.show();
  }
  /** The view has quite another size. */
  again() { this.flow?.show({ i: this.n }); }
  private show() { this.led = true; this.flow?.show({ i: this.n }, !calm?.matches); }
  /** A tap on another verse. While they still glide, it only stops them, as everywhere on a phone. */
  tapped(n: number) { if (performance.now() - this.last > 90) { clearTimeout(this.timer); this.passing.tell(null); this.onOpen(numbered(n)); } }
  private sides(n: number): [number, number, number] { const b = this.box!.getBoundingClientRect(), r = this.all.get(n)!.getBoundingClientRect(); return [r.top - b.top, r.bottom - b.top, b.height]; }
  /** Somebody begins to recite: the open verse comes back if a part of it is out of view. In a long one, the line that is recited does. */
  home() { if (!this.box || !this.all.has(this.n)) return; const [a, b, h] = this.sides(this.n); if ((a < OVER - 1 || b > h - UNDER + 1) && (b - a <= h - OVER - UNDER || b < h / 2 || a > h / 2)) this.show(); }
  /** Something stands below the open verse now. The verse keeps its place, unless there is no room for what was added. */
  added() {
    if (!this.box) return;
    this.flow?.hold(this.n, true);
    const raf = requestAnimationFrame(() => {
      if (!this.box || !this.all.has(this.n)) return;
      const [a, b, h] = this.sides(this.n), by = Math.min(b - (h - UNDER), a - OVER);
      if (by > 1) { this.led = true; this.box.scrollBy({ top: by, behavior: calm?.matches ? 'instant' : 'smooth' }); }
    });
    return () => cancelAnimationFrame(raf);
  }

  begin(box: HTMLElement, flow: FlowHands) {
    this.box = box; this.flow = flow;
    let finger = false;
    const nearest = () => {
      const b = box.getBoundingClientRect(), mid = b.top + OVER + (b.height - OVER - UNDER) / 2;
      let best = this.n, far = Infinity;
      for (const [n, el] of this.all) { const r = el.getBoundingClientRect(), d = Math.max(r.top - mid, mid - r.bottom, 0); if (d < far) { far = d; best = n; } }
      return best;
    };
    const moved = () => {
      if (!box.offsetWidth) return;
      this.last = performance.now();
      if (!this.led && !this.still) { const n = nearest(); if (n !== this.lit) { this.light(n); this.passing.tell(n === this.n ? null : numbered(n)); } }
      clearTimeout(this.timer); this.timer = window.setTimeout(rests, REST);
    };
    const rests = () => {
      if (finger) { this.timer = window.setTimeout(rests, REST); return; }
      this.led = false;
      this.passing.tell(null);
      if (this.lit !== this.n) { if (this.still) this.light(this.n); else this.onOpen(numbered(this.lit)); }
    };
    // From here on it is the reader who moves them.
    const down = () => { finger = true; this.led = false; }, up = () => { finger = false; }, push = () => { this.led = false; };
    box.addEventListener('scroll', moved, { passive: true });
    box.addEventListener('wheel', push, { passive: true });
    box.addEventListener('touchstart', down, { passive: true });
    for (const t of ['touchend', 'touchcancel']) box.addEventListener(t, up, { passive: true });
    return () => {
      clearTimeout(this.timer); this.passing.tell(null); this.light(this.n); this.led = false; this.box = null;
      box.removeEventListener('scroll', moved); box.removeEventListener('wheel', push); box.removeEventListener('touchstart', down);
      for (const t of ['touchend', 'touchcancel']) box.removeEventListener(t, up);
    };
  }
}
