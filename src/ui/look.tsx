import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { Ar, inkOf, La, Quoted, Seg, Switch } from './bits.tsx';
import { Sheet } from './sheet.tsx';
import { gripOf } from './ink.ts';
import { Art, readTones, still } from './strand.ts';
import { idx, readingOf, TRANSLATIONS, wordsOf, type TranslationId } from '../lib/quran.ts';
import { FAMILIES, familyOf } from '../lib/rules.ts';
import { leadOf, save, useSettings } from '../lib/store.ts';
import { heardOn } from '../lib/tajweed/course.ts';

/** What can be changed about the look of a page. `stage`: a page with pills on it, `print`: the printed page, which has letters and a size of its own and no translation. */
export function Look({ open, onClose, stage, print, beside, children }: { open: boolean; onClose: () => void; stage?: boolean; print?: boolean; beside?: boolean; children?: ReactNode }) {
  const s = useSettings();
  return (
    <Sheet open={open} onClose={onClose} beside={beside} label="Display">
      {children}
      {stage && <div className="set"><h3>Counts under the letters</h3><Switch on={s.counts} onChange={(counts) => save({ counts })} label="Show the counts under the letters" /></div>}
      {stage ? <Scripts /> : <Colours print={print} />}
      {!print && <div className="stack tight">
        <div className="row between"><h3>Translation</h3><Switch on={s.showTranslation} onChange={(showTranslation) => save({ showTranslation })} label="Show the translation" /></div>
        <select className="field" value={s.translation} aria-label="Translation" onChange={(e) => save({ translation: e.target.value as TranslationId, showTranslation: true })}>{TRANSLATIONS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
      </div>}
      {print ? null : <Size />}
      {stage && <Colours />}
    </Sheet>
  );
}

/** Whether the words are there in Latin letters too, and which of the two scripts the pills hang from. */
export function Scripts() {
  const s = useSettings(), lead = leadOf(s);
  return (
    <>
      <div className="set"><h3>Transliteration</h3><Switch on={s.showLatin} onChange={(showLatin) => save({ showLatin })} label="Show the transliteration" /></div>
      {s.counts && <div className="set">
        <h3>Pills hang from</h3>
        <div className="choices two pegs" role="group" aria-label="Pills hang from">
          <button className="choice" aria-pressed={lead === 'arabic'} onClick={() => save({ lead: 'arabic' })}><Peg on={lead === 'arabic'} /><span className="muted">Arabic</span></button>
          <button className="choice" aria-pressed={lead === 'latin'} onClick={() => save({ lead: 'latin', showLatin: true })}><Peg latin on={lead === 'latin'} /><span className="muted">Latin letters</span></button>
        </div>
      </div>}
    </>
  );
}
/** A word with its pill, in one of the scripts. It fills once when that script is chosen. */
function Peg({ latin = false, on }: { latin?: boolean; on: boolean }) {
  const s = useSettings(), v = idx(108, 1), word = wordsOf(v)[0], R = readingOf(v, s.way), wr = R.words[0], h = R.holds.find((x) => x.w === 0 && x.kind === 'madd')!, box = useRef<HTMLSpanElement>(null), svg = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const g = svg.current!, host = box.current!;
    readTones(g);
    const art = new Art(g, { n: h.target, act: '', hue: familyOf[h.rule] }, 0.92, !latin, false), calm = still?.matches;
    let raf = 0, t0 = 0, grip: { edge: [number, number][]; l: [number, number]; r: [number, number] } | null = null, mid = 0;
    const W = art.pill.w, wait = 260, beat = 300;
    const draw = (now: number) => {
      const t = now - t0 - wait, v = !on ? 0 : calm ? h.target : clamp01(t / beat / h.target) * h.target, live = !on || calm ? 0 : clamp01(t / 160) * clamp01((h.target * beat + 420 - t) / 260);
      art.draw({ v, live, give: 0, loud: 0.3, t: now / 1000, tone: on ? 1 : 0.8, hop: 0, pointer: null, neck: grip && { grip, mid, join: 1 } });
      raf = on && !calm && t < h.target * beat + 900 ? requestAnimationFrame(draw) : 0;
    };
    const place = () => {
      const b = g.getBoundingClientRect(), it = gripOf(host.querySelector(latin ? ':scope > span' : '[lang=ar]'), ...(latin ? heardOn(wr.clusters[h.c], h.rule) : inkOf(word, h.c, s.font)), !latin);
      if (!it || !b.width) return;
      const x = (it.edge[0][0] + it.edge[it.edge.length - 1][0]) / 2 - b.left, left = Math.max(0, Math.min(b.width - W, x - W / 2)), y = b.height - art.pill.h - 3;
      art.g.setAttribute('transform', `translate(${left.toFixed(1)} ${y.toFixed(1)})`);
      grip = { edge: it.edge.map(([a, c]) => [a - b.left - left, c - b.top - y]), l: it.l, r: it.r }; mid = x - left;
      if (!raf) draw(on ? 1e9 : 0);
    };
    place();
    if (on) { t0 = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); }
    const ro = new ResizeObserver(place);
    ro.observe(g); ro.observe(host);
    document.fonts.addEventListener('loadingdone', place);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); document.fonts.removeEventListener('loadingdone', place); art.drop(); };
  }, [on, latin, h, wr, word, s.font]);
  return (
    <span className="peg" dir={latin ? 'ltr' : 'rtl'} aria-hidden="true">
      {latin && <span className="ar over" dir="rtl"><Ar word={word} reading={wr} pause={false} /></span>}
      <span ref={box} className={latin ? 'la' : 'ar'}>{latin ? <La reading={wr} /> : <Ar word={word} reading={wr} pause={false} />}</span>
      <svg ref={svg} />
    </span>
  );
}
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Which print of the Madinah mushaf the pages follow. */
export function Prints() {
  const s = useSettings();
  return <div className="set"><h3>Edition</h3><Seg label="Edition of the Madinah mushaf" value={s.edition} onChange={(edition) => save({ edition })} options={[{ id: '1441', name: 'New, 1441H' }, { id: '1405', name: 'Old, 1405H' }]} /></div>;
}

/** Every second section of a surah lies on a darker ground. */
export function Sections() {
  const s = useSettings();
  return <div className="set"><h3>Shade sections</h3><Switch on={s.sections} onChange={(sections) => save({ sections })} label="Shade every second section" /></div>;
}
/** The meaning of each word right under it, or only of those that were not learned yet. */
export function Help() {
  const s = useSettings();
  return <div className="set"><h3>Meaning of words</h3><Seg label="Meaning under the words" value={s.help} onChange={(help) => save({ help })} options={[{ id: 'off', name: 'Off' }, { id: 'new', name: 'New words' }, { id: 'all', name: 'All' }]} /></div>;
}
/** `print`: of the mushaf. It has none, until they are asked for. */
export function Colours({ print }: { print?: boolean }) {
  const s = useSettings();
  return (
    <div className="stack tight">
      {print ? <div className="row between"><h3>Tajweed colours</h3><Switch on={s.tinted} onChange={(tinted) => save({ tinted })} label="Show the colours of the rules" /></div> : <h3>Colours</h3>}
      {(!print || s.tinted) && <div className="families" role="group" aria-label="Rule colours">
        {FAMILIES.map((f) => {
          const on = !s.hidden.includes(f.id);
          return <button key={f.id} className="family" aria-pressed={on} onClick={() => save({ hidden: on ? [...s.hidden, f.id] : s.hidden.filter((x) => x !== f.id) })} style={{ '--c': `var(--r-${f.id})` } as CSSProperties}><i />{f.name}<Quoted t={f.ar} /></button>;
        })}
      </div>}
    </div>
  );
}
export function Size() {
  const s = useSettings();
  return (
    <>
      <div className="set"><h3>Size</h3><Seg label="Text size" value={s.size} onChange={(size) => save({ size })} options={[{ id: 0.85, name: 'Small' }, { id: 1, name: 'Medium' }, { id: 1.2, name: 'Large' }, { id: 1.4, name: 'Largest' }]} /></div>
      <div className="set"><h3>Letterforms</h3><Seg label="Letterforms" value={s.font} onChange={(font) => save({ font })} options={[{ id: 'madinah', name: 'Madinah' }, { id: 'clear', name: 'Clear' }, { id: 'classic', name: 'Classic' }]} /></div>
    </>
  );
}
