// Some words of a verse among their neighbours, so that one sees where they are.
import { Ar } from './bits.tsx';
import { wordsOf } from '../lib/quran.ts';

/** `marks`: the class of each word that is meant. */
export function Around({ v, marks }: { v: number; marks: Map<number, string> }) {
  const all = wordsOf(v), first = Math.max(0, Math.min(...marks.keys()) - 2), last = Math.min(all.length - 1, Math.max(...marks.keys()) + 2);
  return <span className="ar" dir="rtl">{first > 0 && '… '}{all.slice(first, last + 1).map((word, n) => <span key={n}><span className={marks.get(first + n)}><Ar word={word} plain pause={false} /></span>{' '}</span>)}{last < all.length - 1 && '…'}</span>;
}
