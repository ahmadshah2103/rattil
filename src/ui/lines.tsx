import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { Ar, inkOf, La, useWidth } from './bits.tsx';
import { centreOf, forget, gripOf, reach, type Grip } from './ink.ts';
import type { Recital } from './recital.ts';
import { GAP, roomFor, Strand, type Bead, type Heard, type Shelf, type Stop } from './strand.ts';
import { course, heardOn, vowelOf, type Course, type Moment } from '../lib/tajweed/course.ts';
import type { LiveHold } from '../lib/engine/live.ts';
import { heardOf } from '../lib/heard.ts';
import type { Reading, Rule } from '../lib/tajweed/phonetize.ts';
import type { Word } from '../lib/tajweed/text.ts';
import type { Result } from '../lib/engine/judge.ts';
import { isAbout, type Tip } from '../lib/coach.ts';
import { counts, natural } from '../lib/engine/measure.ts';
import { actOf, familyOf } from '../lib/rules.ts';
import { heard, usePlayer } from '../lib/audio.ts';
import { spot, type Span } from '../lib/trace.ts';
import { leadOf, useSettings } from '../lib/store.ts';

if (typeof document !== 'undefined') document.fonts?.addEventListener('loadingdone', forget);

/** How many letters bounce in each word. */
export const bouncesIn = (r: Reading, n: number) => { const b = new Array<number>(n).fill(0); r.phones.forEach((p) => { if (p.kind === 'bounce') b[p.w]++; }); return b; };
/** The course of a reading, kept for as long as the reading stays the same. */
export const useCourse = (R: Reading): Course => useMemo(() => course(R), [R]);

// --- following somebody who recites
/** Where a reciter is in the words shown: the word, how far into it, and the first word that is played. `sound`: from when to when
 *  a sound lasts, in shares of the word that is being said, if that is known. */
export type Clock = () => { w: number; share: number; from: number; sound?: (w: number, c: number) => Span | null } | null;
/** The clock of the reciter while they recite these words, which begin at word `a` of the verse. */
export function useClock(verse: number, a = 0): Clock | null {
  const p = usePlayer(), on = p.on && p.verse === verse;
  return useMemo(() => (on ? () => {
    const h = heard();
    if (!h || h.verse !== verse) return null;
    const { sounds, t0, t1 } = h, in01 = (t: number) => (t - t0) / (t1 - t0 || 1);
    return { w: h.word - a, share: h.share, from: h.from - a, sound: sounds ? (w, c) => { const x = sounds.get(spot(w + a, c)); return x ? [in01(x[0]), in01(x[1])] : null; } : undefined };
  } : null), [on, verse, a]);
}
/** What is heard of a sound while the reciter goes by. */
export const follow = (clock: Clock, m: Moment, n: number) => (): Heard => {
  const c = clock();
  if (!c || m.at < c.from) return { v: 0, on: false };
  const x = c.sound?.(m.at, m.c);
  if (x) return c.share < x[0] ? { v: 0, on: false } : c.share >= x[1] ? { v: n, on: false } : { v: (n * (c.share - x[0])) / (x[1] - x[0] || 1), on: true };
  if (c.w < m.w || m.w < c.from) return { v: 0, on: false };
  if (c.w > m.w || c.share >= m.b) return { v: n, on: false };
  return c.share < m.a ? { v: 0, on: false } : { v: (n * (c.share - m.a)) / (m.b - m.a || 1), on: true };
};
/** Where the reciter is on the course of the verse. The sounds whose time is known are the fixed points of it. */
export const along = (clock: Clock, plan: Course) => (): number | null => {
  const c = clock();
  if (!c || c.w < 0) return null;
  let a0 = 0, b0 = 0, a1 = 1, b1 = 1;
  if (c.sound) for (const m of [...plan.holds, ...plan.bounces]) {
    const x = m.w === c.w ? c.sound(m.at, m.c) : null;
    if (!x) continue;
    if (x[1] <= c.share) { if (x[1] > a0) { a0 = x[1]; b0 = m.b; } } else if (x[0] > c.share) { if (x[0] < a1) { a1 = x[0]; b1 = m.a; } } else return c.w + m.a + ((m.b - m.a) * (c.share - x[0])) / (x[1] - x[0] || 1);
  }
  return c.w + b0 + ((b1 - b0) * (c.share - a0)) / (a1 - a0 || 1);
};
/** The same for the user's own voice. The model says every quarter of a second where it is, and in between it goes on at the usual pace. */
function useVoice(rec: Recital, plan: Course): (() => number | null) | null {
  const on = rec.saying, now = useRef(rec), at = useRef({ x: -1, t: 0 });
  now.current = rec;
  return useMemo(() => {
    if (!on) return null;
    at.current = { x: -1, t: 0 };
    return () => {
      const { live, elapsed, phase } = now.current, t = performance.now() / 1000, dt = Math.min(0.1, t - at.current.t), S = live && plan.sounds[live.word];
      at.current.t = t;
      if (phase === 'checking') return Infinity; // all of it is said
      if (!live || !S?.length) return at.current.x < 0 ? null : at.current.x;
      const k = Math.min(S.length, Math.max(1, Math.round(((live.sound[0] + 1) / live.sound[1]) * S.length))), from = k > 1 ? S[k - 2] : 0;
      const on = live.quiet > 0.35 ? 0 : Math.max(0, Math.min(0.7, elapsed() - live.now)) / (S.length * 0.17 * (live.pace / 0.22));
      // Never past the sound that was heard last: while it goes on, this waits.
      const goal = live.word + Math.min(S[k - 1] - 0.004, from + (S[k - 1] - from) * 0.4 + Math.min(0.4, on)), far = goal - at.current.x;
      at.current.x = at.current.x < 0 || far > 1.3 || far < -0.7 ? goal : at.current.x + Math.max(0, Math.min(3 * dt, far * (1 - Math.exp(-dt * 7))));
      return at.current.x;
    };
  }, [on, plan]);
}

/** Keeps the line that is recited in view, and the one after it, so that it can be read in time. */
function keep(host: HTMLElement, row: number, rows: number) {
  const box = host.closest('.pane, .stage, .screen'), here = host.children[row]?.getBoundingClientRect(), next = host.children[Math.min(row + 1, rows - 1)]?.getBoundingClientRect(), all = host.getBoundingClientRect();
  if (!box || !here) return;
  const b = box.getBoundingClientRect(), css = getComputedStyle(box), top = b.top + (parseFloat(css.scrollPaddingTop) || 0), end = b.bottom - (parseFloat(css.scrollPaddingBottom) || 0);
  if (all.bottom < b.top || all.top > b.bottom) return; // whoever has scrolled away from the verse stays there
  const by = here.top < top ? here.top - top : Math.min(here.top - top, Math.max(0, next.bottom - end));
  if (Math.abs(by) > 1) box.scrollBy({ top: by, behavior: 'smooth' });
}

// --- the lines
/** Where to break words of these widths into rows: as few rows as there can be, and as even as they get. `pills`: what those of each word need. */
function rowsOf(w: number[], gap: number, room: number, pills: number[]): number[] {
  const at = (most: number) => { const out = [0]; let x = -gap, y = 0; w.forEach((v, i) => { x += gap + v; y += pills[i]; if ((x > most || y > room) && i > out[out.length - 1]) { out.push(i); x = v; y = pills[i]; } }); return out; };
  const few = at(room).length;
  let lo = Math.max(...w), hi = Math.max(lo, room);
  if (at(lo).length === few) return at(lo);
  while (hi - lo > 1) { const mid = (lo + hi) / 2; if (at(mid).length > few) lo = mid; else hi = mid; }
  return at(hi);
}
/** A word in both scripts, and what is known about it, as class names. */
export interface Written { ar: ReactNode; la: ReactNode; state?: string; hidden?: boolean }
interface LinesProps {
  words: Written[];
  /** Wherever the letters of the pills are looked for. */
  root: RefObject<HTMLDivElement | null>;
  beads?: Bead[]; stops?: Stop[]; where?: (() => number | null) | null; loud?: () => number;
  /** Somebody recites: the words cannot be pressed. */
  live?: boolean;
  /** One word is the current one, by voice or by reciter: it is vivid, the others step back. */
  led?: boolean;
  /** The current word. Its line stays in view. */
  now?: number;
  /** Scales the letters, and the pills. */
  fit?: number; k?: number;
  /** One line in the script that leads, and nothing else. A number: as wide as its pills need it to be, up to that. */
  alone?: boolean | number;
  label?: string;
  onWord?: (w: number) => void;
  /** Words that can be ticked. */
  ticked?: (w: number) => boolean;
  onTry?: (v: number | null) => void;
  /** The keyboard passes them by. */
  quiet?: boolean;
  /** The sign with which an ayah ends, behind its last Arabic word. So a line that only goes on below looks different from the end of an ayah. */
  sign?: string;
}
const CLEAR = 21, LOW = 12; // from the lowest ink to the pills, and to the ball in a line without any
/** Lines of a verse. The script that leads is a line of plain text with its pills below. The other script has a line of its own,
 *  whole and in its own direction, because a verse is never written backwards. Arabic is always on top, and the same word lights
 *  up in both. Without the transliteration there is the Arabic alone. */
export function Lines({ words, root, beads = NONE, stops = NOWHERE, where = null, loud, live, led, now = -1, fit, k = 1, alone, label, onWord, ticked, onTry, quiet, sign }: LinesProps) {
  const s = useSettings(), latin = leadOf(s) === 'latin', both = s.showLatin && !alone, n = words.length, wide = useWidth() > 700;
  const [cuts, setCuts] = useState([0]), [room, setRoom] = useState(0), rows = alone ? [0] : cuts.filter((a) => a < n);
  const art = useRef<SVGSVGElement>(null), ball = useRef<HTMLElement>(null), taps = useRef(new Map<string, HTMLElement>()), eng = useRef<Strand | null>(null), was = useRef(''), told = useRef(onTry);
  told.current = onTry;
  const full = k * (wide && !alone ? 1.1 : 1) * Math.min(1.2, Math.max(0.92, s.size)), needs = alone && beads.length ? [true, false].map((w) => Math.ceil(roomFor(beads, full, w))) : [];
  // Pills of a line on its own always fit: first without their words, and smaller if that is not enough.
  const size = needs.length && room ? full * Math.min(1, room / needs[1]) : full, wideAs = typeof alone === 'number' && needs.length ? needs.find((w) => w <= alone) ?? alone : undefined;
  useLayoutEffect(() => {
    const e = eng.current = new Strand(root.current!, art.current!, ball.current!);
    e.tried = (_, v) => told.current?.(v);
    was.current = '';
    return () => { e.end(); eng.current = null; };
  }, [root]);
  useLayoutEffect(() => { eng.current!.set({ beads, stops, rtl: !latin, k: size, sign: wide && !alone, where, loud }, taps.current); });
  useLayoutEffect(() => {
    const host = root.current!;
    const look = (again?: unknown) => {
      const key = [latin, both, s.font, s.size, s.theme, fit, size, words.length, beads.map((b) => `${b.id}.${b.n}.${b.act}`).join()].join('|');
      const width = host.clientWidth;
      if (!width || (!again && was.current === `${key}|${width}|${cuts}`)) return;
      if (needs.length && Math.abs(width - room) > 0.5) { setRoom(width); return; }
      // Letters get smaller where a word, or a line that has to stay in one piece, is wider than there is room.
      host.style.setProperty('--squeeze', '1');
      const css = getComputedStyle(host.querySelector('.text')!), free = host.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight), gap = parseFloat(css.columnGap) || 0;
      let wides = [...host.querySelectorAll<HTMLElement>('.ww')].map((t) => t.getBoundingClientRect().width), ends = host.querySelector('.text .ayah-end');
      if (ends) wides[n - 1] = ends.parentElement!.getBoundingClientRect().width; // it never stands on a line of its own
      const need = alone ? wides.reduce((a, w) => a + w + gap, -gap) : Math.max(...wides), tight = need > free + 1.5 ? free / need : 1;
      if (tight < 1) { host.style.setProperty('--squeeze', tight.toFixed(3)); wides = wides.map((w) => w * tight); }
      if (!alone) {
        const next = rowsOf(wides, gap * tight, width, wides.map((_, i) => { const own = beads.filter((b) => b.w === i); return own.length ? roomFor(own, size, false) + GAP * size : 0; }));
        if (next.join() !== cuts.filter((a) => a < n).join()) { setCuts(next); return; }
      }
      const shelves: (Shelf & { el: HTMLElement })[] = [...host.querySelectorAll<HTMLElement>(':scope > .line')].map((line, r) => {
        const text = line.querySelector<HTMLElement>('.text')!, lane = line.querySelector<HTMLElement>('.lane')!, other = line.querySelector<HTMLElement>('.other.ar'), from = rows[r] ?? 0, to = rows[r + 1] ?? n;
        const { up, down } = reach(text), low = Math.max(-0.2 * parseFloat(getComputedStyle(text).fontSize), down), bare = !beads.some((b) => b.w >= from && b.w < to);
        // Very high vowel signs need more room above, and what lies below the lowest one belongs to the ball and the pills.
        text.style.paddingTop = `${Math.max(0, up).toFixed(1)}px`;
        if (other) { const o = reach(other); other.style.marginTop = `${Math.max(0, o.up).toFixed(1)}px`; other.style.marginBottom = `${Math.max(0, o.down).toFixed(1)}px`; }
        lane.style.height = `${Math.max(0, low + (bare ? LOW + 6 : CLEAR + 30) * size).toFixed(1)}px`;
        return { from, el: lane, mid: low + (CLEAR + 14) * size, lane: low + (bare ? LOW : CLEAR - 8) * size };
      });
      was.current = `${key}|${host.clientWidth}|${cuts}`;
      eng.current?.measure(shelves.map(({ el, from, mid, lane }) => { const top = el.offsetTop + el.parentElement!.offsetTop; return { from, mid: top + mid, lane: top + lane }; }));
    };
    look();
    const ro = new ResizeObserver(() => look()), fonts = () => look(true);
    ro.observe(host);
    document.fonts.addEventListener('loadingdone', fonts);
    return () => { ro.disconnect(); document.fonts.removeEventListener('loadingdone', fonts); };
  });
  const signed = (w: number, x: ReactNode) => (sign && w === n - 1 ? <span className="with-end">{x}<span className="ayah-end" aria-hidden="true">{sign}</span></span> : x);
  const row = rows.reduce((r, a, j) => (now >= a ? j : r), -1);
  useEffect(() => {
    if (now >= 0 && rows.length > 1) keep(root.current!, row, rows.length);
  }, [row, now >= 0]); // eslint-disable-line

  // Point at a word in one script, and see it in the other.
  const link = (e: { target: EventTarget }) => {
    const w = (e.target as Element).closest<HTMLElement>('[data-k]')?.dataset.k;
    for (const x of root.current?.querySelectorAll<HTMLElement>('[data-k]') ?? []) x.toggleAttribute('data-over', w !== undefined && x.dataset.k === w);
  };
  const hold = (id: string) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => { if (e.button) return; e.currentTarget.setPointerCapture?.(e.pointerId); eng.current?.press(id); },
    onPointerUp: () => eng.current?.release(id, true), onPointerCancel: () => eng.current?.release(id, false),
    onPointerMove: (e: PointerEvent<HTMLButtonElement>) => { if (e.pointerType !== 'touch') eng.current?.over(id, e.clientX - e.currentTarget.getBoundingClientRect().left); },
    onPointerLeave: () => eng.current?.over(id, null),
  });
  return (
    <div ref={root} className={`lines-of${live ? ' live' : ''}${led ? ' led' : ''}${alone ? ' alone' : ''}`} data-lead={latin ? 'latin' : 'arabic'} style={fit || wideAs ? { '--fit': fit ?? 1, minWidth: wideAs } as CSSProperties : undefined} aria-label={label}
      onPointerOver={(e) => { if (e.pointerType === 'mouse') link(e); }} onPointerLeave={(e) => link({ target: e.currentTarget })} onFocus={(e) => { if (e.target.matches(':focus-visible')) link(e); }} onBlur={(e) => link({ target: e.currentTarget })}>
      {rows.map((a, r) => {
        const mine = words.slice(a, rows[r + 1] ?? n);
        const other = both && (
          <p className={`other ${latin ? 'ar' : 'la'}`} dir={latin ? 'rtl' : 'ltr'}>
            {mine.map((x, j) => <Fragment key={a + j}>{(latin ? signed : plain)(a + j, <span className={`tw ${x.state ?? ''}`} aria-hidden={x.hidden || undefined} data-k={a + j} onClick={onWord && (() => onWord(a + j))}>{latin ? x.ar : x.la}</span>)}{' '}</Fragment>)}
          </p>
        );
        return (
          <div key={a} className="line">
            {latin && other}
            <p className={`text ${latin ? 'la' : 'ar'}`} dir={latin ? 'ltr' : 'rtl'}>
              {mine.map((x, j) => <Fragment key={a + j}>{(latin ? plain : signed)(a + j, onWord || live
                ? <button className={`ww ${x.state ?? ''}`} data-k={a + j} onClick={onWord && (() => onWord(a + j))} disabled={!onWord} tabIndex={quiet ? -1 : undefined} aria-pressed={ticked?.(a + j)} aria-label={x.hidden ? 'Hidden word' : undefined}>{latin ? x.la : x.ar}</button>
                : <span className={`ww ${x.state ?? ''}`} data-k={a + j}>{latin ? x.la : x.ar}</span>)}{' '}</Fragment>)}
            </p>
            <div className="lane" />
            {!latin && other}
          </div>
        );
      })}
      <svg ref={art} className="art" aria-hidden="true" />
      {beads.map((b) => b.onTap && (
        <button key={b.id} type="button" className="tap" aria-label={b.name} disabled={b.busy || b.hid} tabIndex={quiet ? -1 : undefined} ref={(e) => { if (e) taps.current.set(b.id, e); else taps.current.delete(b.id); }} {...hold(b.id)}
          onContextMenu={(e) => e.preventDefault()} onClick={(e) => { if (!e.detail) b.onTap!(); }} onFocus={(e) => { if (e.target.matches(':focus-visible')) eng.current?.pick(b.id); }} onBlur={() => eng.current?.pick(null)} />
      ))}
      <i ref={ball} className="ball" aria-hidden="true" />
    </div>
  );
}
const NONE: Bead[] = [], NOWHERE: Stop[] = [], plain = (_: number, x: ReactNode) => x;

/** Finds letters on the stage, in the script that leads. `from`: the first word that is shown. */
export function useLetters(root: RefObject<HTMLDivElement | null>, ws: Word[], R: Reading, from = 0) {
  const s = useSettings(), latin = leadOf(s) === 'latin', { font } = s;
  return useMemo(() => {
    const word = (w: number) => root.current?.querySelector(`.ww[data-k="${w - from}"] ${latin ? 'span' : '[lang=ar]'}`) ?? null;
    return {
      /** The underside of a letter. */
      letter: (w: number, c: number, rule: Rule) => (): Grip | null => { const k = R.words[w]?.clusters[c]; return k ? gripOf(word(w), ...(latin ? heardOn(k, rule) : inkOf(ws[w], c, font)), !latin) : null; },
      /** The middle of a vowel. */
      vowel: (w: number, c: number) => (): number | null => { const k = R.words[w]?.clusters[c]; return k ? centreOf(word(w), ...(latin ? vowelOf(k) : inkOf(ws[w], c, font))) : null; },
      /** The lower edge of a whole word. */
      under: (w: number) => (): Grip | null => { const b = word(w)?.getBoundingClientRect(); return b ? { edge: [[b.left, b.bottom], [b.right, b.bottom]], l: [0, 1], r: [0, 1] } : null; },
    };
  }, [root, ws, R, from, latin, font]);
}
type Letters = ReturnType<typeof useLetters>;
/** Where the ball comes down: on every short vowel, and in every pill. */
export function stopsOf(plan: Course, at: Letters, here: (w: number) => boolean = () => true, from = 0): Stop[] {
  const all = (ms: Moment[], to?: (i: number) => string): Stop[] => ms.flatMap((m, i) => (here(m.at) ? [{ w: m.at - from, when: m.w + m.a, end: m.w + m.b, x: at.vowel(m.at, m.c), to: to?.(i) }] : []));
  return [...all(plan.beats), ...all(plan.holds, (i) => `h${i}`), ...all(plan.bounces, (i) => `b${i}`)].sort((a, b) => a.when - b.when);
}

export interface VerseProps {
  ws: Word[]; R: Reading; plan: Course; rec: Recital; res: Result | null; tip: Tip | null;
  /** The word a reciter is at, or below 0. */
  at: number; clock: Clock | null; fit?: number; label?: string;
  onOpen: (w: number) => void;
  /** Plays some words, both included. */
  onHear: (from: number, to: number) => void;
  /** By heart: a word is hidden until it is said. `firsts`: except for the first one. `before`: what came of the verse the last time, and what was said then can be seen. */
  veiled?: boolean; firsts?: boolean; before?: Result | null;
  /** A hidden word was pressed. */
  onPeek?: (w: number) => void;
  /** The word that is explained beside the verse. */
  about?: number | null;
  /** It is not the verse that is open: the keyboard passes it by. */
  quiet?: boolean;
  /** The sign with which it ends. A part of a verse has none, unless it is the last one. */
  sign?: string;
}
/** For so many milliseconds a hidden word shows itself when it is pressed. */
export const PEEK = 2600;
/** What is known about a word, as class names. `far`: the last word that was reached. `now`: the one that is being said, or to begin with. */
function stateOf(w: number, { rec, res, tip, at, about }: VerseProps, far: number, now: number): string {
  const live = rec.live, x = res?.words[w], cls: string[] = [];
  if (rec.phase === 'checking' ? w <= far : rec.phase === 'listening' && live?.said.includes(w)) cls.push('said');
  if (at > w) cls.push('said');
  if (now === w) cls.push('now');
  if (x?.status === 'missed' || x?.status === 'unsaid') cls.push('miss');
  if (x?.status === 'changed') cls.push('wrong');
  if (tip && isAbout(tip, w)) cls.push('point');
  if (at === w) cls.push('play');
  if (about === w) cls.push('about');
  return cls.join(' ');
}
/** A verse, or a part of one, to listen to and to recite. Under its letters there is a pill for each sound that is held, hummed or bounced. */
export function Verse(o: VerseProps) {
  const { counts: under } = useSettings(), { ws, R, plan, rec, res, at, clock, onOpen, onHear, fit, label, veiled, firsts, before, onPeek, quiet } = o, live = rec.live, on = rec.phase === 'listening' || rec.phase === 'checking', busy = rec.saying;
  // Until a word is heard, the first one is the one to begin with. Where a verdict stands, nobody has to begin.
  const waits = rec.phase === 'opening' || rec.phase === 'listening', mine = waits && !res ? (live && live.word >= 0 ? live.word : live?.said.length ? -1 : 0) : -1;
  const root = useRef<HTMLDivElement>(null), find = useLetters(root, ws, R), stops = useMemo(() => stopsOf(plan, find), [plan, find]);
  const voice = useVoice(rec, plan), where = useMemo(() => (clock ? along(clock, plan) : voice), [clock, plan, voice]);
  // What was heard in this run stays on the page while it is checked, even when the listener looks at something else by then.
  const run = useRef({ far: -1, held: new Map<string, LiveHold>(), told: new Set<number>() });
  if (!busy || rec.phase === 'opening') { if (run.current.far >= 0) run.current = { far: -1, held: new Map(), told: new Set() }; }
  else if (live) {
    const { held, told } = run.current;
    run.current.far = Math.max(run.current.far, live.word);
    for (const h of live.holds) { held.set(`${h.w}/${h.c}/${h.rule}`, h); told.add(h.w); }
    for (const w of live.said) told.add(w);
    if (live.word >= 0 && live.sound[0] * 2 >= live.sound[1]) told.add(live.word);
  }
  // By heart, a word shows itself once half of it has been said. What nobody has said stays hidden, also when there is a verdict.
  const [peeks, setPeeks] = useState<number[]>([]), timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const hid = (w: number) => !!veiled && !run.current.told.has(w) && !(before && before.words[w]?.status !== 'unsaid') && !peeks.includes(w) && !(firsts && !w);
  const press = (w: number) => {
    if (!hid(w)) { if (!busy) onOpen(w); return; }
    setPeeks((l) => [...l, w]); onPeek?.(w);
    timers.current.push(window.setTimeout(() => setPeeks((l) => l.slice(1)), PEEK));
  };
  const beads: Bead[] = [];
  R.holds.forEach((h, j) => {
    const x = res?.words[h.w], ok = x?.status === 'ok', when = plan.holds[j], L = on ? live && heardOf(h, live.holds, R.holds) : undefined;
    const got = ok ? heardOf(h, x.holds.map((k) => ({ ...k, w: h.w })), R.holds) ?? null : null, good = got?.verdict === 'ok';
    // Before a stop 2, 4 and 6 are all right: show the one that was chosen. And where somebody paused, the rule may ask for less.
    const n = !got || clock ? h.target : good && (h.rule === 'arid' || h.rule === 'lin') ? h.allowed.reduce((a, b) => (Math.abs(b - got.counts) < Math.abs(a - got.counts) ? b : a)) : got.target;
    beads.push({
      id: `h${j}`, w: h.w, when: when.w + when.a, end: when.w + when.b, hue: familyOf[h.rule], n, most: Math.max(n, ...h.allowed), act: actOf(h), letter: find.letter(h.w, h.c, h.rule), value: got ? (good ? n : got.counts) : on ? heardOf(h, run.current.held.values(), R.holds)?.counts ?? 0 : 0, busy,
      state: got ? (good ? 'met' : 'off') : undefined,
      flow: clock ? follow(clock, when, h.target)
        // Between two passes of the model the clock carries the ink on, up to the length the rule asks for.
        // It runs past that only when more was really heard.
        : L?.open && live ? () => ({ v: Math.min(h.target + 3, Math.max(L.counts, Math.min(h.target, counts(h.kind, Math.max(0, Math.min(rec.elapsed(), live.now + 0.8) - L.t0 - 0.12), live.pace, natural(h))))), on: true }) : null,
      name: `${actOf(h) === 'hum' ? 'Hum' : 'Hold'} for ${h.target} counts${got ? `, you held it for ${Math.round(got.counts)}` : ''}. Hear it, or press and keep pressing to try.`,
      onTap: () => onHear(Math.min(h.w, when.w), Math.max(h.w, when.w)),
    });
  });
  plan.bounces.forEach((b, j) => {
    const x = res?.words[b.at], ok = x?.status === 'ok', flat = ok && x.letters.some((l) => l.kind === 'bounce' && l.c === b.c), said = ok || (rec.phase === 'checking' ? b.at <= run.current.far : on && !!live?.said.includes(b.at));
    beads.push({
      id: `b${j}`, w: b.at, when: b.w + b.a, end: b.w + b.b, hue: 'bounce', n: 1, act: 'bounce', bounce: true, letter: find.letter(b.at, b.c, 'qalqalah'), value: said && !flat ? 1 : 0, busy, state: flat ? 'off' : ok ? 'met' : undefined,
      flow: clock ? follow(clock, b, 1) : null, name: `This letter bounces${flat ? ', and it did not' : ''}. Hear it.`, onTap: () => onHear(b.at, b.at),
    });
  });
  // What went wrong with a word stands under it as well.
  if (!clock) res?.words.forEach((x, w) => {
    const [hue, act] = x.status === 'missed' ? ['red', 'skipped'] as const : x.status === 'changed' ? ['red', 'different'] as const : x.letters.some((l) => l.kind === 'vowel' || l.kind === 'letter') ? ['amber', 'check'] as const : [null, ''];
    if (hue) beads.push({ id: `t${w}`, w, when: w + 0.5, hue, n: 0, act, letter: find.under(w), value: 0 });
  });
  // Whoever does not want the counts sees them only where one was not right.
  const shown = under ? beads : beads.filter((b) => b.state === 'off' || !b.n);
  return (
    <Lines root={root} words={ws.map((w, k) => ({ ar: <Ar word={w} reading={R.words[k]} />, la: <La reading={R.words[k]} />, state: `${stateOf(k, o, run.current.far, mine)}${hid(k) ? ' hide' : ''}`, hidden: hid(k) }))} beads={veiled ? shown.map((b) => ({ ...b, hid: hid(b.w) })) : shown} stops={stops} where={where} loud={busy ? rec.level : undefined}
      live={busy} led={busy || at >= 0 || mine >= 0} now={at >= 0 ? at : mine} fit={fit} label={label} quiet={quiet} sign={o.sign} onWord={busy && !veiled ? undefined : press} />
  );
}
