// A screen of the app scrolls by itself, and stays as it was left while others are shown.
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { onAgain } from '../lib/nav.ts';

const KEY = 'rattil.spots';
/** How far each screen was scrolled. This is also for the ones that had to go in the meantime, and for a reload. */
const spots = new Map<string, number>((() => { try { return Object.entries(JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Record<string, number>); } catch { return []; } })());
if (typeof window !== 'undefined') addEventListener('pagehide', () => { try { sessionStorage.setItem(KEY, JSON.stringify(Object.fromEntries([...spots].filter(([id]) => !id.includes('/'))))); } catch { /* then it begins at the top */ } });

export function Screen({ id, kind, children }: { id: string; kind: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null), inner = useRef(new Map<Element, [number, number]>());
  useLayoutEffect(() => {
    const el = ref.current!, y = spots.get(id) ?? 0;
    // A browser may forget how far something was scrolled while it is hidden.
    inner.current.forEach(([x, top], box) => { if (box.isConnected) { box.scrollLeft = x; box.scrollTop = top; } else inner.current.delete(box); });
    el.scrollTop = y;
    el.toggleAttribute('data-moved', y > 4);
    // What is drawn for the first time may still be growing.
    let ro: ResizeObserver | undefined;
    if (y && Math.abs(el.scrollTop - y) > 1) {
      ro = new ResizeObserver(() => { el.scrollTop = y; if (Math.abs(el.scrollTop - y) <= 1) ro?.disconnect(); });
      for (const c of el.children) ro.observe(c);
    }
    const enough = setTimeout(() => ro?.disconnect(), 3000), touched = () => ro?.disconnect();
    const note = (e: Event) => {
      const t = e.target as Element;
      if (t !== el) { if (!(t as HTMLElement).hasAttribute('data-own')) inner.current.set(t, [t.scrollLeft, t.scrollTop]); return; } // the pages of the mushaf find their place themselves
      if (ro && el.scrollTop < y - 1 && el.scrollHeight - el.clientHeight < y) return;
      spots.set(id, el.scrollTop);
      el.toggleAttribute('data-moved', el.scrollTop > 4);
    };
    el.addEventListener('scroll', note, { capture: true, passive: true });
    el.addEventListener('pointerdown', touched, { passive: true }); el.addEventListener('wheel', touched, { passive: true });
    // What came in with a movement does not do so again when the screen comes back.
    const came = (e: AnimationEvent) => { const t = e.target as HTMLElement; if (!e.pseudoElement && t.matches('.page, .turn, .result, .big-check')) t.style.animation = 'none'; };
    el.addEventListener('animationend', came);
    // The keys that scroll need a place to begin, and so does a screen reader.
    if (!el.contains(document.activeElement)) el.focus({ preventScroll: true });
    const off = onAgain(() => el.scrollTo({ top: 0, behavior: 'smooth' }));
    return () => { off(); clearTimeout(enough); ro?.disconnect(); el.removeEventListener('scroll', note, { capture: true }); el.removeEventListener('pointerdown', touched); el.removeEventListener('wheel', touched); el.removeEventListener('animationend', came); };
  }, [id]);
  return <div ref={ref} className={`screen ${kind}`} tabIndex={-1}>{children}</div>;
}
/** To the top of the screen that something is on. */
export const toTop = (el: Element | null) => { el?.closest('.screen')?.scrollTo({ top: 0, behavior: 'instant' }); };
/** A screen that is not kept any more begins at its top. */
export const forget = (id: string) => { spots.delete(id); };
