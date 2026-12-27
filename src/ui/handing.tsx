// Recordings and reviews as files, for the page on which recordings are reviewed. There is no server: people hand each other files.
import { useRef, useState } from 'react';
import { Download, FolderOpen } from 'lucide-react';
import { Seg } from './bits.tsx';
import { Sheet } from './sheet.tsx';
import { saveFile } from '../lib/native.ts';
import { GUEST_HOURS, inParts, pack, take, toldOf } from '../lib/review/files.ts';
import { BadFile } from '../lib/review/untar.ts';
import { dropRecs, type Rec } from '../lib/review/recs.ts';
import { isAside, isReviewed, LONGEST_NAME, reviewer, setReviewer } from '../lib/review/reviews.ts';

const many = (n: number, one = 'recording') => `${n} ${one}${n === 1 ? '' : 's'}`;
const long = (list: Rec[]) => { const s = list.reduce((n, r) => n + r.s.seconds, 0); return s < 5400 ? `${Math.max(1, Math.round(s / 60))} min` : `${(s / 3600).toFixed(1)} hours`; };
export function Handing({ open, onClose, all }: { open: boolean; onClose: () => void; all: Rec[] }) {
  const file = useRef<HTMLInputElement>(null), [which, setWhich] = useState<'done' | 'all'>('done'), [sound, setSound] = useState<'with' | 'without'>('with'), [next, setNext] = useState(0), [busy, setBusy] = useState(''), [said, setSaid] = useState<string[]>([]), [ask, setAsk] = useState(''), [name, setName] = useState(reviewer().name);
  const fit = all.filter((r) => !isAside(r.key) && (which === 'all' || isReviewed(r.key))), files = inParts(fit, sound === 'with'), k = Math.min(next, Math.max(0, files.length - 1)), asides = all.filter((r) => isAside(r.key)), guests = new Map<string, Rec[]>();
  for (const r of all) if (!r.mine) guests.set(r.voice, [...(guests.get(r.voice) ?? []), r]);
  const run = async (what: string, f: () => Promise<string[]>) => { setBusy(what); setSaid([]); try { setSaid(await f()); } catch (e) { setSaid([e instanceof BadFile ? e.message : 'It did not work. Nothing here has changed.']); } setBusy(''); };
  const store = () => run('Saving…', async () => {
    const { file: f, missing } = await pack(files[k] ?? [], sound === 'with'), where = await saveFile(`rattil-reviews-${new Date().toLocaleDateString('sv')}${files.length > 1 ? `-${k + 1}` : ''}.tar`, f);
    setNext((k + 1) % Math.max(1, files.length));
    return [where || 'Saved', ...(missing ? [`${many(missing)} could not be put in it.`] : [])];
  });
  const load = (list: File[]) => run('Reading…', async () => { const out: string[] = []; for (const f of list) { const t = await take(f).then(toldOf, (e: unknown) => { if (e instanceof BadFile) return [e.message]; throw e; }); out.push(...(list.length > 1 ? [`${f.name}:`] : []), ...t); } return out; });
  const drop = (id: string, list: Rec[], what: string) => ask === id
    ? <div className="row wrap"><button type="button" className="btn danger" onClick={() => { setAsk(''); void run('Deleting…', async () => { await dropRecs(list); return ['Deleted']; }); }}>Delete for good</button><button type="button" className="btn quiet" onClick={() => setAsk('')}>Keep</button></div>
    : <button type="button" className="btn" disabled={!!busy} onClick={() => setAsk(id)} aria-label={`Delete ${what}`}>Delete</button>;
  return (
    <Sheet open={open} onClose={onClose} label="Files and names">
      <div className="handing stack loose">
        <section className="stack"><h3>Open a file</h3><p className="small muted">Recordings and reviews from another device, or your own coming back. Nothing here is overwritten: each reviewer keeps their own review, and of one reviewer the latest counts. Up to {GUEST_HOURS} hours from elsewhere fit in.</p>
          <div><button type="button" className="btn" disabled={!!busy} onClick={() => file.current?.click()}><FolderOpen />Open</button></div>
          <input ref={file} type="file" accept=".tar,application/x-tar" multiple hidden aria-label="Open files with recordings" onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; if (l.length) void load(l); }} />
        </section>
        <section className="stack"><h3>Save a file</h3>
          <Seg label="Which recordings" value={which} onChange={(x) => { setWhich(x); setNext(0); }} options={[{ id: 'done', name: 'Reviewed' }, { id: 'all', name: 'All' }]} />
          <Seg label="Sound" value={sound} onChange={(x) => { setSound(x); setNext(0); }} options={[{ id: 'with', name: 'With sound' }, { id: 'without', name: 'Labels only' }]} />
          <div className="row wrap"><button type="button" className="btn main" disabled={!!busy || (!fit.length && !asides.length)} onClick={() => void store()}><Download />{files.length > 1 ? `Save ${k + 1} of ${files.length}` : 'Save'}</button><span className="small muted num">{many(fit.length)}{fit.length ? `, ${long(fit)}` : ''}</span></div>
          <p className="small muted">It holds the names of the reviewers{sound === 'with' ? ' and the voice of whoever recited' : ''}. What was set aside is not in it. It goes nowhere by itself.</p>
        </section>
        <div role="status" className="small">{busy || said.map((x, i) => <p key={i}>{x}</p>)}</div>
        {(guests.size > 0 || asides.length > 0) && <section className="stack"><h3>On this device</h3>
          {[...guests].map(([v, l], i) => <div className="set" key={v}><div><b>From device {i + 1}</b><p className="small muted num">{many(l.length)}, {long(l)}. With what was said about them.</p></div>{drop(v, l, `the recordings from device ${i + 1}`)}</div>)}
          {asides.length > 0 && <div className="set"><div><b>Set aside</b><p className="small muted num">{many(asides.length)}, {long(asides)}</p></div>{drop('aside', asides, 'what was set aside')}</div>}
        </section>}
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (name.trim()) setReviewer({ name }); }}><h3>Who reviews</h3>
          <div className="row"><input className="field" value={name} maxLength={LONGEST_NAME} aria-label="Your name or initials" onChange={(e) => setName(e.target.value)} /><button className="btn" disabled={!name.trim() || name.trim() === reviewer().name}>Change</button></div>
          <p className="small muted">With another name you are another reviewer. What was said before stays under the old one.</p></form>
      </div>
    </Sheet>
  );
}
