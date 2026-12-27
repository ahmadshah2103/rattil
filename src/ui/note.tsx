// What a book of tafsir says about a verse.
import { Check, ChevronRight } from 'lucide-react';
import { Sheet } from './sheet.tsx';
import { Prose, SaveBook } from './book.tsx';
import { useNoShelf, usePack, useShelf, type Notes, type Tafsir } from '../lib/books.ts';
import { idx, place, ref } from '../lib/quran.ts';
import { save, useSettings } from '../lib/store.ts';

export interface Note { book: Tafsir | undefined; /** Not there yet: null. The book says nothing: ''. */ text: string | null; /** The verses that this is about. */ from: number; to: number; again: (() => void) | null }
export function useNote(v: number | null): Note {
  const shelf = useShelf(), none = useNoShelf(), s = useSettings(), at = v === null ? null : place(v), book = shelf?.tafsir.find((t) => t.id === s.tafsir) ?? shelf?.tafsir[0];
  const { data, again } = usePack<Notes>(at && book ? book.id : null, at?.s ?? 0, book?.v);
  if (!at || v === null || !data) return { book, text: null, from: v ?? 0, to: v ?? 0, again: again ?? none };
  const k = data.of[at.a - 1], a = k < 0 ? at.a - 1 : data.of.indexOf(k), z = k < 0 ? at.a - 1 : data.of.lastIndexOf(k);
  return { book, text: k < 0 ? '' : data.t[k], from: idx(at.s, a + 1), to: idx(at.s, z + 1), again };
}
/** The lines of a note, each in the way of its book. A dictionary has a word and its meaning in each line. */
export function Said({ note, short }: { note: Note; short?: number }) {
  const { book, text, again } = note;
  if (text === null || !book) return again ? <p className="muted" role="alert">It could not be loaded. <button className="link" onClick={again}>Try again</button></p> : <div className="coming" aria-hidden="true"><i /><i /></div>;
  if (!text) return <p className="muted">{book.id === 'siraj' ? 'No rare words in this verse' : `${book.name} has no note on this verse`}</p>;
  let t = text;
  if (short && t.length > short * 1.25) t = `${t.slice(0, t.lastIndexOf(' ', short)).replace(/[\s.,،:;؛]+$/, '')} …`;
  if (book.id === 'siraj') return <dl className="rare" lang="ar" dir="rtl">{t.split('\n').map((l, k) => { const i = l.indexOf(':'); return <div key={k}><dt>{i < 0 ? l : l.slice(0, i)}</dt><dd>{i < 0 ? '' : l.slice(i + 1).trim()}</dd></div>; })}</dl>;
  return <div className={book.lang === 'en' ? 'prose' : 'arabic-prose'}><Prose t={t} ar={book.lang === 'ar'} quotes="" /></div>;
}
/** In the card of a verse: the beginning, and the way to the page. */
export function InCard({ v }: { v: number }) {
  const note = useNote(v), at = ref(v).replace(':', '/');
  return (
    <section className="stack tight in-card">
      <a className="row between plain" href={`#/tafsir/${at}`}><h3>{note.book ? <>Tafsir <span className="muted">{note.book.name}</span></> : 'Tafsir'}</h3><ChevronRight size={18} /></a>
      {note.to > note.from && <span className="small muted num">On verses {place(note.from).a} to {place(note.to).a}</span>}
      <Said note={note} short={420} />
    </section>
  );
}
/** Which book, and keeping it on this device. */
export function Sources({ open, onClose }: { open: boolean; onClose: () => void }) {
  const shelf = useShelf(), s = useSettings(), now = shelf?.tafsir.find((t) => t.id === s.tafsir);
  return (
    <Sheet open={open} onClose={onClose} label="Tafsir" foot={shelf && now && <SaveBook key={now.id} shelf={shelf} id={now.id} />}>
      <div className="list" role="radiogroup" aria-label="Book">{shelf?.tafsir.map((t) => (
        <button key={t.id} className="item" role="radio" aria-checked={t.id === s.tafsir} onClick={() => save({ tafsir: t.id })}><span className="grow two">{t.name}<span className="small muted">{t.lang === 'en' ? 'In English' : t.note}</span></span><span className="ar sole">{t.ar}</span>{t.id === s.tafsir ? <Check /> : <i className="gap" />}</button>
      ))}</div>
      {now && <p className="small muted">{now.by}. From <a href={now.url} target="_blank" rel="noopener">{now.from.replace(/, version.*/, '')}</a>{/version (.*)/.exec(now.from) ? `, version ${/version (.*)/.exec(now.from)![1]}` : ''}</p>}
    </Sheet>
  );
}
