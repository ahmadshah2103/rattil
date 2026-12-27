// Reads English out of what the large part of the model has heard (`ear.ts`): freely, and by comparing it with what somebody may say. The two
// small parts of the model are a table for the last two units and one for the next unit. A unit is a piece of a word, or a whole one.
import { BONUS, expected, misread } from './names.ts';
export const WIDE = 320, UNITS = 500;
interface Table { rows: number; cols: number; scale: Float32Array; data: Int8Array }
interface Head { pieces: string[]; scores: number[]; state: State[]; tables: { name: string; rows: number; cols: number }[]; turnBy: number[]; unitsBy: number[] }
/** Something that the large part remembers from one piece of sound to the next. */
export interface State { in: string; out: string; dims: number[]; whole: boolean }
/** How many ways of reading are kept while more sound comes. */
const BEAM = 8;
/** How much worse than the free reading something of so many units may fit, and still count as said. The longer it is, the less is it an accident. */
const ALLOW = [0, 4, 6.5, 8, 9.5, 12.5, 15.5, 19.5], allow = (n: number) => ALLOW[Math.min(n, ALLOW.length - 1)];
/** What has fallen behind by so much more than that does not come back. */
const LOST = 4;

/** How much better a reading has to fit than silence. A breath can sound a little like “and”. */
const SURE = 1;

export class Reader {
  readonly state: State[];
  private pieces: string[];
  private scores: number[];
  private longest: number;
  private at = new Map<string, number>();
  private words: Float32Array;
  private pair: Float32Array;
  private turn: Float32Array;
  private turnBy: Float32Array;
  private units: Float32Array;
  private unitsBy: Float32Array;
  /** What was worked out for the last two units. */
  private kept = new Map<number, Float32Array>();

  constructor(file: ArrayBuffer) {
    const n = new DataView(file).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n))) as Head;
    let o = 4 + n;
    const t = new Map<string, Table>();
    for (const { name, rows, cols } of head.tables) { t.set(name, { rows, cols, scale: new Float32Array(file, o, rows), data: new Int8Array(0) }); o += rows * 4; }
    for (const x of t.values()) { x.data = new Int8Array(file, o, x.rows * x.cols); o += x.data.length; }
    const open = (name: string) => { const { rows, cols, scale, data } = t.get(name)!, out = new Float32Array(rows * cols); for (let i = 0; i < out.length; i++) out[i] = data[i] * scale[(i / cols) | 0]; return out; };
    this.words = open('words'); this.pair = open('pair'); this.turn = open('turn'); this.units = open('units');
    this.turnBy = Float32Array.from(head.turnBy); this.unitsBy = Float32Array.from(head.unitsBy);
    this.pieces = head.pieces; this.scores = head.scores; this.state = head.state;
    head.pieces.forEach((p, i) => { if (p) this.at.set(p, i); });
    this.longest = Math.max(...head.pieces.map((p) => p.length));
  }

  /** The units of a text, taken so that they are the most usual ones. Null if there are signs in it that no unit has. */
  unitsOf(text: string): number[] | null {
    const x = `▁${text.toUpperCase().trim().replace(/\s+/g, '▁')}`, best = new Float64Array(x.length + 1).fill(-Infinity), from = new Int32Array(x.length + 1), by = new Int32Array(x.length + 1);
    best[0] = 0;
    for (let i = 0; i < x.length; i++) for (let j = i + 1; j <= Math.min(x.length, i + this.longest); j++) {
      const u = this.at.get(x.slice(i, j)), s = u === undefined ? -Infinity : best[i] + this.scores[u];
      if (s > best[j]) { best[j] = s; from[j] = i; by[j] = u!; }
    }
    if (best[x.length] === -Infinity) return null;
    const out: number[] = [];
    for (let j = x.length; j > 0; j = from[j]) out.unshift(by[j]);
    return out;
  }
  textOf = (units: number[]) => units.map((u) => this.pieces[u]).join('').replace(/▁/g, ' ').trim().toLowerCase();

  private after(a: number, b: number): Float32Array {
    const key = a * UNITS + b, had = this.kept.get(key);
    if (had) return had;
    const x = new Float32Array(WIDE), out = Float32Array.from(this.turnBy);
    for (let i = 0; i < WIDE; i++) {
      let s = 0;
      const group = (i >> 2) << 2;
      for (let j = 0; j < 4; j++) s += this.pair[i * 8 + j * 2] * this.words[a * WIDE + group + j] + this.pair[i * 8 + j * 2 + 1] * this.words[b * WIDE + group + j];
      x[i] = s > 0 ? s : 0;
    }
    for (let i = 0; i < WIDE; i++) { let s = 0; for (let j = 0; j < WIDE; j++) s += this.turn[i * WIDE + j] * x[j]; out[i] += s; }
    if (this.kept.size > 2000) this.kept.clear();
    this.kept.set(key, out);
    return out;
  }
  /** The log probabilities of each unit in one frame, after these two. Unit 0 means that nothing new begins. */
  next(heard: Float32Array, a: number, b: number): Float32Array {
    const d = this.after(a, b), h = new Float32Array(WIDE), out = new Float32Array(UNITS), m = this.units;
    for (let i = 0; i < WIDE; i++) h[i] = Math.tanh(heard[i] + d[i]);
    let top = -Infinity, sum = 0;
    for (let u = 0, o = 0; u < UNITS; u++, o += WIDE) {
      let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
      for (let i = 0; i < WIDE; i += 4) { s0 += m[o + i] * h[i]; s1 += m[o + i + 1] * h[i + 1]; s2 += m[o + i + 2] * h[i + 2]; s3 += m[o + i + 3] * h[i + 3]; }
      const s = s0 + s1 + s2 + s3 + this.unitsBy[u];
      out[u] = s;
      if (s > top) top = s;
    }
    for (let u = 0; u < UNITS; u++) sum += Math.exp(out[u] - top);
    const by = top + Math.log(sum);
    for (let u = 0; u < UNITS; u++) out[u] -= by;
    return out;
  }
}

/** One place in the tree of all that may be said. */
interface Node { unit: number; a: number; b: number; deep: number; /** How far it may fall behind: as far as the longest that begins like this. */ slack: number; up: Node | null; ends: string | null; score: number; next: number; kids: Node[] }
const add = (x: number, y: number) => { const m = Math.max(x, y); return m + Math.log1p(Math.exp(Math.min(x, y) - m)); };

/** One place in the tree of the words that are expected at any time (`names.ts`). */
interface Known { ends: boolean; kids: Map<number, Known> }
/** One way of reading. `at`: how far it is in one of the known words. `more`: how much is added to its score for the known words in it, and
 *  `lent`: how much of that is only for the beginning of one, and is taken back when it goes on otherwise. */
interface Way { units: number[]; score: number; at: Known; more: number; lent: number }

/** One utterance, frame by frame. */
export class Reading {
  private beam: Way[];
  private nodes: Node[] = [];
  private r: Reader;
  /** Frames since something new was heard, and since the beginning. */
  quiet = 0;
  frames = 0;

  private known: Known = { ends: false, kids: new Map() };
  private bonus: number;

  constructor(r: Reader, phrases: string[], names = expected(phrases), bonus = BONUS) {
    this.r = r;
    this.bonus = bonus;
    for (const w of names) {
      let n = this.known;
      for (const u of r.unitsOf(w) ?? []) { let k = n.kids.get(u); if (!k) n.kids.set(u, k = { ends: false, kids: new Map() }); n = k; }
      if (n !== this.known) n.ends = true;
    }
    this.beam = [{ units: [], score: 0, at: this.known, more: 0, lent: 0 }];
    const root: Node = { unit: 0, a: 0, b: 0, deep: 0, slack: 0, up: null, ends: null, score: 0, next: 0, kids: [] };
    this.nodes.push(root);
    for (const [p, as] of [...phrases.map((p) => [p, p]), ...phrases.flatMap((p) => misread(p).map((x) => [p, x]))]) {
      const units = r.unitsOf(as);
      if (!units?.length) continue;
      let n = root;
      for (const u of units) {
        let k = n.kids.find((x) => x.unit === u);
        if (!k) { k = { unit: u, a: n.b, b: u, deep: n.deep + 1, slack: 0, up: n, ends: null, score: -Infinity, next: 0, kids: [] }; n.kids.push(k); this.nodes.push(k); }
        n = k;
      }
      n.ends ??= p;
      for (let x: Node | null = n; x; x = x.up) x.slack = Math.max(x.slack, allow(units.length) + LOST);
    }
  }

  hear(heard: Float32Array) {
    const here = new Map<number, Float32Array>(), after = (a: number, b: number) => { const k = a * UNITS + b; let p = here.get(k); if (!p) here.set(k, p = this.r.next(heard, a, b)); return p; };
    this.frames++;
    // Freely.
    const more = new Map<string, Way>(), take = (w: Way) => { const k = w.units.join(' '), had = more.get(k); if (had) had.score = add(had.score, w.score); else more.set(k, w); };
    for (const w of this.beam) {
      const { units, score } = w, n = units.length, p = after(n > 1 ? units[n - 2] : 0, n ? units[n - 1] : 0), likely = best(p, BEAM);
      take({ ...w, score: score + p[0] });
      for (const u of w.at === this.known ? likely : new Set([...likely, ...w.at.kids.keys()])) if (u) take({ units: [...units, u], score: score + p[u], ...this.step(w, u) });
    }
    const was = this.beam[0].units.length;
    this.beam = [...more.values()].sort((x, y) => y.score + y.more - x.score - x.more).slice(0, BEAM);
    this.quiet = this.beam[0].units.length > was ? 0 : this.quiet + 1;
    // And along the tree. From the end to the beginning, so that each frame brings at most one unit.
    const top = this.top;
    for (const n of this.nodes) {
      const own = n.score > top - n.slack || !n.up ? n.score + after(n.a, n.b)[0] : -Infinity, up = n.up && n.up.score > top - n.slack ? n.up.score + after(n.up.a, n.up.b)[n.unit] : -Infinity;
      n.next = Math.max(own, up);
    }
    for (const n of this.nodes) n.score = n.next;
  }
  /** How far into a known word one more unit leads, and what that is worth. */
  private step({ at, more, lent }: Way, u: number): Pick<Way, 'at' | 'more' | 'lent'> {
    let k = at.kids.get(u);
    if (!k) { more -= lent; lent = 0; k = this.known.kids.get(u); }
    if (!k) return { at: this.known, more, lent };
    more += this.bonus; lent += this.bonus;
    return k.ends ? { at: k.kids.size ? k : this.known, more, lent: 0 } : { at: k, more, lent };
  }
  /** How well the best reading fits what was heard, whatever is expected. */
  private get top() { return Math.max(...this.beam.map((b) => b.score)); }
  /** What was said, or nothing. */
  free(): string { const b = this.beam.reduce((x, y) => (y.score + y.more - y.lent > x.score + x.more - x.lent ? y : x)); return b.score - this.nodes[0].score > SURE ? this.r.textOf(b.units) : ''; }
  /** What of all that may be said fits best. `by`: how much better than it has to, or below zero how much is missing. */
  closest(): { text: string; by: number } | null {
    let out: Node | null = null, by = -Infinity;
    for (const n of this.nodes) if (n.ends !== null && n.score > -Infinity) { const x = n.score - this.top + allow(n.deep); if (x > by) { by = x; out = n; } }
    return out && { text: out.ends!, by };
  }
}
function best(p: Float32Array, n: number): number[] {
  const out: number[] = [];
  for (let u = 0; u < p.length; u++) {
    if (out.length === n && p[u] <= p[out[n - 1]]) continue;
    let i = out.length < n ? out.length : n - 1;
    for (; i > 0 && p[out[i - 1]] < p[u]; i--) out[i] = out[i - 1];
    out[i] = u;
  }
  return out;
}
