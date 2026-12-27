// What is on this device and what can be loaded, in groups: the app itself, texts, books, and recitations by reciter.
import { useEffect, useState, type ReactNode } from 'react';
import { Download, Check, ChevronRight, RotateCcw, Trash2, X } from 'lucide-react';
import { mb } from './book.tsx';
import { Sheet } from './sheet.tsx';
import { canKeep, packedOf, useShelf } from '../lib/books.ts';
import { native } from '../lib/native.ts';
import { bookKey, countBook, dropBook, dropHeard, dropSurahs, filesHere, jobOf, keyOf, saveBook, savedOf, saveSurah, stop, useJobs, useSizes, useVoices, type Job } from '../lib/kept.ts';
import { RECITERS, reciterOf } from '../lib/reciters.ts';
import { drop, get, HADITH, stateOf, useHere, useRemote, WORDS } from '../lib/remote.ts';
import { useKept } from '../lib/offline.ts';
import { useSettings } from '../lib/store.ts';
import { Q } from '../lib/quran.ts';

/** `is`: whether all of it is here. `job`: it is being loaded. */
interface Load { name: string; size?: number | null; is: boolean; job?: Job; load: () => void; cancel?: () => void; drop?: () => void; before?: ReactNode }
/** One thing that can be loaded, and what can be done with it now. */
function Item({ name, size, is, job, load, cancel, drop, before }: Load) {
  const busy = job && job.is !== 'failed';
  return (
    <div className="load">
      {before}
      <span className="grow">{name}</span>
      {busy ? <span className="small muted num" role="status">{job.is === 'waits' ? 'Next' : `${Math.floor((100 * job.n) / job.of)} %`}</span> : job ? <span className="small muted" role="alert">Failed</span> : size ? <span className="small muted num">{mb(size)}</span> : null}
      {busy ? cancel ? <button className="btn icon" aria-label={`Cancel ${name}`} onClick={cancel}><X /></button> : <span className="done" />
        : is ? drop ? <button className="btn icon" aria-label={`Delete ${name}`} onClick={drop}><Trash2 /></button> : <span className="done"><Check aria-label="On this device" /></span>
        : <button className="btn icon" aria-label={`Save ${name}`} onClick={load}>{job ? <RotateCcw /> : <Download />}</button>}
      {busy && <div className="meter" aria-hidden="true"><i style={{ width: `${(100 * job.n) / job.of}%` }} /></div>}
    </div>
  );
}
const Group = ({ name, end, children }: { name: string; end?: ReactNode; children: ReactNode }) => <section className="loads"><div className="row between"><h2>{name}</h2>{end}</div><div>{children}</div></section>;

/** The app itself: the installed one is here anyway. */
function App() {
  const [kept, all] = useKept();
  if (native) return <Group name="App"><Item name="Rattil" is load={all} /></Group>;
  if (!kept) return null;
  const { here, of, busy } = kept;
  return <Group name="App"><Item name="Rattil" size={__APP_SIZE__ * 1e6} is={here === of} job={busy ? { n: here, of, is: 'busy' } : undefined} load={all} /></Group>;
}
/** Something from the server. */
function Remote({ id, name, size }: { id: string; name: string; size?: number }) {
  const s = useRemote(id, false);
  return <Item name={name} size={s.file?.bytes.length ?? size} is={s.is === 'here'} job={s.is === 'coming' ? { n: Math.round(100 * s.far), of: 100, is: 'busy' } : s.is === 'failed' ? { n: 0, of: 1, is: 'failed' } : undefined} load={() => void get(id).catch(() => {})} drop={() => void drop(id)} />;
}
/** Loads all of a group that is not here yet. */
const All = ({ of, onClick }: { of: string; onClick: () => void }) => <button className="btn quiet" onClick={onClick} aria-label={`Save all, ${of}`}>Save all</button>;

function Texts() {
  const shelf = useShelf(), web = canKeep();
  useJobs();
  useEffect(() => { if (shelf && web) for (const t of [...shelf.tafsir, ...shelf.hadith.filter((b) => b.v), { id: 'topics' }]) void countBook(shelf, t.id); }, [shelf, web]);
  if (!shelf) return null;
  const local = (id: string, name: string) => { if (native) return <Item key={id} name={name} is load={() => {}} />; const { files, size } = packedOf(shelf, id), key = bookKey(id); return <Item key={id} name={name} size={size} is={filesHere(id) >= files} job={jobOf(key)} load={() => saveBook(shelf, id)} cancel={() => stop(key)} drop={() => void dropBook(id)} />; };
  return (
    <>
      <Group name="Words"><Remote id={WORDS} name="English, word by word" /></Group>
      <Group name="Hadith" end={<Hadiths />}>{shelf.hadith.map((b) => b.v ? (web || native) && local(b.id, b.name) : <Remote key={b.id} id={b.id} name={b.name} size={b.size} />)}</Group>
      {(web || native) && <Group name="Tafsir" end={web && shelf.tafsir.some((t) => filesHere(t.id) < packedOf(shelf, t.id).files && !jobOf(bookKey(t.id))) && <All of="tafsir" onClick={() => shelf.tafsir.forEach((t) => { if (filesHere(t.id) < packedOf(shelf, t.id).files) saveBook(shelf, t.id); })} />}>{shelf.tafsir.map((t) => local(t.id, `${t.name}, ${t.lang === 'en' ? 'English' : 'Arabic'}`))}{local('topics', 'Encyclopedia')}</Group>}
    </>
  );
}
function Hadiths() {
  // Their states are asked for one by one, so that the button goes as soon as nothing is left to load.
  const states = HADITH.map((id) => useRemote(id, false).is);
  return states.some((s) => s === 'away' || s === 'failed') ? <All of="hadith" onClick={() => HADITH.forEach((id, k) => { if (states[k] !== 'here') void get(id).catch(() => {}); })} /> : null;
}

function Recitations() {
  const { reciter } = useSettings(), here = useVoices(), [open, setOpen] = useState<string | null>(null);
  // Whoever is heard now comes first, then those of whom something is here. The order stays while the page is open.
  const [list] = useState(() => { const at = (id: string) => (id === reciter ? 0 : savedOf(id).length ? 1 : 2); return [...RECITERS].sort((a, b) => at(a.id) - at(b.id)); });
  return (
    <>
      <Group name="Recitations">
        {list.map((r) => { const v = here?.voices.get(r.id), n = savedOf(r.id).length; return <button key={r.id} className="load" onClick={() => setOpen(r.id)}><span className="grow">{r.name}</span>{n > 0 && <span className="small muted num">{n === 114 ? 'All' : `${n} ${n === 1 ? 'surah' : 'surahs'}`}{v ? `, ${mb(v.bytes)}` : ''}</span>}<span className="done"><ChevronRight /></span></button>; })}
        {!!here?.heard.n && <div className="load"><span className="grow">Heard<span className="small muted"> Kept for a week</span></span><span className="small muted num">{mb(here.heard.bytes)}</span><button className="btn icon" aria-label="Delete what was heard" onClick={() => void dropHeard()}><Trash2 /></button></div>}
      </Group>
      <Voice id={open} onClose={() => setOpen(null)} />
    </>
  );
}
/** The surahs of a reciter. */
function Voice({ id, onClose }: { id: string | null; onClose: () => void }) {
  const [last, setLast] = useState(id ?? RECITERS[0].id);
  if (id && id !== last) setLast(id);
  return <Sheet open={!!id} onClose={onClose} label={reciterOf(last).name}><Surahs key={last} id={last} /></Sheet>;
}
function Surahs({ id }: { id: string }) {
  const here = useVoices()?.voices.get(id), sizes = useSizes(id), all = Q.surahs.map((_, k) => k + 1), saved = savedOf(id), left = all.filter((s) => !saved.includes(s)), jobs = all.filter((s) => { const j = jobOf(keyOf(id, s)); return j && j.is !== 'failed'; }), [ask, setAsk] = useState(false);
  const rest = sizes && left.reduce((n, s) => n + sizes[s - 1], 0);
  return (
    <div className="stack">
      <div className="row wrap">
        {jobs.length > 1 ? <button className="btn" onClick={() => stop(...jobs.map((s) => keyOf(id, s)))}><X />Cancel</button> : left.length > 0 && <button className="btn" onClick={() => left.forEach((s) => saveSurah(id, s))}><Download />{saved.length ? 'Save the rest' : 'Save all'}{rest ? <span className="faint num">{mb(rest)}</span> : null}</button>}
        {saved.length > 1 && (ask ? <><button className="btn danger" onClick={() => { setAsk(false); void dropSurahs(id, saved); }}>Delete {saved.length} surahs</button><button className="btn quiet" onClick={() => setAsk(false)}>Keep</button></> : <button className="btn quiet" onClick={() => setAsk(true)}>Delete all</button>)}
      </div>
      <div className="loads">{all.map((s) => { const key = keyOf(id, s); return <Item key={s} before={<span className="no num">{s}</span>} name={Q.surahs[s - 1].name} size={here?.surahs.get(s) ?? sizes?.[s - 1]} is={saved.includes(s)} job={jobOf(key)} load={() => saveSurah(id, s)} cancel={() => stop(key)} drop={() => void dropSurahs(id, [s])} />; })}</div>
    </div>
  );
}

const FILES = [WORDS, ...HADITH];
export function Offline() {
  const turn = useJobs(), [all, setAll] = useState(0), here = useVoices();
  useHere(FILES);
  useEffect(() => { let on = true; const t = setTimeout(() => void navigator.storage?.estimate?.().then((e) => on && setAll(e.usage ?? 0)).catch(() => {}), 250); return () => { on = false; clearTimeout(t); }; }, [turn]);
  // Where the system does not say how much it is, it is what was loaded.
  const used = all || FILES.reduce((n, id) => n + (stateOf(id).file?.bytes.length ?? 0), 0) + (here ? [...here.voices.values()].reduce((n, v) => n + v.bytes, 0) + here.heard.bytes : 0);
  return (
    <>
      <div className="set"><h3>Space used</h3><span className="muted num">{used ? mb(used) : ''}</span></div>
      <App />
      <Texts />
      {'caches' in self && <Recitations />}
    </>
  );
}
