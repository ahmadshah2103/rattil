import { Activity, Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ArrowRight, Check, ChevronRight, Headphones, Mic, RotateCcw, Square, Volume2 } from 'lucide-react';
import { TAP, Ar, Arabic, La, Quote, Quoted, Seg, Told, useQuran, useWidth } from '../ui/bits.tsx';
import { Sheet } from '../ui/sheet.tsx';
import { Back, Bar } from '../ui/bar.tsx';
import { Listen } from '../ui/step.tsx';
import { Before, Frame, useOver, useRounds, type Rounds } from '../ui/lesson.tsx';
import { MouthSide, MouthTop } from '../ui/mouth.tsx';
import { MicButton, MicProblem } from '../ui/mic.tsx';
import { useRecital } from '../ui/recital.ts';
import { along, bouncesIn, follow, Lines, stopsOf, useClock, useCourse, useLetters, Verse } from '../ui/lines.tsx';
import { Pill } from '../ui/pill.tsx';
import type { Bead } from '../ui/strand.ts';
import { WordSheet } from '../ui/word.tsx';
import { ArabicHome } from './Arabic.tsx';
import { LESSONS, lessonOf, PATHS, UNITS, wordsFor, type Lesson, type Passage, type Unit } from '../lib/lessons.ts';
import { ALIKE, letterOf, LETTERS, SPOTS, type Letter, type Spot } from '../lib/letters.ts';
import { FORMS, quiz, type Question } from '../lib/quiz.ts';
import { actOf, familyOf } from '../lib/rules.ts';
import { hyphensOf, idx, readingOf, ref, title, useGloss, VERSES, wordsOf } from '../lib/quran.ts';
import { read, type Hold, type Reading, type Rule } from '../lib/tajweed/phonetize.ts';
import { PAUSE, spell, type Word } from '../lib/tajweed/text.ts';
import type { Result } from '../lib/engine/judge.ts';
import { hush, play, playVoice, prepare, readyVoice, stop, usePlayer } from '../lib/audio.ts';
import { chartsOf, nameOf, syllablesOf, wordsWith, type Sound } from '../lib/voice.ts';
import { addAttempt, getSettings, leadOf, save, tally, useSettings } from '../lib/store.ts';
import { tips, type Tip } from '../lib/coach.ts';
import { joined } from '../lib/said.ts';
import { before, whole } from '../lib/spot.ts';
import { begin, got, isLeft, leave, leftAt, on as ahead, stagesOf, to, type Way } from '../lib/way.ts';
import { jot, saidOf } from '../lib/journal.ts';

const done = (id: string) => { jot({ kind: 'done', id }); save({ lessons: { ...getSettings().lessons, [id]: Date.now() } }); };

// --- overview
export function Learn() {
  const s = useSettings();
  return (
    <div className="page">
      <header className="head"><h1>Learn</h1><Seg value={s.school} options={[{ id: 'tajweed', name: 'Tajweed' }, { id: 'arabic', name: 'Arabic' }]} onChange={(school) => save({ school })} label="What to learn" /></header>
      {s.school === 'arabic' ? <ArabicHome /> : <Tajweed />}
    </div>
  );
}
function Tajweed() {
  const s = useSettings();
  const units = UNITS.filter((u) => s.lessons[`read-${u.id}`]).length;
  const next = LESSONS.find((l) => !s.lessons[l.id]);
  return (
    <>
      <div className="duo">
        <section className="card stack">
          <div className="row between"><h2>Read Arabic</h2>{units > 0 && <span className="small muted num">{units} of {UNITS.length}</span>}</div>
          <div className="list">
            {UNITS.map((u) => <a key={u.id} className="item" href={`#/learn/read/${u.id}`}><span className="grow">{u.title}</span><Glimpse t={u.ar} />{s.lessons[`read-${u.id}`] ? <Check style={{ color: 'var(--olive)' }} /> : <ChevronRight />}</a>)}
          </div>
        </section>
        <a className="card stack mouth-card" href="#/learn/letters">
          <MouthSide spot="edge" />
          <h2>Letters and the mouth</h2>
        </a>
      </div>
      {PATHS.map((p) => (
        <section key={p.name} style={{ marginTop: 44 }}>
          <h2 style={{ marginBottom: 12 }}>{p.name}</h2>
          <div className="list cols">
            {p.lessons.map((l) => (
              <a key={l.id} className="item" href={`#/learn/${l.id}`}>
                <Sample l={l} />
                <span className="grow">{l.title}<span className="term"><Quoted t={l.term.ar} /></span></span>
                {s.lessons[l.id] ? <Check style={{ color: 'var(--olive)' }} aria-label="Done" /> : isLeft(l.id) || l === next ? <span className="btn soft" style={{ minHeight: 36 }}>{isLeft(l.id) ? 'Go on' : 'Start'}</span> : <ChevronRight />}
              </a>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
/** What a step of the reading course is about. */
export const Glimpse = ({ t }: { t: string }) => <span className="ar sole glimpse">{t}</span>;
/** The rule as a pill, or as a letter where nothing is held. */
export function Sample({ l }: { l: Lesson }) {
  const n = { six: 6, four: 4, free: 4, two: 2, hum: 2 }[l.family as string];
  const ar = { heavy: 'ص', silent: l.id === 'joining' ? 'ٱ' : l.id === 'clear-n' ? 'نْ' : l.id === 'melting-lr' ? 'نل' : 'ال' }[l.family as string];
  return <span className="sample">{l.id === 'stops' ? <span className="ar sole">{'\u25CC\u06DA'}</span> : l.family === 'bounce' ? <Pill family="bounce" n={1} /> : n ? <Pill family={l.family} n={n} k={0.72} /> : <span className="ar sole" style={{ color: `var(--r-${l.family})` }}>{ar}</span>}</span>;
}

// --- a lesson
export function LessonPage({ id }: { id: string }) {
  const l = lessonOf(id), r = useRounds();
  return l ? <InStages key={`${id}/${r.round}`} l={l} rounds={r} /> : <Missing />;
}
function InStages({ l, rounds }: { l: Lesson; rounds: Rounds }) {
  /** Each verse to look for something in is a move of its own. */
  const names = ['Learn', 'Hear', ...(l.find?.verses ?? []).map((_, k) => `Find/${k}`), 'Say'];
  const [way, set] = useState(() => leftAt<Way<string>>(l.id, names.join()) ?? begin(names, !!getSettings().lessons[l.id])), { n, far } = way, over = n === names.length;
  useOver(rounds, over);
  useEffect(() => { if (far > 0 && far < names.length) leave(l.id, way, names.join()); }, [l, way]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = LESSONS[LESSONS.indexOf(l) + 1], on = () => { hush(); set(ahead); };
  const parts: Record<string, (k: number) => ReactNode> = { Learn: () => <Explain l={l} onNext={on} />, Hear: () => <HearStep l={l} onNext={on} />, Find: (k) => <FindStep l={l} k={k} onNext={on} />, Say: () => <SayStep l={l} onDone={() => { leave(l.id, null); done(l.id); on(); }} /> };
  return (
    <Frame name={l.title} course="tajweed" id={l.id} way={way} stages={stagesOf(names, stageOf)} onStep={(n) => { hush(); set((w) => to(w, n)); }} onNext={n < far || n < 2 ? on : null} loose>
      {/* What was tried in a stage is still there when somebody returns to it. */}
      {names.map((x, i) => i <= far && <Activity key={x} mode={i === n ? 'visible' : 'hidden'}><div className="turn">{parts[stageOf(x)](+x.split('/')[1])}</div></Activity>)}
      {over && (
        <div className="turn">
          <div className="stack loose finished" style={{ paddingTop: 40 }}>
            <span className="big-check"><Check /></span>
            <h2>{l.title}</h2>
            <Foot>{next ? <a className="btn main wide" href={`#/learn/${next.id}`} data-step="">{next.title}<ArrowRight /></a> : <a className="btn main wide" href="#/learn">All lessons</a>}</Foot>
          </div>
        </div>
      )}
    </Frame>
  );
}
const stageOf = (move: string) => move.split('/')[0];
const Foot = ({ children, trio }: { children: ReactNode; /** The microphone, with something at each side. */ trio?: boolean }) => <div className={`foot-bar${trio ? ' trio' : ''}`}>{!trio && <Before />}{children}</div>;

function Explain({ l, onNext }: { l: Lesson; onNext: () => void }) {
  const n = { six: 6, four: 4, free: 4, two: 2, hum: l.rules.length ? 2 : 0 }[l.family as string] ?? 0;
  return (
    <div className="stack loose">
      <h2 className="term"><Quote x={l.term} /></h2>
      <p className="lead"><Told t={l.short} /></p>
      {n > 0 && l.id !== 'stops' && <Counter l={l} n={n} />}
      {l.letters && <div className="row wrap" style={{ gap: 14 }}>{l.letters.map((x) => <div key={x.label} className="glyphs"><span className="small muted">{x.label}</span><span className="ar sole">{x.ar}</span></div>)}</div>}
      <div className="stack prose">{l.body.map((t, k) => <p key={k}><Told t={t} /></p>)}</div>
      {l.id === 'stops' && <Signs />}
      <Foot><button className="btn main wide" onClick={onNext}>Hear it<ArrowRight /></button></Foot>
    </div>
  );
}
function Signs() {
  return <div className="list">{Object.entries(PAUSE).map(([k, v]) => <div key={k} className="item" style={{ minHeight: 58 }}><span className="ar sole" style={{ fontSize: 34, lineHeight: 1.2, width: 54, textAlign: 'center' }}>{`\u25CC${k}`}</span><span className="grow">{v.label}</span></div>)}</div>;
}
/** Feel the length, on a word of the lesson: its pill fills once by itself, and then for as long as it is pressed. */
function Counter({ l, n }: { l: Lesson; n: number }) {
  const s = useSettings(), latin = leadOf(s) === 'latin', root = useRef<HTMLDivElement>(null);
  const it = useMemo(() => {
    for (const p of l.examples) {
      const { verse: v, from, to } = spanOf(p), R = readingOf(v, s.way), h = R.holds.find((x) => x.w >= from && x.w <= to && l.rules.includes(x.rule));
      if (h) return { h, R, ws: wordsOf(v), to: h.c === R.words[h.w].clusters.length - 1 ? Math.min(to, h.w + 1) : h.w };
    }
    return null;
  }, [l, s.way]);
  return it && <CounterCard key={String(latin)} l={l} n={n} root={root} {...it} />;
}
function CounterCard({ l, n, root, h, R, ws, to }: { l: Lesson; n: number; root: RefObject<HTMLDivElement | null>; h: Hold; R: Reading; ws: Word[]; to: number }) {
  const s = useSettings(), find = useLetters(root, ws, R, h.w), words = ws.slice(h.w, to + 1);
  const [t0, setT0] = useState(0), [tried, setTried] = useState<number | null>(null);
  const run = useCallback(() => setT0(performance.now() + 60), []);
  useEffect(() => { const id = setTimeout(run, 700); return () => clearTimeout(id); }, [run]);
  useEffect(() => { if (!t0) return; const id = setTimeout(() => setT0(0), n * 420 + 1500); return () => clearTimeout(id); }, [t0, n]);
  const flow = useMemo(() => (t0 ? () => { const v = (performance.now() - t0) / 420; return { v: Math.max(0, Math.min(n, v)), on: v > 0 && v < n }; } : null), [t0, n]);
  const got = tried === null ? 0 : Math.round(tried);
  return (
    <div className="counter">
      <div className="big">
        {leadOf(s) === 'latin' && <p className="ar" dir="rtl">{words.map((w, k) => <Fragment key={k}><Ar word={w} reading={R.words[h.w + k]} pause={false} /> </Fragment>)}</p>}
        <Lines alone root={root} k={1.8} onTry={setTried} words={words.map((w, k) => ({ la: <La reading={R.words[h.w + k]} />, ar: <Ar word={w} reading={R.words[h.w + k]} pause={false} /> }))}
          beads={[{ id: l.id, w: 0, when: 0, hue: l.family, n, act: l.family === 'hum' ? 'hum' : 'hold', value: 0, flow, letter: find.letter(h.w, h.c, h.rule), onTap: run, name: `${n} counts. Press and keep pressing to try the length.` }]} />
      </div>
      <p className="small muted" aria-live="polite">{tried === null ? 'Press and hold' : tried > n - 0.45 && tried < n + 0.7 ? 'Just right' : `${got} ${got === 1 ? 'count' : 'counts'}, not ${n}`}</p>
    </div>
  );
}

function HearStep({ l, onNext }: { l: Lesson; onNext: () => void }) {
  useEffect(() => { let here = true; void prepare(l.examples.map(spanOf), () => here); return () => { here = false; }; }, [l]);
  return (
    <div className="stack loose">
      <div className="stack">{l.examples.map((p) => <Example key={p.join()} p={p} rules={l.rules} />)}</div>
      <Foot><button className="btn main wide" onClick={onNext}>{l.find ? 'Find it' : 'Say it'}<ArrowRight /></button></Foot>
    </div>
  );
}
/** The verse of a passage, and its first and last word. */
const spanOf = ([s, a, from = 0, to]: Passage) => { const v = idx(s, a); return { verse: v, from, to: to ?? wordsOf(v).length - 1 }; };
/** Some words to hear. The pills hang from the script that leads, and the other one is there without them. Only those of the rules of the lesson are shown. */
function Example({ p, rules }: { p: Passage; rules: Rule[] }) {
  const s = useSettings(), latin = leadOf(s) === 'latin', player = usePlayer(), gloss = useGloss(), root = useRef<HTMLDivElement>(null);
  const { verse: v, from, to } = spanOf(p), ws = wordsOf(v), R = readingOf(v, s.way), at = ws.map((_, w) => w).slice(from, to + 1);
  const mine = player.on && player.verse === v && player.word >= from - 1 && player.word <= to;
  const plan = useCourse(R), clock = useClock(v), find = useLetters(root, ws, R, from), here = (w: number) => w >= from && w <= to;
  const stops = useMemo(() => stopsOf(plan, find, (w) => w >= from && w <= to, from), [plan, find, from, to]), where = useMemo(() => (clock ? along(clock, plan) : null), [clock, plan]);
  const beads: Bead[] = [
    ...R.holds.flatMap((h, j) => (here(h.w) && rules.includes(h.rule) ? [{ id: `h${j}`, w: h.w - from, when: plan.holds[j].w + plan.holds[j].a, end: plan.holds[j].w + plan.holds[j].b, hue: familyOf[h.rule], n: h.target, act: actOf(h), value: 0, flow: clock ? follow(clock, plan.holds[j], h.target) : null, letter: find.letter(h.w, h.c, h.rule) }] : [])),
    ...plan.bounces.flatMap((b, j) => (here(b.at) && rules.includes('qalqalah') ? [{ id: `b${j}`, w: b.at - from, when: b.w + b.a, end: b.w + b.b, hue: 'bounce' as const, n: 1, act: 'bounce', bounce: true, value: 0, flow: clock ? follow(clock, b, 1) : null, letter: find.letter(b.at, b.c, 'qalqalah') }] : [])),
  ];
  const width = useWidth();
  const lines = <Lines alone={latin || width <= 860 || width * 0.3 - 46} root={root} words={at.map((w) => ({ la: <La reading={R.words[w]} />, ar: <Ar word={ws[w]} reading={R.words[w]} pause={false} /> }))} beads={beads} stops={stops} where={where} />;
  return (
    <button className={`example${latin ? '' : ' hung'}${mine ? ' on' : ''}`} onClick={() => (mine ? stop() : void play({ reciter: s.reciter, verse: v, from, to, rate: s.rate }))} aria-label={`${at.map((w) => ws[w].text).join(' ')}${s.showLatin ? ` ${at.map((w) => R.words[w].say).join(' ')}` : ''}. Hear it.`}>
      <span className="what">
        <span className="ear"><Volume2 /></span>
        <span className="grow">
          {latin ? lines : s.showLatin && <span className="la">{at.map((w, k) => <Fragment key={w}>{k ? ' ' : ''}<La reading={R.words[w]} /></Fragment>)}</span>}
          <span className="small muted">{gloss ? at.map((w) => gloss(v, w)).join(' ') : ''} <span className="faint num">{ref(v)}</span></span>
        </span>
      </span>
      {latin ? <span className="ar">{at.map((w) => <Fragment key={w}><Ar word={ws[w]} reading={R.words[w]} pause={false} /> </Fragment>)}</span> : <span className="hang">{lines}</span>}
    </button>
  );
}

function FindStep({ l, k, onNext }: { l: Lesson; k: number; onNext: () => void }) {
  const s = useSettings(), f = l.find!;
  const [on, setOn] = useState<Set<number>>(new Set()), [shown, setShown] = useState(false);
  const v = idx(...f.verses[k]), ws = wordsOf(v), R = readingOf(v, s.way), { target, near } = useMemo(() => wordsFor(l, R), [l, R]);
  const missed = [...target].filter((w) => !on.has(w)).length, extra = [...on].filter((w) => !target.has(w) && !near.has(w)).length;
  const right = missed === 0 && extra === 0, last = k === f.verses.length - 1, began = useRef(performance.now());
  const root = useRef<HTMLDivElement>(null), find = useLetters(root, ws, R);
  const pick = (i: number) => setOn((o) => { const n = new Set(o); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  const stateOf = (i: number) => (!shown ? (on.has(i) ? 'picked' : '') : target.has(i) ? (on.has(i) ? 'good' : 'point') : on.has(i) && !near.has(i) ? 'point wrong' : '');
  const inArabic = (w: Word, i: number) => <Ar word={w} reading={shown ? R.words[i] : undefined} pause={false} />;
  return (
    <div className="stack loose">
      <h2><Told t={f.task} /></h2>
      <Lines key={v} root={root} fit={1.1} label={title(v)} onWord={shown ? undefined : pick} live={shown} ticked={(i) => on.has(i)} words={ws.map((w, i) => ({ ar: inArabic(w, i), la: <span>{R.words[i].say}</span>, state: stateOf(i) }))}
        beads={!shown ? [] : ws.flatMap((_, i) => { const hit = target.has(i), picked = on.has(i), [hue, act] = hit && !picked ? ['amber', 'here too'] as const : picked && !hit && !near.has(i) ? ['red', 'not here'] as const : [null, '']; return hue ? [{ id: `t${i}`, w: i, when: i, hue, n: 0, act, value: 0, letter: find.under(i) }] : []; })} />
      <p className={`verdict${shown ? (right ? ' yes' : ' no') : ''}`} aria-live="polite">{shown ? (right ? <><Check />All of them</> : missed ? `${missed} left` : `${extra} too many`) : '\u00A0'}</p>
      <Foot>{shown
        ? <><Listen v={v} /><button className="btn main wide" onClick={onNext}>{last ? 'Say it' : 'Next verse'}<ArrowRight /></button></>
        : <button className="btn main wide" onClick={() => { jot({ kind: 'ask', of: `l:${l.id}`, v, what: 'rule', by: 'choice', wanted: [...target].join(' '), picked: [...on].sort((a, b) => a - b).join(' '), right, ms: Math.round(performance.now() - began.current) }); setShown(true); }} disabled={!on.size}>Check</button>}</Foot>
    </div>
  );
}

function SayStep({ l, onDone }: { l: Lesson; onDone: () => void }) {
  const s = useSettings(), player = usePlayer(), v = idx(...l.say), ws = wordsOf(v);
  const R = useMemo(() => read(ws, { way: s.way, hyphens: hyphensOf(v) }), [ws, s.way, v]), plan = useCourse(R), clock = useClock(v);
  const [res, setRes] = useState<Result | null>(null), [list, setList] = useState<Tip[]>([]), [open, setOpen] = useState<number | null>(null);
  /** What was heard, for the times when only a part is said again. */
  const last = useRef<{ res: Result; seconds: number } | null>(null);
  const settle = useCallback((x: Result | null, pcm: Int16Array, part = false) => {
    const old = part ? last.current : null, r = x && old ? joined(old.res, x, old.seconds) : x;
    last.current = r && { res: r, seconds: (old?.seconds ?? 0) + pcm.length / 16000 };
    setRes(r);
    if (!r) return;
    if (x) jot(saidOf(x, { v, from: 0, to: ws.length - 1, heart: false, free: part, some: part, rules: tally(x, bouncesIn(R, ws.length)) }));
    setList(tips(ws, R, r));
    const good = r.words.filter((w) => w.status === 'ok').length;
    if (!old && good && r.fit > 0.5) void addAttempt({ id: Date.now(), verse: v, to: v, part: 0, mode: 'practice', words: ws.length, good, rules: tally(r, bouncesIn(R, ws.length)), tip: tips(ws, R, r)[0]?.title ?? '', pace: r.pace, seconds: r.seconds, audio: true }, pcm);
  }, [ws, R, v]);
  const rec = useRecital(useCallback((r: Result | null, _m: unknown, pcm: Int16Array) => settle(r, pcm), [settle]), { over: (o) => settle(o.result, o.pcm, o.part) }, open !== null);
  const poor = !!res && (res.fit < 0.45 || !res.words.some((w) => w.times > 0));
  const words = list.filter((t) => ['skipped', 'changed', 'unfinished'].includes(t.kind));
  const mine = list.filter((t) => t.rule && l.rules.includes(t.rule) || (l.id === 'clear-n' && t.kind === 'letter'));
  const tip = poor ? null : words[0] ?? mine[0] ?? null, fine = !!res && !poor && !tip;
  const hearing = player.on && player.verse === v, once = rec.phase !== 'idle' && !rec.flows, told = !!res && !rec.saying, hear = () => void play({ reciter: s.reciter, verse: v, rate: s.rate });
  return (
    <div className="stack loose">
      {l.heard === false && <p className="muted">Rattil cannot judge this rule. Compare yourself with the reciter.</p>}
      <Verse ws={ws} R={R} plan={plan} rec={rec} res={poor || !told ? null : res} tip={told ? tip : null} at={hearing ? player.word : -1} clock={clock} fit={1.1} label={title(v)} onOpen={setOpen} onHear={(from, to) => void play({ reciter: s.reciter, verse: v, from, to, rate: s.rate })} />
      <div className="stack" style={{ justifyItems: 'center', textAlign: 'center' }} aria-live="polite">
        <MicProblem r={rec} />
        {rec.phase === 'checking' ? <p className="muted">Checking…</p> : rec.phase === 'listening' && !told ? <p className="muted">{rec.still === 'deaf' ? 'No sound comes from the microphone' : 'Listening…'}</p>
          : poor ? <p className="muted">Not enough was heard. Come closer, or slow down.</p>
            : tip ? <div><h2><Told t={tip.title} /></h2>{tip.body.length > 0 && <p className="muted" style={{ marginTop: 4 }}><Told t={tip.body} /></p>}</div>
              : fine ? <p className="verdict yes"><Check />{l.heard === false ? 'Every word was there' : 'Just right'}</p> : <p className="muted">{TAP} to recite</p>}
      </div>
      <Foot trio>
        <button className="btn quiet" onClick={hearing ? stop : hear} disabled={once} aria-pressed={hearing}>{hearing ? <Square /> : <Headphones />}{hearing ? 'Stop' : 'Listen'}</button>
        <MicButton r={rec} onStart={() => { setRes(null); setList([]); last.current = null; void (s.auto ? rec.start(null, { follow: { verses: [whole(v)], k: 0, free: before() } }) : rec.start([spell(ws)])); }} />
        {once ? <button className="btn quiet" onClick={rec.cancel}>Cancel</button> : <button className={`btn ${fine ? 'main' : 'quiet'}`} onClick={onDone}>{res ? 'Finish' : 'Skip'}</button>}
      </Foot>
      <WordSheet at={open === null ? null : { verse: v, w: open }} onClose={() => setOpen(null)} practise={false} />
    </div>
  );
}
const Missing = () => <div className="page"><div className="empty"><p>There is no such lesson</p><a className="btn" href="#/learn">All lessons</a></div></div>;

// --- letters and the mouth
export function Letters({ at }: { at?: string }) {
  const first = at ? letterOf(at) : undefined;
  const [open, setOpen] = useState<Letter | null>(first ?? null), [spot, setSpot] = useState<Spot>(first?.spot ?? 'edge');
  const show = (l: Letter) => { setSpot(l.spot); setOpen(l); void playVoice([nameOf(l).id]); };
  const here = LETTERS.filter((l) => l.spot === spot);
  return (
    <div className="page">
      <Bar back={<Back to="#/learn" />} title="Letters and the mouth" />
      <section className="card mouth-map">
        <MouthSide spot={spot} onPick={setSpot} nasal={spot === 'nose'} heavy={here.length > 0 && here.every((l) => l.heavy)} />
        <div className="stack" aria-live="polite">
          <h2>{SPOTS[spot]}</h2>
          {here.length > 0 ? <div className="row wrap">{here.map((l) => <button key={l.ar} className={`letter${l.heavy ? ' heavy' : ''}`} style={{ width: 84 }} onClick={() => show(l)}><Arabic t={l.ar} /><span>{l.la}</span></button>)}</div>
            : <p className="muted">{spot === 'nose' ? 'The hum of n and m' : ''}</p>}
          {['side', 'edge', 'tip-n', 'tip-r', 'roots', 'teeth', 'middle', 'back', 'back-front'].includes(spot) && <figure className="stack tight"><div style={{ maxWidth: 190 }}><MouthTop spot={spot} /></div><figcaption className="small muted">Seen from below</figcaption></figure>}
        </div>
      </section>
      <h2 style={{ margin: '36px 0 14px' }}>All the letters</h2>
      <div className="letters">{LETTERS.map((l) => <button key={l.ar} className={`letter${l.heavy ? ' heavy' : ''}`} onClick={() => show(l)}><Arabic t={l.ar} /><span>{l.la}</span></button>)}</div>
      <Sheet open={!!open} onClose={() => { hush(); setOpen(null); }} label="Letter" title={open && <>{open.name}<span className="muted">{open.la}{open.heavy ? ', always heavy' : ''}</span></>}>{open && <LetterBody l={open} onPick={show} />}</Sheet>
    </div>
  );
}
/** A sound of the teacher on a button. `big`: a letter or a syllable, with room around it. */
function Tile({ x, sub, heavy, onPlay, children }: { x: Sound; /** How it is read. */ sub?: string; heavy?: boolean; onPlay?: () => void; children?: ReactNode }) {
  const { on, voice } = usePlayer(), now = on && voice === x.id;
  return <button className={`letter${heavy ? ' heavy' : ''}${now ? ' on' : ''}`} data-voice={x.id} aria-label={`${x.ar} ${x.la}. Hear it.`} onClick={() => { onPlay?.(); void playVoice([x.id]); }}>{children ?? <Arabic t={x.ar} />}<span>{sub ?? x.la}</span></button>;
}
function LetterBody({ l, onPick }: { l: Letter; onPick: (l: Letter) => void }) {
  const alike = [...new Set(ALIKE.filter((g) => g[0] === l.ar || g.includes(l.ar)).flat())].filter((x) => x !== l.ar).slice(0, 4).map(letterOf).filter((x) => !!x);
  const quran = useQuran(), { on, voice } = usePlayer(), words = useMemo(() => wordsWith(l), [l]), name = nameOf(l), sounds = syllablesOf(l, 'short');
  return (
    <>
      <button className={`glyph${on && voice === name.id ? ' on' : ''}`} aria-label={`${l.ar} ${l.name}. Hear it.`} onClick={() => void playVoice([name.id])}><span className="ar sole">{l.ar}</span><Volume2 /></button>
      <p style={{ textAlign: 'center' }}><Told t={l.how} /></p>
      <MouthSide spot={l.spot} heavy={l.heavy} nasal={l.ar === 'م' || l.ar === 'ن'} label={SPOTS[l.spot]} />
      <p className="small muted" style={{ textAlign: 'center', marginTop: -14 }}>{SPOTS[l.spot]}</p>
      {sounds.length > 0 && <section className="stack tight"><h3>With a vowel</h3><div className="syl">{sounds.map((x) => <Tile key={x.id} x={x} heavy={l.heavy} />)}</div></section>}
      {l.ar !== 'ء' && <section className="stack tight"><h3>How it joins</h3><div className="forms">{FORMS(l).map((f) => <div key={f.name}><Arabic t={f.ar} /><br />{f.name}</div>)}</div></section>}
      <section className="stack tight"><h3>In a word</h3><div className="row wrap">{words.map((x) => <button key={x.id} className={`btn${on && voice === x.id ? ' soft' : ''}`} style={{ minHeight: 60 }} aria-label={`${x.ar} ${x.la}. Hear it.`} onClick={() => void playVoice([x.id])}><Volume2 /><span className="ar" style={{ fontSize: 27, lineHeight: 1.5 }}>{quran.words([x.word])}</span></button>)}</div></section>
      {alike.length > 0 && <section className="stack tight"><h3>Easily mixed up with</h3><div className="row wrap">{alike.map((x) => <button key={x.ar} className={`letter${x.heavy ? ' heavy' : ''}`} style={{ width: 84 }} onClick={() => onPick(x)}><Arabic t={x.ar} /><span>{x.la}</span></button>)}</div></section>}
    </>
  );
}

// --- the reading course
/** What there is to hear before the questions: one table, or a few to choose from. */
function Tables({ u, onNext, of }: { u: Unit; onNext: () => void; /** How many questions follow. */ of: number }) {
  const list = useMemo(() => chartsOf(u.id), [u.id]), [id, pick] = useState(list[0]?.id ?? ''), chart = list.find((c) => c.id === id), several = list.length > 1;
  const { on, voice, all } = usePlayer(), root = useRef<HTMLDivElement>(null), last = useRef(''), [open, setOpen] = useState<Letter | null>(null), [near, setNear] = useState<Letter | null>(null);
  const ids = useMemo(() => chart?.sets.flat().map((x) => x.id) ?? [], [chart]);
  useEffect(() => { // what is said stays in view
    if (!on || !voice) return;
    last.current = voice;
    if (all) root.current?.querySelector(`[data-voice="${voice}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [on, voice, all]);
  /** From the one that was heard last, or from the first. */
  const hearAll = () => { if (all) { stop(); return; } const i = ids.indexOf(last.current); void playVoice(ids.slice(i > 0 && i < ids.length - 1 ? i : 0)); };
  const heavy = (x: Sound) => !!LETTERS.find((l) => x.id.startsWith(nameOf(l).id) && !x.id.includes('-'))?.heavy;
  return (
    <div className="stack loose">
      {several && <Seg label="Sounds" value={id} options={list.map((c) => ({ id: c.id, name: c.sign, label: c.name }))} onChange={(x) => { hush(); pick(x); }} />}
      <div className="stack prose">{(several ? [u.body[list.indexOf(chart!)]] : u.body).map((t) => <p key={t}><Told t={t} /></p>)}</div>
      {chart && <div ref={root} className={`sounds${u.id === 'shapes' ? ' joins' : u.id === 'letters' ? '' : ` signed by${chart.sets[0].length}`}`}>{chart.sets.map((set) => {
        const l = LETTERS.find((l) => l.ar === set[0].ar);
        if (u.id === 'shapes' && l) return <Tile key={l.ar} x={set[0]} sub={l.la} heavy={l.heavy}><Arabic t={[...new Set(FORMS(l).slice(l.joins === false || l.ar === 'ء' ? 0 : 1).map((f) => f.ar))].join(' ')} /></Tile>;
        if (set.length === 1) return <Tile key={set[0].id} x={set[0]} sub={l?.la} heavy={l?.heavy} onPlay={l && (() => setNear(l))} />;
        return <div key={set[0].id} className="syl">{set.map((x) => <Tile key={x.id} x={x} heavy={heavy(x)} />)}</div>;
      })}</div>}
      <Foot>
        {near && u.id === 'letters' && <button className="near-letter" onClick={() => setOpen(near)}><Arabic t={near.ar} /><span><b>{near.name}</b> <Told t={near.how} /></span><ChevronRight /></button>}
        {ids.length > 1 && <button className="btn icon" onClick={hearAll} aria-label={all ? 'Stop' : 'Hear all, with time to repeat each'}>{all ? <Square fill="currentColor" /> : <Volume2 />}</button>}
        <button className="btn main wide" onClick={onNext}>Try {of} questions<ArrowRight /></button>
      </Foot>
      <Sheet open={!!open} onClose={() => { hush(); setOpen(null); }} label="Letter" title={open && <>{open.name}<span className="muted">{open.la}{open.heavy ? ', always heavy' : ''}</span></>}>{open && <LetterBody l={open} onPick={(l) => { setNear(l); setOpen(l); void playVoice([nameOf(l).id]); }} />}</Sheet>
    </div>
  );
}
export function ReadPage({ id }: { id: string }) {
  const u = UNITS.find((x) => x.id === id), r = useRounds();
  return u ? <UnitPage key={`${id}/${r.round}`} u={u} rounds={r} /> : <Missing />;
}
/** Enough of the answers were right. */
const ENOUGH = 0.6;
function UnitPage({ u, rounds }: { u: Unit; rounds: Rounds }) {
  const id = `read-${u.id}`, fresh = () => begin<Question | null>([null, ...quiz(u.id)]);
  const [way, set] = useState(() => leftAt<Way<Question | null>>(id, 'v2') ?? fresh()), { n, far, moves, got: picks } = way, q = moves[n] as Question | null | undefined, over = n === moves.length, of = moves.length - 1;
  const right = moves.filter((x, i) => x && picks[i] === x.right).length, good = right >= of * ENOUGH, after = UNITS[UNITS.indexOf(u) + 1];
  useOver(rounds, over);
  useEffect(() => { if (far > 0 && far < moves.length) leave(id, way, 'v2'); }, [id, way]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = () => { hush(); if (n + 1 === moves.length) { leave(id, null); if (good) done(id); } set(ahead); };
  const open = !over && (n < far || !q || picks[n] !== null);
  return (
    <Frame name={u.title} course="tajweed" id={id} way={way} stages={stagesOf(moves, (x) => (x ? 'Try it' : 'Learn'))} onStep={(n) => { hush(); set((w) => to(w, n)); }} onNext={open ? next : null} loose>
      <div className="turn" key={n}>
        {over ? (
          <div className="stack loose finished" style={{ paddingTop: 40 }}>
            <span className="big-check num">{right}/{of}</span>
            <h2>{right === of ? 'All right' : good ? 'Well done' : 'Another round?'}</h2>
            <Foot>{good ? <button className="btn icon" onClick={() => set(ahead(fresh()))} aria-label="Again"><RotateCcw /></button> : <button className="btn main wide" onClick={() => set(ahead(fresh()))}><RotateCcw />Again</button>}{good && (after ? <a className="btn main wide" href={`#/learn/read/${after.id}`} data-step="">{after.title}<ArrowRight /></a> : <a className="btn main wide" href="#/recite/1/1"><Mic />Recite al-Fātiḥah</a>)}</Foot>
          </div>
        ) : q ? <Quiz q={q} was={picks[n]} onPick={(x) => set((w) => got(w, x))} onNext={next} last={n === of} /> : <Tables u={u} onNext={next} of={of} />}
      </div>
    </Frame>
  );
}
/** `was`: what was answered before, for whoever looks at it again. */
function Quiz({ q, was, onPick, onNext, last }: { q: Question; was: number | null; onPick: (n: number) => void; onNext: () => void; last: boolean }) {
  const heard = useRef(false), { on } = usePlayer(), open = was === null, right = was === q.right, hear = () => void playVoice([q.sound]);
  useEffect(() => readyVoice(q.sound), [q.sound]);
  useEffect(() => { if (q.listen && open && !heard.current) { heard.current = true; hear(); } }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const began = useRef(performance.now()), textOf = (o: Question['options'][number]) => o.ar ?? o.la ?? '';
  const choose = (n: number) => {
    if (!open) return;
    jot({ kind: 'ask', of: `s:${q.sound}`, what: 'sound', by: 'choice', asked: q.listen ? q.ask : `${q.ask} ${q.ar ?? q.la ?? ''}`, wanted: textOf(q.options[q.right]), picked: textOf(q.options[n]), right: n === q.right, ms: Math.round(performance.now() - began.current) });
    onPick(n); if (!q.listen) hear();
  };
  useEffect(() => {
    const f = (e: KeyboardEvent) => { const n = +e.key - 1; if (e.metaKey || e.ctrlKey || document.querySelector('dialog[open]')) return; if (!open) { if (e.key === 'Enter' && !(e.target as HTMLElement).closest('button, a')) onNext(); } else if (n >= 0 && n < q.options.length) choose(n); };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  });
  return (
    <div className="stack loose">
      <header style={{ textAlign: 'center' }}><p className="muted">{q.ask}</p></header>
      <div className="quiz-show">
        {q.listen ? <button className={`hear-it${on ? ' on' : ''}`} onClick={hear} aria-label="Hear it again"><Volume2 /></button> : q.ar ? <Arabic t={q.ar} /> : <span className="la">{q.la}</span>}
      </div>
      <div className="answers">{q.options.map((o, n) => <button key={n} className={`answer${open ? '' : n === q.right ? ' right' : n === was ? ' wrong' : ' out'}`} onClick={() => choose(n)} disabled={!open}>{o.ar ? <Arabic t={o.ar} /> : o.la}</button>)}</div>
      <p className={`verdict${open ? '' : right ? ' yes' : ' no'}`} aria-live="polite">{open ? '\u00A0' : right ? <><Check /><span>Right. {q.note && <Told t={q.note} />}</span></> : <span>It is <Arabic t={q.options[q.right].ar ?? q.ar!} /> {q.options[q.right].la ?? q.la ?? (typeof q.note === 'string' && q.note)}</span>}</p>
      <Foot>{!open && !q.listen && <button className="btn icon" onClick={hear} aria-label="Hear it"><Volume2 /></button>}<button className="btn main wide" onClick={onNext} disabled={open}>{last ? 'Finish' : 'Next'}<ArrowRight /></button></Foot>
    </div>
  );
}
