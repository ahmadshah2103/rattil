import { useEffect, useState } from 'react';
import { CircleX, Mic, Square } from 'lucide-react';
import { Blob } from './blob.tsx';
import { loadEngine } from '../lib/engine/client.ts';
import { settingsOf, type MicError } from '../lib/mic.ts';
import { native, SYSTEM } from '../lib/native.ts';
import { useEngine, type Recital } from './recital.ts';

/** The microphone button: a soft shape that swells with the voice, with a ring while loading or checking. */
export function MicButton({ r, onStart, label = 'Recite' }: { r: Recital; onStart: () => void; label?: string }) {
  const engine = useEngine();
  const on = r.phase === 'listening', busy = r.phase === 'checking' || r.phase === 'opening';
  const ring = r.phase === 'checking' ? Math.max(0.08, r.share) : engine.status === 'loading' && !on ? engine.share : null;
  return (
    <button className={`mic${on ? ' on' : ''}`} disabled={busy} onClick={on ? r.finish : onStart} aria-label={!on ? label : r.flows ? 'Stop listening' : 'Finish'}>
      <Blob level={r.level} mode={on ? 'live' : busy ? 'busy' : 'rest'} />
      {ring !== null && <svg className="ring" viewBox="0 0 92 92" aria-hidden="true"><circle cx="46" cy="46" r="44" /><circle cx="46" cy="46" r="44" pathLength={1} strokeDasharray={`${ring} 1`} /></svg>}
      {on ? <Square /> : <Mic />}
    </button>
  );
}

/** Leads to the page of the system's settings where the microphone is allowed, or the place. */
export function ToSettings({ what, onOpen }: { what: 'microphone' | 'location'; onOpen?: () => void }) {
  const to = settingsOf(what);
  return !to ? null : 'href' in to ? <a className="btn" href={to.href} onClick={onOpen}>Open settings</a> : <button className="btn" onClick={() => { to.open(); onOpen?.(); }}>Open settings</button>;
}

/** Milliseconds after somebody came back from the settings, until it is certain that nothing has changed. */
const SURE = 1500;
/** Why the microphone cannot be used, and the way to the place where that is changed. */
export function MicNote({ error }: { error: MicError }) {
  const [went, setWent] = useState(false), [back, setBack] = useState(false);
  useEffect(() => {
    if (!went) return;
    let id = 0;
    const f = () => { clearTimeout(id); id = window.setTimeout(() => setBack(true), SURE); };
    addEventListener('focus', f);
    return () => { clearTimeout(id); removeEventListener('focus', f); };
  }, [went]);
  return (
    <div className="note" role="alert"><CircleX />
      {/* A program on a Mac may only get the microphone when it starts. */}
      <span>{back && native && SYSTEM === 'mac' ? 'Still blocked. If you have allowed it, quit Rattil and open it again.' : error.message}</span>
      {error.bySystem && <ToSettings what="microphone" onOpen={() => setWent(true)} />}
    </div>
  );
}
export function MicProblem({ r }: { r: Recital }) {
  if (useEngine().status === 'failed') return <div className="note" role="alert"><CircleX /><span>Rattil cannot listen right now.</span><button className="btn" onClick={loadEngine}>Try again</button></div>;
  return r.error && <MicNote error={r.error} />;
}
