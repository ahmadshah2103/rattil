// One's own recordings of a verse: to hear, to cut shorter, and to delete.
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { ChevronDown, Play, Scissors, Square, Trash2 } from 'lucide-react';
import { hush, playOwn, stop } from '../lib/audio.ts';
import { RATE } from '../lib/engine/measure.ts';
import { pcmOf, remove, trim, useOwn, type Own } from '../lib/own.ts';
import { ref, title } from '../lib/quran.ts';
import { when } from '../lib/when.ts';

const minutes = (s: number) => `${Math.floor(Math.round(s) / 60)}:${`${Math.round(s) % 60}`.padStart(2, '0')}`;
const moment = (t: number) => { const day = when(t); return `${day[0].toUpperCase()}${day.slice(1)}, ${new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(t)}`; };
/** What else there is to say about it. */
const about = (o: Own) => [o.to > o.v && `${title(o.v)}–${ref(o.to).split(':')[1]}`, o.part >= 0 && `part ${o.part + 1}`, o.how === 'memory' ? 'from memory' : o.how === 'along' && 'recited along'].filter(Boolean).join(', ');

/** A button that opens the list, where there is one. */
export function OwnFold({ v }: { v: number }) {
  const list = useOwn(v), [open, setOpen] = useState(false), id = useId();
  useEffect(() => setOpen(false), [v]);
  if (!list.length) return null;
  return (
    <section className="owns">
      <button className="btn quiet fold" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>Your recordings<span className="muted num">{list.length}</span><ChevronDown /></button>
      {open && <div id={id}><OwnList v={v} /></div>}
    </section>
  );
}

export function OwnList({ v }: { v: number }) {
  const list = useOwn(v), [on, setOn] = useState(''), [cutting, setCutting] = useState<{ key: string; pcm: Int16Array } | null>(null), [asked, setAsked] = useState('');
  useEffect(() => () => hush(), [v]);
  const halt = () => { stop(); setOn(''); };
  const hear = async (o: Own, pcm?: Int16Array | null, part?: [number, number]) => {
    if (on === o.key) { halt(); return; }
    pcm ??= await pcmOf(o);
    if (!pcm) return;
    setOn(o.key);
    void playOwn(pcm, part, () => setOn((x) => (x === o.key ? '' : x)));
  };
  const cut = async (o: Own) => { halt(); setAsked(''); const pcm = await pcmOf(o); if (pcm) setCutting({ key: o.key, pcm }); };
  const older = list.slice(1);
  return (
    <div className="list own-list">
      {list.map((o) => (
        <div key={o.key} className="item">
          {cutting?.key === o.key ? <Trim pcm={cutting.pcm} on={on === o.key} onHear={(part) => void hear(o, cutting.pcm, part)} onHalt={halt} onCancel={() => { halt(); setCutting(null); }} onSave={(a, b) => { halt(); setCutting(null); void trim(o, a, b); }} />
            : asked === o.key ? <><span className="grow">Delete it?</span><button className="btn danger" onClick={() => { setAsked(''); halt(); void remove(o); }}>Delete</button><button className="btn quiet" onClick={() => setAsked('')}>Keep</button></>
              : <>
                <button className="btn icon" onClick={() => void hear(o)} aria-label={on === o.key ? 'Stop' : `Hear it: ${moment(o.id)}`}>{on === o.key ? <Square /> : <Play />}</button>
                <span className="grow"><span>{moment(o.id)}</span><br /><span className="small muted num">{[minutes(o.until - o.from), about(o)].filter(Boolean).join(', ')}</span></span>
                <button className="btn icon quiet" onClick={() => void cut(o)} aria-label="Cut it shorter" title="Cut it shorter"><Scissors /></button>
                <button className="btn icon quiet" onClick={() => { halt(); setAsked(o.key); }} aria-label="Delete it" title="Delete it"><Trash2 /></button>
              </>}
        </div>
      ))}
      {older.length > 0 && <div className="item">{asked === 'older' ? <><span className="grow">Delete the {older.length === 1 ? 'older one' : `${older.length} older ones`}?</span><button className="btn danger" onClick={() => { setAsked(''); halt(); void older.reduce((p, o) => p.then(() => remove(o)), Promise.resolve()); }}>Delete</button><button className="btn quiet" onClick={() => setAsked('')}>Keep</button></>
        : <button className="btn quiet" onClick={() => setAsked('older')}>Keep only the latest</button>}</div>}
    </div>
  );
}

/** So many bars show how loud it is, and so much has to be left, in seconds. */
const BARS = 72, LEAST = 0.6;
/** The sound as a row of bars, with a handle at each end of what stays. */
function Trim({ pcm, on, onHear, onHalt, onCancel, onSave }: { pcm: Int16Array; on: boolean; onHear: (part: [number, number]) => void; onHalt: () => void; onCancel: () => void; onSave: (a: number, b: number) => void }) {
  const long = pcm.length / RATE, [[a, b], set] = useState<[number, number]>([0, long]), box = useRef<HTMLDivElement>(null), held = useRef<0 | 1 | null>(null), first = useRef<HTMLButtonElement>(null);
  const [bars] = useState(() => {
    const n = Math.max(1, Math.floor(pcm.length / BARS)), top = Array.from({ length: BARS }, (_, k) => { let q = 0; for (let i = k * n; i < (k + 1) * n; i += 4) q += pcm[i] ** 2; return Math.sqrt(q / (n / 4)); }), most = Math.max(200, ...top);
    return top.map((x) => Math.max(0.06, Math.sqrt(x / most)));
  });
  useLayoutEffect(() => { first.current?.focus({ preventScroll: true }); }, []);
  const move = (k: 0 | 1, t: number) => { onHalt(); set(([a, b]) => (k ? [a, Math.min(long, Math.max(a + LEAST, t))] : [Math.max(0, Math.min(b - LEAST, t)), b])); };
  const at = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * long; };
  const down = (e: PointerEvent) => { const t = at(e), k = Math.abs(t - a) < Math.abs(t - b) ? 0 : 1; held.current = k; e.currentTarget.setPointerCapture(e.pointerId); move(k, t); };
  const key = (k: 0 | 1) => (e: KeyboardEvent) => { const by = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -0.1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 0.1 : 0; if (!by) return; e.preventDefault(); e.stopPropagation(); move(k, (k ? b : a) + by); };
  const handle = (k: 0 | 1) => <button ref={k ? undefined : first} className="grip" role="slider" aria-label={k ? 'End' : 'Beginning'} aria-valuemin={0} aria-valuemax={Math.round(long * 10) / 10} aria-valuenow={Math.round((k ? b : a) * 10) / 10} aria-valuetext={`${(k ? b : a).toFixed(1)} seconds`} style={{ left: `${(100 * (k ? b : a)) / long}%` }} onKeyDown={key(k)} />;
  const same = a < 0.01 && b > long - 0.01;
  return (
    <div className="trim">
      <div ref={box} className="wave" onPointerDown={down} onPointerMove={(e) => { if (held.current !== null) move(held.current, at(e)); }} onPointerUp={() => { held.current = null; }} onPointerCancel={() => { held.current = null; }}>
        {bars.map((h, k) => { const t = ((k + 0.5) / BARS) * long; return <i key={k} className={t < a || t > b ? 'off' : undefined} style={{ '--h': h } as CSSProperties} />; })}
        {handle(0)}{handle(1)}
      </div>
      <div className="row"><button className="btn icon" onClick={() => onHear([a, b])} aria-label={on ? 'Stop' : 'Hear what stays'}>{on ? <Square /> : <Play />}</button><span className="grow muted num">{(b - a).toFixed(1)} s</span><button className="btn quiet" onClick={onCancel}>Cancel</button><button className="btn main" disabled={same} onClick={() => onSave(a, b)}>Cut</button></div>
    </div>
  );
}
