// A verse and what a book of tafsir says about it, from verse to verse.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown } from 'lucide-react';
import { Back, Bar } from '../ui/bar.tsx';
import { useQuran } from '../ui/bits.tsx';
import { Picker } from '../ui/picker.tsx';
import { Said, Sources, useNote } from '../ui/note.tsx';
import { toTop } from '../ui/screen.tsx';
import { pack, useShelf, type Notes } from '../lib/books.ts';
import { place, ref, tidy, title, useTranslation, VERSES } from '../lib/quran.ts';
import { useSettings } from '../lib/store.ts';
import { go } from '../lib/nav.ts';

const to = (v: number) => `#/tafsir/${ref(v).replace(':', '/')}`;
export function TafsirPage({ v }: { v: number }) {
  const quran = useQuran(), s = useSettings(), tr = useTranslation(s.translation), note = useNote(v), shelf = useShelf(), box = useRef<HTMLDivElement>(null), [pick, setPick] = useState(false), [books, setBooks] = useState(false);
  const from = Math.min(note.from, v), last = Math.max(note.to, v), was = useRef(v);
  useLayoutEffect(() => { if (was.current !== v) { was.current = v; toTop(box.current); } }, [v]);
  // The next surah is on its way before it is asked for.
  const book = note.book, soon = last + 1 < VERSES ? place(last + 1).s : 0;
  useEffect(() => { if (shelf && book && soon && soon !== place(v).s) void pack<Notes>(book.id, soon, book.v).catch(() => {}); }, [shelf, book, soon, v]);
  const verses = Array.from({ length: last - from + 1 }, (_, k) => from + k), name = last > from ? `${title(from)}–${place(last).a}` : title(v);
  return (
    <div className="page reading" ref={box}>
      <Bar back={<Back to={`#/mushaf/${ref(v).replace(':', '/')}`} />} title={name}><button className="btn quiet to-books" onClick={() => setBooks(true)} aria-label={`Tafsir: ${note.book?.name ?? ''}`}>{note.book?.name}<ChevronDown /></button></Bar>
      <article className="stack loose turn" key={`${from}/${note.book?.id}`}>
        <div className="stack">
          <p className="ar verse-of" lang="ar">{verses.map((x) => <span key={x} className={x === v || last === from ? '' : 'beside'}>{quran.verse(x)} </span>)}</p>
          {s.showTranslation && tr && <p className="muted prose">{verses.map((x) => tidy(tr[x])).join(' ')}</p>}
        </div>
        <Said note={note} />
      </article>
      <div className="foot-bar trio">
        {from > 0 ? <a className="btn icon" href={to(from - 1)} data-step="" aria-label="The verse before"><ArrowLeft /></a> : <i />}
        <button className="btn num" onClick={() => setPick(true)} aria-label={`${ref(v)}, choose a verse`}>{ref(v)}</button>
        {last + 1 < VERSES ? <a className="btn main" href={to(last + 1)} data-step="">Next<ArrowRight /></a> : <i />}
      </div>
      <Picker open={pick} i={v} onClose={() => setPick(false)} onPick={(x) => { setPick(false); go(to(x), 'step'); }} />
      <Sources open={books} onClose={() => setBooks(false)} />
    </div>
  );
}
