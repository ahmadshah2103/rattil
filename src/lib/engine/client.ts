// The page's side of the listening engine: loads it, opens the microphone, and passes sound to the worker.
import EngineWorker from '../../worker/engine.ts?worker';
import type { FromEngine, Text, ToEngine } from '../../worker/engine.ts';
import type { Way } from '../tajweed/phonetize.ts';
import type { Aside, Live } from './live.ts';
import type { Match } from './find.ts';
import type { Plan } from './mind.ts';
import type { Result } from './judge.ts';
import { askNative, native } from '../native.ts';
import { openSound } from '../sound.ts';
import { appBase } from './base.ts';

export type EngineState = { status: 'off' } | { status: 'loading'; share: number } | { status: 'ready' } | { status: 'failed'; message: string };
let worker: Worker | null = null;
let state: EngineState = { status: 'off' };
const watchers = new Set<() => void>();
export const engineState = () => state;
export const watchEngine = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
const set = (s: EngineState) => { state = s; watchers.forEach((f) => f()); };

/** Milliseconds without anybody reciting until the model is let go. In a page it takes about 140 MB, and is back within a second. Outside of the
    page it takes a third of that, and little of it would be given back: there it stays. */
const GONE = 300_000;
let gone: ReturnType<typeof setTimeout> | undefined, resting = false, outside = false;
const handlers = new Map<number, (m: Extract<FromEngine, { id: number }>) => void>();
const over = (id: number) => { handlers.delete(id); wait(); };
function wait() {
  clearTimeout(gone);
  if (outside) return;
  gone = setTimeout(() => { if (handlers.size || state.status !== 'ready') return; worker?.terminate(); worker = null; resting = true; set({ status: 'off' }); }, GONE);
}
const tell = (m: ToEngine, move: Transferable[] = []) => worker?.postMessage(m, move);

/** Brings the model back if it was only let go. */
export const wakeEngine = () => { if (resting) loadEngine(); };
export function loadEngine() {
  if (worker && state.status !== 'failed') return;
  resting = false;
  worker?.terminate();
  const mine = worker = new EngineWorker();
  set({ status: 'loading', share: 0 });
  worker.onmessage = (e: MessageEvent<FromEngine>) => {
    const m = e.data;
    if (m.t === 'progress') set({ status: 'loading', share: m.done / m.total });
    else if (m.t === 'ready') { set({ status: 'ready' }); wait(); }
    else if (m.t === 'failed') set({ status: 'failed', message: m.message });
    else if (m.t === 'ask') {
      const { of } = m, back = (x: Float32Array | null) => { if (worker === mine) tell({ t: 'answer', n: m.n, x }, x ? [x.buffer] : []); };
      askNative(of).then((x) => { outside = true; back(x); }, (e) => { if (!of || of instanceof Float32Array) outside = false; console.warn('The model does not run outside of the page:', e); back(null); });
    }
    else handlers.get(m.id)?.(m);
  };
  worker.onerror = (e) => set({ status: 'failed', message: e.message || 'The listening engine stopped.' });
  tell({ t: 'load', base: appBase(document.baseURI), outside: native });
}

export interface Listening {
  /** Loudness now, 0 to 1, for the animation. */
  level(): number;
  /** Seconds since recording began. */
  elapsed(): number;
  /** By heart: these verses are recited instead. */
  expect(verses: string[], heart: Plan): void;
  /** Where listening goes on: another of these verses is open now. `from`: the reciter is at it, and since that frame. Gives the number of this round. */
  turn(verses: Text[], k: number, from?: number): number;
  /** Verses that come after the last one. */
  more(verses: Text[]): void;
  /** Something is played now, and nobody listens to that. */
  hold(on: boolean): void;
  finish(): void;
  cancel(): void;
}
export interface ListenOptions {
  /** Texts of the expected verses, or null to find out which verse it is. */
  verses: string[] | null;
  /** Listening goes on until it is stopped, from one of these verses to the next. `k`: the one that is open. */
  follow?: { verses: Text[]; k: number; free: string[] };
  /** They are recited by heart: the words are minded, and there is no verdict at the end. */
  heart?: Plan;
  /** Each of their sounds is minded, not only the words. */
  closely?: boolean;
  /** How they are said is noted, too. Nobody is told before it is over. */
  tajweed?: boolean;
  /** The recording is wanted, a stretch at a time and with its words (see `kept` in the worker). */
  onKept?(x: Extract<FromEngine, { t: 'kept' }>): void;
  way: Way;
  pace?: number;
  /** Finish by itself after the last word. */
  auto: boolean;
  /** Seconds of silence after which it finishes anyway. */
  patience: number;
  device?: string;
  /** `k`: the verse that is being said, of those of round `round`. */
  onLive(l: Live, m?: Match[], k?: number, from?: number): void;
  onWorking(share: number): void;
  onDone(r: Result | null, m: Match[], pcm: Int16Array, live?: Live): void;
  /** A verse is over, and listening goes on. */
  onOver?(o: Over): void;
  /** By heart: how a verse was said. `round`: for which time in a row they had gone elsewhere. */
  onAside?(x: Aside, round: number): void;
  /** Listening has come to an end. `quiet`: nobody had recited for a long time. */
  onEnd?(quiet: boolean): void;
  /** Not a single sound has come from the microphone, not even noise, or there is one now after all. */
  onDeaf?(on: boolean): void;
}
export type Over = Omit<Extract<FromEngine, { t: 'over' }>, 't' | 'id'>;

let nextId = 1;

/** Goes through a recording (mono, 16 kHz) as soon as nobody is reciting. */
export function analyse(verses: string[], way: Way, pcm: Float32Array): Promise<Result | null> {
  loadEngine();
  const id = nextId++;
  return new Promise((ok) => {
    handlers.set(id, (m) => { if (m.t === 'result') { over(id); ok(m.result); } });
    tell({ t: 'analyse', id, verses, way, pcm }, [pcm.buffer]);
  });
}

export async function listen(o: ListenOptions): Promise<Listening> {
  loadEngine();
  const id = nextId++;
  let open = true, held = false, round = 0;
  const finish = () => { if (!open) return; close(); tell({ t: 'finish', id }); };
  const sound = await openSound({ device: o.device, onSound: (x) => tell({ t: 'audio', id, pcm: x }, [x.buffer]), onLost: finish, onDeaf: o.onDeaf }), { rate } = sound;
  const close = () => { open = false; sound.close(); };
  if (o.follow) tell({ t: 'follow', id, ...o.follow, way: o.way, pace: o.pace, rate });
  else tell({ t: 'start', id, verses: o.verses, heart: o.heart, closely: o.closely, tajweed: o.tajweed, keep: !!o.onKept, way: o.way, pace: o.pace, rate, auto: o.auto, patience: o.patience });
  handlers.set(id, (m) => {
    if (m.t === 'live') { if (m.round === round && !held) o.onLive(m.live, m.matches, m.k, m.from); }
    else if (m.t === 'over') o.onOver?.(m);
    else if (m.t === 'aside') o.onAside?.(m, m.round);
    else if (m.t === 'kept') o.onKept?.(m);
    else if (m.t === 'working') { close(); o.onWorking(m.share); }
    else if (m.t === 'result') { close(); over(id); o.onDone(m.result, m.matches, m.pcm, m.live); }
    else if (m.t === 'end') { close(); over(id); o.onEnd?.(m.quiet); }
  });
  await sound.begin();
  return {
    level: sound.level, elapsed: sound.elapsed,
    expect: (verses, heart) => { if (open) tell({ t: 'expect', id, round: ++round, verses, heart }); },
    turn: (verses, k, from) => { if (open) tell({ t: 'turn', id, round: ++round, verses, k, from }); return round; },
    more: (verses) => { if (open) tell({ t: 'more', id, verses }); },
    hold: (on) => { if (on === held) return; held = on; sound.hold(on); if (on && open) tell({ t: 'again', id, round: ++round }); },
    finish,
    cancel: () => { close(); over(id); tell({ t: 'cancel', id }); },
  };
}
