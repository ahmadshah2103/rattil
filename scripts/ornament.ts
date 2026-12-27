// Draws the ornament at the head of each surah, and writes it to src/ui/ornament.ts: node scripts/ornament.ts
// Two rows of tendrils run from a rosette to the name. Each circle holds a curl with a flower, and the stem passes over one
// circle and under the next. Only one quarter is drawn, the other three are its mirror images. The whole is 888 wide and 100 high.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

type Circle = [x: number, y: number, r: number, from?: number, to?: number];
const RAD = Math.PI / 180, n = (v: number) => String(+v.toFixed(1)), xy = (x: number, y: number) => `${n(x)} ${n(y)}`;

/** A pen that moves along arcs, so that a line never has a corner. `heading` in degrees; y points down. */
class Pen {
  d: string; x: number; y: number; heading: number;
  constructor(x: number, y: number, heading: number) { this.x = x; this.y = y; this.heading = heading; this.d = `M${xy(x, y)}`; }
  arc(r: number, turn: number) {
    const side = Math.sign(turn), a = (this.heading + 90 * side) * RAD, cx = this.x + r * Math.cos(a), cy = this.y + r * Math.sin(a), b = a + Math.PI + turn * RAD;
    this.x = cx + r * Math.cos(b); this.y = cy + r * Math.sin(b); this.heading += turn;
    this.d += `A${n(r)} ${n(r)} 0 ${Math.abs(turn) > 180 ? 1 : 0} ${side > 0 ? 1 : 0} ${xy(this.x, this.y)}`;
    return this;
  }
}

/** A leaf along a bent spine: it leaves its stem at x, y towards `h`, and turns by `bend` over its length. */
function leaf(x: number, y: number, h: number, length: number, bend: number, width: number): string {
  const steps = 6, one: number[][] = [], two: number[][] = [];
  let q = h * RAD;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, k = width * Math.sin(Math.PI * t ** 0.62), nx = -Math.sin(q), ny = Math.cos(q);
    one.push([x + nx * k * 0.62, y + ny * k * 0.62]); two.push([x - nx * k * 0.38, y - ny * k * 0.38]);
    x += (Math.cos(q) * length) / steps; y += (Math.sin(q) * length) / steps; q += (bend * RAD) / steps;
  }
  const through = (p: number[][]) => p.slice(1).map((b, i) => {
    const a = p[i], before = p[i - 1] ?? a, after = p[i + 2] ?? b;
    return `C${xy(a[0] + (b[0] - before[0]) / 6, a[1] + (b[1] - before[1]) / 6)} ${xy(b[0] - (after[0] - a[0]) / 6, b[1] - (after[1] - a[1]) / 6)} ${xy(b[0], b[1])}`;
  }).join('');
  return `M${xy(one[0][0], one[0][1])}${through(one)}${through(two.reverse())}Z`;
}

function flower(x: number, y: number, r: number, petals: number, turn: number, width: number): string {
  let d = '';
  for (let i = 0; i < petals; i++) {
    const a = (turn + (i * 360) / petals) * RAD, c = Math.cos(a), s = Math.sin(a), w = ((Math.PI * r) / petals) * width * 1.25, at = (q: number, v: number) => xy(x + q * c - v * s, y + q * s + v * c);
    d += `M${at(r * 0.18, 0)}C${at(r * 0.4, -w)} ${at(r * 0.92, -w)} ${at(r, 0)}C${at(r * 0.92, w)} ${at(r * 0.4, w)} ${at(r * 0.18, 0)}Z`;
  }
  return d;
}

const star = (x: number, y: number, r: number, inner: number, points: number, turn: number) =>
  `M${Array.from({ length: 2 * points }, (_, i) => { const a = (turn + (i * 180) / points) * RAD, k = i % 2 ? inner : r; return xy(x + k * Math.cos(a), y + k * Math.sin(a)); }).join('L')}Z`;

function tendrils(circles: Circle[]) {
  let stem = '', leaves = '', flowers = '', side = 1;
  circles.forEach(([x, y, r, from = 180, to = 0], i) => {
    const before = circles[i - 1], next = circles[i + 1], to_ = (c: Circle) => Math.atan2(c[1] - y, c[0] - x) / RAD;
    const a = before ? to_(before) : from, b = next ? to_(next) : to, on = (deg: number, k = 1) => [x + r * k * Math.cos(deg * RAD), y + r * k * Math.sin(deg * RAD)];
    const [px, py] = on(a), pen = new Pen(px, py, a + 90 * side).arc(r, side * (((side * (b - a)) % 360 + 360) % 360)), fork = { ...pen };
    pen.arc(r * 0.93, 70 * side).arc(r * 0.8, 80 * side).arc(r * 0.66, 85 * side).arc(r * 0.52, 55 * side);
    stem += pen.d;
    flowers += flower(x, y, r * 0.43, 6, side * 20, 0.74);
    const [qx, qy] = on(b + side * 128, 0.95);
    leaves += leaf(qx, qy, b + side * 256, r * 0.56, side * 62, r * 0.2); // inside the curl
    if (next) leaves += leaf(fork.x, fork.y, fork.heading - side * 26, r * 0.86, -side * 66, r * 0.23) + leaf(fork.x, fork.y, fork.heading + 180 + side * 24, r * 0.8, side * 62, r * 0.21); // where the stem divides
    side = -side;
  });
  return { stem, leaves, flowers };
}

const { stem, leaves, flowers } = tendrils([[105.4, 31.6, 17.4, 142], [139.6, 31, 17], [172.8, 30.2, 16.4], [204.3, 28.4, 15.4], [232.6, 25.4, 13.2], [255.6, 21.2, 10.2, 0, 8]]);
const between = [122.4, 156.2, 188.6, 218.6].map((x, i) => flower(x, 50, i % 2 ? 4 : 4.6, 4, 0, 0.62)).join('');
// The left end of the field with the name: from its upper edge, lobe by lobe, to the point in the middle, and the same way down.
const EDGE = 8.2, lobes: Circle[][] = [
  [[300, EDGE, 0], [294.5, 11, 0], [291.5, 16.5, 0]], [[284.5, 14, 0], [277, 17.5, 0], [275.5, 25, 0]], [[269, 24.5, 0], [263, 29.500, 0], [263.5, 36, 0]],
  [[258.500, 36.5, 0], [255, 40, 0], [255, 44.5, 0]], [[252, 47.500, 0], [247.500, 49, 0], [241, 50, 0]],
];
const line = (from: number[][]) => {
  const points = [...from, ...lobes.flat().map(([x, y]) => [x, y]).slice(1)], all = [...points, ...points.slice(0, -1).reverse().map(([x, y]) => [x, 100 - y])];
  return `${xy(all[0][0], all[0][1])}${Array.from({ length: (all.length - 1) / 3 }, (_, i) => `C${all.slice(1 + 3 * i, 4 + 3 * i).map(([x, y]) => xy(x, y)).join(' ')}`).join('')}`;
};

// The sign beside a page: a rosette of eight petals around x 50, y 70, one for each eighth of a juz. The first stands to the right of the top.
/** A petal with a point: `inner` and `r` are where it begins and ends, `w` is half of its width. */
const petal = (deg: number, inner: number, r: number, w: number, belly = 0.5) => {
  const a = deg * RAD, c = Math.cos(a), s = Math.sin(a), at = (q: number, v: number) => xy(50 + q * c - v * s, 70 + q * s + v * c), m = inner + (r - inner) * belly;
  return `M${at(inner, 0)}C${at(inner + (m - inner) * 0.3, -w * 0.9)} ${at(m - (m - inner) * 0.3, -w)} ${at(m, -w)}C${at(m + (r - m) * 0.5, -w)} ${at(r - (r - m) * 0.42, -w * 0.2)} ${at(r, 0)}C${at(r - (r - m) * 0.42, w * 0.2)} ${at(m + (r - m) * 0.5, w)} ${at(m, w)}C${at(m - (m - inner) * 0.3, w)} ${at(inner + (m - inner) * 0.3, w * 0.9)} ${at(inner, 0)}Z`;
};
const petals8 = Array.from({ length: 8 }, (_, i) => petal(-67.5 + i * 45, 22, 48, 12.4, 0.4));
const behind = Array.from({ length: 8 }, (_, i) => petal(-90 + i * 45, 24, 47, 6, 0.5)).join('');
/** What grows out of it above and below: a bud between two leaves. */
const bud = petal(-90, 46, 69, 5, 0.4) + leaf(51.4, 25.5, 6, 15, -88, 5) + leaf(48.6, 25.5, 174, 15, 88, 5);

writeFileSync(join(import.meta.dirname, '../src/ui/ornament.ts'), `// Drawn by scripts/ornament.ts. One quarter of the ornament around the name of a surah, and what stands on its axis.
export const STEM = '${stem}';
export const LEAVES = '${leaves}';
export const FLOWERS = '${flowers}';
export const BETWEEN = '${between}';
export const PETALS = '${flower(49, 50, 31.5, 16, 0, 0.92)}';
export const STAR = '${star(49, 50, 16, 8.6, 8, 22.5)}';
export const HEART = '${flower(49, 50, 7.4, 8, 0, 0.9)}';
/** The left half of the field with the name, and the line inside its end. */
export const FIELD = 'M445 ${EDGE}L${line([[310, EDGE], [300, EDGE]])}H445';
export const RIM = 'M${line([[306, 4.5], [299, 6]])}';
/** The sign beside a page, 100 wide and 140 high: its petals, the leaves behind them, and what grows out of it at the top. */
export const EIGHTHS = ['${petals8.join("', '")}'];
export const BEHIND = '${behind}';
export const BUD = '${bud}';
`);
