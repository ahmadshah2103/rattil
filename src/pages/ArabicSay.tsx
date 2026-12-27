// The way back: the meanings stand in the order of the verse, and its words are said from memory. They appear as they are recited, as they
// do by heart, a wrong or missing one in red. Whoever cannot speak now puts the words back over their meanings.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Eye, LayoutGrid, Mic } from 'lucide-react';
import { Ar } from '../ui/bits.tsx';
import { Board, Main } from '../ui/lesson.tsx';
import { MicButton, MicProblem } from '../ui/mic.tsx';
import { useRecital } from '../ui/recital.ts';
import { Chips, colsOf, hear, Line, Listen, useChips, useEnter, useSoon } from '../ui/step.tsx';
import { stop } from '../lib/audio.ts';
import { alarm } from '../lib/alert.ts';
import { jot } from '../lib/journal.ts';
import { courseFrom, fresh, keyOf, merge, NOWHERE, type Course, type Done } from '../lib/heart.ts';
import type { Item, Unit } from '../lib/arabic/passage.ts';

/** Milliseconds for which a hidden word is seen. */
const PEEK = 2600;
const key = (x: Item) => keyOf(x.v, x.w);

export function SayIt({ units, onNext }: { units: Unit[]; onNext: () => void }) {
  const [at, setAt] = useState(0), [done, setDone] = useState<Done>(() => fresh(units[0].v)), [shown, setShown] = useState<ReadonlySet<number>>(new Set()), [peek, setPeek] = useState(-1), [puts, setPuts] = useState(false), [looked, setLooked] = useState(false);
  const course = useRef<Course>(NOWHERE), began = useRef(done), u = units[at];
  const rec = useRecital(useCallback((_r, _m, _pcm, live) => { if (live) setDone(merge(began.current, course.current, live)); }, []));
  const { phase, live } = rec, busy = phase !== 'idle', now = useMemo(() => (busy && live ? merge(began.current, course.current, live) : done), [busy, live, done]);
  const open = (x: Item) => now.said.has(key(x)) || shown.has(key(x)), over = u.items.every(open), wrong = u.items.filter((x) => { const s = now.slips.get(key(x)); return s && !s.mended; }).length;
  const next = u.items.findIndex((x) => !open(x));

  /** From the first word on that is still hidden. A line that is all there is hidden once more. */
  const begin = () => {
    stop(); setPuts(false); setLooked(false); setPeek(-1);
    const x = u.items[next < 0 ? 0 : next], mine = next < 0 ? new Set(u.items.map(key)) : new Set<number>();
    setShown((o) => new Set([...o].filter((k) => !mine.has(k))));
    began.current = { ...done, said: new Set([...done.said].filter((k) => !mine.has(k))), slips: new Map([...done.slips].filter(([k]) => !mine.has(k))), next: { v: x.v, w: x.w } };
    course.current = courseFrom(began.current.next, units[0].v);
    setDone(began.current);
    void rec.start(course.current.texts, { auto: true, patience: 30, heart: course.current.plan });
  };
  /** How this line was said, and since when it stands here. */
  const line = useRef({ since: performance.now(), peeks: 0 });
  const down = (by?: 'skip') => {
    const { since, peeks } = line.current, first = u.items[0], end = u.items[u.items.length - 1];
    if (first.v >= 0) jot({ kind: 'say', v: first.v, from: first.w, to: end.w, by: by ?? (looked ? 'look' : u.items.some((x) => shown.has(key(x))) ? 'choice' : 'voice'), wrong: u.items.filter((x) => now.slips.has(key(x))).map((x) => x.w), peeks, ms: Math.round(performance.now() - since) });
    line.current = { since: performance.now(), peeks: 0 };
  };
  const show = (list: Item[]) => setShown((o) => new Set([...o, ...list.map(key)]));
  const go = () => { down(); setLooked(false); setPeek(-1); if (at + 1 < units.length) setAt(at + 1); else { rec.cancel(); onNext(); } };
  // The next line follows by itself. After a mistake it waits: until the word is said again as it should be, or the voice goes on.
  const beyond = busy && !!units[at + 1]?.items.some((x) => now.said.has(key(x)));
  useSoon(over && !looked && (wrong === 0 || beyond), go, beyond ? 500 : 1100);
  useEnter(go, over);
  const slips = now.slips.size, count = useRef(0);
  useEffect(() => { if (busy && slips > count.current) alarm(); count.current = slips; }, [slips, busy]);
  useEffect(() => { if (peek < 0) return; const id = setTimeout(() => setPeek(-1), PEEK); return () => clearTimeout(id); }, [peek]);

  const stand = u.items.map((x, i) => { const s = now.slips.get(key(x)); return !open(x) ? (peek === i ? 'peek' : 'hide') : s ? (s.mended ? 'mended' : 'slip') : ''; }).join();
  const cols = useMemo(() => { const how = stand.split(','); return colsOf(u, (_, i) => (i === next ? 'next' : 'full')).map((c, i) => ({ ...c, how: how[i] })); }, [u, stand, next]);
  return (
    <Board foot={<>
      <p className="asked-for" aria-live="polite">{!over ? <span className="muted">{puts ? 'Which word comes next?' : 'Say it in Arabic'}</span> : looked ? null : wrong ? <span>{wrong} {wrong === 1 ? 'word' : 'words'} to go over</span> : <span className="verdict yes"><Check />Right</span>}</p>
      {puts ? !over && <Words key={at} items={u.items.slice(next)} onPut={(x) => show([x])} />
        : <div className="keys to-say"><button className="btn quiet" onClick={() => { rec.cancel(); setDone(now); setPuts(true); }} disabled={over}><LayoutGrid />Choices</button><MicButton r={rec} onStart={begin} /><button className="btn quiet" onClick={() => { rec.cancel(); setDone(now); setLooked(true); show(u.items); }} disabled={over}><Eye />Show it</button></div>}
      <MicProblem r={rec} />
    </>} row={over ? <><Listen v={u.v} from={u.items[0].w} to={u.items[u.items.length - 1].w} /><Main onClick={go}>Next<ArrowRight /></Main></> : <>{puts && <button className="btn icon" onClick={begin} aria-label="Say it"><Mic /></button>}<button className="btn wide" onClick={() => { down('skip'); rec.cancel(); onNext(); }}>Skip</button></>}>
      <Line key={at} u={u} cols={cols} focus={next < 0 ? u.items.length - 1 : next} onTap={(i) => { if (open(u.items[i])) return hear(u.items[i]); line.current.peeks++; setPeek(i); }} />
    </Board>
  );
}
/** Words of the verse, of which the next one has to be found. */
function Words({ items, onPut }: { items: Item[]; onPut: (x: Item) => void }) {
  const [list] = useState(items), all = useMemo(() => list.map((x) => x.word.text), [list]), c = useChips(all, () => {}, (n) => onPut(list[n]));
  return <Chips c={c} all={all} show={(i) => <Ar word={list[i].word} plain pause={false} />} ar />;
}
