import { useEffect, useMemo, useState } from 'react';
import { AudioLines, ChevronDown, ChevronRight, ScrollText, Download, EyeOff, Play, Square } from 'lucide-react';
import { Bar, Exit } from '../ui/bar.tsx';
import { Month } from '../ui/month.tsx';
import { useDay } from '../ui/now.ts';
import { link, ref, title } from '../lib/quran.ts';
import { familyOf, RULES } from '../lib/rules.ts';
import { hush, playOwn, stop, wav } from '../lib/audio.ts';
import { Quoted, Told } from '../ui/bits.tsx';
import { Habits } from '../ui/habits.tsx';
import { Ribbon } from '../ui/khatmah.tsx';
import { habits, type Habit } from '../lib/habits.ts';
import { lately } from '../lib/journal.ts';
import { when } from '../lib/when.ts';
import { saveFile } from '../lib/native.ts';
import { dayOf, recording, standings, useAttempts, type Attempt } from '../lib/store.ts';

const name = (a: Attempt) => (a.to > a.verse ? `${title(a.verse)}–${ref(a.to).split(':')[1]}` : title(a.verse));

/** What else there is about what was done. */
const Ways = () => (
  <div className="list"><a className="item" href="#/hifz"><EyeOff className="lead-i" /><span className="grow">Memorize</span><ChevronRight /></a><a className="item" href="#/khatmah"><Ribbon /><span className="grow">Khatmah</span><ChevronRight /></a><a className="item" href="#/progress/recordings"><AudioLines className="lead-i" /><span className="grow">Recordings</span><ChevronRight /></a><a className="item" href="#/progress/journal"><ScrollText className="lead-i" /><span className="grow">Your data</span><ChevronRight /></a></div>
);
export function Progress() {
  const list = useAttempts(), [on, setOn] = useState(0), [more, setMore] = useState(8), [kept, setKept] = useState({ id: 0, say: '' });
  const [odd, setOdd] = useState<Habit[]>([]);
  useDay(); // “today” and “yesterday”
  useEffect(() => { let on = true; void lately().then((x) => { if (on) setOdd(habits(x)); }); return () => { on = false; }; }, [list]);
  useEffect(() => () => { hush(); setOn(0); }, []);
  const hear = async (a: Attempt) => { if (on === a.id) { stop(); setOn(0); return; } const pcm = await recording(a.id); if (!pcm) return; setOn(a.id); playOwn(pcm, undefined, () => setOn((x) => (x === a.id ? 0 : x))); };
  const keep = async (a: Attempt) => { const pcm = await recording(a.id); if (!pcm) return; setKept({ id: a.id, say: await saveFile(`rattil ${ref(a.verse).replace(':', '-')} ${new Date(a.id).toISOString().slice(0, 10)}.wav`, wav(pcm)).catch(() => 'It could not be saved') }); };
  const rules = useMemo(() => standings(list).sort((a, b) => a.right / a.asked - b.right / b.asked), [list]);
  const pairs = useMemo(() => {
    const m = new Map<string, Attempt[]>();
    for (const a of list) if (a.audio) { const k = `${a.verse}/${a.to}/${a.part}/${a.mode}`; m.set(k, [...(m.get(k) ?? []), a]); }
    return [...m.values()].filter((x) => x.length > 1).map((x) => [x[0], x[x.length - 1]] as const).sort((a, b) => b[1].id - a[1].id).slice(0, 6);
  }, [list]);
  const Hear = ({ a, label }: { a: Attempt; label: string }) => <button className={`btn${on === a.id ? ' soft' : ''}`} onClick={() => void hear(a)}>{on === a.id ? <Square /> : <Play />}{label}</button>;
  if (!list.length) return (
    <div className="page"><Bar back={<Exit />} title="Progress" />
      <div className="empty"><p>Nothing here yet</p><a className="btn main" href="#/recite">Recite a verse</a></div><Ways /></div>
  );
  const verses = new Set(list.flatMap((a) => Array.from({ length: a.to - a.verse + 1 }, (_, k) => a.verse + k))).size, days = new Set(list.map((a) => dayOf(a.id))).size;
  return (
    <div className="page wide">
      <Bar back={<Exit />} title="Progress" />
      <p className="muted num" style={{ marginBottom: 28 }}>{verses} {verses === 1 ? 'verse' : 'verses'}, {days} {days === 1 ? 'day' : 'days'}</p>
      <div className="today">
        <div className="stack" style={{ gap: 40 }}>
          {odd.length > 0 && <section><h2 style={{ marginBottom: 10 }}>Keeps coming back</h2><Habits list={odd} /></section>}
          {rules.length > 0 && <section><h2 style={{ marginBottom: 10 }}>Rules</h2><div className="list">{rules.map((r) => (
              <a key={r.rule} className="item" href={link(r.verse, r.part)} style={{ '--c': `var(--r-${familyOf[r.rule]})` } as React.CSSProperties}>
                <span className="grow stack tight" style={{ gap: 7 }}><span className="row between"><span>{RULES[r.rule].name}<span className="term"><Quoted t={RULES[r.rule].term.ar} /></span></span><span className="small muted num" style={{ whiteSpace: 'nowrap' }}>{r.right} of {r.asked}</span></span><span className="meter"><i style={{ width: `${(100 * r.right) / r.asked}%` }} /></span></span>
              </a>
          ))}</div></section>}
          {pairs.length > 0 && <section><h2 style={{ marginBottom: 10 }}>Then and now</h2><div className="list">{pairs.map(([a, z]) => (
            <div key={a.id} className="item pair"><span className="grow"><b className="mid">{name(a)}</b>{a.mode === 'memory' && <span className="small muted"> from memory</span>}</span><Hear a={a} label={dayOf(a.id) === dayOf(z.id) ? 'First' : cap(when(a.id))} /><Hear a={z} label={dayOf(a.id) === dayOf(z.id) ? 'Latest' : cap(when(z.id))} /></div>
          ))}</div></section>}
          <section><h2 style={{ marginBottom: 10 }}>Recitations</h2><div className="list">{[...list].reverse().slice(0, more).map((a) => (
            <div key={a.id} className="item">
              <a className="grow" href={a.mode === 'memory' ? `#/memory/${ref(a.verse).replace(':', '/')}/${ref(a.to).split(':')[1]}` : a.mode === 'along' ? '#/progress/journal' : link(a.verse, a.part)} style={{ textDecoration: 'none' }}><b className="mid">{name(a)}</b> <span className="small muted">{a.mode === 'memory' ? 'from memory, ' : a.mode === 'along' ? 'recited along, ' : ''}{when(a.id)}</span>{a.tip.length > 0 && <><br /><span className="small muted"><Told t={a.tip} /></span></>}{kept.id === a.id && kept.say && <><br /><span className="small" role="status">{kept.say}</span></>}</a>
              {a.audio && <><button className="btn icon quiet" onClick={() => void keep(a)} aria-label={`Save the recording of ${name(a)}`}><Download /></button><button className="btn icon quiet" onClick={() => void hear(a)} aria-label={on === a.id ? 'Stop' : `Hear your recording of ${name(a)}`}>{on === a.id ? <Square /> : <Play />}</button></>}
            </div>
          ))}</div>{list.length > more && <button className="btn quiet" style={{ marginTop: 10 }} onClick={() => setMore(more + 20)}>Show more<ChevronDown /></button>}</section>
        </div>
        <div className="stack"><Month /><Ways /></div>
      </div>
    </div>
  );
}
const cap = (t: string) => t[0].toUpperCase() + t.slice(1);
