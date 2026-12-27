import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Back, Bar } from '../ui/bar.tsx';
import { OwnList } from '../ui/own.tsx';
import { useAllOwn } from '../lib/own.ts';
import { nameOf, place, ref, title } from '../lib/quran.ts';
import { RATE } from '../lib/engine/measure.ts';

/** So many verses are listed at first. */
const FIRST = 40;
/** All recordings, by surah: the one that was recited last comes first. */
export function Recordings() {
  const { verses, seconds } = useAllOwn(), [open, setOpen] = useState(-1), [many, setMany] = useState(FIRST);
  const by = new Map<number, typeof verses>();
  for (const x of verses.slice(0, many)) { const { s } = place(x.v); by.set(s, [...(by.get(s) ?? []), x]); }
  return (
    <div className="page"><Bar back={<Back to="#/progress" />} title="Recordings" />
      {!verses.length ? <div className="empty"><p>Nothing here yet</p><a className="btn main" href="#/recite">Recite a verse</a></div> : <>
        <p className="muted num" style={{ marginBottom: 22 }}>{seconds < 90 ? `${Math.round(seconds)} seconds` : `${Math.round(seconds / 60)} minutes`}, {Math.max(1, Math.round((seconds * RATE * 2) / 1e6))} MB on this device</p>
        <div className="stack" style={{ gap: 28 }}>{[...by].map(([s, list]) => (
          <section key={s}><h2 style={{ marginBottom: 8 }}>{nameOf(list[0].v)}</h2><div className="list">{[...list].sort((a, b) => a.v - b.v).map(({ v, n }) => (
            <div key={v} className="item own-verse">
              <button aria-expanded={open === v} onClick={() => setOpen(open === v ? -1 : v)} aria-label={`${title(v)}, ${n} ${n === 1 ? 'recording' : 'recordings'}`}><span className="grow num">{ref(v)}</span><span className="muted num">{n}</span>{open === v ? <ChevronDown /> : <ChevronRight />}</button>
              {open === v && <OwnList v={v} />}
            </div>
          ))}</div></section>
        ))}</div>
        {verses.length > many && <button className="btn quiet" style={{ marginTop: 14 }} onClick={() => setMany(many + 80)}>Show more<ChevronDown /></button>}
      </>}
    </div>
  );
}
