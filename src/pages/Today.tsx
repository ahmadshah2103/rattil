import { useEffect, useMemo, useState } from 'react';
import { BookOpen, ChartNoAxesColumn, ChevronRight, EyeOff, GraduationCap, Languages, LibraryBig, Mic, Search, Settings as Cog, Type } from 'lucide-react';
import { Quoted, Told, useQuran } from '../ui/bits.tsx';
import { Month } from '../ui/month.tsx';
import { useDay } from '../ui/now.ts';
import { go as open_ } from '../lib/nav.ts';
import { NextPrayer, Prayer } from '../ui/prayer.tsx';
import { useClock, useCourse, Verse, type Clock } from '../ui/lines.tsx';
import { Pill } from '../ui/pill.tsx';
import type { Recital } from '../ui/recital.ts';
import { play, usePlayer } from '../lib/audio.ts';
import { Glimpse, Sample } from './Learn.tsx';
import { LESSONS, UNITS } from '../lib/lessons.ts';
import { idx, link, pageOf, pieces, readingOf, ref, title, wordsOf } from '../lib/quran.ts';
import { familyOf, RULES, sizeOf } from '../lib/rules.ts';
import { isDue, leadOf, save, standings, useAttempts, useSettings } from '../lib/store.ts';
import { hijri } from '../lib/hijri.ts';
import { linkOf, nextOf } from '../lib/arabic/course.ts';
import { due as back, useMemory } from '../lib/arabic/memory.ts';
import { SITTING, titleOf } from '../lib/arabic/plan.ts';
import { leftToday, pageAt, useKhatmahs, type Khatmah } from '../lib/khatmah.ts';
import { due, useHifz } from '../lib/hifz.ts';
import { nameOfK, pages, Ribbon, toKhatmah } from '../ui/khatmah.tsx';
import { UpdateCard } from '../ui/update.tsx';

const day = (d: Date) => new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' }).format(d);

/** What comes next in the Arabic course: words that are to come back today, or else the next lesson. */
function ArabicRow() {
  const s = useSettings();
  useMemory();
  const n = Math.min(SITTING, back().length), id = nextOf(s.steps, s.route);
  if (!n && !id) return null;
  return <a className="item" href={n ? '#/learn/arabic/review' : linkOf(id!)}><Languages className="lead-i" /><span className="grow">Arabic</span><span className="small muted num">{n ? `Review ${n}` : titleOf(id!)}</span><ChevronRight /></a>;
}
/** What is to be gone over by heart today. */
function HeartRow() {
  const known = useHifz(), day = useDay(), n = useMemo(() => new Set(due().flatMap((x) => { const out = []; for (let v = x.from; v <= x.to; v++) out.push(pageOf(v)); return out; })).size, [known, day]);
  return n > 0 && <a className="item" href="#/hifz"><EyeOff className="lead-i" /><span className="grow">Memorize</span><span className="small muted num">{pages(n)}</span><ChevronRight /></a>;
}
/** The khatmahs, with what is left of them for today. */
const KhatmahRows = ({ list }: { list: Khatmah[] }) => list.slice(0, 3).map((k) => { const { left, of } = leftToday(k); return <a key={k.id} className="item" href={toKhatmah(k.id)}><Ribbon /><span className="grow">{nameOfK(k)}</span><span className="small muted num">{of ? (left ? pages(left) : 'Read today') : `Page ${pageAt(k)}`}</span><ChevronRight /></a>; });
/**
 * The next lesson of whatever was begun. Somebody who has begun nothing is offered one thing: the letters, or the first rule when they read
 * Arabic. The rest is where the lessons are.
 */
function LessonRows() {
  const s = useSettings(), rule = LESSONS.find((l) => !s.lessons[l.id]), unit = s.showLatin ? UNITS.find((u) => !s.lessons[`read-${u.id}`]) : undefined;
  const reads = UNITS.some((u) => s.lessons[`read-${u.id}`]), rules = LESSONS.some((l) => s.lessons[l.id]), arabic = Object.keys(s.steps).length > 0, none = !reads && !rules && !arabic;
  return (
    <>
      {arabic && <ArabicRow />}
      {unit && (reads || none) && <a className="item" href={`#/learn/read/${unit.id}`}><Type className="lead-i" /><span className="grow">{unit.title}</span><Glimpse t={unit.ar} /><ChevronRight /></a>}
      {rule && (rules || (none && !unit)) && <a className="item" href={`#/learn/${rule.id}`}><GraduationCap className="lead-i" /><span className="grow">{rule.title}</span><Sample l={rule} /><ChevronRight /></a>}
    </>
  );
}
export function Today() {
  const s = useSettings(), quran = useQuran(), list = useAttempts(), now = new Date(useDay()), khatmahs = useKhatmahs().filter((k) => !k.done);
  if (!s.welcomed) return <Welcome />;
  const due = standings(list).filter((x) => isDue(x)).sort((a, b) => a.due - b.due);
  const p = pieces(s.at), part = Math.min(s.part, p.length - 1), [a, b] = p[part], ws = wordsOf(s.at).slice(a, b + 1);
  const last = [...list].reverse().find((x) => x.verse === s.at && x.part === part && x.mode === 'practice');
  return (
    <div className="page wide">
      <header className="head today-head"><div><h1>As-salāmu ʿalaykum</h1><p className="row wrap" style={{ gap: '0 16px' }}><span>{day(now)}</span><span>{hijri(now)}</span></p><NextPrayer /></div><a className="btn icon quiet only-s" href="#/settings" aria-label="Settings"><Cog /></a></header>
      <UpdateCard />
      <div className="today">
        <div className="stack" style={{ gap: 32 }}>
          <section className="carry">
            <h2 className="num">{title(s.at)}</h2>
            <p className="ar">{quran.words(ws.slice(0, 9))}{ws.length > 9 ? ' …' : ''}</p>
            {last && last.tip.length > 0 && <p><Told t={last.tip} /></p>}
            <div className="row wrap"><a className="btn main" href={link(s.at, part)}><Mic />Recite</a><a className="btn" href={`#/mushaf/${ref(s.at).replace(':', '/')}`}><BookOpen />Read</a></div>
          </section>

          {now.getDay() === 5 && <a className="row card" href="#/mushaf/18" style={{ textDecoration: 'none', padding: '16px 22px' }}><span className="ar" style={{ fontSize: 30, lineHeight: 1.4 }}>الكهف</span><span className="grow mid">Al-Kahf, for Friday</span><ChevronRight size={18} /></a>}

          <section>
            <h2 className="sr">For today</h2>
            <div className="list">
              <KhatmahRows list={khatmahs} />
              <HeartRow />
              {due.slice(0, 3).map((d) => (
                <a className="item" key={d.rule} href={link(d.verse, d.part)}>
                  <Mic className="lead-i" /><span className="grow">{RULES[d.rule].name}<span className="term"><Quoted t={RULES[d.rule].term.ar} /></span></span><Pill family={familyOf[d.rule]} n={sizeOf[d.rule] ?? 1} k={0.72} /><ChevronRight />
                </a>
              ))}
              <LessonRows />
            </div>
          </section>
          <nav className="places" aria-label="More">
            <a className="only-s" href="#/library"><LibraryBig />Library</a>
            {!khatmahs.length && <a href="#/khatmah"><Ribbon open />Khatmah</a>}
            <a href="#/find"><Search />Find a verse</a>
            {list.length > 0 && <a className="only-s" href="#/progress"><ChartNoAxesColumn />Progress</a>}
          </nav>
        </div>
        <div className="stack" style={{ gap: 20 }}><Prayer />{list.length > 0 && <Month />}</div>
      </div>
    </div>
  );
}

const NOBODY: Pick<Recital, 'phase' | 'live' | 'level' | 'elapsed'> = { phase: 'idle', live: null, level: () => 0.35, elapsed: () => 0 };
const LONG = [1900, 1750, 1500]; // ms for each word of the verse below, at an easy pace
/** One verse to touch before anything else. It runs through once by itself, to show what the pills do. */
function Taste() {
  const s = useSettings(), lead = leadOf(s), v = idx(108, 1), ws = wordsOf(v), R = readingOf(v, s.way), plan = useCourse(R), player = usePlayer(), real = useClock(v);
  const [t0, setT0] = useState(0), [at, setAt] = useState(-1), mine = player.on && player.verse === v;
  useEffect(() => {
    let t = 900;
    const ids = [setTimeout(() => setT0(performance.now()), t)];
    LONG.forEach((d, k) => { ids.push(setTimeout(() => setAt(k), t)); t += d; });
    ids.push(setTimeout(() => setAt(-1), t + 500), setTimeout(() => setT0(0), t + 1600));
    return () => { ids.forEach(clearTimeout); setT0(0); setAt(-1); };
  }, [lead]);
  const show = useMemo<Clock | null>(() => (t0 ? () => { let t = performance.now() - t0, w = 0; while (w < LONG.length - 1 && t > LONG[w]) t -= LONG[w++]; return { w, share: Math.min(1, t / LONG[w]), from: 0 }; } : null), [t0]);
  const hear = (from: number, to: number) => { setT0(0); setAt(-1); void play({ reciter: s.reciter, verse: v, from, to, rate: s.rate }); };
  return (
    <section className="taste">
      <Verse ws={ws} R={R} plan={plan} rec={NOBODY as Recital} res={null} tip={null} at={mine ? player.word : at} clock={real ?? show} label={title(v)} onOpen={(x) => hear(x, x)} onHear={hear} />
      <p className="muted">Press and hold a pill</p>
    </section>
  );
}

function Welcome() {
  const s = useSettings(), quran = useQuran(), sample = quran.text('إِنَّآ أَعْطَيْنَـٰكَ');
  const go = (to: string) => { save({ welcomed: true }); open_(to); };
  return (
    <div className="page welcome">
      <header><h1>As-salāmu ʿalaykum</h1><p className="lead muted" style={{ marginTop: 10 }}>Recite, and Rattil listens.</p></header>
      <Taste />
      <section className="stack">
        <h2>How do you read?</h2>
        <div className="choices two ways">
          <button className="choice" aria-pressed={!s.showLatin} onClick={() => save({ lead: 'arabic', showLatin: false })}><span className="ar">{sample}</span><span className="muted">Arabic</span></button>
          <button className="choice" aria-pressed={s.showLatin} onClick={() => save({ lead: 'latin', showLatin: true })}><span className="ar">{sample}</span><span className="la">innā aʿṭaynāka</span><span className="muted">With transliteration</span></button>
        </div>
      </section>
      <div className="begin"><button className="btn main" onClick={() => go('/recite/1/1')}><Mic />Recite al-Fātiḥah</button><button className="btn" onClick={() => go('/learn/read/letters')}><Type />Learn the letters</button></div>
    </div>
  );
}
