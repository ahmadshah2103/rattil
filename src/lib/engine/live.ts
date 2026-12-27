// One listening session: takes audio in, follows the reciter while they recite, then judges the whole.
// The model is passed in, so the same code runs in the app's worker and in the tests.

import { read, DEFAULT_WAY, type Phone, type Reading, type Rule, type Way } from '../tajweed/phonetize.ts';
import type { Word } from '../tajweed/text.ts';
import { timeOf, V, type Posterior, type Spot } from './align.ts';
import { counts, holdTimes, levels, loudness, natural, paceOf, paceVotes, RATE, silent, soundEnd, timeBreath, type Timed, type Vote } from './measure.ts';
import { MelStream, PAD } from './mel.ts';
import { breathsOf, Tracker, type Span, type Track, type Visit } from './track.ts';
import { LATELY, Mind, type Plan, type Said, type Slip } from './mind.ts';
import { verdict, type LetterResult, type Result } from './judge.ts';
import { against, INNER, keepInner, question, since, type Decide } from './decide.ts';
import { Reciter } from './reciter.ts';
import { Ahead } from './ahead.ts';

/** `inner`: what the model has made of the sound inside, for the second one (`decide.ts`). */
export interface Hearing { lp: Float32Array; T: number; inner?: Float32Array }
export type Hear = (mel: MelStream, a: number, b: number) => Promise<Hearing>;

export interface LiveHold { w: number; c: number; rule: Rule; kind: 'madd' | 'nasal'; target: number; counts: number; /** Still being held: when it began. */ open: boolean; t0: number }
export interface Live {
  /** Seconds of audio taken in. */
  now: number;
  /** Word being said, and whether it is complete. -1: not started. */
  word: number;
  /** Which of the word's sounds that is, out of how many. */
  sound: [number, number];
  /** Words said so far. */
  said: number[];
  holds: LiveHold[];
  pace: number;
  /** Seconds since the last voice. */
  quiet: number;
  voiced: boolean;
  finished: boolean;
  /** By heart: words that were left out or came out as something else, in the order they were noticed. `said` then only has words that are certain. */
  slips?: Slip[];
  /** By heart: nothing has been said yet, or a surah has just ended. They may go on anywhere. */
  anywhere?: boolean;
  /** By heart: the word said last that is certain. `word` may be a guess. */
  place?: number;
  /** By heart: since when they have been somewhere else, in seconds. */
  away?: number;
  /** By heart: the first word of a surah that has only just begun. They may be in another one. */
  begins?: number;
}

/** By heart: a verse that is over, or what was said of it. `from`: its first word in the list. Nobody is told while they recite. */
export interface Aside { from: number; result: Result }

// All in mel frames of 10 ms.
/** The start of a window is not trusted: what came before it is missing there. */
const SETTLE = 80;
/** How far back to listen while the voice goes on. Enough to tell a sound by its surroundings, and quick. */
const SHORT = 240;
/** When looking for the verse, there is time to listen further back. */
const LONG = 600;
/** After this much quiet, everything since the last pause is heard once more in one go. */
const REST = 30;
/** After this much, that stretch is done with. In a shorter one, the letter may still be on the lips. */
const PAUSE = 50;
/** The longest stretch heard in one go, and how much of its neighbour is heard again to go by. */
const PIECE = 2600, SIDE = 200;
/** By how many decibels the voice has to stand out from the room. */
const CLEAR = 15;
/** And by how many everything that is more than the room itself does. */
const STIR = 8;
/** Where it does not, the voice has stopped once the model makes out no sound for this long. In a long hold it still does, every second or so. */
const NOTHING = 250;
/** By heart, somebody may go on for an hour. So many seconds of the recording are kept, and after that none. */
export const RECORD = 180;
/** By heart, a whole verse is left out at times. So many words ahead, the reciter is still found. */
const VERSE = 40;
/** By heart, a verse is over so many seconds after its last word. And so many rows before it are looked at with it. */
const OVER = 1, LEAD = 40;
/** Seconds of silence between two words after which somebody has stopped. */
const STOPPED = 0.25;
/** By heart, so many rows are kept of what the model has made of the sound inside. */
const KEEP = 6000;
/** By so many rows, the beginning of a word may still move. */
const MOVES = 10;

/** How often each loudness occurred in the last 12 seconds, by the decibel. */
class Levels {
  private bins = new Uint16Array(130); // from -110 to 20
  private ring = new Int16Array(1200).fill(-1);
  private i = 0;
  private n = 0;
  add(db: number) {
    const old = this.ring[this.i], k = Number.isNaN(db) ? -1 : Math.min(129, Math.max(0, Math.round(db) + 110));
    if (old >= 0) { this.bins[old]--; this.n--; }
    if (k >= 0) { this.bins[k]++; this.n++; }
    this.ring[this.i] = k;
    this.i = (this.i + 1) % this.ring.length;
  }
  copy() { const c = new Levels(); c.bins.set(this.bins); c.ring.set(this.ring); c.i = this.i; c.n = this.n; return c; }
  /** The loudness that this share of the time stayed at or below. */
  at(share: number) {
    const want = Math.max(1, share * this.n);
    for (let k = 0, c = 0; k < 130; k++) if ((c += this.bins[k]) >= want) return k - 110;
    return 20;
  }
}

/** Tells voice from room noise. A long hold may be much softer than the words around it, and it is voice all the same. */
class Voice {
  last = -1;
  first = -1;
  /** The steps at which it set in after a pause. */
  readonly sets: number[] = [];
  /** The room is soft enough, and has been heard for long enough, to tell the voice from it by loudness alone. */
  clear = false;
  private loud = new Levels();
  /** Averages over 100 ms. The lowest of them, in the closures and pauses, are the room. */
  private low = new Levels();
  private recent = new Float32Array(10);
  /** Steps since the microphone gave any sound at all: many begin with a moment of nothing. */
  private awake = 0;
  private i = 0;
  /** The last step that was louder than the room. That is told only where the room has been listened to before. */
  private stir = -1;
  private knows = false;
  /** Another recitation in the same room. */
  heir() { const v = new Voice(); v.loud = this.loud.copy(); v.low = this.low.copy(); v.awake = this.awake; v.stir = -1e4; v.knows = true; return v; }
  /** Nobody has said anything for so many steps. */
  still(steps: number) { return this.knows && this.i - this.stir > steps; }
  push(db: Float32Array) {
    for (const d of db) {
      this.recent[this.i % 10] = 10 ** (d / 10);
      this.awake = d < -85 ? 0 : this.awake + 1;
      this.loud.add(d);
      this.low.add(this.awake > 20 ? 10 * Math.log10(this.recent.reduce((a, x) => a + x) / 10) : NaN);
      const top = this.loud.at(0.95), room = this.low.at(0.02);
      this.clear = top - room >= CLEAR;
      if (d > room + STIR) this.stir = this.i;
      if (top - room > 10 && d > Math.max(room + 6, Math.min(room + 0.4 * (top - room), top - 25)) && d > -62) { if (this.first < 0 || this.i - this.last > REST) this.sets.push(this.i); this.last = this.i; if (this.first < 0) this.first = this.i; }
      this.i++;
    }
  }
}

/** The more, the more is taken for a recitation. By heart, noise uncovers little anyway, and a faint word must not count as forgotten. */
const EASE = { recite: 1, heart: 2.5 };

export class Session {
  ws: Word[];
  /** Where the reciter has been, as far as that was looked at. */
  track: Track = { visits: [], path: new Uint32Array(0), at: null };
  private hear: Hear;
  private way: Way;
  private mel = new MelStream();
  private pcm = new Float32Array(RATE * 8);
  private n = 0;
  /** Samples at the start that are not kept any more. */
  private lost = 0;
  private lp = new Float32Array(V * 512);
  /** By heart with a second model: what the first has made of the sound inside, from row `innerFrom` on. */
  private decide: Decide | undefined;
  private inner = new Int8Array(0);
  private innerFrom = 0;
  /** The last breaths, as `state` has found them. */
  private breaths: Said[] = [];
  private T = 0;
  private reciter = new Reciter();
  private ahead = new Ahead();
  /** The sound after which others were on their way the last time. */
  private went = '';
  private tracker: Tracker | null;
  private mind: Mind | null;
  private db = new Float32Array(1024);
  private dbs = 0;
  private voice = new Voice();
  private prior: number | undefined;
  private span: Span | undefined;
  private heardTo = 0;
  /** Up to here, everything has been heard in one go since the last pause. */
  private whole = 0;
  /** Up to here, nothing changes any more. */
  private sure = 0;
  /** What was shown last, and whether it has just been called into question. */
  private shown: Live | null = null;
  private wavers = false;
  /** Milliseconds the last short window took. */
  private took = 0;

  /** With a `plan`, the words are minded: the recitation is by heart. */
  constructor(ws: Word[] | null, hear: Hear, way: Way = DEFAULT_WAY, prior?: number, plan?: Plan, span?: Span, decide?: Decide) {
    this.ws = ws ?? [];
    this.mind = plan ? new Mind(this.ws, plan) : null;
    this.decide = plan && decide;
    this.hear = hear; this.way = way; this.prior = prior; this.span = span;
    this.tracker = ws ? new Tracker(ws, way, plan ? VERSE : span && ws.length, plan?.first ?? span?.first, 0, span) : null;
  }

  /** What is heard from mel frame `t` on belongs to another recitation, of other words. The room is the same, and nothing is listened to twice. It has yet to `follow`. */
  split(t: number, ws: Word[], span: Span, prior = this.prior): Session {
    const a = Math.min(this.mel.frames, Math.max(0, t)) & ~1, s = new Session(ws, this.hear, this.way, prior, undefined, span), rows = this.T - a / 2;
    s.voice = this.voice.heir();
    s.push(this.pcm.slice(a * 160 - this.lost, this.n - this.lost));
    s.took = this.took;
    if (rows <= PAD / 2) return s;
    s.put(0, this.lp.subarray((a / 2) * V, this.T * V), 0, rows);
    s.reciter = this.reciter.split(a / 2); s.ahead = this.ahead.split(a / 2);
    // What came before is not part of it.
    for (let r = 0; r < PAD / 2; r++) { s.lp.fill(Math.log(1e-7), r * V, (r + 1) * V); s.lp[r * V] = 0; }
    s.heardTo = Math.max(0, this.heardTo - a); s.whole = Math.max(0, this.whole - a); s.sure = Math.max(0, this.sure - a);
    return s;
  }
  /** Follows the words through so many more rows of what has been heard. Whether there is more to follow. */
  follow(rows: number): boolean { const t = this.tracker!; t.feed(this.posterior(), Math.min(this.T, t.length + rows)); return t.length < this.T; }
  /** The quietest moment before row `b`, but after the last sound that comes before it, and after row `a`. As a mel frame. */
  gap(a: number, b: number): number {
    const end = 2 * b - PAD;
    if (a < 0) return Math.max(0, end - 30);
    let t = b - 1, best = end, least = Infinity;
    while (t > a && this.lp[t * V] > Math.log(0.5)) t--;
    for (let i = Math.max(0, 2 * t - PAD + 4); i <= end; i += 2) {
      let s = 0;
      for (let j = i - 2; j <= i + 2; j++) s += this.db[Math.min(this.dbs - 1, Math.max(0, j))];
      if (s < least) { least = s; best = i; }
    }
    return Math.max(0, best);
  }
  /** The mel frame at which the voice had set in that is heard in row `t`, if that is not long ago. */
  onset(t: number): number { const f = 2 * t - PAD, x = this.voice.sets.filter((y) => y <= f + 10).pop() ?? 0; return f - x > LONG ? Math.max(0, f - 30) : Math.max(0, x - 25); }

  /** Where each word was said, in samples. `share`: how much of it was made out. */
  get spoken() { const at = (row: number) => Math.max(0, 2 * row - PAD) * 160; return this.track.visits.map(({ w, a, b, got, of }) => ({ w, from: at(a), to: at(b), share: Math.round((100 * Math.min(got, of)) / of) / 100 })); }
  /** By heart: the sample from which on the reciter was somewhere else, the last time they were. */
  get left() { return Math.max(0, 2 * this.away - PAD) * 160; }

  /** By heart: the frame from which on the reciter has been somewhere else, or −1. */
  get astray() { return this.mind?.astray ?? -1; }
  /** The same, the last time they were. */
  private away = 0;
  /** Up to this row, verses that were said by heart have been judged. */
  private judged = 0;

  /** By heart: it was another place. What has been heard since they left the last one is held against these words. */
  expect(ws: Word[], plan: Plan) {
    this.ws = ws;
    this.mind = new Mind(ws, plan, this.away);
    this.tracker = new Tracker(ws, this.way, VERSE, plan.first, this.away);
    this.tracker.feed(this.posterior(), this.T);
    this.shown = null; this.wavers = false; this.judged = this.away;
  }

  get seconds() { return this.n / RATE; }
  /** Steps of 10 ms taken in. */
  get frames() { return this.mel.frames; }
  /** Nobody is saying anything, so there is nothing to listen to. */
  get still() { return this.voice.still(SHORT); }
  /** Somebody has raised their voice, as far as it can be told from the room. */
  get voiced() { return this.voice.first >= 0 || !this.voice.clear; }
  /** Seconds since the last voice. */
  get quiet() { const last = this.last; return last < 0 ? this.seconds : Math.max(0, this.seconds - last / 100); }
  /** The voice has paused, and all of it has been heard in one go: nothing is left to listen to. */
  get settled() { return this.whole > 0 && this.last < this.whole; }
  /** The frame with the last voice. */
  private get last() {
    if (this.voice.last < 0) return -1;
    let t = this.T - 1;
    while (t >= 0 && this.lp[t * V] > Math.log(0.5)) t--;
    const heard = 2 * t - PAD + NOTHING;
    return this.voice.clear ? Math.min(this.voice.last, heard) : heard;
  }
  /** The recording, or nothing if it was too long to be kept. */
  audio() { return this.pcm.slice(0, this.lost ? 0 : this.n); }
  posterior(): Posterior { return { lp: this.lp, T: this.T }; }

  push(x: Float32Array) {
    if (this.mind && this.n - this.lost > RATE * (this.lost ? 8 : RECORD)) { const from = this.n - 1600; this.pcm = this.pcm.slice(from - this.lost, this.n - this.lost); this.lost = from; }
    const have = this.n - this.lost;
    if (have + x.length > this.pcm.length) { const p = new Float32Array(Math.max(this.pcm.length * 2, have + x.length)); p.set(this.pcm); this.pcm = p; }
    this.pcm.set(x, have);
    this.n += x.length;
    this.mel.push(x);
    const from = this.dbs, tail = this.pcm.subarray(Math.max(0, from * 160 - 80 - this.lost), this.n - this.lost);
    // levels() centres each 10 ms step on 20 ms of sound; feed it whole steps only
    const fresh = levels(tail).subarray(from ? 1 : 0);
    const whole = Math.max(0, Math.floor(this.n / 160) - 1 - from);
    const take = fresh.subarray(0, whole);
    if (from + take.length > this.db.length) { const d = new Float32Array(Math.max(this.db.length * 2, from + take.length)); d.set(this.db); this.db = d; }
    this.db.set(take, from);
    this.dbs += take.length;
    this.voice.push(take);
  }

  private put(at: number, lp: Float32Array, from: number, to: number) {
    const need = (at + to) * V;
    if (need > this.lp.length) { const d = new Float32Array(Math.max(this.lp.length * 2, need)); d.set(this.lp); this.lp = d; }
    this.lp.set(lp.subarray(from * V, to * V), (at + from) * V);
    this.T = at + to;
  }

  /** Of an hour, only the last minute or so is needed inside. */
  private putInner(at: number, x: Float32Array) {
    if (at - this.innerFrom > KEEP) { const from = at - KEEP / 2; this.inner = this.inner.slice((from - this.innerFrom) * INNER); this.innerFrom = from; }
    const o = (at - this.innerFrom) * INNER, need = o + x.length;
    if (need > this.inner.length) { const d = new Int8Array(Math.max(this.inner.length * 1.5, need)); d.set(this.inner); this.inner = d; }
    keepInner(x, this.inner, o);
  }
  /** Asks the second model about the words that are over. Whether it says anything new. */
  private async ask(over = false): Promise<boolean> {
    const { mind, decide } = this, post = this.posterior();
    let news = false;
    if (mind && decide) for (const b of this.breaths) {
      const parts = b.a < this.innerFrom ? [] : mind.unasked(b, this.track.visits, this.settled, over ? Infinity : this.quiet), i = parts[0]?.i ?? 0, from = since(i), n = b.phones.length;
      if (!parts.length) continue;
      const said = await decide(question(post, this.inner, b.phones, b.spots, from, n, this.innerFrom));
      if (said && mind.answer(b, parts, against(said, b.phones, i, n, from), i)) news = true;
    }
    if (mind && decide && this.breaths.length > 1) {
      const x = this.seam(this.breaths[this.breaths.length - 2], this.breaths[this.breaths.length - 1], post);
      const n = x?.phones.length ?? 0, from = since(x?.k ?? 0), said = x && await decide(question(post, this.inner, x.phones, x.spots, from, n, this.innerFrom));
      if (x && said && mind.join(x, against(said, x.phones, x.k, n, from))) news = true;
    }
    return news;
  }
  /**
   * Where somebody stops, the last vowel of a word is not said. So a wrong last vowel makes it seem as if they had stopped there. When there was
   * no silence, they went on: then the word is read with its vowel, and the second model is asked about that one sound, number `k`.
   */
  private seam(x: Said, y: Said, post: Posterior): { phones: Phone[]; spots: Spot[]; k: number; w: number; a: number; b: number; start: string } | null {
    const w = x.to, from = Math.max(x.phones[0].w, w - 6), n = y.phones.filter((p) => p.w <= w + 4).length;
    if (y.phones[0].w !== w + 1 || n < 4 || x.a < this.innerFrom || !this.mind!.seamed(w, x.b)) return null;
    const all = read(this.ws, { way: this.way, breaths: [[from, Math.max(w + 1, y.phones[n - 1].w)]], open: true }).phones, lead = all.findIndex((p) => p.w > w), phones = all.slice(0, lead + n), k = lead - 1;
    if (phones[k]?.kind !== 'vowel') return null;
    const first = x.phones.findIndex((p) => p.w >= from), db = this.db.subarray(0, this.dbs), t = timeBreath(post, db, phones, x.spots[first].a, Math.min(this.T, y.spots[n - 1].b + 1));
    if (!t) return null;
    // From the last sound that is said in either case up to the next word: a silence anywhere there means that they did stop.
    const both = x.phones.filter((p) => p.w === w && p.kind !== 'bounce').length;
    for (let i = Math.max(0, Math.min(phones.findIndex((p) => p.w === w) + both, lead) - 1); i < lead; i++) if (t.on[i + 1] - soundEnd(db, t.on[i], t.on[i + 1]) >= STOPPED) return null;
    // A word with a joining alif has a vowel of its own when somebody begins with it. That one must not be taken for the end of the word before.
    const own = y.phones.filter((p) => p.w === w + 1), start = own[0].s === phones[lead].s ? '' : own.find((p) => p.kind === 'vowel')?.s ?? '';
    return { phones, spots: t.spots, k, w, start, a: x.spots[x.phones.findIndex((p) => p.w === w)].a, b: x.b };
  }

  /** Is there enough new sound to listen again? A fast machine does so more often, and half of its time stays free. */
  due(step = Math.min(0.24, Math.max(0.16, this.took / 550))) {
    const fresh = this.mel.frames - this.heardTo;
    return this.mel.frames >= 30 && (fresh >= step * 100 || (fresh >= 2 && this.resting));
  }

  /** A pause has begun, and what came before it has not been heard in one go yet. */
  private get resting() { const last = this.last; return last >= this.whole && this.mel.frames - last > REST; }

  /** Listens to the last moments, or in a pause to everything since the one before, and says where the reciter is. */
  async listen(): Promise<Live> {
    const end = this.mel.frames & ~1;
    if (this.resting) await this.hearOut(end);
    else {
      const kept = this.settled ? this.whole : this.sure;
      const a = Math.max(0, end - (this.tracker ? SHORT : LONG)) & ~1, from = a ? Math.max(a + SETTLE, kept) : kept;
      if (a && from + PAD > 2 * this.T) await this.hearOut(end); // the model was busy, or still loading: something was missed
      else {
        const t0 = performance.now();
        const h = await this.hear(this.mel, a, end), { T } = h;
        this.took = performance.now() - t0;
        this.take(a, h, from, T - PAD / 2 + 2); // leave out most of the silence added after the end
      }
    }
    if (this.settled && end - this.last > PAUSE) this.seal((this.last + REST) & ~1);
    this.heardTo = end;
    const live = this.state();
    return (await this.ask()) ? this.state() : live;
  }

  /** Listens to everything from the last pause to `end` in one go: the more there is to go by, the surer each sound. */
  private async hearOut(end: number, last = false, onStep?: (share: number) => void) {
    for (let from = this.sure; from < end;) {
      const a = Math.max(0, from - SIDE), b = Math.min(end, a + PIECE), done = b >= end;
      const h = await this.hear(this.mel, a, b), { T } = h;
      this.take(a, h, from, !done ? T - (PAD + SIDE) / 2 : last ? T : T - PAD / 2 + 2);
      onStep?.(b / end);
      from = done ? end : b - SIDE;
      if (!done) this.seal(from);
    }
    this.whole = end;
  }

  /** Up to this row, sounds are about to be judged. Where no pause was found, as in noise, they have only been heard in short pieces so far. Whether there is news. */
  async certain(row: number): Promise<boolean> {
    if (this.whole >= Math.min(this.heardTo, 2 * row - PAD)) return false;
    await this.hearOut(this.heardTo);
    return true;
  }

  private seal(frame: number) {
    if (frame <= this.sure) return;
    this.sure = frame;
    if (this.mind) this.mel.drop(frame - SHORT - SIDE);
    this.tracker?.settle((PAD + frame) / 2);
  }

  /** Keeps what was heard in the window that began at frame `a`, from frame `from` to row `to`, and follows the words again from there. */
  private take(a: number, { lp, inner }: Hearing, from: number, to: number) {
    const row = from ? (PAD + from - a) / 2 : 0;
    if (row >= to) return;
    this.put(a / 2, lp, row, to);
    if (inner) {
      const x = inner.subarray(row * INNER, to * INNER);
      this.reciter.take(a / 2 + row, x); this.reciter.hush(this.lp, a / 2 + row, this.T, this.mind ? EASE.heart : EASE.recite);
      this.ahead.take(a / 2 + row, x);
    }
    if (this.decide && inner) this.putInner(a / 2 + row, inner.subarray(row * INNER, to * INNER));
    this.tracker?.rewind(a / 2 + row);
    this.tracker?.feed(this.posterior(), this.T);
  }

  /** `over`: nothing more will be said. */
  state(over = false): Live {
    this.breaths = [];
    const now = this.seconds;
    const base: Live = {
      now, word: -1, sound: [0, 1], said: [], holds: [], pace: this.prior ?? 0.22, voiced: this.voice.first >= 0,
      quiet: this.quiet, finished: false,
    };
    if (!this.tracker) return base;
    const track = this.track = this.tracker.trace(), { visits, at } = track;
    if (!at) return base;
    if (this.mind) { base.slips = this.mind.slips; base.anywhere = this.mind.anywhere; }
    // One word back: often a guess that the next moment corrects. Whoever does repeat a word is followed a moment later.
    if (this.shown && at.w === this.shown.word - 1 && !this.wavers) { this.wavers = true; return { ...this.shown, now, quiet: base.quiet, voiced: base.voiced }; }
    this.wavers = false;
    const loss = (v: Visit) => this.tracker!.loss(post, track.path, v.a, v.b);
    const bs = breathsOf(visits), post = this.posterior(), db = this.db.subarray(0, this.dbs);
    base.word = at.w;
    base.sound = [at.k, at.of];
    // Once the voice has stopped, a closing letter that is still missing was too soft to hear: the word is over all the same.
    const closed = this.settled && at.of - 1 - at.k <= 2, ends = (w: number) => (this.span ? this.span.ends.includes(w) : w === this.ws.length - 1);
    base.finished = ends(at.w) && (at.done || closed);
    base.said = [...new Set(visits.filter((v, i) => i < visits.length - 1 || v.got >= v.of || closed).map((v) => v.w))];

    const votes: Vote[] = [];
    const found: { w: number; c: number; rule: Rule; target: number; kind: 'madd' | 'nasal'; short: boolean; secs: number; open: boolean; t0: number }[] = [];
    interface Part { from: number; to: number; a: number; r: Reading; phones: Phone[]; t: Timed; cur: boolean }
    const parts: Part[] = [], loud = this.mind ? 0 : loudness(db), list = bs.slice(this.mind ? -2 : -3);
    list.forEach((b, i) => {
      const cur = i === list.length - 1, z = parts[parts.length - 1] as Part | undefined;
      // While a word is still being said, expect it to run on into the next one: that decides the length of its last hold.
      const runs = cur && !at.stopping && b.to < this.ws.length - 1 && (at.running || !ends(b.to));
      const breath = (from: number, a: number): Part | null => {
        const r = read(this.ws, { way: this.way, breaths: [[from, runs ? b.to + 1 : b.to]], open: runs }), word = r.words[b.to - from];
        let phones = r.phones;
        // Whoever goes on with a word says its first sounds otherwise than who begins with it.
        const less = from < b.from && b.from === b.to ? Math.max(0, at.of - (word.p1 - word.p0)) : 0;
        if (cur && !closed) phones = phones.slice(0, Math.max(1, Math.min(phones.length, word.p0 + Math.max(0, at.k - less) + 1)));
        const t = timeBreath(post, db, phones, a, Math.min(b.b, this.T));
        return t && { from, to: b.to, a, r, phones, t, cur };
      };
      // Two breaths with no silence between them are one: a sound between the words has only not been heard yet.
      const joined = !this.mind && z && z.to + 1 === b.from && list[i - 1].b === b.a && !list[i - 1].cut && !silent(db, z.t.on[z.t.on.length - 1], timeOf(b.a) + 0.25, loud) ? breath(z.from, z.a) : null;
      const x = joined ?? breath(b.from, b.a);
      if (!x) return;
      const { r, t } = x;
      if (this.mind) { const said = { phones: x.phones, spots: t.spots, a: b.a, b: Math.min(b.b, this.T), to: b.to, now: cur }; this.breaths.push(said); this.mind.weigh(post, said, visits, loss, this.settled, over ? Infinity : base.quiet); return; } // by heart, the holds do not matter
      if (cur && !closed && !this.settled) {
        // The next sounds may be on their way already.
        const k = x.phones.length - 1, id = `${x.phones[k].w}/${k - r.words[x.phones[k].w - x.from].p0}`, on = this.ahead.look(r.phones, k, t.spots[k].a, this.T, this.went === id).map(timeOf);
        this.went = on.length ? id : '';
        if (on.length) {
          x.phones = r.phones.slice(0, k + 1 + on.length);
          t.on.push(...on);
          const last = on[on.length - 1], p = x.phones[x.phones.length - 1], w = r.words[p.w - x.from];
          t.end = Math.max(last + 0.04, soundEnd(db, last, db.length / 100)); t.going = db.length / 100 - t.end < 0.12;
          for (let y = base.word; y < p.w; y++) base.said.push(y);
          base.word = p.w; base.sound = [x.phones.length - 1 - w.p0, w.p1 - w.p0];
        }
      }
      if (joined) parts.pop();
      parts.push(x);
    });
    for (const { r, phones, t, cur } of parts) {
      const cutR = { ...r, phones, holds: r.holds.filter((h) => h.p0 < phones.length) };
      const held = holdTimes({ ...cutR, holds: cutR.holds.map((h) => ({ ...h, p1: Math.min(h.p1, phones.length) })) }, t, db);
      const doneHolds = cutR.holds.filter((h) => h.p1 < phones.length);
      votes.push(...paceVotes({ ...cutR, holds: doneHolds }, t, held));
      cutR.holds.forEach((h, j) => {
        const open = cur && t.going && h.p1 >= phones.length;
        found.push({ w: h.w, c: h.c, rule: h.rule, target: h.target, kind: h.kind, short: natural(h) && !(held[j].stop && !open), secs: held[j].secs, open, t0: t.on[h.p0] });
      });
    }
    if (this.mind) {
      this.mind.look(track, this.tracker.heard(post, track.path, visits.length > 2 * LATELY ? visits[visits.length - 2 * LATELY].a : 0), loss, this.settled, (w) => this.tracker!.lead(w, w + 1));
      base.slips = this.mind.slips.map((x) => ({ ...x }));
      base.said = [...this.mind.said];
      base.anywhere = this.mind.anywhere; base.place = this.mind.place;
      if (this.mind.begins >= 0) base.begins = this.mind.begins;
      if (this.mind.astray >= 0) { this.away = this.mind.astray; base.away = this.away / 50; }
    }
    if (votes.length || this.prior) base.pace = paceOf(votes, this.prior);
    base.holds = found.map((h) => ({ w: h.w, c: h.c, rule: h.rule, kind: h.kind, target: h.target, open: h.open, t0: h.t0, counts: counts(h.kind, h.secs, base.pace, h.short) }));
    return (this.shown = base);
  }

  /** The recording is over: hears out what is left, if anything. In most cases the pause at the end was enough for that. */
  async complete(onStep?: (share: number) => void): Promise<void> {
    this.mel.push(new Float32Array(400));
    const end = Math.floor(this.n / 160) & ~1;
    if (!this.settled || this.stray()) await this.hearOut(end, true, onStep);
  }

  /** The sounds that were heard clearly from frame `from` on, and whether they belong where the reciter seems to be. */
  heard(from: number) { return this.tracker ? this.tracker.heard(this.posterior(), this.track.path, from) : []; }
  /** How much more likely it is that the reciter is at one of the words [a, b) than anywhere else. */
  lead(a: number, b: number) { return this.tracker?.lead(a, b) ?? 0; }

  /** The words [a, b) as they were said in these visits, judged. Nothing after mel frame `to` belongs to them. Moments are given from the start of the sound that comes with it. */
  judge(a: number, b: number, visits: Visit[], to = this.mel.frames): { result: Result; audio: Float32Array } {
    const { result, t0, t1 } = this.held(a, b, visits, to, 0);
    return { result, audio: t1 > t0 ? this.pcm.slice(Math.round(t0 * RATE) - this.lost, Math.min(Math.min(to * 160, this.n), Math.round(t1 * RATE)) - this.lost) : new Float32Array(0) };
  }

  /**
   * By heart: judges the verses that are over and were not judged yet. One is over when the next has begun, and all of it has been heard in
   * one go; the last one when it has been said to its end, or with the recitation (`over`).
   */
  asides(over = false): Aside[] {
    const { mind, track: { visits } } = this, out: Aside[] = [], whole = over ? Infinity : (PAD + this.whole) >> 1;
    if (!mind) return out;
    // Where a word begins may still move a little when more is heard, and where the last one ends by far.
    for (let i = visits.findIndex((v) => v.a + Math.min(MOVES, (v.b - v.a) / 2) >= this.judged); i >= 0 && i < visits.length;) {
      const verse = mind.verse(visits[i].w);
      let j = i + 1;
      while (j < visits.length && mind.verse(visits[j].w) === verse) j++;
      const last = visits[j - 1], next = visits[j] as Visit | undefined, joined = !!next && !next.opens && next.w === last.w + 1;
      if (!over && (next ? !((visits[j + 1] || next.got >= next.of - 1) && next.b <= whole) : !(verse && last.w === verse[1] - 1 && last.got >= last.of - 1 && this.settled && this.quiet > OVER))) break;
      if (verse) {
        const { result } = this.held(verse[0], verse[1], visits.slice(0, joined ? j + 1 : j), next ? 2 * (joined ? next.b : next.a) - PAD : this.mel.frames, i);
        // Words that were wrong have been noted as such.
        result.words = result.words.filter((w) => w.times > 0 && w.status === 'ok' && mind.said.has(verse[0] + w.w) && !mind.slips.some((s) => s.w === verse[0] + w.w && !s.mended));
        if (result.words.length && result.fit >= 0.45) out.push({ from: verse[0], result });
      }
      this.judged = last.b;
      i = j;
    }
    return out;
  }

  /** Judges the words [a, b), by those of the visits that come from number `since` on. `t0`, `t1`: from when to when they are heard. */
  private held(a: number, b: number, visits: Visit[], to: number, since: number): { result: Result; t0: number; t1: number } {
    const mine = visits.flatMap((v, i) => (i >= since && v.w >= a && v.w < b ? [i] : [])), i0 = mine[0], i1 = mine[mine.length - 1];
    // Said in one breath with the word before, or the one after, a word sounds different.
    const pre = i0 > 0 && !visits[i0].opens && visits[i0].w === a && visits[i0 - 1].w === a - 1 ? 1 : 0, post = visits[i1 + 1] && !visits[i1 + 1].opens && visits[i1].w === b - 1 && visits[i1 + 1].w === b ? 1 : 0;
    // By heart, an hour may lie before it: only what belongs to these words is looked at.
    const row = since ? Math.max(0, visits[pre ? i0 - 1 : i0].a - LEAD) : 0;
    const from = a - pre, own = [...(pre ? [i0 - 1] : []), ...mine, ...(post ? [i1 + 1] : [])].map((i) => ({ ...visits[i], w: visits[i].w - from, a: visits[i].a - row, b: visits[i].b - row }));
    const db = this.db.subarray(2 * row, Math.min(this.dbs, to)), T = Math.min(this.T, (PAD + to) >> 1) - row;
    const r = verdict(this.ws.slice(from, b + post), { lp: this.lp.subarray(row * V), T }, db, own, this.way, this.prior, this.ahead, row), n = b - a;
    const words = r.words.slice(pre, pre + n), said = words.filter((w) => w.t0 >= 0);
    const t0 = Math.max(0, Math.min(...said.map((w) => w.t0)) - 0.5), t1 = Math.max(...said.map((w) => Math.max(w.t1, ...w.holds.map((h) => h.t1)))) + 0.5, at = (t: number) => (t < 0 ? t : t - t0);
    return {
      t0: said.length ? t0 + row / 50 : 0, t1: said.length ? Math.min(to / 100, t1 + row / 50) : 0,
      result: {
        ...r, seconds: said.length ? Math.min(to / 100 - row / 50, t1) - t0 : 0,
        words: words.map((w) => ({ ...w, w: w.w - pre, t0: at(w.t0), t1: at(w.t1), holds: w.holds.map((h) => ({ ...h, t0: at(h.t0), t1: at(h.t1) })), bounces: w.bounces.map(([c, t]) => [c, at(t)]) })),
        breaths: r.breaths.filter((x) => x.to >= pre && x.from < pre + n).map((x) => ({ from: Math.max(0, x.from - pre), to: Math.min(n - 1, x.to - pre), t0: at(x.t0), t1: at(x.t1) })),
        extra: r.extra.map((x) => ({ ...x, after: x.after - pre, t0: at(x.t0), t1: at(x.t1) })).filter((x) => x.after >= -1 && x.after < n),
      },
    };
  }

  /** Something was heard after the voice seemed to have stopped: a soft ending, perhaps. */
  private stray() {
    for (let t = (this.whole + PAD) >> 1; t < this.T; t++) if (this.lp[t * V] < Math.log(0.5)) return true;
    return false;
  }

  /** The end of a recitation by heart: what was said up to there, and what was not. */
  async close(onStep?: (share: number) => void): Promise<Live> {
    await this.complete(onStep);
    this.wavers = true; // no more doubts
    const live = this.state(true);
    this.wavers = true;
    return (await this.ask(true)) ? this.state(true) : live;
  }

  async finish(onStep?: (share: number) => void): Promise<Result> {
    await this.complete(onStep);
    return verdict(this.ws, this.posterior(), levels(this.audio()), this.tracker!.trace().visits, this.way, this.prior, this.ahead);
  }
}
