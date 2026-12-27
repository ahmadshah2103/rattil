// The first page of the Arabic course: the next thing to do, how far it goes already, and the whole way.
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowRight, BookOpen, BookOpenText, Check, ChevronDown, ChevronRight, ListChecks, RotateCcw, Route as Way } from 'lucide-react';
import { Arabic as Letters } from '../ui/bits.tsx';
import { Coming } from '../ui/book.tsx';
import { whereOf } from '../ui/lesson.tsx';
import { Sheet } from '../ui/sheet.tsx';
import { colsOf } from '../ui/step.tsx';
import { Under } from '../ui/under.tsx';
import { Reach } from './ArabicStep.tsx';
import { colsAt } from './ArabicRule.tsx';
import { Q, useGloss } from '../lib/quran.ts';
import { save, useSettings } from '../lib/store.ts';
import { isLeft } from '../lib/way.ts';
import { AGAIN, isPassage, isRule, linkOf, nextOf, passageOf, PRAYER, ROUNDS, type Round, type Route } from '../lib/arabic/course.ts';
import { due, useMemory, wordsKnown } from '../lib/arabic/memory.ts';
import { known, later, unitsOf, type Gloss } from '../lib/arabic/passage.ts';
import { reached, SITTING, titleOf, whatNext } from '../lib/arabic/plan.ts';
import { nameOfRule, ruleOf, SIGN } from '../lib/arabic/rules.ts';
import { eachBy, useArabic, useNoCourse } from '../lib/arabic/word.ts';

const ORDERS: { id: Route; name: string; line: string }[] = [
  { id: 'both', name: 'Both in turn', line: 'A passage, then a rule that is at work in it' },
  { id: 'meaning', name: 'Meaning first', line: 'The passages of a round, then its rules' },
  { id: 'system', name: 'System first', line: 'The rules of a round, then its passages' },
];

/** The words of al-Fātiḥah make up so much of the Quran. */
const FATIHAH = 0.125;
export function ArabicHome() {
  const data = useArabic(), all = useGloss(), gloss = useMemo(() => (data && all ? eachBy(all) : null), [data, all]), s = useSettings(), turn = useMemory(), [order, setOrder] = useState(false), missing = useNoCourse();
  const r = useMemo(() => (data ? reached() : null), [data, turn]);
  const back = due().length, id = nextOf(s.steps, s.route), next = data ? whatNext() : null, more = data ? later().length : 0;
  if (missing) return <Coming again={missing} />;
  return (
    <>
      <div className="duo first-arabic">
        <section className="card stack loose">
          {back > 0 && <a className="btn main wide num" href="#/learn/arabic/review"><RotateCcw />Review {Math.min(back, SITTING)}{back > SITTING ? ` of ${back}` : ''}</a>}
          {id ? <a className="next-step" href={linkOf(id)}>
            <div className="glance">{data && gloss && <Glance key={`${id}${turn}`} id={id} gloss={gloss} />}</div>
            <span className="row between"><span className="where"><b>{titleOf(id)}</b><span className="small muted num">{whereOf('arabic', s, id)}</span></span><span className={`btn ${back ? 'soft' : 'main'}`}>{Object.keys(s.steps).length || isLeft(id) ? 'Go on' : 'Start'}<ArrowRight /></span></span>
          </a> : next?.kind === 'words' ? <a className="btn soft wide" href="#/learn/arabic/words">More words<ArrowRight /></a> : null}
        </section>
        <section className="card stack">
          {r && r.share === 0 ? <Reach share={FATIHAH} of={"of the words in the Quran are those of Al-\u2060Fātiḥah"} /> : <Reach share={r?.share ?? 0} />}
          <div className="list">
            {r && r.fresh.length > 0 && <a className="item" href="#/learn/arabic/read"><BookOpenText className="lead-i" /><span className="grow num">{r.fresh.length} {r.fresh.length === 1 ? 'verse' : 'verses'} you can read</span><ChevronRight /></a>}
            <a className="item" href="#/mushaf" onClick={() => save({ flow: 'verse', help: s.help === 'off' ? 'new' : s.help })}><BookOpen className="lead-i" /><span className="grow">Mushaf with meanings</span><ChevronRight /></a>
            {wordsKnown() === 0 && <a className="item" href="#/learn/arabic/known"><ListChecks className="lead-i" /><span className="grow">I know some already</span><ChevronRight /></a>}
            <button className="item" onClick={() => setOrder(true)}><Way className="lead-i" /><span className="grow">Order</span><span className="small muted">{ORDERS.find((o) => o.id === s.route)!.name}</span><ChevronRight /></button>
          </div>
        </section>
      </div>
      {ROUNDS.map((x) => <RoundOf key={x.name} r={x} done={s.steps} next={id} />)}
      {more > 0 && !!data && <a className="item after" href="#/learn/arabic/words"><span className="grow">More words</span><span className="muted num">{more}</span><ChevronRight /></a>}
      <Sheet open={order} onClose={() => setOrder(false)} label="Order">
        <div className="stack tight">{ORDERS.map((o) => <button key={o.id} className="choice wide-choice" aria-pressed={s.route === o.id} onClick={() => save({ route: o.id })}><span>{o.name}</span><span className="small muted">{o.line}</span></button>)}</div>
        <a className="btn quiet" href="#/learn/arabic/known"><ListChecks />Words you know already</a>
      </Sheet>
    </>
  );
}
/** The beginning of the next step. What is known already has its meaning, the rest is still an empty drop. */
function Glance({ id, gloss }: { id: string; gloss: Gloss }) {
  const cols = useMemo(() => {
    const r = isRule(id) ? ruleOf(id) : null;
    if (r) { const x = r.show[0]; return colsAt(id, x, true, (w) => ({ say: x.say[w - x.a] ?? '', state: 'full' })); }
    const u = unitsOf(id, gloss)[0];
    return colsOf({ ...u, items: u.items.slice(0, 5) }, (x) => (x.hangs ? 'empty' : x.keys.every(known) ? 'full' : 'empty')).map((c) => ({ ...c, end: undefined }));
  }, [id, gloss]);
  return <Under cols={cols} k={0.94} />;
}

interface Group { key: string; name: string; steps: { id: string; label: ReactNode }[] }
/** The passages of a round by surah, each with its parts. */
function groupsOf(r: Round): Group[] {
  const out: Group[] = [];
  for (const id of r.steps.filter(isPassage)) {
    const p = passageOf(id), key = p ? String(p.s) : id;
    if (!p) { out.push({ key, name: titleOf(id), steps: [{ id, label: AGAIN[id] ? '1–7' : <span className="ar">{PRAYER[id].sign}</span> }] }); continue; }
    let g = out.find((x) => x.key === key);
    if (!g) out.push(g = { key, name: Q.surahs[p.s - 1].name.replace('-', '-\u2060'), steps: [] });
    const parts = p.words ? r.steps.filter((x) => x.startsWith(`${p.s}:${p.from}/`)) : [];
    g.steps.push({ id, label: `${p.from}${p.to > p.from ? `–${p.to}` : ''}${parts.length > 1 ? 'abcdefgh'[parts.indexOf(id)] : ''}` });
  }
  return out;
}
function RoundOf({ r, done, next }: { r: Round; done: Record<string, number>; next: string | null }) {
  const n = r.steps.filter((x) => done[x]).length, now = !!next && r.steps.includes(next), groups = useMemo(() => groupsOf(r), [r]), stateOf = (id: string) => (done[id] ? 'done' : id === next ? 'next' : undefined);
  return (
    <details className="round" open={now || undefined}>
      <summary><h2>{r.name}</h2><span className="small muted num">{n === r.steps.length ? <Check aria-label="Done" /> : `${n} of ${r.steps.length}`}</span><ChevronDown /></summary>
      <div className="starts">
        <ul className="passages">{groups.map((g) => <li key={g.key}><span>{g.name}</span><span className="bits-of">{g.steps.map((x) => <a key={x.id} className="bit num" data-s={stateOf(x.id)} href={linkOf(x.id)} aria-label={`${titleOf(x.id)}${done[x.id] ? ', done' : ''}`}>{x.label}</a>)}</span></li>)}</ul>
        <div className="tiles">{r.steps.filter(isRule).map((id) => <a key={id} className="tile" data-s={stateOf(id)} href={linkOf(id)}><Letters t={SIGN[id]} /><span>{nameOfRule(id)!.title}</span>{done[id] && <Check aria-label="Done" />}</a>)}</div>
      </div>
    </details>
  );
}
