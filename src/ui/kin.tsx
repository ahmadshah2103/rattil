// The way from a word to its root, and on to every place of it: a part of the card about a word, the tiles of the words of a root, and the
// bar under the mushaf that leads from place to place.
import { useMemo, useState } from 'react';
import { ChevronRight, ChevronsUpDown, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { A, label, useArabic } from '../lib/arabic/word.ts';
import { hop, kinBy, kinWith, numbered, spotsOf, verseIn, wordIn, type Kin } from '../lib/arabic/kin.ts';
import { toAmong, toRoot } from '../lib/to.ts';

export const many = (n: number) => n.toLocaleString('en');
export const times = (n: number) => (n === 1 ? 'once' : `${many(n)} times`);
/** What it is called: the letters of the root, or the word itself where there is none. */
export const nameOfKin = (kin: Kin) => (kin.root ? [...kin.root].join(' ') : A.words[kin.words[0]][1]);

/** A few of the words are shown in the card, the others on the page of the root. */
const FEW = 6;
/** `now`: the one that is meant, as a number of the dictionary. `few`: not all of them, but that one always. */
export function Words({ kin, now = -1, few = false }: { kin: Kin; now?: number; few?: boolean }) {
  const all = few && kin.words.length > FEW ? kin.words.filter((k, i) => i < (kin.words.indexOf(now) < FEW ? FEW : FEW - 1) || k === now) : kin.words;
  return (
    <div className="kins">
      {all.map((k) => { const [, show, , mean, , count] = A.words[k]; return <a key={k} className="kin-word" href={toRoot(kin.key, kin.words.indexOf(k) + 1)} aria-current={k === now || undefined}><span className="ar sole">{show}</span><span>{label(mean)}</span><i className="num">{many(count)}</i></a>; })}
    </div>
  );
}
/** In the card about a word: its root, and what else comes from that. All of it leads on to the page of the root. */
export function Family({ k }: { k: number }) {
  const kin = kinWith(k), n = spotsOf(kin).length, more = kin.words.length - FEW;
  if (n === 1) return <h2>Only here in the Quran</h2>;
  return (
    <section className="kin-card">
      <a className="kin-head" href={toRoot(kin.key)}>{kin.root && <span className="ar sole">{nameOfKin(kin)}</span>}<span className="grow num">{kin.root ? 'Root, ' : ''}{times(n)}{kin.root ? '' : ' in the Quran'}</span><ChevronRight /></a>
      {kin.words.length > 1 && <Words kin={kin} now={k} few />}
      {more > 0 && <a className="kin-more num" href={toRoot(kin.key)}>{more} more {more === 1 ? 'word' : 'words'}</a>}
    </section>
  );
}

/** The mushaf shows the places of a root. `n`: of the so many-th of its words, or 0. `w`: the word of the verse in the address. */
export interface Among { key: string; n: number; w: number }
/** `led`: another number when a link led to another place. `from`, `to`: the verses in view. */
export function useAmong(a: Among | undefined, v: number, led: number, from: number, to: number) {
  const data = useArabic(!!a), [mine, setMine] = useState({ led, at: a ? numbered(v, a.w) : -1 }), at = mine.led === led || !a ? mine.at : numbered(v, a.w);
  const kin = useMemo(() => (a && data ? kinBy(a.key) : null), [a?.key, data]), n = a?.n ?? 0, spots = useMemo(() => (kin ? spotsOf(kin, n) : []), [kin, n]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!a) return null;
  if (mine.led !== led) setMine({ led, at });
  const inView = (x: number) => verseIn(x) >= from && verseIn(x) <= to, here = spots.filter(inView);
  // Whoever turns the pages is at the first place of the page they come to. Without one there, they are still where they were.
  const now = inView(at) || !here.length ? at : here[0];
  return {
    kin, n, spots, here, verse: verseIn(now), word: wordIn(now), shown: inView(now), nth: spots.indexOf(now) + 1,
    address: toAmong(a.key, n, verseIn(now), wordIn(now)), hop: (by: 1 | -1) => hop(spots, now, by, from, to), put: (x: number) => setMine({ led, at: x }),
  };
}

/** Stands where the player does. Its buttons lead from place to place, and what is in the middle back to the list of them. */
export function PlacesBar({ kin, n, count, at, ref_, away, loading, on, onPlay, onHop, ends, onBack }: {
  kin: Kin; n: number; count: number; /** The so many-th place, from 1. */ at: number; ref_: string;
  /** The page of that place, when another one is in view. */
  away: number; loading: boolean; on: boolean; onPlay: () => void; onHop: (by: 1 | -1) => void; ends: [first: boolean, last: boolean]; onBack: () => void;
}) {
  const name = n ? A.words[kin.words[n - 1]]?.[1] ?? '' : nameOfKin(kin), body = <span><b><i className="ar sole">{name}</i></b><span className="small num">{away ? `Back to page ${away}` : `${many(at)} of ${many(count)}`}</span></span>;
  return (
    <div className="player by-place">
      <button className="btn icon quiet" onClick={() => onHop(-1)} disabled={ends[0]} aria-label="Place before"><SkipBack /></button>
      <button className={`btn icon main${loading ? ' wait' : ''}`} onClick={onPlay} aria-label={on ? 'Pause' : `Listen to ${ref_}`}>{on ? <Pause /> : <Play />}</button>
      <button className="btn icon quiet" onClick={() => onHop(1)} disabled={ends[1]} aria-label="Next place"><SkipForward /></button>
      {away ? <button className="meta" onClick={onBack}>{body}</button> : <a className="meta" href={toRoot(kin.key, n)} aria-label={`${many(at)} of ${many(count)}, all places of ${name}`}>{body}<ChevronsUpDown /></a>}
    </div>
  );
}
