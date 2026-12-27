// All verses one below the other, without pages: with the translation, and with the meaning of each word for those who want it.
import { memo, useCallback, useMemo, type Ref } from 'react';
import { Play, Square } from 'lucide-react';
import { Ar, useQuran } from './bits.tsx';
import { Flow, type FlowHands, type Place } from './flow.tsx';
import { Heading } from './heading.tsx';
import { Say } from './under.tsx';
import { basmalaOf, eighthAt, nameOf, nameOfEighth, place, readingOf, ref, roughly, tidy, useGloss, VERSES, wordsOf } from '../lib/quran.ts';
import { eachBy, entriesOf, useArabic } from '../lib/arabic/word.ts';
import { useMemory } from '../lib/arabic/memory.ts';
import { known } from '../lib/arabic/passage.ts';
import { stop } from '../lib/audio.ts';
import { isShaded, useSections } from '../lib/sections.ts';
import { useSettings } from '../lib/store.ts';
import { signs } from '../lib/tajweed/text.ts';
import type { Way } from '../lib/tajweed/phonetize.ts';

type Means = ((v: number, k: number) => string) | null;
/** The words of a verse. One of them can be reached with Tab, and from there the arrow keys lead to the others. `means`: what is to stand under a word. */
function Words({ i, way, word, pick, means }: { i: number; way: Way; word: number; pick: number; means: Means }) {
  const lit = (k: number) => `${word === k ? ' play' : ''}${pick === k ? ' picked' : ''}`;
  const ws = wordsOf(i), R = readingOf(i, way), attached = useSettings().font === 'madinah'; // there the signs belong to the last letter
  if (means) return <>{ws.map((w, k) => { const t = means(i, k); return <span key={k} className={`vw${lit(k)}`} role="button" tabIndex={k ? undefined : 0} data-v={i} data-w={k}><span><Ar word={w} reading={R.words[k]} />{!attached && signs(w) && <span className="faint pause">{signs(w)}</span>}</span>{t && <small dir="ltr" lang="en"><Say t={t} /></small>}</span>; })}</>;
  return (
    <>
      {ws.map((w, k) => (
        <span key={k}>{w.rub ? <span className="faint sole" aria-hidden="true">۞ </span> : null}<span className={`vw${lit(k)}`} role="button" tabIndex={k ? undefined : 0} data-v={i} data-w={k}><Ar word={w} reading={R.words[k]} pause={attached} /></span>{signs(w) && !attached ? <span className="faint pause">{signs(w)}</span> : null}{w.sajdah ? <span className="faint sole"> ۩</span> : null}{' '}</span>
      ))}
    </>
  );
}
/** What stands under the words: nothing, what the reader has not learned yet, or everything. */
function useMeans(): Means {
  const { help } = useSettings(), off = help === 'off', data = useArabic(!off), gloss = useGloss(!off), turn = useMemory();
  return useMemo(() => {
    if (off || !data || !gloss) return null;
    const by = eachBy(gloss);
    return (v, k) => (help === 'all' || entriesOf(v, k).some((x) => !known(x)) ? by(v, k) : '');
  }, [off, help, data, !gloss, turn]); // eslint-disable-line react-hooks/exhaustive-deps
}
/** `word`: the one that is being recited, or −1. `on`: this verse is. `pick`: the word there is a card about. */
const One = memo(function One({ v, way, on, word, pick, tl, means, shaded, onPlay }: { v: number; way: Way; on: boolean; word: number; pick: number; tl: string; means: Means; shaded: boolean; onPlay: (v: number) => void }) {
  const eighth = eighthAt(v), quran = useQuran(), { s, a } = place(v), basmala = a === 1 ? basmalaOf(s) : '';
  return (
    <>
      {a === 1 && <div className="surah-head"><Heading surah={s} />{basmala && <p className="ar basmala">{quran.text(basmala)}</p>}</div>}
      <section data-verse={v} className={shaded ? 'verse shaded' : 'verse'} role="group" aria-label={`${nameOf(v)} ${ref(v)}`}>
        <div className="tools">
          <button className="btn quiet num mark" data-v={v} aria-label={`Verse ${ref(v)}`}>{a}</button>
          <button className="btn icon quiet" onClick={() => (on ? stop() : onPlay(v))} aria-label={on ? 'Stop' : `Listen from verse ${a}`}>{on ? <Square /> : <Play />}</button>
          {eighth && <span className="small num begins">{nameOfEighth(eighth)}</span>}
        </div>
        <p className={means ? 'ar vt apart' : 'ar vt'}><Words i={v} way={way} word={word} pick={pick} means={means} /></p>
        {tl && <p className="tl">{tl}</p>}
      </section>
    </>
  );
});
const guess = (v: number) => 80 + 20 * roughly(v);
/** `verse`, `word`: what is being recited, or −1. `picked`: the word there is a card about, as `verse/word`. */
export function Verses({ way, verse, word, picked, tr, onPlay, ...flow }: { way: Way; verse: number; word: number; picked: string; tr: string[] | null; onPlay: (v: number) => void; start: Place; over: number; under: number; onMove: (from: number, to: number, at: Place) => void; hands: Ref<FlowHands> }) {
  const means = useMeans(), { sections } = useSettings(), parts = useSections();
  const draw = useCallback((v: number) => <One v={v} way={way} on={v === verse} word={v === verse ? word : -1} pick={picked.startsWith(`${v}/`) ? +picked.split('/')[1] : -1} tl={tr ? tidy(tr[v]) : ''} means={means} shaded={sections && isShaded(v)} onPlay={onPlay} />, [way, verse, word, picked, tr, means, sections, parts, onPlay]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Flow count={VERSES} guess={guess} draw={draw} label="Verses" className="verses" {...flow} />;
}
