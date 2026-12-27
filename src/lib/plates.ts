// The letters of the 1441H print as the King Fahd Complex has published them: the outline of every stroke, dot and vowel, at its place on
// the page. scripts/plates makes these files from the Complex's own. Everything here is counted in twentieths of a point of the print.
import { useEffect, useState } from 'react';
import { WIDE } from './print.ts';

/** A piece of a line: a word or a sign. It begins `x` from the left edge of the page and is `w` wide. `d` draws it, from there and from the base line. */
export interface Stroke { x: number; w: number; d: string; /** The number of a verse: how high the middle of its sign is above the base line. */ up?: number }
export interface Plate { /** The letters of the first two pages are smaller in the print. */ scale: number; rows: { pieces: Stroke[]; /** The line over the words of a prostration. */ over: string }[] }

const TOGETHER = 5, HALF = 129; // half of a verse sign
/** The size of the letters in these units: what is `1em` on the page. */
export const EM = (245 * 20) / WIDE;

type Shapes = [shape: number, x: number, y: number][];
interface File { X: Int32Array; Y: Int32Array; line: Uint8Array; /** Where each shape begins, among the points and among the segments. */ from: Int32Array; first: Int32Array; size: Int32Array; pages: { scale: number; rows: [shape: number, x: number, y: number][][][] }[] }
/** Reads a file of plates. A number is stored in as few bytes as it needs, its sign in the last bit. */
export function read(b: Uint8Array): File {
  let at = 0;
  const next = () => { let v = 0, k = 0, c; do { c = b[at++]; v |= (c & 127) << k; k += 7; } while (c > 127); return (v >>> 1) ^ -(v & 1); };
  const n = next(), long = Array.from({ length: 7 }, next), part = long.map((_, i) => at + long.slice(0, i).reduce((x, y) => x + y, 0));
  const all = (i: number) => { const out: number[] = []; for (at = part[i]; at < part[i] + long[i];) out.push(next()); return out; };
  const size = Int32Array.from(all(0)), from = new Int32Array(n), first = new Int32Array(n), segments = size.reduce((x, y) => x + y, 0), line = new Uint8Array(segments);
  for (let i = 0; i < segments; i++) line[i] = (b[part[1] + (i >> 3)] >> (7 - (i & 7))) & 1;
  for (let i = 0, k = 0, s = 0; i < n; i++) { from[i] = k; first[i] = s; if (size[i]) k++; for (let j = 0; j < size[i]; j++) k += line[s++] ? 1 : 3; }
  const X = Int32Array.from(all(2)), Y = Int32Array.from(all(3)), W = all(4), dx = all(5), dy = all(6), pages: File['pages'] = [];
  for (let i = 0, s = 0, x = 0, y = 0; i < W.length;) {
    const scale = W[i++] / 1000, rows = Array.from({ length: W[i++] }, () => Array.from({ length: W[i++] }, () => Array.from({ length: W[i++] }, (): [number, number, number] => [W[i++] - 1, (x += dx[s]), (y += dy[s++])])));
    pages.push({ scale, rows });
  }
  return { X, Y, line, from, first, size, pages };
}

/** Between two words there is at least so much, also where one reaches over the other: then each has a line of its own when they are hidden. */
const APART = 26;
/** A piece as it is drawn. The place of a word is that of its ink. */
function draw({ X, Y, line, from, first, size }: File, all: Shapes, scale: number): Ink {
  let lo = Infinity, hi = -Infinity, up: number | undefined;
  if (all[0]?.[0] === -1) { const [, x, y] = all[0]; lo = x - HALF; hi = x + HALF; up = y; }
  const see = (x: number) => { if (x < lo) lo = x; if (x > hi) hi = x; }, out: Ink['out'] = [];
  for (const [s, sx, sy] of all) {
    if (s < 0 || !size[s]) continue;
    let k = from[s], x = sx + X[k] * scale, d = '', was = '';
    const x0 = x, y0 = -sy - Y[k++] * scale;
    see(x);
    for (let j = 0; j < size[s]; j++) {
      const straight = line[first[s] + j];
      if (straight) { d += `${was === 'l' ? ' ' : 'l'}${n(X[k] * scale)} ${n(-Y[k] * scale)}`; x += X[k++] * scale; see(x); was = 'l'; continue; }
      const a = X[k], b = a + X[k + 1], c = b + X[k + 2], p = Y[k], q = p + Y[k + 1], r = q + Y[k + 2];
      d += `${was === 'c' ? ' ' : 'c'}${n(a * scale)} ${n(-p * scale)} ${n(b * scale)} ${n(-q * scale)} ${n(c * scale)} ${n(-r * scale)}`;
      see(x + a * scale); see(x + b * scale); x += c * scale; see(x); k += 3; was = 'c';
    }
    out.push([x0, `${n(y0)}${d}z`]);
  }
  return { lo, hi, out, up };
}
const set = ({ lo, hi, out, up }: Ink): Stroke => ({ x: lo, w: hi - lo, d: out.map(([x, d]) => `M${n(x - lo)} ${d}`).join(''), up });
/** A page with its strokes. Where one word reaches over the next, the place between them is shared. */
export function plateOf(file: File, page: number): Plate {
  const { scale, rows } = file.pages[(page - 1) % TOGETHER];
  return { scale, rows: rows.map((r) => ({ pieces: apart(r.slice(0, -1).map((p) => draw(file, p, scale))).map(set), over: (({ x, d }) => (d ? `${n(x)}|${d}` : ''))(set(draw(file, r[r.length - 1], scale))) })) };
}
/** What stands around the text: the name of a surah, from the middle of its field; at the head of a page the surah, from the left edge, and the juz, from the right one; and the number of a page, from its middle. */
export interface Around { name: (surah: number) => Stroke; head: (page: number) => Stroke; juz: (juz: number) => Stroke; number: (page: number) => Stroke }
export function aroundOf(file: File): Around {
  const rows = file.pages[0].rows, had = new Map<string, Stroke>();
  const at = (row: number) => (i: number) => { const key = `${row}/${i}`, s = had.get(key) ?? set(draw(file, rows[row][i - 1], 1)); had.set(key, s); return s; };
  return { name: at(0), head: at(1), juz: at(2), number: at(3) };
}
interface Ink { lo: number; hi: number; out: [x: number, d: string][]; up?: number }
/** From right to left, as they are read. A verse sign keeps its place. */
function apart(row: Ink[]): Ink[] {
  for (let i = 1; i < row.length; i++) {
    const a = row[i - 1], b = row[i], gap = a.lo - b.hi;
    if (!(gap < APART)) continue;
    const middle = Math.max(Math.min((a.lo + b.hi) / 2, a.hi - 3 * APART), b.lo + 3 * APART);
    if (a.up === undefined) a.lo = b.up === undefined ? middle + APART / 2 : b.hi + APART;
    if (b.up === undefined) b.hi = a.up === undefined ? middle - APART / 2 : a.lo - APART;
  }
  return row;
}
/** As short as it can be: whole, or with one place after the point. */
const n = (x: number) => String(Math.round(x * 10) / 10);

// --- loading them
const MOST = 6, files = new Map<number, File>(), coming = new Map<number, Promise<void>>(), failed = new Set<number>(), wait = new Set<() => void>();
const say = () => { for (const f of [...wait]) f(); };
async function get(name: string): Promise<File> {
  const r = await fetch(new URL(`data/plates/${name}.bin`, document.baseURI.split('#')[0]));
  if (!r.ok) throw new Error(String(r.status));
  const b = await r.arrayBuffer(), z = new Uint8Array(b, 0, Math.min(2, b.byteLength));
  return read(new Uint8Array(z[0] === 0x1f && z[1] === 0x8b ? await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : b)); // a server may have unpacked it on the way
}
async function load(k: number) {
  try {
    files.set(k, await get(String(k).padStart(3, '0')));
    failed.delete(k);
    if (files.size > MOST) files.delete(files.keys().next().value!);
  } catch { failed.add(k); } finally { coming.delete(k); }
  say();
}
/** How long a page may stay without letters. After that it is written with those of the font, until its own are here. */
const PATIENCE = 1500;
/** The plate of a page. `soon`: it is on its way. Null: it is not wanted, or cannot be had. */
export function usePlate(page: number, on: boolean): Plate | 'soon' | null {
  const [, again] = useState(0), k = Math.floor((page - 1) / TOGETHER), here = on ? files.get(k) : undefined, [late, setLate] = useState(false);
  useEffect(() => {
    if (!on || files.has(k)) return;
    const f = () => again((x) => x + 1), t = setTimeout(() => setLate(true), PATIENCE);
    wait.add(f);
    if (!coming.has(k)) coming.set(k, load(k));
    return () => { wait.delete(f); clearTimeout(t); };
  }, [k, on]);
  if (!on) return null;
  if (here) { files.delete(k); files.set(k, here); return sheet(here, page); }
  return late || failed.has(k) ? null : 'soon';
}
const sheets = new WeakMap<File, Map<number, Plate>>();
function sheet(f: File, page: number): Plate {
  const all = sheets.get(f) ?? new Map<number, Plate>(), p = all.get(page) ?? plateOf(f, page);
  all.set(page, p); sheets.set(f, all);
  return p;
}

let around: Around | null = null, asked: Promise<void> | null = null;
/** What stands around the text. Null until it is here: then it is written with the font. */
export function useAround(): Around | null {
  const [, again] = useState(0);
  useEffect(() => {
    if (around) return;
    const f = () => again((x) => x + 1);
    wait.add(f);
    asked ??= get('around').then((x) => { around = aroundOf(x); say(); }, () => { asked = null; });
    return () => { wait.delete(f); };
  }, []);
  return around;
}
