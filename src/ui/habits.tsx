// What keeps coming back in how somebody recites: the rule or the letter, how often, and in which words. Each word is a tile by itself,
// so that nobody reads them as one line, and leads to its verse.
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Ar, Quoted } from './bits.tsx';
import { seat, type Habit } from '../lib/habits.ts';
import { letterOf } from '../lib/letters.ts';
import { link, pieces, readingOf, ref, title, wordsOf } from '../lib/quran.ts';
import { familyOf, RULES } from '../lib/rules.ts';
import { useSettings } from '../lib/store.ts';

/** So many tiles are shown at first, in rows of three. When there are more words, the last tile opens the rest. */
const FIRST = 6;
/** A word with more letters than this takes the room of two. */
const LONG = 7;
/** `app`: where the app is, for a page outside of it. */
export const Habits = ({ list, app = '' }: { list: Habit[]; app?: string }) => <div className="list">{list.map((h) => <Row key={`${h.rule ?? h.letter}/${h.how}`} h={h} app={app} />)}</div>;

function Row({ h, app }: { h: Habit; app: string }) {
  const { way } = useSettings(), [all, setAll] = useState(false), first = useRef<HTMLAnchorElement>(null), rule = h.rule && RULES[h.rule];
  // Each word once, at the last verse it was in.
  const places = [...new Map([...h.at].reverse().map((x) => [wordsOf(x[0])[x[1]].text, x])).values()].reverse(), n = all || places.length <= FIRST ? places.length : FIRST - 1;
  useEffect(() => { if (all) first.current?.focus({ preventScroll: true }); }, [all]);
  return (
    <div className="habit" style={{ '--c': h.rule ? `var(--r-${familyOf[h.rule]})` : 'var(--ink)' } as CSSProperties}>
      <h4>{rule ? rule.name : `The letter ${letterOf(h.letter!)?.name ?? ''}`}<span className="term"><Quoted t={rule ? rule.term.ar : h.letter!} /></span></h4>
      <p className="small muted num">{rule ? (h.rule === 'qalqalah' ? 'Missing' : h.how === 'short' ? 'Too short' : 'Too long') : h.how ? <>Sounds like <Quoted t={letterOf(h.how)?.ar ?? h.how} /></> : 'Goes missing'}, <span>{h.off} of {h.asked}</span></p>
      <div style={{ '--n': Math.min(3, places.length) } as CSSProperties}>
        {places.slice(0, n).map(([v, w], i) => {
          const word = wordsOf(v)[w], part = pieces(v).findIndex(([a, b]) => w >= a && w <= b);
          return (
            <a key={`${v}/${w}`} ref={i === FIRST - 1 ? first : undefined} className={word.clusters.length > LONG ? 'long' : undefined} href={app + link(v, Math.max(0, part))} aria-label={`${word.text}, ${title(v)}`}>
              <span className="ar">{h.rule ? <Ar word={word} reading={readingOf(v, way).words[w]} only={familyOf[h.rule]} pause={false} /> : <Ar word={word} lit={word.clusters.flatMap((c, i) => (seat(c.base) === h.letter ? [{ a: i, b: i, hue: 'part' as const }] : []))} pause={false} />}</span>
              <span className="small muted num">{ref(v)}</span>
            </a>
          );
        })}
        {n < places.length && <button onClick={() => setAll(true)} aria-label={`${places.length - n} more words`}><span className="num">+{places.length - n}</span><span className="small muted">more</span></button>}
      </div>
    </div>
  );
}
