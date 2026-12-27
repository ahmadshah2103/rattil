// Follows a reciter through the expected words, frame by frame.
// They may stop for breath, go back a few words, stumble, or skip. Each word has up to four forms
// (joined or freshly started, run on or stopped on), because tajweed changes the sounds at a stop.

import { read, type Phone, type Way } from '../tajweed/phonetize.ts';
import type { Word } from '../tajweed/text.ts';
import { NEAR, SYMBOL_ID, V, type Posterior } from './align.ts';

interface Node {
  w: number;
  /** Can follow the previous word in one breath / can open a breath. */
  joins: boolean;
  opens: boolean;
  /** Can run on into the next word / can end a breath. */
  runs: boolean;
  ends: boolean;
  ids: number[];
  /** First state. Sound k has states s0+2k (sounding) and s0+2k+1 (the blank after it). */
  s0: number;
}

/**
 * Set on recordings of whole recitations and on spliced ones: a word more or less in the text, words said again,
 * broken off or left out. Going back is dear, or one word that was read differently sends the reader back to a similar one.
 */
const COST = {
  miss: -5,         // an expected sound that is not there
  extra: -4.5,      // a sound that is not expected
  still: -1.5,      // each further frame of it
  breath: -1,       // stop, then go on with the next word
  back: -12,        // stop, then go back
  backEach: -0.15,
  skip: -7,         // jump over words
  skipEach: -1.2,
  stumble: -12,     // break off inside a word and start again
  rush: -6,         // go back without a moment of quiet
  outside: -1.5,    // each frame of a sound before the first word (a basmala, a cough) or after the last
  leave: -3,        // done with the last word
  early: -3,        // begin with something that was said the last time
};
/** Words kept in play around the current one. */
const BEHIND = 26, AHEAD = 9;
/** For so many frames, a place that seemed to be the right one stays in play: a pause can be misheard, and what follows puts it right. */
const DOUBT = 150;
/** Frames without a sound that count as a moment of quiet. */
const HUSH = 12;
/** A sound that is at least this likely was heard clearly: more likely than all others together. */
const CLEAR = Math.log(0.5);
/** No frame speaks louder against a word than this, or than that if the sound was nearly the right one. */
const MISFIT = 8, NEARLY = 1.5;
/** A way to follow the words that is this much less likely than the best one never catches up. */
const HOPELESS = 200;

/** Some verses in a row, of which the reciter may say any. `first`: the word that is expected first. `starts`: what it costs to begin with each word. `ends`: the last word of each verse. */
export interface Span { first: number; starts: readonly number[]; ends: readonly number[] }

export interface Visit {
  w: number;
  /** Frames [a, b) spent on the word. */
  a: number;
  b: number;
  /** This visit opens a breath / closes one. */
  opens: boolean;
  ends: boolean;
  /** How many of the word's sounds were reached, out of how many (a final bounce is not counted). */
  got: number;
  of: number;
}

export interface Track {
  visits: Visit[];
  /** The state in every frame, see `heard`. */
  path: Uint32Array;
  /** Where the reciter is at the last frame. `stopping`: in the form used only for a stop, `running`: only when the next word follows. `done`: all of the word has been said, and a breath can end there. */
  at: { w: number; k: number; of: number; sounding: boolean; stopping: boolean; running: boolean; done: boolean } | null;
}

const BOUNCE = SYMBOL_ID.get('ڇ')!;
/** `sym`: the sound heard in this frame, 0 for none. `hush`: frames since the last one. `w`: the word that is most likely. */
interface Column { lo: number; hi: number; score: Float32Array; back: Uint32Array; sym: number; hush: number; w: number }

export class Tracker {
  readonly ws: Word[];
  private way: Way | undefined;
  private nodes: Node[] = [];
  private byWord: Node[][] = [];
  private stateNode: number[] = [-1]; // state 0: not started yet
  private after = -1; // one more state, for what follows the last word
  private cols: Column[] = [];
  /** The path of the frames before the first column, which is decided. */
  private past: number[] = [];
  private ahead: number;
  private first: number;
  private span: Span | undefined;

  /**
   * `ahead`: how many words can be left out. `first`: the word that is expected first, no more than BEHIND words into the text: the
   * reciter may begin with those before it too. `from`: the frame to begin with. `span`: the words are several verses.
   */
  constructor(ws: Word[], way?: Way, ahead = AHEAD, first = 0, from = 0, span?: Span) {
    this.ws = ws;
    this.way = way;
    this.ahead = ahead;
    this.first = first;
    this.span = span;
    this.past = new Array<number>(from).fill(0);
  }

  /** Builds the forms of the words up to (not including) `n`. */
  private grow(n: number) {
    const { ws, way } = this;
    for (let w = this.byWord.length; w < Math.min(n, ws.length); w++) {
      const last = w === ws.length - 1;
      const form = (joined: boolean, runsOn: boolean): number[] | null => {
        if ((joined && w === 0) || (runsOn && last)) return null;
        const from = joined ? w - 1 : w, to = runsOn ? w + 1 : w;
        const r = read(ws.slice(from, to + 1), { way, open: runsOn });
        return r.phones.filter((p: Phone) => p.w === w - from).map((p) => SYMBOL_ID.get(p.s)!);
      };
      const all = [[true, true], [true, false], [false, true], [false, false]]
        .map(([j, r]) => ({ j, r, ids: form(j, r) })).filter((x) => x.ids?.length) as { j: boolean; r: boolean; ids: number[] }[];
      const groups = new Map<string, typeof all>();
      for (const f of all) { const k = f.ids.join(); groups.set(k, [...(groups.get(k) ?? []), f]); }
      const list: Node[] = [];
      const make = (g: typeof all) => {
        const nd: Node = {
          w, joins: g.some((x) => x.j), opens: g.some((x) => !x.j), runs: g.some((x) => x.r), ends: g.some((x) => !x.r),
          ids: g[0].ids, s0: this.stateNode.length,
        };
        for (let i = 0; i < nd.ids.length * 2; i++) this.stateNode.push(this.nodes.length);
        this.nodes.push(nd);
        list.push(nd);
      };
      for (const g of groups.values()) {
        // Same sounds: one node, unless that would allow a combination that sounds different.
        const uses = new Set(g.map((x) => x.j)).size * new Set(g.map((x) => x.r)).size;
        const possible = g.length === uses || (w === 0 || last);
        if (possible) make(g); else g.forEach((x) => make([x]));
      }
      this.byWord.push(list);
      if (last) { this.after = this.stateNode.length; this.stateNode.push(-1); }
    }
  }

  /** Frames taken in so far. */
  get length() { return this.past.length + this.cols.length; }

  /** Forget everything from frame `t` on: the model has a better view of it now. */
  rewind(t: number) { if (t < this.length) this.cols.length = Math.max(this.past.length ? 1 : 0, t - this.past.length); }

  /**
   * Nothing before frame `t` will be heard again. As far back as all ways to go on from there have the same past, only that is
   * kept: the columns of a long recitation would take 20 MB a minute.
   */
  settle(t: number) {
    let u = Math.min(t, this.length) - 1 - this.past.length;
    if (u < 1) return;
    const from = this.cols[u];
    let live = new Set<number>();
    from.score.forEach((y, i) => { if (y > -HOPELESS) live.add(from.lo + i); });
    for (; u > 0 && live.size > 1; u--) { const c = this.cols[u], next = new Set<number>(); for (const s of live) next.add(c.back[s - c.lo]); live = next; }
    if (u < 1) return;
    const path = new Array<number>(u);
    let [s] = live;
    for (let i = u; i > 0; i--) { s = this.cols[i].back[s - this.cols[i].lo]; path[i - 1] = s; }
    this.past = this.past.concat(path);
    this.cols = this.cols.slice(u);
  }

  feed(post: Posterior, upTo = post.T) {
    for (let t = this.length; t < upTo; t++) this.step(post.lp, t * V);
  }

  private step(lp: Float32Array, row: number) {
    const prev = this.cols[this.cols.length - 1] as Column | undefined;
    let near = prev?.w ?? this.first, far = near; // the words the reciter was most likely on, a moment ago and now
    for (let i = this.cols.length - 2, z = Math.max(0, this.cols.length - DOUBT); i >= z; i--) { const { w } = this.cols[i]; if (w < near) near = w; else if (w > far) far = w; }
    const w0 = Math.max(0, near - BEHIND), w1 = Math.min(this.ws.length, far + this.ahead + 1);
    this.grow(w1);
    const z = this.byWord[w1 - 1][this.byWord[w1 - 1].length - 1];
    const lo = w0 === 0 ? 0 : this.byWord[w0][0].s0, end = z.s0 + z.ids.length * 2;
    const tail = w1 === this.ws.length, hi = end + (tail ? 1 : 0);
    const n = hi - lo;
    const score = new Float32Array(n).fill(-Infinity), back = new Uint32Array(n);
    let top = -Infinity, sym = 0;
    for (let v = 1; v < V; v++) if (lp[row + v] > top) { top = lp[row + v]; sym = v; }
    if (top < lp[row]) sym = 0;
    const rest = Math.max(lp[row], top + (sym && prev?.sym === sym ? COST.still : COST.extra)); // blank, or a sound we did not expect
    const other = Math.max(lp[row], top + COST.outside);
    const plo = prev ? prev.lo : 0, phi = prev ? prev.hi : 0, ps = prev?.score;
    const P = (s: number) => (ps && s >= plo && s < phi ? ps[s - plo] : -Infinity);

    // Where can a new breath come from? The best finished word, by word; or the best place of all, for a stumble.
    const m = w1 - w0;
    const endAt = new Float32Array(m).fill(-Infinity), inAt = new Float32Array(m).fill(-Infinity);
    const anyEnd = new Float32Array(m).fill(-Infinity); // finished, stopped on or not: words can be skipped without a stop
    const endFrom = new Uint32Array(m), inFrom = new Uint32Array(m), anyFrom = new Uint32Array(m);
    if (prev) for (let i = 0; i < m; i++) for (const nd of this.byWord[w0 + i]) {
      const e = nd.s0 + nd.ids.length * 2 - 1;
      for (const s of [e, e - 1]) {
        if (nd.ends && P(s) > endAt[i]) { endAt[i] = P(s); endFrom[i] = s; }
        if (P(s) > anyEnd[i]) { anyEnd[i] = P(s); anyFrom[i] = s; }
      }
      for (let s = nd.s0; s <= e; s++) if (P(s) > inAt[i]) { inAt[i] = P(s); inFrom[i] = s; }
    }
    const quiet = prev ? P(0) : 0; // not started yet
    const hush = prev ? prev.hush : HUSH, rush = hush < HUSH ? COST.rush : 0;
    // Of all words from which this one can be reached over some others, the best. And of all that lie ahead, the best to come back from.
    const over = new Float64Array(m).fill(-Infinity), overFrom = new Uint32Array(m), again = new Float64Array(m).fill(-Infinity), againFrom = new Uint32Array(m);
    for (let j = 2, y = -Infinity, from = 0; j < m; j++) {
      const x = anyEnd[j - 2] - (j - 2) * COST.skipEach;
      if (x > y) { y = x; from = anyFrom[j - 2]; }
      over[j] = y + COST.skip + (j - 1) * COST.skipEach; overFrom[j] = from;
    }
    for (let j = m - 1, y = -Infinity, from = 0; j >= 0; j--) {
      const x = endAt[j] + COST.back + j * COST.backEach, u = inAt[j] + COST.stumble + j * COST.backEach;
      if (x >= y) { y = x; from = endFrom[j]; }
      if (u > y) { y = u; from = inFrom[j]; }
      again[j] = y + rush - j * COST.backEach; againFrom[j] = from;
    }
    // After the end of a verse the reciter may begin with any, as at the very first.
    let anew = -Infinity, anewFrom = 0;
    for (const e of this.span?.ends ?? []) if (e >= w0 && e < w1 && endAt[e - w0] > anew) { anew = endAt[e - w0]; anewFrom = endFrom[e - w0]; }
    anew += COST.breath + rush;
    if (lo === 0) score[0] = quiet + other;

    let peak = score[0];
    if (tail) {
      const i = m - 1, stay = P(this.after), leave = endAt[i] + COST.leave;
      score[this.after - lo] = Math.max(stay, leave) + other;
      back[this.after - lo] = stay >= leave ? this.after : endFrom[i];
      peak = Math.max(peak, score[this.after - lo]);
    }
    for (let w = w0; w < w1; w++) {
      const j = w - w0, jump = over[j], jumpFrom = overFrom[j]; // over some words in one breath
      const start = this.span ? this.span.starts[w] : w > this.first ? COST.skip + (w - this.first) * COST.skipEach : w < this.first ? COST.early : 0;
      let open = quiet + start, openFrom = 0;
      if (anew + start > open) { open = anew + start; openFrom = anewFrom; }
      if (jump > open) { open = jump; openFrom = jumpFrom; }
      if (j && endAt[j - 1] + COST.breath > open) { open = endAt[j - 1] + COST.breath; openFrom = endFrom[j - 1]; }
      if (again[j] > open) { open = again[j]; openFrom = againFrom[j]; }
      let run = -Infinity, runFrom = 0;
      if (prev && w > w0) for (const nd of this.byWord[w - 1]) if (nd.runs) {
        const e = nd.s0 + nd.ids.length * 2 - 1;
        for (const s of [e, e - 1]) if (P(s) > run) { run = P(s); runFrom = s; }
      }
      for (const nd of this.byWord[w]) {
        for (let k = 0; k < nd.ids.length; k++) {
          const s = nd.s0 + 2 * k, b = s + 1, a = P(s), g = P(b);
          let best = a, from = s;
          if (g > best) { best = g; from = b; }
          if (k > 0) {
            if (P(s - 1) > best) { best = P(s - 1); from = s - 1; }
            if (nd.ids[k] !== nd.ids[k - 1] && P(s - 2) > best) { best = P(s - 2); from = s - 2; }
          } else {
            if (nd.joins && run > best) { best = run; from = runFrom; }
            if (nd.joins && jump > best) { best = jump; from = jumpFrom; }
            if (nd.opens && open > best) { best = open; from = openFrom; }
          }
          if (best > -Infinity) {
            const y = best + Math.max(lp[row + nd.ids[k]], COST.miss);
            score[s - lo] = y; back[s - lo] = from;
            if (y > peak) peak = y;
          }
          if (a > -Infinity || g > -Infinity) {
            const y = Math.max(a, g) + rest;
            score[b - lo] = y; back[b - lo] = a > g ? s : b;
            if (y > peak) peak = y;
          }
        }
      }
    }
    let best = 0;
    for (let i = 0; i < n; i++) { score[i] -= peak; if (score[i] > score[best]) best = i; } // keep the numbers small
    const s = best + lo;
    this.cols.push({ lo, hi, score, back, sym, hush: sym ? 0 : hush + 1, w: s === this.after ? this.ws.length - 1 : s > 0 ? this.nodes[this.stateNode[s]].w : this.first });
  }

  /** The sounds that were heard clearly from frame `from` on, held against the way through the words. */
  heard({ lp }: Posterior, path: Uint32Array, from: number): Heard[] {
    const out: Heard[] = [];
    let run: Heard | null = null;
    for (let t = from; t < path.length; t++) {
      let top = 0;
      for (let v = 1; v < V; v++) if (lp[t * V + v] > lp[t * V + top]) top = v;
      if (!top || lp[t * V + top] < CLEAR) { run = null; continue; }
      const q = path[t], nd = q && q !== this.after ? this.nodes[this.stateNode[q]] : null, k = nd ? (q - nd.s0) >> 1 : 0;
      if (!run || run.id !== top) out.push(run = { a: t, b: t, id: top, w: nd ? nd.w : -1, ok: false });
      run.b = t + 1;
      if (nd && nd.ids[k] === top) { run.ok = true; run.w = nd.w; }
    }
    return out;
  }

  /** How much worse the way through the words explains frames [a, b) than the best reading of them. */
  loss({ lp }: Posterior, path: Uint32Array, a: number, b: number): number {
    let sum = 0;
    for (let t = a; t < Math.min(b, path.length); t++) {
      const q = path[t];
      if (!q || q === this.after) continue;
      const nd = this.nodes[this.stateNode[q]], k = q - nd.s0, r = t * V;
      let top = 0;
      for (let v = 1; v < V; v++) if (lp[r + v] > lp[r + top]) top = v;
      const near = NEAR[nd.ids[k >> 1] * V + top] || (k + 1 < nd.ids.length * 2 && NEAR[nd.ids[(k + 1) >> 1] * V + top]);
      sum += Math.min(near ? NEARLY : MISFIT, lp[r + top] - lp[r + (k % 2 ? 0 : nd.ids[k >> 1])]);
    }
    return sum;
  }

  /** How much more likely it is that the reciter is at one of the words [a, b) now than anywhere else. */
  lead(a: number, b: number): number {
    const c = this.cols[this.cols.length - 1] as Column | undefined;
    let own = -Infinity, other = -Infinity;
    c?.score.forEach((y, i) => {
      const s = c.lo + i, w = s === this.after ? this.ws.length - 1 : s ? this.nodes[this.stateNode[s]].w : -1;
      if (w >= a && w < b) own = Math.max(own, y); else other = Math.max(other, y);
    });
    return own - other;
  }

  /** The most likely path up to now. */
  trace(): Track {
    const T = this.length, gone = this.past.length;
    if (!T) return { visits: [], path: new Uint32Array(0), at: null };
    const end = this.cols[this.cols.length - 1];
    let s = 0;
    for (let i = 1; i < end.score.length; i++) if (end.score[i] > end.score[s]) s = i;
    s += end.lo;
    const path = new Uint32Array(T);
    path.set(this.past);
    for (let t = T - 1; t >= gone; t--) { path[t] = s; if (t > gone) s = this.cols[t - gone].back[s - this.cols[t - gone].lo]; }

    const visits: Visit[] = [];
    let cur: Visit | null = null, last = 0;
    for (let t = 0; t < T; t++) {
      const q = path[t];
      if (q === this.after) { if (cur) cur.b = t; break; }
      if (q) {
        const nd = this.nodes[this.stateNode[q]], k = (q - nd.s0) >> 1;
        const was = last ? this.nodes[this.stateNode[last]] : null;
        const fresh = q === nd.s0 && !(was === nd && last <= q + 1);
        if (fresh) {
          const joined = !!was && was.runs && nd.joins && was.w === nd.w - 1 && last >= was.s0 + was.ids.length * 2 - 2;
          if (cur) { cur.b = t; cur.ends = !joined; }
          cur = { w: nd.w, a: t, b: T, opens: !joined, ends: true, got: 1, of: nd.ids.length - (nd.ids[nd.ids.length - 1] === BOUNCE ? 1 : 0) };
          visits.push(cur);
        }
        cur!.got = k + 1;
      }
      last = q;
    }
    const q = path[T - 1];
    if (q === this.after) {
      const v = visits[visits.length - 1];
      return { visits, path, at: { w: v.w, k: v.of - 1, of: v.of, sounding: false, stopping: true, running: false, done: true } };
    }
    const nd = q ? this.nodes[this.stateNode[q]] : null;
    return {
      visits, path,
      at: nd ? {
        w: nd.w, k: (q - nd.s0) >> 1, of: nd.ids.length, sounding: (q - nd.s0) % 2 === 0, stopping: nd.ends && !nd.runs, running: nd.runs && !nd.ends,
        done: nd.ends && (q - nd.s0) >> 1 >= nd.ids.length - (nd.ids[nd.ids.length - 1] === BOUNCE ? 2 : 1),
      } : null,
    };
  }
}

/** A sound that was heard clearly, from frame `a` to `b`. `w`: the word the reciter was on, −1 for none. `ok`: whether that word has this sound there. */
export interface Heard { a: number; b: number; id: number; w: number; ok: boolean }

/** Groups visits into breaths: runs of consecutive words said without stopping. */
export function breathsOf(visits: Visit[]): { from: number; to: number; a: number; b: number; cut: boolean }[] {
  const out: { from: number; to: number; a: number; b: number; cut: boolean }[] = [];
  for (const v of visits) {
    const z = out[out.length - 1];
    if (z && !v.opens && v.w === z.to + 1) { z.to = v.w; z.b = v.b; z.cut = v.got < v.of - 1; }
    else out.push({ from: v.w, to: v.w, a: v.a, b: v.b, cut: v.got < v.of - 1 });
  }
  return out;
}
