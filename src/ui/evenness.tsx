// The whole recitation that a recording belongs to: are holds of one kind equally long, and does the pace stay? Only those who review
// recordings see this. What they say about it is kept apart from the marks on single sounds, and is no mistake of anybody.
import { useEffect, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useHeard } from './heard.ts';
import { ref, title, wordsOf } from '../lib/quran.ts';
import { RULES } from '../lib/rules.ts';
import { holdsIn, paceIn, type Length, type Verse } from '../lib/review/even.ts';
import type { Moment } from '../lib/review/kinds.ts';
import { LONGEST_NOTE } from '../lib/review/files.ts';
import { hearMine, quiet, useMine } from '../lib/review/player.ts';
import { isHidden, pcmOf, type Rec } from '../lib/review/recs.ts';
import { evenOf, opinionOf, sayEven, type Even, type Who } from '../lib/review/reviews.ts';
import { useQuran } from './bits.tsx';

const ANSWERS: { id: Even['answer']; name: string }[] = [{ id: 'even', name: 'Even' }, { id: 'holds', name: 'Holds differ' }, { id: 'pace', name: 'Pace changes' }, { id: 'both', name: 'Both' }, { id: 'unsure', name: 'Not sure' }];
/** Up to so many holds of a kind are all shown. Of more, only those that differ. */
const CHIPS = 12;
const times = (n: number) => n.toFixed(1), part = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(Math.round(n * 100))} %`;

/** `list`: its recordings, in order. What was measured is only shown when they ask for it, so that they can listen and answer without it. */
export function Evenness({ list, me, onNext, onBad }: { list: Rec[]; me: Who; onNext: () => void; onBad: () => void }) {
  const of = list.map((r) => r.key), said = evenOf(of, me), [seen, setSeen] = useState(false), [note, setNote] = useState(said?.note ?? ''), mine = useMine(), on = mine?.what.startsWith('even') ? list.findIndex((r) => r.key === mine.key) : -1;
  useEffect(() => quiet, []);
  const tell = (a: Even['answer'] | null, text = note) => void sayEven(of, me, a, !seen, text.trim() || undefined).catch(onBad);
  const hear = (r: Rec, what: string, at?: Moment, then?: () => void) => void pcmOf(r).then((x) => { if (x) return hearMine(r.key, what, x, 1, at, then); then?.(); }), all = (k: number) => { if (list[k]) hear(list[k], 'even', undefined, () => all(k + 1)); };
  const first = list[0].s.words.find((w) => w[1] >= 0)?.[0] ?? 0, last = [...list.at(-1)!.s.words].reverse().find((w) => w[1] >= 0)?.[0] ?? first, hidden = list.filter((r) => isHidden(r.s, opinionOf(r.key, me))).length;
  return (
    <div className="rv-one">
      <div className="rv-ask"><p className="small muted num">{title(first)}{last > first ? ` to ${ref(last)}` : ''}, the whole recitation</p><h2 id="even-q">Is it even?</h2><p className="muted">Are holds of one kind equally long, and does the pace stay? Slow and fast are both fine. This is a note on style, never a mistake.</p></div>
      <div className="rv-hear"><button type="button" className="btn" aria-pressed={on >= 0} onClick={() => (on >= 0 ? quiet() : all(0))}>{on >= 0 ? <Pause /> : <Play />}{on >= 0 ? `${on + 1} of ${list.length}` : 'Listen'}</button></div>
      <div className="picks rv-picks" role="group" aria-labelledby="even-q">{ANSWERS.map((a) => <button type="button" key={a.id} aria-pressed={said?.answer === a.id} onClick={() => tell(said?.answer === a.id ? null : a.id)}>{a.name}</button>)}</div>
      {said && <input className="field" value={note} maxLength={LONGEST_NOTE} placeholder="Note, if you like" aria-label="Note about the whole recitation" onChange={(e) => setNote(e.target.value)} onBlur={() => { if (note.trim() !== (said.note ?? '')) tell(said.answer); }} />}
      <button type="button" className={said ? 'btn main rv-main' : 'btn quiet rv-mid'} onClick={onNext}>{said ? 'Go on' : 'Skip'}</button>
      {seen ? <Measured list={list} onPlay={(r, what, at) => hear(r, what, at)} /> : hidden > 0 ? <p className="small muted rv-mid">What the app measured can be seen once you have finished {hidden === 1 ? 'the recording' : `the ${hidden} recordings`} in it whose marks are still hidden.</p>
        : <button type="button" className="btn quiet rv-mid" onClick={() => setSeen(true)}>Show what was measured</button>}
    </div>
  );
}
function Measured({ list, onPlay }: { list: Rec[]; onPlay: (r: Rec, what: string, at: Moment) => void }) {
  const quran = useQuran(), heard = useHeard(list), n = list.filter((r) => heard.has(r.key)).length, by = new Map(list.map((r) => [r.key, r]));
  if (n < list.length) return <p className="small muted num rv-mid" role="status">Measuring, {n} of {list.length}…</p>;
  const takes = list.flatMap((r) => heard.get(r.key)!.map((h) => h.take)), kinds = holdsIn(takes), pace = paceIn(takes);
  const chip = (h: Length & { off: boolean }) => <button type="button" key={`${h.key}/${h.v}/${h.w}/${h.c}/${h.t0}`} className={h.off ? 'rv-chip off' : 'rv-chip'} onClick={() => onPlay(by.get(h.key)!, `hold/${h.t0}`, [h.t0, h.t1])} aria-label={`${times(h.counts)} counts, ${title(h.v)}, word ${h.w + 1}${h.off ? ', differs' : ''}`}><span className="ar">{quran.words([wordsOf(h.v)[h.w]])}</span><span className="num">{times(h.counts)}</span></button>;
  const verse = (x: Verse) => <button type="button" key={`${x.key}/${x.t0}`} className={x.jump ? 'rv-pace off' : 'rv-pace'} onClick={() => onPlay(by.get(x.key)!, `pace/${x.t0}`, [x.t0, x.t1])} aria-label={`${ref(x.v)}: ${part(x.slower)} ${x.slower > 0 ? 'slower' : 'faster'} than usual${x.jump ? ', a jump' : ''}`}><span className="num">{ref(x.v)}</span><i style={{ '--from': `${50 + Math.min(0, Math.max(-0.5, x.slower)) * 100}%`, '--long': `${Math.min(0.5, Math.abs(x.slower)) * 100}%` } as React.CSSProperties} /><span className="num">{part(x.slower)}</span></button>;
  return (
    <section className="stack" aria-label="What was measured">
      <div className="stack tight"><h3>Holds of the same kind</h3>
            {kinds.length ? <div className="rv-kinds">{kinds.map((k) => { const far = k.list.filter((h) => h.off), show = k.list.length <= CHIPS ? k.list : far, c = k.list.map((h) => h.counts); return (
              <div key={`${k.rule}/${k.note}/${k.target}`}><p><b>{RULES[k.rule].name}</b> <span className="small muted num">{k.list.length} times, {times(Math.min(...c))} to {times(Math.max(...c))} counts, mostly {times(k.usual)}:</span> <span className={k.uneven ? 'small fair' : 'small muted'}>{k.uneven ? `${far.length} ${far.length === 1 ? 'differs' : 'differ'}` : 'even'}</span></p>{show.length > 0 && <div className="rv-chips">{show.map(chip)}</div>}</div>); })}</div> : <p className="small muted">Too few holds of one kind to compare.</p>}
          </div>
          <div className="stack tight"><h3>Pace</h3>
            {pace ? <><p className="small">{pace.drifts ? <span className="fair">The end is {Math.abs(Math.round(pace.drift * 100))} % {pace.drift > 0 ? 'slower' : 'faster'} than the beginning.</span> : 'No drift from beginning to end.'} {pace.list.some((x) => x.jump) ? <span className="fair">It jumps between verses.</span> : 'No jumps.'} <span className="muted num">One count takes {pace.usual.toFixed(2)} s.</span></p><div className="rv-paces">{pace.list.map(verse)}</div></> : <p className="small muted">Too few verses of some length to compare.</p>}
          </div>
      <p className="small muted">The limits are provisional. A teacher has not set them yet.</p>
    </section>
  );
}
