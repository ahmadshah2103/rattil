// Reciting along with the mushaf, as one always does: nothing is marked, nothing lights up, and nobody is told that something was wrong.
// The page turns by itself. What was said is judged all the same and written down, and can be looked at afterwards under Progress.
import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { MicButton, MicProblem } from './mic.tsx';
import { useEngine, useRecital } from './recital.ts';
import { hush } from '../lib/audio.ts';
import type { Aside, Live } from '../lib/engine/live.ts';
import { after, at, courseFrom, fresh, keyIn, keyOf, leads, merge, type Course, type Done } from '../lib/heart.ts';
import { exposed } from '../lib/hifz.ts';
import { jot } from '../lib/journal.ts';
import { pageOf, VERSES, wordsOf } from '../lib/quran.ts';
import { addAttempt, getSettings, type Attempt } from '../lib/store.ts';
import { Trail, wrongOf, type Kept } from '../lib/trail.ts';

/** What came of it. `words`: so many were said. */
export interface Along { from: number; to: number; verses: number; words: number; seconds: number }
const KNOWN = 'rattil.along';
export const clock = (s: number) => `${Math.floor(s / 60)}:${`${Math.floor(s % 60)}`.padStart(2, '0')}`;

/** `v`: the verse where it probably begins. It is found wherever they do. `shows`: whether this page is in view. */
export function ReciteAlong({ v, shows, onPage, onVerse, onEnd }: { v: number; shows: (p: number) => boolean; onPage: (p: number) => void; /** They are at this verse. */ onVerse: (v: number) => void; onEnd: (x: Along | null) => void }) {
  const engine = useEngine(), course = useRef<Course>(null!), done = useRef<Done>(fresh(v)), heard = useRef<Live | null>(null), trail = useRef(new Trail('along')), total = useRef<Along>({ from: v, to: v, verses: 0, words: 0, seconds: 0 });
  const been = useRef(new Set<number>()), back = useRef<[v: number, w: number][]>([]), ended = useRef(onEnd);
  ended.current = onEnd;

  /** Writes down what was said at one place, `until` that second. */
  const keep = useCallback((live: Live, until = live.now) => {
    const c = course.current, wrong = wrongOf(live, c), slips = new Set(wrong.map(([v, w]) => keyOf(v, w))), all = new Set([...live.said.map((w) => keyIn(c, w)), ...slips]);
    trail.current.doubt(live.slips, c);
    all.delete(-1);
    const said = trail.current.said();
    said.forEach((x) => jot(x));
    if (!all.size) return;
    const vs = [...new Set([...all].map((k) => at(k).v))].sort((a, b) => a - b), t = total.current, rules: Attempt['rules'] = {}, seconds = until - t.seconds;
    for (const x of said) for (const [k, [right, asked]] of Object.entries(x.rules) as [keyof Attempt['rules'], [number, number]][]) { const o = (rules[k] ??= [0, 0]); o[0] += right; o[1] += asked; }
    total.current = { from: t.words ? Math.min(t.from, vs[0]) : vs[0], to: t.words ? Math.max(t.to, vs[vs.length - 1]) : vs[vs.length - 1], verses: t.verses + vs.length, words: t.words + all.size, seconds: until };
    void addAttempt({ id: Date.now(), verse: vs[0], to: vs[vs.length - 1], part: 0, mode: 'along', words: all.size, good: all.size - slips.size, rules, tip: '', pace: live.pace, seconds, audio: false }, null);
    jot({ kind: 'along', v: vs[0], to: vs[vs.length - 1], words: all.size, seconds: Math.round(seconds * 10) / 10, pace: Math.round(live.pace * 1000) / 1000, again: back.current.splice(0), wrong });
    for (const v of vs) exposed(v, v); // it was read
  }, []);
  const close = useCallback((live: Live | null) => {
    heard.current = null;
    if (live) keep(live);
    trail.current.settle();
    return total.current.words ? total.current : null;
  }, [keep]);
  const rec = useRecital(useCallback((_r, _m, _pcm, live) => ended.current(close(live ?? heard.current)), [close]));
  const { phase, live, matches, expect, start } = rec;
  if (live) heard.current = live;
  useEffect(() => () => { if (heard.current) close(heard.current); hush(); }, [close]); // they left the page in the middle of it

  const begin = useCallback(() => {
    const s = getSettings();
    done.current = fresh(v); course.current = courseFrom({ v, w: 0 }); trail.current = new Trail('along', course.current); been.current.clear(); back.current = [];
    total.current = { from: v, to: v, verses: 0, words: 0, seconds: 0 };
    void start(course.current.texts, {
      auto: true, patience: 60, heart: course.current.plan, onAside: (x: Aside, round) => trail.current.aside(x, round),
      onKept: s.record ? (x: Kept) => trail.current.store(x, heard.current?.pace ?? 0) : undefined,
    });
  }, [v, start]);
  useEffect(begin, []); // eslint-disable-line react-hooks/exhaustive-deps -- the button that shows this has been pressed

  // They are at another place: go there.
  useEffect(() => {
    if (phase !== 'listening' || !live || !matches.length) return;
    const to = leads(matches, live.anywhere), { begins } = live, seems = begins === undefined ? null : course.current.words[begins];
    if (!to || (to.v === seems?.v && to.w === seems.w)) return;
    const own = begins === undefined ? live : { ...live, said: live.said.filter((w) => w < begins), slips: live.slips?.filter((x) => x.w < begins) };
    done.current = { ...merge(done.current, course.current, own), next: to };
    if (own.said.length) keep(own, live.away);
    course.current = courseFrom(to);
    trail.current.turned(course.current, begins);
    heard.current = null;
    onPage(pageOf(to.v)); onVerse(to.v);
    expect(course.current.texts, course.current.plan);
  }, [phase, matches, live, expect, keep, onPage, onVerse]);

  // Where they are. The page turns when all of it has been said, unless they have gone elsewhere to look something up.
  const place = phase === 'listening' && live?.place !== undefined ? course.current.words[live.place] : undefined, pv = place && place.w >= 0 ? place.v : -1, pw = place?.w ?? -1;
  const next = pv < 0 ? null : after({ v: pv, w: pw }), goal = next && next.v < VERSES ? pageOf(next.v) : 0, last = useRef(0);
  useEffect(() => { if (pv < 0) return; const k = keyOf(pv, pw); if (been.current.has(k)) back.current.push([pv, pw]); else been.current.add(k); }, [pv, pw]);
  useEffect(() => { if (pv >= 0) onVerse(pw + 1 >= wordsOf(pv).length && pv + 1 < VERSES ? pv + 1 : pv); }, [pv, pw, onVerse]);
  useEffect(() => {
    if (!goal) { last.current = 0; return; }
    if (goal === last.current) return;
    const follow = !last.current || shows(last.current), id = setTimeout(() => { last.current = goal; if (follow && !shows(goal)) onPage(goal); }, last.current ? 450 : 0);
    return () => clearTimeout(id);
  }, [goal, shows, onPage]);

  // --- how long it has been
  const [secs, setSecs] = useState(0), on = phase === 'listening';
  useEffect(() => { if (!on) return; const t0 = Date.now(); setSecs(0); const id = setInterval(() => setSecs((Date.now() - t0) / 1000), 500); return () => clearInterval(id); }, [on]);
  const [told] = useState(() => !!localStorage.getItem(KNOWN));
  useEffect(() => { if (on) localStorage.setItem(KNOWN, '1'); }, [on]);
  const failed = !!rec.error || engine.status === 'failed';
  return (
    <div className="foot">
      <div className="toast" aria-live="polite">{failed ? <MicProblem r={rec} /> : <span className="sr">{phase === 'listening' ? 'Listening' : 'One moment…'}</span>}</div>
      <div className="keys">
        <span className="say muted num">{on ? <><i className="dot" />{clock(secs)}</> : ''}</span>
        <MicButton r={rec} onStart={begin} label="Recite along" />
        {failed ? <button className="btn quiet" onClick={() => onEnd(null)}><X />Close</button> : <span className="small muted">{!told && 'Nothing is marked'}</span>}
      </div>
    </div>
  );
}
