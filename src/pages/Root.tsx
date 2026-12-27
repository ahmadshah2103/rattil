// The page of a root: the words that come from it, and below them every place of it in the Quran, or of the word that is chosen. A place
// leads to its page of the mushaf, where all of them are lit.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';
import { useQuran } from '../ui/bits.tsx';
import { Back, Bar } from '../ui/bar.tsx';
import { Coming } from '../ui/book.tsx';
import { many, nameOfKin, times, Words } from '../ui/kin.tsx';
import { pieces, title, useGloss, wordsOf } from '../lib/quran.ts';
import { A, eachBy, label, useArabic, useNoCourse } from '../lib/arabic/word.ts';
import { kinBy, rowsOf, spotsOf, type Kin, type Row } from '../lib/arabic/kin.ts';
import { toAmong, toRoot } from '../lib/to.ts';

export function RootPage({ of, n }: { of: string; n: number }) {
  const data = useArabic(), missing = useNoCourse(), kin = data && kinBy(of);
  return (
    <div className="page">
      <Bar back={<Back to="#/mushaf" />} title={kin && !kin.root ? 'Word' : 'Root'} />
      {kin ? <Places kin={kin} n={kin.words[n - 1] === undefined || kin.words.length === 1 ? 0 : n} /> : data ? <p className="muted">There is no such root.</p> : missing && <Coming again={missing} />}
    </div>
  );
}
/** So many rows are written at a time. The next ones are there before the reader comes to them. */
const SOME = 30;
function Places({ kin, n }: { kin: Kin; n: number }) {
  const all = useMemo(() => spotsOf(kin), [kin]), spots = useMemo(() => (n ? spotsOf(kin, n) : all), [kin, n, all]), rows = useMemo(() => rowsOf(spots, pieces), [spots]);
  const gloss = useGloss(), own = useMemo(() => (gloss ? eachBy(gloss) : null), [gloss]), k = kin.words[n ? n - 1 : 0], [, show, , mean] = A.words[k], one = kin.words.length === 1;
  const [much, setMuch] = useState({ of: n, rows: SOME }), written = much.of === n ? much.rows : SOME, end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (written >= rows.length) return;
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setMuch({ of: n, rows: written + SOME }); }, { root: end.current!.closest('.screen'), rootMargin: '1400px' });
    io.observe(end.current!);
    return () => io.disconnect();
  }, [n, written, rows.length]);
  return (
    <>
      <div className="kin-top">
        <span className="ar sole">{nameOfKin(kin)}</span>
        <p className="muted num">{one ? <>{kin.root && <span className="ar sole">{show}</span>}{label(mean)}, {times(all.length)}</> : `${kin.words.length} words, ${times(all.length)}`}</p>
      </div>
      {!one && <Words kin={kin} now={n ? k : -1} />}
      {!one && <div className="kin-of"><h2 className="num">{n ? <><span className="ar sole">{show}</span>{times(spots.length)}</> : `All ${many(all.length)}`}</h2>{n > 0 && <a className="btn quiet num" href={toRoot(kin.key)}>Show all {many(all.length)}</a>}</div>}
      <div className="list kin-places">{rows.slice(0, written).map((r) => <Place key={`${r.v}/${r.a}`} r={r} to={toAmong(kin.key, n, r.v, r.hits[0])} say={own} />)}</div>
      <div ref={end} />
    </>
  );
}
/** Some words of a verse, as one link. Those that are meant are underlined, and stand in English below. */
function Place({ r, to, say }: { r: Row; to: string; say: ((v: number, w: number) => string) | null }) {
  const quran = useQuran(), ws = wordsOf(r.v), before = r.a > 0, after = r.b < ws.length - 1, bits: [text: string, hit: boolean][] = [];
  for (let w = r.a; w <= r.b; w++) { const hit = r.hits.includes(w), t = quran.words([ws[w]]), last = bits[bits.length - 1]; if (last && !last[1] && !hit) last[0] += ` ${t}`; else bits.push([t, hit]); }
  return (
    <a className="at-place" href={to}>
      <span className="ar">{before && <i>… </i>}{bits.map(([t, hit], i) => <span key={i}>{i > 0 && ' '}{hit ? <b>{t}</b> : t}</span>)}{after && <i> …</i>}</span>
      <span className="small num">{title(r.v)}</span>
      <span className="kin-says">{say ? r.hits.map((w) => say(r.v, w)).filter(Boolean).join(', ') : ''}</span>
      <ChevronRight />
    </a>
  );
}
