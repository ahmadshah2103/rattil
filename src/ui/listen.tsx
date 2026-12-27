import type { ReactNode } from 'react';
import { Check, Download } from 'lucide-react';
import { Seg } from './bits.tsx';
import { Sheet } from './sheet.tsx';
import { change } from '../lib/audio.ts';
import { RECITERS } from '../lib/reciters.ts';
import { isSaved, jobOf, keyOf, saveSurah, stop, useVoices } from '../lib/kept.ts';
import { save, useSettings } from '../lib/store.ts';
import { Q } from '../lib/quran.ts';

/** Who recites, how fast, how often, and keeping a surah on this device. */
export function ListenSheet({ open, onClose, surah, repeat, onRepeat, beside, children }: { /** What comes first. */ children?: ReactNode; open: boolean; onClose: () => void; surah: number; repeat: number; onRepeat: (n: number) => void; beside?: boolean }) {
  const s = useSettings();
  return (
    <Sheet open={open} onClose={onClose} beside={beside} label="Listening">
      {children}
      <div className="stack tight"><h3>Speed</h3><Seg label="Speed" value={s.rate} onChange={(rate) => { save({ rate }); change({ rate }); }} options={[{ id: 0.6, name: '0.6×' }, { id: 0.8, name: '0.8×' }, { id: 1, name: '1×' }, { id: 1.25, name: '1.25×' }]} /></div>
      <div className="stack tight"><h3>Repeat</h3><Seg label="Repeat" value={repeat} onChange={(n) => { onRepeat(n); change({ repeat: n }); }} options={[1, 2, 3, 5, 10].map((n) => ({ id: n, name: `${n}×` }))} /></div>
      <Offline surah={surah} reciter={s.reciter} />
      <div>
        <h3 style={{ marginBottom: 8 }}>Reciter</h3>
        <Reciters />
      </div>
    </Sheet>
  );
}

export function Reciters() {
  const s = useSettings();
  return (
    <div className="list cols" role="radiogroup" aria-label="Reciter">
      {RECITERS.map((r) => (
        <button key={r.id} className="item" role="radio" aria-checked={r.id === s.reciter} onClick={() => { save({ reciter: r.id }); change({ reciter: r.id }); }}>
          <span className="grow">{r.name}{r.note && <><br /><span className="small muted">{r.note}</span></>}</span>
          {r.id === s.reciter && <Check />}
        </button>
      ))}
    </div>
  );
}

function Offline({ surah, reciter }: { surah: number; reciter: string }) {
  useVoices();
  if (!('caches' in self)) return null;
  const { name } = Q.surahs[surah - 1], key = keyOf(reciter, surah), job = jobOf(key);
  return (
    <div className="stack tight">
      <div className="row between"><h3>Offline</h3><a className="small muted" href="#/settings/offline">All downloads</a></div>
      {job && job.is !== 'failed' ? (
        <><div className="meter" role="progressbar" aria-label={`Saving ${name}`} aria-valuenow={job.n} aria-valuemax={job.of}><i style={{ width: `${(100 * job.n) / job.of}%` }} /></div><div className="row between"><span className="small muted num">{job.n} of {job.of}</span><button className="btn quiet" onClick={() => stop(key)}>Cancel</button></div></>
      ) : isSaved(reciter, surah) ? <p className="muted row"><Check size={18} />{name} is saved</p> : <><button className="btn" onClick={() => saveSurah(reciter, surah)} style={{ justifySelf: 'start' }}><Download />Save {name}</button>{job && <p className="small muted" role="alert">The download stopped. Try again.</p>}</>}
    </div>
  );
}
