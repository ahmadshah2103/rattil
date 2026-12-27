// Says that there is a newer version, wherever somebody is, and brings it with one press.
import { useState } from 'react';
import { Check, CircleAlert, Download, RotateCw } from 'lucide-react';
import { apk } from '../lib/apk.ts';
import { native } from '../lib/native.ts';
import { begin, look, restart, useUpdate, type News, type Update } from '../lib/update.ts';
import { version } from '../../package.json';

/** In a browser there is no app to start again, only a page. Android starts none again: it closes the app, and leaves it at that. */
const AGAIN = apk ? 'Install' : native ? 'Restart' : 'Reload', CLOSES = 'Rattil closes for this. Then open it again.';
const percent = (u: Update) => `${Math.floor(u.share * 100)} %`;
/** A ring that fills up. */
const Ring = ({ share }: { share: number }) => <svg className="so-far" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.5" /><circle cx="10" cy="10" r="7.5" pathLength="1" strokeDasharray={`${share} 1`} /></svg>;

/** In the side bar of a computer. */
export function UpdateItem() {
  const u = useUpdate();
  if (u.at === 'none') return null;
  if (u.at === 'failed') return <a className="nav news" href="#/settings/app"><CircleAlert />Update failed</a>;
  if (u.at === 'done') return <p className="nav news" role="status"><Check />Up to date</p>;
  if (u.at === 'busy') return <p className="nav news" role="status"><Ring share={u.share} /><span>Updating <span className="num">{percent(u)}</span></span></p>;
  if (u.news?.page && !u.news.file) return <a className="nav news" href={u.news.page} target="_blank" rel="noreferrer"><Download />New version</a>;
  return u.at === 'ready' ? <button className="nav news" onClick={() => void restart()}><RotateCw />{AGAIN} to update</button> : <button className="nav news" onClick={() => void begin()}><Download />Update</button>;
}
/** On the first page of a phone, where there is no side bar. */
export function UpdateCard() {
  const u = useUpdate();
  if (u.at === 'none' || u.at === 'done') return null;
  return <div className="row card only-s news-card"><div className="grow"><p>{u.at === 'failed' ? 'The update failed' : u.at === 'busy' ? 'Updating' : 'A new version is here'}</p><Closes u={u} /></div><Act u={u} /></div>;
}
const Closes = ({ u }: { u: Update }) => apk && (u.at === 'busy' || u.at === 'ready') ? <p className="small muted">{CLOSES}</p> : null;
function Act({ u }: { u: Update }) {
  if (u.at === 'busy') return <span className="row muted num" role="status"><Ring share={u.share} />{percent(u)}</span>;
  if (u.at === 'ready') return <button className="btn main" onClick={() => void restart()}><RotateCw />{AGAIN}</button>;
  if (u.news?.page && !u.news.file) return <a className="btn main" href={u.news.page} target="_blank" rel="noreferrer"><Download />Download</a>;
  if (u.news) return <button className="btn main" onClick={() => void begin()}><Download />{u.at === 'failed' ? 'Try again' : 'Update'}</button>;
  return <button className="btn" disabled={u.asking} onClick={() => void look(true)}>{u.asking ? 'Looking …' : 'Look for a new version'}</button>;
}

const day = (d: string) => new Date(`${d}T12:00`).toLocaleDateString('en', { day: 'numeric', month: 'long', year: 'numeric' });
/** In the settings: which version this is, what is new in the next one, and why it did not come. */
export function Version({ canLook }: { canLook: boolean }) {
  const u = useUpdate();
  return (
    <div>
      <div className="set">
        <div><h3>Version {version}</h3><p className="small muted">{day(__BUILT__)}{u.at === 'none' && u.asked ? ', the newest' : ''}</p><Closes u={u} /></div>
        {(canLook || u.at === 'ready') && <Act u={u} />}
      </div>
      {u.why && <div className="no-luck"><p className="note" role="alert"><CircleAlert />{u.why.what}</p>{u.why.more && <details className="notice"><summary>Details</summary><pre tabIndex={0}>{u.why.more}</pre></details>}</div>}
      {apk && (u.why?.closed || apk.hasKey()) && <Closed />}
      {u.news && u.news.notes.length > 0 && u.at !== 'done' && <What news={u.news} />}
    </div>
  );
}
const What = ({ news }: { news: News }) => <details className="notice"><summary>What is new</summary><ul className="points">{news.notes.map((n, i) => <li key={i}>{n}</li>)}{news.more > 0 && <li className="muted">and {news.more} more</li>}</ul></details>;

/** GitHub makes such a key with everything filled in but the project, which has to be chosen there. */
const MAKE = 'https://github.com/settings/personal-access-tokens/new?name=Rattil+on+my+phone&description=Reads+new+versions&expires_in=365&contents=read';
/** For as long as the project is private: a key that may read it, so that the phone finds the releases. */
function Closed() {
  const [key, setKey] = useState(''), [has, setHas] = useState(() => !!apk?.hasKey());
  const keep = (k: string) => { apk?.key(k); setKey(''); setHas(!!k); void look(true); };
  return (
    <details className="notice"><summary>The project is private</summary>
      {has ? <p className="row wrap">This phone has a key to it. <button className="btn" onClick={() => keep('')}>Delete it</button></p>
        : <form className="stack tight" onSubmit={(e) => { e.preventDefault(); if (key.trim()) keep(key); }}>
          <p><a href={MAKE} target="_blank" rel="noreferrer">Make a key on GitHub</a>. Under “Repository access”, choose only this project.</p>
          <div className="row"><input className="field grow" type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} aria-label="Key" placeholder="github_pat_…" /><button className="btn main" disabled={!key.trim()}>Save</button></div>
        </form>}
    </details>
  );
}
