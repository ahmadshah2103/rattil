// A rule of the language: a few examples in which the letters that matter have a colour, and then words of the Quran to try it on.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { Ar, Arabic, Told } from '../ui/bits.tsx';
import { Board, Frame, Main, useOver, type Rounds } from '../ui/lesson.tsx';
import { Asks, hear, Line, useEnter, useSoon } from '../ui/step.tsx';
import { Say, Under, type Col, type Hang } from '../ui/under.tsx';
import { wordsOf } from '../lib/quran.ts';
import { hush } from '../lib/audio.ts';
import { getSettings } from '../lib/store.ts';
import { begin, got, leave, leftAt, on, put, stagesOf, to, type Way } from '../lib/way.ts';
import { answer } from '../lib/arabic/memory.ts';
import { dice, known, type Gloss } from '../lib/arabic/passage.ts';
import { lettersIn, ruleOf, tasksOf, type Choice, type Place, type Rule, type Task } from '../lib/arabic/rules.ts';
import { A, entriesOf, label } from '../lib/arabic/word.ts';
import { doneWith, edition } from '../lib/arabic/plan.ts';
import { jot } from '../lib/journal.ts';

const span = (p: Place) => Array.from({ length: p.b - p.a + 1 }, (_, i) => p.a + i);
const hearAll = (p: Place) => hear({ v: p.v, w: p.a, to: p.b });
/** Some words of a verse as a line, with what hangs from each. `lit`: with the letters that tell in their colour. */
export const colsAt = (id: string, p: Place, lit: boolean, say: (w: number) => Hang): Col[] => {
  const of = lit ? lettersIn(id, p) : [];
  return span(p).map((w, i) => ({ id: `${p.v}/${w}`, word: wordsOf(p.v)[w], lit: lit ? of[i] : undefined, hangs: [say(w)] }));
};

/** All there is to a rule: the examples, the endings it has, and the sentence that says it. */
export function RulePage({ r, onNext }: { r: Rule; onNext: () => void }) {
  const lone = r.show.every((x) => x.a === x.b);
  useEnter(onNext);
  return (
    <Board foot={<div className="rule-card"><h2 className="ar sole">{r.ar}</h2><p><Told t={r.line} /></p></div>} row={<Main onClick={onNext}>Try it<ArrowRight /></Main>}>
      <div className={`shows${lone ? ' lone' : ''}`}>{r.show.map((x, i) => <Example key={i} id={r.id} x={x} say={x.say} />)}</div>
      {r.table && <ul className={r.table.some(([ar, says]) => ar.replace(/\p{M}/gu, '').length + says.length > 17) ? 'endings long' : 'endings'}>{r.table.map(([ar, says]) => <li key={ar + says}><Arabic t={ar} /><span>{says}</span></li>)}</ul>}
    </Board>
  );
}
function Example({ id, x, say }: { id: string; x: Place; say: string[] }) {
  const cols = useMemo(() => colsAt(id, x, true, (w) => ({ say: say[w - x.a] ?? '', state: 'full' })), [id, x, say]);
  return <Under cols={cols} k={0.96} onTap={() => hearAll(x)} />;
}

/** What helps before an answer: what the words mean that are not known yet. Not that of a word which is itself what is asked. */
function hint(t: Task, w: number): Hang {
  const none = { say: '', state: 'none' as const }, full = (say: string) => ({ say, state: 'full' as const }), ks = entriesOf(t.at.v, w), of = lettersIn(t.id, t.at)[w - t.at.a], n = wordsOf(t.at.v)[w].clusters.length;
  if (w === t.focus) return { say: '', state: 'ask' };
  if (t.under && w === t.at.b) return full(t.under);
  if (t.tap || !ks.length || ks.every(known) || of.some((l) => l.a === 0 && l.b >= n - 1)) return none;
  return full(ks.map((k) => label(A.words[k][3]).split(',')[0]).join(' + '));
}
/** After it: the answer hangs from the word, or from the verb when a small word stands before it. Otherwise each word has its own meaning. */
const PAIRS = ['not', 'do', 'time', 'mood'];
function shown(t: Task, w: number, gloss: Gloss): Hang {
  const c = t.choices[t.right], said = !c || 'k' in c || t.focus !== undefined ? '' : 'say' in c ? c.say : /“(.*)”/.exec(t.ask)?.[1] ?? '', { v, a, b } = t.at;
  if (!said || (a < b && !PAIRS.includes(t.id))) return { say: gloss(v, w), state: 'full' };
  return w === b ? { say: said, state: 'full' } : { say: '', state: 'none' };
}
const Words = ({ p }: { p: Place }) => <span className="ar">{span(p).map((w, i) => <span key={w}>{i > 0 && ' '}<Ar word={wordsOf(p.v)[w]} plain pause={false} /></span>)}</span>;
const Option = ({ c }: { c: Choice }): ReactNode => ('say' in c ? <Say t={c.say} /> : 'k' in c ? <><span className="ar">{A.words[c.k][1]}</span><span className="small muted">{label(A.words[c.k][3])}</span></> : <Words p={c.at} />);
/** Whether the answers need a line each. */
const long = (c: Choice) => ('say' in c ? c.say.length > 24 : 'at' in c && wordsOf(c.at.v).slice(c.at.a, c.at.b + 1).reduce((n, w) => n + w.clusters.length + 1, 0) > 15);

export const isRight = (t: Task, pick: number | null) => pick !== null && (t.tap ? t.tap.includes(pick) : pick === t.right);
/** `was`: what was answered before, for whoever looks at it again. */
export function Question({ t, r, was, gloss, onDone, onNext }: { t: Task; r: Rule; was: number | null; gloss: Gloss; onDone: (pick: number, right: boolean) => void; onNext: () => void }) {
  const [pick, setPick] = useState(was), [now, setNow] = useState(false), open = pick === null, which = !t.tap && 'at' in t.choices[0], good = isRight(t, pick);
  const began = useRef(performance.now()), textOf = (c: Choice) => ('say' in c ? c.say : 'k' in c ? `w:${A.words[c.k][0]}` : `v:${c.at.v}/${c.at.a}-${c.at.b}`);
  const choose = (n: number) => {
    if (!open) return;
    jot({ kind: 'ask', of: `r:${r.id}`, v: t.at.v, w: t.focus ?? t.at.a, what: 'rule', by: 'choice', asked: t.ask, wanted: t.tap ? t.tap.join(' ') : textOf(t.choices[t.right]), picked: t.tap ? `${n}` : textOf(t.choices[n]), right: isRight(t, n), ms: Math.round(performance.now() - began.current) });
    setPick(n); setNow(true); onDone(n, isRight(t, n)); hearAll(t.at);
  };
  const cols = useMemo(() => colsAt(t.id, t.at, !open, (w) => {
    // What will hang there after the answer has its room from the beginning, and what hung there before it keeps its own.
    const was = hint(t, w), x = shown(t, w, gloss);
    if (open) return was.say ? { ...was, room: x.say } : { ...x, state: was.state === 'none' && x.say ? 'later' : was.state };
    const state = !t.tap ? x.state : w === pick && !good ? 'wrong' : t.tap.includes(w) ? 'right' : x.state;
    return { ...x, room: was.say, state: state === 'none' && was.say ? 'later' : state };
  }), [t, pick]); // eslint-disable-line
  useSoon(good && now, onNext, 1500);
  useEnter(onNext, !open);
  return (
    <Board foot={<>
      <p className="asked-for" aria-live="polite">{open ? <span><Told t={which ? 'Which one says it?' : t.ask} /></span> : good ? <span className="verdict yes"><Check />Right</span> : <span><Told t={r.line} /></span>}<span className="room" aria-hidden="true"><Told t={r.line} /></span></p>
      {!t.tap && <Asks one={t.choices.some(long)} options={t.choices.map((c, i) => <Option key={i} c={c} />)} right={t.right} picked={pick} onPick={choose} />}
    </>} row={<Main onClick={onNext} off={open}>Next<ArrowRight /></Main>}>
      {which && open ? <p className="wanted"><span className="up" data-s="full"><span className="say"><Say t={/“(.*)”/.exec(t.ask)?.[1] ?? ''} /></span></span></p>
        : <Line u={t.at} cols={cols} focus={t.focus === undefined ? undefined : t.focus - t.at.a} onTap={t.tap && open ? (i) => choose(t.at.a + i) : (i) => hear({ v: t.at.v, w: t.at.a + i })} />}
    </Board>
  );
}

/** A rule as a step of the course: look, and then try. For what was wrong, other words of the same kind come. */
type Move = 'rule' | Task;
interface Trial { way: Way<Move>; /** Tasks for what will be wrong. */ more: Task[]; lost: number }
const TRIES = 6;
export function RuleStep({ id, gloss, end, rounds }: { id: string; gloss: Gloss; /** What comes after the last move. */ end: ReactNode; rounds: Rounds }) {
  const r = ruleOf(id)!, [done] = useState(() => !!getSettings().steps[id]);
  const [s, set] = useState<Trial>(() => leftAt<Trial>(id, edition()) ?? (() => { const all = tasksOf(id, 10, dice(Date.now()), known); return { way: begin<Move>(['rule', ...all.slice(0, TRIES)], done), more: all.slice(TRIES), lost: 0 }; })());
  const { way } = s, { n, far, moves } = way, m = moves[n] as Move | undefined, over = !m;
  useOver(rounds, over);
  useEffect(() => { if (far > 0 && far < moves.length) leave(id, s, edition()); }, [id, s]); // eslint-disable-line react-hooks/exhaustive-deps
  const next = () => {
    hush();
    if (n + 1 === moves.length) { if (!done && far <= n) answer(`r:${id}`, s.lost > 1 ? 1 : 3); doneWith(id); }
    set((s) => ({ ...s, way: on(s.way) }));
  };
  const answered = (pick: number, right: boolean) => set((s) => { const way = got(s.way, pick), [x, ...more] = s.more; return right ? { ...s, way } : { lost: s.lost + 1, more, way: x ? put(way, x, way.moves.length) : way }; });
  const open = !!m && (n < far || m === 'rule' || way.got[n] !== null);
  return (
    <Frame name={r.title} course="arabic" id={id} way={way} stages={stagesOf(moves, (x) => (x === 'rule' ? 'Learn' : 'Try it'))} onStep={(n) => { hush(); set((s) => ({ ...s, way: to(s.way, n) })); }} onNext={open ? next : null}>
      {!m ? end : m === 'rule' ? <RulePage r={r} onNext={next} /> : <Question key={n} t={m} r={r} was={way.got[n]} gloss={gloss} onDone={answered} onNext={next} />}
    </Frame>
  );
}
