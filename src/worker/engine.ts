/// <reference lib="webworker" />
// Everything heavy happens here, off the main thread: the model, the tracking and the search.
import { decide, hear, hearOutside, loadModel, ready } from '../lib/engine/model.ts';
import { INNER, type Question } from '../lib/engine/decide.ts';
import { MELS } from '../lib/engine/mel.ts';
import { V, type Posterior } from '../lib/engine/align.ts';
import { Session, type Aside, type Live } from '../lib/engine/live.ts';
import { Rounds, type Over, type Verse } from '../lib/engine/rounds.ts';
import type { Plan } from '../lib/engine/mind.ts';
import { Finder, isSure, type Match } from '../lib/engine/find.ts';
import type { Result } from '../lib/engine/judge.ts';
import { Resampler } from '../lib/engine/resample.ts';
import { words, type Word } from '../lib/tajweed/text.ts';
import type { Way } from '../lib/tajweed/phonetize.ts';

/** A verse, or a part of one, and what may be said before it. `opens`: a surah begins with it. `was`: it has been judged before, and whether all was right. */
export interface Text { text: string; before: string; opens?: boolean; was?: boolean }
export type ToEngine =
  | { t: 'load'; base: string; outside: boolean }
  | { t: 'answer'; n: number; x: Float32Array | null }
  | { t: 'start'; id: number; verses: string[] | null; /** They are recited by heart. */ heart?: Plan; /** Each of their sounds is minded, not only the words. */ closely?: boolean; /** And how they are said is noted, too. */ tajweed?: boolean; /** The sound is wanted too, a stretch at a time. */ keep?: boolean; way: Way; pace?: number; rate: number; auto: boolean; patience: number }
  /** Listens until it is stopped, to one verse after the other. `k`: the verse that is open. `free`: what may be said before any of them. */
  | { t: 'follow'; id: number; verses: Text[]; k: number; free: string[]; way: Way; pace?: number; rate: number }
  /** The reader has turned to verse `k`. `from`: the reciter has, and since that second. */
  | { t: 'turn'; id: number; round: number; verses: Text[]; k: number; from?: number }
  /** What was being said does not count. */
  | { t: 'again'; id: number; round: number }
  /** Verses that come after the last one. */
  | { t: 'more'; id: number; verses: Text[] }
  /** By heart: the reciter is at another place. */
  | { t: 'expect'; id: number; round: number; verses: string[]; heart: Plan }
  | { t: 'audio'; id: number; pcm: Float32Array }
  | { t: 'finish'; id: number }
  | { t: 'cancel'; id: number }
  | { t: 'analyse'; id: number; verses: string[]; way: Way; pace?: number; pcm: Float32Array };

export type FromEngine =
  | { t: 'progress'; done: number; total: number }
  | { t: 'ready' }
  /** One of the models is asked, which only the page can do. `null`: they are started. */
  | { t: 'ask'; n: number; of: Float32Array | Question | null }
  | { t: 'failed'; message: string }
  /** `round`: how often the page has named another place. `k`: the verse that is being said, where listening goes on. `from`: since when it has been the one in `matches`. */
  | { t: 'live'; id: number; round: number; live: Live; matches?: Match[]; k?: number; from?: number }
  /** A verse is over, and listening goes on. `part`: only a part of it was said, to put something right. */
  | { t: 'over'; id: number; round: number; k: number; part: boolean; result: Result; matches: Match[]; pcm: Int16Array }
  /** By heart: a verse is over, and this is how it was said. `round`: it was said there. */
  | { t: 'aside'; id: number; round: number } & Aside
  /** By heart: a stretch of the recording that began after so many seconds, and the words in it: the number of the round, of the word, from, to, and how much of it was made out. */
  | { t: 'kept'; id: number; from: number; pcm: Int16Array; words: Stretch['words'] }
  /** Listening has ended. `quiet`: nobody had recited for a long time. */
  | { t: 'end'; id: number; quiet: boolean }
  | { t: 'working'; id: number; share: number }
  /** `live`: how a recitation by heart ended. */
  | { t: 'result'; id: number; result: Result | null; matches: Match[]; pcm: Int16Array; live?: Live };

/** Sound that waits to be handed over. `from`: in samples since the beginning. `marked`: up to this frame, its words are known. */
interface Stretch { from: number; n: number; parts: Int16Array[]; words: [round: number, w: number, from: number, to: number, share: number][]; marked: number }
const post = (m: FromEngine, move: Transferable[] = []) => self.postMessage(m, move);
let base = '';
let current: { id: number; s: Session; res: Resampler; verses: Word[] | null; heart: boolean; tajweed: boolean; round: number; auto: boolean; patience: number; ending: boolean; keep: Stretch | null } | null = null;
/** Listening that goes on. */
let going: { id: number; r: Rounds; res: Resampler; round: number; ending: boolean; quiet: boolean; /** When the finder was asked last, in seconds of sound. */ asked: number } | null = null;
let busy = false;
/** The recitation whose last word has been said. */
let over = 0;
/** Seconds of quiet after the last word that mean it is over. */
const ENOUGH = 0.7;
/** Seconds without any recitation after which the microphone is closed. */
const GONE = 180;
/** Seconds from one question to the finder to the next, and by how much another place has to fit better. */
const ASK = 0.5, BETTER = 0.2;

// The model blocks this thread while it runs, and sound keeps arriving meanwhile. Take in everything that is
// waiting before listening again, or the screen falls further behind with every pass.
const bell = new MessageChannel();
let rung: (() => void)[] = [];
bell.port1.onmessage = () => { const r = rung; rung = []; r.forEach((f) => f()); };
const caughtUp = () => new Promise<void>((ok) => { rung.push(ok); bell.port2.postMessage(0); });

/** Asks the page to have a model hear or decide something, which only the installed app can do (`native.ts`). */
const asked = new Map<number, (x: Float32Array | null) => void>();
let count = 0;
const ask = (of: Float32Array | Question | null) => new Promise<Float32Array>((ok, no) => {
  const n = ++count;
  asked.set(n, (x) => { asked.delete(n); if (x) ok(x); else no(new Error('The listening model stopped.')); });
  post({ t: 'ask', n, of }, !of ? [] : of instanceof Float32Array ? [of.buffer] : [of.x.buffer, of.g.buffer]);
});

let finder: Promise<Finder> | null = null;
const getFinder = () => (finder ??= fetch(new URL('data/sounds.bin', base)).then(async (r) => new Finder(await r.arrayBuffer())));

const toWords = (v: string[]) => v.flatMap((x) => words(x));
/** Whole surahs are given, and few of their verses are recited: the words are looked at when they are needed. */
const toVerses = (v: Text[]): Verse[] => v.map(({ text, before, opens, was }) => {
  const b = before ? words(before) : [];
  let ws: Word[] | undefined;
  return { get ws() { return (ws ??= [...b, ...words(text)]); }, before: b.length, opens, was };
});
const toPcm = (x: Float32Array) => Int16Array.from(x, (v) => Math.max(-1, Math.min(1, v)) * 32767);

/** Recordings to go through while nobody is reciting. */
const waiting: (() => Promise<void>)[] = [];

async function pump() {
  if (busy || !ready()) return;
  busy = true;
  await caughtUp();
  try {
    for (;;) {
      const c = current, g = going;
      if (g) {
        if (g.ending) { await end(g); await caughtUp(); continue; }
        if (g.r.silence > GONE) { g.ending = g.quiet = true; continue; }
        if (!g.r.due()) break;
        const { round } = g, { k, live, over, lost } = await g.r.listen();
        if (going !== g) continue;
        for (const o of over) await tell(g, round, o);
        let found: Match[] = [];
        if (lost >= 0 && g.r.seconds - g.asked > ASK) { g.asked = g.r.seconds; found = (await getFinder()).since(g.r.posterior(), g.r.rowOf(lost)); }
        if (going !== g || g.round !== round) continue;
        post({ t: 'live', id: g.id, round, k, live, ...(isSure(found) && found[0].score > g.r.fits(lost) + BETTER ? { matches: found, from: lost } : {}) });
        await caughtUp();
        continue;
      }
      if (!c) { const next = waiting.shift(); if (!next) break; await next(); await caughtUp(); continue; }
      if (c.ending) { await finish(c); await caughtUp(); continue; }
      if (over && over === c.id && c.s.settled && c.s.quiet > ENOUGH) { c.ending = true; continue; }
      if (!c.s.due(c.verses ? undefined : 0.6)) break;
      const live = await c.s.listen(), { round } = c;
      if (current !== c) continue;
      note(c);
      if (c.keep && ((c.s.settled && c.s.quiet > CUT && c.keep.n > PIECE * 16000) || c.keep.n > MOST * 16000)) hand(c);
      let matches: Match[] | undefined;
      // By heart, the reciter may begin anywhere, and go anywhere after a surah.
      if (c.heart && live.voiced && live.now > 2.5 && c.s.astray >= 0) matches = (await getFinder()).since(c.s.posterior(), c.s.astray);
      if (!c.verses && live.voiced) {
        matches = (await getFinder()).find(c.s.posterior(), 4);
        const [a, b] = matches;
        if (c.auto && a && a.score > 0.86 && live.now > 4 && (!b || a.score - b.score > 0.12)) c.ending = true;
      }
      post({ t: 'live', id: c.id, round, live, matches });
      over = c.verses && c.auto && live.finished ? c.id : 0;
      if (over && live.quiet > ENOUGH) c.ending = true;
      // Whoever wants to end each recitation by hand is only cut short after a minute of silence. And where nothing is heard at all, it says so.
      if (live.voiced ? live.quiet > (c.auto ? c.patience : 60) : live.now > (c.auto ? 25 : 60)) c.ending = true;
      await caughtUp();
    }
  } catch (e) {
    post({ t: 'failed', message: e instanceof Error ? e.message : String(e) });
  } finally { busy = false; }
}

/** Is it another verse altogether? That is asked when something was not right. */
async function another(r: Result, heard: Posterior, ws: Word[]): Promise<Match[]> {
  if (!r.extra.length && r.words.every((w) => w.status === 'ok')) return [];
  const own = Finder.against(heard, ws);
  return (await getFinder()).find(heard, 3).filter((m) => m.score > 0.65 && m.score - own > 0.2);
}
async function tell(g: NonNullable<typeof going>, round: number, o: Over) {
  const pcm = toPcm(o.audio);
  post({ t: 'over', id: g.id, round, k: o.k, part: o.part, result: o.result, matches: o.part ? [] : await another(o.result, o.heard, o.ws), pcm }, [pcm.buffer]);
}
async function end(g: NonNullable<typeof going>) {
  const over = await g.r.finish((share) => post({ t: 'working', id: g.id, share }));
  if (going !== g) return;
  going = null;
  for (const o of over) await tell(g, g.round, o);
  post({ t: 'end', id: g.id, quiet: g.quiet });
}

/** By heart: tells the page how the verses were said that are over now. `all`: they go on elsewhere, or not at all. */
function note(c: NonNullable<typeof current>, all = false) {
  if (c.tajweed) for (const x of c.s.asides(all)) post({ t: 'aside', id: c.id, round: c.round, ...x });
}
/** Seconds of quiet in which a recording can be cut, how long a stretch is at least, and at most. */
const CUT = 0.6, PIECE = 45, MOST = 240;
/** Writes down where the words are, as far as they are known: up to frame `to`. */
function mark(c: NonNullable<typeof current>, to = Infinity) {
  const k = c.keep;
  if (!k) return;
  for (const v of c.s.spoken) if (v.from >= k.marked && v.from < to) k.words.push([c.round, v.w, v.from, v.to, v.share]);
  k.marked = Math.max(k.marked, Math.min(to, k.from + k.n));
}
/** Gives the page what has been recorded since the last time. */
function hand(c: NonNullable<typeof current>) {
  const k = c.keep!;
  mark(c);
  const pcm = new Int16Array(k.n), from = k.from / 16000;
  let o = 0;
  for (const x of k.parts) { pcm.set(x, o); o += x.length; }
  post({ t: 'kept', id: c.id, from, pcm, words: k.words.map(([r, w, a, b, s]) => [r, w, Math.max(0, a / 16000 - from), Math.min(k.n / 16000, b / 16000 - from), s]) }, [pcm.buffer]);
  Object.assign(k, { from: k.from + k.n, n: 0, parts: [], words: [] });
}
async function finish(c: NonNullable<typeof current>) {
  if (current !== c) return;
  current = null;
  const audio = c.s.audio();
  const pcm = toPcm(audio);
  let result: Result | null = null, matches: Match[] = [], live: Live | undefined;
  if (c.heart) { live = await c.s.close((share) => post({ t: 'working', id: c.id, share })); note(c, true); if (c.keep) hand(c); }
  else if (audio.length > 4000) {
    if (c.verses) {
      result = await c.s.finish((share) => post({ t: 'working', id: c.id, share }));
      matches = await another(result, c.s.posterior(), c.verses);
    } else {
      await c.s.complete((share) => post({ t: 'working', id: c.id, share }));
      matches = (await getFinder()).find(c.s.posterior(), 6);
    }
  }
  post({ t: 'result', id: c.id, result, matches, pcm, live }, [pcm.buffer]);
}

self.onmessage = async (e: MessageEvent<ToEngine>) => {
  const m = e.data;
  switch (m.t) {
    case 'load':
      base = m.base;
      try {
        const own = () => loadModel(base, (done, total) => post({ t: 'progress', done, total }));
        // It has to answer once, with a moment of silence. When it does not, the model runs here, as in a browser.
        if (m.outside) await ask(null).then(() => ask(new Float32Array(MELS * 60))).then((x) => { if (x.length === 30 * (V + INNER)) hearOutside({ hear: ask, decide: ask }, () => own().then(() => post({ t: 'ready' }))); }, () => {});
        if (!ready()) await own();
        post({ t: 'ready' });
        void pump();
        setTimeout(() => void getFinder().catch(() => { finder = null; }), 1500);
      } catch (err) { post({ t: 'failed', message: err instanceof Error ? err.message : String(err) }); }
      break;
    case 'answer': asked.get(m.n)?.(m.x); break;
    case 'start': {
      const w = m.verses ? toWords(m.verses) : null;
      going = null;
      current = { id: m.id, s: new Session(w, hear, m.way, m.pace, m.heart, undefined, m.closely ? decide : undefined), res: new Resampler(m.rate, 16000), verses: w, heart: !!m.heart, tajweed: !!m.tajweed, round: 0, auto: m.auto, patience: m.patience, ending: false, keep: m.keep ? { from: 0, n: 0, parts: [], words: [], marked: 0 } : null };
      if (!w || m.heart) void getFinder().catch(() => { finder = null; });
      break;
    }
    case 'follow':
      current = null;
      going = { id: m.id, r: new Rounds(toVerses(m.verses), m.k, hear, m.way, m.pace, m.free.map((x) => words(x))), res: new Resampler(m.rate, 16000), round: 0, ending: false, quiet: false, asked: 0 };
      break;
    case 'turn':
      if (going?.id === m.id && !going.ending) {
        const g = going, was = g.round, last = g.r.leaves(m.from), over = g.r.move(toVerses(m.verses), m.k, m.from);
        g.round = m.round;
        for (const o of last) await tell(g, was, o);
        for (const o of over) await tell(g, m.round, o);
        void pump();
      }
      break;
    case 'again': if (going?.id === m.id && !going.ending) { going.round = m.round; going.r.again(); } break;
    case 'more': if (going?.id === m.id) going.r.more(toVerses(m.verses)); break;
    case 'expect':
      if (current?.id === m.id && !current.ending) { note(current, true); mark(current, current.s.left); current.round = m.round; current.verses = toWords(m.verses); current.s.expect(current.verses, m.heart); }
      break;
    case 'audio':
      if (current?.id === m.id && !current.ending) { const x = current.res.push(m.pcm), { keep } = current; if (keep) { keep.parts.push(toPcm(x)); keep.n += x.length; } current.s.push(x); void pump(); }
      if (going?.id === m.id && !going.ending) { going.r.push(going.res.push(m.pcm)); void pump(); }
      break;
    case 'finish':
      if (current?.id === m.id) { current.ending = true; void pump(); }
      if (going?.id === m.id) { going.ending = true; void pump(); }
      break;
    case 'cancel':
      if (current?.id === m.id) { current = null; void pump(); }
      if (going?.id === m.id) { going = null; void pump(); }
      break;
    case 'analyse':
      waiting.push(async () => {
        let result: Result | null = null;
        try {
          const s = new Session(toWords(m.verses), hear, m.way, m.pace);
          s.push(m.pcm);
          result = await s.finish();
        } catch { /* the page can do without it */ }
        post({ t: 'result', id: m.id, result, matches: [], pcm: new Int16Array(0) });
      });
      void pump();
  }
};
