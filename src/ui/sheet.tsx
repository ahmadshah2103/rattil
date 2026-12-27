// A card over the page: at the side of a wide screen, at the foot of a phone. The page behind it cannot be moved. One that is `beside` the
// page leaves it alone on a wide screen: there both can be used, and the next thing that is chosen takes the place of the last.
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useWidth } from './bits.tsx';
import { cover, narrow } from '../lib/nav.ts';

const still = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)');

/** On a phone it follows the finger down, from its edge or from the top of what is in it, and goes if it was pulled far or fast enough. */
function pull(d: HTMLDialogElement, close: () => void): () => void {
  let x0 = 0, y0 = 0, y = 0, t = 0, speed = 0, held: boolean | null = false;
  const start = (e: TouchEvent) => {
    const p = e.touches[0];
    held = e.touches.length === 1 && narrow() && e.target !== d && !(e.target as Element).closest('input, select, textarea') ? null : false;
    x0 = p.clientX; y0 = y = p.clientY; t = e.timeStamp; speed = 0;
  };
  const move = (e: TouchEvent) => {
    if (e.target === d) { e.preventDefault(); return; } // the dim part around it
    if (held === false) return;
    const p = e.touches[0], dx = p.clientX - x0, dy = p.clientY - y0;
    if (held === null) {
      if (!dx && !dy) return;
      held = dy > 0 && dy >= Math.abs(dx) && e.touches.length === 1;
      for (let b = e.target as Element | null; held && b && b !== d; b = b.parentElement) if (b.scrollTop > 0) held = false;
      if (!held) return;
      d.style.transition = d.style.animation = 'none';
    }
    if (e.cancelable) e.preventDefault();
    const dt = e.timeStamp - t;
    if (dt > 0) speed = speed * 0.4 + ((p.clientY - y) / dt) * 0.6;
    y = p.clientY; t = e.timeStamp;
    d.style.transform = `translateY(${Math.max(0, dy)}px)`;
  };
  const end = (e: TouchEvent) => {
    if (!held) return;
    held = false;
    const dy = y - y0;
    if (e.timeStamp - t > 90) speed = 0; // it was held before it was let go
    if (dy > Math.min(150, d.offsetHeight * 0.35) || (speed > 0.45 && dy > 16)) close();
    else { d.style.transition = 'transform .3s var(--ease)'; d.style.transform = ''; }
  };
  d.addEventListener('touchstart', start, { passive: true });
  d.addEventListener('touchmove', move, { passive: false });
  d.addEventListener('touchend', end); d.addEventListener('touchcancel', end);
  return () => { d.removeEventListener('touchstart', start); d.removeEventListener('touchmove', move); d.removeEventListener('touchend', end); d.removeEventListener('touchcancel', end); };
}

/** The part of the window that a keyboard on the screen leaves free. A card at the foot of a phone stands on that keyboard. */
function room(d: HTMLDialogElement): () => void {
  const v = window.visualViewport;
  if (!v) return () => {};
  const fit = () => {
    const below = v.scale > 1.01 ? 0 : Math.round(innerHeight - v.height - v.offsetTop);
    d.style.setProperty('--keyboard', `${below > 60 ? below : 0}px`);
  };
  fit();
  v.addEventListener('resize', fit); v.addEventListener('scroll', fit);
  return () => { v.removeEventListener('resize', fit); v.removeEventListener('scroll', fit); };
}

/** The cards that are beside a page, with what takes one away at once. */
const panes = new Map<HTMLDialogElement, { leaving: (() => void) | null }>();

/**
 * `title`: what stands at its top, if that is not its name. `foot`: what stays in reach at its foot. The rest can be moved between them.
 * `of`: what it is about. When that is something else, it begins at its top again. `stays`: when a link leads on from it, it is still open on the way back.
 */
export function Sheet({ open, onClose, label, title = label, children, foot, beside = false, stays = false, of }: { open: boolean; onClose: () => void; label: string; title?: ReactNode; children: ReactNode; foot?: ReactNode; beside?: boolean; stays?: boolean; of?: string | number }) {
  const ref = useRef<HTMLDialogElement>(null), now = useRef({ open, onClose }), last = useRef<ReactNode[]>([]), was = useRef(false), hid = useRef(false), pane = useWidth() > 860 && beside;
  /** It stays for a moment after it was closed, while it slides away. */
  const [there, setThere] = useState(open);
  now.current = { open, onClose };
  if (open) last.current = [title, children, foot];
  if (open && !there) setThere(true);
  useLayoutEffect(() => {
    const d = ref.current;
    if (!open || !d) return;
    d.getAnimations().forEach((a) => { if (!(a instanceof CSSAnimation)) a.cancel(); });
    const back = was.current; // whoever comes back to the page finds it as it was, without a movement
    was.current = true;
    hid.current = false;
    const close = () => now.current.onClose();
    if (pane) {
      d.style.animation = back || panes.size ? 'none' : ''; // another one was there: only what is in it changes
      panes.forEach((p) => p.leaving?.());
      panes.set(d, { leaving: null });
      const came = document.activeElement as HTMLElement | null, keyed = !!came?.matches(':focus-visible');
      d.setAttribute('open', ''); // not `show()`, which would take the focus from the page
      if (keyed) d.focus({ preventScroll: true });
      const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog:modal')) { e.preventDefault(); close(); } };
      document.addEventListener('keydown', key, true);
      // React puts the focus back to where it was before this, so it has to come after that.
      return () => { document.removeEventListener('keydown', key, true); if (keyed && d.contains(document.activeElement)) queueMicrotask(() => came?.focus({ preventScroll: true })); if (now.current.open) { hid.current = true; panes.delete(d); d.close(); } };
    }
    if (back) d.style.animation = 'none';
    if (!d.open) { d.showModal(); d.focus({ preventScroll: true }); } // the card itself, not its first button: Safari would draw a ring around that
    const uncover = cover(close, stays), letGo = pull(d, close), leave = room(d);
    return () => { uncover(); letGo(); leave(); if (now.current.open && d.open) { hid.current = true; d.close(); } }; // the page was left, with the sheet on it
  }, [open, there, pane]);
  useLayoutEffect(() => {
    const d = ref.current;
    if (open || !there || !d) return;
    was.current = false;
    const end = () => { panes.delete(d); if (d.open) d.close(); setThere(false); }, mine = panes.get(d);
    if (still?.matches || !d.open || (mine && panes.size > 1)) { end(); return; }
    if (mine) mine.leaving = end;
    const how = { duration: 200, easing: 'cubic-bezier(.4, 0, .9, .6)', fill: 'forwards' } as const;
    const a = d.animate({ transform: narrow() ? 'translateY(100%)' : 'translateX(100%)' }, how);
    if (!mine) try { d.animate({ opacity: 0 }, { ...how, pseudoElement: '::backdrop' }); } catch { /* then it goes at once */ }
    a.onfinish = end;
    return () => { a.onfinish = null; if (!now.current.open) { panes.delete(d); if (d.open) d.close(); } };
  }, [open, there]);
  useLayoutEffect(() => { ref.current?.querySelector('.in')?.scrollTo(0, 0); }, [of]);
  if (!there) return null;
  const [head, body, base] = last.current;
  return (
    <dialog ref={ref} className={pane ? 'sheet beside' : 'sheet'} tabIndex={-1} aria-label={label} onCancel={(e) => { e.preventDefault(); onClose(); }} onClose={() => { if (!hid.current && !ref.current?.open && open) onClose(); }} onClick={(e) => { if (e.target === ref.current && !pane) onClose(); }}>
      <i className="grab" aria-hidden="true" />
      <header className="head"><h2>{head}</h2><button className="btn icon quiet" onClick={onClose} aria-label="Close"><X /></button></header>
      <div className="in"><div>{body}</div></div>
      {base && <div className="base">{base}</div>}
    </dialog>
  );
}
