// Listening that goes on. The reciter says a verse, and then the next one or the same one again, and nobody touches anything.
// Whenever a verse is over it is judged, and what follows is a new round. Each round expects the verse that is open, those around it,
// and the places to which people go: the beginning of the surah, the verse with which they began, and the last one they had reached.
// After a verse that was right the next one is open, and after one that was not they may say it again.

import type { Way } from '../tajweed/phonetize.ts';
import type { Word } from '../tajweed/text.ts';
import { V, type Posterior } from './align.ts';
import { Session, type Hear, type Live } from './live.ts';
import type { Result } from './judge.ts';
import type { Heard, Span, Visit } from './track.ts';

/** `before`: how many of the words come before the verse itself, and may be left out: the basmala. `opens`: a surah begins with it. `was`: it has been judged before, and whether all was right. */
export interface Verse { ws: Word[]; before: number; opens?: boolean; was?: boolean }
/** A verse that is over. `part`: only a part of it was said, to put something right. */
export interface Over { k: number; result: Result; audio: Float32Array; heard: Posterior; ws: Word[]; part: boolean }
/** `k`: the verse that is open, and how far the reciter is in it. `lost`: the second from which on they have been saying something else, or −1. */
export interface Step { k: number; live: Live; over: Over[]; lost: number }

/** Seconds of quiet after the last word of a verse that mean it is over; the same after a part of it that was said again; and in the middle of it. */
const ENOUGH = 0.7, AGAIN = 1.2, LULL = 3.5;
/** The reciter is at another verse once that is so much more likely than all else, and so many of its sounds were heard. After many
 *  sounds less will do, or two verses with the same words would never be told apart. And least at the end of the verse, when no more will come. */
const SURE: [lead: number, sounds: number][] = [[9, 3], [5, 10]], OVER = 2;
/** The same when much of what was said before belongs nowhere: they may be somewhere else altogether, and a word they say there is found here, too. */
const DOUBTED: [lead: number, sounds: number][] = [[9, 10]];
/** Somebody may be talking. They are reciting if so many of the last sounds belong to the words, out of so many; and another verse if so many of all its sounds do. */
const FITS = 0.6, LAST = 12, MOST = 0.7;
/** And nothing is shown before it is certain that they are: some sounds of anybody who talks nearby fit any verse. So many sounds have
 *  to fit, out of so many, and be so much more likely than all else, or else very many of them. Fewer will do when they are likelier still. */
const BEGIN = { sounds: 3, share: 0.75, lead: 6, many: 8, clear: 9, half: 0.5 };
/** So many sounds that belong nowhere, and they may be saying something else. By chance some fit anywhere: how much each of those takes away. */
const LOST = 4, CHANCE = 0.35;
/** Nobody is held to what they said so many steps of 10 ms ago, as long as none of it belonged here. */
const LONG = 4000;
/** What it costs to begin with a verse, or anywhere else in it: the one that is open, for the first time and later, the next one, the one before, a place to go back to, the same at the end of a surah, and what is said before any. */
const COST = { skip: -7, each: -1.2, inside: -4, fresh: -3, wrong: -2, after: -14, back: -6, behind: -12, home: -7, over: -2, free: -4 };
/** The number of what is said before any recitation. */
const FREE = -1;
/** Steps of 10 ms that are kept when nobody says anything. */
const TAIL = 80;
/** What was heard before is followed in strides of so many rows, or a whole verse would be passed over. */
const STRIDE = 25;

const sameWords = (f: Word[], v: Verse) => f.length === v.ws.length - v.before && f.every((w, i) => w.text === v.ws[v.before + i].text);
const nothing = (x: Live): Live => ({ ...x, word: -1, sound: [0, 1], said: [], holds: [], finished: false });

export class Rounds {
  private s: Session;
  private list: Verse[];
  private free: Word[][];
  private hear: Hear;
  private way: Way;
  /** Paces of the last verses. */
  private paces: number[];
  /** The open verse, and where it and its neighbours are among the words of this round. */
  private k = 0;
  /** The verse with which they began, and the last one that was open. Who went back may go on from there. */
  private start = 0;
  private far = 0;
  private spans: { k: number; a: number; w0: number; b: number }[] = [];
  /** What came of the verses that were said: whether all was right. */
  private done = new Map<number, boolean>();
  /** The verse that was right just now. Who says it once more is practising it, and stays. */
  private good = -1;
  /** Something of the open verse has been said in this round. */
  private begun = false;
  /** The round begins with the last word of the verse before: both were said in one breath. */
  private tied = false;
  /** Samples taken in, and up to where somebody recited. */
  private n = 0;
  private heardAt = 0;

  /** `k`: the verse that is open. `free`: what may be said before any of them, and is no part of it. */
  constructor(list: Verse[], k: number, hear: Hear, way: Way, pace?: number, free: Word[][] = []) {
    this.know(list); this.list = list; this.k = this.start = k; this.hear = hear; this.free = free; this.way = way; this.paces = pace ? [pace] : [];
    const { ws, span } = this.window(false);
    this.s = new Session(ws, hear, way, pace, undefined, span);
  }

  /** Seconds of sound taken in. */
  get seconds() { return this.n / 16000; }
  /** How much of what was heard since then fits the words where the reciter was expected, from 0 to 1. */
  fits(since: number) { const h = this.s.heard(Math.min(this.rowOf(since), this.s.track.path.length)); return h.length ? h.filter((x) => x.ok).length / h.length : 0; }
  /** Seconds since somebody recited. */
  get silence() { return (this.n - this.heardAt) / 16000; }
  /** Nobody has begun with the open verse. */
  get idle() { return !this.begun; }
  private know(list: Verse[]) { this.done = new Map(list.flatMap((v, k) => (v.was === undefined ? [] : [[k, v.was] as const]))); }
  /** Verses that follow the last one of the list. */
  more(list: Verse[]) { this.list.push(...list); }
  get left() { return this.list.length - 1 - this.k; }

  push(x: Float32Array) { this.n += x.length; this.s.push(x); }
  due(): boolean {
    if (this.begun || !this.s.still) return this.s.due();
    if (this.s.frames > 2 * TAIL) this.fresh(this.s.frames - TAIL);
    return false;
  }

  private get pace() { const p = this.paces.slice(-5); return p.length ? p.reduce((a, x) => a + x) / p.length : undefined; }
  /** The words of the open verse, of its neighbours, and of the places to go back to. `joined`: the last word of the verse before belongs to the breath that goes on. */
  private window(joined: boolean): { ws: Word[]; span: Span } {
    const ws: Word[] = [], starts: number[] = [], ends: number[] = [], { k, done } = this, was = done.get(k);
    this.spans = [];
    let home = k;
    while (home > 0 && !this.list[home].opens) home--;
    this.far = Math.max(this.far, k);
    // The next one opens by itself, so the verse before the last one that was said is two before the open one.
    const near = [...new Set([home, this.start, k - 2, k - 1, k, k + 1, this.far])].sort((x, y) => x - y).filter((j) => this.list[j] && !(j < k - 1 && joined));
    if (!joined) for (const f of this.free) {
      // In al-Fātiḥah the basmala is a verse: who says it again there has gone back.
      if (near.some((j) => sameWords(f, this.list[j]))) continue;
      const a = ws.length;
      f.forEach((w, i) => { ws.push(w); starts.push(i ? COST.after : COST.free); });
      this.spans.push({ k: FREE, a, w0: a, b: ws.length });
      ends.push(ws.length - 1);
    }
    const over = was !== undefined && (this.list[k + 1]?.opens ?? true);
    for (const j of near) {
      const v = this.list[j], a = ws.length;
      v.ws.forEach((w, i) => {
        const head = i === 0 || i === v.before;
        ws.push(w);
        starts.push(j < k - 1 || j > k + 1 || (over && j === home && j < k) ? (head ? (over && j === home ? COST.over : COST.home) : COST.after)
          : j < k ? (joined && i === v.ws.length - 1 ? 0 : head ? COST.back : COST.behind)
          : j > k ? (!head ? COST.after : was === undefined ? COST.fresh : was ? 0 : COST.wrong)
            : head ? (was ? -1 : 0) : was === undefined ? COST.skip + (i - v.before) * COST.each : COST.inside);
      });
      this.spans.push({ k: j, a, w0: a + v.before, b: ws.length });
      ends.push(ws.length - 1);
    }
    return { ws, span: { first: this.own.a, starts, ends } };
  }
  private get own() { return this.spans.find((x) => x.k === this.k)!; }
  /** A new round begins with what is heard from frame `t` on. */
  private fresh(t: number, joined = false) {
    const { ws, span } = this.window(joined);
    this.s = this.s.split(Math.max(2, t), ws, span, this.pace); // it always goes forward, or it could go on for ever
    this.begun = false; this.tied = joined;
  }

  /** What was being said does not count: something is played now. */
  again() { this.fresh(this.s.frames - 20); }
  /** Another verse is about to be opened. If the one that is open has been said to its end, it is judged. `from`: what they have said since that second is something else. */
  leaves(from = -1): Over[] {
    const over: Over[] = [], { w0, b } = this.own, end = from < 0 ? Infinity : this.rowOf(from), mine = this.mine(w0, b).filter((v) => v.a < end);
    if (this.begun && mine.some((v) => v.w === b - 1 && v.got >= v.of - 2)) this.close(mine, from < 0 ? this.s.frames : this.s.gap(mine[mine.length - 1].b, end), over, from >= 0);
    return over;
  }
  /** Another verse is open. `from`: they are reciting it, and since that second. */
  move(list: Verse[], k: number, from = -1): Over[] {
    const over: Over[] = [];
    this.know(list);
    this.list = list; this.k = this.start = this.far = k; this.good = -1;
    this.fresh(from < 0 ? this.s.frames - 20 : this.s.onset(this.rowOf(from)));
    if (from >= 0) this.catchUp(over);
    return over;
  }
  /** Seconds that had passed when this round began, and the row of the posterior that belongs to a second. */
  private get began() { return this.seconds - this.s.seconds; }
  rowOf(t: number) { return Math.max(0, Math.round((t - this.began + 0.4) * 50)); }
  private mine(a: number, b: number) { return this.s.track.visits.filter((v) => v.w >= a && v.w < b); }

  /** Where the reciter is: the verse, since when, and whether that is certain. */
  private where(): { k: number; from: number; sure: boolean; fits: boolean; begins: boolean; sounds: number } | null {
    const { visits, at } = this.s.track;
    if (!at) return null;
    const x = this.spans.find((y) => at.w >= y.a && at.w < y.b)!;
    let i = visits.length - 1;
    if (x.k === FREE || (this.tied && !i && x.k < this.k)) return null;
    while (i > 0 && visits[i - 1].w >= x.a && visits[i - 1].w < x.b) i--;
    const all = this.s.heard(0), last = all.filter((h) => h.a >= visits[0].a && h.w >= 0).slice(-LAST), ok = last.filter((h) => h.ok).length, enough = this.astray(all) < 0 ? SURE : DOUBTED;
    const since = all.filter((h) => h.a >= visits[i].a), sounds = since.filter((h) => h.ok).length, lead = this.s.lead(x.a, x.b), over = at.w === x.b - 1 && at.done && this.s.settled && this.s.quiet > ENOUGH;
    return { k: x.k, from: i, sounds, begins: (sounds >= BEGIN.sounds && sounds >= BEGIN.share * since.length && (lead >= BEGIN.lead || sounds >= BEGIN.many)) || (sounds > 0 && sounds >= BEGIN.half * since.length && lead >= BEGIN.clear), fits: ok >= FITS * last.length, sure: sounds >= MOST * since.length && (enough.some(([y, n]) => lead >= y && sounds >= n) || (over && lead >= OVER)) };
  }

  /** Whether they are saying the open verse. */
  private here(at: ReturnType<Rounds['where']>) { return !!at && this.s.voiced && at.k === this.k && at.fits && (this.begun ? at.sounds > 0 : at.begins); }
  /** The row from which on the reciter may have been saying something else, or −1. */
  private astray(heard: Heard[]): number {
    let sum = 0, most = 0, from = -1;
    for (let i = heard.length - 1; i >= 0; i--) { sum += heard[i].ok ? -CHANCE : 1; if (sum > most) { most = sum; from = heard[i].a; } }
    return most >= LOST ? from : -1;
  }

  /** What was heard and has not been followed yet: verse after verse, up to now. */
  private catchUp(over: Over[]) {
    for (let more = true; more;) {
      more = this.s.follow(STRIDE);
      this.s.state();
      if (this.moved(over)) more = true;
      else if (this.here(this.where())) this.begun = true;
    }
  }
  /** Turns to the verse where the reciter is, if that is certain. */
  private moved(over: Over[]): boolean {
    const at = this.where();
    if (!at || !at.fits || !at.sure || at.k === this.k) return false;
    this.leave(at.k, at.from, over);
    return true;
  }

  /** Listens to what has come in, and says where the reciter is. */
  async listen(): Promise<Step> {
    const over: Over[] = [], { s } = this;
    let live = await s.listen();
    if (s !== this.s) return { k: this.k, live: nothing(live), over, lost: -1 }; // the reader has turned to another verse meanwhile
    // A verse is only judged after it has been heard in one go.
    const next = this.where(), ends = this.mine(this.own.w0, this.own.b).pop();
    if (this.begun && ends && ((next?.fits && next.sure && next.k !== this.k) || (ends.w === this.own.b - 1 && ends.got >= ends.of - 2 && this.astray(s.heard(0)) >= ends.b)) && await s.certain(ends.b)) {
      if (s !== this.s) return { k: this.k, live: nothing(live), over, lost: -1 };
      live = s.state();
    }
    if (this.moved(over)) { this.catchUp(over); live = this.s.state(); }
    const { w0, b } = this.own, known = this.done.has(this.k), here = this.here(this.where());
    if (here) { this.begun = true; this.heardAt = this.n; }
    const mine = this.mine(w0, b), quiet = this.s.settled ? this.s.quiet : 0, lost = this.astray(this.s.heard(0)), last = mine[mine.length - 1] as Visit | undefined;
    if (this.begun && last && quiet > (live.finished && here ? ENOUGH : known ? AGAIN : LULL)) {
      const again = this.good === this.k, next = this.list[this.k + 1];
      this.close(mine, this.s.frames, over);
      if (this.good === this.k && !again && next && !next.opens) this.k++;
      this.fresh(this.s.frames - 30);
      return { k: this.k, live: nothing(live), over, lost: -1 };
    }
    // All of it was said, and something else since.
    if (this.begun && last?.w === b - 1 && last.got >= last.of - 2 && lost >= last.b) {
      const t = this.s.gap(last.b, lost);
      this.close(mine.filter((v) => v.a < lost), t, over, true);
      this.fresh(t);
      return { k: this.k, live: nothing(live), over, lost: -1 };
    }
    // Somebody spoke, and it was no part of any verse here.
    if (!this.begun && live.voiced && (quiet > LULL || this.s.frames > LONG)) this.fresh(this.s.frames - (quiet > LULL ? TAIL : LONG / 2));
    return { k: this.k, over, lost: lost < 0 ? -1 : this.began + lost / 50 - 0.4, live: this.begun ? this.shown(live, w0, b, here && live.word >= w0 && live.word < b) : nothing(live) };
  }
  /** All that was heard in this round. */
  posterior() { return this.s.posterior(); }

  /** What is known about the words [a, b) of the open verse, counted from its first word. */
  private shown(x: Live, a: number, b: number, here: boolean): Live {
    const mine = (w: number) => w >= a && w < b, begun = this.began;
    return { ...x, now: x.now + begun, word: here ? x.word - a : -1, finished: here && x.finished, said: x.said.filter(mine).map((w) => w - a), holds: x.holds.filter((h) => mine(h.w)).map((h) => ({ ...h, w: h.w - a, t0: h.t0 + begun })) };
  }

  /** The reciter has gone on to verse `k`, with visit number `i`. */
  private leave(k: number, i: number, over: Over[]) {
    const { visits } = this.s.track, { w0, b } = this.own, joined = i > 0 && !visits[i].opens;
    const mine = visits.slice(0, i).filter((v) => v.w >= w0 && v.w < b), t = this.s.gap(i ? visits[i - 1].a : -1, visits[i].a);
    // Whoever has only begun with a verse, and turned to another, is not told what was missing.
    const said = new Set(mine.map((v) => v.w));
    if (this.begun && (k > this.k ? said.size * 2 >= b - w0 : said.has(b - 1))) this.close(mine, t, over, true);
    this.k = k;
    this.fresh(joined ? this.s.gap(i > 1 ? visits[i - 2].a : -1, visits[i - 1].a) : t, joined);
  }

  /** Judges the open verse. `gone`: the reciter is already saying another, so what is missing was left out. */
  private close(mine: Visit[], t: number, over: Over[], gone = false) {
    const { w0, b } = this.own, { result, audio } = this.s.judge(w0, b, this.s.track.visits.filter((v) => v.a <= mine[mine.length - 1].a || !gone), t);
    if (gone) for (const w of result.words) if (w.status === 'unsaid') w.status = 'missed';
    const ok = result.words.filter((w) => w.status === 'ok'), said = result.words.filter((w) => w.times > 0).length, first = result.words[0].times > 0;
    const part = this.done.has(this.k) && !(first && said * 5 >= result.words.length * 3);
    if (result.fit > 0.5 && ok.length > 2) this.paces.push(result.pace);
    const right = !part && ok.length === result.words.length && !result.extra.some((e) => e.after >= 0 && e.after < result.words.length - 1) && ok.every((w) => !w.letters.length && w.holds.every((h) => h.verdict === 'ok'));
    if (result.fit >= 0.45) { this.done.set(this.k, right); this.good = right ? this.k : -1; }
    const { lp, T } = this.s.posterior(), n = Math.min(T, (t + 40) >> 1);
    over.push({ k: this.k, result, audio, heard: { lp: lp.slice(0, n * V), T: n }, ws: this.list[this.k].ws.slice(this.list[this.k].before), part });
  }

  /** The microphone is closed: judges what was said of the open verse, if anything. */
  async finish(onStep?: (share: number) => void): Promise<Over[]> {
    const over: Over[] = [];
    await this.s.complete(onStep);
    this.s.state(true);
    if (this.moved(over)) this.catchUp(over);
    const { w0, b } = this.own, mine = this.mine(w0, b);
    if (mine.length && (this.begun || this.here(this.where()))) this.close(mine, this.s.frames, over);
    return over;
  }
}
