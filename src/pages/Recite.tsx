import { createContext, memo, use, useCallback, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { ArrowDown, ArrowRight, ArrowUp, Check, ChevronDown, Download, Eye, EyeOff, GraduationCap, Headphones, SlidersHorizontal, Square, Volume2, ThumbsDown, ThumbsUp } from 'lucide-react';
import { Quoted, TAP, Told, useQuran, useWidth } from '../ui/bits.tsx';
import { Back } from '../ui/bar.tsx';
import { Item, Passing, River } from '../ui/river.tsx';
import { before, further, keyOf, numbered, orderFrom, spotOf, step, type Order, type Spot } from '../lib/spot.ts';
import { go, note, useCame } from '../lib/nav.ts';
import { HELD } from '../ui/heart.tsx';
import { Look } from '../ui/look.tsx';
import { bouncesIn, useClock, useCourse, Verse, type VerseProps } from '../ui/lines.tsx';
import { Pill } from '../ui/pill.tsx';
import { Glow } from '../ui/glow.tsx';
import { MicButton, MicProblem } from '../ui/mic.tsx';
import { IDLE, useEngine, useRecital } from '../ui/recital.ts';
import { lessonFor } from '../lib/lessons.ts';
import { WordSheet } from '../ui/word.tsx';
import { Picker } from '../ui/picker.tsx';
import { ListenSheet } from '../ui/listen.tsx';
import { OwnFold } from '../ui/own.tsx';
import { hyphensOf, link, nameOf, pieces, place, ref, startOf, tidy, title, useTranslation, wordsOf } from '../lib/quran.ts';
import { mark } from '../lib/print.ts';
import { read, type Reading, type Way } from '../lib/tajweed/phonetize.ts';
import { spell } from '../lib/tajweed/text.ts';
import { familyOf } from '../lib/rules.ts';
import type { Match } from '../lib/engine/find.ts';
import type { Result } from '../lib/engine/judge.ts';
import { hush, play, playOwn, stop, usePlayer, wav } from '../lib/audio.ts';
import { addAttempt, getSettings, save, tally, useAttempts, useSettings } from '../lib/store.ts';
import { joined } from '../lib/said.ts';
import { isAbout, tips, type Tip } from '../lib/coach.ts';
import { saveFile } from '../lib/native.ts';
import { useOpen } from '../ui/now.ts';
import { jot, saidOf } from '../lib/journal.ts';
import { judged, keepSample, verseSample } from '../lib/samples.ts';

/** What came of a verse the last time it was said. `fair`: enough of it was heard, and it was no other. */
interface Outcome { key: string; id: number; res: Result; pcm: Int16Array; tips: Tip[]; matches: Match[]; fair: boolean }
const NOTHING: Result = { words: [], breaths: [], extra: [], pace: 0.2, fit: 0, seconds: 0 };
let count = 0, stamp = 0;
/** Recordings that are kept for training, and their numbers there. */
const samples = new WeakMap<Int16Array, Promise<number>>();
/** Two verses may be judged at the same moment. */
const moment = () => (stamp = Math.max(Date.now(), stamp + 1));
const isOther = (i: number) => (m: Match) => m.from > i || m.to < i;
const wordsIn = ([i, p]: Spot, way: Way) => { const [a, b] = pieces(i)[p], ws = wordsOf(i).slice(a, b + 1); return { ws, R: read(ws, { way, hyphens: hyphensOf(i).slice(a, b + 1) }) }; };
function outcome(at: Spot, way: Way, res: Result | null, pcm: Int16Array, matches: Match[]): Outcome {
  const { ws, R } = wordsIn(at, way), fair = !!res && res.fit >= 0.45 && res.words.some((w) => w.times > 0) && !matches.some(isOther(at[0]));
  return { key: keyOf(at), id: ++count, res: res ?? NOTHING, pcm, tips: res ? tips(ws, R, res) : [], matches, fair };
}

/** What was said about so many verses stays with them. */
const KEEP = 40;
/** Where something was wrong, the words about it wait so many milliseconds longer than a turn of the page does: most people go straight on. */
const LATER = 1300;
/** After the page has turned by itself, “Next” means nothing for so many milliseconds: it was meant for the verse before. */
const MEANT = 500;
/** From so many pixels on, what is opened stands beside the verse, and leaves room for it: one can go on reciting, and choose the next word.
 *  In a low window the buttons are at the side, and take some of that room. */
const ROOMY = 960, LOW = 480, ASIDE = 230;

export function Recite({ i, part }: { i: number; part: number }) {
  const s = useSettings(), player = usePlayer(), engine = useEngine(), came = useCame();
  const ps = pieces(i), p = Math.min(part, ps.length - 1), [a, b] = ps[p], key = keyOf([i, p]);
  const { ws, R } = useMemo(() => wordsIn([i, p], s.way), [i, p, s.way]);
  const plan = useCourse(R), clock = useClock(i, a), passing = useMemo(() => new Passing(), []), moving = !!useSyncExternalStore(passing.watch, passing.now);
  const [outs, setOuts] = useState<Outcome[]>([]), [word, setWord] = useState<{ key: string; w: number } | null>(null), [pick, setPick] = useState(false), [look, setLook] = useState(false), [ears, setEars] = useState(false), [repeat, setRepeat] = useState(1);
  /** By heart: words are hidden until they are said. */
  const [heart, setHeart] = useState(false), [hint, setHint] = useState(() => !localStorage.getItem(HELD));
  /** The word whose card is open. When another verse is open, that word is not there any more. */
  const open = word?.key === key ? word.w : null;
  const width = useWidth(), roomy = width >= ROOMY + (innerHeight > LOW ? 0 : ASIDE), card = open !== null || look || ears, pane = Math.round(Math.min(440, width * 0.36));
  /** Beside the verse there is one thing at a time. */
  const show = (is: { word?: number; look?: boolean; ears?: boolean }) => { setWord(is.word === undefined ? null : { key, w: is.word }); setLook(!!is.look); setEars(!!is.ears); }, close = () => show({});
  /** Verses of this recitation that were not right, and that the reader has not looked at since. */
  const [left, setLeft] = useState<string[]>([]);
  const known = useRef(outs), at = useRef<Spot>([i, p]), veiled = useRef(heart);
  at.current = [i, p]; veiled.current = heart;
  useOpen(i, i, heart);
  const keep = useCallback((o: Outcome | null, key = o!.key) => { known.current = [...(o ? [o] : []), ...known.current.filter((x) => x.key !== key)].slice(0, KEEP); setOuts(known.current); }, []);
  const was = useCallback((key: string) => { const o = known.current.find((x) => x.key === key); return o?.fair ? !o.tips.length : undefined; }, []);

  /** Writes down what came of a verse. `part`: only some of its words were said again. */
  const settle = useCallback((x: Spot, res: Result | null, pcm: Int16Array, matches: Match[], part = false, free = false) => {
    if (res?.words.some((w) => w.times > 0)) { const [from, to] = pieces(x[0])[x[1]], { ws, R } = wordsIn(x, s.way); jot(saidOf(res, { v: x[0], from, to, heart: veiled.current, free, some: part, rules: tally(res, bouncesIn(R, ws.length)) })); if (getSettings().train && res.fit >= 0.45 && !matches.some(isOther(x[0]))) samples.set(pcm, keepSample(verseSample(x[0], from, res, s.way), pcm)); }
    const old = known.current.find((o) => o.key === keyOf(x));
    if (part && res && old?.fair) {
      const all = new Int16Array(old.pcm.length + pcm.length);
      all.set(old.pcm); all.set(pcm, old.pcm.length);
      keep(outcome(x, s.way, joined(old.res, res, old.pcm.length / 16000), all, []));
      return;
    }
    const o = outcome(x, s.way, res, pcm, matches);
    if (!o.fair && old) return; // it was judged before, and this was next to nothing
    keep(o);
    const good = o.res.words.filter((w) => w.status === 'ok').length, { ws, R } = wordsIn(x, s.way);
    setLeft((l) => [...l.filter((k) => k !== o.key), ...(o.fair && o.tips.length ? [o.key] : [])]);
    if (res && good && res.fit > 0.5 && !matches.some(isOther(x[0]))) {
      void addAttempt({
        id: moment(), verse: x[0], to: x[0], part: x[1], mode: 'practice', words: ws.length, good: res.words.filter((w) => w.status === 'ok' && !w.letters.some((l) => l.kind !== 'bounce')).length,
        rules: tally(res, bouncesIn(R, ws.length)), tip: o.tips[0]?.title ?? '', pace: res.pace, seconds: res.seconds, audio: true,
      }, pcm);
    }
  }, [s.way, keep]);

  // --- listening goes on from verse to verse, and the page follows
  /** The verses that were given, by the number of the round from which on they counted. */
  const orders = useRef(new Map<number, Order>()), order = useRef<Order | null>(null), led = useRef(''), turned = useRef(0), [, redraw] = useReducer((n: number) => n + 1, 0);
  const orderOf = (round: number) => { for (let r = round; r >= 0; r--) { const o = orders.current.get(r); if (o) return o; } return null; };
  const rec = useRecital(useCallback((res: Result | null, matches: Match[], pcm: Int16Array) => settle(at.current, res, pcm, matches), [settle]), {
    over: (o) => { const x = orderOf(o.round)?.at[o.k]; if (x) settle(x, o.result, o.pcm, o.matches, o.part, true); },
    found: (m, from) => { const x = spotOf(m.from, m.w0); open_(x, from); lead(x); },
  }, pick || (card && !roomy));
  const { cancel, phase, finish, flows, saying } = rec, on = phase !== 'idle', flowing = flows && phase === 'listening';
  /** Tells the listening that another verse is open. */
  const open_ = (x: Spot, from?: number) => { const o = orderFrom(x, was), round = rec.move(o.verses, o.k, from); orders.current.set(round, o); order.current = o; redraw(); };
  /** The page goes where the reciter is. */
  const lead = (x: Spot) => { led.current = keyOf(x); turned.current = performance.now(); note(link(x[0], x[1])); };
  const to = useCallback((x: Spot | null) => { if (x) { if (on) note(link(x[0], x[1])); else go(link(x[0], x[1]), 'step'); } }, [on]);

  useEffect(() => {
    save({ at: i, part: p });
    if (led.current !== key) { rec.clear(); if (flowing) open_([i, p]); else if (on && !flows) cancel(); }
    led.current = '';
    setWord((x) => (x && x.key !== key ? null : x)); // but the card stays for whoever goes on to a root and comes back
    return hush;
  }, [i, p]); // eslint-disable-line react-hooks/exhaustive-deps
  /** The verse that is being said, or comes next. */
  const here = () => (flowing ? order.current?.at[rec.now()] : undefined), there = here(), away = !!there && keyOf(there) !== key;
  // The reader was at another verse before the microphone was open.
  useEffect(() => { const x = here(); if (x && keyOf(x) !== key) open_([i, p]); }, [flowing]); // eslint-disable-line react-hooks/exhaustive-deps
  // The page follows: at once when they say another verse, and after a moment when nothing was wrong with this one.
  useEffect(() => { const x = here(); if (x && keyOf(x) !== key && !moving && (saying || rec.calm)) lead(x); }, [away, moving, saying, rec.calm]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (flowing && order.current) { const more = further(order.current, rec.open); if (more.length) rec.more(more); } }, [flowing, rec.open]); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = useCallback(() => {
    keep(null, key); setLeft([]);
    if (!s.auto) { void rec.start([spell(ws)]); return; }
    const o = order.current = orderFrom([i, p], was);
    orders.current = new Map([[0, o]]);
    void rec.start(null, { follow: { verses: o.verses, k: o.k, free: before() } });
  }, [rec.start, ws, key, s.auto, was, keep]); // eslint-disable-line react-hooks/exhaustive-deps

  const now = outs.find((x) => x.key === key) ?? null, fair = !!now?.fair;
  // What there is to say about a verse waits until nobody recites, and stays until somebody says it again.
  // `told`: the verses for which it is said, by the number of the outcome, and which of the things is explained.
  const [told, setTold] = useState<ReadonlyMap<number, number>>(new Map()), [rests, setRests] = useState(false);
  useEffect(() => {
    if (!rec.calm) { setRests(false); return; }
    // The microphone knows about a voice a little before the listening does.
    let left = LATER, low = 1, all = 0;
    const t = window.setInterval(() => {
      const l = rec.level();
      low = Math.min(low, l); all += 100;
      left = l > Math.max(0.2, low * 3) ? LATER : left - 100;
      if (left <= 0 || all > 3 * LATER) { setRests(true); clearInterval(t); }
    }, 100);
    return () => clearInterval(t);
  }, [rec.calm]); // eslint-disable-line react-hooks/exhaustive-deps
  const untold = outs.filter((o) => !told.has(o.id) && (o === now ? !saying && !away && (!on || rests) : !on && (!o.fair || o.tips.length)));
  if (untold.length) setTold(new Map([...[...told].filter(([id]) => outs.some((o) => o.id === id)), ...untold.map((o) => [o.id, 0] as const)]));
  const shown = !!now && !saying && told.has(now.id);
  useEffect(() => { if (shown) setLeft((l) => (l.includes(key) ? l.filter((k) => k !== key) : l)); }, [shown, key]);
  /** After a recitation of many verses: the first one to go back to. */
  const rest = on ? [] : left.filter((k) => k !== key && outs.some((o) => o.fair && o.key === k)).map((k) => k.split('/').map(Number) as [number, number]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);

  const hearing = player.on && player.verse === i;
  const say = (from: number, to: number) => { void play({ reciter: s.reciter, verse: i, from: a + from, to: a + to, rate: s.rate }); };
  const hear = useCallback((from = a, to = b) => { if (on && !flows) cancel(); if (hearing && from === a && to === b) stop(); else void play({ reciter: s.reciter, verse: i, from, to, rate: s.rate, repeat }); }, [on, flows, cancel, hearing, a, b, i, s.reciter, s.rate, repeat]);
  const onward = useCallback(() => { if (performance.now() - turned.current > MEANT) to(step([i, p], 1)); }, [to, i, p]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || t.closest('dialog') || document.querySelector('dialog:modal') || /INPUT|SELECT|TEXTAREA/.test(t.tagName)) return;
      if (e.key === ' ' && t.tagName !== 'BUTTON' && t.tagName !== 'A' && t.tagName !== 'SUMMARY') { e.preventDefault(); if (phase === 'listening') finish(); else if (phase === 'idle') begin(); }
      else if (e.key === 'Escape') { if (flows) finish(); else cancel(); }
      else if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); onward(); }
      else if (e.key === 'ArrowUp' || e.key === 'PageUp') { e.preventDefault(); to(step([i, p], -1)); }
      else if (e.key === 'Home' || e.key === 'End') { const x = place(i), v = startOf[x.s - 1] + (e.key === 'End' ? x.surah.ayahs - 1 : 0); e.preventDefault(); to([v, 0]); } // the ends of the surah
      else if (e.key === 'l') hear();
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, [phase, flows, finish, begin, to, onward, hear, cancel, i, p]);

  const state = phase === 'opening' ? 'One moment…' : phase === 'checking' ? (flows ? '' : 'Checking…')
    : phase === 'listening' ? (rec.still === 'deaf' ? 'No sound comes from the microphone' : engine.status !== 'ready' ? 'Loading. You can begin.' : flows || s.auto ? '' : `${TAP} when you are done`)
      : rec.still === 'slept' ? 'The microphone is off. Nobody had recited for a while.' : player.error;
  return (
    <div className="recite" data-busy={on || undefined} style={{ '--card': `${pane}px`, '--pane': card && roomy ? `${pane}px` : '0px' } as CSSProperties}>
      <Glow mood={phase === 'listening' ? 'live' : phase === 'checking' ? 'busy' : hearing ? 'play' : 'rest'} level={rec.level} />
      <h1 className="sr">Recite</h1>
      {/* What is needed for every verse is at the foot, under the thumb. What is chosen now and then is up here. */}
      <header className="bar-top">
        {came && <Back to="#/" />}
        <Where at={[i, p]} passing={passing} still={saying} onClick={() => setPick(true)} />
        <button className="btn quiet hides" onClick={() => setHeart(!heart)}>{heart ? <Eye /> : <EyeOff />}<span>{heart ? 'Show words' : 'Hide words'}</span></button>
        <button className="btn quiet slim-s" onClick={() => show({ look: true })} aria-label="Display"><SlidersHorizontal /><span className="hide-s">Display</span></button>
      </header>

      <Open value={{ key, at: [i, p], heart, saying, outs, told, onTell: (id, tip) => setTold((m) => new Map(m).set(id, tip)), onHear: hear,
        verse: { rec, at: hearing ? player.word - a : -1, clock, about: open, onOpen: (word) => show({ word }), onHear: say, onPeek: (w) => { jot({ kind: 'peek', v: i, w: a + w }); setHint(false); localStorage.setItem(HELD, '1'); } },
        problem: <MicProblem r={rec} /> }}>
        <River at={[i, p]} still={saying} more={shown ? `${now.id}` : rec.error ? 'mic' : ''} passing={passing} draw={drawn} onOpen={to} />
      </Open>

      <footer className="dock">
        <p className="sr" aria-live="polite">{phase === 'listening' && !state ? 'Listening' : state}</p>
        {state ? <p className="over say" role={player.error && !on ? 'alert' : undefined} aria-hidden={on || undefined}>{state}</p>
          : heart && hint && !on && !shown ? <p className="over say">{TAP} a hidden word to see it</p>
          : rest.length > 0 && <div className="over"><button className="btn" onClick={() => to(rest[0])}>{rest.length} to polish{rest[0][0] <= i ? <ArrowUp /> : <ArrowDown />}</button></div>}
        <div className="keys">
          <div className="hear">
            <button className="btn quiet num" onClick={() => show({ ears: true })} aria-label={`${s.rate}×. Change the speed, how often, and who recites`}>{s.rate}×</button>
            <button className="btn quiet" onClick={() => hear()} aria-pressed={hearing} aria-label={hearing ? 'Stop' : 'Listen'}>{hearing ? <Square /> : <Headphones />}<span>{hearing ? 'Stop' : 'Listen'}</span></button>
          </div>
          <MicButton r={rec} onStart={begin} label={now ? 'Recite again' : 'Recite'} />
          <button className={`btn ${shown && !on ? 'main' : 'quiet'}`} onClick={onward} disabled={!step([i, p], 1)}>Next<ArrowDown /></button>
        </div>
      </footer>
      <WordSheet beside={roomy} at={open === null ? null : { verse: i, w: a + open }} onClose={close} practise={false} />
      <Look beside={roomy} open={look} onClose={close} stage />
      <ListenSheet beside={roomy} open={ears} onClose={close} surah={place(i).s} repeat={repeat} onRepeat={setRepeat}><OwnFold v={i} /></ListenSheet>
      <Picker open={pick} i={i} onClose={() => setPick(false)} onPick={(v) => { setPick(false); to([v, 0]); }} />
    </div>
  );
}

/** What all verses on the page have to know: which one is open, what is going on there, and what came of those that were said. */
interface OpenVerse {
  key: string; at: Spot; heart: boolean; saying: boolean; outs: readonly Outcome[]; told: ReadonlyMap<number, number>;
  onTell: (id: number, tip: number) => void; onHear: (from?: number, to?: number) => void;
  verse: Pick<VerseProps, 'rec' | 'at' | 'clock' | 'about' | 'onOpen' | 'onHear' | 'onPeek'>; problem: ReactNode;
}
const Open = createContext<OpenVerse>(null!), nothing = () => {}, CLOSED: OpenVerse['verse'] = { rec: IDLE, at: -1, clock: null, about: null, onOpen: nothing, onHear: nothing, onPeek: nothing };
/** A verse that is not open has nothing new to show, as long as nothing came of it. */
const Quiet = memo(Verse);
const drawn = (n: number) => <One n={n} />;
/** A verse, or a part of one, with what there is to say about it. It is written in full whether it is open or not. */
function One({ n }: { n: number }) {
  const o = use(Open), s = useSettings(), tr = useTranslation(s.translation), spot = useMemo(() => numbered(n), [n]), [i, p] = spot, key = keyOf(spot), open = key === o.key;
  const { ws, R } = useMemo(() => wordsIn(spot, s.way), [spot, s.way, s.edition]), plan = useCourse(R), long = pieces(i).length > 1;
  const was = o.outs.find((x) => x.key === key), res = was?.fair && !(open && o.saying) ? was.res : null, tip = was && !(open && o.saying) ? o.told.get(was.id) : undefined, later = i > o.at[0] || (i === o.at[0] && p >= o.at[1]);
  return (
    <Item at={spot} open={open} still={o.saying}>
      <Quiet ws={ws} R={R} plan={plan} quiet={!open} {...(open ? o.verse : CLOSED)} res={res} tip={tip !== undefined && was!.fair ? was!.tips[tip] ?? null : null} fit={ws.length <= 4 ? 1.24 : ws.length <= 7 ? 1.1 : 1} label={title(i)} sign={p === pieces(i).length - 1 ? mark(i) : undefined} veiled={o.heart && later && !(open && o.verse.at >= 0)} firsts={s.firsts && !p} before={was?.fair ? was.res : null} />
      {tip !== undefined ? <div className="panel"><Verdict key={was!.id} o={was!} R={R} i={i} a={pieces(i)[p][0]} chosen={tip} onChoose={(k) => o.onTell(was!.id, k)} onHear={o.onHear} /></div>
        : s.showTranslation && <Meaning t={tr ? tidy(tr[i]) : ''} long={long} />}
      {open && o.problem}
    </Item>
  );
}

/** The translation is there for whole verses only. Below a part of one it is cut short, until it is pressed. */
function Meaning({ t, long }: { t: string; long: boolean }) {
  const [all, setAll] = useState(false);
  return <p className={`trans${long && !all ? ' brief' : ''}`} onClick={long ? () => setAll(!all) : undefined}>{t || '\u00A0'}</p>;
}
/** The verse in the middle, also while the verses are moved. It opens the list of all. */
function Where({ at, passing, still, onClick }: { at: Spot; passing: Passing; still: boolean; onClick: () => void }) {
  const [i, p] = useSyncExternalStore(passing.watch, passing.now) ?? at, n = pieces(i).length, verse = `Verse ${place(i).a}${n > 1 ? `, part ${p + 1} of ${n}` : ''}`;
  return <button className="btn quiet to-list" onClick={onClick} disabled={still} aria-label={`${nameOf(i)} ${verse}. Choose another`}><span className="where"><b>{nameOf(i)}</b> <span className="small muted num">{verse}</span></span><ChevronDown /></button>;
}

/** So many things are named beside the one that is explained. The others are counted. */
const BESIDE = 2;
function Verdict({ o, R, i, a, chosen, onChoose, onHear }: { o: Outcome; R: Reading; i: number; a: number; chosen: number; onChoose: (k: number) => void; onHear: (from: number, to: number) => void }) {
  const { res, tips: ts, pcm } = o, quran = useQuran(), own = usePlayer().own, [kept, setKept] = useState(''), [all, setAll] = useState(false), [fair, setFair] = useState<boolean | null>(null), sample = samples.get(pcm), first = useAttempts().filter((x) => x.tip.length).length < 2;
  const other = o.matches.find(isOther(i));
  if (!o.fair) {
    return (
      <div className="result" role="status">
        {other ? <>
          <h2>That sounded like {title(other.from)}</h2>
          <p className="ar" style={{ fontSize: 26 }}>{quran.verse(other.from)}</p>
          <div className="row wrap"><a className="btn main" href={link(other.from)} data-step="">Go to {ref(other.from)}<ArrowRight /></a></div>
        </> : <div><h2>Not enough was heard</h2><p className="why">Come closer, or slow down.</p></div>}
      </div>
    );
  }
  const t = ts[chosen] as Tip | undefined, lesson = t?.rule && lessonFor(t.rule), others = ts.map((x, k) => [x, k] as const).filter(([, k]) => k !== chosen), few = all ? others.slice(0, 12) : others.slice(0, others.length === BESIDE + 1 ? BESIDE + 1 : BESIDE);
  const from = t ? Math.max(0, t.kind === 'skipped' || t.kind === 'stop' ? t.w - 1 : t.w) : 0, to = t ? Math.min(R.words.length - 1, t.kind === 'skipped' || t.kind === 'extra' || t.kind === 'stop' ? t.w1 + 1 : t.w1) : R.words.length - 1;
  const heard = res.words.slice(from, to + 1).filter((w) => w.t0 >= 0);
  const mine = () => { if (own) stop(); else if (t && heard.length) playOwn(pcm, [Math.min(...heard.map((w) => w.t0)) - 0.12, Math.max(...heard.map((w) => w.t1)) + 0.18]); else playOwn(pcm); };
  const keep = () => void saveFile(`rattil ${ref(i).replace(':', '-')}.wav`, wav(pcm)).then(setKept, () => setKept('It could not be saved'));
  return (
    <div className="result" role="status">
      {t ? <div><h2><Told t={t.title} /></h2>{!t.hold && t.body.length > 0 && <p className="why"><Told t={t.body} /></p>}{lesson && <a className="to-lesson" href={`#/learn/${lesson.id}`}><GraduationCap />{lesson.title}<span className="term"><Quoted t={lesson.term.ar} /></span></a>}</div>
        : <h2 className="row" style={{ color: 'var(--olive)' }}><Check />Nothing to polish</h2>}
      <div className="acts">
        {t?.hold && (
          <div className="compare">
            <span>You</span><Pill family={familyOf[t.hold.rule]} n={t.hold.target} value={t.hold.counts} />
            <span>Rule</span><Pill family={familyOf[t.hold.rule]} n={t.hold.target} value={t.hold.allowed[0] === 2 && t.hold.allowed.length > 1 ? 2 : t.hold.target} />
          </div>
        )}
        <div className="row wrap">
          <button className="btn" onClick={() => onHear(a + from, a + to)} aria-label="Hear the reciter"><Headphones />Reciter</button>
          <button className="btn" onClick={mine} aria-label={own ? 'Stop' : 'Hear yourself'}>{own ? <><Square />Stop</> : <><Volume2 />You</>}</button>
          <button className="btn quiet icon" onClick={keep} aria-label="Save this recording" title="Save this recording"><Download /></button>
        </div>
        {sample && <div className="fairly" role="group" aria-label="Was this judged rightly?"><span className="muted">Judged rightly?</span>{[true, false].map((x) => <button key={String(x)} className="btn quiet icon" aria-pressed={fair === x} onClick={() => { setFair(x); void sample.then((id) => judged(id, x)); }} aria-label={x ? 'Yes' : 'No'} title={x ? 'Yes' : 'No'}>{x ? <ThumbsUp /> : <ThumbsDown />}</button>)}</div>}
      </div>
      {few.length > 0 && <ul className="also">{few.map(([x, k]) => <li key={k}><button onClick={() => onChoose(k)}><Told t={x.title} /></button></li>)}{others.length > few.length && !all && <li><button className="muted" onClick={() => setAll(true)}>{others.length - few.length} more<ChevronDown /></button></li>}</ul>}
      {kept && <p className="small muted">{kept}</p>}
      {t && first && <p className="small muted">Rattil can be wrong. A teacher has the last word.</p>}
    </div>
  );
}
