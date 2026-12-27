// How large a page of the mushaf is on this screen, and where it goes when the bars are there.
import { WIDE } from './print.ts';

export interface Room { /** The window. */ w: number; h: number; /** What the system covers at each side of it. */ top: number; right: number; bottom: number; left: number }
/** What our own bars take away, with what the system covers there: at the head, at the foot, and at the side. */
export interface Bars { top: number; bottom: number; left: number }
export interface Fit {
  /** The size of the letters, and the height of a line in parts of it. */
  f: number; line: number;
  /** Beside, above and below the lines of a page. */
  pad: number; head: number; foot: number;
  /** The page is taller than the window, and is moved up and down. */
  tall: boolean;
  /** Between the bars the page is smaller by this much, and moved. */
  s: number; dx: number; dy: number;
  /** How wide the sign beside a page is, and how far out it hangs without the bars. Measured on the page before that is made smaller. */
  sign: number; out: number;
}

const LINES = 15, LINE = 1.7232, AIRY = 1.92; // in the print the lines are 26.72 points apart, and the letters of this size 15.51
/** Letters smaller than this are hard to read: then the page takes the whole width instead, and moves. */
const SMALL = 18.5;
/** Beside the page there is always room for a sign. It is about as high as a line: this wide in the size of the letters, but on a small phone at least so wide, and so far off the page. */
const EDGE = 26, SIGN = 1.28, LEAST = 21, OFF = 4;
/** `bars`: what is there at times. Null: nothing, `r` is all the room there is. */
export function fitPage(r: Room, bars: Bars | null, pages: 1 | 2): Fit {
  const w = r.w - r.left - r.right, h = r.h - r.top - r.bottom;
  const pad = Math.max(10, Math.min(30, w * 0.032)), head = 34, foot = 30;
  const across = (w / pages - 2 * pad) / WIDE, down = (h - head - foot) / (LINES * LINE);
  let f = Math.min(across, down, 46);
  const tall = f < SMALL && across > f * 1.1;
  if (tall) f = Math.min(across, 30);
  f = Math.floor(f * 100) / 100;
  // On a long phone the lines stand a little further apart, so that the page fills it.
  const line = Math.floor(f * (tall ? LINE : Math.max(LINE, Math.min(AIRY, (h - head - foot) / LINES / f)))) / f; // whole pixels, so that all lines look the same
  const wide = pages * (WIDE * f + 2 * pad), high = head + foot + LINES * line * f, edge = 10, free = (w - wide) / 2;
  // Where a page takes the whole width of the screen, the sign looks in from its edge, as far as no letter reaches.
  const hang = (room: number, s: number) => { const sign = Math.min(Math.max(SIGN * f, LEAST / s), room / s - OFF - 1); return { sign, out: Math.min(sign + OFF, Math.max(0, free) + sign - 0.58 * pad) }; };
  if (!bars) return { f, line, pad, head, foot, tall, s: 1, dx: 0, dy: 0, ...hang(EDGE, 1) };
  const beside = (bars.left - r.left) / 2; // from the middle of the window to the middle of what the bar at the side leaves
  if (tall) {
    const dx = Math.max(0, Math.min(beside, free - EDGE));
    return { f, line, pad, head, foot, tall, s: 1, dx, dy: 0, ...hang(Math.max(EDGE, Math.min(free - dx, free + dx - 2 * beside)), 1) };
  }
  const across_ = r.w - bars.left - r.right, s = Math.max(0.3, Math.min(1, (across_ - 2 * EDGE) / wide, (r.h - bars.top - bars.bottom - 2 * edge) / high));
  return {
    f, line, pad, head, foot, tall, s, ...hang(Math.max(EDGE, (across_ - wide * s) / 2), s),
    dx: beside,
    dy: (bars.top + r.h - bars.bottom) / 2 - (r.top + r.h - r.bottom) / 2,
  };
}
