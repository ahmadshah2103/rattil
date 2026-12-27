import { useLayoutEffect, useState } from 'react';
import { fitPage, type Fit } from '../lib/book.ts';

/** `two`: two pages lie side by side. `top`, `bottom`, `side`: how much the bars cover there. `w`: how wide the window is, `right`: what the system covers of it. */
export interface Place { fit: Fit; two: boolean; top: number; bottom: number; side: number; w: number; right: number }
const NOTHING = { top: 0, right: 0, bottom: 0, left: 0 };
/** How large the page is, and where the bars leave room for it. `mode`: another value whenever what is at the foot is made anew, since what is gone measures nothing. */
export function useFit(box: React.RefObject<HTMLDivElement | null>, mode: unknown): Place {
  const [x, set] = useState<Place>(() => {
    const room = { w: innerWidth, h: innerHeight, ...NOTHING }, side = innerWidth > 860 ? 224 : 0, two = innerWidth > 1000 && innerWidth > innerHeight * 1.12;
    return { fit: fitPage(room, { top: 64, bottom: side ? 82 : 148, left: side }, two ? 2 : 1), two, top: 64, bottom: 82, side, w: innerWidth, right: 0 };
  });
  useLayoutEffect(() => {
    const el = box.current!, head = el.querySelector<HTMLElement>(':scope > .bar')!, foot = el.querySelector<HTMLElement>(':scope > .foot')!, clear = el.querySelector<HTMLElement>(':scope > .clear')!;
    const measure = () => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h || !foot.isConnected) return;
      const c = getComputedStyle(clear), room = { w, h, top: parseFloat(c.paddingTop), right: parseFloat(c.paddingRight), bottom: parseFloat(c.paddingBottom), left: parseFloat(c.paddingLeft) };
      const side = innerWidth > 860 ? 224 + room.left : room.left, two = w > 1000 && w > h * 1.12 && !fitPage(room, null, 2).tall;
      // On a phone that is held sideways, what is at the foot by heart is at the side.
      const aside = foot.offsetLeft > w / 2, bars = { top: head.offsetHeight, bottom: aside ? room.bottom : h - foot.offsetTop, left: side };
      set({ fit: fitPage(aside ? { ...room, right: foot.offsetWidth } : room, bars, two ? 2 : 1), two, top: bars.top, bottom: bars.bottom, side, w, right: room.right });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el); ro.observe(head); ro.observe(foot);
    return () => ro.disconnect();
  }, [box, mode]);
  return x;
}
