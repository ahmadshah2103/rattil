// A long press with a finger or a pen. With a mouse there are other ways. The click that would follow is left out.
import { useEffect, useRef, type RefObject } from 'react';

const LONG = 420;
/** `f`: says whether there is something to be held at this place. */
export function useHold(ref: RefObject<HTMLElement | null>, f: (at: HTMLElement, x: number, y: number) => boolean) {
  const now = useRef(f);
  now.current = f;
  useEffect(() => {
    const el = ref.current!;
    let timer = 0, x = 0, y = 0, held = false, finger = false;
    const off = () => { clearTimeout(timer); timer = 0; };
    const down = (e: PointerEvent) => {
      held = false; finger = e.pointerType !== 'mouse';
      off();
      if (!finger || !e.isPrimary || e.button) return;
      x = e.clientX; y = e.clientY;
      timer = window.setTimeout(() => { timer = 0; held = now.current(e.target as HTMLElement, x, y); if (held) navigator.vibrate?.(8); }, LONG);
    };
    const move = (e: PointerEvent) => { if (timer && Math.hypot(e.clientX - x, e.clientY - y) > 9) off(); };
    const menu = (e: MouseEvent) => { if (!finger) return; off(); if (held || (held = now.current(e.target as HTMLElement, e.clientX, e.clientY))) e.preventDefault(); };
    const click = (e: MouseEvent) => { if (held) { held = false; e.preventDefault(); e.stopPropagation(); } };
    const lift = (e: TouchEvent) => { if (held && e.cancelable) e.preventDefault(); };
    el.addEventListener('pointerdown', down); el.addEventListener('pointermove', move, { passive: true });
    el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off);
    el.addEventListener('contextmenu', menu); el.addEventListener('click', click, true); el.addEventListener('touchend', lift, { passive: false });
    return () => { off(); el.removeEventListener('pointerdown', down); el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', off); el.removeEventListener('pointercancel', off); el.removeEventListener('contextmenu', menu); el.removeEventListener('click', click, true); el.removeEventListener('touchend', lift); };
  }, [ref]);
}
