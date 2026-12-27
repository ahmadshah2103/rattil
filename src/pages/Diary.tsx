// One's own data, to be read in the app: how much was recited, which words go wrong, and what was done on each day.
import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { BookOpen, Check, ChevronDown, CircleHelp, EyeOff, GraduationCap, Headphones, MessageCircle, Mic, Search, TextSearch } from 'lucide-react';
import { Around } from '../ui/around.tsx';
import { Back, Bar } from '../ui/bar.tsx';
import { Ar, Quoted, Seg } from '../ui/bits.tsx';
import { useDay } from '../ui/now.ts';
import { titleOf } from '../lib/arabic/plan.ts';
import { stepOf } from '../lib/arabic/course.ts';
import { daysOf, soundOf, sumsOf, type Day, type Deed, type Kind, type Often } from '../lib/diary.ts';
import { journalSince, type Entry } from '../lib/journal.ts';
import { UNITS } from '../lib/lessons.ts';
import { link, pieces, ref, title, wordsOf } from '../lib/quran.ts';
import { RULES } from '../lib/rules.ts';
import { dayOf, useSettings } from '../lib/store.ts';
import { when } from '../lib/when.ts';

type Span = 'week' | 'month' | 'all';
const DAY = 86_400_000;
const long = (s: number) => (s < 60 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : `${(s / 3600).toFixed(1)} h`);
const share = (a: number, b: number) => `${Math.floor((100 * a) / b)} %`;
const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
const ICONS: Record<Kind, ComponentType> = { recite: Mic, heart: EyeOff, along: Mic, ask: CircleHelp, listen: Headphones, word: TextSearch, done: GraduationCap, found: Search, khatmah: BookOpen, say: MessageCircle };
const verses = (x: Deed) => (x.to > x.v ? `${title(x.v)}–${ref(x.v).split(':')[0] === ref(x.to).split(':')[0] ? ref(x.to).split(':')[1] : ref(x.to)}` : title(x.v));
const NAMES: Record<Kind, (x: Deed) => string> = {
  recite: verses, heart: verses, along: verses, say: verses, listen: verses, found: verses, khatmah: verses,
  ask: (x) => count(x.n, 'question'), word: (x) => (x.v === x.to ? title(x.v) : verses(x)), done: (x) => UNITS.find((u) => u.id === x.id)?.title ?? titleOf(stepOf(x.id ?? '')),
};
const WHAT: Record<Kind, (x: Deed) => string> = {
  recite: (x) => `Recited, ${count(x.n, 'word')}`, heart: (x) => `From memory, ${count(x.n, 'word')}`, along: (x) => `Recited along, ${long(x.seconds)}`, say: () => 'Said from its meaning', listen: () => 'Listened',
  found: () => 'Found by its sound', khatmah: () => 'Read', ask: (x) => `${x.right} right`, word: (x) => count(x.n, 'word looked up', 'words looked up'), done: () => 'Finished',
};

export function Diary() {
  const [span, setSpan] = useState<Span>('week'), today = useDay(), [all, setAll] = useState<Entry[] | null>(null), [many, setMany] = useState(7), { journal } = useSettings();
  const from = span === 'all' ? 0 : dayOf(today - (span === 'week' ? 6 : 29) * DAY + DAY / 2);
  useEffect(() => { let on = true; void journalSince(from).then((x) => { if (on) setAll(x); }); return () => { on = false; }; }, [from]);
  const days = useMemo(() => daysOf(all ?? []), [all]), sums = useMemo(() => sumsOf(all ?? []), [all]);
  return (
    <div className="page wide"><Bar back={<Back to="#/progress" />} title="Your data" />
      <div className="diary">
        <Seg label="From when" value={span} onChange={(x) => { setSpan(x); setMany(7); }} options={[{ id: 'week', name: 'Week' }, { id: 'month', name: 'Month' }, { id: 'all', name: 'All' }]} />
        {all && !days.length ? <div className="empty"><p>{journal ? 'Nothing here yet' : 'The journal is off'}</p>{journal ? <a className="btn main" href="#/mushaf">Open the mushaf</a> : <a className="btn main" href="#/settings/progress">Settings</a>}</div> : all && <>
          <dl className="sums">
            <Sum n={long(sums.recited)} of="recited" />
            {sums.words > 0 && <Sum n={share(sums.right, sums.words)} of={`of ${count(sums.words, 'word')} right`} />}
            {sums.asked > 0 && <Sum n={share(sums.answered, sums.asked)} of={`of ${count(sums.asked, 'answer')} right`} />}
            {sums.own + sums.chosen > 0 && <Sum n={share(sums.own, sums.own + sums.chosen)} of="written or said, not chosen" />}
            {sums.open > 60_000 && <Sum n={long(sums.open / 1000)} of="in the app" />}
          </dl>
          {sums.recited > 0 && <Bars days={days} from={span === 'all' ? days[days.length - 1].day : from} today={today} />}
          <div className="twice">
            <Words name="To go over" list={sums.hard} />
            <Words name="Said again" list={sums.again} />
          </div>
          {days.slice(0, many).map((d) => <DayOf key={d.day} d={d} all={all} />)}
          {days.length > many && <button className="btn quiet" onClick={() => setMany(many + 14)}>Show more<ChevronDown /></button>}
        </>}
      </div>
    </div>
  );
}
const Sum = ({ n, of }: { n: string; of: string }) => <div><dt>{of}</dt><dd className="num">{n}</dd></div>;

/** How long was recited: each day, or each month when there are too many days. */
function Bars({ days, from, today }: { days: Day[]; from: number; today: number }) {
  const [at, setAt] = useState(-1);
  const bars = useMemo(() => {
    const by = new Map(days.map((d) => [d.day, d.recited])), n = Math.round((today - from) / DAY) + 1, one = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(undefined, o);
    if (n <= 62) return Array.from({ length: n }, (_, k) => { const t = new Date(from); t.setDate(t.getDate() + k); return { name: one({ weekday: 'short', day: 'numeric', month: 'short' }).format(t), tick: n <= 7 ? one({ weekday: 'short' }).format(t) : k % 7 === (n - 1) % 7 ? one({ day: 'numeric', month: 'short' }).format(t) : '', s: by.get(t.getTime()) ?? 0 }; });
    const a = new Date(from), z = new Date(today), m = (z.getFullYear() - a.getFullYear()) * 12 + z.getMonth() - a.getMonth() + 1, sums = Array<number>(m).fill(0);
    for (const d of days) { const t = new Date(d.day); sums[(t.getFullYear() - a.getFullYear()) * 12 + t.getMonth() - a.getMonth()] += d.recited; }
    return sums.map((s, k) => { const t = new Date(a.getFullYear(), a.getMonth() + k, 1); return { name: one({ month: 'long', year: 'numeric' }).format(t), tick: m <= 12 || k % 6 === 0 ? one({ month: 'short' }).format(t) : '', s }; });
  }, [days, from, today]);
  const most = Math.max(...bars.map((b) => b.s)), on = bars[at];
  return (
    <figure className="per-day" onPointerLeave={() => setAt(-1)}>
      <figcaption className="small muted num">{on ? <><b>{on.name}</b> {on.s ? long(on.s) : 'nothing'}</> : 'Time recited'}</figcaption>
      <div style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }} role="img" aria-label={`Time recited. ${bars.filter((b) => b.s).map((b) => `${b.name}: ${long(b.s)}`).join('. ')}`}>
        <span className="top small muted num">{long(most)}</span>
        {bars.map((b, k) => <span key={k} className={k === at ? 'on' : undefined} onPointerEnter={() => setAt(k)} onPointerDown={() => setAt(k)}><i style={{ height: `${(100 * b.s) / most}%` }} /></span>)}
      </div>
      <div className="ticks small muted" style={{ gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))` }} aria-hidden="true">{bars.map((b, k) => <span key={k}>{b.tick && <span>{b.tick}</span>}</span>)}</div>
    </figure>
  );
}

/** Words that something happened with more than once. */
function Words({ name, list: said }: { name: string; list: Often[] }) {
  const list = said.filter((x) => wordsOf(x.v)[x.w]);
  const [all, setAll] = useState(false), n = all || list.length <= 6 ? list.length : 5;
  if (!list.length) return null;
  return (
    <section className="habit"><h2>{name}</h2>
      <div style={{ '--n': Math.min(3, list.length) } as React.CSSProperties}>
        {list.slice(0, n).map(({ v, w, n }) => { const word = wordsOf(v)[w]; return <a key={`${v}/${w}`} className={word.clusters.length > 7 ? 'long' : undefined} href={link(v, Math.max(0, pieces(v).findIndex(([a, b]) => w >= a && w <= b)))} aria-label={`${word.text}, ${title(v)}, ${n} times`}><span className="ar"><Ar word={word} plain pause={false} /></span><span className="small muted num">{ref(v)}, {n}×</span></a>; })}
        {n < list.length && <button onClick={() => setAll(true)} aria-label={`${list.length - n} more words`}><span className="num">+{list.length - n}</span><span className="small muted">more</span></button>}
      </div>
    </section>
  );
}

function DayOf({ d, all }: { d: Day; all: Entry[] }) {
  const [open, setOpen] = useState(-1);
  return (
    <section>
      <h2>{cap(when(d.day))}{d.recited > 0 && <span className="small muted num">{long(d.recited)} recited</span>}</h2>
      <div className="list">{d.deeds.map((x, k) => {
        const Icon = ICONS[x.kind], more = x.kind === 'recite' || x.kind === 'heart' || x.kind === 'along', body: ReactNode = <><Icon /><span className="grow"><span>{NAMES[x.kind](x)}</span><br /><span className="small muted num">{WHAT[x.kind](x)}{x.wrong.length > 0 && `, ${x.wrong.length} to go over`}</span></span><span className="small muted num">{new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(x.at)}</span></>;
        return <div key={k}>{more ? <button className="item" aria-expanded={open === k} onClick={() => setOpen(open === k ? -1 : k)}>{body}<ChevronDown className="turns" /></button> : <div className="item">{body}<span className="turns" /></div>}{open === k && <Details x={x} all={all} />}</div>;
      })}</div>
    </section>
  );
}

/** What was heard in a recitation: the words to go over, and the holds and letters that were off. */
function Details({ x, all }: { x: Deed; all: Entry[] }) {
  const words = new Map<number, Map<number, string>>(), sound = soundOf(all, x);
  for (const [v, w] of x.wrong) words.set(v, (words.get(v) ?? new Map()).set(w, 'slip'));
  const notes = sound.flatMap((e) => [
    ...e.holds.map(([w, rule, asked, heard]) => ({ v: e.v, w, say: <>{RULES[rule].name}: {heard} counts instead of {asked}</> as ReactNode })),
    ...e.letters.filter(([w]) => !words.get(e.v)?.has(w) || x.kind === 'recite').map(([w, kind, expected, heard]) => ({ v: e.v, w, say: (kind === 'bounce' ? <>{RULES.qalqalah.name} missing</> : kind === 'nasal' ? <>Ghunnah missing</> : <><Quoted t={expected} /> sounded like <Quoted t={heard} /></>) as ReactNode })),
  ]).filter((n) => wordsOf(n.v)[n.w]);
  return (
    <div className="deed">
      {!words.size && !notes.length && <p className="right"><Check />All right</p>}
      {[...words].map(([v, marks]) => <a key={v} href={link(v)}><span className="small muted num">{title(v)}</span><Around v={v} marks={marks} /></a>)}
      {notes.slice(0, 40).map((n, k) => <a key={k} className="note-of" href={link(n.v)}><span className="ar"><Ar word={wordsOf(n.v)[n.w]} plain pause={false} /></span><span className="small">{n.say}<br /><span className="muted num">{ref(n.v)}</span></span></a>)}
    </div>
  );
}
