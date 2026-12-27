// Where the ink of a letter ends, so that a pill can hold on to it. The word is drawn once on a hidden canvas,
// and the underside of the letter is read from the pixels. Every font has its own shapes, so nothing is assumed.
import type { P } from './curve.ts';

/** The underside of a letter from left to right, a little inside the ink. `l` and `r`: the way the ink runs at its two ends. */
export interface Grip { edge: P[]; l: P; r: P }

const EM = 72, UP = 84, DOWN = 62; // the letter is drawn this big; what is kept above and below the line it stands on
const SPAN = 0.4, RISE = 0.12, INSET = 0.035; // in sizes of the letter: reach to each side, how far up the sides, and how far into the ink
const PAD = Math.round(0.3 * EM); // what is looked at beside an Arabic letter, to see what its strokes belong to
const known = new Map<string, Grip | null>();
let canvas: CanvasRenderingContext2D | null = null;

/** Reads the underside of what lies between x0 and x1 of a text. Everything is measured in sizes of the letter. */
function read(font: string, spacing: string, text: string, rtl: boolean, wide: number, x0: number, x1: number): Grip | null {
  const pad = rtl ? PAD : 0, own = Math.max(4, Math.round((x1 - x0) * EM)), w = own + 2 * pad, h = UP + DOWN;
  canvas ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const c = canvas;
  if (!c) return null;
  c.canvas.width = w; c.canvas.height = h;
  c.font = font; c.direction = rtl ? 'rtl' : 'ltr'; c.textAlign = rtl ? 'right' : 'left'; c.textBaseline = 'alphabetic';
  if ('letterSpacing' in c) c.letterSpacing = spacing;
  c.fillText(text, (rtl ? wide - x0 : -x0) * EM + pad, UP);
  const px = c.getImageData(0, 0, w, h).data, ink = new Uint8Array(w * h);
  let all = 0;
  for (let i = 0; i < ink.length; i++) if (px[i * 4 + 3] > 110) { ink[i] = 1; all++; }
  if (all < 16 || all > ink.length * 0.8) return null; // nothing there, or a browser that does not let pixels be read
  // The body of a letter is large and reaches the line. Dots and vowel signs are left out. Two Latin letters have two bodies.
  const part = new Int16Array(w * h), stack = new Int32Array(w * h), sizes = [0];
  for (let s = 0; s < ink.length; s++) {
    if (!ink[s] || part[s]) continue;
    const id = sizes.length;
    let top = 0, size = 0, low = 0, high = h;
    part[s] = id; stack[top++] = s;
    while (top) {
      const i = stack[--top], x = i % w, y = (i - x) / w;
      if (x >= pad && x < pad + own) size++;
      if (y > low) low = y; if (y < high) high = y;
      if (x > 0 && ink[i - 1] && !part[i - 1]) { part[i - 1] = id; stack[top++] = i - 1; }
      if (x < w - 1 && ink[i + 1] && !part[i + 1]) { part[i + 1] = id; stack[top++] = i + 1; }
      if (y > 0 && ink[i - w] && !part[i - w]) { part[i - w] = id; stack[top++] = i - w; }
      if (y < h - 1 && ink[i + w] && !part[i + w]) { part[i + w] = id; stack[top++] = i + w; }
    }
    sizes.push(low < UP - 0.3 * EM || high > UP + 0.02 * EM ? size * 0.1 : size);
  }
  const most = Math.max(...sizes), body = sizes.map((x) => (rtl ? x === most && x > 0 : x > most * 0.45));
  const foot = new Array<number>(w).fill(-1), thick = new Array<number>(w).fill(0); // the lowest ink in every column, and how much there is of it
  for (let x = 0; x < w; x++) for (let y = h - 1; y >= 0; y--) if (body[part[y * w + x]]) { foot[x] = y; while (y > 0 && body[part[y * w + x]]) { y--; thick[x]++; } break; }
  if (rtl) keep(foot, pad, pad + own - 1);
  const low = Math.max(...foot);
  if (low < 0) return null;
  const near = foot.map((y) => y >= 0 && y >= low - RISE * EM), deep = foot.flatMap((y, x) => (y >= low - 0.03 * EM ? [x] : []));
  // Hold on around the middle of the lowest part.
  const mid = Math.round((deep[0] + deep[deep.length - 1]) / 2), edge: P[] = [];
  // Outwards from there, over the gaps between legs, up to where the outline turns steep.
  const end = (step: 1 | -1) => {
    let last = -1;
    for (let x = mid; x >= 0 && x < w && Math.abs(x - mid) <= SPAN * EM; x += step) {
      if (!near[x]) continue;
      const back = x - 3 * step;
      if (last >= 0 && Math.abs(x - last) < 3 && near[back] && foot[back] - foot[x] > 5) break;
      last = x;
    }
    return last;
  };
  let a = end(-1), b = end(1);
  if (a < 0) a = b; if (b < 0) b = a;
  if (b - a < 2) { if (foot[a - 1] >= 0) a--; if (foot[b + 1] >= 0) b++; }
  // Far enough into the ink to close the small notch where a bowl meets its stem.
  const inside = (x: number) => {
    let y = foot[x];
    for (let i = Math.max(a, x - 2); i <= Math.min(b, x + 2); i++) if (foot[i] >= 0) y = Math.min(y, Math.max(foot[i], foot[x] - RISE * EM));
    return Math.max(y - INSET * EM, foot[x] - thick[x] * 0.6); // but not through a thin stroke
  };
  for (let x = a; ; ) {
    const y = near[x] ? foot[x] : -1;
    if (y >= 0) edge.push([x, inside(x)]);
    else { // between two legs of a letter the liquid arches up a little
      let p = x, q = x; while (p > a && !near[p]) p--; while (q < b && !near[q]) q++;
      const t = (x - p) / (q - p); edge.push([x, foot[p] + (foot[q] - foot[p]) * t - INSET * EM - Math.min(0.055 * EM, (q - p) * 0.2) * Math.sin(Math.PI * t)]);
    }
    if (x === b) break;
    x = Math.min(b, x + 3);
  }
  // The way the ink runs at each end: along its curve, or straight down at the side of a stem.
  const way = (x: number, step: 1 | -1): P => {
    const out = x - step;
    if (out < 0 || out >= w || foot[out] < 0 || foot[out] < foot[x] - 3) return [0, 1];
    const far = Math.max(0, Math.min(w - 1, x + step * 4)), dy = Math.max(0, foot[far] - foot[x]), dx = Math.abs(far - x) || 1, l = Math.hypot(dx, dy);
    return [(step * dx) / l, dy / l];
  };
  const at = ([x, y]: P): P => [x0 + (x - pad) / EM, (y - UP) / EM];
  return { edge: edge.map(at), l: way(a, 1), r: way(b, -1) };
}

/** An Arabic letter often has a stroke of the next one under it. Its own underside is the longest one there, rather a low one than a
 *  high one. It goes on to the right, where the letter begins, while a stroke of the next letter comes in from the left. Kept is this
 *  one with the sides that rise from it, all other columns are cleared. The letter has its room between `l` and `r`. */
function keep(foot: number[], l: number, r: number) {
  const step = 0.055 * EM, wide = r - l + 1, joins = (x: number) => foot[x] >= 0 && foot[x + 1] >= 0 && Math.abs(foot[x] - foot[x + 1]) <= step;
  const curves: { a: number; b: number; low: number }[] = [], comesIn = joins(l - 1) && joins(l - 2) && joins(l - 3);
  // Where it bends down at its left end, the next letter begins.
  let from = l;
  if (comesIn) { while (joins(from) && foot[from + 1] < foot[from]) from++; if (from - l > 0.35 * wide) from = l; }
  for (let x = from; x <= r; x++) {
    const last = curves[curves.length - 1], y = foot[x];
    if (y < 0) continue;
    if (last?.b === x - 1 && joins(x - 1)) { last.b = x; last.low = Math.max(last.low, y); } else curves.push({ a: x, b: x, low: y });
  }
  if (!curves.length) return void foot.fill(-1);
  const deep = Math.max(...curves.map((c) => c.low)), long = (c: { a: number; b: number }) => c.b - c.a + 1, own = curves.some((c) => c.b > r - 4 && long(c) > 0.07 * EM);
  const worth = (c: { a: number; b: number; low: number }) => long(c) - 0.3 * (deep - c.low) + (!own ? 0 : c.b > r - 4 ? 0.3 * wide : c.a === l && comesIn ? -0.3 * wide : 0);
  let { a, b } = curves.reduce((m, c) => (worth(c) > worth(m) ? c : m));
  while (a > l && foot[a - 1] >= 0 && foot[a - 1] <= foot[a]) a--;
  while (b < r && foot[b + 1] >= 0 && foot[b + 1] <= foot[b]) b++;
  // The foot of lam stands beside its room when an alif follows.
  while (a <= l && a > 0 && long({ a, b }) < 0.13 * EM && joins(a - 1)) a--;
  foot.forEach((_, x) => { if (x < a || x > b) foot[x] = -1; });
}

/** The letters `from` to `to` of the text in `host`. */
function rangeOf(host: Element, from: number, to: number): Range | null {
  const walk = document.createTreeWalker(host, NodeFilter.SHOW_TEXT), r = new Range();
  let n: Node | null, at = 0, open = false, shut = false;
  while ((n = walk.nextNode())) {
    const len = n.nodeValue!.length;
    if (!open && from < at + len) { r.setStart(n, from - at); open = true; }
    if (open && !shut && to <= at + len) { r.setEnd(n, to - at); shut = true; }
    at += len;
  }
  return open && shut ? r : null;
}
/** The middle of some letters, in window coordinates. */
export function centreOf(host: Element | null, from: number, to: number): number | null {
  const b = host && rangeOf(host, from, to)?.getBoundingClientRect();
  return b && b.height ? b.left + b.width / 2 : null;
}
// The small alif of ٱلْعَٰلَمِينَ has no room of its own in some letters: it stands on the stroke that joins two of them. What lies
// under it is that stroke, this far to each side. The letter before it, on its right, keeps the rest.
const STROKE = 0.17;
/** The underside of the letters `from` to `to` of the text in `host`, in window coordinates. */
export function gripOf(host: Element | null, from: number, to: number, rtl = false): Grip | null {
  const r = host && rangeOf(host, from, to), all = new Range();
  if (!host || !r) return null;
  all.selectNodeContents(host);
  const css = getComputedStyle(host), size = parseFloat(css.fontSize), font = `${css.fontWeight} ${EM}px ${css.fontFamily}`, text = host.textContent!;
  const box = r.getBoundingClientRect(), whole = all.getBoundingClientRect();
  if (!box.height || !size) return null;
  const thin = box.width < size * 0.05, after = rtl && !thin && /[\u0670\u0640]/.test(text[to] ?? '') ? rangeOf(host, to, to + 1)?.getBoundingClientRect() : null;
  const cut = after && after.width < size * 0.05 && box.width > size * 3 * STROKE ? size * STROKE : 0;
  const b = thin ? { left: Math.max(whole.left, box.left - size * STROKE), right: Math.min(whole.right, box.right + size * STROKE), top: box.top, height: box.height } : { left: box.left + cut, right: box.right, top: box.top, height: box.height };
  canvas ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!canvas) return null;
  canvas.font = font;
  const m = canvas.measureText('a'), up = m.fontBoundingBoxAscent / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent), line = b.top + b.height * up;
  // Joined letters are drawn as part of their word. Latin letters stand alone.
  const key = `${font}|${rtl ? text : text.slice(from, to)}|${rtl ? `${from}-${to}` : ''}`, left = rtl ? whole.left : b.left;
  let g = known.get(key);
  if (g === undefined) {
    const gap = parseFloat(css.letterSpacing) || 0;
    g = read(font, `${(gap / size) * EM}px`, rtl ? text : text.slice(from, to), rtl, whole.width / size, (b.left - left) / size, (b.right - left) / size);
    known.set(key, g);
  }
  return g && { edge: g.edge.map(([x, y]) => [left + x * size, line + y * size]), l: g.l, r: g.r };
}
/** From where to where the ink of the Arabic letters `from` to `to` goes, the line they stand on, and their size. In window coordinates. */
export function spanOf(host: Element | null, from: number, to: number): { l: number; r: number; line: number; size: number } | null {
  const own = host && rangeOf(host, from, to)?.getBoundingClientRect();
  canvas ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  if (!own?.height || !canvas) return null;
  const all = new Range(), css = getComputedStyle(host!), size = parseFloat(css.fontSize), text = host!.textContent!;
  all.selectNodeContents(host!);
  canvas.font = `${css.fontWeight} ${EM}px ${css.fontFamily}`; canvas.direction = 'rtl'; canvas.textAlign = 'right';
  if ('letterSpacing' in canvas) canvas.letterSpacing = '0px';
  const box = all.getBoundingClientRect(), m = canvas.measureText(text), k = size / EM;
  // The last letter often swings out of its room, as ر does, and the first one may not fill it.
  return {
    l: to >= text.length ? box.right - m.actualBoundingBoxLeft * k : own.left, r: from === 0 ? box.right + m.actualBoundingBoxRight * k : own.right,
    line: box.top + (box.height * m.fontBoundingBoxAscent) / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent), size,
  };
}
/** How far the ink of one line of text sticks out of its line, above and below, in pixels. Below 0 there is room left. */
export function reach(el: Element): { up: number; down: number } {
  const css = getComputedStyle(el), size = parseFloat(css.fontSize), line = parseFloat(css.lineHeight) || size * 1.2, font = `${css.fontWeight} 100px ${css.fontFamily}`, text = el.textContent!.replace(/\u06DD[\u0660-\u0669]*/, ''), key = `${font}|${text}`; // the sign of an ayah is lower than any word
  let r = tall.get(key);
  if (!r) {
    canvas ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    if (!canvas) return { up: 0, down: 0 };
    canvas.font = font;
    const m = canvas.measureText(text), half = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 200;
    tall.set(key, r = [m.actualBoundingBoxAscent / 100 - half, m.actualBoundingBoxDescent / 100 + half]);
  }
  return { up: r[0] * size - line / 2, down: r[1] * size - line / 2 };
}
const tall = new Map<string, [number, number]>(); // from the middle of the line, in sizes of the letter
/** Letters look different once their font has arrived. */
export const forget = () => { known.clear(); tall.clear(); };
