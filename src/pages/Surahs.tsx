// The list of the mushaf: its surahs, its juz, and the places that were read last.
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { Seg, useQuran } from '../ui/bits.tsx';
import { Back } from '../ui/bar.tsx';
import { matchSurahs } from '../ui/picker.tsx';
import { nameOfK, Ribbon, toKhatmah } from '../ui/khatmah.tsx';
import { pageAt as pageIn, useKhatmahs } from '../lib/khatmah.ts';
import { firstOf, idx, juzOf, nameOf, pageOf, place, Q, ref, title, wordsOf } from '../lib/quran.ts';
import { go } from '../lib/nav.ts';
import { toHidden, toPage, toVerse } from '../lib/to.ts';
import { PAGES } from '../lib/print.ts';
import { useSettings } from '../lib/store.ts';

const PASSAGES: { name: string; at: [number, number] }[] = [
  { name: 'Āyat al-Kursī', at: [2, 255] },
  { name: 'End of al-Baqarah', at: [2, 285] },
  { name: 'Verse of light', at: [24, 35] },
  { name: 'Yā-Sīn', at: [36, 1] },
  { name: 'Al-Mulk', at: [67, 1] },
  { name: 'Al-Kahf', at: [18, 1] },
  { name: 'The three Quls', at: [112, 1] },
];

/** `heart`: the words of the mushaf are hidden from this verse on, and stay so at the place that is chosen here. −1: they are not. */
export function Surahs({ heart = -1 }: { heart?: number }) {
  const s = useSettings(), quran = useQuran(), reads = useKhatmahs().filter((k) => !k.done), [q, setQ] = useState(''), [by, setBy] = useState<'surah' | 'juz'>('surah');
  const list = useRef<HTMLDivElement>(null), shown = useRef(''), at = heart >= 0 ? heart : s.readAt, verseAt = heart >= 0 ? toHidden : toVerse, pageAt = heart >= 0 ? (n: number) => toHidden(firstOf(n)) : toPage;
  const text = q.trim(), here = place(at).s, juz = juzOf(at), now = by === 'surah' ? here : juz;
  const found = useMemo(() => (text ? matchSurahs(text) : Q.surahs.map((_, k) => ({ n: k + 1 }) as { n: number; a?: number })), [text]);
  const page = /^\d+$/.test(text) && +text >= 1 && +text <= PAGES ? +text : 0;
  const best = page && !found.length ? pageAt(page) : found[0] ? verseAt(idx(found[0].n, found[0].a ?? 1)) : '';
  // It opens at the surah that is being read, and stays as it was left while that is the same.
  useLayoutEffect(() => {
    if (shown.current === `${by}${now}`) return;
    shown.current = `${by}${now}`;
    const row = list.current?.querySelector('[aria-current]'), box = row?.closest('.screen');
    if (!row || !box) return;
    const r = row.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (r.top < b.top + 120 || r.bottom > b.bottom - 100) box.scrollTop += r.top - b.top - b.height * 0.4;
  }, [by, now]);
  return (
    <div className="page wide list-page">
      <h1 className="sr">Surahs</h1>
      <header className="bar">
        <Back to={heart >= 0 ? toHidden(heart) : '#/mushaf'} />
        <label className="search grow"><span className="sr">Surah, verse or page</span><Search />
          <input className="field" type="search" placeholder="Mulk or 67:3" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && best) go(best); }} /></label>
        <Seg label="Sort by" value={by} onChange={setBy} options={[{ id: 'surah', name: 'Surah' }, { id: 'juz', name: 'Juz' }]} />
      </header>
      {!text && (
        <nav className="shelf" aria-label="Places">
          
          {heart < 0 && <>{reads.slice(0, 3).map((k) => <a key={k.id} className="passage" href={toKhatmah(k.id)}><span className="num with-ribbon"><Ribbon />{nameOfK(k)}, {pageIn(k)}</span></a>)}{!reads.length && <a className="passage" href="#/khatmah"><span className="with-ribbon"><Ribbon open />Khatmah</span></a>}<i aria-hidden="true" /></>}
          {s.places.map((p) => <a key={p} className="passage" href={pageAt(p)}><span className="num">{nameOf(firstOf(p))}, {p}</span></a>)}
          {s.places.length > 0 && <i aria-hidden="true" />}
          {PASSAGES.map((p) => <a key={p.name} className="passage" href={verseAt(idx(...p.at))}>{p.name}</a>)}
        </nav>
      )}
      {by === 'juz' && !text ? (
        <div className="surahs" ref={list}>{Q.juz.map((v, k) => (
          <a key={k} className="surah" href={verseAt(v)} aria-current={k + 1 === juz ? 'true' : undefined}><span className="no num">{k + 1}</span><span className="mid"><b>Juz {k + 1}</b><span className="small muted">{title(v)}</span></span><span className="ar">{quran.words(wordsOf(v).slice(0, 2))}</span><span className="at num">{pageOf(v)}</span></a>
        ))}</div>
      ) : (
        <div className="surahs" ref={list}>
          {page > 0 && <a className="surah" href={pageAt(page)}><span className="no" /><span className="mid"><b className="num">Page {page}</b><span className="small muted">{title(firstOf(page))}</span></span></a>}
          {found.map(({ n, a }) => {
            const x = Q.surahs[n - 1], v = idx(n, a ?? 1);
            return <a key={n} className="surah" href={verseAt(v)} aria-current={!text && n === here ? 'true' : undefined}><span className="no num">{n}</span><span className="mid"><b>{x.name}</b><span className="small muted">{a ? `verse ${a}` : x.en}</span></span><span className="ar">{x.ar}</span><span className="at num">{pageOf(v)}</span></a>;
          })}
        </div>
      )}
      {!found.length && !page && <div className="empty"><p>Nothing found</p><button className="btn" onClick={() => setQ('')}>Show all</button></div>}
    </div>
  );
}
