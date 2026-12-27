// By heart: the words of the mushaf are hidden, and what is recited appears, word by word. A wrong or missing word shows in red, and the
// phone shakes. It starts wherever the reciter does, and the pages turn by themselves. This is not a page of its own: it is there while the
// switch in the mushaf is on, says how each word stands there, and has the foot of the page.
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import { ArrowRight, Check, Eye, EyeOff, Headphones, Lightbulb, RotateCcw, Square, X } from 'lucide-react';
import { Switch, TAP } from './bits.tsx';
import type { Veiled } from './leaf.tsx';
import { MicButton, MicProblem } from './mic.tsx';
import { Sheet } from './sheet.tsx';
import { useOpen } from './now.ts';
import { useEngine, useRecital } from './recital.ts';
import { hush, play, stop, usePlayer } from '../lib/audio.ts';
import { alarm, canShake } from '../lib/alert.ts';
import { after, at, courseFrom, fresh, keyIn, keyOf, leads, merge, NOWHERE, type Course, type Done, type Mark } from '../lib/heart.ts';
import type { Aside, Live } from '../lib/engine/live.ts';
import { alike } from '../lib/lapses.ts';
import { amend, exposed, isTried, nextUp, prove } from '../lib/hifz.ts';
import { go } from '../lib/nav.ts';
import { RATE } from '../lib/engine/measure.ts';
import { firstOf, lastOf, pageOf, place, startOf, title, VERSES, wordsOf } from '../lib/quran.ts';
import { toHeart } from '../lib/to.ts';
import { addAttempt, getSettings, save, useSettings, type Attempt } from '../lib/store.ts';
import { jot } from '../lib/journal.ts';
import { answer } from '../lib/samples.ts';
import { Trail, wrongOf, type Kept } from '../lib/trail.ts';
import { Around } from './around.tsx';

const PEEK = 2600;
const words = (n: number) => `${n} ${n === 1 ? 'word' : 'words'}`;
const toGoOver = (n: number) => (n ? `${words(n)} to go over` : '');
export const HELD = 'rattil.peeked';

/** A part of a recitation as it was written down, with the second of the recording where it begins (−1: in an earlier recording) and the words to go over. */
interface Part { a: Attempt; from: number; slips: Set<number> }
/** What stays when the switch is off for a while. `start`: the words are hidden from this verse on. */
export interface Learnt { start: number; done: Done; parts: Part[]; sum: { words: number; slips: number } | null; proof: Proof }
/** `judged`: verses that were said to their end, and written down. `peeks`: how many words of a verse were looked at. */
interface Proof { judged: Set<number>; peeks: Map<number, number> }
const unproven = (): Proof => ({ judged: new Set(), peeks: new Map() });
export const learning = (v: number, start = v): Learnt => ({ start, done: fresh(v), parts: [], sum: null, proof: unproven() });
/** So many words of the verse were wrong, or left out. */
const slipsIn = (d: Done, v: number) => [...d.slips.keys()].filter((k) => at(k).v === v).length;

/** What the pages show. */
export interface Sight {
  veil: Veiled;
  /** The word that is being said or recited, or −1. `beat`: another number each time they come to it. */
  v: number; w: number; beat: number;
  /** The word to keep in view, on a page that is taller than the screen. */
  eye: string;
  /** They are reciting. */
  busy: boolean;
}
/** What the page can ask for. */
export interface Hands { /** They say this word was wrong, although nobody had noticed. */ wrong(v: number, w: number): void; /** A word was pressed. Gives back whether that was for a look at it. */ press(v: number, w: number): boolean; hear(v: number): void; hideFrom(v: number): void }

interface Props {
  /** This is the page under Memorize, where one passage follows the other. */
  recall: boolean;
  kept: Learnt; onKeep: (x: Learnt) => void;
  /** The pages in view: from one to another. */
  from: number; to: number;
  onSight: (x: Sight) => void; onPage: (p: number) => void; onFind: (v: number) => void;
  /** The list of words to go over is open. */
  list: boolean; onList: (open: boolean) => void;
  hands: Ref<Hands>;
}
export function ByHeart({ recall, kept: was, onKeep, from, to, onSight, onPage, onFind, list, onList, hands }: Props) {
  const s = useSettings(), player = usePlayer(), engine = useEngine(), shows = useCallback((p: number) => p >= from && p <= to, [from, to]);
  const [start, setStart] = useState(was.start), [done, setDone] = useState(was.done), [sum, setSum] = useState(was.sum), parts = useRef(was.parts), proof = useRef(was.proof), since = useRef(0);
  const [news, setNews] = useState('');
  const [all, setAll] = useState(false), [peek, setPeek] = useState<number[]>([]), [unheard, setUnheard] = useState(false), [hint, setHint] = useState(() => !localStorage.getItem(HELD));
  const course = useRef<Course>(NOWHERE), began = useRef<Done>(done);
  useEffect(() => { onKeep({ start, done, sum, parts: parts.current, proof: proof.current }); }, [start, done, sum, onKeep]);

  // --- a session
  /** The last that was heard of the session that runs, and what it came to so far. */
  /** Words they have been at, and those they came back to. */
  const been = useRef(new Set<number>()), back = useRef<[v: number, w: number][]>([]);
  const heard = useRef<Live | null>(null), total = useRef({ words: 0, slips: 0, seconds: 0 });
  /** What is written down of this session: how the verses were said, and the recordings that are kept for training. */
  const trail = useRef(new Trail('heart'));
  const store = useCallback((x: Kept) => trail.current.store(x, heard.current?.pace ?? 0), []);
  const aside = useCallback((x: Aside, round: number) => trail.current.aside(x, round), []);
  /** How it was pronounced is written down, and shown under Progress. Here only what was forgotten matters. */
  const reflect = useCallback(() => trail.current.said().forEach((x) => jot(x)), []);
  /** Writes down what was said since the last time, `until` that second. */
  const keep = useCallback((live: Live, until = live.now) => {
    const c = course.current, slips = new Set((live.slips ?? []).map((x) => keyIn(course.current, x.w))), all = new Set([...live.said.map((w) => keyIn(course.current, w)), ...slips]);
    trail.current.doubt(live.slips, c);
    slips.delete(-1); all.delete(-1);
    if (!all.size) return;
    const vs = [...all].map((k) => at(k).v), begin = total.current.seconds;
    total.current = { words: total.current.words + all.size, slips: total.current.slips + slips.size, seconds: until };
    const a: Attempt = {
      id: Date.now(), verse: Math.min(...vs), to: Math.max(...vs), part: 0, mode: 'memory', words: all.size, good: all.size - slips.size, rules: {},
      tip: toGoOver(slips.size), pace: live.pace, seconds: until - begin, audio: false,
    };
    parts.current.push({ a, from: begin, slips });
    jot({
      kind: 'heart', v: a.verse, to: a.to, words: a.words, seconds: Math.round(a.seconds * 10) / 10, pace: Math.round(a.pace * 1000) / 1000, again: back.current.splice(0),
      wrong: wrongOf(live, c),
    });
    void addAttempt(a, null);
  }, []);
  /** Verses that were said from their first word to their last: whether they are known by heart. */
  const weigh = useCallback((d: Done) => {
    const { judged, peeks } = proof.current, verses = [...new Set([...d.said].map((k) => at(k).v))].filter((v) => !judged.has(v) && wordsOf(v).every((_, w) => d.said.has(keyOf(v, w))));
    if (!verses.length) return;
    const before = new Set(verses.filter((v) => isTried(v))), how = prove(verses.map((v) => ({ v, slips: slipsIn(d, v), peeks: peeks.get(v) ?? 0 })), since.current, Date.now(), getSettings().firsts), clean = [...how.values()].filter((x) => x === 'clean').length;
    verses.forEach((v) => judged.add(v));
    setNews(clean ? `${clean} ${clean === 1 ? 'verse' : 'verses'} remembered` : how.size || before.size === verses.length ? '' : 'Counted as practice: you have just read it');
  }, []);
  const close = useCallback((live: Live | null, pcm: Int16Array | null) => {
    heard.current = null;
    const state = merge(began.current, course.current, live);
    setDone(state); weigh(state);
    if (live) keep(live);
    trail.current.settle();
    reflect();
    // Each part gets its own stretch of the recording.
    if (pcm?.length) parts.current.filter((x) => x.from >= 0).forEach((x, k, all) => {
      x.a = { ...x.a, audio: true };
      void addAttempt(x.a, pcm.slice(Math.round(x.from * RATE), all[k + 1] && Math.round(all[k + 1].from * RATE)));
    });
    const all = total.current;
    if (all.words) setSum(all); else setUnheard(true);
    return { done: state, sum: all.words ? all : null };
  }, [keep, reflect, weigh]);
  const rec = useRecital(useCallback((_r, _m, pcm, live) => { close(live ?? heard.current, pcm); }, [close]));
  const { phase, live, matches, expect } = rec, busy = phase !== 'idle';
  if (live) heard.current = live;
  // Whoever leaves in the middle, or shows the words again, finds what they have said when they come back.
  const now_ = useRef({ start, onKeep });
  now_.current = { start, onKeep };
  useEffect(() => () => { if (heard.current) { const x = close(heard.current, null); now_.current.onKeep({ start: now_.current.start, ...x, parts: parts.current, proof: proof.current }); } hush(); }, [close]);

  const now = useMemo(() => (busy && live ? merge(began.current, course.current, live) : done), [busy, live, done]), some = now.said.size > 0;
  const hide = useCallback((v: number, start = v) => { setDone((o) => { for (const k of o.said) exposed(at(k).v, at(k).v); return fresh(v); }); proof.current = unproven(); setNews(''); parts.current = []; setStart(start); setSum(null); setUnheard(false); setPeek([]); setAll(false); }, []);
  const again = () => { hide(done.first, start); onPage(pageOf(done.first)); };
  /** A word was marked, and it was right all the same. */
  const right = (keys: number[]) => {
    jot({ kind: 'right', words: keys.map((k) => [at(k).v, at(k).w]) });
    keys.forEach((k) => answer(at(k).v, at(k).w, 'right'));
    const slips = new Map(done.slips);
    keys.forEach((k) => slips.delete(k));
    const less = { ...done, slips };
    setDone(less);
    for (const v of new Set(keys.map((k) => at(k).v))) if (proof.current.judged.has(v)) amend({ v, slips: slipsIn(less, v), peeks: proof.current.peeks.get(v) ?? 0 });
    setSum((o) => o && { ...o, slips: Math.max(0, o.slips - keys.length) });
    for (const x of parts.current) {
      const n = keys.filter((k) => x.slips.delete(k)).length;
      if (n) void addAttempt(x.a = { ...x.a, good: x.a.good + n, tip: toGoOver(x.slips.size) }, null);
    }
  };

  /** And the other way round: nobody had noticed, and it was wrong. */
  const wrongly = (v: number, w: number) => {
    const k = keyOf(v, w), more = { ...done, slips: new Map(done.slips).set(k, { kind: 'other', mended: false }) };
    jot({ kind: 'wrong', v, w }); answer(v, w, 'missed');
    setDone(more); setSum((o) => o && { ...o, slips: o.slips + 1 });
    if (proof.current.judged.has(v)) amend({ v, slips: slipsIn(more, v), peeks: proof.current.peeks.get(v) ?? 0 });
    const x = parts.current.find(({ a, slips }) => v >= a.verse && v <= a.to && !slips.has(k));
    if (x) { x.slips.add(k); void addAttempt(x.a = { ...x.a, good: x.a.good - 1, tip: toGoOver(x.slips.size) }, null); }
  };

  /** It goes on where the page is: with the next word, or if that is on another page, with the first verse of this one. */
  const there = done.next.v < VERSES && shows(pageOf(done.next.v)), here = there ? done.next.v : firstOf(from);
  const begin = () => {
    stop();
    since.current = Date.now(); setNews('');
    // What stands on the page before the place where they begin can be read.
    if (pageOf(start) >= before) exposed(firstOf(pageOf(start)), start - 1);
    setSum(null); setUnheard(false); setPeek([]); setHint(false); setAll(false);
    let state = done;
    if (!there) { state = { ...done, next: { v: here, w: 0 }, first: some ? done.first : here }; setDone(state); }
    began.current = state;
    course.current = courseFrom(state.next, there && some ? state.first : undefined);
    total.current = { words: 0, slips: 0, seconds: 0 }; parts.current.forEach((x) => { x.from = -1; }); been.current.clear(); back.current = [];
    trail.current = new Trail('heart', course.current);
    void rec.start(course.current.texts, { auto: true, patience: 60, heart: course.current.plan, onAside: s.tajweed ? aside : undefined, onKept: s.train ? store : undefined });
  };
  // They are at another place: go there.
  useEffect(() => {
    if (phase !== 'listening' || !live || !matches.length) return;
    const to = leads(matches, live.anywhere), { begins } = live, seems = begins === undefined ? null : course.current.words[begins];
    if (!to || (to.v === seems?.v && to.w === seems.w)) return;
    // Several surahs begin alike. The few words of the one they seemed to begin belong to where they really are.
    const own = begins === undefined ? live : { ...live, said: live.said.filter((w) => w < begins), slips: live.slips?.filter((x) => x.w < begins) };
    const state = merge(began.current, course.current, own);
    if (state.said.size && !live.anywhere && state.next.v < VERSES && alike(state.next, to)) jot({ kind: 'strayed', v: state.next.v, w: state.next.w, to: to.v, tw: to.w });
    if (own.said.length) keep(own, live.away);
    began.current = { ...state, next: to, first: state.said.size ? state.first : to.v };
    course.current = courseFrom(to);
    trail.current.turned(course.current, begins);
    heard.current = null;
    setDone(began.current); onPage(pageOf(to.v));
    expect(course.current.texts, course.current.plan);
  }, [phase, matches, live, expect, keep, onPage]);

  // --- alerts
  const count = live?.slips?.length ?? 0, counted = useRef(0);
  useEffect(() => { if (count > counted.current) alarm(); counted.current = count; }, [count]);

  // --- where they are
  const visit = useRef({ w: -1, sound: -1, n: 0, sure: true });
  /** The word they are saying. One that was said before is shown again at once, one that is new as soon as it is certain. */
  const saying = useMemo(() => {
    if (phase !== 'listening' || !live || live.word < 0) return null;
    const k = keyIn(course.current, live.word), w = k >= 0 && now.said.has(k) ? live.word : live.place ?? -1, x = visit.current;
    if (w < 0) return null;
    // The same word once more: its first sounds come after its last ones. In between it may seem for a moment as if the next word had begun.
    const mine = w === live.word, sound = live.sound[0];
    if (w !== x.w || (mine && sound < (x.sure ? x.sound - 2 : x.sound * 0.6))) x.n++;
    if (w !== x.w || mine) x.sound = mine ? sound : -1;
    x.w = w; x.sure = mine;
    const y = course.current.words[w];
    return y && y.w >= 0 ? { ...y, beat: x.n } : null;
  }, [phase, live, now]);
  useEffect(() => { if (!saying) return; const k = keyOf(saying.v, saying.w); if (been.current.has(k)) back.current.push([saying.v, saying.w]); else been.current.add(k); }, [saying?.v, saying?.w, saying?.beat]); // eslint-disable-line react-hooks/exhaustive-deps
  // The page turns when all of it has been said, unless the reader went elsewhere.
  const goal = saying && now.next.v < VERSES ? pageOf(now.next.v) : 0, last = useRef(0);
  useEffect(() => {
    if (!goal) { last.current = 0; return; }
    if (goal === last.current) return;
    const follow = !last.current || shows(last.current), id = setTimeout(() => { last.current = goal; if (follow && !shows(goal)) onPage(goal); }, last.current ? 450 : 0);
    return () => clearTimeout(id);
  }, [goal, shows, onPage]);

  // --- listening to a reciter: the words appear as they are recited
  const hearing = player.follow && (player.on || player.paused), hv = hearing ? player.verse : -1, hw = hearing ? player.word : -1;
  useEffect(() => { if (hv >= 0 && !shows(pageOf(hv))) onPage(pageOf(hv)); }, [hv]); // eslint-disable-line react-hooks/exhaustive-deps
  const hear = (v: number) => { const p = place(v), z = pageOf(v); void play({ reciter: s.reciter, verse: v, rate: s.rate, until: Math.min(startOf[p.s - 1] + p.surah.ayahs - 1, lastOf(z === from ? to : z)) }); };
  useEffect(() => { if (hv >= 0) exposed(hv, hv); }, [hv]);
  useOpen(firstOf(from), lastOf(to), !all);
  const listen = () => { if (hearing) stop(); else hear(here); };

  // --- a look at a hidden word
  const peeks = useRef<number[]>([]);
  useEffect(() => () => { peeks.current.forEach(clearTimeout); peeks.current = []; setPeek([]); }, []);
  const show = (k: number) => { const { v } = at(k); jot({ kind: 'peek', ...at(k) }); proof.current.peeks.set(v, (proof.current.peeks.get(v) ?? 0) + 1); setPeek((o) => [...o, k]); peeks.current.push(window.setTimeout(() => setPeek((o) => o.slice(1)), PEEK)); };
  const help = () => { let x = now.next; while (peek.includes(keyOf(x.v, x.w))) x = after(x); if (x.v < VERSES) show(keyOf(x.v, x.w)); };

  // --- how each word stands there
  const { next, said, slips } = now, page0 = pageOf(start), before = to > from && page0 % 2 === 0 ? page0 - 1 : page0; // of two pages side by side, the first is before the second
  /** It is the same as long as nothing has changed: most of what is heard changes nothing on the page. */
  const same = `${said.size}|${next.v}.${next.w}|${[...slips].map(([k, x]) => `${k}${x.kind[0]}${x.mended ? 1 : 0}`)}`;
  const veil = useMemo<Veiled>(() => (v, w) => {
    const k = keyOf(v, w), slip = slips.get(k);
    if (slip) return slip.mended ? 'm' : slip.kind === 'skipped' ? 'k' : 'x';
    if (said.has(k)) return 's';
    if (all || (v < start && pageOf(v) >= before) || (hv >= 0 && (v < hv || (v === hv && w <= hw)))) return ' ';
    const is = next.v === v && next.w === w;
    if (peek.includes(k) || (s.firsts && w === 0)) return is ? 'q' : 'p';
    return is ? 'n' : 'h';
  }, [same, start, before, all, peek, s.firsts, hv, hw, s.edition, done]); // eslint-disable-line react-hooks/exhaustive-deps
  const v = saying?.v ?? hv, w = saying?.w ?? hw, beat = saying?.beat ?? 0, eye = saying ? `${next.v}/${next.w}` : hearing && hw >= 0 ? `${hv}/${hw}` : '';
  useLayoutEffect(() => { onSight({ veil, v, w, beat, eye, busy }); }, [veil, v, w, beat, eye, busy, onSight]);

  useImperativeHandle(hands, () => ({
    press: (v, w) => {
      const c = veil(v, w);
      if (c !== 'h' && c !== 'n') return busy; // nothing opens while they recite
      show(keyOf(v, w)); setHint(false); localStorage.setItem(HELD, '1');
      return true;
    },
    wrong: wrongly, hear, hideFrom: (v) => { if (busy) rec.cancel(); hide(v); },
  }));

  const wrong = slips.size, listed = wrong > 0, next_ = recall && !busy && sum ? nextUp(now.first) : null;
  // When the last word of the list was right after all, the list goes, and with it the room that the page made for it.
  useLayoutEffect(() => { if (list && !listed) onList(false); }, [list, listed]); // eslint-disable-line react-hooks/exhaustive-deps
  /** What is going on, for a screen reader: everybody else sees it. */
  const say = phase === 'opening' || phase === 'checking' ? 'One moment…' : phase === 'listening' ? 'Listening…' : '';
  const told = unheard && !busy ? 'Nothing was heard. Come closer, or slow down.' : player.error || '';
  return (
    <>
      <div className="foot">
        <div className="toast" aria-live="polite">
          {rec.error || engine.status === 'failed' ? <MicProblem r={rec} /> : told ? <p className="hint">{told}</p> : (news || next_ !== null) && !busy ? <>{news && <p className="hint">{news}</p>}{next_ !== null && <button className="btn" onClick={() => go(toHeart(next_), 'step')}>Next<span className="muted num">{title(next_)}</span><ArrowRight /></button>}</> : hint && !busy && !all ? <p className="hint">{TAP} a hidden word to see it</p> : null}
          <span className="sr">{say}</span>
        </div>
        <div className="keys">
          {busy ? <button className="btn quiet" onClick={help} disabled={phase !== 'listening'}><Lightbulb />Hint</button>
            : sum ? (sum.slips ? <button className="btn quiet" onClick={() => onList(true)}><span>{words(sum.words)}, <b className="bad">{sum.slips} to go over</b></span></button> : <p className="right"><Check />{words(sum.words)}, all right</p>)
              : <button className="btn quiet" aria-pressed={hearing} onClick={listen}>{hearing ? <Square /> : <Headphones />}{hearing ? 'Stop' : 'Listen'}</button>}
          <MicButton r={rec} onStart={begin} label={some ? 'Go on reciting' : 'Recite from memory'} />
          {busy ? (wrong ? <button className="btn quiet" onClick={() => onList(true)} aria-label={`${wrong} to go over`}><b className="bad num count">{wrong}</b></button> : <span />)
            : some ? <button className="btn quiet" onClick={again}><RotateCcw />Again</button>
              : !recall ? <span /> : <button className="btn quiet" onClick={() => setAll(!all)} aria-label={all ? 'Hide the words' : 'Show the words'}>{all ? <><EyeOff />Hide</> : <><Eye />Show</>}</button>}
        </div>
      </div>
      <Slips open={list && listed} slips={slips} onClose={() => onList(false)} onRight={busy ? undefined : right} onSure={!busy && s.train ? (keys) => keys.forEach((k) => answer(at(k).v, at(k).w, 'wrong')) : undefined} onGo={(v) => { onPage(pageOf(v)); onFind(v); }} />
    </>
  );
}

/** What can be set about it. */
export function HeartSet({ recall }: { recall: boolean }) {
  const s = useSettings();
  return (
    <>
      {!recall && <a className="btn" href="#/hifz" style={{ justifySelf: 'start' }}>Memorize<ArrowRight /></a>}
      <div className="set"><h3>Check each letter</h3><Switch on={s.closely} onChange={(closely) => save({ closely })} label="Check each letter" /></div>
      <div className="set"><h3>Tajweed, under Progress</h3><Switch on={s.tajweed} onChange={(tajweed) => save({ tajweed })} label="Check the tajweed, and show it under Progress" /></div>
      <div className="set"><h3>First words</h3><Switch on={s.firsts} onChange={(firsts) => save({ firsts })} label="Show the first word of each verse" /></div>
      {canShake() && <div className="set"><h3>Vibrate on a mistake</h3><Switch on={s.shake} onChange={(shake) => { save({ shake }); if (shake) alarm(); }} label="Vibrate on a mistake" /></div>}
      <div className="set"><h3>Sound on a mistake</h3><Switch on={s.chime} onChange={(chime) => { save({ chime }); if (chime) alarm(); }} label="Sound on a mistake" /></div>
    </>
  );
}

/** The words to go over, each among its neighbours. */
function Slips({ open, slips, onClose, onGo, onRight, onSure }: { /** Yes, it was wrong. Only asked when recordings are kept for training. */ onSure?: (keys: number[]) => void; open: boolean; slips: Map<number, Mark>; onClose: () => void; onGo: (v: number) => void; onRight?: (keys: number[]) => void }) {
  const by = useMemo(() => {
    const m = new Map<number, Map<number, Mark>>();
    for (const [k, x] of [...slips].sort((a, b) => a[0] - b[0])) { const { v, w } = at(k); m.set(v, (m.get(v) ?? new Map()).set(w, x)); }
    return [...m];
  }, [slips]);
  const [sure, setSure] = useState<ReadonlySet<number>>(new Set());
  return (
    <Sheet open={open} onClose={onClose} beside label="To go over">
      {by.length > 0 && <div className="list">
        {by.map(([v, ws]) => {
          return (
            <div key={v} className="item slip-row"><button className="slip-item" onClick={() => onGo(v)}>
              <span className="small muted num">{title(v)}</span>
              <Around v={v} marks={new Map([...ws].map(([w, x]) => [w, x.mended ? 'mended' : 'slip']))} />
            </button>{onRight && <button className="btn icon quiet" onClick={() => onRight([...ws.keys()].map((w) => keyOf(v, w)))} aria-label="I said it right" title="I said it right"><Check /></button>}{onSure && <button className="btn icon quiet" aria-pressed={sure.has(v)} onClick={() => { onSure([...ws.keys()].map((w) => keyOf(v, w))); setSure(new Set([...sure, v])); }} aria-label="It was wrong" title="It was wrong"><X /></button>}</div>
          );
        })}
      </div>}
    </Sheet>
  );
}
