// The live pieces of the website. Each is a part of the app itself, put where the page has room for it.
import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowRight, BookOpen, Check, Copy, Eye, EyeOff, Headphones, Mic, RotateCcw, Square, Volume2 } from 'lucide-react';
import '@fontsource-variable/readex-pro/index.css';
import '@fontsource/scheherazade-new/arabic-400.css';
import '../src/styles.css';
import './site.css';
import quran from 'virtual:quran';
import { play, playVoice, stop, usePlayer } from '../src/lib/audio.ts';
import { timings } from '../src/lib/reciters.ts';
import type { Habit } from '../src/lib/habits.ts';
import { LETTERS, letterOf, SPOTS, type Spot } from '../src/lib/letters.ts';
import { clock as hour, due, tableOf } from '../src/lib/prayer.ts';
import { rowsOf } from '../src/lib/print.ts';
import { firstOf, idx, juzOf, readingOf, setQuran, title, wordsOf } from '../src/lib/quran.ts';
import { actOf, familyOf, RULES, type Family } from '../src/lib/rules.ts';
import { preview, useSettings, type City } from '../src/lib/store.ts';
import type { Rule } from '../src/lib/tajweed/phonetize.ts';
import { nameOf } from '../src/lib/voice.ts';
import { Ar, Quoted, Seg, Told, useQuran } from '../src/ui/bits.tsx';
import { Cover, Covers } from '../src/ui/book.tsx';
import { Glow } from '../src/ui/glow.tsx';
import { Habits } from '../src/ui/habits.tsx';
import { Ribbon } from '../src/ui/khatmah.tsx';
import { Leaf, type Veil } from '../src/ui/leaf.tsx';
import { prepareLetters } from '../src/ui/letters.ts';
import { Lines, useClock, useCourse, useLetters, Verse, type Clock } from '../src/ui/lines.tsx';
import { MouthSide } from '../src/ui/mouth.tsx';
import { useNow } from '../src/ui/now.ts';
import { Pill } from '../src/ui/pill.tsx';
import type { Recital } from '../src/ui/recital.ts';
import type { Bead } from '../src/ui/strand.ts';
import { Say, Under, type Col, type State } from '../src/ui/under.tsx';

setQuran(quran);
preview({ lead: 'arabic', showLatin: true, font: 'madinah', size: 1, hidden: [] });

const WHO = 'Husary_64kbps', calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** `until` keeps the player from asking the speech model, which is not here. */
const hear = (verse: number, from?: number, to?: number, until = verse) => void play({ reciter: WHO, verse, from, to, until });
/** Whether something is on the screen, in a tab that is looked at. */
function useSeen(id: string) {
  const [seen, set] = useState(false);
  useEffect(() => {
    let near = false;
    const say = () => set(near && !document.hidden), io = new IntersectionObserver((es) => { near = es[es.length - 1].isIntersecting; say(); }, { threshold: 0.3 });
    io.observe(document.getElementById(id)!);
    document.addEventListener('visibilitychange', say);
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', say); };
  }, [id]);
  return seen;
}

// --- the first screen
const SURAH = [1, 2, 3].map((a) => idx(108, a)), QUIET = { phase: 'idle', live: null, level: () => 0.35, elapsed: () => 0 } as unknown as Recital;
let shown = 0;
const watchers = new Set<() => void>();
const show = (k: number) => { shown = k; watchers.forEach((f) => f()); };
/** Which verse is on the stage. The verse, its light and the button to hear it stand in different places of the page. */
function useShown() { const [k, set] = useState(shown); useEffect(() => { const f = () => set(shown); watchers.add(f); return () => { watchers.delete(f); }; }, []); return k; }

/** The verse goes by in silence, at the pace of the reciter, as if somebody recited it. */
function useSilent(v: number, on: boolean, over: () => void): { clock: Clock | null; at: number } {
  const [words, setWords] = useState<[number, number][]>([]), [t0, setT0] = useState(0), [at, setAt] = useState(-1), end = useRef(over);
  end.current = over;
  useEffect(() => {
    let live = true;
    timings(WHO).then((f) => { if (live) setWords(f(v).flatMap(([a, b, s, e]) => Array.from({ length: Math.max(1, b - a) }, (_, k): [number, number] => [s + ((e - s) * k) / (b - a || 1), s + ((e - s) * (k + 1)) / (b - a || 1)]))); }, () => {});
    return () => { live = false; };
  }, [v]);
  useEffect(() => {
    if (!on || !words.length) return;
    const wait = 1100, ids = words.map(([a], w) => setTimeout(() => setAt(w), wait + a * 1000)), last = wait + words[words.length - 1][1] * 1000;
    setT0(performance.now() + wait);
    ids.push(setTimeout(() => setAt(-1), last + 700), setTimeout(() => end.current(), last + 2200));
    return () => { ids.forEach(clearTimeout); setT0(0); setAt(-1); };
  }, [on, words]);
  const clock = useMemo<Clock | null>(() => (!t0 ? null : () => {
    const t = (performance.now() - t0) / 1000;
    if (t < words[0][0]) return null;
    let w = words.length - 1;
    while (w > 0 && t < words[w][0]) w--;
    return { w, share: Math.min(1, (t - words[w][0]) / (words[w][1] - words[w][0])), from: 0 };
  }), [t0, words]);
  return { clock, at };
}
function Stage() {
  const k = useShown(), v = SURAH[k], s = useSettings(), player = usePlayer(), seen = useSeen('verse'), mine = player.on && player.verse === v;
  const ws = wordsOf(v), R = readingOf(v, s.way), plan = useCourse(R), real = useClock(v), turn = useRef(0);
  const silent = useSilent(v, seen && !player.on && !calm, () => { turn.current++; show((k + 1) % SURAH.length); });
  useEffect(() => { const n = SURAH.indexOf(player.verse); if (player.on && n >= 0 && n !== shown) show(n); }, [player.on, player.verse]);
  return (
    <div key={v} className={turn.current ? 'come' : undefined}>
      <Verse ws={ws} R={R} plan={plan} rec={QUIET} res={null} tip={null} at={mine ? player.word : silent.at} clock={real ?? silent.clock} label={title(v)} onOpen={(w) => hear(v, w, w)} onHear={(a, b) => hear(v, a, b)} />
    </div>
  );
}
function Light() { const p = usePlayer(), seen = useSeen('verse'); return <Glow mood={p.on ? 'play' : seen && !calm ? 'play' : 'rest'} />; }
function Hear() {
  const p = usePlayer(), k = useShown(), on = p.on && SURAH.includes(p.verse);
  return <button className="btn" onClick={() => (on ? stop() : hear(SURAH[k], undefined, undefined, SURAH[2]))}>{on ? <Square /> : <Headphones />}{on ? 'Stop' : 'Listen'}</button>;
}

// --- six sounds
interface Kind { s: number; a: number; w: number; rule: Rule; name: string }
const KINDS: Kind[] = [
  { s: 1, a: 4, w: 0, rule: 'tabii', name: 'The natural hold' },
  { s: 110, a: 1, w: 1, rule: 'muttasil', name: 'The connected hold' },
  { s: 1, a: 7, w: 8, rule: 'lazim', name: 'The necessary hold' },
  { s: 114, a: 6, w: 1, rule: 'ghunnah', name: 'The hum' },
  { s: 113, a: 1, w: 3, rule: 'qalqalah', name: 'The bounce' },
  { s: 1, a: 6, w: 1, rule: 'heavy', name: 'Heavy letters' },
];
function Sound({ s, a, w, rule, name }: Kind) {
  const v = idx(s, a), ws = wordsOf(v), R = readingOf(v, useSettings().way), root = useRef<HTMLDivElement>(null), find = useLetters(root, ws, R, w), player = usePlayer();
  const [tried, setTried] = useState<number | null>(null), on = player.on && player.verse === v && player.word === w;
  const hold = R.holds.find((h) => h.w === w && h.rule === rule), spring = rule === 'qalqalah' ? R.phones.find((p) => p.kind === 'bounce' && p.w === w) : undefined;
  const n = hold?.target ?? 1, got = tried === null ? 0 : Math.round(tried), listen = () => hear(v, w, w);
  const beads: Bead[] = hold ? [{ id: name, w: 0, when: 0, hue: familyOf[hold.rule], n, act: actOf(hold), value: 0, letter: find.letter(w, hold.c, hold.rule), onTap: listen, name: `${name}, ${n} counts. Press and hold.` }]
    : spring ? [{ id: name, w: 0, when: 0, hue: 'bounce', n: 1, act: 'bounce', bounce: true, value: 0, letter: find.letter(w, spring.c, 'qalqalah'), onTap: listen, name: `${name}. Hear it.` }] : [];
  return (
    <div className={`kind${beads.length ? '' : ' plain'}`}>
      <div className="big"><Lines alone root={root} k={1.5} onTry={hold ? setTried : undefined} words={[{ ar: <Ar word={ws[w]} reading={R.words[w]} pause={false} />, la: '' }]} beads={beads} /></div>
      <div>
        <button className="hear" onClick={() => (on ? stop() : listen())} aria-label={`Hear ${name.toLowerCase()}`}><Volume2 /></button>
        <h3>{name}<span className="term"><Quoted t={RULES[rule].term.ar} /></span></h3>
        <p role="status">{tried === null ? '' : tried > n - 0.45 && tried < n + 0.7 ? 'Just right' : `${got} ${got === 1 ? 'count' : 'counts'}, not ${n}`}</p>
      </div>
    </div>
  );
}

// --- two pages. By heart, the words of the last one come out as if somebody recited them, and one of them is wrong at first.
const PAGES = [603, 604], SLIP = 6;
/** How many of its words were said. At the slip, the same word is said twice. */
function useRecited(on: boolean, words: number) {
  const seen = useSeen('mushaf'), [n, set] = useState(0);
  useEffect(() => { if (!on) set(0); }, [on]);
  useEffect(() => {
    if (!on || !seen) return;
    const id = setTimeout(() => set(n > words ? 0 : n + 1), n === 0 ? 900 : n > words ? 3200 : n === SLIP + 1 ? 1900 : 560);
    return () => clearTimeout(id);
  }, [on, seen, n, words]);
  return n;
}
function Mushaf() {
  const p = usePlayer(), { way } = useSettings(), mine = p.on, [heart, setHeart] = useState(false);
  const order = useMemo(() => new Map(rowsOf(PAGES[1]).flatMap((r) => (r.is === 'words' ? r.pieces.filter((x) => x.w >= 0).map((x) => `${x.v}/${x.w}`) : [])).map((k, i) => [k, i])), []);
  const n = useRecited(heart, order.size), said = n > SLIP ? n - 1 : n;
  const veil = useMemo(() => (!heart ? undefined : (v: number, w: number): Veil => {
    const i = order.get(`${v}/${w}`)!;
    return i === SLIP && n > SLIP ? (n === SLIP + 1 ? 'x' : 'm') : i < said ? 's' : i === said ? 'n' : 'h';
  }), [heart, n, said, order]);
  const tap = (e: MouseEvent) => {
    const x = (e.target as Element).closest<HTMLElement>('[data-v]');
    if (!x) return;
    const v = Number(x.dataset.v), w = x.dataset.w;
    if (w === undefined) hear(v); else hear(v, +w, +w);
  };
  return <>
    <button className="btn quiet hides" onClick={() => { stop(); setHeart(!heart); }}>{heart ? <Eye /> : <EyeOff />}<span>{heart ? 'Show words' : 'Hide words'}</span></button>
    <div className={`two-pages${heart ? ' live' : ''}`} onClick={tap} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(e as unknown as MouseEvent); } }}>{PAGES.map((page) => <Leaf key={page} page={page} way={way} verse={mine ? p.verse : -1} word={mine ? p.word : -1} found={-1} veil={page === PAGES[1] ? veil : undefined} />)}</div>
  </>;
}

// --- where letters are made
const PICK = ['ب', 'ض', 'ق', 'ك', 'ص', 'ر', 'ث', 'ع', 'ح', 'خ'];
function Mouth() {
  const [ar, setAr] = useState('ق'), [spot, setSpot] = useState<Spot>('back'), l = letterOf(ar)!, here = LETTERS.filter((x) => x.spot === spot);
  const pick = (x: string) => { setAr(x); setSpot(letterOf(x)!.spot); void playVoice([nameOf(letterOf(x)!).id]); };
  return (
    <div className="map">
      <MouthSide spot={spot} heavy={!!l.heavy && l.spot === spot} nasal={spot === 'nose'} onPick={(s) => { setSpot(s); const first = LETTERS.find((x) => x.spot === s); if (first) setAr(first.ar); }} label="The mouth and throat from the side. Tap a point." />
      <div className="pickers">{[...new Set([...PICK, ...here.map((x) => x.ar)])].map((x) => <button key={x} aria-pressed={x === ar && here.length > 0} aria-label={letterOf(x)!.name} onClick={() => pick(x)}>{x}</button>)}</div>
      <p aria-live="polite">{here.length && l.spot === spot ? <Told t={l.how} /> : SPOTS[spot]}</p>
    </div>
  );
}

// --- what the words mean: each meaning goes under its word
const ALONE = idx(1, 5), SAYS = ['You Alone', 'we worship', 'You Alone', 'we ask for help'], LAID = [2, 1, 3, 0];
function Meanings() {
  const ws = wordsOf(ALONE), [gone, setGone] = useState<number[]>([]), at = gone.length, [bad, setBad] = useState({ chip: -1, n: 0 });
  const cols = useMemo<Col[]>(() => ws.map((word, i) => ({ id: `${i}`, word, hangs: [...(i === 2 ? [{ say: 'and', a: 0, b: 0, state: 'full' as const }] : []), { say: SAYS[i], ...(i === 2 && { a: 1, b: word.clusters.length - 1 }), state: i < at ? 'full' : i === at ? 'ask' : 'empty' }], end: i === ws.length - 1 ? 5 : undefined })), [at]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (bad.chip < 0) return; const id = setTimeout(() => setBad((b) => ({ ...b, chip: -1 })), 380); return () => clearTimeout(id); }, [bad]);
  const put = (i: number) => { if (SAYS[i] === SAYS[at]) { setGone([...gone, i]); setBad({ chip: -1, n: 0 }); } else setBad({ chip: i, n: bad.n + 1 }); };
  return (
    <>
      <Under cols={cols} k={1.2} label={title(ALONE)} onTap={(i) => hear(ALONE, i, i)} />
      {at === ws.length ? <div className="row"><p role="status">It is You we worship and You we ask for help.</p><button className="btn" onClick={() => setGone([])}><RotateCcw />Again</button></div>
        : <div className="chips">{LAID.map((i) => !gone.includes(i) && <button key={i} className={bad.chip === i ? 'no' : bad.n > 1 && SAYS[i] === SAYS[at] ? 'hint' : ''} onClick={() => put(i)}><Say t={SAYS[i]} /></button>)}</div>}
    </>
  );
}

// --- the library
const BOOKS: [ar: string, name: string, to: string][] = [['صحيح البخاري', 'Ṣaḥīḥ al-Bukhārī', 'hadith/bukhari'], ['رياض الصالحين', 'Riyāḍ aṣ-Ṣāliḥīn', 'hadith/riyad'], ['تفسير ابن كثير', 'Ibn Kathīr', 'library'], ['صحيح مسلم', 'Ṣaḥīḥ Muslim', 'hadith/muslim']];
const Books = () => <Covers>{BOOKS.map(([ar, name, to]) => <a key={to} href={`./app/#/${to}`}><Cover ar={ar} /><span>{name}</span></a>)}</Covers>;

// --- a meaning in one's own words
const KING = idx(114, 2), ASKED: { w: number; say: string; also: string[] }[] = [
  { w: 1, say: 'mankind', also: ['people', 'humankind', 'humanity', 'human', 'humans', 'human beings', 'human being', 'men', 'man', 'persons', 'all people', 'all mankind', 'all humans', 'all humanity', 'folk', 'the people', 'everyone', 'everybody'] },
  { w: 0, say: 'King', also: ['ruler', 'sovereign', 'master', 'owner', 'monarch', 'lord'] },
];
const bare = (t: string) => t.toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\b(the|a|an|of|to|for)\b/g, ' ').replace(/ +/g, ' ').trim();
function RecallIt() {
  const [k, setK] = useState(0), [text, setText] = useState(''), [ok, setOk] = useState<boolean | null>(null), q = ASKED[k], field = useRef<HTMLInputElement>(null);
  const cols = useMemo<Col[]>(() => wordsOf(KING).map((word, i) => {
    const mine = i === q.w, state: State = !mine ? 'full' : ok === null ? 'ask' : ok ? 'right' : 'wrong';
    return { id: `${i}`, word, hangs: [{ say: ASKED.find((x) => x.w === i)!.say, state }], end: i ? 2 : undefined };
  }), [q, ok]);
  const next = () => { setK((k + 1) % ASKED.length); setText(''); setOk(null); };
  const send = (e: FormEvent) => { e.preventDefault(); if (ok !== null) next(); else if (text.trim()) { setOk([q.say, ...q.also].some((x) => bare(x) === bare(text))); hear(KING, q.w, q.w); } };
  return (
    <>
      <Under cols={cols} k={1.35} label={title(KING)} onTap={(i) => hear(KING, i, i)} />
      <form className="tell" data-ok={ok === null ? undefined : ok ? 'yes' : 'no'} onSubmit={send}>
        <input ref={field} className="field" value={text} onChange={(e) => setText(e.target.value)} readOnly={ok !== null} placeholder="What does it mean?" aria-label="What it means" enterKeyHint="done" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} />
        {(ok !== null || text.trim()) && <button className="check" aria-label={ok === null ? 'Check it' : 'Next word'}>{ok === null ? <Check /> : <ArrowRight />}</button>}
      </form>
      <p role="status" className="small muted">{ok === null ? '' : ok ? 'Right' : `It means “${q.say}”`}</p>
    </>
  );
}

// --- what keeps coming back
const at_ = (s: number, a: number, w: number): [number, number] => [idx(s, a), w];
const OFTEN: Habit[] = [
  { rule: 'munfasil', how: 'short', off: 4, asked: 5, at: [at_(109, 3, 3), at_(109, 4, 0), at_(108, 1, 0)] },
  { letter: 'ح', how: 'ه', off: 5, asked: 8, at: [at_(1, 2, 0), at_(1, 3, 0), at_(112, 1, 3)] },
];

// --- what is known by heart
const STAGES = ['memorized', 'recalled', 'begun'] as const, AFTER = [{ id: 0, name: '1 week' }, { id: 1, name: '3 months' }, { id: 2, name: '1 year' }];
/** The first page that is memorized, recalled or begun, from the end of the mushaf on. */
const REACHED = [[603, 599, 597], [583, 575, 571], [483, 462, 456]];
/** Pages that have their turn today. */
const TURN = [[600, 601], [576, 577, 590], [465, 466, 502, 503]];
function Known() {
  const [k, setK] = useState(1), stage = (p: number) => STAGES.find((_, i) => p >= REACHED[k][i]) ?? 'none', all = useMemo(() => Array.from({ length: 604 }, (_, i) => ({ p: i + 1, juz: juzOf(firstOf(i + 1)) })), []);
  return (
    <>
      <Seg label="After" value={k} onChange={setK} options={AFTER} />
      <div className="juzes" aria-hidden="true">{[24, 25, 26, 27, 28, 29, 30].map((j) => <div key={j}><span className="num small muted">{j}</span><span className="cells">{all.filter((x) => x.juz === j).map(({ p }) => <i key={p} className={`cell ${stage(p)}${TURN[k].includes(p) ? ' due' : ''}`} />)}</span></div>)}</div>
      <ul className="hues small">{STAGES.map((x) => <li key={x}><i className={`cell ${x}`} />{x[0].toUpperCase() + x.slice(1)}</li>)}<li><i className="cell due" />Today</li></ul>
    </>
  );
}

// --- khatmahs side by side
const MINE = [{ name: 'Ramadan', at: 212, of: 20, today: 7 }, { name: 'After Fajr', at: 47, of: 4, today: 1 }];
function Khatmahs() {
  const [list, set] = useState(MINE);
  return (
    <div className="both">{list.map((x, k) => (
      <section key={x.name} className="stack tight standing">
        <div className="row between"><h3 className="with-ribbon"><Ribbon />{x.name}</h3><button className="btn" disabled={x.today >= x.of} onClick={() => set(list.map((y, i) => (i === k ? { ...y, at: y.at + 1, today: y.today + 1 } : y)))}><BookOpen />Read a page</button></div>
        <div className="meter"><i style={{ width: `${(100 * x.at) / 604}%` }} /></div>
        <p className="row between small muted num" role="status"><span>Page {x.at} of 604</span><span>{x.today >= x.of ? 'Read today' : `${x.today} of ${x.of} today`}</span></p>
      </section>
    ))}</div>
  );
}

// --- prayer times of today
const TOWNS: City[] = [
  { name: 'Makkah', lat: 21.4225, lon: 39.8262, tz: 'Asia/Riyadh', cc: 'SA' }, { name: 'Istanbul', lat: 41.0082, lon: 28.9784, tz: 'Europe/Istanbul', cc: 'TR' }, { name: 'Jakarta', lat: -6.1944, lon: 106.8229, tz: 'Asia/Jakarta', cc: 'ID' },
  { name: 'London', lat: 51.5085, lon: -0.1257, tz: 'Europe/London', cc: 'GB' }, { name: 'New York', lat: 40.7143, lon: -74.006, tz: 'America/New_York', cc: 'US' },
];
const HERE = new Intl.DateTimeFormat().resolvedOptions().timeZone;
function Times() {
  const [c, setC] = useState(() => TOWNS.find((x) => x.tz === HERE) ?? TOWNS[0]), now = useNow(), how = { table: '', asr: '', tune: {} } as const, { times, next } = due(c, now, how);
  return (
    <>
      <div className="towns" role="group" aria-label="Place">{TOWNS.map((x) => <button key={x.name} aria-pressed={x === c} onClick={() => setC(x)}>{x.name}</button>)}</div>
      <div className="times num">{times.map((t) => <div key={t.id} className={t.id === next.id && t.at.getTime() === next.at.getTime() ? 'on' : t.id === 'sunrise' ? 'faint' : undefined}><span>{t.name}</span><span>{hour(t.at, c)}</span></div>)}</div>
      <p className="small muted">{tableOf(c, '').by}</p>
    </>
  );
}

// --- find
const HITS: [number, number, number, number][] = [[21, 33, 7, 10], [36, 40, 11, 14]];
function Find() {
  const q = useQuran();
  return (
    <div className="hits">
      <p className="you"><span><Mic /></span><span className="ar" lang="ar">{q.words(wordsOf(idx(21, 33)).slice(7, 11))}</span></p>
      {HITS.map(([s, a, from, to]) => { const v = idx(s, a); return <p key={v} className="hit"><span>{title(v)}</span><span className="ar" lang="ar">{q.words(wordsOf(v).slice(from, to + 1))}</span></p>; })}
    </div>
  );
}

/** Copies the commands beside it. */
function CopyIt({ from }: { from: Element }) {
  const [done, set] = useState(false);
  useEffect(() => { if (!done) return; const id = setTimeout(() => set(false), 2200); return () => clearTimeout(id); }, [done]);
  return <button className="btn" onClick={() => void navigator.clipboard.writeText(from.textContent!.trim()).then(() => set(true), () => getSelection()?.selectAllChildren(from))}>{done ? <Check /> : <Copy />}<span role="status">{done ? 'Copied' : 'Copy'}</span></button>;
}

const put = (el: Element | null, node: ReactNode) => { if (el) createRoot(el).render(node); };
const at = (id: string) => document.getElementById(id);
void prepareLetters().catch(() => {}).then(() => {
  put(at('light'), <Light />);
  put(at('verse'), <Stage />);
  put(at('hear'), <Hear />);
  put(at('sounds'), <div className="kinds">{KINDS.map((k) => <Sound key={k.name} {...k} />)}</div>);
  put(at('mushaf'), <Mushaf />);
  put(at('mouth'), <Mouth />);
  put(at('meanings'), <Meanings />);
  put(at('books'), <Books />);
  put(at('recall'), <RecallIt />);
  put(at('habits'), <Habits list={OFTEN} app="./app/" />);
  put(at('known'), <Known />);
  put(at('khatmahs'), <Khatmahs />);
  put(at('prayer'), <Times />);
  put(at('find'), <Find />);
  put(at('copy'), <CopyIt from={document.querySelector('pre code')!} />);
  for (const el of document.querySelectorAll<HTMLElement>('[data-pill]')) { const [f, n, v] = el.dataset.pill!.split(' '); put(el, <Pill family={f as Family} n={+n} value={+v} />); }
});
