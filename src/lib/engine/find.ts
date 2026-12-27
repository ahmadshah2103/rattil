// Finds a recited passage anywhere in the Quran from its sounds alone.

import { read } from '../tajweed/phonetize.ts';
import type { Word } from '../tajweed/text.ts';
import { greedy, SYMBOL_ID, V, type Posterior } from './align.ts';

export interface Match {
  /** Verse indices (0–6235), first and last, and the words covered in them. */
  from: number;
  to: number;
  w0: number;
  w1: number;
  /** 0 to 1: share of the sounds that fit. */
  score: number;
  /** How many sounds were looked for. */
  n: number;
}

/** Whether the best match is the place: enough was heard, and no other place comes close. The last sounds are often guesses. */
export function isSure([a, ...rest]: Match[]): boolean {
  const b = rest.find((x) => x.from > a.to || x.to < a.from);
  return !!a && a.n >= 10 && a.score >= 0.8 && (a.score - (b?.score ?? 0)) * a.n >= 2.5;
}

const DROP = new Set(['ڇ', 'ۜ'].map((s) => SYMBOL_ID.get(s)!));
// Long vowels are matched as their short vowel, and hums as a nun, so that length and style do not matter.
const FOLD = new Map<number, number>([['ا', '\u064E'], ['ۥ', '\u064F'], ['ۦ', '\u0650'], ['ـ', '\u0650'], ['\u06EA', '\u0650'], ['ں', 'ن'], ['۾', 'م'], ['ٲ', 'ء'], ['ؙ', '\u064F']]
  .map(([a, b]) => [SYMBOL_ID.get(a)!, SYMBOL_ID.get(b)!]));
const fold = (ids: number[]): number[] => {
  const out: number[] = [];
  for (const i of ids) { if (DROP.has(i)) continue; const f = FOLD.get(i) ?? i; if (out[out.length - 1] !== f) out.push(f); }
  return out;
};

const GRAM = 5, BITS = 17;
/** Runs of five sounds that differ may share a slot; the search checks the sounds themselves. */
const slot = (s: ArrayLike<number>, i: number) => { let k = 0; for (let j = 0; j < GRAM; j++) k = Math.imul(k, 43) + s[i + j]; return Math.imul(k, 0x9e3779b1) >>> (32 - BITS); };

/** The folded sounds of a passage, as the finder compares them. */
function soundsOf(ws: Word[]): { ids: number[]; words: number[] } {
  const ids: number[] = [], w: number[] = [];
  for (const p of read(ws).phones) {
    const id = SYMBOL_ID.get(p.s)!;
    if (DROP.has(id)) continue;
    const f = FOLD.get(id) ?? id;
    if (ids[ids.length - 1] === f) continue;
    ids.push(f); w.push(Math.min(255, p.w));
  }
  return { ids, words: w };
}
const heardIn = (post: Posterior) => fold(greedy(post).filter((g) => g.p > 0.35).map((g) => g.id));

/** The sounds of all verses in one piece. Made beforehand by scripts/build-sounds.ts, since it takes a while and much memory. */
export function pack(verses: Word[][]): Uint8Array<ArrayBuffer> {
  const all = verses.map(soundsOf), n = all.reduce((k, x) => k + x.ids.length, 0), v = all.length;
  const out = new Uint8Array(8 + 3 * v + 2 * n);
  new Uint32Array(out.buffer, 0, 2).set([n, v]);
  new Uint16Array(out.buffer, 8, v).set(all.map((x) => x.ids.length));
  out.set(verses.map((w) => Math.min(255, w.length)), 8 + 2 * v);
  let o = 8 + 3 * v;
  for (const x of all) { out.set(x.ids, o); out.set(x.words, o + n); o += x.ids.length; }
  return out;
}

export class Finder {
  /** Every sound of the Quran in one line, with the verse and word of each. */
  private s: Uint8Array;
  private verse: Uint16Array;
  private word: Uint8Array;
  /** Where each run of five sounds occurs: positions sorted by slot, and where each slot begins. */
  private at: Int32Array;
  private head = new Int32Array((1 << BITS) + 1);
  /** Words in each verse. */
  private len: Uint8Array;

  /** `sounds`: what `pack` returned. */
  constructor(sounds: ArrayBuffer) {
    const [size, v] = new Uint32Array(sounds, 0, 2), per = new Uint16Array(sounds, 8, v), o = 8 + 3 * v;
    this.len = new Uint8Array(sounds, 8 + 2 * v, v);
    this.s = new Uint8Array(sounds, o, size);
    this.word = new Uint8Array(sounds, o + size, size);
    this.verse = new Uint16Array(size);
    for (let i = 0, p = 0; i < v; p += per[i++]) this.verse.fill(i, p, p + per[i]);
    const n = size - GRAM + 1, h = this.head;
    for (let i = 0; i < n; i++) h[slot(this.s, i) + 1]++;
    for (let k = 0; k < 1 << BITS; k++) h[k + 1] += h[k];
    const fill = h.slice();
    this.at = new Int32Array(n);
    for (let i = 0; i < n; i++) this.at[fill[slot(this.s, i)]++] = i;
  }

  find(post: Posterior, top = 5): Match[] {
    return this.search(heardIn(post), top);
  }

  /** Where the reciter has been from frame `from` on: by all that was said since, or else by the last of it. */
  since({ lp, T }: Posterior, from: number): Match[] {
    let all: Match[] | undefined;
    for (const n of [1000, 400]) {
      const a = Math.max(from, T - n), found = this.find({ lp: lp.subarray(a * V, T * V), T: T - a }, 4);
      if (isSure(found)) return found;
      all ??= found;
      if (a === from) break;
    }
    return all ?? [];
  }

  /** The same score for a passage that is already known, to compare with what `find` returns. */
  static against(post: Posterior, ws: Word[]): number {
    const q = heardIn(post);
    if (q.length < GRAM + 1) return 0;
    const s = Uint8Array.from(soundsOf(ws).ids);
    return align(q, s, 0, s.length)?.score ?? 0;
  }

  search(q: number[], top = 5): Match[] {
    if (q.length < GRAM + 1) return [];
    // Votes along diagonals (place in the Quran minus place in the query), in buckets of 16 sounds.
    const votes = new Map<number, number>();
    for (let i = 0; i + GRAM <= q.length; i++) {
      const k = slot(q, i), g: number[] = [];
      for (let j = this.head[k]; j < this.head[k + 1]; j++) {
        const p = this.at[j];
        let same = true;
        for (let x = 0; same && x < GRAM; x++) same = this.s[p + x] === q[i + x];
        if (same) g.push(p);
      }
      const weight = 1 / Math.sqrt(g.length || 1);
      for (const p of g) { const d = (p - i + q.length) >> 4; votes.set(d, (votes.get(d) ?? 0) + weight); }
    }
    const seeds = [...votes].map(([d, n]) => [d, n + (votes.get(d - 1) ?? 0) + (votes.get(d + 1) ?? 0)] as const).sort((a, b) => b[1] - a[1]);
    const tried: number[] = [], out: Match[] = [];
    for (const [d] of seeds) {
      if (tried.length >= 40) break;
      if (tried.some((x) => Math.abs(x - d) < 3)) continue;
      tried.push(d);
      const at = (d << 4) - q.length;
      const m = this.fit(q, Math.max(0, at - 24), Math.min(this.s.length, at + q.length + 40));
      if (m) out.push(m);
    }
    // On a tie, a whole verse is more likely than the same words inside a longer one.
    const whole = (m: Match) => (m.w0 === 0 ? 1 : 0) + (m.w1 === this.len[m.to] - 1 ? 1 : 0);
    out.sort((a, b) => (Math.abs(a.score - b.score) > 0.02 ? b.score - a.score : whole(b) - whole(a) || b.score - a.score || a.from - b.from));
    const seen = new Set<string>();
    return out.filter((m) => { const k = `${m.from}:${m.to}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, top);
  }

  private fit(q: number[], a: number, b: number): Match | null {
    const m = align(q, this.s, a, b);
    return m && { from: this.verse[m.a], to: this.verse[m.b], w0: this.word[m.a], w1: this.word[m.b], score: m.score, n: q.length };
  }
}

/** Best place for the whole query inside [a, b) of a longer line: edit distance with free ends in the line. Of two that fit as well, the shorter: a stray sound at the edge does not reach into the verse next door. */
function align(q: number[], line: Uint8Array, a: number, b: number): { a: number; b: number; score: number } | null {
  const n = b - a;
  if (n < 4) return null;
  let prev = new Float32Array(n + 1), cur = new Float32Array(n + 1);
  let ps = new Int32Array(n + 1).map((_, i) => i), cs = new Int32Array(n + 1);
  for (let i = 1; i <= q.length; i++) {
    cur[0] = i; cs[0] = 0;
    for (let j = 1; j <= n; j++) {
      const sub = prev[j - 1] + (q[i - 1] === line[a + j - 1] ? 0 : 1);
      const del = prev[j] + 1, ins = cur[j - 1] + 1;
      const least = Math.min(sub, del, ins);
      cur[j] = least;
      cs[j] = Math.max(sub === least ? ps[j - 1] : 0, del === least ? ps[j] : 0, ins === least ? cs[j - 1] : 0);
    }
    [prev, cur] = [cur, prev]; [ps, cs] = [cs, ps];
  }
  let e = 1;
  for (let j = 2; j <= n; j++) if (prev[j] < prev[e]) e = j;
  const s = a + ps[e], z = a + e - 1;
  return z < s ? null : { a: s, b: z, score: Math.max(0, 1 - prev[e] / q.length) };
}
