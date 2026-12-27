// The pages of a mushaf, from right to left. The one in view is written, and while nothing happens also those beside it: they wait drawn
// already, and only have to be moved. A page is taken at its nearest corner, by a finger, the mouse or two fingers on a trackpad, and turned
// like paper. With a button or a key it does the same by itself. Where there are no pages of paper, the next ones slide in.
import { memo, startTransition, useDeferredValue, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { call, native, SYSTEM } from '../lib/native.ts';
import { FLICK, Push, type Told } from './push.ts';
import type { Lifted } from './sign.tsx';
import { Turn } from './turn.ts';

const calm = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)');
/** So far a page has to be turned to fall to the other side when it is let go. */
const OVER = 0.3;
/** From here on one sees what lies under it, at the outer edge. A single page has its sign at the other edge: there it only changes once the page would go over. */
const LIFTED = 0.1;
const SLIDE = { duration: 260, easing: 'cubic-bezier(.25, .75, .25, 1)' } as const;
/** So many panes on each side of the page in view: one may still be on its way out when the next is turned. */
const PANES = 2;
/** An iPhone takes a swipe that begins so near the edge of the screen for “Back”. In a mushaf that is where a thumb begins to turn the page. */
const EDGE = 26, iphone = typeof window !== 'undefined' && 'GestureEvent' in window && navigator.maxTouchPoints > 0;

/** Pages of paper wait in their place, on top of the one in view, and drawn already. They only cannot be seen. From that to this nothing is
    drawn anew, while all the way to 0 or 1 would have WebKit draw the whole page once more. */
export const [GONE, SEEN] = ['.001', '.999'];
/** Where a page is when it is `x` pages away. Those next to the one in view reach into it by one point, or else they would only be drawn when
    they are needed. Nothing but this changes when a page is turned: anything else would have them drawn once more. */
const away = (x: number) => (x ? `translate3d(calc(${(x * 100).toFixed(3)}% - ${x.toFixed(3)}px), 0, 0)` : 'translate3d(0, 0, 0)');

/** Pages that are not seen yet are written a third at a time: so a hand, or a key, never has to wait for more than that. How much of them there is
    is told by one number, in which a third of the right one counts 1, and one of the left one 4. */
export const RIGHT = 1, LEFT = 4, THIRDS = 3;
export const written = (on: number, side: number) => Math.floor(on / side) % 4;
type Draw = (k: number, on: number) => ReactNode;
const Slot = memo(function Slot({ k, on, now, draw }: { k: number; on: number; now: boolean; draw: Draw }) {
  const later = useDeferredValue(draw); // what changes on all pages, changes first on the one in view
  return <div className="pane" data-k={k} data-now={now ? '' : undefined} aria-hidden={!now}>{(now ? draw : later)(k, on)}</div>;
}, (a, b) => a.on === b.on && a.now === b.now && (!a.on || a.draw === b.draw));

/** What the one who turns the pages needs to tell. `quick`: the next page comes at once, without a movement. `busy`: the last one has not been seen yet. */
export interface Turning { quick: boolean; busy: boolean }
/** `at`: the page in view, counted from 0. `two`: two of them lie side by side. `onDrag`: a finger moves them. `paper`: they are turned like paper. `whole`: the bars are gone, and a page has the whole screen. `onLift`: which page is about to be seen, while one is held or falls. */
export function Pager({ count, at, two, onAt, onDrag, onLift, draw, label, turning, paper, whole }: { paper: boolean; whole: boolean; count: number; at: number; two: boolean; onAt: (k: number) => void; onDrag?: () => void; onLift: (x: Lifted) => void; draw: Draw; label: string; turning: RefObject<Turning> }) {
  const box = useRef<HTMLDivElement>(null), now = useRef({ at, count, two, onAt, onDrag, onLift, paper, whole });
  now.current = { at, count, two, onAt, onDrag, onLift, paper, whole };
  /** What is written, besides the page in view. */
  const [ready, setReady] = useState<Record<number, number>>({}), way = useRef(1), there = useRef(ready), full = THIRDS * (two ? RIGHT + LEFT : RIGHT);
  there.current = ready;
  /** Where the view is: at a page, or between two. `run`: it moves by itself, from one place to another. */
  const view = useRef({ at, target: at, count, run: null as { by: Animation[]; from: number } | null, shown: false });

  const panes = () => [...box.current!.querySelectorAll<HTMLElement>(':scope > .pane')];
  /** Whether a page has the whole screen is up to each of them, for when that changes it is drawn anew. The one in view does so at once. */
  const dress = (p: HTMLElement | null | undefined) => { p?.classList.toggle('unbarred', now.current.whole); };
  /** The view is there now, or on its way to it. */
  const position = () => {
    const { at, run, target } = view.current;
    return run ? run.from + (target - run.from) * (run.by[0]?.effect?.getComputedTiming().progress ?? 1) : at;
  };
  /** Of pages of paper the one in view lies at the bottom, and those beside it above: so the next one only has to be moved to where it is seen.
      What is there already keeps its place, for as soon as that changes, WebKit draws it anew. `lift`: those that have to lie above now. */
  const stack = (at: number, ...lift: number[]) => {
    const lies = new Map(panes().map((p) => [+p.dataset.k!, p])), z = (p?: HTMLElement) => +(p?.style.zIndex || 0), base = z(lies.get(at)) || 1;
    for (const [k, p] of lies) { const by = Math.abs(k - at); if (!z(p) || (lift.includes(k) && z(p) <= base)) p.style.zIndex = String(base + by); }
  };
  const stop = () => { const v = view.current; v.run?.by.forEach((a) => { a.onfinish = null; a.cancel(); }); v.run = null; };
  /** Puts the view at a page, or between two, under a finger. */
  const hold = (pos: number) => {
    stop();
    view.current.at = pos;
    if (now.current.paper) stack(pos);
    const { paper } = now.current;
    for (const p of panes()) { const x = pos - +p.dataset.k!; p.style.transform = paper ? '' : away(x); p.style.opacity = !paper ? '' : x ? GONE : SEEN; p.classList.toggle('aside', paper && !!x); }
  };
  /** The page that is held, or falls. */
  const turn = useRef<Turn | null>(null);
  /** Tells what lies beside the pages. `falls`: this one goes over now, whether somebody watches it or not. */
  const told = useRef(''), lift = (falls = false) => {
    const t = turn.current, on = !!t && (falls || (!t.falls && t.far > (now.current.two ? LIFTED : OVER))), what = on ? `${t.to} ${falls}` : '';
    if (what === told.current) return;
    told.current = what;
    now.current.onLift(on ? { to: t.to, dir: t.to > view.current.target ? 1 : -1, falls } : null);
  };
  /** They lie flat again, and page `at` is the one in view. */
  const flat = (at: number) => { turn.current?.end(box.current!); turn.current = null; view.current.target = at; hold(at); lift(); };
  /** Takes the page in view at a corner, to turn it `by` one page. `y`: where on the screen that corner should be near to. */
  const take = (by: number, y: number) => {
    const { target } = view.current, to = target + by;
    if (turn.current) flat(target);
    if (to < 0 || to >= now.current.count) return;
    // After some quick ones it may not even be known yet which page is in view by now.
    if (!box.current!.querySelector(`:scope > .pane[data-k="${to}"]`)) flushSync(() => now.current.onAt(target));
    dress(panes().find((p) => +p.dataset.k! === to));
    stack(target, to);
    // Should the next page not be written yet, it is empty paper until then: the hand does not wait for it.
    turn.current = Turn.take(box.current!, target, to, y);
  };
  /** Lets go of it. `speed`: how fast it was moved, towards the other side. */
  const letGo = (speed: number) => {
    const t = turn.current;
    if (!t || t.falls) return;
    const go = speed > FLICK || (speed > -FLICK && t.far > OVER), to = go ? t.to : view.current.target;
    lift(go);
    if (calm?.matches) flat(to); else t.fall(go, () => flat(to));
    if (go) { view.current.target = to; now.current.onAt(to); }
  };
  const rest = () => { const v = view.current; stop(); v.at = v.target; for (const p of panes()) if (+p.dataset.k! !== v.target && p.scrollTop) p.scrollTop = 0; }; // the others begin at their top when they are turned to again
  const slide = (from: number, to: number) => {
    const v = view.current, by: Animation[] = [];
    stop();
    v.target = to; v.at = from;
    dress(panes().find((p) => +p.dataset.k! === to));
    for (const p of panes()) {
      const k = +p.dataset.k!, a = from - k, b = to - k;
      p.style.transform = away(b);
      if (Math.min(a, b) < 1 && Math.max(a, b) > -1) by.push(p.animate({ transform: [away(a), away(b)] }, SLIDE));
    }
    v.run = { by, from };
    if (by[0]) by[0].onfinish = rest; else rest();
  };
  /** Whoever goes on with Tab must not come to a page that is not in view. To keep the others out takes a while, so it is only done then. */
  const tabs = useRef(false), guard = () => { for (const p of panes()) p.inert = tabs.current && p.dataset.now === undefined; };

  useLayoutEffect(() => { for (const p of panes()) if (p.dataset.now !== undefined || !p.querySelector('.ln')) dress(p); }); // an empty one costs nothing
  useEffect(() => { // and those beside it one after another, once the bars are gone
    let id = 0;
    const next = () => {
      const p = panes().find((p) => p.classList.contains('unbarred') !== whole);
      if (p && !turn.current && !view.current.run) dress(p);
      if (p) id = window.setTimeout(next, 120);
    };
    id = window.setTimeout(next, 450);
    return () => clearTimeout(id);
  }, [whole]); // eslint-disable-line react-hooks/exhaustive-deps
  // Shown, or turned to.
  useLayoutEffect(() => {
    const v = view.current, was = v.target, t = turning.current, quick = t.quick || !v.shown || v.count !== count || !!calm?.matches || !box.current!.offsetWidth;
    t.quick = false; t.busy = true;
    const raf = requestAnimationFrame(() => setTimeout(() => { t.busy = false; }));
    v.shown = true; v.count = count;
    if (at !== was) way.current = Math.sign(at - was);
    if (quick || Math.abs(at - was) > 1) { flat(at); rest(); } else if (paper) {
      // Nobody held it: it goes over by itself, from its lower corner. What was still on its way lies flat at once.
      if (at !== was) { take(at - was, innerHeight); if (turn.current) { lift(true); v.target = at; turn.current.fall(true, () => flat(at), true); } else flat(at); } else if (!turn.current) flat(at);
    } else if (at !== was || position() !== at) slide(Math.max(at - PANES, Math.min(at + PANES, position())), at);
    guard();
    return () => cancelAnimationFrame(raf);
  }, [at, count]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { flat(view.current.target); }, [paper]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // our app for the Mac says what two fingers do, for as long as somebody wants to know
    if (!paper || !native || SYSTEM !== 'mac') return;
    const want = (on: boolean) => void call('fingers', { on }).catch((e) => console.warn(e));
    want(true);
    return () => want(false);
  }, [paper]);
  useLayoutEffect(() => () => { turn.current?.end(box.current!); turn.current = null; stop(); view.current.shown = false; setReady({}); }, []); // the others are written anew when this is shown again: then one page is there at once
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Tab' && !tabs.current) { tabs.current = true; guard(); } }, down = () => { tabs.current = false; };
    document.addEventListener('keydown', key, true); document.addEventListener('pointerdown', down, true);
    return () => { document.removeEventListener('keydown', key, true); document.removeEventListener('pointerdown', down, true); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // The others are written one after another, first where the reader is going.
  useEffect(() => {
    const d = way.current, k = [at + d, at + 2 * d, at - d].find((k) => k >= 0 && k < count && ready[k] !== full);
    if (k === undefined) { // all is written: then what has been turned gets its place above the page in view
      const id = window.setTimeout(() => { if (now.current.paper && !turn.current && !view.current.run) stack(at, at - 1, at + 1); }, 1200);
      return () => clearTimeout(id);
    }
    const has = ready[k] ?? 0, first = two && k > at ? LEFT : RIGHT, side = written(has, first) < THIRDS ? first : LEFT + RIGHT - first; // the one that is seen first
    const on = has + side, hurry = k === at + d; // that one may be turned to any moment
    let id = 0;
    const soon = () => { id = window.setTimeout(() => {
      // Nothing else is done while a page is held or falls, unless this is the one that is missing there, or is about to be.
      const t = turn.current;
      if (t && t.to !== k && !(t.falls && k === at + d)) { soon(); return; }
      const write = () => startTransition(() => setReady((r) => ({ ...Object.fromEntries(Object.entries(r).filter(([k]) => Math.abs(+k - now.current.at) <= PANES)), [now.current.at]: full, [k]: on })));
      if (typeof requestIdleCallback === 'function') id = -requestIdleCallback(write, { timeout: 300 }); else write();
    }, hurry ? 0 : has ? 20 : 50); };
    soon();
    return () => { if (id > 0) clearTimeout(id); else cancelIdleCallback(-id); };
  }, [at, count, full, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = box.current!, page = () => el.querySelector<HTMLElement>(':scope > [data-now]');
    /** What is on the page can be moved further, `d` says which way. */
    const more = (d: number) => { const p = now.current.paper ? null : page(); return !!p && (d > 0 ? p.scrollTop + p.clientHeight < p.scrollHeight - 1 : p.scrollTop > 0); };
    /** `at`: where the view was when the finger came. `dx`: how far it has gone since the page began to follow. */
    let f: { id: number; x: number; y: number; at: number; dx: number; on: boolean; caught: boolean; last: number; t: number; speed: number; dy: number } | null = null, raf = 0, prevented = false, moved = false;
    const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.01;
    const follow = () => { raf = 0; if (f?.on) { if (now.current.paper) carry(f); else hold(place(f)); } };
    /** The corner goes along with the finger. Is that moved back over the place where it came down, the page on the other side is taken. */
    const carry = (g: NonNullable<typeof f>) => {
      const by = Math.sign(g.dx);
      if (by && turn.current?.dir !== by && (!turn.current || Math.abs(g.dx) > 6)) take(by, g.y);
      const o = el.getBoundingClientRect(), t = turn.current;
      if (t?.dir === by) t.follow(g.x - o.left, g.y - o.top, g.dx, g.dy);
      lift();
    };
    const place = (g: NonNullable<typeof f>) => {
      const p = g.at + g.dx / el.clientWidth, most = now.current.count - 1, k = now.current.at;
      const q = Math.max(k - 1, Math.min(k + 1, p));
      return q < 0 ? q * 0.3 : q > most ? most + (q - most) * 0.3 : q;
    };
    const down = (e: PointerEvent) => {
      const { paper } = now.current;
      moved = false;
      if (e.pointerType === 'mouse' && (!paper || e.button || (e.target as Element).closest('a, button'))) return;
      if (!e.isPrimary) { if (paper) letGo(-1); else if (f?.on || f?.caught) slide(position(), now.current.at); f = null; return; } // two fingers do something else
      if (zoomed()) return;
      if (paper) { if (turn.current) flat(view.current.target); f = { id: e.pointerId, x: e.clientX, y: e.clientY, at: 0, dx: 0, dy: 0, on: false, caught: false, last: e.clientX, t: e.timeStamp, speed: 0 }; return; }
      const caught = !!view.current.run;
      if (caught) hold(position());
      f = { id: e.pointerId, x: e.clientX, y: e.clientY, at: view.current.at, dx: 0, dy: 0, on: false, caught, last: e.clientX, t: e.timeStamp, speed: 0 };
    };
    const move = (e: PointerEvent) => {
      if (!f || e.pointerId !== f.id) return;
      if (!f.on) {
        const dx = e.clientX - f.x, dy = e.clientY - f.y;
        if (Math.hypot(dx, dy) < (e.pointerType === 'mouse' ? 5 : 8)) return;
        if (Math.abs(dy) > Math.abs(dx)) { if (f.caught) slide(position(), now.current.at); f = null; return; }
        f.on = moved = true; f.x = e.clientX;
        el.setPointerCapture(f.id);
        now.current.onDrag?.();
        const k = now.current.at + Math.sign(dx);
        if (now.current.paper) f.dx = Math.sign(dx); else if (k >= 0 && k < now.current.count && !there.current[k]) flushSync(() => setReady((r) => ({ ...r, [k]: full })));
      }
      const dt = e.timeStamp - f.t;
      if (dt > 0) { f.speed = f.speed * 0.5 + ((e.clientX - f.last) / dt) * 0.5; f.last = e.clientX; f.t = e.timeStamp; }
      f.dx = e.clientX - f.x || f.dx; f.dy = e.clientY - f.y;
      if (!raf) raf = requestAnimationFrame(follow);
    };
    const up = (e: PointerEvent) => {
      if (!f || e.pointerId !== f.id) return;
      const g = f, tapped = prevented && !g.on && e.type === 'pointerup', still = e.timeStamp - g.t > 90;
      f = null; prevented = false;
      cancelAnimationFrame(raf); raf = 0;
      // There the browser was told to leave the finger alone, so it makes no click of it either.
      if (tapped) document.elementFromPoint(e.clientX, e.clientY)?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, detail: 1 }));
      if (now.current.paper) { if (g.on) { carry(g); const t = turn.current; if (t) letGo(e.type !== 'pointerup' ? -1 : still ? 0 : g.speed * t.dir); } return; }
      if (!g.on) { if (g.caught) slide(position(), now.current.at); return; }
      const { at, count } = now.current, p = place(g), off = p - at, fast = !still && Math.abs(g.speed) > 0.3;
      const to = e.type === 'pointerup' && (fast ? Math.sign(g.speed) === Math.sign(off) : Math.abs(off) > 0.35) ? at + Math.sign(off) : at;
      hold(p);
      if (to !== at && to >= 0 && to < count) now.current.onAt(to); else slide(p, at);
    };
    /** The mouse makes a click of it when it lets go of a page. */
    const click = (e: MouseEvent) => { if (moved) { moved = false; e.preventDefault(); e.stopPropagation(); } };
    const edge = (e: TouchEvent) => {
      const a = e.touches[0];
      prevented = e.touches.length === 1 && (a.clientX < EDGE || a.clientX > innerWidth - EDGE) && !more(1) && !more(-1) && !zoomed();
      if (prevented) e.preventDefault();
    };
    // Two fingers that are moved to the side take the page wherever the pointer is.
    let from = { y: 0, by: 0 };
    const push = new Push({
      take: (_, y) => { if (turn.current) flat(view.current.target); from = { y, by: 0 }; now.current.onDrag?.(); },
      move: (dx, dy) => {
        const by = Math.sign(dx);
        if (by && by !== from.by && (!from.by || Math.abs(dx) > 6)) { from.by = by; take(by, from.y); }
        const t = turn.current;
        if (t?.dir !== by) return;
        t.pull(dx, dy);
        lift();
        if (t.far > 0.96) { push.drop(); letGo(1); }
      },
      lift: (speed) => { const t = turn.current; if (t) letGo(speed * t.dir); },
    }, (d) => { const to = now.current.at + d; if (to >= 0 && to < now.current.count) now.current.onAt(to); }, (x, y) => !!document.elementFromPoint(x, y)?.closest('.pager') && !zoomed());
    const fingers = (e: Event) => { if (now.current.paper) push.tell((e as CustomEvent<Told>).detail, performance.now()); };
    // The wheel turns one page for each push, unless what is on the page can be moved further.
    let last = 0, turned = 0, sum = 0, peak = 0, armed = true;
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || zoomed()) return;
      const unit = e.deltaMode ? 30 : 1;
      if (now.current.paper && push.heard(e.clientX, e.clientY, -e.deltaX * unit, -e.deltaY * unit, e.timeStamp, performance.now())) { e.preventDefault(); return; }
      const side = Math.abs(e.deltaX) > Math.abs(e.deltaY), d = (side ? -e.deltaX : e.deltaY) * unit, far = Math.abs(d) / Math.max(8, Math.min(120, e.timeStamp - last)); // as fast as it is, for a busy page is told of many of them in one
      if (!side && more(d)) { armed = false; last = turned = e.timeStamp; peak = far; return; }
      e.preventDefault();
      // What still rolls after a push gets weaker. A wheel that is turned on and on does not.
      if (e.timeStamp - last > 150 || (!armed && e.timeStamp - turned > 450 && far >= peak * 0.9)) { armed = true; sum = peak = 0; }
      last = e.timeStamp;
      if (!armed) return;
      sum += d; peak = Math.max(peak, far);
      if (Math.abs(sum) < 30) return;
      armed = false; turned = e.timeStamp;
      const to = now.current.at + Math.sign(sum);
      if (to >= 0 && to < now.current.count) now.current.onAt(to);
    };
    const zoom = () => el.toggleAttribute('data-zoomed', zoomed());
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false }); el.addEventListener('click', click, true); window.addEventListener('fingers', fingers);
    if (iphone) el.addEventListener('touchstart', edge, { passive: false });
    window.visualViewport?.addEventListener('resize', zoom);
    return () => {
      cancelAnimationFrame(raf); push.stop(); el.removeEventListener('click', click, true); window.removeEventListener('fingers', fingers);
      el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel); el.removeEventListener('touchstart', edge); window.visualViewport?.removeEventListener('resize', zoom);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const from = Math.max(0, at - PANES), to = Math.min(count - 1, at + PANES);
  return (
    <div ref={box} className={paper ? 'pager paper' : 'pager'} role="group" aria-label={label}>
      {Array.from({ length: to - from + 1 }, (_, i) => from + i).map((k) => <Slot key={k} k={k} now={k === at} on={k === at ? full : ready[k] ?? 0} draw={draw} />)}
      {paper && <><div className="cut flap" aria-hidden="true"><div className="lies"><i /></div></div><div className="cut gloss" aria-hidden="true"><div className="lies"><div><i /></div></div></div><div className="dim" aria-hidden="true"><i /></div></>}
    </div>
  );
}
