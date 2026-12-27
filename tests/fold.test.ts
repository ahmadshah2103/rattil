// The geometry of a page that is turned at its corner: what is drawn with it must fit together without a gap.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOM, cornerOf, foldAt, landed, turned, wayTo, within, type Paper, type Spot } from '../src/ui/fold.ts';

type M = [number, number, number, number, number, number];
const by = (m: M, n: M): M => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
/** What a CSS transform does, from its text. */
const read = (css: string): M => [...css.matchAll(/(\w+)\(([^)]*)\)/g)].reduce<M>((m, [, f, v]) => {
  const [a, b] = v.split(',').map(parseFloat);
  return by(m, f === 'translate' ? [1, 0, 0, 1, a, b] : f === 'rotate' ? [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0] : [a, 0, 0, b, 0, 0]);
}, [1, 0, 0, 1, 0, 0]);
const put = (m: M, [x, y]: Spot): Spot => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const near = (a: Spot, b: Spot, what: string, by = 0.6) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < by, `${what}: ${a.map((v) => v.toFixed(1))} is not ${b.map((v) => v.toFixed(1))}`);
/** Is that place inside a box that is moved like this? Its edge runs along the fold, so a page begins where the box has its zero. */
const seen = (clip: M, s: Spot) => { const d = clip[0] * clip[3] - clip[1] * clip[2]; return (clip[3] * (s[0] - clip[4]) - clip[2] * (s[1] - clip[5])) / d + ROOM > 0; };

const PAPERS: [string, Paper][] = [['to the next page', { out: 100, spine: 500, top: 50, bottom: 650 }], ['to the page before', { out: 900, spine: 500, top: 50, bottom: 650 }]];
const holds = (p: Paper, low: boolean) => [0.02, 0.15, 0.4, 0.7, 0.98].flatMap((q) => [-60, 0, 90].map((dy) => within(p, low, [p.out + 2 * (p.spine - p.out) * q, (low ? p.bottom : p.top) + dy])));

for (const [name, p] of PAPERS) for (const low of [true, false]) {
  const what = `${name}, ${low ? 'lower' : 'upper'} corner`, corner = cornerOf(p, low);

  test(`the page below stands still, and the corner is where it is held: ${what}`, () => {
    for (const at of holds(p, low)) {
      const f = foldAt(p, low, at, 100), below = by(read(f.below[0]), read(f.below[1])), above = by(read(f.above[0]), read(f.above[1]));
      for (const s of [corner, [300, 300], [700, 640]] as Spot[]) near(put(below, s), s, 'below');
      near(put(above, landed(p, low)), at, 'the corner of the other side'); // which lies on the far side once the page is turned
      const m = above[0] * above[3] - above[1] * above[2];
      assert.ok(Math.abs(m - 1) < 1e-3, 'the writing on the other side is not mirrored');
    }
  });

  test(`what is laid bare and what is folded over meet at the fold: ${what}`, () => {
    for (const at of holds(p, low)) {
      const f = foldAt(p, low, at, 100), below = read(f.below[0]), above = read(f.above[0]), mid: Spot = [(at[0] + corner[0]) / 2, (at[1] + corner[1]) / 2], n = Math.hypot(at[0] - corner[0], at[1] - corner[1]);
      const [x, y] = [(at[0] - corner[0]) / n, (at[1] - corner[1]) / n];
      for (const along of [-200, 0, 200]) {
        const on = (d: number): Spot => [mid[0] + x * d - y * along, mid[1] + y * d + x * along];
        assert.ok(seen(below, on(-2)) && !seen(below, on(2)), 'below: only towards the corner');
        assert.ok(seen(above, on(2)) && !seen(above, on(-2)), 'above: only away from it');
      }
      assert.ok(seen(below, corner));
    }
  });

  test(`paper does not stretch, and stays at the spine: ${what}`, () => {
    const w = Math.abs(p.spine - p.out), h = p.bottom - p.top, own: Spot = [p.spine, low ? p.bottom : p.top], other: Spot = [p.spine, low ? p.top : p.bottom];
    for (const at of [[-900, 2000], [2000, -900], [500, 300], [480, 20], [p.out, p.top + 200]] as Spot[]) {
      const [x, y] = within(p, low, at);
      assert.ok(Math.hypot(x - own[0], y - own[1]) <= w + 1, `${at}`);
      assert.ok(Math.hypot(x - other[0], y - other[1]) <= Math.hypot(w, h) + 1, `${at}`);
    }
    near(within(p, low, landed(p, low)), landed(p, low), 'turned');
  });

  test(`it falls all the way, and only forwards: ${what}`, () => {
    const from = within(p, low, [p.out + (p.spine - p.out) * 0.7, corner[1] - 30]);
    for (const to of [landed(p, low), corner]) {
      const way = wayTo(p, low, from, to, 30, (t) => t), far = way.map((s) => turned(p, s)), d = Math.sign(far.at(-1)! - far[0]);
      assert.equal(way.length, 31);
      near(way.at(-1)!, to, 'the end');
      assert.ok(far.every((q, i) => !i || d * (q - far[i - 1]) >= -1e-9), far.map((q) => q.toFixed(2)).join(' '));
      // From one picture to the next nothing may spin round.
      const spins = way.map((s) => [...foldAt(p, low, s, 100).below.join(' ').matchAll(/rotate\(([^r]+)rad/g)].map((m) => +m[1]));
      assert.ok(spins.every((a, i) => !i || a.every((v, j) => Math.abs(v - spins[i - 1][j]) < 0.8)), spins.map((a) => a[0].toFixed(2)).join(' '));
    }
  });
}
