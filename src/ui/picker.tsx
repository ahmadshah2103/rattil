import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Search as Lens } from 'lucide-react';
import { Sheet } from './sheet.tsx';
import { idx, place, Q } from '../lib/quran.ts';

const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[ʿʾ'’`-]/g, '').toLowerCase();
export function matchSurahs(q: string): { n: number; a?: number }[] {
  const t = plain(q.trim()), m = /^(\d+)(?:\s*[:/ ]\s*(\d+))?$/.exec(q.trim());
  if (m) { const n = +m[1]; return n >= 1 && n <= 114 ? [{ n, a: m[2] ? Math.min(Math.max(1, +m[2]), Q.surahs[n - 1].ayahs) : undefined }] : []; }
  const bare = plain(q.replace(/^(al|an|ar|as|ash|at|ad|adh|az)[- ]/i, ''));
  return Q.surahs.map((s, i) => ({ n: i + 1, k: `${plain(s.name)} ${plain(s.en)} ${s.ar}` })).filter((s) => s.k.includes(t) || (bare.length > 1 && s.k.includes(bare)));
}

interface Props { open: boolean; i: number; onClose: () => void; onPick: (v: number) => void }
/** Choose a surah and a verse. What is typed and chosen is at the foot, in reach of the thumb. */
export function Picker({ open, i, onClose, onPick }: Props) {
  const [q, setQ] = useState('');
  useEffect(() => { if (open) setQ(''); }, [open]);
  return <Sheet open={open} onClose={onClose} label="Choose a verse" foot={<Search q={q} onQ={setQ} i={i} onPick={onPick} />}><Surahs q={q} i={i} onPick={onPick} /></Sheet>;
}
const listOf = (q: string) => (q ? matchSurahs(q) : Q.surahs.map((_, k) => ({ n: k + 1 }) as { n: number; a?: number }));

function Surahs({ q, i, onPick }: { q: string; i: number; onPick: (v: number) => void }) {
  const box = useRef<HTMLDivElement>(null), here = place(i).s, list = listOf(q);
  // It opens at the surah that is being recited.
  useLayoutEffect(() => {
    const row = box.current?.querySelector<HTMLElement>('[aria-current]'), scroll = box.current?.closest('.in');
    if (row && scroll) scroll.scrollTop += row.getBoundingClientRect().top - scroll.getBoundingClientRect().top - scroll.clientHeight * 0.42;
  }, []);
  return (
    <>
      <div ref={box}>{list.map(({ n, a }) => {
        const x = Q.surahs[n - 1];
        return <button key={n} className="surah" aria-current={n === here ? 'true' : undefined} onClick={() => onPick(idx(n, a ?? 1))}><span className="no num">{n}</span><span className="mid"><b>{x.name}</b><span className="small muted">{x.en}</span></span><span className="ar">{x.ar}</span></button>;
      })}</div>
      {!list.length && <p className="muted">No surah found</p>}
    </>
  );
}

function Search({ q, onQ, i, onPick }: { q: string; onQ: (q: string) => void; i: number; onPick: (v: number) => void }) {
  const { s, a } = place(i), [to, setTo] = useState(a), keys = useRef(false), best = q ? matchSurahs(q)[0] : undefined;
  return (
    <div className="choose">
      <label className="search"><span className="sr">Surah or verse</span><Lens /><input className="field" type="search" placeholder="Mulk or 67:3" enterKeyHint="go" value={q} onChange={(e) => onQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && best) onPick(idx(best.n, best.a ?? 1)); }} /></label>
      {/* With the arrows of a keyboard every step is a choice, so there it waits for Enter. */}
      <label className="to-number"><span>Verse</span><select className="field" value={to} aria-label={`Verse in ${Q.surahs[s - 1].name}`} onPointerDown={() => { keys.current = false; }} onKeyDown={(e) => { keys.current = true; if (e.key === 'Enter' && to !== a) { e.preventDefault(); onPick(idx(s, to)); } }}
        onChange={(e) => { const v = +e.target.value; setTo(v); if (!keys.current) onPick(idx(s, v)); }}>{Array.from({ length: Q.surahs[s - 1].ayahs }, (_, k) => <option key={k}>{k + 1}</option>)}</select></label>
    </div>
  );
}
