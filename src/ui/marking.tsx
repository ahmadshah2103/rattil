// A mistake in a recording that is reviewed: where it is, what it is, and at which moment. For a new one, and for one that has to be put right.
import { useEffect, useMemo, useState } from 'react';
import { Headphones, Trash2, Volume2 } from 'lucide-react';
import { Arabic, useQuran } from './bits.tsx';
import { Sheet } from './sheet.tsx';
import { RATE } from '../lib/engine/measure.ts';
import { LETTERS } from '../lib/letters.ts';
import { title, wordsOf } from '../lib/quran.ts';
import { groupOf, GROUPS, kindOf, type Group, type Moment } from '../lib/review/kinds.ts';
import { LONGEST_NOTE } from '../lib/review/files.ts';
import type { Mark } from '../lib/review/reviews.ts';
import type { Rule } from '../lib/tajweed/phonetize.ts';

const VOWELS = [{ s: '\u064E', name: 'a' }, { s: '\u0650', name: 'i' }, { s: '\u064F', name: 'u' }];
export interface Draft { mark: Partial<Pick<Mark, 'kind'>> & Omit<Mark, 'kind'>; /** One of their own that is changed. */ id?: number; /** A mark of the app that is put right. */ instead?: string }
/** Seconds that are shown around a moment. */
const AROUND = 1;

export function Marking({ draft, pcm, ruleAt, timeOf, onClose, onSave, onDelete, onHear, onMaster }: {
  draft: Draft | null; pcm: Int16Array | null; /** The rule of the hold on a letter, if there is one. */ ruleAt: (v: number, w: number, c: number) => Rule | undefined;
  timeOf: (m: { v: number; w: number; kind: string; letter?: number }) => Moment; onClose: () => void; onSave: (m: Mark, d: Draft) => void; onDelete: (d: Draft) => void; onHear: (at: Moment) => void; onMaster: (v: number, w: number) => void;
}) {
  return (
    <Sheet open={!!draft} onClose={onClose} label={draft?.id === undefined && !draft?.instead ? 'Mark a mistake' : 'Change this mark'} of={draft ? `${draft.mark.v}/${draft.mark.w}/${draft.id}` : ''}>
      {draft && <Form key={`${draft.id}/${draft.instead}/${draft.mark.v}/${draft.mark.w}/${draft.mark.letter}`} {...{ draft, pcm, ruleAt, timeOf, onSave, onDelete, onHear, onMaster }} />}
    </Sheet>
  );
}
type Props = Omit<Parameters<typeof Marking>[0], 'draft' | 'onClose'> & { draft: Draft };
function Form({ draft, pcm, ruleAt, timeOf, onSave, onDelete, onHear, onMaster }: Props) {
  const quran = useQuran(), was = draft.mark, ws = wordsOf(was.v), [w, setW] = useState(was.w), [letter, setLetter] = useState(was.letter), [g, setG] = useState<Group | null>(was.kind ? groupOf(was.kind) : null), [said, setSaid] = useState(was.said), [note, setNote] = useState(was.note ?? ''), [at, setAt] = useState<Moment>([was.from, was.to]);
  /** The part that is shown stays where it is while its edges are moved. */
  const [view, setView] = useState<Moment>([was.from, was.to]), long = pcm ? pcm.length / RATE : 0, a = Math.max(0, view[0] - AROUND), b = Math.min(long, view[1] + AROUND);
  const place = (w: number, letter?: number, g: Group | null = null) => { const t = timeOf({ v: was.v, w, letter, kind: g ?? 'note' }); setAt(t); setView(t); };
  const goTo = (k: number) => { setW(k); setLetter(undefined); setSaid(undefined); setG(null); place(k); };
  const pick = (c?: number) => { setLetter(c); const on = GROUPS.find((x) => x.id === g)?.on, keeps = on === 'any' || (c === undefined ? on === 'word' : on === 'letter'); if (!keeps) { setG(null); setSaid(undefined); } place(w, c, keeps ? g : null); };
  const choose = (x: Group) => { setG(x); if ((x === 'letter' || x === 'vowel') !== (g === 'letter' || g === 'vowel') || x !== g) setSaid(undefined); };
  const rule = letter === undefined ? undefined : ruleAt(was.v, w, letter), missing = !g ? 'Say what is wrong.' : g === 'letter' && said === undefined ? 'Say which letter was heard.' : g === 'note' && !note.trim() ? 'Write a short note.' : '';
  const save = () => { if (missing || !g) return; onSave({ v: was.v, w, kind: kindOf(g, rule), from: at[0], to: at[1], ...(letter === undefined ? {} : { letter }), ...((g === 'letter' || g === 'vowel') && said !== undefined ? { said } : {}), ...(note.trim() ? { note: note.trim() } : {}) }, draft); };
  return (
    <form className="marking" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <div className="row between"><button type="button" className="btn quiet" disabled={w === 0} onClick={() => goTo(w - 1)}>Word before</button><span className="small muted num">{title(was.v)}, word {w + 1}</span><button type="button" className="btn quiet" disabled={w + 1 >= ws.length} onClick={() => goTo(w + 1)}>Word after</button></div>
      <p className="ar big">{quran.words([ws[w]])}</p>
      <fieldset><legend>Where</legend>
        <div className="picks"><button type="button" aria-pressed={letter === undefined} onClick={() => pick()}>Whole word</button></div>
        <div className="picks" dir="rtl">{ws[w].clusters.map((c, k) => <button type="button" key={k} aria-pressed={letter === k} aria-label={`Letter ${k + 1}, ${LETTERS.find((l) => l.ar === c.base)?.name ?? c.base}`} onClick={() => pick(k)}><span className="ar sole">{ws[w].text.slice(c.from, c.to)}</span></button>)}</div>
      </fieldset>
      <fieldset><legend>What</legend><div className="picks">{GROUPS.filter((x) => x.id === g || x.on === 'any' || x.on === (letter === undefined ? 'word' : 'letter')).map((x) => <button type="button" key={x.id} aria-pressed={g === x.id} onClick={() => choose(x.id)}>{x.name}</button>)}</div>
        {(g === 'short' || g === 'long') && <p className="small muted">Judged by this reciter’s own pace, not in seconds.</p>}
      </fieldset>
      {g === 'letter' && <fieldset><legend>What was heard</legend><div className="picks letters-in" dir="rtl">{LETTERS.map((l) => <button type="button" key={l.ar} aria-pressed={said === l.ar} aria-label={l.name} title={l.name} onClick={() => setSaid(l.ar)}><Arabic t={l.ar} /></button>)}</div><div className="picks"><button type="button" aria-pressed={said === ''} onClick={() => setSaid('')}>Nothing</button></div></fieldset>}
      {g === 'vowel' && <fieldset><legend>What was heard</legend><div className="picks">{VOWELS.map((x) => <button type="button" key={x.s} aria-pressed={said === x.s} onClick={() => setSaid(x.s)}>{x.name}</button>)}<button type="button" aria-pressed={said === ''} onClick={() => setSaid('')}>No vowel</button></div></fieldset>}
      <fieldset><legend>When</legend>
        {pcm && <Wave pcm={pcm} a={a} b={b} at={at} />}
        <label className="edge"><span>Begins</span><input type="range" min={a} max={b} step={0.01} value={at[0]} aria-valuetext={`${at[0].toFixed(2)} seconds`} onChange={(e) => { const x = Math.min(+e.target.value, b - 0.05); setAt([x, Math.max(at[1], x + 0.05)]); }} /></label>
        <label className="edge"><span>Ends</span><input type="range" min={a} max={b} step={0.01} value={at[1]} aria-valuetext={`${at[1].toFixed(2)} seconds`} onChange={(e) => { const x = Math.max(+e.target.value, a + 0.05); setAt([Math.min(at[0], x - 0.05), x]); }} /></label>
        <div className="row wrap"><button type="button" className="btn" onClick={() => onHear(at)}><Volume2 />Recording</button><button type="button" className="btn" onClick={() => onMaster(was.v, w)}><Headphones />Professional</button></div>
      </fieldset>
      <label className="stack tight"><span className="legend">Note{g === 'note' ? '' : ', if you like'}</span><textarea className="field" rows={2} maxLength={LONGEST_NOTE} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <div className="row wrap"><button type="submit" className="btn main" disabled={!!missing}>Save</button>{draft.id !== undefined && <button type="button" className="btn" onClick={() => onDelete(draft)}><Trash2 />Delete</button>}<span className="small muted" role="status">{missing}</span></div>
      {draft.instead && <p className="small muted">The mark of the app stays as it is. Yours is kept beside it.</p>}
    </form>
  );
}

/** How loud it is, with the chosen part in front. */
function Wave({ pcm, a, b, at }: { pcm: Int16Array; a: number; b: number; at: Moment }) {
  const MANY = 150, bars = useMemo(() => {
    const step = ((b - a) * RATE) / MANY, out: number[] = [];
    for (let i = 0; i < MANY; i++) { let top = 0; for (let k = Math.floor(a * RATE + i * step), z = Math.min(pcm.length, a * RATE + (i + 1) * step); k < z; k += 3) top = Math.max(top, Math.abs(pcm[k])); out.push(top); }
    const most = Math.max(600, ...out);
    return out.map((x) => Math.max(1, (x / most) * 46));
  }, [pcm, a, b]);
  return <svg className="wave" viewBox={`0 0 ${MANY * 2} 50`} preserveAspectRatio="none" aria-hidden="true">{bars.map((h, i) => { const t = a + ((i + 0.5) / MANY) * (b - a); return <rect key={i} className={t >= at[0] && t <= at[1] ? 'in-it' : undefined} x={i * 2 + 0.3} y={25 - h / 2} width={1.4} height={h} />; })}</svg>;
}
/** The sound of a recording, once it was read. */
export function usePcm(load: () => Promise<Int16Array | undefined>, key: string): Int16Array | null | undefined {
  const [x, set] = useState<{ key: string; pcm: Int16Array | null } | null>(null);
  useEffect(() => { let live = true; void load().then((pcm) => { if (live) set({ key, pcm: pcm ?? null }); }, () => { if (live) set({ key, pcm: null }); }); return () => { live = false; }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return x?.key === key ? x.pcm : undefined;
}
