import { useCallback, useEffect, useState } from 'react';
import { BookOpen, Mic } from 'lucide-react';
import { TAP, useQuran } from '../ui/bits.tsx';
import { Exit } from '../ui/bar.tsx';
import { MicButton, MicProblem } from '../ui/mic.tsx';
import { Glow } from '../ui/glow.tsx';
import { useEngine, useRecital } from '../ui/recital.ts';
import { link, ref, tidy, title, useTranslation, wordsOf } from '../lib/quran.ts';
import type { Match } from '../lib/engine/find.ts';
import { jot } from '../lib/journal.ts';
import { useSettings } from '../lib/store.ts';

export function Find() {
  const s = useSettings(), tr = useTranslation(s.translation), engine = useEngine();
  const [found, setFound] = useState<Match[] | null>(null), quran = useQuran();
  const rec = useRecital(useCallback((_r: unknown, m: Match[]) => { setFound(m); if (m[0]?.score > 0.62) jot({ kind: 'found', v: m[0].from, to: m[0].to, score: Math.round(m[0].score * 100) / 100 }); }, []));
  const { cancel, phase } = rec, busy = phase !== 'idle';
  useEffect(() => cancel, [cancel]);
  const all = (busy ? rec.matches : found) ?? [], best = all.filter((m) => m.score > 0.62), list = best.length ? best.filter((m) => m.score > best[0].score - 0.22).slice(0, 5) : [];
  return (
    <div className="recite">
      <Glow mood={phase === 'listening' ? 'live' : phase === 'checking' ? 'busy' : 'rest'} level={rec.level} />
      <header className="bar-top"><Exit />{list.length > 0 && <h1 className="sr">Find a verse</h1>}</header>
      <section className="stage asking">
        {list.length ? (
          <div className="stack" role="status">
            {list.map((m, k) => {
              const ws = wordsOf(m.from), one = m.from === m.to;
              return (
                <article key={`${m.from}-${m.to}`} className={`card stack turn${k ? '' : ' first'}`} style={{ gap: 10 }}>
                  <div className="row between"><h2>{title(m.from)}{one ? '' : `–${ref(m.to).split(':')[1]}`}</h2>{m.score <= 0.9 && <span className="small muted">{m.score > 0.75 ? 'likely' : 'possible'}</span>}</div>
                  <p className="ar" style={{ fontSize: 28 }}>{ws.map((w, i) => <span key={i} className={i >= m.w0 && (!one || i <= m.w1) ? 'hit' : 'faint'}>{quran.words([w])} </span>)}</p>
                  {tr && <p className="muted">{tidy(tr[m.from])}</p>}
                  {!busy && <div className="row wrap"><a className="btn" href={`#/mushaf/${ref(m.from).replace(':', '/')}`}><BookOpen />Read</a><a className="btn quiet" href={link(m.from)}><Mic />Recite</a></div>}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="stack tight" style={{ textAlign: 'center' }}>
            {found && !busy ? <><h1>No verse found</h1><p className="muted">Try a few more words.</p></>
              : <h1>{busy ? 'Go on…' : 'Which verse is it?'}</h1>}
          </div>
        )}
        <MicProblem r={rec} />
      </section>
      <footer className="dock">
        <p className="say" aria-live="polite">{phase === 'opening' ? 'One moment…' : phase === 'listening' ? (engine.status !== 'ready' ? 'Loading. You can begin.' : 'Listening…') : phase === 'checking' ? 'Searching…' : engine.status === 'loading' ? 'Getting ready…' : `${TAP} and say a few words`}</p>
        <div className="keys"><span /><MicButton r={rec} onStart={() => { setFound(null); void rec.start(null); }} label="Recite to find a verse" />{busy ? <button className="btn quiet" onClick={cancel}>Cancel</button> : <span />}</div>
      </footer>
    </div>
  );
}
