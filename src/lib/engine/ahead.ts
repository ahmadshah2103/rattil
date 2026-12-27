// While somebody recites, the listening model is sure of a sound only once it hears what follows. In صُمٌّۢ بُكْمٌ a hum is held, then there is
// a short u, and another hum is held: the u is known when the second one is over, and until then all of it seems to be the first.
// But what the model has made of the sound inside says at any moment whether there is a hum, a vowel or something else. One linear step
// from these numbers is enough. It only says how far they are right now, never what was wrong. How it was found: research/noise.md.

import type { Phone } from '../tajweed/phonetize.ts';
import { FRAME, LEAD, timeOf } from './align.ts';
import { INNER } from './decide.ts';

/** What can be told apart: nothing, a hum, the three vowels, and any other letter. */
const KINDS = 6, HUM = 1, OTHER = 5;
const VOWELS: Record<string, number> = { '\u064E': 2, ا: 2, '\u0650': 3, ۦ: 3, ي: 3, '\u064F': 4, ۥ: 4, و: 4 };
/** The kind of a sound, or -1 if it is none of these. */
const kindOf = (p: Phone) => (p.kind === 'nasal' || p.s === 'م' || p.s === 'ن' ? HUM : p.kind === 'cons' ? OTHER : p.kind === 'vowel' || p.kind === 'long' || p.kind === 'lin' ? VOWELS[p.s] ?? -1 : -1);
/** So many rows on either side are looked at with each one. */
const SIDE = 2;
/** The fewest rows that a sound takes, and how much likelier the reciter must be further on than still where they are for certain; the same when they were a moment ago. */
const LEAST = 3, SURE = 6, STILL = -3;
/** No number counts for more than this. */
const MOST = 4;
/** So many sounds ahead at most. */
const FAR = 4;

export class Ahead {
  /** For every row: what speaks for each kind in the row by itself, and in a row next to it. */
  private own = new Float32Array(2 * KINDS * 512);
  private to = 0;

  /** Takes in what the model has made of the sound inside in some rows, from row `at` on. */
  take(at: number, inner: Float32Array) {
    const n = inner.length / INNER, need = 2 * KINDS * (at + n);
    if (need > this.own.length) { const d = new Float32Array(Math.max(2 * this.own.length, need)); d.set(this.own); this.own = d; }
    for (let r = 0; r < n; r++) for (let k = 0; k < KINDS; k++) for (let m = 0; m < 2; m++) {
      let s = 0;
      for (let i = 0, a = r * INNER, b = (2 * k + m) * INNER; i < INNER; i++) s += Math.max(-MOST, Math.min(MOST, inner[a + i])) * WEIGHTS[b + i];
      this.own[2 * (KINDS * (at + r) + k) + m] = s * STEP[k];
    }
    this.to = at + n;
  }
  /** How likely each kind is in row `t`, as logarithms. */
  private kinds(t: number): number[] {
    const a = Math.max(0, t - SIDE), b = Math.min(this.to, t + SIDE + 1), out = ADD.map((add, k) => {
      let s = 0;
      for (let i = a; i < b; i++) s += this.own[2 * (KINDS * i + k) + 1];
      return add + this.own[2 * (KINDS * t + k)] + s / (b - a);
    }), top = Math.max(...out), all = top + Math.log(out.reduce((s, x) => s + Math.exp(x - top), 0));
    return out.map((x) => x - all);
  }
  /**
   * Sound `k` of a breath is the last one that is certain, and began in row `from`. Where each of the next ones began that are
   * being said already, up to row `to`. `was`: they seemed to be further on already the last time.
   */
  look(phones: Phone[], k: number, from: number, to: number, was = false): number[] {
    // Sounds of one kind that follow each other are one: nothing here tells where one ends.
    const parts: { kind: number; a: number }[] = [{ kind: kindOf(phones[k]), a: k }];
    let end = k + 1;
    for (; end < phones.length && end <= k + FAR; end++) {
      const kind = kindOf(phones[end]);
      if (kind < 0) break;
      if (kind !== parts[parts.length - 1].kind) parts.push({ kind, a: end });
    }
    to = Math.min(to, this.to);
    if (parts[0].kind < 0 || parts.length < 2 || to - from < 2 * LEAST) return [];
    // The best way through the parts: `sum` up to now for each, and where it was entered.
    const n = parts.length, sum = new Array<number>(n).fill(-Infinity), at = parts.map(() => [] as number[]), past: number[][] = parts.map(() => [0]);
    for (let t = from; t < to; t++) { const p = this.kinds(t); parts.forEach((x, i) => past[i].push(past[i][past[i].length - 1] + p[x.kind])); }
    const T = to - from, over = (i: number, a: number, b: number) => past[i][b] - past[i][a];
    // best[t]: the likeliest way of having finished the parts before this one by row t.
    let best = Array.from({ length: T + 1 }, (_, t) => (t >= LEAST ? over(0, 0, t) : -Infinity)), ways: number[][] = best.map(() => []);
    sum[0] = over(0, 0, T);
    for (let i = 1; i < n; i++) {
      const next = new Array<number>(T + 1).fill(-Infinity), via: number[][] = next.map(() => []);
      let top = -Infinity, a = -1;
      for (let t = LEAST; t <= T; t++) {
        const s = best[t - LEAST] - past[i][t - LEAST];
        if (s > top) { top = s; a = t - LEAST; }
        if (a >= 0) { next[t] = top + past[i][t]; via[t] = [...ways[a], a]; }
      }
      sum[i] = next[T]; at[i] = via[T]; best = next; ways = via;
    }
    let i = 0;
    for (let j = 1; j < n; j++) if (sum[j] > sum[i]) i = j;
    if (was) for (let j = 2; j < n; j++) if (i < 1 || sum[j] > sum[i]) i = j;
    if (!i || sum[i] < sum[0] + (was ? STILL : SURE)) return [];
    const last = i + 1 < n ? parts[i + 1].a : end, out: number[] = [];
    for (let p = k + 1, j = 0; p < last; p++) { while (j < i && p >= parts[j + 1].a) j++; out.push(from + (j ? at[i][j - 1] : 0) + (j && p === parts[j].a ? 0 : 1)); }
    return out;
  }

  /**
   * A second opinion on where a hum ends and a vowel begins, or the other way round: in noise, or with a dull microphone, the listening
   * model is at times a second off. `on`: when each sound begins for it, and `end` when the last one ends, in seconds. `row`: the row at which
   * their time begins. The answer is the same with those borders in other places, or null where there are none between a hold and its neighbour.
   */
  borders(phones: Phone[], on: number[], end: number, row = 0): number[] | null {
    const rowAt = (t: number) => Math.round((t + LEAD) / FRAME - 0.5) + row, voiced = (i: number) => i < phones.length && kindOf(phones[i]) >= HUM && kindOf(phones[i]) < OTHER;
    const out = [...on];
    let any = false;
    for (let i = 0; i < phones.length; i++) {
      if (!voiced(i)) continue;
      const parts: { kind: number; p: number }[] = [], from = rowAt(on[i]);
      let hold = false;
      for (; voiced(i); i++) { const { kind } = phones[i], k = kindOf(phones[i]); hold ||= kind === 'nasal' || kind === 'long' || kind === 'lin'; if (k !== parts[parts.length - 1]?.kind) parts.push({ kind: k, p: i }); }
      const close = i < phones.length ? on[i] : end, T = Math.min(this.to, rowAt(close)) - from, m = parts.length;
      if (!hold || m < 2 || from < 0 || T < m * LEAST) continue;
      const past = parts.map(() => new Float64Array(T + 1)), via: Int32Array[] = [];
      for (let t = 0; t < T; t++) { const k = this.kinds(from + t); parts.forEach((x, j) => { past[j][t + 1] = past[j][t] + k[x.kind]; }); }
      // best[t]: the likeliest way of having finished a part by row t. `via`: where it then began.
      let best = past[0].map((x, t) => (t >= LEAST ? x : -Infinity));
      for (let j = 1; j < m; j++) {
        const next = new Float64Array(T + 1).fill(-Infinity), at = new Int32Array(T + 1);
        for (let t = LEAST, top = -Infinity, a = 0; t <= T; t++) { const s = best[t - LEAST] - past[j][t - LEAST]; if (s > top) { top = s; a = t - LEAST; } next[t] = top + past[j][t]; at[t] = a; }
        best = next; via.push(at);
      }
      any = true;
      // From the last part back to the first. The other sounds of a part keep their distance from its beginning, as far as there is room.
      for (let j = m - 1, t = T, until = close; j > 0; j--) {
        t = via[j - 1][t];
        const { p } = parts[j], a = timeOf(from + t - row), z = parts[j + 1]?.p ?? i;
        for (let x = p; x < z; x++) out[x] = Math.min(until - 0.02, a + on[x] - on[p]);
        until = a;
        if (j === 1) for (let x = parts[0].p + 1; x < p; x++) out[x] = Math.min(out[x], a - 0.02);
      }
    }
    return any ? out : null;
  }

  /** The same from row `a` on, for another recitation. */
  split(a: number): Ahead { const x = new Ahead(); x.own = this.own.slice(2 * KINDS * a, 2 * KINDS * this.to); x.to = Math.max(0, this.to - a); return x; }
}

/** What a kind has for itself, the size of its steps, and one weight for every number of the row, and of those around it. */
const ADD = [-1.5571, -0.107, 2.075, -0.92313, -1.1819, 1.6941], STEP = [0.0165318, 0.00857077, 0.0182991, 0.00683146, 0.0119747, 0.008727];
const WEIGHTS = (() => { const s = atob(DATA()); return Int8Array.from(s, (c) => c.charCodeAt(0)); })();
function DATA() {
  return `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`;
}
