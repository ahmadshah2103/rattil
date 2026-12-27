// What the pages of the library share: covers, Arabic texts of books, and keeping a book on this device.
import { useEffect, type ReactNode } from 'react';
import { Check, Download, RotateCcw } from 'lucide-react';
import { HEART, PETALS, STAR } from './ornament.ts';
import { canKeep, packedOf, useNoShelf, type Shelf } from '../lib/books.ts';
import { bookKey, countBook, filesHere, jobOf, saveBook, stop, useJobs } from '../lib/kept.ts';
import type { State } from '../lib/remote.ts';

/** A shelf of covers. */
export const Covers = ({ children }: { children: ReactNode }) => <div className="bookcase"><div className="covers">{children}</div></div>;
/** A cover: a frame with a rosette, and the title. */
export function Cover({ ar, children }: { ar: string; children?: ReactNode }) {
  return (
    <span className="cover">
      <svg viewBox="0 0 120 160" aria-hidden="true">
        <rect className="orn-line" x="5" y="5" width="110" height="150" rx="5" /><rect className="orn-line orn-beads" x="8.5" y="8.5" width="103" height="143" rx="3.5" /><rect className="orn-line orn-thin" x="12" y="12" width="96" height="136" rx="2" />
        <g transform="translate(60 38) scale(.5) translate(-49 -50)"><circle className="orn-line orn-plain" cx="49" cy="50" r="33.5" /><path d={PETALS} /><circle className="orn-line orn-plain" cx="49" cy="50" r="17.5" /><path d={STAR} /><path className="orn-plain" d={HEART} /></g>
        <path className="orn-line orn-thin" d="M30 136H52M68 136H90M60 132L64 136L60 140L56 136Z" />
      </svg>
      <b lang="ar" dir="rtl" className={ar.length > 22 ? 'long' : undefined}>{ar}</b>{children}
    </span>
  );
}

const QUOTES = /(﴿[^﴾]*﴾|«[^»]*»|"[^"]*"|“[^”]*”)/;
/** A text with its paragraphs. What it quotes stands out from the words around it. */
export function Prose({ t, ar, quotes = 'said' }: { t: string; ar?: boolean; quotes?: string }) {
  const even = (t.match(/"/g)?.length ?? 0) % 2 === 0;
  return <>{t.split('\n').map((p, k) => <p key={k} {...(ar ? { lang: 'ar', dir: 'rtl', className: 'book-ar' } : {})}>{even ? p.split(QUOTES).map((x, i) => (i % 2 ? <span key={i} className={x[0] === '﴿' ? 'verse-in' : quotes}>{x}</span> : x)) : p}</p>)}</>;
}

export const mb = (n: number) => (n < 1e6 ? `${Math.round(n / 1e3)} KB` : n < 1e9 ? `${(n / 1e6).toFixed(n < 1e8 ? 1 : 0)} MB` : `${(n / 1e9).toFixed(1)} GB`);
/** While a book comes from the server, or when it did not. */
export function Bringing({ state, size }: { state: State & { bring: () => void }; size: number }) {
  if (state.is === 'failed') return <div className="empty" role="alert"><p>It could not be loaded</p><button className="btn" onClick={state.bring}><RotateCcw />Try again</button></div>;
  return state.is === 'coming' ? <div className="bringing"><div className="meter" role="progressbar" aria-label="Loading the book" aria-valuenow={Math.round(100 * state.far)}><i style={{ width: `${100 * state.far}%` }} /></div><span className="small muted num">{mb(size)}</span></div> : <Coming />;
}
/** Keeps a whole tafsir on this device. The apps have all of them anyway. */
export function SaveBook({ shelf, id }: { shelf: Shelf; id: string }) {
  const { files, size } = packedOf(shelf, id), key = bookKey(id), can = canKeep();
  useJobs();
  useEffect(() => { if (can) void countBook(shelf, id); }, [shelf, id, can]);
  if (!can) return null;
  const job = jobOf(key);
  if (job && job.is !== 'failed') return <div className="keeping"><div className="meter" role="progressbar" aria-label="Saving" aria-valuenow={job.n} aria-valuemax={files}><i style={{ width: `${(100 * job.n) / files}%` }} /></div><button className="btn quiet" onClick={() => stop(key)}>Cancel</button></div>;
  if (filesHere(id) >= files) return <span className="small muted row" style={{ gap: 6 }}><Check size={16} />Saved offline</span>;
  return <button className="btn" onClick={() => saveBook(shelf, id)}>{job ? <RotateCcw /> : <Download />}{job ? 'Save the rest' : 'Save offline'}<span className="faint num">{mb(size)}</span></button>;
}
/** While a page of a book is on its way, or did not come. */
export function Coming({ again }: { again?: (() => void) | null }) {
  const shelf = useNoShelf(), ask = again ?? shelf;
  return ask
    ? <div className="empty" role="alert"><p>It could not be loaded</p><button className="btn" onClick={ask}><RotateCcw />Try again</button></div>
    : <div className="coming" aria-hidden="true"><i /><i /><i /></div>;
}
