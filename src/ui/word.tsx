import { useEffect, useMemo } from 'react';
import { ChevronRight, Mic, Volume2, X } from 'lucide-react';
import { Quote, Told, useQuran } from './bits.tsx';
import { Sheet } from './sheet.tsx';
import { Entry, hangsOf } from './step.tsx';
import { Family } from './kin.tsx';
import { Under, type Col } from './under.tsx';
import { pieces, readingOf, ref, title, useGloss, useRare, wordsOf } from '../lib/quran.ts';
import { linkOf } from '../lib/arabic/course.ts';
import { nameOfRule, ruleOf, rulesAt } from '../lib/arabic/rules.ts';
import { eachBy, entriesOf, lemOf, nounOf, stemOf, useArabic } from '../lib/arabic/word.ts';
import { familyOf, RULES } from '../lib/rules.ts';
import { play } from '../lib/audio.ts';
import { useSettings } from '../lib/store.ts';
import { PAUSE, signs } from '../lib/tajweed/text.ts';
import type { Rule } from '../lib/tajweed/phonetize.ts';
import { jot } from '../lib/journal.ts';

/** Rules that nearly every word has something of. */
const COMMON = new Set(['the', 'joined', 'ends', 'alone']);
/** Everything about one word: how it is said, what it means, its rules, and where else it appears. */
export function WordSheet({ at, onClose, onWrong, onVerse, practise = true, beside }: { at: { verse: number; w: number } | null; onClose: () => void; /** By heart: it was wrong, and nobody had noticed. */ onWrong?: () => void; /** Opens what there is about the whole verse. */ onVerse?: (v: number) => void; practise?: boolean; beside?: boolean }) {
  useEffect(() => { if (at) jot({ kind: 'word', v: at.verse, w: at.w }); }, [at?.verse, at?.w]); // eslint-disable-line react-hooks/exhaustive-deps
  const name = at && <span className="num">{title(at.verse)}</span>;
  return <Sheet open={!!at} onClose={onClose} beside={beside} of={at ? `${at.verse}/${at.w}` : ''} label="Word" title={at && onVerse ? <button className="of" onClick={() => onVerse(at.verse)}>{name}<ChevronRight /></button> : name}
    stays foot={at && <Acts {...at} practise={practise} onClose={onClose} onWrong={onWrong} />}>{at && <Body {...at} onClose={onClose} />}</Sheet>;
}

function Acts({ verse, w, practise, onClose, onWrong }: { verse: number; w: number; practise: boolean; onClose: () => void; onWrong?: () => void }) {
  const s = useSettings(), part = pieces(verse).findIndex(([a, b]) => w >= a && w <= b);
  return (
    <div className="row">
      <button className="btn main" onClick={() => void play({ reciter: s.reciter, verse, from: w, to: w, rate: s.rate })}><Volume2 />Listen</button>
      {practise && <a className="btn" href={`#/recite/${ref(verse).replace(':', '/')}/${part + 1}`} onClick={onClose}><Mic />Recite</a>}
      {onWrong && <button className="btn quiet" onClick={onWrong}><X />I said it wrong</button>}
    </div>
  );
}
function Body({ verse, w, onClose }: { verse: number; w: number; onClose: () => void }) {
  const s = useSettings(), gloss = useGloss(), data = useArabic(), quran = useQuran(), rare = useRare()?.[verse]?.filter(([a, b]) => w >= a && w <= b) ?? [];
  const ws = wordsOf(verse), R = readingOf(verse, s.way), wr = R.words[w], say = gloss && data ? eachBy(gloss)(verse, w) : '';
  const rules = useMemo(() => {
    const m = new Map<Rule, string[]>();
    wr.clusters.forEach((c, i) => c.marks.forEach((x) => { const k = ws[w].clusters[i]; const t = m.get(x.rule) ?? []; t.push(ws[w].text.slice(k.from, k.to)); m.set(x.rule, t); }));
    return [...m].filter(([r]) => r !== 'heavy' || m.size < 5);
  }, [wr, ws, w]);
  // What it means hangs from it. Until that has been read, there is an empty drop.
  const cols = useMemo<Col[]>(() => [{ id: `${verse}/${w}`, word: ws[w], reading: wr, hangs: say ? hangsOf({ word: ws[w], v: verse, w, keys: lemOf(verse)[w], say }).map((h) => ({ say: h.say, a: h.a, b: h.b, state: 'full' })) : [{ say: '\u00A0', state: 'empty' }] }], [verse, w, ws, wr, say]);
  const entries = data ? entriesOf(verse, w) : [], k = entries.find((x) => data!.words[x][4] !== 'p') ?? entries[0];
  // A pronoun is mostly joined to other words, and nobody has counted those.
  const counted = k !== undefined && nounOf(stemOf(verse, w))?.kind !== 'pron';
  const lessons = data ? rulesAt(verse, w).filter((id) => !COMMON.has(id)).sort((x, y) => (ruleOf(x)!.count || 1500) - (ruleOf(y)!.count || 1500)).slice(0, 2) : [];
  return (
    <>
      <div className="big-word"><Under cols={cols} k={1.55} />{s.showLatin && <p>{wr.say}</p>}</div>
      {entries.length > 0 && <div className="stack tight">
        {entries.map((x, i) => <Entry key={x} k={x} item={i ? undefined : { v: verse, w, say }} say={say} own />)}
        {lessons.length > 0 && <div className="lessons">{lessons.map((id) => <a key={id} className="bit" data-s={s.steps[id] ? 'done' : undefined} href={linkOf(id)} onClick={onClose}>{nameOfRule(id)!.title}</a>)}</div>}
      </div>}
      {rare.length > 0 && (
        <section className="stack tight">
          <h3>In Arabic <span className="muted">King Fahd Complex</span></h3>
          <dl className="rare" lang="ar" dir="rtl">{rare.map(([a, b, says]) => <div key={`${a}/${b}`}>{b > a && <dt>{quran.words(ws.slice(a, b + 1))}</dt>}<dd>{says}</dd></div>)}</dl>
        </section>
      )}
      {counted && <Family k={k!} />}
      {(rules.length > 0 || signs(ws[w])) && (
        <section className="stack">
          {rules.map(([r, on]) => (
            <div className="rule" key={r} style={{ '--c': `var(--r-${familyOf[r]})` } as React.CSSProperties}>
              <div className="row between"><h3>{RULES[r].name}<span className="term"><Quote x={RULES[r].term} /></span></h3><span className="ar sole on">{[...new Set(on)].join(' ')}</span></div>
              <p className="muted"><Told t={RULES[r].what} /></p>
            </div>
          ))}
          {[...signs(ws[w])].map((p) => PAUSE[p] && <div className="rule" key={p} style={{ '--c': 'var(--line2)' } as React.CSSProperties}><h3>{PAUSE[p].label}</h3></div>)}
        </section>
      )}
    </>
  );
}
