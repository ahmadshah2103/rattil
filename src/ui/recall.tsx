// A word whose meaning is asked for. It is written or said, chosen from a few, or only recalled: then the learner looks it up and judges.
// What the microphone has heard is never called wrong. It stands in the field, and can be said again, put right, or checked as it is.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { ArrowRight, Check, Eye, List, Mic, Square } from 'lucide-react';
import { Blob } from './blob.tsx';
import { Board, Main } from './lesson.tsx';
import { MicNote } from './mic.tsx';
import { Asks, colsOf, Entry, hear, Line, useEnter, useSoon } from './step.tsx';
import type { State } from './under.tsx';
import { askEar, closeEar, earLevel, earState, loadEar, mindEar, openEar, watchEar, type Heard } from '../lib/ear/client.ts';
import { jot } from '../lib/journal.ts';
import { useSettings } from '../lib/store.ts';
import type { Gloss, Item, Unit } from '../lib/arabic/passage.ts';
import { isMeant, sayings } from '../lib/arabic/told.ts';
import { shapeOf, says } from '../lib/arabic/form.ts';
import { A } from '../lib/arabic/word.ts';

/** What an answer in one's own words is kept as. A choice is kept as its number. */
const WRONG = -1, RIGHT = -2;
/** How the last word was answered. The next one is asked for in the same way: the microphone opens by itself, or the field is ready. */
let by: 'voice' | 'keys' | null = null;
const keyed = () => matchMedia('(hover: hover)').matches;

interface Asked {
  u: Unit;
  /** Which of its words, and which word of the dictionary that is. */
  item: number;
  k: number;
  /** A few meanings, one of them right. */
  options: number[];
  /** In one's own words. The choices are still there, for whoever needs them. */
  own: boolean;
  was: number | null;
  /** How the meanings of the other words are shown. */
  state: (x: Item, i: number) => State;
  gloss: Gloss;
  /** `helped`: they needed the choices for it. */
  onDone: (pick: number, right: boolean, helped: boolean) => void;
  onNext: () => void;
}
export function Recall({ u, item, k, options, own, was, state, gloss, onDone, onNext }: Asked) {
  const free = useSettings().answer === 'own' && own, x = u.items[item], shape = useMemo(() => shapeOf(x, k), [x, k]), mean = (n: number) => says(n, shape, n === k ? x.say : undefined), right = options.indexOf(k);
  const [how, setHow] = useState<'tell' | 'pick' | 'look'>(was === null ? (free ? 'tell' : 'pick') : was < 0 ? 'look' : 'pick');
  const [pick, setPick] = useState(was !== null && was >= 0 ? was : null), [text, setText] = useState(''), [ok, setOk] = useState<boolean | null>(null), [now, setNow] = useState(false), [missed, setMissed] = useState(false);
  const done = how === 'pick' ? pick !== null : how === 'look' || ok !== null, good = how === 'pick' ? pick === right : ok === true, open = how === 'tell' && ok === null;
  const cols = useMemo(() => colsOf(u, (y, i) => (i === item ? (!done ? 'ask' : how === 'look' ? 'full' : 'right') : state(y, i)), k), [done, how]); // eslint-disable-line react-hooks/exhaustive-deps
  useSoon(good && now, onNext, 1050);

  const began = useRef(performance.now()), tries = useRef(0), last = useRef<'voice' | 'keys'>('keys'), wordOf = (n: number) => `w:${A.words[n][0]}`;
  const down = (by: 'voice' | 'keys' | 'choice' | 'look', right: boolean, more: { said?: string; picked?: string; mine?: true } = {}) =>
    jot({ kind: 'ask', of: wordOf(k), ...(x.v >= 0 && { v: x.v, w: x.w }), what: 'meaning', by, ...(free && { own: true }), right, ...(tries.current && { tries: tries.current }), ...more, ms: Math.round(performance.now() - began.current) });
  const choose = (i: number) => { down('choice', i === right, { picked: wordOf(options[i]) }); setPick(i); setNow(true); onDone(i, i === right, free); hear(x); };
  const look = () => { setHow('look'); hear(x); };
  const judge = (t: string, yes: boolean, how: 'voice' | 'keys') => { by = last.current = how; tries.current++; if (yes) down(how, true, { said: t }); setText(t); setOk(yes); hear(x); if (yes) { setNow(true); onDone(RIGHT, true, false); } };
  /** Whoever was wrong, or looked it up, says how it was before it counts. */
  const say = (yes: boolean) => { if (how === 'look') down('look', yes); else down(last.current, yes, { said: text, ...(yes && { mine: true }) }); onDone(yes ? RIGHT : WRONG, yes, false); onNext(); };
  const beside = [item - 2, item - 1, item + 1, item + 2].map((i) => u.items[i]?.say ?? '').join(' '), only = (t: string) => t.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\b(the|a|an)\b/g, ' ').replace(/ +/g, ' ').trim(), meant = (t: string) => isMeant(t, k, x.say, gloss, beside) || only(t) === only(mean(k));
  const heard = (h: Heard) => {
    if (h.pause === 'no') return;
    const t = h.fits ?? (meant(h.text) ? h.text : null);
    if (t) judge(t, true, 'voice'); else if (h.pause === 'long') { tries.current++; setText(h.text); setMissed(true); }
  };
  useEnter(how === 'look' && was === null ? () => say(true) : ok === false ? () => say(false) : onNext, done);
  return (
    <Board foot={how === 'look' ? <Entry k={k} item={x} /> : <>
      <p className="asked-for" aria-live="polite">{!done ? <span className="muted">{open && missed ? 'Say it again, or write it' : 'What does it mean?'}</span> : good ? <span className="verdict yes"><Check />Right</span> : <span>It means <b>“{mean(k)}”</b></span>}</p>
      {how === 'tell' ? <Tell text={text} ok={ok} onText={(t) => { setText(t); setMissed(false); }} onDone={() => (ok !== null ? (ok ? onNext() : say(false)) : text.trim() ? judge(text, meant(text), 'keys') : keyed() && look())} asks={open ? { say: () => [...new Set([...sayings(k, x.say, gloss), only(mean(k))])], heard } : null} />
        : <Asks options={options.map(mean)} right={right} picked={pick} onPick={choose} />}
    </>} row={open ? <><button className="btn wide" onClick={() => setHow('pick')}><List />Choices</button><button className="btn wide" onClick={look}><Eye />Show it</button></>
      : how === 'look' && was === null ? <><button className="btn wide" onClick={() => say(false)}>Not yet</button><Main onClick={() => say(true)}><Check />Knew it</Main></>
        : ok === false ? <><button className="btn wide" onClick={() => say(true)}>I was right</button><Main onClick={() => say(false)}>Next<ArrowRight /></Main></>
          : <Main onClick={onNext} off={!done}>Next<ArrowRight /></Main>}>
      <Line u={u} cols={cols} focus={item} onTap={(i) => hear(u.items[i])} />
    </Board>
  );
}

/** A field with a microphone at its end. `asks`: what may be said, as long as nothing was answered. */
function Tell({ text, ok, onText, onDone, asks }: { text: string; ok: boolean | null; onText: (t: string) => void; onDone: () => void; asks: { say: () => string[]; heard: (h: Heard) => void } | null }) {
  const ear = useSyncExternalStore(watchEar, earState), field = useRef<HTMLInputElement>(null), last = useRef(asks), at = useRef(0), on = ear.phase === 'on', open = !!asks;
  last.current = asks;
  useEffect(() => {
    if (!open) return;
    askEar({ phrases: last.current!.say(), on: (h) => last.current?.heard(h) });
    if (by === 'voice') void openEar();
    if (keyed() || by === 'keys') field.current?.focus({ preventScroll: true });
    return () => askEar(null);
  }, [open]);
  useEffect(mindEar, [ear.error]);
  const send = (e: FormEvent) => { e.preventDefault(); if (e.timeStamp - at.current < 350) return; at.current = e.timeStamp; onDone(); }; // a key that is held sends it again and again
  const turn = () => { if (ear.phase === 'off') { by = 'voice'; void openEar(); } else { by = null; closeEar(); } };
  return (
    <form className="tell" data-ok={ok === null ? undefined : ok ? 'yes' : 'no'} onSubmit={send}>
      <input ref={field} className="field" value={text} onChange={(e) => onText(e.target.value)} readOnly={ok !== null} placeholder={on ? 'Say it' : 'Write or say it'} aria-label="What it means" enterKeyHint="done" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} />
      {ok === null && text.trim() && <button className="check" aria-label="Check it"><Check /></button>}
      {!ear.failed && <button type="button" className={`mic small${on ? ' on' : ''}`} onPointerDown={loadEar} onClick={turn} disabled={ok !== null || ear.phase === 'opening'} aria-label={on ? 'Stop listening' : 'Say it'}><Blob level={earLevel} mode={on ? 'live' : ear.phase === 'opening' ? 'busy' : 'rest'} />{on ? <Square /> : <Mic />}</button>}
      {ear.error && ok === null && <MicNote error={ear.error} />}
    </form>
  );
}
