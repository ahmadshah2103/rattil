// A page that is turned by one of its corners, as numbers. Where the corner is held says where the paper folds: along the line that is as
// far from there as from the place where the corner belongs. What lies beyond that line shows the next page, and the part that is folded
// over is the same part seen in a mirror. A page and its other side are two mirrors apart, so the writing on the other side stays readable.

export type Spot = readonly [x: number, y: number];
/** A page that lies flat. `out`: its outer edge, by which it is taken. `spine`: the edge at which it is held. */
export interface Paper { out: number; spine: number; top: number; bottom: number }

/** What is cut off along the fold is a box, this much larger than the page on all sides. */
export const ROOM = 4000;
/** The shadow at the fold is a strip that is drawn this much shorter than it is shown. */
const TALL = 400;

const dir = (p: Paper) => Math.sign(p.spine - p.out), wide = (p: Paper) => Math.abs(p.spine - p.out);
/** The corner by which it is turned. `low`: the lower one. */
export const cornerOf = (p: Paper, low: boolean): Spot => [p.out, low ? p.bottom : p.top];
/** Where that corner lies when the page has been turned. */
export const landed = (p: Paper, low: boolean): Spot => [2 * p.spine - p.out, low ? p.bottom : p.top];
/** How far it is turned: 0 lies flat, 1 lies flat on the other side. */
export const turned = (p: Paper, at: Spot) => (at[0] - p.out) / (2 * (p.spine - p.out));

/** The nearest place to `at` where the corner can be: paper does not stretch, and it does not come off the spine. */
export function within(p: Paper, low: boolean, at: Spot): Spot {
  const w = wide(p), near: Spot = [p.spine, low ? p.bottom : p.top], far: Spot = [p.spine, low ? p.top : p.bottom], long = Math.hypot(w, p.bottom - p.top);
  let [x, y] = at;
  for (let i = 0; i < 3; i++) for (const [[a, b], r] of [[far, long], [near, w]] as const) {
    const d = Math.hypot(x - a, y - b);
    if (d > r) { x = a + ((x - a) * r) / d; y = b + ((y - b) * r) / d; }
  }
  return dir(p) * (x - p.out) < 0.5 ? [p.out + dir(p) * 0.5, y] : [x, y];
}

/** What is moved, and where to, when the corner is held at `at`. `below`: the next page. `above`: the side that is folded over, which lies in its place once the page is turned. */
export interface Fold { below: [clip: string, own: string]; above: [clip: string, own: string]; /** The shadow at the fold, on what is below and on what is above, both from the middle of the pages. */ dim: string; gloss: string }
const move = (x: number, y: number) => `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`, spin = (r: number) => `rotate(${r.toFixed(5)}rad)`;
/** Everything is written as the same steps each time. So what lies between two places of the corner is right as well, and the page below stands still. */
export function foldAt(p: Paper, low: boolean, at: Spot, shade: number): Fold {
  const c = cornerOf(p, low), x = (at[0] + c[0]) / 2, y = (at[1] + c[1]) / 2, d = dir(p), back = d < 0 ? Math.PI : 0;
  // From the corner to where it is held. Turned either way, the angle never jumps from one end of the circle to the other.
  // The zero is added because of a page that lies flat: nothing, turned round, would otherwise point the other way.
  const a = Math.atan2(d * (at[1] - c[1]) + 0, d * (at[0] - c[0]) + 0) + back, b = a + Math.PI, k = Math.min(1, Math.hypot(at[0] - c[0], at[1] - c[1]) / 2 / shade);
  const mirror = `${move(2 * p.spine, 0)} scale(-1, 1)`;
  return {
    below: [`${move(x, y)} ${spin(b)} ${move(ROOM, 0)}`, `${move(-ROOM, 0)} ${spin(-b)} ${move(-x, -y)}`],
    above: [`${move(x, y)} ${spin(a)} ${move(ROOM, 0)}`, `${move(-ROOM, 0)} scale(-1, 1) ${spin(-a)} ${move(-x, -y)} ${mirror}`],
    dim: `${move(x, y)} ${spin(b)} scale(${k.toFixed(4)}, ${TALL})`,
    gloss: `${mirror} ${move(x, y)} ${spin(a)} scale(${(-k).toFixed(4)}, ${TALL})`,
  };
}

/** The way of the corner from where it is to where it comes to rest, in so many steps: in a low arc, for paper that is lifted comes down again. */
export function wayTo(p: Paper, low: boolean, from: Spot, to: Spot, steps: number, ease: (t: number) => number): Spot[] {
  const far = Math.abs(to[0] - from[0]) / (2 * wide(p)), lift = (low ? -1 : 1) * 0.5 * far * Math.min(wide(p), p.bottom - p.top) * 0.5;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const t = ease(i / steps);
    return i === steps ? to : within(p, low, [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t + lift * 4 * t * (1 - t)]);
  });
}
