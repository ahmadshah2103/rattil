import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { engineState, listen, loadEngine, watchEngine, type Listening, type ListenOptions, type Over } from '../lib/engine/client.ts';
import { MicError, whenMic } from '../lib/mic.ts';
import type { Text } from '../worker/engine.ts';
import type { Aside, Live } from '../lib/engine/live.ts';
import type { Match } from '../lib/engine/find.ts';
import type { Result } from '../lib/engine/judge.ts';
import type { Plan } from '../lib/engine/mind.ts';
import { getSettings, useAttempts } from '../lib/store.ts';
import { stop, usePlayer } from '../lib/audio.ts';
import { awake } from '../lib/native.ts';
import { cover } from '../lib/nav.ts';

export type Phase = 'idle' | 'opening' | 'listening' | 'checking';
/** Milliseconds in another app, until the microphone closes. */
const AWAY = 8000;
/** Milliseconds that somebody may take in the settings of the system, to be heard at once when the microphone is allowed. */
const WAITING = 300_000;
/** So many times, until somebody presses the button again. */
const TRIES = 3;
/** How to listen. */
interface Said { auto?: boolean; patience?: number; heart?: Plan; /** By heart: hears how a verse was said, once it is over. `round`: for which time in a row another place was expected. */ onAside?: (x: Aside, round: number) => void; onKept?: ListenOptions['onKept']; follow?: { verses: Text[]; k: number; free: string[] } }
export const useEngine = () => useSyncExternalStore(watchEngine, engineState);

/** Keeps the screen on, for as long as somebody recites or reads along without touching it. */
export function useAwake(on: boolean) {
  useEffect(() => {
    if (on && awake) { awake(true); return () => awake?.(false); }
    if (!on || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | null = null, want = true;
    // The browser gives it up when the page is hidden, so ask again when it comes back.
    const ask = () => { if (document.visibilityState === 'visible') navigator.wakeLock.request('screen').then((l) => { if (want) lock = l; else void l.release(); }, () => { /* not now, for example with a low battery */ }); };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => { want = false; document.removeEventListener('visibilitychange', ask); void lock?.release(); };
  }, [on]);
}

/** What happens while listening goes on. The verses are counted as in the list that was given with round `round`. */
export interface Going {
  /** A verse is over: number `k` of that list. */
  over(o: Over): void;
  /** They are reciting something else, and have been since that second. */
  found?(m: Match, from: number): void;
}
/** Milliseconds from the end of something that was played until the microphone listens again: the loudspeaker is late. */
const ECHO = 450;
/** Milliseconds without a voice after which nobody is reciting right now. A breath between two words is shorter. */
const CALM = 1100;

/**
 * Runs one recitation at a time: microphone, live following, verdict. With `going`, it can also listen until it is stopped (`follow`),
 * from one verse to the next. `aside`: something lies over the page, and what is said now is no recitation.
 */
export function useRecital(onDone: (r: Result | null, m: Match[], pcm: Int16Array, live?: Live) => void, going?: Going, aside = false) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [live, setLive] = useState<Live | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [share, setShare] = useState(0);
  const [error, setError] = useState<MicError | null>(null);
  /** It listens until it is stopped. `open`: which of the verses is being said, or comes next. */
  const [flows, setFlows] = useState(false), [open, setOpen] = useState(0);
  /** Nobody is reciting right now. */
  const [calm, setCalm] = useState(true);
  /** Why there is nothing to hear: nobody had recited for a long time and the microphone was closed, or nothing comes from it. */
  const [still, setStill] = useState<'slept' | 'deaf' | null>(null);
  const h = useRef<Listening | null>(null), again = useRef(() => {}), tries = useRef(0), turn = useRef(0), done = useRef(onDone), told = useRef(going), k = useRef(0), pause = useRef(0);
  done.current = onDone; told.current = going;
  const past = useAttempts();
  const pace = past.length ? past.slice(-5).reduce((a, x) => a + x.pace, 0) / Math.min(5, past.length) : undefined;

  useAwake(phase === 'listening');

  const cancel = useCallback(() => { turn.current++; h.current?.cancel(); h.current = null; setPhase('idle'); setLive(null); }, []);
  useEffect(() => { loadEngine(); return cancel; }, [cancel]); // a screen that is left stops listening
  const stopped = useEngine().status === 'failed';
  useEffect(() => { if (stopped) cancel(); }, [stopped]);

  /** Somebody was heard so many seconds ago. */
  const voice = (quiet: number) => {
    clearTimeout(pause.current);
    if (quiet < 0.35) setCalm(false);
    pause.current = window.setTimeout(() => setCalm(true), Math.max(0, CALM - quiet * 1000));
  };
  const begin = useCallback(async (verses: string[] | null, opts: Said = {}) => {
    const me = ++turn.current;
    again.current = () => { if (tries.current++ < TRIES) void begin(verses, opts); };
    let over = false;
    h.current?.cancel();
    stop();
    setError(null); setLive(null); setMatches([]); setShare(0); setStill(null); setCalm(true); setPhase('opening');
    setFlows(!!opts.follow); setOpen(k.current = opts.follow?.k ?? 0);
    const s = getSettings();
    try {
      const l = await listen({
        verses, heart: opts.heart, closely: s.closely, tajweed: !!opts.onAside, follow: opts.follow, way: s.way, pace, auto: opts.auto ?? s.auto, patience: opts.patience ?? (verses ? 4.5 : 3), device: s.mic || undefined,
        onLive: (x, m, at, from) => {
          if (me !== turn.current) return;
          setLive(x);
          if (x.voiced) voice(x.quiet);
          if (at !== undefined) setOpen(k.current = at);
          if (from !== undefined && m) told.current?.found?.(m[0], from); else if (m) setMatches(m); else if (opts.heart) setMatches([]);
        },
        onKept: opts.onKept && ((x) => { if (me === turn.current) opts.onKept!(x); }),
        onAside: (x, round) => { if (me === turn.current) opts.onAside?.(x, round); },
        onOver: (x) => { if (me === turn.current) told.current?.over(x); },
        onEnd: (quiet) => { over = true; if (me === turn.current) { h.current = null; setPhase('idle'); setLive(null); setStill(quiet ? 'slept' : null); } },
        onDeaf: (on) => { if (me === turn.current) setStill(on ? 'deaf' : null); },
        onWorking: (x) => { if (me === turn.current) { setPhase('checking'); setShare(x); } },
        onDone: (r, m, pcm, last) => { over = true; if (me === turn.current) { h.current = null; setPhase('idle'); setLive(null); done.current(r, m, pcm, last); } },
      });
      if (me !== turn.current) { l.cancel(); return; }
      if (over) return;
      h.current = l;
      setPhase('listening');
    } catch (e) {
      if (me !== turn.current) return;
      setPhase('idle');
      setError(e instanceof MicError ? e : new MicError('other', e instanceof Error ? e.message : 'The microphone does not work.'));
    }
  }, [pace]);
  const start = useCallback((verses: string[] | null, opts?: Said) => { tries.current = 0; return begin(verses, opts); }, [begin]);
  // As soon as nothing keeps the microphone away any more, it goes on by itself. After a long time only the note goes away.
  useEffect(() => error ? whenMic(error, getSettings().mic || undefined, () => { if (Date.now() - error.at < WAITING) again.current(); else setError(null); }) : undefined, [error]);
  const finish = useCallback(() => { if (h.current) { setPhase('checking'); h.current.finish(); } }, []);
  // “Back” ends the recitation, and only the next one leaves the screen. On a phone it is easily done by accident.
  const on = phase === 'opening' || phase === 'listening';
  useEffect(() => (on ? cover(() => { if (h.current) finish(); else cancel(); }) : undefined), [on, finish, cancel]);
  // Whoever turns to another app on a phone does not want it to go on listening. A glance at a message does not end it.
  useEffect(() => {
    if (phase !== 'listening' || !matchMedia('(hover: none)').matches) return;
    let id = 0;
    const f = () => { clearTimeout(id); if (document.visibilityState === 'hidden') id = window.setTimeout(finish, AWAY); };
    document.addEventListener('visibilitychange', f);
    return () => { clearTimeout(id); document.removeEventListener('visibilitychange', f); };
  }, [phase, finish]);
  const expect = useCallback((verses: string[], heart: Plan) => { setMatches([]); setLive(null); h.current?.expect(verses, heart); }, []);
  /** Another verse is open now, of these. `from`: they are reciting it, and since that second. Gives the number of the round that begins. */
  const move = useCallback((verses: Text[], at: number, from?: number) => { setOpen(k.current = at); setLive(null); return h.current?.turn(verses, at, from) ?? 0; }, []);
  const more = useCallback((verses: Text[]) => h.current?.more(verses), []);
  // What the reciter in the loudspeaker says is nobody's recitation, and neither is one's own voice played back.
  const player = usePlayer(), held = player.on || player.own || aside;
  useEffect(() => {
    if (phase !== 'listening') return;
    if (held) { h.current?.hold(true); setLive(null); return; }
    const id = setTimeout(() => h.current?.hold(false), ECHO);
    return () => clearTimeout(id);
  }, [held, phase]);
  /** Somebody is in the middle of a verse. */
  const saying = flows ? phase === 'checking' || (phase === 'listening' && !!live && (live.word >= 0 || live.said.length > 0)) : phase !== 'idle';
  return {
    phase, live, matches, share, error, still, flows, saying, calm, open, start, finish, cancel, expect, move, more, 
    clear: useCallback(() => { setError(null); setStill(null); }, []),
    /** The same as `open`, and at once. */
    now: () => k.current,
    level: () => h.current?.level() ?? 0, elapsed: () => h.current?.elapsed() ?? 0,
  };
}
export type Recital = ReturnType<typeof useRecital>;
const no = () => {};
/** Nobody recites. */
export const IDLE: Recital = { phase: 'idle', live: null, matches: [], share: 0, error: null, still: null, flows: false, saying: false, calm: false, open: 0, start: async () => {}, finish: no, cancel: no, expect: no, move: () => 0, more: no, clear: no, now: () => 0, level: () => 0, elapsed: () => 0 };
