// Arabic, day by day: what comes back to be recalled, verses that can be read alone, more words, and words that somebody knew before.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Eye } from 'lucide-react';
import { Back, Bar } from '../ui/bar.tsx';
import { Coming } from '../ui/book.tsx';
import { Board, Frame, Main, useOver, useRounds, type Rounds } from '../ui/lesson.tsx';
import { Recall } from '../ui/recall.tsx';
import { Entry, useEnter } from '../ui/step.tsx';
import { ArabicStep, at, HearAll, Meaning, Passage, Reach, Whole } from './ArabicStep.tsx';
import { isRight, Question } from './ArabicRule.tsx';
import { place, useGloss } from '../lib/quran.ts';
import { hush } from '../lib/audio.ts';
import { back } from '../lib/nav.ts';
import { getSettings, save, useSettings } from '../lib/store.ts';
import { begin, got, on, put, to, type Stage } from '../lib/way.ts';
import { stepOf } from '../lib/arabic/course.ts';
import { daysBetween } from '../lib/arabic/fsrs.ts';
import { drill } from '../lib/arabic/moves.ts';
import { answer, due, knewAll, nextDue, readVerse, traceOf } from '../lib/arabic/memory.ts';
import { dice, exampleOf, known, later, optionsOf, reviewOf, versesOf, young, type Gloss, type Unit } from '../lib/arabic/passage.ts';
import { linkTo, reached, SITTING, titleOf, verseName, whatNext } from '../lib/arabic/plan.ts';
import { ruleOf, tasksOf, type Rule, type Task } from '../lib/arabic/rules.ts';
import { A, eachBy, indexOf, label, useArabic, useNoCourse } from '../lib/arabic/word.ts';
import { jot } from '../lib/journal.ts';

/** Everything of the course that is not its first page. */
export function ArabicPage({ at }: { at: string }) {
  const data = useArabic(), all = useGloss(), missing = useNoCourse(), id = stepOf(at), gloss = useMemo(() => (data && all ? eachBy(all) : null), [data, all]);
  useEffect(() => { if (getSettings().school !== 'arabic') save({ school: 'arabic' }); }, []);
  if (!data || !gloss) return <Frame name="Arabic">{missing && <Coming again={missing} />}</Frame>;
  return id === 'review' ? <Review gloss={gloss} /> : id === 'read' ? <Alone gloss={gloss} /> : id === 'words' ? <More gloss={gloss} /> : id === 'known' ? <Known /> : <ArabicStep key={id} id={id} gloss={gloss} />;
}

// --- what comes back
/** Several tasks of one rule count together: `sum` says so with the last of them. */
type Turn = { kind: 'word'; k: number; unit: Unit; item: number; options: number[]; /** It is known well enough to be recalled without any help. */ own: boolean; again?: boolean } | { kind: 'rule'; r: Rule; t: Task; sum: number; again?: boolean };
const ruleTurns = (r: Rule, n: number, rnd: () => number, again = false): Turn[] => tasksOf(r.id, n, rnd, known).map((t, i, l) => ({ kind: 'rule', r, t, sum: i === l.length - 1 ? l.length : 0, again }));
function turnsOf(gloss: Gloss, rnd: () => number): Turn[] {
  return due().filter((d) => d.id[0] !== 'v').slice(0, SITTING).flatMap((d): Turn[] => {
    const name = d.id.slice(2);
    if (d.id[0] === 'r') { const r = ruleOf(name); return r ? ruleTurns(r, 2, rnd) : []; }
    const k = indexOf(name);
    return k < 0 ? [] : [wordTurn(k, gloss, rnd)];
  });
}
function wordTurn(k: number, gloss: Gloss, rnd: () => number): Turn {
  const unit = reviewOf(k, gloss, rnd), item = unit.items.findIndex((x) => x.keys.includes(k));
  return { kind: 'word', k, unit, item, options: optionsOf(unit.items[item], k, [], rnd), own: !young(k) };
}
function Review({ gloss }: { gloss: Gloss }) {
  const r = useRounds();
  return <Sitting key={r.round} gloss={gloss} rounds={r} />;
}
/** One stage from the beginning to the end. */
const whole = (n: number): Stage[] => [{ name: '', from: 0, to: Math.max(0, n - 1) }];
function Sitting({ gloss, rounds }: { gloss: Gloss; rounds: Rounds }) {
  const [rnd] = useState(() => dice(Date.now())), [way, set] = useState(() => begin(turnsOf(gloss, rnd))), [right, setRight] = useState(0), [first] = useState(() => way.moves.filter((t) => t.kind === 'word' || t.sum).length);
  const { n, far, moves } = way, t = moves[n] as Turn | undefined, was = way.got[n], next = () => { hush(); set(on); };
  useOver(rounds, !t);
  /** It counts once. What was forgotten is asked once more at the end, in another place. */
  const graded = (id: string, ok: boolean, again: () => Turn[], helped = false) => {
    if (t?.again) return;
    answer(id, !ok ? 1 : helped ? 2 : 3);
    if (ok) setRight(right + 1); else set((w) => again().reduce((w, x) => put(w, x, w.moves.length), w));
  };
  const word = (pick: number, ok: boolean, helped: boolean) => { set((w) => got(w, pick)); if (t?.kind === 'word') graded(`w:${A.words[t.k][0]}`, ok, () => [{ ...wordTurn(t.k, gloss, rnd), again: true }], helped); };
  const rule = (pick: number, ok: boolean) => {
    set((w) => got(w, pick));
    if (t?.kind !== 'rule' || !t.sum) return;
    const all = ok && Array.from({ length: t.sum - 1 }, (_, i) => n - 1 - i).every((i) => { const x = moves[i]; return x.kind === 'rule' && isRight(x.t, way.got[i]); });
    graded(`r:${t.r.id}`, all, () => ruleTurns(t.r, 1, rnd, true));
  };
  const open = !!t && (n < far || was !== null);
  return (
    <Frame name="Review" sub={t && `${n + 1} of ${moves.length}`} way={way} stages={whole(moves.length)} onStep={(n) => { hush(); set((w) => to(w, n)); }} onNext={open ? next : null}>
      {!t ? <Rest right={right} of={first} onMore={rounds.next} /> : t.kind === 'word' ? <Recall key={n} u={t.unit} item={t.item} k={t.k} options={t.options} own={t.own} was={was} state={(x) => (x.keys.every(known) ? 'none' : 'full')} gloss={gloss} onDone={word} onNext={next} /> : <Question key={n} t={t.t} r={t.r} was={was} gloss={gloss} onDone={rule} onNext={next} />}
    </Frame>
  );
}
/** Enough for now: how it went, and when the next ones come back. */
function Rest({ right, of, onMore }: { right: number; of: number; onMore: () => void }) {
  const next = whatNext(), then = nextDue(), left = due().length, days = then ? Math.round(daysBetween(Date.now(), then.day)) : 0;
  return (
    <Board row={left > 0 ? <button className="btn main wide" onClick={onMore}>Review {Math.min(left, SITTING)} more<ArrowRight /></button> : next.kind === 'step' || next.kind === 'words' ? <a className="btn main wide" href={linkTo(next)} data-step="">{next.kind === 'step' ? titleOf(next.id) : 'More words'}<ArrowRight /></a> : <a className="btn main wide" href="#/learn">Done</a>}>
      <div className="stack loose finished">
        <span className="big-check"><Check /></span>
        <div><h2 className="num">{of ? `${right} of ${of}` : 'Nothing to review'}</h2>{then && left === 0 && <p className="lead muted num">{then.n} {then.n === 1 ? 'comes' : 'come'} back {days === 1 ? 'tomorrow' : `in ${days} days`}</p>}</div>
      </div>
    </Board>
  );
}

// --- verses without any help
const FEW = 5;
/** Verses in which every word is known, the short surahs first. A word that had to be looked up comes back soon. */
function Alone({ gloss }: { gloss: Gloss }) {
  const r = useRounds();
  return <Verses key={r.round} gloss={gloss} rounds={r} />;
}
function Verses({ gloss, rounds }: { gloss: Gloss; rounds: Rounds }) {
  const [way, set] = useState(() => begin(reached().fresh.sort((a, b) => place(b).s - place(a).s || a - b).slice(0, FEW))), { n, far, moves } = way, v = moves[n] as number | undefined;
  useOver(rounds, v === undefined);
  const next = () => { hush(); set(on); }, done = (ok: boolean) => { if (ok) readVerse(v!); hush(); set((w) => on(got(w, ok ? 1 : 0))); };
  return (
    <Frame name="Read alone" sub={v === undefined ? undefined : `${n + 1} of ${moves.length}`} way={way} stages={whole(moves.length)} onStep={(n) => { hush(); set((w) => to(w, n)); }} onNext={n < far ? next : null}>
      {v === undefined ? <Done title={moves.length ? `${way.got.filter((x) => x === 1).length} of ${moves.length} understood` : 'No new verse yet'} /> : <OneVerse key={n} v={v} gloss={gloss} onDone={done} />}
    </Frame>
  );
}
function OneVerse({ v, gloss, onDone }: { v: number; gloss: Gloss; onDone: (ok: boolean) => void }) {
  const [units] = useState(() => versesOf(v, gloss)), [shown, setShown] = useState(false), [peek, setPeek] = useState<string | null>(null), x = at(units, peek), show = () => { setShown(true); setPeek(null); };
  const look = (to: string | null) => { setPeek(to); for (const k of at(units, to)?.keys ?? []) if (traceOf(`w:${A.words[k][0]}`)) answer(`w:${A.words[k][0]}`, 1); };
  const began = useRef(performance.now()), told = (ok: boolean) => { jot({ kind: 'ask', of: `v:${v}`, v, what: 'meaning', by: 'look', right: ok, ms: Math.round(performance.now() - began.current) }); onDone(ok); };
  useEnter(shown ? () => told(true) : show);
  return (
    <Board foot={x && <Entry k={x.keys[0]} item={x} />}
      row={shown ? <><button className="btn wide" onClick={() => told(false)}>Not yet</button><Main onClick={() => told(true)}><Check />Understood</Main></> : <><HearAll units={units} /><Main onClick={show}><Eye />What it says</Main></>}>
      <p className="of-verse small muted num">{verseName(v)}</p>
      {shown ? <Meaning units={units} /> : <Whole units={units} peek={peek} onPeek={look} />}
    </Board>
  );
}

// --- words after the passages
const LOT = 7;
/** Words of the course that no passage has brought, each in a verse of its own. */
function More({ gloss }: { gloss: Gloss }) {
  const r = useRounds();
  return <Passage key={r.round} name="More words" gloss={gloss} rounds={r} end={(words) => <Done title={words ? `${words} new words` : 'All words are met'} more={later().length ? r.next : undefined} />} make={() => {
    const news = later().slice(0, LOT), units = news.map((k) => exampleOf(k, gloss)), fresh = news.map((k, unit) => ({ k, unit, item: units[unit].items.findIndex((x) => x.keys.includes(k)) }));
    return { units, way: begin(drill(units, fresh, dice(Date.now()))), first: news, news };
  }} />;
}

/** At the end of a sitting: what it brought, and the next thing to do. */
function Done({ title, more }: { title: string; more?: () => void }) {
  const next = whatNext(), [r] = useState(reached);
  return (
    <Board row={more ? <button className="btn main wide" onClick={more}>{LOT} more<ArrowRight /></button> : next.kind === 'done' ? <a className="btn main wide" href="#/learn">Done</a> : <a className="btn main wide" href={linkTo(next)} data-step="">{next.kind === 'step' ? titleOf(next.id) : next.kind === 'review' ? 'Review' : 'More words'}<ArrowRight /></a>}>
      <div className="stack loose finished"><span className="big-check"><Check /></span><h2 className="num">{title}</h2><Reach share={r.share} /></div>
    </Board>
  );
}

// --- what somebody knows before they begin
const PAGE = 40;
/** The words of the course, the first ones first. Whoever knows some of them already marks them, and they are not taught any more. */
function Known() {
  const [many, setMany] = useState(PAGE), [on, setOn] = useState<Set<number>>(new Set()), [list] = useState(() => Array.from({ length: A.taught }, (_, k) => k).filter((k) => !known(k)));
  const turn = (k: number) => setOn((o) => { const n = new Set(o); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  return (
    <div className="page">
      <Bar back={<Back to="#/learn" />} title="Words you know" />
      <div className="knowns">{list.slice(0, many).map((k) => <button key={k} className="known" aria-pressed={on.has(k)} onClick={() => turn(k)}><i className="tick">{on.has(k) && <Check />}</i><span>{label(A.words[k][3])}</span><span className="ar">{A.words[k][1]}</span></button>)}</div>
      {many < list.length && <button className="btn quiet" style={{ margin: '18px auto 0', display: 'flex' }} onClick={() => setMany(many + PAGE * 2)}>More words</button>}
      <div className="foot-bar"><button className="btn main wide num" disabled={!on.size} onClick={() => { knewAll([...on].map((k) => A.words[k][0])); back('#/learn'); }}><Check />{on.size > 1 ? `I know these ${on.size}` : on.size ? 'I know this one' : 'Tap what you know'}</button></div>
    </div>
  );
}
