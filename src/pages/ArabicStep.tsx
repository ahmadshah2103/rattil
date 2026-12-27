// A step of the Arabic course: a passage whose words are met, asked for and put back in their places, or a rule (ArabicRule.tsx).
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ArrowRight, Check, Eye, Headphones, RotateCcw, Square, Volume2 } from 'lucide-react';
import { Ar } from '../ui/bits.tsx';
import { Board, Frame, Main, useOver, useRounds, type Rounds } from '../ui/lesson.tsx';
import { Recall } from '../ui/recall.tsx';
import { Asks, Chips, colsOf, Entry, hangsOf, hear, lastOf, Line, Listen, nameOfUnit, useChips, useEnter, useSoon } from '../ui/step.tsx';
import { Say, type State as Look } from '../ui/under.tsx';
import { Said, useNote } from '../ui/note.tsx';
import { place, ref, tidy, useTranslation } from '../lib/quran.ts';
import { hush, play, stop, usePlayer } from '../lib/audio.ts';
import { spokenOf } from '../lib/spoken.ts';
import { getSettings, useSettings } from '../lib/store.ts';
import { answer, knewAll } from '../lib/arabic/memory.ts';
import { afterTest, anew, fits, renewed, repeat, stageOf, startOf, testOf, type Move, type Start, type WordMove } from '../lib/arabic/moves.ts';
import { dice, unitsOf, type Gloss, type Item, type Unit } from '../lib/arabic/passage.ts';
import { doneWith, edition, linkTo, percent, reached, titleOf, whatNext } from '../lib/arabic/plan.ts';
import { shapeOf, says } from '../lib/arabic/form.ts';
import { A } from '../lib/arabic/word.ts';
import { AGAIN, isRule, passageOf, PRAYER } from '../lib/arabic/course.ts';
import { ruleOf } from '../lib/arabic/rules.ts';
import { jot } from '../lib/journal.ts';
import { got, leave, leftAt, on, stagesOf, to, type Way } from '../lib/way.ts';
import { RuleStep } from './ArabicRule.tsx';
import { SayIt } from './ArabicSay.tsx';

export function ArabicStep({ id, gloss }: { id: string; gloss: Gloss }) {
  const r = useRounds();
  if (isRule(id) ? !ruleOf(id) : !passageOf(id) && !PRAYER[id] && !AGAIN[id]) return <Frame name="Arabic"><div className="empty"><p>There is no such step</p><a className="btn" href="#/learn">All steps</a></div></Frame>;
  if (isRule(id)) return <RuleStep key={r.round} id={id} gloss={gloss} rounds={r} end={<Over id={id} words={0} />} />;
  return <Passage key={r.round} id={id} name={titleOf(id)} gloss={gloss} rounds={r} make={() => { const units = unitsOf(id, gloss); return { units, ...startOf(id, units, !!getSettings().steps[id], dice(Date.now())) }; }} end={(words) => <Over id={id} words={words} />} />;
}

interface State extends Start { /** Words that were not known when they were asked for. */ lost: number[]; /** In the test: words whose meaning was not known. */ missed?: number[] }
/** `make` is asked once, when it begins: what is known then decides what is new. With an `id` it is a step of the course. */
export function Passage({ id, name, gloss, make, end, rounds }: { id?: string; name: string; gloss: Gloss; make: () => Start & { units: Unit[] }; /** What comes after the last move, with the number of new words. */ end: (words: number) => ReactNode; rounds: Rounds }) {
  const [{ units, begun }] = useState(() => { const { units, ...start } = make(), left = id ? leftAt<State>(id, edition()) : null; return { units, begun: left && fits(left.way.moves, units) ? { ...left, way: renewed(left.way, units, dice(Date.now())) } : { ...start, lost: [] } }; });
  const [s, set] = useState<State>(begun), [tries, setTries] = useState(0), { way } = s, { n, far, moves } = way, m = moves[n] as Move | undefined, over = !m, was = way.got[n], first = useMemo(() => new Set(s.first), [s.first]);
  const move = (f: (w: Way<Move>) => Way<Move>) => set((s) => ({ ...s, way: f(s.way) }));
  useOver(rounds, over);
  useEffect(() => { if (id && far > 0 && far < moves.length) leave(id, s, edition()); }, [id, s]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = (n: number) => { hush(); move((w) => to(w, n)); };
  /** Whoever knows the passage shows it, and goes on to the tafsir. */
  const test = () => { hush(); set({ ...s, way: testOf(id!, units, dice(Date.now())), lost: [], missed: [] }); }, learn = () => { hush(); set({ ...startOf(id!, units, false, dice(Date.now())), lost: [] }); };
  const testing = !!m && 'test' in m && !!m.test, tested = testing && !(moves[n + 1] && 'test' in moves[n + 1]) && far <= n;
  const next = () => {
    hush();
    if (tested && was !== null) knewAll(s.news.filter((k) => !s.missed!.includes(k)).map((k) => A.words[k][0]));
    if (id && n + 1 === moves.length) doneWith(id);
    set((s) => ({ ...s, ...(tested && { first: s.missed! }), way: on(tested ? afterTest(id!, s.way, units, s.missed!, dice(Date.now())) : s.way) }));
  };
  const missed = (ks: number[]) => set((s) => ({ ...s, missed: [...new Set([...(s.missed ?? []), ...ks])] }));
  const answered = (x: WordMove, pick: number, right: boolean) => {
    if (x.test) { move((w) => got(w, pick)); if (!right) missed([x.k]); return; }
    set((s) => { const way = got(s.way, pick); return right ? { ...s, way } : { ...s, lost: [...s.lost, x.k], way: repeat(way, x) }; });
    if (right && x.last && s.news.includes(x.k)) answer(`w:${A.words[x.k][0]}`, s.lost.includes(x.k) ? 1 : 3);
  };
  const body = () => {
    if (!m) return end(s.news.length);
    const clear = (x: Item) => x.keys.every((k) => !first.has(k)), before = moves.slice(0, n);
    if (m.kind === 'meet') { const met = before.flatMap((x) => (x.kind === 'meet' ? [x.k] : [])); return <Meet key={n} first={id && !n && !getSettings().steps[id] ? <button className="btn know-it" onClick={test}>I know this</button> : undefined} m={m} u={units[m.unit]} onNext={next} state={(x, i) => (i === m.item ? 'new' : x.keys.every((k) => !first.has(k) || met.includes(k)) ? 'full' : 'empty')} />; }
    // In the first round the line fills up again word by word, in the second only what was asked in it.
    if ('k' in m) { const round = before.flatMap((x) => ('k' in x && x.kind !== 'meet' && !!x.recall === !!m.recall ? [x.k] : [])); const all = { u: units[m.unit], was, onDone: (pick: number, ok: boolean) => answered(m, pick, ok), onNext: next, state: (x: Item): Look => (clear(x) || x.keys.every((k) => !first.has(k) || (round.includes(k) && k !== m.k)) ? 'full' : 'empty') };
      return m.kind === 'tap' ? <Find key={n} m={m} {...all} /> : <Recall key={n} {...all} item={m.item} k={m.k} options={m.options ?? [m.k]} own={!!m.recall || !!m.test} gloss={gloss} />; }
    if (m.kind === 'place') return <Place key={`${n}/${tries}`} u={units[m.unit]} was={was !== null} onDone={(at) => { move((w) => got(w, 1)); if (m.test) missed(at); }} onAgain={m.test ? undefined : () => { move((w) => got(w, null)); setTries(tries + 1); }} onNext={next} />;
    if (m.kind === 'read') return <Read key={n} units={units} onNext={next} onAgain={() => { hush(); move((w) => anew(w, units)); setTries(tries + 1); }} />;
    if (m.kind === 'say') return <SayIt key={n} units={units} onNext={next} />;
    return <Notes key={n} units={units} onNext={next} />;
  };
  const open = !!m && (n < far || was !== null || m.kind === 'meet' || m.kind === 'say' || m.kind === 'note');
  return <Frame name={name} course={id ? 'arabic' : undefined} id={id} way={way} stages={stagesOf(moves, stageOf)} onStep={step} onBefore={testing ? learn : undefined} onNext={open ? next : null}>{body()}</Frame>;
}

function Meet({ first, m, u, state, onNext }: { first?: ReactNode; m: WordMove; u: Unit; state: (x: Item, i: number) => Look; onNext: () => void }) {
  const x = u.items[m.item], cols = useMemo(() => colsOf(u, state, m.k), []), said = useRef(false); // eslint-disable-line
  useEffect(() => { if (said.current) return; const id = setTimeout(() => { said.current = true; hear(x); }, 260); return () => clearTimeout(id); }, [x]);
  useEnter(onNext);
  return (
    <Board first={first} foot={<Entry k={m.k} item={x} />} row={<>{(x.v >= 0 || !!spokenOf(x.word)) && <button className="btn icon" onClick={() => hear(x)} aria-label="Hear the word"><Volume2 /></button>}<Main onClick={onNext}>Next<ArrowRight /></Main></>}>
      <Line u={u} cols={cols} focus={m.item} onTap={(i) => hear(u.items[i])} />
    </Board>
  );
}
/** A meaning whose word is looked for in the line. `was`: what was answered before, for whoever looks at it again. */
function Find({ m, u, was, onDone, onNext }: { m: WordMove; u: Unit; was: number | null; onDone: (pick: number, right: boolean) => void; onNext: () => void }) {
  const [pick, setPick] = useState(was), [now, setNow] = useState(false), x = u.items[m.item], isIt = (i: number) => u.items[i].keys.includes(m.k), good = pick !== null && isIt(pick);
  const began = useRef(performance.now()), wordOf = (k: number | undefined) => (k === undefined ? '' : `w:${A.words[k][0]}`);
  const choose = (i: number) => {
    if (pick !== null) return hear(u.items[i]);
    jot({ kind: 'ask', of: wordOf(m.k), ...(x.v >= 0 && { v: x.v, w: x.w }), what: 'word', by: 'choice', right: isIt(i), picked: wordOf(u.items[i].keys[0]), ms: Math.round(performance.now() - began.current) });
    setPick(i); setNow(true); onDone(i, isIt(i)); if (isIt(i)) hear(x);
  };
  const cols = useMemo(() => colsOf(u, (_, i) => (pick === null ? 'later' : i === (good ? pick : m.item) ? 'right' : i === pick ? 'wrong' : 'later'), m.k), [pick]); // eslint-disable-line
  useSoon(good && now, onNext, 950);
  useEnter(onNext, pick !== null);
  return (
    <Board foot={<p className="asked-for" aria-live="polite">{pick === null ? <span>Find the word for <b>“{says(m.k, shapeOf(x, m.k), x.say)}”</b></span> : good ? <span className="verdict yes"><Check />Right</span> : <span>Here it is</span>}</p>} row={<Main onClick={onNext} off={pick === null}>Next<ArrowRight /></Main>}>
      <Line u={u} cols={cols} focus={m.item} onTap={choose} />
    </Board>
  );
}

/** The meanings lie at the foot, and go back under their words, one after another. */
function Place({ u, was, onDone, onAgain, onNext }: { u: Unit; was: boolean; onDone: (/** The words whose meaning was looked for in vain. */ missed: number[]) => void; onAgain?: () => void; onNext: () => void }) {
  const slots = useMemo(() => u.items.flatMap((x, i) => hangsOf(x).flatMap((h, j) => (h.keys && !h.keys.length ? [] : [{ i, j, say: h.say }]))), [u]), all = slots.map((s) => s.say);
  const began = useRef(performance.now()), c = useChips(all, (lost, at) => { jot({ kind: 'ask', of: `v:${u.v}`, v: u.v, ...(u.items[0].v >= 0 && { w: u.items[0].w }), what: 'order', by: 'choice', right: !lost, tries: lost + 1, ms: Math.round(performance.now() - began.current) }); onDone([...new Set(at.flatMap((n) => u.items[slots[n].i].keys))]); }, undefined, was), { at } = c, over = at >= all.length;
  const cols = useMemo(() => colsOf(u, (_, i, j) => { const n = slots.findIndex((s) => s.i === i && s.j === j); return n < at ? 'full' : n === at ? 'ask' : 'empty'; }), [u, at, slots]);
  useEnter(onNext, over);
  return (
    <Board foot={!over && <Chips c={c} all={all} show={(i) => <Say t={all[i]} />} />}
      row={<>{over && onAgain && <button className="btn icon" onClick={onAgain} aria-label="Once more"><RotateCcw /></button>}{over && u.v >= 0 && <Listen v={u.v} from={u.items[0].w} to={u.items[u.items.length - 1].w} />}<Main onClick={onNext} off={!over}>Next<ArrowRight /></Main></>}>
      <Line u={u} cols={cols} focus={over ? u.items.length - 1 : slots[at].i} onTap={(i) => hear(u.items[i])} />
    </Board>
  );
}

/** Some lines without any help. A word that is pressed says what it means. `onPeek`: which words needed that. */
export function Whole({ units, onPeek, peek }: { units: Unit[]; peek: string | null; onPeek: (at: string | null) => void }) {
  const p = usePlayer(), now = (y: Item) => p.on && y.v === p.verse && y.w === p.word; // the word that is being recited
  const lines = units.map((u, i) => u.items.map((y, j) => { const at = `${i}/${j}`; return <Fragment key={at}><button className={now(y) ? 'peek play' : 'peek'} aria-pressed={peek === at} disabled={!y.keys.length} onClick={() => { if (peek !== at && y.v >= 0) jot({ kind: 'peek', v: y.v, w: y.w }); onPeek(peek === at ? null : at); }}><Bare x={y} /></button><Ring x={y} /> </Fragment>; }));
  return <div className="unaided">{units[0].v >= 0 ? <p className="ar">{lines}</p> : lines.map((l, i) => <p key={i} className="ar of-book">{l}</p>)}</div>;
}
const Bare = ({ x }: { x: Item }) => (x.v < 0 ? <span lang="ar">{x.word.text}</span> : <Ar word={x.word} plain pause={false} />);
/** The number of the verse, after its last word. */
const Ring = ({ x }: { x: Item }) => (x.v >= 0 && x.w === lastOf(x.v) ? <span className="end">{place(x.v).a}</span> : null);
/** Each verse with what it says under it. */
export function Meaning({ units }: { units: Unit[] }) {
  const tr = useTranslation(useSettings().translation), by: Unit[][] = [];
  for (const u of units) { const l = by[by.length - 1]; if (l && u.v >= 0 && l[0].v === u.v) l.push(u); else by.push([u]); }
  return <div className="unaided says">{by.map((us, i) => { const v = us[0].v, items = us.flatMap((u) => u.items); return (
    <section key={i}>
      <p className={v < 0 ? 'ar of-book' : 'ar'}>{items.map((x, j) => <Fragment key={j}><Bare x={x} /><Ring x={x} /> </Fragment>)}</p>
      <p>{v < 0 ? us[0].whole : tr ? tidy(tr[v]) : ''}</p>{v >= 0 && items.length <= lastOf(v) && <p className="small muted">The whole verse</p>}
    </section>
  ); })}</div>;
}
export const at = (units: Unit[], peek: string | null): Item | null => { if (!peek) return null; const [i, j] = peek.split('/').map(Number); return units[i].items[j]; };
/** One verse after the other. */
export function HearAll({ units }: { units: Unit[] }) {
  const p = usePlayer(), s = useSettings(), list = units.filter((u) => u.v >= 0), [on, setOn] = useState(-1);
  const from = (i: number) => { const u = list[i]; setOn(i); void play({ reciter: s.reciter, verse: u.v, from: u.items[0].w, to: u.items[u.items.length - 1].w, rate: s.rate }); };
  // When a line has been heard to its end, the next one follows.
  const [was, setWas] = useState(false);
  useEffect(() => { if (was && !p.on && !p.loading && on >= 0) { if (on + 1 < list.length) from(on + 1); else setOn(-1); } setWas(p.on); }, [p.on, p.loading]); // eslint-disable-line
  if (!list.length) return null;
  const live = on >= 0;
  return <button className="btn icon" onClick={() => { if (live) { setOn(-1); setWas(false); stop(); } else from(0); }} aria-label={live ? 'Stop' : 'Listen'}>{live ? <Square /> : <Headphones />}</button>;
}
/** The passage without any help. */
function Read({ units, onNext, onAgain }: { units: Unit[]; onNext: () => void; onAgain: () => void }) {
  const [shown, setShown] = useState(false), [peek, setPeek] = useState<string | null>(null), x = at(units, peek), show = () => { setShown(true); setPeek(null); };
  useEnter(shown ? onNext : show);
  return (
    <Board foot={x && <Entry k={x.keys[0]} item={x} />}
      row={shown ? <><button className="btn wide" onClick={onAgain}>Not yet</button><Main onClick={onNext}><Check />Understood</Main></> : <><HearAll units={units} /><Main onClick={show}><Eye />What it says</Main></>}>
      <h2 style={{ textAlign: 'center' }}>{shown ? 'Did you understand it?' : 'Read it, and understand it'}</h2>
      {shown ? <Meaning units={units} /> : <Whole units={units} peek={peek} onPeek={setPeek} />}
    </Board>
  );
}
/** What a book of tafsir says about it, in short. */
function Notes({ units, onNext }: { units: Unit[]; onNext: () => void }) {
  const verses = [...new Set(units.map((u) => u.v))];
  useEnter(onNext);
  return (
    <Board row={<Main onClick={onNext}><Check />Done</Main>}>
      <h2>What it teaches</h2>
      <div className="stack loose">{verses.map((v, i) => <NoteOf key={v} v={v} last={verses[i - 1] ?? -1} />)}</div>
    </Board>
  );
}
function NoteOf({ v, last }: { v: number; last: number }) {
  const note = useNote(v);
  if (last >= 0 && note.from <= last && note.to > note.from) return null; // one note on several verses
  return <section className="stack tight"><a className="row between plain" href={`#/tafsir/${ref(v).replace(':', '/')}`}><h3 className="num">{nameOfUnit({ v })}</h3><span className="small muted">{note.book?.name}</span></a><Said note={note} short={420} /></section>;
}
/** The step is done: what it brought, and what comes next. */
export function Over({ id, words }: { id: string; words: number }) {
  const [r] = useState(reached), next = whatNext(), count = isRule(id) ? ruleOf(id)!.count : 0;
  return (
    <Board row={next.kind === 'done' ? <a className="btn main wide" href="#/learn">All steps</a> : <a className="btn main wide" href={linkTo(next)} data-step="">{next.kind === 'step' ? titleOf(next.id) : next.kind === 'review' ? `Review ${next.n} ${next.n === 1 ? 'word' : 'words'}` : 'More words'}<ArrowRight /></a>}>
      <div className="stack loose finished">
        <span className="big-check"><Check /></span>
        <div><h2 className="num">{words > 0 ? `${words} new ${words === 1 ? 'word' : 'words'}` : titleOf(id)}</h2>{count > 0 && <p className="lead muted num">You meet it {count.toLocaleString('en')} times in the Quran</p>}</div>
        {!isRule(id) && <Reach share={r.share} />}
      </div>
    </Board>
  );
}
/** How much of the Quran somebody knows, counted in words. */
export const Reach = ({ share, of = 'of the words in the Quran' }: { share: number; of?: string }) => (
  <div className="reach"><b className="num">{percent(share)} %</b><span>{of}</span><div className="meter"><i style={{ width: `${Math.max(1, share * 100)}%` }} /></div></div>
);
