// From sound to verdict: which words were said, how long each hold was, and what to polish first.
// Thresholds were set on 159 learners labelled by experts (QDAT) and on professional reciters.

import type { Ahead } from './ahead.ts';
import { isOpener, read, DEFAULT_WAY, type Hold, type Phone, type Reading, type Rule, type Way } from '../tajweed/phonetize.ts';
import type { Word } from '../tajweed/text.ts';
import { alignLinear, greedy, SYMBOLS, timeOf, type Posterior } from './align.ts';
import { counts, holdTimes, levels, natural, paceAt, paceOf, paceVotes, timeBreath, type Timed, loudness, silent } from './measure.ts';
import { misnamed, type Misnamed } from './names.ts';
import { breathsOf, Tracker, type Visit } from './track.ts';
import { weigh } from './weigh.ts';

export interface HoldResult {
  rule: Rule;
  kind: Hold['kind'];
  note?: Hold['note'];
  c: number;
  target: number;
  allowed: number[];
  counts: number;
  verdict: 'ok' | 'short' | 'long';
  t0: number;
  t1: number;
}
export interface LetterResult {
  c: number;
  expected: string;
  /** What was heard in its place, '' if nothing was. */
  heard: string;
  kind: 'vowel' | 'letter' | 'nasal' | 'bounce';
  sure: number;
}
export type WordStatus = 'ok' | 'changed' | 'missed' | 'unsaid';
export interface WordResult {
  w: number;
  status: WordStatus;
  t0: number;
  t1: number;
  /** When the last sound of the word before it is surely heard: somewhere between then and `t0` this one begins. */
  before?: number;
  /** Times the word was said. */
  times: number;
  holds: HoldResult[];
  letters: LetterResult[];
  /** Letters that should bounce, and when they were said. */
  bounces: [c: number, t: number][];
  /** The letters that open a surah: one of them was called by another name. */
  named?: Misnamed;
}
export interface Result {
  words: WordResult[];
  breaths: { from: number; to: number; t0: number; t1: number }[];
  /** Sounds that belong to no expected word, after word `after` (-1: before the first). */
  extra: { after: number; sounds: string; t0: number; t1: number }[];
  /** Seconds of one count at this reciter's pace. */
  pace: number;
  /** How well the recording fits the expected words at all: up to 1, and below 0.45 it is something else. */
  fit: number;
  seconds: number;
}

/**
 * The fewest and the most counts that pass. `stop`: a pause comes right after it. `u`: half a natural madd, in seconds.
 * `opens`: a letter that opens a surah. Among such long holds the best reciters keep the hum short, and what is natural a little longer.
 */
const LIMIT = (h: Pick<Hold, 'kind' | 'rule' | 'note' | 'target' | 'allowed'>, stop: boolean, u: number, opens = false): [number, number] => {
  if (opens && h.kind === 'nasal') return [0.68, 5];
  if (opens && h.rule === 'tabii' && !stop) return [1.25, Math.max(3.3, counts('madd', 0.95, u, true))];
  // Who recites fast hums for a shorter time as well: a fifth longer than two of their own counts is never too short.
  if (h.kind === 'nasal') return [Math.min(h.rule === 'ghunnah' ? 1.28 : 1.15, counts('nasal', 2.4 * u, u)), 5];
  if (h.rule === 'lazim') return [h.allowed.includes(4) ? 2.5 : h.note === 'harfi' ? 3.6 : 4.4, 12];
  if (h.rule === 'arid' || h.rule === 'lin') return [1.25, 9];
  if (h.target >= 4) return [h.target === 5 ? 3.2 : 2.85, 8];
  // The last vowel before a pause takes a slow reciter no longer than a fast one: professionals hold it for 0.3 to 1 second.
  // Elsewhere it is too long from about 3 counts on, but at a fast pace nobody hears a difference of less than a fifth of a second.
  return stop ? [Math.min(1.25, counts('madd', 0.24, u)), 4.4] : [1.25, Math.max(3.3, counts('madd', 2 * u + 0.2, u, true))];
};
/**
 * How much better something else has to fit (see weigh.ts) before a sound counts as wrong. Set on phone recordings of learners
 * that listeners had marked as right, and checked on others: about 1 right sound in 150 is still doubted there, 1 in 2000 in a studio.
 */
const DOUBT = { other: 11.5, nothing: 8, hum: -5, bounce: -3 };
/** A word whose sounds are doubted this much on average was a different word. No single sound counts for more than 13. */
const ANOTHER = 5.5, MOST = 13;

const VOWELS = new Set(['\u064E', '\u064F', '\u0650', '\u06EA']);
const HIDDEN = new Set(['ں', '۾']);

export function judge(ws: Word[], post: Posterior, pcm: Float32Array | Int16Array, opts: { way?: Way; pace?: number; done?: boolean } = {}): Result {
  const way = opts.way ?? DEFAULT_WAY;
  const db = levels(pcm);
  const tr = new Tracker(ws, way);
  tr.feed(post);
  return verdict(ws, post, db, tr.trace().visits, way, opts.pace);
}

/** Of the sounds that should be there, so many are heard by the poorest phone recordings of learners, whatever their mistakes: 0.75. */
const UNCLEAR = 0.72;
/** How much better the connected form of the last breath must fit before it is taken as running on. A smaller margin lost qalqalah on many speakers. */
const WASL = 2;

/**
 * The reading of one breath. At the end of the passage the reciter may stop or run on into the next ayah.
 * The stop is kept unless the connected form fits the recording clearly better.
 */
function heardReading(ws: Word[], way: Way, from: number, to: number, post: Posterior, a: number, b: number): Reading {
  const waqf = read(ws, { way, breaths: [[from, to]] });
  if (to !== ws.length - 1) return waqf;
  const wasl = read(ws, { way, breaths: [[from, to]], open: true });
  if (wasl.phones.length === waqf.phones.length && wasl.phones.every((p, i) => p.s === waqf.phones[i].s && p.kind === waqf.phones[i].kind)) return waqf;
  const aWaqf = alignLinear(post, waqf.phones, a, b), aWasl = alignLinear(post, wasl.phones, a, b);
  return aWasl && (!aWaqf || aWasl.score > aWaqf.score + WASL) ? wasl : waqf;
}

export function verdict(ws: Word[], post: Posterior, db: Float32Array, visits: Visit[], way: Way, prior?: number, ahead?: Ahead, row = 0): Result {
  const said = breathsOf(visits);
  const loud = loudness(db);

  interface Part { from: number; to: number; r: Reading; t: Timed; held: ReturnType<typeof holdTimes>; a: number; b: number; again?: ReturnType<typeof holdTimes> | null }
  const rested = ({ r, held, to }: Part, u: number) => { const k = r.holds.length - 1, h = r.holds[k]; return !!h && h.w === to && h.rule === 'arid' && counts(h.kind, held[k].secs, u, true) > LIMIT({ ...h, rule: 'tabii', target: 2 }, false, u)[1]; };
  const parts: Part[] = [];
  for (let i = 0; i < said.length; i++) {
    const x = said[i];
    const to = x.cut && !(i === said.length - 1) ? x.to - 1 : x.to;
    if (to < x.from) continue;
    // Two breaths with no silence between them are one: the reciter ran on. But nobody holds the last vowel of a word for so long and then
    // runs on: in a room that echoes, a short stop is never silent.
    const z = parts[parts.length - 1];
    if (z && z.to + 1 === x.from && z.b === x.a && !rested(z, paceOf(parts.flatMap((p) => paceVotes(p.r, p.t, p.held)), prior))) {
      const gap0 = z.t.on[z.t.on.length - 1];
      if (!silent(db, gap0, timeOf(x.a) + 0.25, loud)) {
        const r = heardReading(ws, way, z.from, to, post, z.a, x.b);
        const t = timeBreath(post, db, r.phones, z.a, x.b);
        if (t) { parts[parts.length - 1] = { from: z.from, to, r, t, held: holdTimes(r, t, db), a: z.a, b: x.b }; continue; }
      }
    }
    const r = heardReading(ws, way, x.from, to, post, x.a, x.b);
    const t = timeBreath(post, db, r.phones, x.a, x.b);
    if (t) parts.push({ from: x.from, to, r, t, held: holdTimes(r, t, db), a: x.a, b: x.b });
  }

  const votes = parts.flatMap((p) => paceVotes(p.r, p.t, p.held)), whole = paceOf(votes, prior);

  const words: WordResult[] = ws.map((_, w) => ({ w, status: 'missed', t0: -1, t1: -1, times: 0, holds: [], letters: [], bounces: [] }));
  let good = 0, all = 0, known = 0;
  const lastSaid = Math.max(-1, ...parts.map((p) => p.to));
  for (const p of parts) {
    const ph = p.r.phones, doubts = weigh(post, ph, p.t.spots, p.a, p.b);
    for (const wr of p.r.words) {
      const out = words[wr.w];
      if (wr.p1 <= wr.p0) { out.status = 'ok'; out.times++; continue; }
      const letters: LetterResult[] = [];
      let doubt = 0, n = 0;
      for (let i = wr.p0; i < wr.p1; i++) {
        const x = ph[i], d = doubts[i], next = ph[i + 1];
        if (x.kind === 'sakt') continue;
        const add = (kind: LetterResult['kind']) => letters.push({ c: x.c, expected: x.s, heard: d.other, kind, sure: 1 - Math.exp(-Math.max(0, d.by) / 3.5) });
        if (x.kind === 'bounce') { if (d.by > DOUBT.bounce) add('bounce'); continue; }
        n++; all++;
        if (Math.exp(p.t.spots[i].best) > 0.2) good++; else if (x.kind === 'long') good += 0.5;
        // A last letter often fades out, a short vowel melts into its long one, and lengths are judged by the clock.
        if (!d.other && (!next || next.kind === 'bounce' || next.kind === 'long' || x.kind === 'long')) continue;
        doubt += Math.min(MOST, Math.max(0, d.by));
        if (x.kind === 'long') continue;
        // Iqlāb is a hummed mīm: leaving it out is an ordinary omission. Ikhfāʾ still uses the readier hum threshold, also when nothing was heard.
        const hum = x.kind === 'nasal' && (x.s === 'ں' || (x.s === '۾' && !!d.other));
        if (d.by > (hum ? DOUBT.hum : d.other ? DOUBT.other : DOUBT.nothing)) add(x.kind === 'nasal' ? 'nasal' : VOWELS.has(x.s) ? 'vowel' : 'letter');
      }
      const opens = isOpener(ws[wr.w]), named = opens ? misnamed(ws[wr.w], post, Math.max(p.a, p.t.spots[wr.p0].a - 3), wr.p1 < ph.length ? p.t.spots[wr.p1].a : p.b) : null;
      const changed = !!named || (n > 0 && doubt / n > ANOTHER);
      const holds: HoldResult[] = [];
      p.r.holds.forEach((h, i) => {
        if (h.w !== wr.w) return;
        const { secs, stop } = p.held[i], atEnd = stop && h.p1 === wr.p1;
        // A long vowel is held longer because of the hamza that begins the next word. Before a pause there is none, and it is a natural one.
        const x = atEnd && h.rule === 'munfasil' ? { ...h, rule: 'tabii' as const, target: 2, allowed: [2] } : h;
        const by = (u: number, s = secs) => { const [lo, hi] = LIMIT(x, atEnd, u, opens), k = counts(h.kind, s, u, natural(x) && !atEnd); return { k, off: k < lo ? 'short' as const : k > hi ? 'long' as const : null }; };
        // People slow down and speed up within a verse. A hold is only wrong when it is by the pace of the verse, and by the pace around it as well.
        let y = by(whole);
        if (y.off) y = by(paceAt(votes, p.t.on[h.p0], whole));
        // And only when it is by the second opinion on its borders, too.
        if (y.off) {
          if (p.again === undefined) { const on = ahead?.borders(p.r.phones, p.t.on, p.t.end, row); p.again = on ? holdTimes(p.r, { ...p.t, on }, db) : null; }
          const z = p.again && by(whole, p.again[i].secs);
          if (z && !z.off) y = z;
        }
        const { k, off } = y;
        holds.push({
          rule: x.rule, kind: x.kind, note: x.note, c: x.c, target: x.target, allowed: x.allowed, counts: k,
          verdict: off ?? 'ok', t0: p.t.on[h.p0], t1: p.t.on[h.p0] + secs,
        });
      });
      // The last time a word is said is the one that counts.
      out.status = changed ? 'changed' : 'ok';
      out.named = named ?? undefined;
      out.t0 = p.t.on[wr.p0];
      out.before = wr.p0 > 0 ? timeOf(p.t.spots[wr.p0 - 1].b) : parts[parts.indexOf(p) - 1]?.t.end;
      out.t1 = wr.p1 < p.t.on.length ? p.t.on[wr.p1] : p.t.end;
      out.times++;
      known += !changed ? wr.p1 - wr.p0 : named ? ph.slice(wr.p0, wr.p1).filter((x) => x.c < named.c).length : 0;
      out.holds = holds;
      out.bounces = ph.slice(wr.p0, wr.p1).flatMap((x, i): [number, number][] => (x.kind === 'bounce' ? [[x.c, p.t.on[wr.p0 + i]]] : []));
      out.letters = changed ? [] : letters;
    }
  }
  for (const w of words) if (w.status === 'missed' && w.w > lastSaid) w.status = 'unsaid';
  // In a recitation of something else a word or two are always found. So nine sounds must be recognised, or two in five of
  // those that were heard, or half of the words: a short verse after the basmala, or the beginning of a long passage, will do.
  const about = known >= 9 || known >= 0.4 * greedy(post).length || words.filter((w) => w.status === 'ok').length * 2 >= words.length;

  // What was heard this badly is not judged by its lengths: where a sound begins and ends is only guessed.
  if (good < UNCLEAR * all) for (const w of words) for (const h of w.holds) h.verdict = 'ok';

  return {
    words,
    breaths: parts.map((p) => ({ from: p.from, to: p.to, t0: p.t.on[0], t1: p.t.end })),
    extra: extras(post, parts),
    pace: whole,
    fit: all ? Math.min(good / all, about ? 1 : 0.4) : 0,
    seconds: db.length / 100,
  };
}

/** Sounds the model heard clearly that match nothing in the expected reading. */
function extras(post: Posterior, parts: { r: Reading; t: Timed; a: number; b: number }[]): Result['extra'] {
  const out: Result['extra'] = [];
  const heard = greedy(post).filter((g) => g.p > 0.6);
  let run: typeof heard = [], after = -1;
  const flush = () => {
    if (run.length >= 5) out.push({ after, sounds: run.map((g) => SYMBOLS[g.id]).join(''), t0: timeOf(run[0].t), t1: timeOf(run[run.length - 1].t) });
    run = [];
  };
  for (const g of heard) {
    const p = parts.find((q) => g.t >= q.a && g.t < q.b);
    let hit = false;
    if (p) {
      const S = SYMBOLS[g.id];
      for (let i = 0; i < p.t.spots.length; i++) {
        const s = p.t.spots[i];
        if (s.a > g.t + 2) break;
        if (g.t >= s.a - 2 && g.t <= s.b + 2 && (p.r.phones[i].s === S || s.best > -1)) hit = true;
        else if (g.t > s.b && i + 1 < p.t.spots.length && g.t < p.t.spots[i + 1].a && (p.r.phones[i].s === S || p.r.phones[i + 1].s === S)) hit = true;
        if (s.a <= g.t) { if (hit || !run.length) after = p.r.phones[i].w; }
      }
    }
    if (hit) flush(); else run.push(g);
  }
  flush();
  return out;
}
export type { Phone };
