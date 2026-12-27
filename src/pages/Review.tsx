// For those who work on the app: recordings that were kept for training. One place at a time is heard and decided: first each mark of the app,
// then whether anything else is wrong. How that is stored, and what must never happen to it, stands in lib/review/reviews.ts. Nobody else
// comes across this page.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronLeft, ChevronRight, Ellipsis, Folders, Headphones, Pause, Pencil, Play, Trash2 } from 'lucide-react';
import '../review.css';
import { Ar, Seg, TAP, type Lit } from '../ui/bits.tsx';
import { Back, Bar } from '../ui/bar.tsx';
import { Evenness } from '../ui/evenness.tsx';
import { Handing } from '../ui/handing.tsx';
import { useHeard } from '../ui/heard.ts';
import { Marking, usePcm, type Draft } from '../ui/marking.tsx';
import { Sheet } from '../ui/sheet.tsx';
import { stop, usePlayer } from '../lib/audio.ts';
import { RECITERS, reciterOf } from '../lib/reciters.ts';
import { letterOf } from '../lib/letters.ts';
import { note } from '../lib/nav.ts';
import { place, Q, readingOf, title, wordsOf } from '../lib/quran.ts';
import { RULES } from '../lib/rules.ts';
import { getSettings } from '../lib/store.ts';
import { useSamples, type Answer, type Doubt } from '../lib/samples.ts';
import { GROUPS, groupOf, nameOf, nameOfMark, ruleIn, type Moment } from '../lib/review/kinds.ts';
import { closer } from '../lib/review/lengths.ts';
import { hearMasters, hearMine, quiet, second, setPace, setRate, useMine, type Span } from '../lib/review/player.ts';
import { ALL, allRecs, dropRecs, isHidden, isOver, pcmOf, queue, recitationOf, spansOf, type Filter, type Rec } from '../lib/review/recs.ts';
import { dropMark, evenOf, finish, isSame, judgeMark, LONGEST_NAME, opinionOf, putMark, reopen, reviewer, reviewOf, say, says, setAside, setReviewer, uncover, unjudged, useReviews, type Mark, type Opinion, type Own, type Verdict } from '../lib/review/reviews.ts';

const ANSWERS: { id: Verdict['app']; name: string; key: string }[] = [{ id: 'right', name: 'Yes', key: 'Y' }, { id: 'wrong', name: 'No', key: 'N' }, { id: 'unsure', name: 'Not sure', key: 'U' }];
const LOST = 'This could not be saved on the device, and is not kept. The device may be full.';
const heardAs = (x: string) => (x === '' ? 'nothing' : letterOf(x)?.name ?? ({ '\u064E': 'a', '\u0650': 'i', '\u064F': 'u' } as Record<string, string>)[x] ?? x);
/** What the app thinks, as a question. */
function asked(d: Doubt): string {
  const g = groupOf(d.kind), what = nameOf(d.kind).startsWith('Hum') ? 'hum' : 'hold';
  return g === 'short' || g === 'long' ? `Is this ${what} too ${g}?` : g === 'nasal' ? 'Is the hum missing here?' : g === 'bounce' ? 'Is the bounce missing here?' : g === 'letter' ? 'Was this letter said wrong?' : g === 'vowel' ? 'Was this vowel said wrong?' : g === 'missed' ? 'Was this word left out?' : g === 'changed' ? 'Was this word changed?' : `Is it this: ${nameOf(d.kind).toLowerCase()}?`;
}
/** What helps to answer it. */
function hint(d: Doubt): string {
  const g = groupOf(d.kind), rule = ruleIn(d.kind), want = d.letter === undefined ? undefined : letterOf(wordsOf(d.v)[d.w].clusters[d.letter]?.base ?? '')?.name;
  return [g === 'short' || g === 'long' ? `${rule ? `${RULES[rule].name}. ` : ''}By this reciter’s own pace, not in seconds.` : d.heard !== undefined ? `The app heard ${heardAs(d.heard)}${g === 'letter' && want ? ` instead of ${want}` : ''}.` : '', d.mended ? 'It was said again, and right then.' : ''].filter(Boolean).join(' ');
}

export function Review({ at }: { at: string }) {
  useEffect(() => { if (!reviewer().shown) setReviewer({ shown: true }); }, []);
  const turn = useReviews(), kept = useSamples(), all = useMemo(allRecs, [turn, kept]), me = reviewer(), [files, setFiles] = useState(false), [more, setMore] = useState(false), [whole, setWhole] = useState(''), [f, setF] = useState<Filter>(ALL), [again, setAgain] = useState(0), [here, setHere] = useState(at);
  useEffect(() => { setHere(at); setWhole(''); }, [at]);
  // The order stays as it is while somebody goes through it. What they have finished does not slip away under their hands.
  const there = all.map((r) => r.key).join(' '), order = useMemo(() => { const q = queue(all, f, me); return { keys: q.list.map((r) => r.key), kept: q.kept }; }, [there, f, me.name, me.seat, again]); // eslint-disable-line react-hooks/exhaustive-deps
  const by = useMemo(() => new Map(all.map((r) => [r.key, r])), [all]), rec = by.get(here) ?? by.get(order.keys[0] ?? ''), i = rec ? order.keys.indexOf(rec.key) : -1;
  const open = useCallback((key: string) => { quiet(); stop(); setWhole(''); setHere(key); note(`#/review/${key}`); }, []), choose = (p: Partial<Filter>) => { setF({ ...f, ...p }); quiet(); setWhole(''); setHere(''); note('#/review'); };
  const surahs = useMemo(() => [...new Set(all.flatMap((r) => r.s.words.map(([v]) => place(v).s)))].sort((a, b) => a - b), [all]);
  // One that was opened by its address, or that is not in this selection, has the first ones after it.
  const before = i > 0 ? order.keys[i - 1] : undefined, after = i < 0 ? order.keys.find((x) => x !== rec?.key) : order.keys[i + 1], left = order.keys.filter((x) => !isOver(opinionOf(x, me))).length;
  const list = rec ? recitationOf(rec, all) : [], [bad, setBad] = useState(''), act = async (f: (o: Opinion) => Opinion): Promise<boolean> => { try { await say(rec!.key, me, f); setBad(''); return true; } catch { setBad(LOST); return false; } };
  /** The next one that is still to be done, also when it was passed over before. */
  const goOn = () => { const k = [...order.keys.slice(i + 1), ...order.keys.slice(0, Math.max(0, i))].find((x) => !isOver(opinionOf(x, me))) ?? after; if (k) open(k); };
  /** Once all of a recitation was heard, one question about the whole of it. Then the next recording. */
  const finished = () => { if (rec && list.length > 1 && !whole && !evenOf(list.map((r) => r.key), me) && list.every((r) => isOver(opinionOf(r.key, me)))) { quiet(); stop(); setWhole(rec.key); } else goOn(); };
  const aside = (why: 'sound' | 'purpose') => { quiet(); stop(); setMore(false); setWhole(''); void act(setAside(why)); };
  return (
    <div className="page review">
      <Bar back={<Back to="#/settings/recordings" />} title="Review"><button className="btn icon quiet" onClick={() => { quiet(); stop(); setMore(true); }} aria-label="More"><Ellipsis /></button></Bar>
      {!me.name ? <Name /> : <>
        {bad && <p role="alert" className="note">{bad}</p>}
        {!all.length ? <Empty onFiles={() => setFiles(true)} /> : !rec ? <p className="note">{f.state === 'open' && !f.kind && !f.surah ? 'Everything is reviewed.' : 'There is none like this.'}{order.kept > 0 && ` ${order.kept} more cannot be sorted by kind yet, because their marks are still hidden from you.`}</p>
          : whole === rec.key ? <Evenness key={list.map((r) => r.key).join(' ')} list={list} me={me} onBad={() => setBad(LOST)} onNext={() => { setWhole(''); if (isOver(opinionOf(rec.key, me))) goOn(); }} />
          : <One key={`${rec.key} ${me.seat}/${me.name}`} rec={rec} count={i >= 0 ? `${i + 1} of ${order.keys.length}` : ''} share={order.keys.length ? 1 - left / order.keys.length : 0} act={act} before={before} after={after} onOpen={open} onDone={finished} onDrop={async () => { quiet(); try { await dropRecs([rec]); if (after ?? before) open((after ?? before)!); } catch { setBad('It could not be deleted.'); } }} />}
        {f.state === 'open' && order.keys.length > 0 && !left && !whole && <p className="note">All of these are reviewed. <button className="btn" onClick={() => { setAgain(again + 1); setHere(''); note('#/review'); }}>Look for more</button></p>}
      </>}
      <Sheet open={more} onClose={() => setMore(false)} label="More">
        <div className="rv-more stack loose">
          {all.length > 0 && me.name && <section className="stack"><h3>Which recordings</h3>
            <Seg label="Which" value={f.state} onChange={(state) => choose({ state })} options={[{ id: 'open', name: 'To do' }, { id: 'over', name: 'Done' }, { id: 'all', name: 'All' }]} />
            <select className="field" aria-label="Kind of mistake" value={f.kind} onChange={(e) => choose({ kind: e.target.value as Filter['kind'] })}><option value="">Any marks</option><option value="some">With marks</option><option value="none">Without marks</option>{GROUPS.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
            <select className="field" aria-label="Surah" value={f.surah} onChange={(e) => choose({ surah: +e.target.value })}><option value={0}>All surahs</option>{surahs.map((s) => <option key={s} value={s}>{s}. {Q.surahs[s - 1].name}</option>)}</select>
            <p className="small muted num">{order.keys.length} here, {all.filter((r) => isOver(opinionOf(r.key, me))).length} of {all.length} reviewed.{order.kept > 0 && ` ${order.kept} more cannot be sorted by kind yet: their marks are still hidden from you.`}</p></section>}
          {rec && me.name && <section className="stack"><h3>This recording</h3>
            <div className="list"><button className="item" onClick={() => { setMore(false); setWhole(rec.key); }}><span className="grow">Is the whole recitation even?</span><ChevronRight /></button>
              {!opinionOf(rec.key, me).aside && <><button className="item" onClick={() => aside('sound')}><span className="grow">Set aside: the sound is of no use</span></button><button className="item" onClick={() => aside('purpose')}><span className="grow">Set aside: recited wrong on purpose</span></button></>}</div></section>}
          <section className="stack"><h3>Files and names</h3><div className="list"><button className="item" onClick={() => { setMore(false); setFiles(true); }}><span className="grow">Open, save, delete, and who reviews</span><ChevronRight /></button></div></section>
          <section className="stack rv-keys"><h3>Keys</h3><dl className="small">{KEYS.map(([a, b]) => <div key={a}><dt><kbd>{a}</kbd></dt><dd>{b}</dd></div>)}</dl></section>
        </div>
      </Sheet>
      <Handing open={files} onClose={() => setFiles(false)} all={all} />
    </div>
  );
}
const KEYS = [['Y  N  U', 'Yes, no, not sure'], ['Space', 'Recording'], ['P', 'Professional'], ['S', 'Slower'], ['←  →', 'Back, on'], ['↑  ↓', 'Word before, word after'], ['M', 'Mark the chosen word, or say what else is wrong'], ['F', 'Everything else is right']] as const;

function Name() {
  const [name, setName] = useState('');
  return <form className="card stack" onSubmit={(e) => { e.preventDefault(); if (name.trim()) setReviewer({ name }); }}>
    <h2>Who reviews?</h2><p className="muted">Your name or initials stand beside everything you say here. They stay on this device, and go into the files that you save.</p>
    <div className="row"><input className="field" value={name} maxLength={LONGEST_NAME} autoComplete="off" aria-label="Your name or initials" onChange={(e) => setName(e.target.value)} /><button className="btn main" disabled={!name.trim()}>Begin</button></div>
  </form>;
}
const Empty = ({ onFiles }: { onFiles: () => void }) => <div className="card stack"><h2>No recordings yet</h2><p className="muted">Switch on “Recordings for training” in the <a href="#/settings/recordings">settings</a> and recite, or open a file from another device.</p><div><button className="btn" onClick={onFiles}><Folders />Open a file</button></div></div>;


/** A place in a recording that is decided: a mark of the app, or all the rest. */
type Step = { is: 'mark'; d: Doubt; of: string } | { is: 'rest' };
/** Somebody has done something here, so a sound may begin by itself. */
let moved = false;
const SPEEDS = [1, 0.75, 0.5];

function One({ rec, count, share, act, before, after, onOpen, onDone, onDrop }: { rec: Rec; count: string; share: number; act: (f: (o: Opinion) => Opinion) => Promise<boolean>; before?: string; after?: string; onOpen: (key: string) => void; onDone: () => void; onDrop: () => void }) {
  const { s, key } = rec, me = reviewer(), o = opinionOf(key, me), hidden = isHidden(s, o), over = isOver(o), pcm = usePcm(() => pcmOf(rec), key), heard = useHeard([rec]).get(key) ?? [], mine = useMine(), pro = usePlayer(), now = useNow(rec);
  const steps: Step[] = hidden ? [{ is: 'rest' }] : [...s.doubts.filter((d) => d.w >= 0).sort((a, b) => a.t - b.t).map((d): Step => ({ is: 'mark', d, of: nameOfMark(d) })), { is: 'rest' }], ask = (o: Opinion) => { const k = steps.findIndex((x) => x.is === 'mark' && !o.verdicts.some((v) => v.of === x.of)); return k < 0 ? steps.length - 1 : k; };
  const [at, setAt] = useState<number | null>(null), i = Math.min(at ?? ask(o), steps.length - 1), step = steps[i], mark = !over && step.is === 'mark' ? step : null, verdict = mark && o.verdicts.find((x) => x.of === mark.of);
  const [word, setWord] = useState<{ v: number; w: number } | null>(null), [speed, setSpeed] = useState(1), [draft, setDraft] = useState<Draft | null>(null), [sure, setSure] = useState(false), root = useRef<HTMLDivElement>(null);
  useEffect(() => () => { quiet(); stop(); }, []);

  // What is heard. Both play the same words: those of the mark, or everything from the chosen word on.
  const g = mark ? groupOf(mark.d.kind) : null, aside = g === 'missed' ? 1 : 0, timeOf = (m: Parameters<typeof closer>[1]): Moment => closer(s, m, heard);
  const moment = ((): Moment | undefined => {
    if (!mark) return word ? [timeOf({ ...word, kind: 'note' })[0], s.seconds] : undefined;
    const a = verdict?.from !== undefined && verdict.to !== undefined ? [verdict.from, verdict.to] : timeOf(mark.d), b = aside ? a : timeOf({ v: mark.d.v, w: mark.d.w, t: mark.d.t, kind: 'note' });
    return [Math.min(a[0], b[0]), Math.max(a[1], b[1])];
  })();
  const spans: Span[] = mark ? [{ v: mark.d.v, from: Math.max(0, mark.d.w - aside), to: Math.min(wordsOf(mark.d.v).length - 1, mark.d.w + aside) }] : spansOf(s, word ?? undefined);
  const mineOn = mine?.key === key && mine.what === 'here', proOn = !mine && (pro.on || pro.loading);
  const hear = (m = moment, what = 'here') => { if (pcm) void hearMine(key, what, pcm, speed, m); };
  const own = () => { if (mineOn) quiet(); else hear(); };
  const master = (x = spans) => { if (proOn) { stop(); return; } const r = reciterOf(getSettings().reciter); hearMasters((r.timed ? r : RECITERS[0]).id, x, speed); };
  const slower = () => { const x = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; setSpeed(x); setRate(x); setPace(x); };
  const playNow = useRef(hear);
  playNow.current = hear;
  useEffect(() => { if (pcm && moved && !over) playNow.current(); }, [i, !pcm, hidden]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (k: number) => { moved = true; quiet(); stop(); setWord(null); setAt(k); };
  const back = i > 0 && !over ? () => go(i - 1) : before ? () => { moved = true; onOpen(before); } : undefined, on = i < steps.length - 1 && !over ? () => go(i + 1) : after ? () => { moved = true; onOpen(after); } : undefined;
  /** To the next place without an answer. Where they had marked everything before they saw the app, there is nothing more to ask after the last. */
  const onward = async () => {
    const x = opinionOf(key, me), open = unjudged(s.doubts, x);
    if (!open.length && x.first) { if (await act(finish(s.doubts))) { moved = true; onDone(); } return; }
    go(open.length ? ask(x) : steps.length - 1);
  };
  const judge = async (app: Verdict['app']) => { if (mark && await act(judgeMark(mark.of, app))) await onward(); };
  const complete = async () => {
    if (mark || over) return;
    if (!await act((x) => finish(s.doubts)(hidden ? uncover(s.doubts)(x) : x))) return;
    moved = true;
    if (opinionOf(key, me).done !== undefined) onDone(); else { setWord(null); setAt(null); }
  };
  const edit = (m: Own) => { quiet(); stop(); const { id, at: _, blind: __, instead: ___, ...x } = m; setDraft({ mark: x, id }); };
  const other = () => {
    quiet(); stop();
    if (!mark) { if (word) { const [a, b] = timeOf({ ...word, kind: 'note' }); setDraft({ mark: { ...word, from: a, to: b } }); } return; }
    const was = o.marks.find((m) => m.instead === mark.of), [a, b] = verdict?.from !== undefined && verdict.to !== undefined ? [verdict.from, verdict.to] : timeOf(mark.d);
    if (was) edit(was); else setDraft({ mark: { v: mark.d.v, w: mark.d.w, kind: mark.d.kind, letter: mark.d.letter, said: mark.d.heard, from: a, to: b }, instead: mark.of });
  };
  const save = async (m: Mark, d: Draft) => {
    const w = d.mark, same = !!d.instead && m.w === w.w && groupOf(m.kind) === groupOf(w.kind ?? '') && m.letter === w.letter && !m.note && m.said === w.said;
    if (!await act(same ? judgeMark(d.instead!, 'right', Date.now(), { from: m.from, to: m.to }) : putMark(m, hidden, Date.now(), d.id, d.instead))) return;
    setDraft(null); setWord(null);
    if (mark) await onward();
  };

  // The keys. They leave alone what somebody writes, a card that lies over the page, and a button that was reached with the keyboard.
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const t = e.target as Element;
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]') || t.closest('input, textarea, select, [contenteditable]')) return;
    const words = spansOf(s).flatMap((x) => Array.from({ length: x.to - x.from + 1 }, (_, k) => ({ v: x.v, w: x.from + k }))), step = (d: number) => { const k = word ? words.findIndex((x) => x.v === word.v && x.w === word.w) + d : d > 0 ? 0 : words.length - 1; quiet(); stop(); setWord(words[k] ?? null); };
    const does: Record<string, (() => void) | undefined> = {
      ' ': t.closest('button, a, summary') ? undefined : own, p: () => master(), s: slower, arrowleft: back, arrowright: on,
      ...(mark ? { y: () => void judge('right'), n: () => void judge('wrong'), u: () => void judge('unsure'), m: other } : over ? {} : { arrowdown: () => step(1), arrowup: () => step(-1), m: word ? other : undefined, f: () => void complete() }),
    }, f = does[e.key.toLowerCase()];
    if (f && !e.repeat) { e.preventDefault(); f(); }
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); document.addEventListener('keydown', f); return () => document.removeEventListener('keydown', f); }, []);
  // After a click the focus goes back to the page. Otherwise the space bar would press the same button once more.
  const free = (e: React.MouseEvent) => { if (e.detail && !document.querySelector('dialog[open]') && (e.target as Element).closest('button')) root.current?.closest<HTMLElement>('.screen')?.focus({ preventScroll: true }); };

  const verses = mark ? [mark.d.v] : spansOf(s).map((x) => x.v), others = reviewOf(key).filter((x) => !isSame(x, me) && says(x)), marks = steps.length - 1;
  return (
    <div className="rv-one" ref={root} onClick={free}>
      <div className="rv-where"><button className="btn icon quiet" disabled={!back} onClick={back} aria-label="Back"><ChevronLeft /></button>
        <div className="grow"><p className="small muted num">{verses.length ? title(verses[0]) : ''}{verses.length > 1 ? ` to ${place(verses.at(-1)!).a}` : ''}{count && <span>{count}</span>}</p><div className="rv-so-much" role="progressbar" aria-label="Reviewed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}><i style={{ width: `${share * 100}%` }} /></div></div>
        <button className="btn icon quiet" disabled={!on} onClick={on} aria-label="Go on"><ChevronRight /></button></div>

      {over ? <Over o={o} rec={rec} others={others} sure={sure} setSure={setSure} onDrop={onDrop} onAgain={() => { setAt(0); void act(reopen); }} after={after ? () => { moved = true; onOpen(after); } : undefined} />
        : <>
          <div className="rv-ask" aria-live="polite"><h2>{mark ? asked(mark.d) : hidden ? 'Is anything wrong here?' : marks ? 'Is anything else wrong?' : 'Is anything wrong here?'}</h2><p className="muted">{mark ? hint(mark.d) : word ? 'Both play from this word on.' : hidden ? `${TAP} a word that is wrong. What the app thinks comes after.` : `${TAP} a word that is wrong.`}</p></div>
          <div className="rv-text">{verses.map((v) => <Verse key={v} v={v} now={now} rec={rec} at={mark?.d ?? word} letter={mark?.d.letter} own={mark ? [] : o.marks} faint={!!mark} onPick={mark ? undefined : (w) => { if (word?.v === v && word.w === w) { quiet(); stop(); setWord(null); return; } const x = { v, w }; stop(); setWord(x); hear([timeOf({ ...x, kind: 'note' })[0], timeOf({ ...x, kind: 'note' })[1]], 'word'); }} />)}</div>
          <div className="rv-hear"><button className="btn" disabled={!pcm} onClick={own} aria-pressed={mineOn}>{mineOn ? <Pause /> : <Play />}Recording</button><button className="btn" onClick={() => master()} aria-pressed={proOn}>{proOn ? <Pause /> : <Headphones />}Professional</button><button className="btn quiet num" onClick={slower} aria-label={`Speed: ${speed}`}>{speed === 1 ? '1×' : speed === 0.75 ? '¾×' : '½×'}</button></div>
          {pcm === null && <p className="fair small rv-mid">The sound of this recording is gone.</p>}
          {pro.error && !mineOn && <p className="small fair rv-mid" role="alert">{pro.error}</p>}
          {mark ? <><div className="rv-answers" role="group" aria-label={asked(mark.d)}>{ANSWERS.map((x) => <button key={x.id} data-is={x.id} aria-pressed={verdict?.app === x.id} aria-keyshortcuts={x.key} onClick={() => void judge(x.id)}>{x.name}</button>)}</div>
            <button className="btn quiet rv-mid" onClick={other}>Something else is wrong here</button></>
            : word ? <button className="btn main rv-main" onClick={other}>Mark this word</button>
            : <><button className="btn main rv-main" onClick={() => void complete()}><Check />{o.marks.length || marks && !hidden ? 'Everything else is right' : 'Everything is right'}</button>
              {o.marks.length > 0 && <ul className="rv-own" aria-label="Your marks">{o.marks.map((m) => <li key={m.id}><button onClick={() => edit(m)}><span className="ar"><Ar word={wordsOf(m.v)[m.w]} lit={litOf(m.letter)} pause={false} /></span><span className="grow">{nameOf(m.kind)}{m.said !== undefined && <span className="small muted">heard: {heardAs(m.said)}</span>}</span><Pencil /></button></li>)}</ul>}</>}
        </>}
      <Marking draft={draft} pcm={pcm ?? null} ruleAt={(v, w, c) => readingOf(v, s.way).holds.find((h) => h.w === w && h.c === c)?.rule} timeOf={timeOf} onClose={() => { quiet(); setDraft(null); }} onSave={(m, d) => { quiet(); void save(m, d); }} onDelete={(d) => { quiet(); setDraft(null); void act(dropMark(d.id!)); }} onHear={(m) => hear(m, 'draft')} onMaster={(v, w) => master([{ v, from: w, to: w }])} />
    </div>
  );
}
const litOf = (letter?: number): Lit[] | undefined => (letter === undefined ? undefined : [{ a: letter, b: letter, hue: 'whom' }]);

/** A recording that this reviewer has nothing more to say about. Only now they see what others said. */
function Over({ o, rec: { s }, others, sure, setSure, onDrop, onAgain, after }: { o: Opinion; rec: Rec; others: Opinion[]; sure: boolean; setSure: (x: boolean) => void; onDrop: () => void; onAgain: () => void; after?: () => void }): ReactNode {
  const own = s.answers.filter((a) => a.w >= 0);
  return <><div className="rv-ask"><h2>{o.aside ? 'Set aside' : 'Reviewed'}</h2><p className="muted">{!o.aside ? 'Every word without a mark is right.' : o.aside === 'sound' ? 'Nothing can be told from its sound. It goes into no file.' : 'It was recited wrong on purpose. Such recitation is not used, and never goes into a file. It is best deleted.'}</p></div>
    {o.aside && (sure ? <div className="rv-hear"><button className="btn danger" onClick={onDrop}>Delete for good</button><button className="btn quiet" onClick={() => setSure(false)}>Keep</button></div> : <button className="btn rv-mid" onClick={() => setSure(true)}><Trash2 />Delete the recording</button>)}
    {after && <button className="btn main rv-main" onClick={after}>Next<ChevronRight /></button>}
    <button className="btn quiet rv-mid" onClick={onAgain}>{o.aside ? 'Take it back' : 'Go over it again'}</button>
    {(others.length > 0 || own.length > 0 || s.fair !== undefined) && <details className="rv-others"><summary>What others said</summary><div className="stack">
      {others.map((x) => <Other key={`${x.seat}/${x.name}`} o={x} doubts={s.doubts} mine={o} />)}
      {(own.length > 0 || s.fair !== undefined) && <div><h3>Whoever recited</h3><ul className="small">{s.fair !== undefined && <li>{s.fair ? 'Found it judged rightly.' : 'Did not find it judged rightly.'}</li>}{own.map((a, i) => <li key={i}><span className="ar">{wordsOf(a.v)[a.w]?.text}</span> {SAID[a.is]}</li>)}</ul></div>}
    </div></details>}</>;
}
const SAID: Record<Answer['is'], string> = { right: 'was marked, and was right.', wrong: 'was marked, and rightly so.', missed: 'was wrong, and had not been marked.' };

/** The word that is heard now, in the recording or by the professional, as `verse/word`. */
function useNow(rec: Rec): string {
  const mine = useMine(), pro = usePlayer(), [now, set] = useState(''), on = mine?.key === rec.key;
  useEffect(() => {
    if (!on) { set(''); return; }
    const id = setInterval(() => { const t = second(), x = rec.s.words.find((w) => t >= w[2] && t < w[3]); set(x ? `${x[0]}/${x[1]}` : ''); }, 60);
    return () => clearInterval(id);
  }, [on, rec]);
  return on ? now : pro.on && pro.word >= 0 ? `${pro.verse}/${pro.word}` : '';
}

/** `at`: the word that it is about. `faint`: only that one counts now. */
function Verse({ v, now, rec, at, letter, own, faint, onPick }: { v: number; now: string; rec: Rec; at: { v: number; w: number } | null; letter?: number; own: Own[]; faint: boolean; onPick?: (w: number) => void }) {
  const x = spansOf(rec.s).find((y) => y.v === v), first = Math.min(x?.from ?? Infinity, at?.v === v ? at.w : Infinity), last = Math.max(x?.to ?? -1, at?.v === v ? at.w : -1);
  return <p className="rv-verse ar" lang="ar" data-faint={faint || undefined}>{wordsOf(v).map((w, k) => {
    if (k < first || k > last) return null;
    const on = at?.v === v && at.w === k, m = own.filter((y) => y.v === v && y.w === k), is = { 'data-now': now === `${v}/${k}` || undefined, 'data-own': m.length > 0 || undefined }, text = <Ar word={w} lit={on ? litOf(letter) : litOf(m[0]?.letter)} pause={!faint} />;
    return onPick ? <button key={k} {...is} aria-pressed={on} onClick={() => onPick(k)}>{text}</button> : <span key={k} className="rv-word" {...is} aria-current={on || undefined}>{text}</span>;
  })}</p>;
}
function Other({ o, doubts, mine }: { o: Opinion; doubts: Doubt[]; mine: Opinion }) {
  return <div><h3>{o.name}</h3><ul className="small">
    {o.aside && <li>Set aside: {o.aside === 'sound' ? 'the sound is of no use' : 'recited wrong on purpose'}.</li>}
    {doubts.map((d) => { const x = o.verdicts.find((y) => y.of === nameOfMark(d)), y = mine.verdicts.find((z) => z.of === nameOfMark(d)); return x && d.w >= 0 && <li key={x.of}><span className="ar">{wordsOf(d.v)[d.w]?.text}</span> {nameOf(d.kind)}: {x.app === 'unsure' ? 'not sure' : `the app is ${x.app}`}{y && y.app !== x.app && <b className="fair"> (you: {y.app === 'unsure' ? 'not sure' : y.app})</b>}</li>; })}
    {o.marks.map((m) => <li key={m.id}><span className="ar">{wordsOf(m.v)[m.w]?.text}</span> {nameOf(m.kind)}{m.said === undefined ? '' : `, heard: ${heardAs(m.said)}`}{m.note ? `, ${m.note}` : ''}</li>)}
    <li className="muted">{o.done !== undefined ? 'Everything else is right.' : 'Not finished.'}</li>
  </ul></div>;
}
