// The pills under the lines of a verse, and the ball that carries the beat from one to the next.
// Every pill wants to hang straight under its letter. Where there is no room they line up side by side, and the one that
// sounds always slides to its letter. All of it is one drawing behind the words, made outside React, because it changes on
// every frame while somebody recites.
import { bump, fill, neckPath, pillBody, pillOf, settle, Spring, type Flow, type Pill } from './pour.ts';
import type { Grip } from './ink.ts';
import type { P } from './curve.ts';
import type { Family } from '../lib/rules.ts';

/** What is heard of a sound at this moment: how many counts so far, and whether it is still going on. */
export interface Heard { v: number; on: boolean }
export type Hue = Family | 'red' | 'amber';
/** A pill: a sound to hold, hum or bounce, or a remark about a word. */
export interface Bead {
  id: string;
  /** The word it hangs from, and from when to when it is due: words, and shares of a word, since the first one. */
  w: number; when: number; end?: number;
  hue: Hue;
  /** Counts the rule asks for. A bounce has one circle, a remark has none. */
  n: number;
  /** The longest it may be, where more than one length is right. */
  most?: number;
  act: string;
  bounce?: boolean;
  letter: () => Grip | null;
  /** Counts shown when nobody recites. */
  value: number;
  state?: 'met' | 'off';
  /** Read on every frame while there is something to follow. */
  flow?: (() => Heard) | null;
  /** Not to be pressed for now. */
  busy?: boolean;
  /** Its word is hidden, and so is the pill. */
  hid?: boolean;
  name?: string;
  onTap?: () => void;
}
/** A letter the ball comes down on. `to`: a pill it goes through, until `end`. */
export interface Stop { w: number; when: number; end: number; x: () => number | null; to?: string }
export interface Scene {
  beads: Bead[]; stops: Stop[]; rtl: boolean; k: number; sign: boolean;
  /** Where somebody is who recites, in the same measure as `when`. Not there: nobody does. */
  where: (() => number | null) | null;
  loud?: () => number;
}
export interface Shelf { from: number; /** The middle of the pills, and the height the ball lands on. */ mid: number; lane: number }

/** Woken when something begins to sound. */
export const lamps = new Set<() => void>();
/** What sounds right now, for whatever else on the page goes along with it. */
export const sounding: { hue: Hue | null; v: number; n: number; on: boolean } = { hue: null, v: 0, n: 0, on: false };

/** So far beside its pill a letter may be, and still be joined to it. */
const LEAN = 46;
const BEAT = 420; // ms per count when trying a length by hand
export const GAP = 8;
const SVG = 'http://www.w3.org/2000/svg';
export const still = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x)), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };
export const middle = (g: Grip) => (g.edge[0][0] + g.edge[g.edge.length - 1][0]) / 2;

let pen: CanvasRenderingContext2D | null = null;
const widths = new Map<string, number>();
/** How wide a word in a pill is. */
export function wordWidth(text: string, size: number): number {
  const key = `${size}|${text}`;
  let w = widths.get(key);
  if (w === undefined) {
    pen ??= document.createElement('canvas').getContext('2d');
    if (!pen) return text.length * size * 0.56;
    pen.font = `600 ${size}px 'Readex Pro Variable', 'Readex Pro', system-ui, sans-serif`;
    widths.set(key, w = pen.measureText(text).width);
  }
  return w;
}
if (typeof document !== 'undefined') document.fonts?.addEventListener('loadingdone', () => widths.clear());

const make = <K extends keyof SVGElementTagNameMap>(tag: K, to: Element, at: Record<string, string | number> = {}): SVGElementTagNameMap[K] => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(at)) e.setAttribute(k, String(v));
  to.append(e);
  return e;
};
const put = (e: Element, k: string, v: string) => { if (e.getAttribute(k) !== v) e.setAttribute(k, v); };
let ids = 0;

interface Count { ring: SVGPathElement; gap: number; num?: SVGTextElement; ink: SVGPathElement; knock?: SVGTextElement; share: number }
/** The drawing of one pill, at (0, 0) of its group: from the left end, and from its middle. */
export class Art {
  readonly g: SVGGElement; readonly pill: Pill;
  private shell: SVGGElement; private body: SVGPathElement; private neck: SVGPathElement; private seep: SVGPathElement; private lamp: SVGCircleElement;
  private parts: SVGGElement; private word?: SVGTextElement; private tick?: SVGPathElement; private sign?: SVGPathElement; private cut: SVGPathElement; private counts: Count[] = [];
  private bead: Pick<Bead, 'n' | 'most' | 'act' | 'bounce' | 'hue'>; private rtl: boolean; private id = `p${ids++}`;
  /** 1: it was right, and has a tick where its word was. */
  ticked = 0;
  constructor(to: Element, bead: Pick<Bead, 'n' | 'most' | 'act' | 'bounce' | 'hue'>, k: number, rtl: boolean, sign: boolean) {
    this.bead = bead; this.rtl = rtl;
    const id = this.id;
    this.pill = pillOf(bead.n, k, bead.act ? wordWidth(bead.act, 13 * k) : 0, sign && !!bead.act && bead.n > 0);
    this.g = make('g', to, { class: 'bead', 'data-f': bead.hue });
    const defs = make('defs', this.g), run = make('linearGradient', defs, { id: `${id}a`, x1: 0, x2: 0, y1: 0, y2: 1 }), glow = make('radialGradient', defs, { id: `${id}b` });
    for (const [at, o] of [[0, 1], [0.3, 0.72], [0.72, 0.16], [1, 0]]) make('stop', run, { offset: at, 'stop-opacity': o });
    for (const [at, o] of [[0, 0.9], [0.35, 0.5], [0.7, 0.13], [1, 0]]) make('stop', glow, { offset: at, 'stop-opacity': o });
    this.cut = make('path', make('clipPath', defs, { id: `${id}c` }));
    this.shell = make('g', this.g, { class: 'shell' }); this.neck = make('path', this.shell); this.body = make('path', this.shell);
    this.seep = make('path', this.g, { fill: `url(#${id}a)` });
    this.lamp = make('circle', this.g, { r: 19 * k, cy: 0, fill: `url(#${id}b)`, opacity: 0 });
    this.parts = make('g', this.g, { class: 'parts' });
    if (bead.act) {
      this.word = make('text', this.parts, { y: 0, 'font-size': 13 * k }); this.word.textContent = bead.act;
      if (bead.n) this.tick = make('path', this.parts, { class: 'line', 'stroke-width': 2.1 * k, d: '' });
      if (sign && bead.n) this.sign = make('path', this.parts, { class: 'line', 'stroke-width': 1.7 * k });
    }
    for (let i = 0; i < bead.n; i++) this.count(i);
  }
  private count(i: number): Count {
    const p = this.pill, c: Count = { ring: make('path', this.parts, { class: 'ring', 'stroke-width': 1.4 * p.k }), gap: -1, ink: undefined!, share: -1 };
    const text = (cls: string) => { const t = make('text', this.parts, { class: cls, y: 0, 'font-size': 10.6 * p.k }); t.textContent = String(i + 1); return t; };
    if (!this.bead.bounce) c.num = text('no');
    c.ink = make('path', this.parts, { class: 'ink' });
    if (!this.bead.bounce) c.knock = text('knock');
    if (i >= (this.bead.most ?? p.n)) for (const e of [c.ring, c.num, c.ink, c.knock]) e?.classList.add('more');
    return this.counts[i] = c;
  }
  /** What the counts beyond the rule add to its length. */
  extra(v: number) { const e = this.pill.n && !this.bead.bounce ? clamp(v - this.pill.n, 0, 3) : 0; return (Math.floor(e) + ease(Math.min(1, (e % 1) * 4))) * this.pill.u; }
  /** How long it is with them. */
  long(v: number, open = 1) { return this.wide(open) + this.extra(v); }
  /** `open`: 1 with its word, 0 without, and -1 with its counts one behind the other. */
  wide(open = 1, ticked = this.ticked) { const p = this.pill; return open < 0 ? p.w0 - (p.n - 1) * (p.u - this.step(open)) : mix(p.w0, mix(p.w, p.w1, ticked), open); }
  private first(open: number) { const p = this.pill; return open < 0 ? p.first0 : mix(p.first0, mix(p.first, p.first1, this.ticked), open); }
  /** From one count to the next. */
  private step(open: number) { const p = this.pill; return open < 0 ? mix(p.u, 5.2 * p.k, -open) : p.u; }
  /** Where the counts have got to, from the left end. */
  head(v: number, open = 1) { const p = this.pill, x = this.first(open) + (clamp(v, 0.2, p.n + 3) - 0.5) * this.step(open); return this.rtl ? this.long(v, open) - x : x; }

  draw(o: { v: number; open?: number; live: number; give: number; loud: number; t: number; tone: number; hop: number; pointer: number | null; neck: { grip: Grip; mid: number; join: number } | null }) {
    const { pill: p, rtl, bead: b } = this, k = p.k, open = o.open ?? 1, first = this.first(open), told = clamp((open - 0.8) / 0.2, 0, 1), says = told * clamp(1 - this.ticked * 3, 0, 1), W = this.long(o.v, open), X = (x: number) => (rtl ? W - x : x), live = clamp(o.live, 0, 1), hum = b.hue === 'hum';
    const head = this.head(o.v, open), step = this.step(open), alone = 1 - clamp(-open * 3, 0, 1), q: Flow = { live: Math.max(0, o.live), give: o.give, loud: o.loud, t: o.t, hum, at: o.pointer ?? head };
    const shape = pillBody(p, q, W);
    put(this.body, 'd', shape.d);
    put(this.shell, 'opacity', (LIT.rest + (LIT.shell - LIT.rest) * live).toFixed(3));
    this.g.toggleAttribute('data-on', live > 0.35);
    put(this.parts, 'opacity', (o.tone + (1 - o.tone) * live).toFixed(3));
    put(this.lamp, 'opacity', (live * LIT.lamp).toFixed(3)); put(this.lamp, 'cx', head.toFixed(1));
    if (this.word) { put(this.word, 'x', X(p.word).toFixed(1)); put(this.word, 'opacity', (this.tick ? says : told).toFixed(2)); }
    if (this.tick) { const x = X(p.tick); put(this.tick, 'opacity', (told * clamp(this.ticked * 1.6 - 0.6, 0, 1)).toFixed(2)); put(this.tick, 'd', this.ticked ? `M${(x - 5 * k).toFixed(1)} ${(0.6 * k).toFixed(1)}l${(3.4 * k).toFixed(1)} ${(3.4 * k).toFixed(1)}l${(6.6 * k).toFixed(1)} ${(-7.6 * k).toFixed(1)}` : ''); }
    if (this.sign) put(this.sign, 'opacity', says.toFixed(2));
    if (this.sign) put(this.sign, 'd', signOf(b, X(p.sign), k, live, o.t, o.loud));

    const shown = Math.max(p.n, b.bounce ? 1 : Math.ceil(Math.min(o.v, p.n + 3) - 0.04));
    for (let i = 0; i < Math.max(shown, this.counts.length); i++) {
      const c = this.counts[i] ?? this.count(i), x = X(i < p.n ? first + i * step : first + (p.n - 1) * step + (i - p.n + 1) * p.u), at = x.toFixed(1), more = i >= p.n, gap = i < p.n - 1 ? step : 2 * p.r;
      put(c.ring, 'transform', `translate(${at} 0)`); if (c.num) put(c.num, 'x', at); if (c.knock) put(c.knock, 'x', at);
      if (gap !== c.gap) { c.gap = gap; put(c.ring, 'd', ringOf(p.r - 0.7 * k, gap, rtl)); }
      if (i < p.n - 1) for (const e of [c.num, c.knock]) if (e) put(e, 'opacity', alone.toFixed(2));
      if (more) for (const e of [c.ring, c.num, c.ink, c.knock]) if (e) put(e, 'opacity', clamp((o.v - i) * 4, 0, 1).toFixed(2));
      if (b.bounce) { // a small ball in a bowl: it jumps, and spreads until the bowl is full where it comes down
        const s = ease(o.v) * (1 - clamp(o.hop / (5 * k), 0, 1)), r = p.r * mix(0.42, 1, s), y = mix(p.r * 0.58 - 2.2 * k, 0, s) - o.hop;
        put(c.ink, 'd', fill(x, r, 1, 0)); put(c.ink, 'transform', `translate(0 ${y.toFixed(1)})`);
        continue;
      }
      const share = clamp(o.v - i, 0, 1), full = share >= 0.985, half = share > 0.015 && !full;
      if (half) {
        const d = fill(x, p.r, share, (hum ? Math.sin(o.t * 21) * 0.09 : Math.sin(o.t * 8.5) * 0.17) * p.r * live * (0.7 + o.loud));
        put(c.ink, 'd', d); put(this.cut, 'd', d); put(c.knock!, 'clip-path', `url(#${this.id}c)`);
      } else if (share !== c.share || full) { put(c.ink, 'd', full ? fill(x, p.r, 1, 0) : ''); c.knock!.removeAttribute('clip-path'); }
      put(c.knock!, 'visibility', full || half ? 'visible' : 'hidden');
      c.share = share;
    }

    // The neck. It rises out of the pill as a drop, takes hold of the letter, and is one shape with both.
    const N = o.neck;
    if (!N || N.join <= 0) { put(this.neck, 'd', ''); put(this.seep, 'd', ''); return; }
    const foot = clamp(N.mid, 11 * k, W - 11 * k);
    if (N.join < 0.8) {
      const s = ease(N.join / 0.8), base = shape.top(foot), low = Math.max(N.grip.edge[0][1], N.grip.edge[N.grip.edge.length - 1][1]);
      put(this.neck, 'd', bump(mix(foot, N.mid, s * 0.7), base, mix(base - 1, low + 3 * k, s), 15 * k * (0.5 + 0.5 * s), mix(6, 3.6, s) * k)); put(this.seep, 'd', '');
      return;
    }
    const s = ease((N.join - 0.8) / 0.2), wave = (x: number) => Math.sin(Math.PI * x);
    const d = neckPath({ grip: N.grip, foot, on: shape, waist: k * (mix(3, 5.8, s) + 1.5 * live + 1.4 * o.loud * live), flare: k * (8 + 2 * live),
      sway: live ? (x) => live * k * (hum ? 0.8 * wave(x) * Math.sin(o.t * 50) + 0.35 * Math.sin(2 * Math.PI * x) * Math.sin(o.t * 73) : 0.5 * wave(x) * Math.sin(o.t * 5.3)) : undefined,
      swell: live ? (x) => live * k * 0.6 * wave(x) * Math.sin(7.5 * x - o.t * 13) : undefined });
    put(this.neck, 'd', d); put(this.seep, 'd', d); put(this.seep, 'opacity', (s * mix(0.3 * o.tone, 0.95, live)).toFixed(3));
  }
  drop() { this.g.remove(); }
}
/** A circle, or the part of it that shows when the next one lies on it, `gap` further on. */
function ringOf(r: number, gap: number, rtl: boolean): string {
  if (gap >= 2 * r) return `M${(-r).toFixed(2)} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
  const x = (rtl ? -gap : gap) / 2, y = Math.sqrt(r * r - x * x);
  return `M${x.toFixed(2)} ${(-y).toFixed(2)}A${r} ${r} 0 1 ${rtl ? 1 : 0} ${x.toFixed(2)} ${y.toFixed(2)}`;
}
/** How strongly a pill shows while it sounds. The theme decides. */
export const LIT = { rest: 0.15, shell: 0.42, lamp: 0.6 };
export const readTones = (e: Element) => { const s = getComputedStyle(e); LIT.rest = parseFloat(s.getPropertyValue('--rest')) || 0.15; LIT.shell = parseFloat(s.getPropertyValue('--lit')) || 0.42; LIT.lamp = parseFloat(s.getPropertyValue('--lamp')) || 0.6; };
function signOf(b: Pick<Bead, 'n' | 'bounce' | 'hue'>, x: number, k: number, live: number, t: number, loud: number): string {
  const f = (n: number) => (n * k).toFixed(1), M = (a: number, y: number) => `M${(x + a * k).toFixed(1)} ${f(y)}`;
  if (b.bounce) return `${M(-6.5, 3.6)}q${f(3.4)} ${f(-12)} ${f(7)} 0q${f(2.4)} ${f(-6.6)} ${f(5)} 0`;
  if (b.hue === 'hum') return [2.2, 4.4, 5.8, 3.6, 2].map((h, i) => { const y = h * (1 + live * (0.35 + 0.5 * loud) * Math.sin(t * 26 + i * 1.9)); return `${M((i - 2) * 3, -y)}v${f(2 * y)}`; }).join('');
  const w = 6.4 + live * 0.9 * Math.sin(t * 6);
  return `${M(-w, 0)}h${f(2 * w)}${M(-w + 3, -3)}l${f(-3)} ${f(3)}l${f(3)} ${f(3)}${M(w - 3, -3)}l${f(3)} ${f(3)}l${f(-3)} ${f(3)}`;
}

/** Moves pills that stand side by side, so that none is past either end. */
function within(x: number[], wide: number[], gap: number, room: number) {
  const n = x.length - 1, step = (j: number) => (wide[j] + wide[j + 1]) / 2 + gap;
  for (let j = 0; j <= n; j++) x[j] = Math.max(x[j], j ? x[j - 1] + step(j - 1) : wide[0] / 2);
  for (let j = n; j >= 0; j--) x[j] = Math.min(x[j], j < n ? x[j + 1] - step(j) : room - wide[n] / 2);
}

/** How much room some pills need side by side, with their words or without. */
export const roomFor = (beads: Bead[], k: number, words: boolean) => beads.reduce((a, b) => { const p = pillOf(b.n, k, b.act ? wordWidth(b.act, 13 * k) : 0); return a + (words ? p.w : p.w0) + GAP * k; }, -GAP * k);

interface Item {
  bead: Bead; art: Art; row: number; grip: Grip | null; mid: number; near: number;
  x: Spring; goal: number; placed: boolean; w: number; open: number; unfold: number; v: number; /** Whether it shows the counts beyond the rule, and how much of them right now. */ spare: number; more: number; live: Spring; give: Spring; tone: number; loud: number; join: number; lit: number; count: number;
  hop: { y: number; v: number; armed: boolean }; pointer: number | null; pressed: boolean; own: (() => number) | null; held: number | null; tap: HTMLElement | null; timer: number;
}

export class Strand {
  private items: Item[] = []; private scene!: Scene; private rows: Shelf[] = []; private wide = 0; private bleed = 0;
  private svg: SVGSVGElement; private host: HTMLElement; private ball: HTMLElement;
  private focus: Item | null = null; private wish: Item | null = null; private since = 0; private kept = new Map<number, Item>(); private picked: Item | null = null;
  private at = { x: 0, y: 0, a: 0, row: -1, hue: '' }; private spots: (number | null)[] = [];
  private raf = 0; private last = 0; private t = Math.random() * 9; private look = '';
  /** A length was tried by hand. */
  tried: ((id: string, v: number | null) => void) | null = null;

  constructor(host: HTMLElement, svg: SVGSVGElement, ball: HTMLElement) { this.host = host; this.svg = svg; this.ball = ball; }

  /** New beads, or new ways to follow them. Pills that were there stay as they are. */
  set(scene: Scene, taps: Map<string, HTMLElement>) {
    const old = new Map(this.items.map((i) => [i.bead.id, i])), look = `${scene.k}|${scene.rtl}|${scene.sign}`, same = look === this.look;
    this.look = look; this.scene = scene;
    this.items = [...scene.beads].sort((a, b) => a.when - b.when).map((bead): Item => {
      const was = old.get(bead.id), fits = was && same && was.bead.n === bead.n && was.bead.most === bead.most && was.bead.act === bead.act && was.bead.hue === bead.hue;
      if (fits) { was.bead = bead; was.tap = taps.get(bead.id) ?? null; old.delete(bead.id); return was; }
      return {
        bead, art: new Art(this.svg, bead, scene.k, scene.rtl, scene.sign), row: 0, grip: null, mid: 0, near: 0, x: new Spring(150, 24.5), goal: 0, placed: false, w: 0, open: 1, unfold: 1, v: bead.flow ? 0 : was?.v ?? bead.value, spare: 1, more: 1,
        live: new Spring(230, 24), give: new Spring(430, 16), tone: 0.9, loud: 0, join: 0, lit: 0, count: 0, hop: { y: 0, v: 0, armed: true }, pointer: null, pressed: false, own: null, held: null, tap: taps.get(bead.id) ?? null, timer: 0,
      };
    });
    for (const i of old.values()) { clearTimeout(i.timer); i.art.drop(); }
    for (const i of this.items) i.art.g.classList.toggle('hid', !!i.bead.hid);
    const has = (i: Item | null) => (i && this.items.includes(i) ? i : null);
    this.focus = has(this.focus); this.wish = has(this.wish); this.picked = has(this.picked);
    for (const [r, i] of this.kept) if (!this.items.includes(i)) this.kept.delete(r);
    if (!scene.where) this.kept.clear();
    this.wake();
  }
  /** The words have a new place: look where the letters are now. */
  measure(rows: Shelf[]) {
    const box = this.host.getBoundingClientRect(), rowOf = (w: number) => { let r = 0; while (r + 1 < rows.length && rows[r + 1].from <= w) r++; return r; };
    this.rows = rows; this.wide = box.width; readTones(this.host);
    // They may go a little past the lines, but never up to the edge of what is in view.
    const view = this.host.closest('.pane, .stage, .screen')?.getBoundingClientRect(), beside = view ? Math.min(box.left - view.left, view.right - box.right) - 6 : Infinity;
    this.bleed = Math.max(0, Math.min(parseFloat(getComputedStyle(this.host).getPropertyValue('--bleed')) - 8 || 0, beside));
    for (const i of this.items) {
      const g = i.bead.letter(), row = rowOf(i.bead.w);
      i.grip = g && { edge: g.edge.map(([x, y]): P => [x - box.left, y - box.top]), l: g.l, r: g.r };
      if (i.grip) i.mid = middle(i.grip);
      if (row !== i.row) { i.row = row; i.placed = false; }
    }
    this.spots = this.scene.stops.map((s) => { const x = s.x(); return x === null ? null : x - box.left; });
    this.stopsAt = this.scene.stops.map((s) => rowOf(s.w));
    this.fold();
    for (const i of this.items) { if (!i.placed) { i.open = i.unfold; i.more = i.spare; i.art.ticked = this.ticks(i); } i.w = i.art.wide(i.open); }
    this.aim();
    for (const i of this.items) { if (!i.placed) { i.x.x = i.goal; i.x.v = 0; i.placed = true; i.join = this.reaches(i) ? 1 : 0; if (!this.scene.where) { i.tone = i.bead.state === 'met' ? 0.82 : 1; i.live.x = i.bead.state === 'off' ? 0.62 : 0; } } this.paint(i, null); }
    this.wake();
  }
  private stopsAt: number[] = [];
  end() { cancelAnimationFrame(this.raf); this.raf = 0; for (const i of this.items) { clearTimeout(i.timer); i.art.drop(); } this.items = []; if (sounding.on || sounding.hue) { sounding.on = false; sounding.hue = null; } }
  wake() { if (!this.raf) { this.last = 0; this.raf = requestAnimationFrame(this.frame); } }

  // --- by hand: a tap plays it, and pressing fills the pill for as long as the finger stays
  private find(id: string) { return this.items.find((i) => i.bead.id === id); }
  press(id: string) {
    const i = this.find(id);
    if (!i || i.bead.busy || i.bead.hid) return;
    clearTimeout(i.timer);
    i.held = null; i.pressed = true; i.give.v -= 2.6; this.picked = i; this.tried?.(id, null);
    if (!i.bead.bounce && i.bead.n) i.timer = window.setTimeout(() => {
      const t0 = performance.now(), n = i.bead.n;
      let told = 0;
      i.own = () => { const v = (performance.now() - t0) / BEAT, c = Math.floor(v); if (c > told && c <= n) { told = c; navigator.vibrate?.(c === n ? 22 : 8); } return Math.min(n + 2.6, v); };
      this.wake();
    }, 200);
    this.wake();
  }
  release(id: string, tap: boolean) {
    const i = this.find(id);
    if (!i?.pressed) return;
    clearTimeout(i.timer);
    i.pressed = false;
    if (i.own) {
      const v = i.own();
      i.own = null; i.held = v; this.tried?.(id, v);
      i.timer = window.setTimeout(() => { i.held = null; this.picked = null; this.tried?.(id, null); this.wake(); }, 1900);
    } else { this.picked = null; if (tap) i.bead.onTap?.(); }
    this.wake();
  }
  /** A pointer over a pill, from the left end of it. */
  over(id: string, x: number | null) { const i = this.find(id); if (!i || (x !== null && i.bead.busy)) return; if (x !== null && i.pointer === null && i.bead.bounce && !i.hop.v && !i.hop.y && !still?.matches) i.hop.v = 190; i.pointer = x; this.wake(); }
  /** Brings a pill under its letter, for somebody who walks along with the keyboard. */
  pick(id: string | null) { this.picked = id ? this.find(id) ?? null : null; this.wake(); }

  // --- where everything belongs
  /** Whether its neck gets to the letter. It may lean over a neighbour, but not so far that it lies on it. */
  private reaches(i: Item) { if (!i.grip || !i.bead.n) return false; const k = this.scene.k, a = i.goal - i.w / 2 + 11 * k, b = i.goal + i.w / 2 - 11 * k, lean = LEAN * k; return i.mid > a - lean && i.mid < b + lean; }
  /** The pills of a line, from left to right. */
  private line(r: number) { const dir = this.scene.rtl ? -1 : 1; return this.items.filter((i) => i.row === r).sort((a, b) => a.mid - b.mid || (a.bead.when - b.bead.when) * dir); }
  /** The one of a line that belongs under its letter, before all others. */
  private first(r: number) { return this.picked?.row === r ? this.picked : this.focus?.row === r ? this.focus : this.kept.get(r) ?? null; }
  /** Where the middle of that one goes, number `f` in its line, with its letter at `x`: as near to it as the others leave it room. If there
   *  is no room for all, never so far off that it has to let go of it. `over`: how much of the others is out of view then, left and right. */
  private under(f: number, x: number, wide: number[]): { x: number; over: [number, number] } {
    const { k } = this.scene, sum = (from: number, to: number) => { let s = 0; for (let j = from; j < to; j++) s += wide[j] + GAP * k; return s; };
    const a = wide[f] / 2 - this.bleed, z = this.wide - a, l = sum(0, f), r = sum(f + 1, wide.length), far = Math.max(0, wide[f] / 2 - 11 * k);
    const all = a + l <= z - r, at = all ? clamp(x, a + l, z - r) : clamp(clamp((a + l + z - r) / 2, x - far, x + far), a, Math.max(a, z));
    return { x: at, over: [a + l - at, at - (z - r)] };
  }
  private ticks(i: Item) { return !this.scene.where && i.bead.state === 'met' && !i.own && i.held === null ? 1 : 0; }
  /** The counts it shows. */
  private shown(i: Item, more = i.more) { return i.v > i.bead.n ? i.bead.n + (i.v - i.bead.n) * more : i.v; }
  /** Every line shows its pills with their words if there is room. If not, the words are folded away, but for the one that matters now. And
   *  where even that is too much, the longest ones lay their counts one behind the other, so that each still hangs from its letter. */
  private fold() {
    const gap = GAP * this.scene.k, moving = !!this.scene.where, extra = (i: Item) => i.art.extra(this.shown(i, i.spare)), long = (i: Item, open: number) => i.art.wide(open, this.ticks(i)) + extra(i);
    for (const i of this.items) i.spare = 1;
    this.rows.forEach((_, r) => {
      const list = this.items.filter((i) => i.row === r), now = moving ? this.first(r) : null, all = (f: (i: Item) => number) => list.reduce((a, i) => a + f(i) + gap, -gap), size = (i: Item, open: number) => (now ? i.art.wide(open) : long(i, open));
      // With all words, without them, and then with the counts of the longest pills one behind the other, of the next ones as well, and so on:
      // whichever gets the most pills to their letters, and the first of those. Of several words only the very long ones give up their counts.
      const lens = [...new Set(list.filter((i) => i.bead.n > 1).map((i) => i.bead.n))].sort((a, b) => b - a), one = list.every((i) => i.bead.w === list[0].bead.w), line = this.line(r), mids = line.map((i) => i.mid), even = line.map(() => 1);
      let whole = false, least = Infinity, most = -1;
      for (const from of [0, Infinity, ...lens.filter((n) => one || n > 5)]) {
        const open = (i: Item) => (!from || !i.bead.n ? 1 : i.bead.n > 1 && i.bead.n >= from ? -1 : 0), wide = line.map((i) => size(i, open(i))), room = wide.reduce((a, w) => a + w + gap, -gap) <= this.wide, x = settle(room ? mids.map((m, j) => clamp(m, wide[j] / 2, this.wide - wide[j] / 2)) : mids, wide, even, gap);
        if (room) within(x, wide, gap, this.wide);
        // What does not fit is worth less than anything that does.
        const near = (room ? line.length : 0) + line.filter((i, j) => !i.bead.n || Math.abs(mids[j] - x[j]) < wide[j] / 2 + (LEAN - 11) * this.scene.k - 2).length;
        if (near > most) { most = near; least = from; whole = !from; }
      }
      const rest = (i: Item) => (i !== now && i !== this.focus && i.bead.n > 1 && i.bead.n >= least && !whole ? -1 : 0);
      let left = this.wide - all((i) => size(i, rest(i)));
      for (const i of list) {
        const pick = i === this.picked || i.pointer !== null || i.pressed || i.own || i.held !== null, bare = size(i, rest(i));
        i.unfold = whole || pick || !i.bead.n || (moving && i === this.focus) ? 1 : rest(i);
        if (i.unfold > 0 && !whole) left -= size(i, 1) - bare;
      }
      // What was too short or too long shows its counts, and its word, if there is room.
      if (!whole && !moving) for (const to of [0, 1]) for (const i of list) { const more = size(i, to) - size(i, i.unfold); if (i.unfold < to && i.bead.state === 'off' && left >= more) { i.unfold = to; left -= more; } }
      if (!now) return;
      // And where the others would be out of view, or push it away from its letter: those at that end first. Next, they do without the
      // counts beyond the rule.
      const f = line.indexOf(now);
      for (let more = true; more;) {
        const x = now.mid + ((this.scene.rtl ? -1 : 1) * extra(now)) / 2, own = long(now, now.unfold), { x: at, over: [l, z] } = this.under(f, x, line.map((i) => long(i, i.unfold))), far = Math.max(0, own / 2 - 11 * this.scene.k) + 1;
        const folds = (i: Item) => i !== now && i.bead.n > 0 && (i.unfold === 1 || (i.spare === 1 && i.v > i.bead.n));
        const i = z > 1 || at < x - far ? line.findLast((i, j) => j > f && folds(i)) : undefined, o = i ?? (l > 1 || at > x + far ? line.find((i, j) => j < f && folds(i)) : undefined);
        // It gives up its own word last of all.
        if (o) { if (o.unfold === 1) o.unfold = 0; else o.spare = 0; } else if ((l > 1 || z > 1) && now.unfold === 1 && now.bead.n && now !== this.picked) now.unfold = 0; else more = false;
      }
    });
  }
  private aim() {
    const { k, rtl } = this.scene, moving = !!this.scene.where, dir = rtl ? -1 : 1, gap = GAP * k;
    this.rows.forEach((_, r) => {
      const list = this.line(r), now = this.first(r);
      if (!list.length) return;
      if (now && now === this.focus) this.kept.set(r, now);
      // A pill grows at its far end when a sound goes on for too long.
      const wide = list.map((i) => i.art.long(this.shown(i), i.open)), grow = list.map((i, j) => (dir * (wide[j] - i.w)) / 2), all = wide.reduce((a, w) => a + w, 0) + gap * (list.length - 1), room = this.wide, fits = all <= room && !(moving && now);
      const f = now ? list.indexOf(now) : -1, n = list.length - 1, step = (a: number, b: number) => (wide[a] + wide[b]) / 2 + gap;
      const want = list.map((i, j) => { const x = i.mid + grow[j]; return j === f ? this.under(f, x, wide).x : fits ? clamp(x, wide[j] / 2, Math.max(wide[j] / 2, room - wide[j] / 2)) : x; });
      const x = settle(want, wide, list.map((i) => (i === now ? 1e5 : 1)), gap);
      if (f >= 0 && !fits) { // the others stay in view beside it
        const end = room + this.bleed;
        x[f] = want[f];
        for (let j = n; j > f; j--) x[j] = Math.min(x[j], j === n ? end - wide[j] / 2 : x[j + 1] - step(j, j + 1));
        for (let j = f + 1; j <= n; j++) x[j] = Math.max(x[j], x[j - 1] + step(j - 1, j));
        for (let j = 0; j < f; j++) x[j] = Math.max(x[j], j ? x[j - 1] + step(j - 1, j) : wide[j] / 2 - this.bleed);
        for (let j = f - 1; j >= 0; j--) x[j] = Math.min(x[j], x[j + 1] - step(j, j + 1));
      }
      if (fits) within(x, wide, gap, room);
      list.forEach((i, j) => { i.goal = x[j] - grow[j]; });
    });
  }

  private frame = (now: number) => {
    const s = this.scene, dt = Math.min(0.034, this.last ? (now - this.last) / 1000 : 0.016), calm = !!still?.matches, moving = !!s.where, phi = s.where?.() ?? null;
    this.last = now; this.t += dt;
    let on: Item | null = null, busy = moving;
    for (const i of this.items) {
      const b = i.bead, h: Heard = i.own ? { v: i.own(), on: true } : i.held !== null ? { v: i.held, on: false } : b.flow ? b.flow() : { v: b.value, on: false };
      if (h.on && !i.own && (!on || b.when > on.bead.when)) on = i;
      if (b.n && h.v > b.n && h.v < b.n + (i.own ? 0.35 : 0.62)) h.v = b.n;
      const run = h.on || h.v - i.v > 0.1, rings = b.bounce && !calm && (h.on || (moving && h.v > 0.5 && i.v < 0.5));
      if (calm) i.v = h.v;
      else { i.v += (h.v - i.v) * (1 - Math.exp(-dt * (h.on ? 18 : h.v > i.v ? 9 : 7))); if (Math.abs(h.v - i.v) < 0.012) i.v = h.v; }
      i.lit = run ? 0.24 : Math.max(0, i.lit - dt);
      const c = Math.floor(i.v + 0.04);
      if (c > i.count && run && !calm) i.give.v += c === b.n ? 2.6 : 1.5;
      i.count = c;
      if (b.bounce) {
        if (rings && i.hop.armed) { i.hop.armed = false; i.hop.v = 290; } else if (!h.on && h.v < 0.5) i.hop.armed = true;
        if (i.hop.v || i.hop.y) { i.hop.v -= 2400 * dt; i.hop.y += i.hop.v * dt; if (i.hop.y <= 0) { i.hop.y = 0; i.hop.v = i.hop.v < -110 ? -i.hop.v * 0.58 : 0; if (i.hop.v) i.give.v += 1; } busy = true; }
      }
      i.loud += ((h.on ? s.loud?.() ?? 0.3 : 0) - i.loud) * Math.min(1, dt * 12);
      const off = !moving && b.state === 'off', live = run || i.lit > 0 || i.pressed ? 1 : i.pointer !== null ? 0.5 : off ? 0.62 : 0;
      const tone = !moving ? (b.state === 'met' ? 0.82 : 1) : (phi !== null && phi >= b.when) || i.v > 0.5 ? 0.72 : 0.58;
      if (calm) { i.live.x = live; i.tone = tone; }
      else { i.live.to(live, dt); i.give.to(i.pressed && !i.own ? -1.2 : 0, dt); i.tone += (tone - i.tone) * Math.min(1, dt * 7); }
      if (run || i.pressed || i.lit > 0 || i.v !== h.v || !i.live.still(live) || !i.give.still(0) || Math.abs(i.tone - tone) > 0.01) busy = true;
    }
    // The pill that sounds is under its letter. Once it is done, the next one comes.
    const next = !moving ? null : on ?? (this.focus && this.focus.lit > 0 ? this.focus : this.items.find((i) => i.bead.n && (phi === null || (i.bead.end ?? i.bead.when) > phi + 0.001)) ?? this.focus);
    if (next !== this.wish) { this.wish = next; this.since = this.t; }
    if (this.focus !== this.wish && (this.wish === on || !moving || this.t - this.since > 0.09)) this.focus = this.wish;
    this.fold();
    for (const i of this.items) {
      const to = (x: number, goal: number) => { if (calm || Math.abs(goal - x) < 0.004) return goal; busy = true; return x + (goal - x) * (1 - Math.exp(-dt * 13)); };
      i.open = to(i.open, i.unfold); i.more = to(i.more, i.spare); i.art.ticked = to(i.art.ticked, this.ticks(i));
      i.w = i.art.wide(i.open);
    }
    this.aim();
    for (const i of this.items) {
      if (calm) { i.x.x = i.goal; i.join = this.reaches(i) ? 1 : 0; }
      else {
        i.x.to(i.goal, dt); if (i.x.still(i.goal, 0.05)) { i.x.x = i.goal; i.x.v = 0; } else busy = true;
        // It may grow faster than it moves aside. At the edge of the screen it is pushed, so that no count is cut off.
        const more = i.art.long(this.shown(i), i.open) - i.w, far = s.rtl ? i.w / 2 + more - this.bleed : this.wide + this.bleed - more - i.w / 2;
        if (s.rtl ? i.goal >= far - 0.5 && i.x.x < far : i.goal <= far + 0.5 && i.x.x > far) i.x.x = far;
        const goal = this.reaches(i) && Math.abs(i.x.x - i.goal) < 34 * s.k ? 1 : 0;
        if (i.join !== goal) { const was = i.join; i.join = goal ? Math.min(1, i.join + dt / 0.24) : Math.max(0, i.join - dt / 0.18); if (was < 0.8 && i.join >= 0.8) i.give.v += 2; busy = true; }
      }
      this.paint(i, phi);
    }
    this.carry(phi, on, dt, calm);
    const hue = on?.bead.hue ?? null;
    if (on && !sounding.on) for (const f of lamps) f();
    sounding.on = !!on; if (hue) sounding.hue = hue; sounding.v = on ? on.v : 0; sounding.n = on?.bead.n ?? 0;
    if (!moving) sounding.hue = null;
    this.raf = busy || this.at.a > 0.01 ? requestAnimationFrame(this.frame) : 0;
  };
  private paint(i: Item, _phi: number | null) {
    const row = this.rows[i.row], a = i.art, k = this.scene.k;
    if (!row) return;
    const v = this.shown(i), W = a.long(v, i.open), left = i.x.x - i.w / 2 - (this.scene.rtl ? W - i.w : 0), G = i.grip;
    const out = Math.max(0, -this.bleed - left, left + W - this.wide - this.bleed);
    put(a.g, 'transform', `translate(${left.toFixed(2)} ${row.mid.toFixed(2)})`); put(a.g, 'opacity', clamp(1 - (out - 6) / (W * 0.72), 0, 1).toFixed(2));
    a.draw({
      v, open: i.open, live: i.live.x, give: i.give.x * 0.05, loud: i.loud, t: this.t, tone: i.tone, hop: i.hop.y * k, pointer: i.pointer,
      neck: G && i.join > 0 ? { grip: { edge: G.edge.map(([x, y]): P => [x - left, y - row.mid]), l: G.l, r: G.r }, mid: i.mid - left, join: i.join } : null,
    });
    if (i.tap) { const x0 = clamp(left, -this.bleed, this.wide + this.bleed - 1), at = `translate(${x0.toFixed(1)}px, ${(row.mid - 22 * k).toFixed(1)}px)`, w = `${Math.max(1, Math.min(left + W, this.wide + this.bleed) - x0).toFixed(1)}px`; if (i.tap.style.transform !== at) i.tap.style.transform = at; if (i.tap.style.width !== w) { i.tap.style.width = w; i.tap.style.height = `${44 * k}px`; } }
  }

  // --- the ball
  private carry(phi: number | null, on: Item | null, dt: number, calm: boolean) {
    const at = this.at, go = calm ? null : on ? this.inside(on) : phi === null ? null : this.track(phi);
    if (!go) at.a = calm ? 0 : Math.max(0, at.a - dt * 6);
    else {
      const jump = go.row !== at.row || at.a < 0.05;
      const f = jump ? 1 : 1 - Math.exp(-dt * 30);
      at.x += (go.x - at.x) * f; at.y += (go.y - at.y) * f; at.a += (go.a - at.a) * (jump ? 1 : 1 - Math.exp(-dt * 24)); at.row = go.row;
      if (go.hue !== at.hue) { at.hue = go.hue; if (go.hue) this.ball.style.setProperty('--c', `var(--r-${go.hue}, var(--${go.hue}))`); }
      this.ball.style.setProperty('--tint', `${Math.round(go.tint * 100)}%`);
    }
    this.ball.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    this.ball.style.opacity = at.a.toFixed(2);
  }
  private inside(i: Item) { const l = i.x.x - i.w / 2; return { x: l + i.art.head(i.v, i.open), y: this.rows[i.row]?.mid ?? 0, a: 0, row: i.row, hue: i.bead.hue as string, tint: 1 }; }
  /** Where the ball is: it comes down on every short vowel, and goes through every pill. */
  private track(phi: number) {
    const { stops, k, rtl } = this.scene, dir = rtl ? -1 : 1;
    let n = -1;
    while (n + 1 < stops.length && stops[n + 1].when <= phi) n++;
    const pt = (j: number, out: boolean) => {
      const s = stops[j], row = this.stopsAt[j], R = this.rows[row], i = s?.to ? this.find(s.to) : undefined;
      if (!s || !R) return null;
      if (i) { const l = i.x.x - i.w / 2; return { x: l + i.art.head(out ? i.bead.n : 0.5, i.open), y: R.mid, lane: R.lane, row, hue: i.bead.hue as string }; }
      const x = this.spots[j];
      return x === null || x === undefined ? null : { x, y: R.lane, lane: R.lane, row, hue: '' };
    };
    const A = n < 0 ? null : pt(n, true), B = pt(n + 1, false), t0 = n < 0 ? 0 : stops[n].to ? stops[n].end : stops[n].when;
    if (!A && !B) return null;
    if (!A) return B && { ...B, y: B.lane, a: clamp(1 - (stops[n + 1].when - phi) / 0.12, 0, 1), tint: 0 };
    if (phi < t0) return { ...A, a: 0, tint: 1 };
    if (!B) { const u = clamp((phi - t0) / 0.3, 0, 1); return { x: A.x + dir * 16 * k * u, y: A.lane - 5 * k * Math.sin(Math.PI * u), a: 1 - u, row: A.row, hue: A.hue, tint: 0 }; }
    const u0 = clamp((phi - t0) / (stops[n + 1].when - t0 || 1), 0, 1), u = A.hue ? u0 : clamp((u0 - 0.16) / 0.84, 0, 1);
    if (A.row !== B.row) {
      const first = u < 0.5, w = first ? u * 2 : u * 2 - 1, p = first ? A : B, shift = 26 * k * dir;
      return { x: first ? p.x + shift * w : p.x - shift * (1 - w), y: p.lane, a: first ? 1 - w : w, row: p.row, hue: p.hue, tint: 0 };
    }
    const hop = Math.min(12, 5 + Math.abs(B.x - A.x) * 0.13) * k * 4 * u * (1 - u);
    const y = A.hue ? mix(A.y, A.lane, ease(u * 2.4)) : B.hue ? mix(B.lane, B.y, ease((u - 0.62) / 0.38)) : A.lane;
    return { x: mix(A.x, B.x, ease(u)), y: (B.hue && u > 0.62 ? mix(B.lane, B.y, ease((u - 0.62) / 0.38)) : y) - hop, a: Math.min(A.hue ? u * 6 : 1, B.hue ? (1 - u) * 8 : 1), row: A.row, hue: u < 0.5 ? A.hue || B.hue : B.hue || A.hue, tint: Math.max(A.hue ? 1 - u * 2.6 : 0, B.hue ? (u - 0.6) * 2.5 : 0, 0) };
  }
}
