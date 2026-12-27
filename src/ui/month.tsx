import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { dayOf, streak, useAttempts } from '../lib/store.ts';
import { useDay } from './now.ts';

const firstDay = () => { try { const l = new Intl.Locale(navigator.language) as Intl.Locale & { getWeekInfo?: () => { firstDay: number } }; return (l.getWeekInfo?.().firstDay ?? 1) % 7; } catch { return 1; } };

/** The month, with the days on which something was recited. */
export function Month() {
  const list = useAttempts(), [back, setBack] = useState(0);
  const per = useMemo(() => { const m = new Map<number, number>(); for (const a of list) m.set(dayOf(a.id), (m.get(dayOf(a.id)) ?? 0) + a.to - a.verse + 1); return m; }, [list]);
  const today = useDay(), now = new Date(today), y = now.getFullYear(), mo = now.getMonth() - back;
  const first = new Date(y, mo, 1), days = new Date(y, mo + 1, 0).getDate(), start = firstDay(), lead = (first.getDay() - start + 7) % 7;
  const n = streak(list);
  return (
    <section className="card stack">
      <div className="row between">
        <h2>{new Intl.DateTimeFormat(undefined, { month: 'long', year: back > now.getMonth() ? 'numeric' : undefined }).format(first)}</h2>
        <div className="row" style={{ gap: 0 }}><button className="btn icon quiet" onClick={() => setBack(back + 1)} aria-label="Month before"><ChevronLeft /></button><button className="btn icon quiet" onClick={() => setBack(back - 1)} disabled={!back} aria-label="Month after"><ChevronRight /></button></div>
      </div>
      <div className="cal num">
        {Array.from({ length: 7 }, (_, k) => <span key={k} className="wd" aria-hidden="true">{new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(new Date(2023, 0, 1 + ((k + start) % 7)))}</span>)}
        {Array.from({ length: lead }, (_, k) => <span key={`x${k}`} />)}
        {Array.from({ length: days }, (_, k) => {
          const t = new Date(y, mo, k + 1).getTime(), c = per.get(t) ?? 0;
          return <span key={k} className={`${c ? (c > 9 ? 'd3' : c > 2 ? 'd2' : 'd1') : t > today ? 'faint' : ''}${t === today ? ' now' : ''}`} title={c ? `${c} ${c === 1 ? 'verse' : 'verses'}` : undefined}>{k + 1}</span>;
        })}
      </div>
      {n > 1 && <p className="small muted">{n} days in a row</p>}
    </section>
  );
}
