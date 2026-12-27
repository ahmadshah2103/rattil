// The shapes of a pill. It holds the name of what to do and a circle for each count, and it hangs from its letter by a neck.
// Lengths are in pixels. x runs along the pill from its start, y is measured from its middle.
import { smooth, type P } from './curve.ts';
import type { Grip } from './ink.ts';

export interface Pill {
  n: number; /** Size of all parts: 1 under a word on a phone. */ k: number;
  w: number; /** Half its height. */ h: number; /** Radius of a circle, and from one to the next. */ r: number; u: number;
  /** Where the sign, the word and the first circle have their middle. */
  sign: number; word: number; first: number;
  /** The same without the word, for lines with many pills. */
  w0: number; first0: number;
  /** And with a tick in its place. */
  tick: number; first1: number; w1: number;
}
/** `word`: how wide the word in it is. */
export function pillOf(n: number, k = 1, word = 0, sign = false): Pill {
  const h = 14 * k, r = 7.8 * k, u = 20 * k, pad = 12.5 * k;
  let x = pad;
  const at = x + 7 * k;
  if (sign) x += 19 * k;
  const mid = x + word / 2;
  if (word) x += word;
  const first = word ? x + 6 * k + r : h, first1 = word ? pad + 15 * k + r : h, end = (n - 1) * u + h;
  return { n, k, h, r, u, sign: at, word: mid, first, w: n ? first + end : x + pad, first0: h, w0: n ? h + end : x + pad, tick: pad + 4.5 * k, first1, w1: n ? first1 + end : x + pad };
}
export interface Flow {
  /** 0 at rest, 1 while it sounds. Springs a little past both. */
  live: number;
  /** Squash and stretch: above 0 taller, below 0 flatter. */
  give: number;
  loud: number;
  t: number;
  hum: boolean;
  /** Where the pill is fattest: at the circle that is filling, or under a pointer. */
  at: number;
}
/** Half the thickness of the pill at x. */
function half(p: Pill, q: Flow, x: number): number {
  const k = p.k;
  let h = p.h;
  if (q.live > 0.001) {
    const near = Math.exp(-(((x - q.at) / (19 * k)) ** 2));
    h += q.live * k * ((0.7 + 1.5 * q.loud) * near + (q.hum ? 0.24 * Math.sin(x / (3.6 * k) - q.t * 34) : 0.2 * Math.sin(x / (14 * k) - q.t * 6)));
  }
  return h * (1 + q.give);
}

const TURN = [0, 18, 36, 54, 72].map((d) => (d * Math.PI) / 180);
/** An outline from a to b with round ends, and its upper edge as a function of x. */
export interface Body { d: string; r0: number; r1: number; a: number; b: number; top: (x: number) => number }
/** The pill, `b` long. */
export function pillBody(p: Pill, q: Flow, b: number): Body {
  const a = 0, room = b / 2, h = (x: number) => Math.max(0.4, half(p, q, x));
  // Each end is as round as the pill is thick where the end begins.
  const round = (at: (r: number) => number) => { let r = Math.min(room, p.h); for (let i = 0; i < 4; i++) r = Math.min(room, h(at(r))); return r; };
  const r0 = round((r) => a + r), r1 = round((r) => b - r), pts: P[] = [];
  for (const g of TURN) pts.push([a + r0 * (1 - Math.cos(g)), -r0 * Math.sin(g)]);
  const from = a + r0, to = b - r1, steps = Math.max(1, Math.round((to - from) / (6 * p.k)));
  if (to - from < 1.5) pts.push([(from + to) / 2, -(r0 + r1) / 2]);
  else for (let i = 0; i <= steps; i++) { const x = from + ((to - from) * i) / steps; pts.push([x, i === 0 ? -r0 : i === steps ? -r1 : -h(x)]); }
  for (let i = TURN.length - 1; i >= 0; i--) pts.push([b - r1 * (1 - Math.cos(TURN[i])), -r1 * Math.sin(TURN[i])]);
  const low = pts.slice(1, -1).reverse().map(([x, y]) => [x, -y] as P);
  const top = (x: number) => (x <= a || x >= b ? 0 : x < from ? -Math.sqrt(Math.max(0, r0 * r0 - (from - x) ** 2)) : x > to ? -Math.sqrt(Math.max(0, r1 * r1 - (x - to) ** 2)) : -h(x));
  return { d: smooth([...pts, ...low]), r0, r1, a, b, top };
}
/** What fills a circle around (x, 0) up to a share of its height, with a wave on it. */
export function fill(x: number, r: number, share: number, wave: number): string {
  if (share <= 0.01) return '';
  if (share >= 0.99) return `M${f(x - r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
  const y = r - 2 * r * share, w = Math.sqrt(r * r - y * y), h = wave * Math.min(1, w / r);
  return `M${f(x - w)} ${f(y)}Q${f(x - w / 2)} ${f(y - h)} ${f(x)} ${f(y)}T${f(x + w)} ${f(y)}A${f(r)} ${f(r)} 0 ${share > 0.5 ? 1 : 0} 1 ${f(x - w)} ${f(y)}Z`;
}
/** A drop that rises out of the pill at x, towards its letter, but does not reach it yet. */
export function bump(x: number, base: number, tip: number, wide: number, r: number): string {
  const y = tip + r, m = base + (y - base) * 0.45;
  return `M${f(x - wide)} ${f(base + 1.5)}C${f(x - wide * 0.45)} ${f(base)} ${f(x - r)} ${f(m)} ${f(x - r)} ${f(y)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)}C${f(x + r)} ${f(m)} ${f(x + wide * 0.45)} ${f(base)} ${f(x + wide)} ${f(base + 1.5)}Z`;
}
/** Side by side in their order, each as near as it can be to where it wants to be. Weights say who matters most. All from left to right. */
export function settle(want: number[], wide: number[], weight: number[], gap: number): number[] {
  const off = [0];
  for (let i = 1; i < want.length; i++) off.push(off[i - 1] + (wide[i - 1] + wide[i]) / 2 + gap);
  const blocks: { sum: number; w: number; n: number }[] = [];
  want.forEach((x, i) => {
    let b = { sum: (x - off[i]) * weight[i], w: weight[i], n: 1 };
    for (let a = blocks[blocks.length - 1]; a && a.sum / a.w > b.sum / b.w; a = blocks[blocks.length - 1]) { blocks.pop(); b = { sum: a.sum + b.sum, w: a.w + b.w, n: a.n + b.n }; }
    blocks.push(b);
  });
  return blocks.flatMap((b) => new Array<number>(b.n).fill(b.sum / b.w)).map((y, i) => y + off[i]);
}

const cubic = (a: P, b: P, c: P, d: P, t: number): P => { const u = 1 - t, i = u * u * u, j = 3 * u * u * t, k = 3 * u * t * t, l = t * t * t; return [i * a[0] + j * b[0] + k * c[0] + l * d[0], i * a[1] + j * b[1] + k * c[1] + l * d[1]]; };
const unit = ([x, y]: P): P => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
const f = (n: number) => n.toFixed(2), ease = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
/** A smooth line through points, for the middle of a path. `s` and `e`: the way it goes at its two ends. */
function through(p: P[], s: P, e: P): string {
  const n = p.length, d0 = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), d1 = Math.hypot(p[n - 1][0] - p[n - 2][0], p[n - 1][1] - p[n - 2][1]);
  const tan = (i: number): P => (i === 0 ? [s[0] * d0 * 2, s[1] * d0 * 2] : i === n - 1 ? [e[0] * d1 * 2, e[1] * d1 * 2] : [p[i + 1][0] - p[i - 1][0], p[i + 1][1] - p[i - 1][1]]);
  let d = '';
  for (let i = 0; i < n - 1; i++) { const a = tan(i), b = tan(i + 1); d += `C${f(p[i][0] + a[0] / 6)} ${f(p[i][1] + a[1] / 6)} ${f(p[i + 1][0] - b[0] / 6)} ${f(p[i + 1][1] - b[1] / 6)} ${f(p[i + 1][0])} ${f(p[i + 1][1])}`; }
  return d;
}

export interface Neck {
  grip: Grip;
  /** Where it stands, and what it stands on: from where to where, and its upper edge. */
  foot: number; on: Omit<Body, 'd'>;
  /** Half its width where it is narrowest, and how far it spreads at the foot. */
  waist: number; flare: number;
  /** Shifts it sideways, or widens it, at a height: 0 at the letter, 1 at the pill. */
  sway?: (s: number) => number; swell?: (s: number) => number;
}
/** The neck. It leaves the letter along the letter's own outline, and meets the pill along the pill's, so that the three are one shape. */
export function neckPath({ grip: { edge, l, r }, foot, on: { a: from, b: to, r0, r1, top }, waist, flare, sway, swell }: Neck): string {
  const a = edge[0], b = edge[edge.length - 1], mid = (a[0] + b[0]) / 2, y0 = Math.min(a[1], b[1]), y1 = top(foot), high = y1 - Math.max(a[1], b[1]);
  if (high < 2) return '';
  const wide = Math.min(waist, high * 0.75), out = Math.min(flare, high * 0.55), yw = Math.max(a[1], b[1]) + high * 0.46, xw = mid + (foot - mid) * 0.5;
  const lean = unit([foot - mid, y1 - y0]);
  // One side, from the letter down to the pill, and the way it goes at both ends.
  const side = (g: 1 | -1): { p: P[]; s: P; e: P } => {
    const T = g < 0 ? a : b, W: P = [xw + g * wide, yw], over = (T[0] - W[0]) * g, run = g < 0 ? l : r; // over: the letter is wider than the neck
    // From a round letter the side carries on along its curve, and from the corner of a stem it turns inwards at once.
    const d: P = over > 0.5 ? (Math.abs(run[0]) < 0.3 ? unit([-g, 0.9]) : run) : [0, 1];
    const len = Math.hypot(W[0] - T[0], W[1] - T[1]), reach = Math.min(len * 0.62, Math.abs(d[0]) > 0.05 ? (Math.abs(over) / Math.abs(d[0])) * 0.95 : len, d[1] > 0.05 ? ((yw - T[1]) / d[1]) * 0.9 : len);
    // Near an end of the pill there is no room to spread: there the side runs into the round end.
    const x1 = Math.max(from + r0 * 0.3, Math.min(to - r1 * 0.3, foot + g * (wide + out))), F: P = [x1, top(x1)], along = unit([-g, top(x1 - g) - F[1]]);
    const fall = Math.hypot(F[0] - W[0], F[1] - W[1]), spread = Math.min(fall * 0.6, Math.max(out, 3));
    const up: [P, P, P, P] = [T, [T[0] + d[0] * reach, T[1] + d[1] * reach], [W[0] - lean[0] * len * 0.45, W[1] - lean[1] * len * 0.45], W];
    const down: [P, P, P, P] = [W, [W[0] + lean[0] * fall * 0.5, W[1] + lean[1] * fall * 0.5], [F[0] + along[0] * spread, F[1] + along[1] * spread], F];
    return { p: [T, ...[0.25, 0.5, 0.75, 1].map((u) => cubic(...up, u)), ...[0.25, 0.5, 0.7, 0.86, 1].map((u) => cubic(...down, u))], s: d, e: [-along[0], -along[1]] };
  };
  // Both ends stay where they are held, and only the part between them moves.
  const move = (p: P[], g: 1 | -1): P[] => (sway || swell ? p.map(([x, y]) => { const s = Math.max(0, Math.min(1, (y - y0) / (y1 - y0))), free = ease(s / 0.3) * ease((1 - s) / 0.25); return [x + free * ((sway?.(s) ?? 0) + g * (swell?.(s) ?? 0)), y]; }) : p);
  const A = side(-1), B = side(1), L = move(A.p, -1), R = move(B.p, 1).reverse(), lf = L[L.length - 1], rf = R[0], deep = Math.min(4, waist);
  return `M${f(a[0])} ${f(a[1])}${through(L, A.s, A.e)}L${f(lf[0] + 1)} ${f(lf[1] + deep)}L${f(rf[0] - 1)} ${f(rf[1] + deep)}L${f(rf[0])} ${f(rf[1])}${through(R, [-B.e[0], -B.e[1]], [-B.s[0], -B.s[1]])}${edge.slice(1, -1).reverse().map(([x, y]) => `L${f(x)} ${f(y)}`).join('')}Z`;
}

/**
 * What joins a whole word to its meaning. In the word it is as wide as its ink, from `l` to `r`, and from there it gathers into the pill,
 * as in a funnel. `y`: where it begins, `line`: what the word stands on.
 */
export function funnelPath(l: number, r: number, y: number, line: number, { a: from, b: to, r0, r1, top }: Omit<Body, 'd'>): string {
  const mid = (from + to) / 2, base = top(mid), cx = (l + r) / 2, half = Math.max(4, Math.min((r - l) * 0.34, ((to - from) / 2 - 0.35 * Math.max(r0, r1)) * 0.82));
  // It stands as near under the word as the pill lets it.
  const lo = from + half + 0.35 * r0, hi = to - half - 0.35 * r1, foot = lo > hi ? mid : Math.max(lo, Math.min(hi, mid + (cx - mid) * 0.72)), x = cx + (foot - cx) * 0.55;
  // The more it has to narrow, the longer it takes for it.
  const yw = line + (base - line) * (0.78 - 0.23 * Math.min(1, (3 * half) / (r - l))), high = yw - y;
  if (base - line < 2) return '';
  const side = (g: 1 | -1) => {
    const out = Math.min(9, Math.max(3, (base - yw) * 0.8)), X = x + g * half, F = Math.max(from + r0 * 0.3, Math.min(to - r1 * 0.3, foot + g * (half + out))), yf = top(F), t = unit([-g, top(F - g) - yf]);
    return { up: [g < 0 ? l : r, y] as P, a: [g < 0 ? l : r, y + high * 0.62] as P, b: [X, yw - high * 0.36] as P, W: [X, yw] as P, c: [X, yw + (yf - yw) * 0.6] as P, d: [F + t[0] * out * 0.75, yf + t[1] * out * 0.75] as P, F: [F, yf] as P };
  };
  const p = (...ps: P[]) => ps.map(([a, b]) => `${f(a)} ${f(b)}`).join(' '), A = side(-1), B = side(1), deep = Math.min(5, -base * 0.4);
  return `M${p(A.up)}C${p(A.a, A.b, A.W)}C${p(A.c, A.d, A.F)}L${p([A.F[0] + 1, A.F[1] + deep])}L${p([B.F[0] - 1, B.F[1] + deep])}L${p(B.F)}C${p(B.d, B.c, B.W)}C${p(B.b, B.a, B.up)}Z`;
}

/** A value on a spring. */
export class Spring {
  x = 0; v = 0;
  private k: number; private c: number;
  constructor(k: number, c: number) { this.k = k; this.c = c; }
  to(goal: number, dt: number) { for (let i = 0, h = dt / 3; i < 3; i++) { this.v += (this.k * (goal - this.x) - this.c * this.v) * h; this.x += this.v * h; } return this.x; }
  still(goal: number, near = 0.004) { return Math.abs(this.x - goal) < near && Math.abs(this.v) < near * 12; }
}
