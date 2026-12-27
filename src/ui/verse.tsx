import { EyeOff, Mic, Play } from 'lucide-react';
import { Ribbon } from './khatmah.tsx';
import { useQuran } from './bits.tsx';
import { InCard } from './note.tsx';
import { OwnFold } from './own.tsx';
import { Sheet } from './sheet.tsx';
import { ref, tidy, title } from '../lib/quran.ts';

/** What can be done with a verse. `tr`: the translation. `onHeart`: hides the words from this verse on. `hidden`: they are hidden already, on this page. `onRead`: puts the bookmark of the khatmah after it. */
export function VerseSheet({ v, onClose, onPlay, onHeart, onRead, hidden = false, tr, beside }: { v: number | null; onClose: () => void; onPlay: (v: number) => void; onHeart?: (v: number) => void; onRead?: (v: number) => void; hidden?: boolean; tr: string[] | null; beside?: boolean }) {
  const quran = useQuran(), at = v === null ? '' : ref(v).replace(':', '/');
  return (
    <Sheet open={v !== null} onClose={onClose} beside={beside} of={v ?? -1} label="Verse" title={v !== null && title(v)}
      foot={v !== null && <div className="row"><button className="btn main" onClick={() => { onClose(); onPlay(v); }}><Play />Listen</button><a className="btn" href={`#/recite/${at}`}><Mic />Recite</a>{onHeart && <button className="btn" onClick={() => onHeart(v)}><EyeOff />Hide from here</button>}</div>}>
      {v !== null && <>
        <p className="ar" style={{ fontSize: 28 }}>{quran.verse(v)}</p>
        <p className="muted">{tr ? tidy(tr[v]) : ''}</p>
        {onRead && <button className="btn" style={{ justifySelf: 'start' }} onClick={() => onRead(v)}><Ribbon />Read up to here</button>}
        <OwnFold v={v} />
        {!hidden && <InCard v={v} />}
      </>}
    </Sheet>
  );
}
