// The frame of a lesson: its name and its place among the others, the stages it has, and the way back under the thumb. Stages that were
// tried stay open. All lessons stand beside it on a wide screen, and behind its name on a phone.
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ArrowLeft, Check, ChevronDown } from 'lucide-react';
import { Back } from './bar.tsx';
import { Arabic, useWidth } from './bits.tsx';
import { toTop } from './screen.tsx';
import { Sheet } from './sheet.tsx';
import { hush } from '../lib/audio.ts';
import { closeEar } from '../lib/ear/client.ts';
import { PATHS, UNITS } from '../lib/lessons.ts';
import { useSettings, type Settings } from '../lib/store.ts';
import { linkOf, PRAYER, ROUNDS, sorted } from '../lib/arabic/course.ts';
import { titleOf } from '../lib/arabic/plan.ts';
import { SIGN } from '../lib/arabic/rules.ts';
import { doorOf, isLeft, shareOf, type Stage, type Way } from '../lib/way.ts';

export type Course = 'arabic' | 'tajweed';
interface Row { id: string; title: string; href: string; done: boolean; sign?: string }
interface Part { name: string; rows: Row[] }
/** All lessons of a course, in the order somebody has chosen. */
export function partsOf(course: Course, s: Settings): Part[] {
  if (course === 'arabic') return ROUNDS.map((r) => ({ name: r.name, rows: sorted(r.steps, s.route).map((id) => ({ id, title: titleOf(id), href: linkOf(id), done: !!s.steps[id], sign: SIGN[id] ?? PRAYER[id]?.sign })) }));
  return [
    { name: 'Read Arabic', rows: UNITS.map((u) => ({ id: `read-${u.id}`, title: u.title, href: `#/learn/read/${u.id}`, done: !!s.lessons[`read-${u.id}`], sign: u.ar })) },
    ...PATHS.map((p) => ({ name: p.name, rows: p.lessons.map((l) => ({ id: l.id, title: l.title, href: `#/learn/${l.id}`, done: !!s.lessons[l.id] })) })),
  ];
}
/** Where a lesson stands: “The prayer · 5 of 35”. */
export function whereOf(course: Course, s: Settings, id: string): string {
  for (const p of partsOf(course, s)) { const i = p.rows.findIndex((r) => r.id === id); if (i >= 0) return `${p.name} · ${i + 1} of ${p.rows.length}`; }
  return '';
}

/** From so many pixels on there is room for the list beside the lesson. */
const WIDE = 1100;
/** How far the list beside a lesson was scrolled. The next lesson finds it like that. */
let scrolled = 0;
function Outline({ course, now, rail }: { course: Course; now: string; rail?: boolean }) {
  const s = useSettings(), ref = useRef<HTMLElement>(null), parts = useMemo(() => partsOf(course, s), [course, s.steps, s.lessons, s.route]); // eslint-disable-line react-hooks/exhaustive-deps
  const show = () => {
    const box = ref.current?.closest<HTMLElement>('.rail, .in'), el = ref.current?.querySelector('[aria-current]');
    if (!box || !el || !box.clientHeight) return;
    if (rail) box.scrollTop = scrolled;
    const a = el.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (a.top < b.top + 60 || a.bottom > b.bottom - 60) box.scrollTop += a.top - b.top - b.height * 0.4;
  };
  useLayoutEffect(show, [now]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(show, [now]); // eslint-disable-line react-hooks/exhaustive-deps -- a sheet is only open after the first
  return (
    <nav ref={ref} className="outline" aria-label="Lessons">
      {parts.map((p) => {
        const n = p.rows.filter((r) => r.done).length;
        return (
          <details key={p.name} open={course === 'tajweed' || p.rows.some((r) => r.id === now) || undefined}>
            <summary><span>{p.name}</span><span className="small muted num">{n === p.rows.length ? <Check aria-label="Done" /> : `${n} of ${p.rows.length}`}</span><ChevronDown /></summary>
            <ol>{p.rows.map((r, i) => (
              <li key={r.id}><a href={r.href} data-step="" data-s={r.done ? 'done' : isLeft(r.id) ? 'left' : undefined} aria-current={r.id === now ? 'page' : undefined}>
                <i className="num">{r.done ? <Check aria-label="Done" /> : i + 1}</i><span>{r.title}</span>{r.sign && <Arabic t={r.sign} />}
              </a></li>
            ))}</ol>
          </details>
        );
      })}
    </nav>
  );
}

function Stages({ way, list, onPick }: { way: Way<unknown>; list: Stage[]; onPick: (n: number) => void }) {
  if (list.length === 1) { const { far } = shareOf(way, list[0]); return <div className="meter" role="progressbar" aria-valuenow={Math.round(far * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Done"><i style={{ width: `${far * 100}%` }} /></div>; }
  return (
    <ol className="stages">{list.map((x) => {
      const { far, at } = shareOf(way, x);
      return <li key={x.name}><button disabled={way.far < x.from} aria-current={at !== null ? 'step' : undefined} onClick={() => onPick(doorOf(way, x))}><i><b style={{ width: `${far * 100}%` }} />{at !== null && <b className="at" style={{ width: `${at * 100}%` }} />}</i><span>{x.name}</span></button></li>;
    })}</ol>
  );
}

/** Whether the arrow keys belong to this. In an empty field there is nowhere to go with them. */
const writing = (e: HTMLElement) => { const f = e.closest?.('input, select, textarea'); return !!f && !(f instanceof HTMLInputElement && f.type === 'text' && !f.value); };
/** Undefined: there is nothing to go back in. Null: this is the first move. */
const Prev = createContext<(() => void) | null | undefined>(undefined);
interface FrameProps {
  name: string;
  /** Which lesson it is. Without it there is no list of the others. */
  course?: Course;
  id?: string;
  /** What stands under the name when it is none of a course. */
  sub?: string;
  way?: Way<unknown>;
  stages?: Stage[];
  onStep?: (n: number) => void;
  /** Where the button back leads from the first move. */
  onBefore?: () => void;
  /** What the main button does, as long as nothing has to be answered first. */
  onNext?: (() => void) | null;
  /** The page is not laid out move by move. */
  loose?: boolean;
  children: ReactNode;
}
export function Frame({ name, course, id, sub, way, stages, onStep, onBefore, onNext, loose, children }: FrameProps) {
  const s = useSettings(), wide = useWidth() >= WIDE, listed = !!course && !!id, [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), rail = useRef<HTMLElement>(null);
  const where = listed ? whereOf(course, s, id) : sub, n = way?.n ?? 0, was = useRef(n), prev = !way?.moves.length || !onStep ? undefined : n > 0 ? () => onStep(n - 1) : onBefore ?? null;
  // Each move begins at its top, but who comes back to the lesson finds it as it was.
  useLayoutEffect(() => { if (was.current !== n) { was.current = n; toTop(box.current); } }, [n]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const by = e.key === 'ArrowLeft' ? prev : e.key === 'ArrowRight' ? onNext : null;
      if (!by || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || document.querySelector('dialog[open]') || writing(e.target as HTMLElement)) return;
      e.preventDefault();
      by();
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  });
  const title = <span className="where"><b>{name}</b>{where && <span className="small muted num">{where}</span>}</span>;
  return (
    <Prev.Provider value={prev}>
      <div className={`course${wide && listed ? ' with-rail' : ''}`}>
        {wide && listed && <aside ref={rail} className="rail" data-own="" onScroll={(e) => { scrolled = e.currentTarget.scrollTop; }}><Outline course={course} now={id} rail /></aside>}
        <div ref={box} className={loose ? 'page lesson' : 'page lesson step'}>
          <header className="bar lesson-bar">
            <Back to="#/learn" />
            <h1>{listed && !wide ? <button className="btn quiet to-list" onClick={() => setOpen(true)} aria-haspopup="dialog">{title}<ChevronDown /></button> : <span className="to-list">{title}</span>}</h1>
            {way && stages && onStep && way.moves.length > 0 && <Stages way={way} list={stages} onPick={onStep} />}
          </header>
          {children}
        </div>
      </div>
      {listed && !wide && <Sheet open={open} onClose={() => setOpen(false)} label="Lessons" title={course === 'arabic' ? 'Arabic' : 'Tajweed'}><Outline course={course} now={id} /></Sheet>}
    </Prev.Provider>
  );
}

/** The rounds of a lesson: `round` is the key of what is shown, which says itself when it is over. Whoever leaves after the end and comes back
 *  begins anew. And when a lesson is left, there is silence. */
export interface Rounds { round: number; next: () => void; over: RefObject<boolean> }
export function useRounds(): Rounds {
  const [round, setRound] = useState(0), over = useRef(false), next = useCallback(() => setRound((n) => n + 1), []);
  useEffect(() => () => { hush(); closeEar(); if (over.current) next(); }, [next]);
  return { round, next, over };
}
export const useOver = ({ over }: Rounds, is: boolean) => useEffect(() => { over.current = is; });
/** The step before, at the left of the main button. */
export function Before({ instead }: { /** Stands there as long as there is nothing before. */ instead?: ReactNode }) {
  const prev = useContext(Prev);
  if (instead && !prev) return instead;
  return prev === undefined ? null : <button className="btn icon before-it" onClick={prev ?? undefined} disabled={!prev} aria-label="The step before"><ArrowLeft /></button>;
}
/** What is done in one move, and at the foot what is needed for it. `row`: its buttons, the main one at the right. */
export const Board = ({ children, foot, row, first }: { children: ReactNode; foot?: ReactNode; row?: ReactNode; /** In the place of the button back, when there is nothing before. */ first?: ReactNode }) => (
  <><div className="board">{children}</div><div className="foot-bar">{foot}<div className="row"><Before instead={first} />{row}</div></div></>
);
/** The main button. Before something was answered it only keeps its place. */
export const Main = ({ children, onClick, off }: { children: ReactNode; onClick: () => void; off?: boolean }) => <button className="btn main wide" onClick={onClick} disabled={off} style={off ? { visibility: 'hidden' } : undefined}>{children}</button>;
