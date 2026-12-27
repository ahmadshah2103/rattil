import { Activity, lazy, startTransition, Suspense, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type MouseEvent, type ReactNode } from 'react';
import { BookOpen, ChartNoAxesColumn, EyeOff, GraduationCap, House, LibraryBig, Mic, Settings as Cog } from 'lucide-react';
import { Mark } from './ui/bits.tsx';
import { Guard } from './ui/guard.tsx';
import { arrive } from './ui/pen.ts';
import { forget, Screen } from './ui/screen.tsx';
import { go, HOME, isFocus, narrow, openTab, partsOf, screenOf, tabOf, useHash, type Tab } from './lib/nav.ts';
import { idx, link, pageOf as leafOf, Q } from './lib/quran.ts';
import { PAGES } from './lib/print.ts';
import { getSettings, useSettings } from './lib/store.ts';
import { khatmahOf, pageAt } from './lib/khatmah.ts';
import { useTrouble, type Trouble } from './lib/db.ts';
import { visit } from './lib/journal.ts';
import { frameTheme } from './lib/native.ts';
import { useReader } from './lib/audio.ts';
import { UpdateItem } from './ui/update.tsx';
import { Today } from './pages/Today.tsx';
import { Find } from './pages/Find.tsx';
import { Progress } from './pages/Progress.tsx';
import { PRIVACY, TERMS } from './lib/legal.ts';
import { About, LegalPage, Settings } from './pages/Settings.tsx';
import { Recite } from './pages/Recite.tsx';
import { Mushaf } from './pages/Mushaf.tsx';
import { RootPage } from './pages/Root.tsx';
import { Surahs } from './pages/Surahs.tsx';
import { Khatmahs } from './pages/Khatmahs.tsx';
import { Hifz, HifzSurah } from './pages/Hifz.tsx';
import { Learn, LessonPage, Letters, ReadPage } from './pages/Learn.tsx';
import { BookPage, ChapterPage, EntryPage, Forty, Library, TopicPage } from './pages/Library.tsx';
import { Recordings } from './pages/Recordings.tsx';
import { Diary } from './pages/Diary.tsx';
import { TafsirPage } from './pages/Tafsir.tsx';
import { ArabicPage } from './pages/ArabicDaily.tsx';

/** For those who work on the app. Nobody else has to load it. */
const Review = lazy(() => import('./pages/Review.tsx').then((x) => ({ default: x.Review })));

/** While somebody recites in the mushaf, its tab shows that on every screen. */
function Book() {
  const p = useReader();
  return p.on ? <><i className="sounding" aria-hidden="true"><i /><i /><i /></i><span className="sr">Playing: </span></> : <BookOpen />;
}
const NAV: { to: string; id: Tab; name: string; icon: ComponentType }[] = [
  { to: '#/', id: 'today', name: 'Today', icon: House },
  { to: '#/recite', id: 'recite', name: 'Recite', icon: Mic },
  { to: '#/mushaf', id: 'mushaf', name: 'Mushaf', icon: Book },
  { to: '#/hifz', id: 'hifz', name: 'Memorize', icon: EyeOff },
  { to: '#/learn', id: 'learn', name: 'Learn', icon: GraduationCap },
  { to: '#/library', id: 'library', name: 'Library', icon: LibraryBig },
  { to: '#/progress', id: 'progress', name: 'Progress', icon: ChartNoAxesColumn },
];
const isWhole = (n: number, from: number, to = Infinity) => Number.isInteger(n) && n >= from && n <= to;
const verseAt = (s?: string, a?: string): number | null => { const n = Number(s), v = Number(a ?? 1); return isWhole(n, 1, 114) && isWhole(v, 1, Q.surahs[n - 1].ayahs) ? idx(n, v) : null; };

/** What an address shows. `heart`: the words of the mushaf are hidden from this verse on, or −1. */
function pageOf(hash: string, heart = -1): ReactNode {
  const [page, a, b, c, d, e] = partsOf(hash);
  if (page === 'recite') {
    const at = getSettings();
    return a ? <Recite i={verseAt(a, b) ?? 0} part={isWhole(Number(c), 1) ? Number(c) - 1 : 0} /> : <Go to={link(at.at, at.part)} />;
  }
  if (page === 'mushaf') {
    if (a === 'index') return <Surahs heart={heart} />;
    const n = a === 'page' ? Number(b) : 0, v = n ? null : verseAt(a, b);
    return <Mushaf page={v === null ? (isWhole(n, 1, PAGES) ? n : 0) : leafOf(v)} verse={v ?? -1} hidden={v !== null && c === 'hidden'} />;
  }
  if (page === 'learn') return !a ? <Learn /> : a === 'letters' ? <Letters key={b} at={b} /> : a === 'read' ? <ReadPage id={b ?? ''} /> : a === 'arabic' ? <ArabicPage at={b ?? ''} /> : <LessonPage id={a} />;
  if (page === 'library') return !a ? <Library /> : a === 'topics' ? (c ? <EntryPage id={Number(c)} topic={Number(b)} /> : <TopicPage id={Number(b) || 0} />) : a === 'forty' ? (b ? <EntryPage forty={Number(b)} /> : <Forty />) : <EntryPage id={Number(a)} />;
  if (page === 'hadith') return b ? <ChapterPage book={a} chapter={Number(b)} n={c ?? ''} /> : <BookPage id={a ?? ''} />;
  if (page === 'tafsir') return <TafsirPage v={verseAt(a, b) ?? getSettings().readAt} />;
  if (page === 'memory') { const v = verseAt(a, b) ?? getSettings().readAt; return <Mushaf page={leafOf(v)} verse={v} hidden recall />; }
  if (page === 'root') return <RootPage of={a ?? ''} n={isWhole(Number(b), 1) ? Number(b) : 0} />;
  if (page === 'places') { const v = verseAt(c, d) ?? 0; return <Mushaf page={leafOf(v)} verse={v} among={{ key: a ?? '', n: Number(b) || 0, w: isWhole(Number(e), 1) ? Number(e) - 1 : 0 }} />; }
  if (page === 'khatmah') { const k = khatmahOf(Number(a)); return k ? <Mushaf page={isWhole(Number(b), 1, PAGES) ? Number(b) : pageAt(k)} verse={-1} khatmah={k.id} /> : <Khatmahs />; }
  if (page === 'hifz') return isWhole(Number(a), 1, 114) ? <HifzSurah s={Number(a)} /> : <Hifz />;
  if (page === 'find') return <Find />;
  if (page === 'progress') return a === 'recordings' ? <Recordings /> : a === 'journal' ? <Diary /> : <Progress />;
  if (page === 'settings') return <Settings at={a ?? ''} />;
  if (page === 'about') return a === 'privacy' ? <LegalPage of={PRIVACY} /> : a === 'terms' ? <LegalPage of={TERMS} /> : <About />;
  if (page === 'review') return <Suspense><Review at={a && b ? `${a}/${b}` : ''} /></Suspense>;
  return <Today />;
}

/** So many screens are kept as they were left. */
const KEEP = 10;
interface Kept { hash: string; page: ReactNode; used: number; heart: number }

const TROUBLE: Record<Exclude<Trouble, ''>, string> = {
  full: 'This could not be saved. The device may be full.',
  newer: 'Your progress is from a newer version of Rattil. It is safe, and comes back with an update.',
  stuck: 'Your progress could not be opened. It is still there, and nothing is saved until this is solved.',
};
/** These have the height of the screen, and scroll inside. */
const WHOLE = new Set(['mushaf', 'memory', 'places', 'recite', 'find']);
export function App() {
  const hash = useHash(), s = useSettings(), screen = screenOf(hash), focus = isFocus(screen), trouble = useTrouble();
  useEffect(() => visit(hash), [hash]);
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => { const m = matchMedia('(prefers-color-scheme: dark)'), f = () => setDark(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  useEffect(() => {
    const r = document.documentElement;
    r.dataset.theme = s.theme === 'auto' ? (dark ? 'dark' : 'light') : s.theme;
    r.dataset.font = s.font; r.dataset.edition = s.edition;
    r.style.setProperty('--size', String(s.size));
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', getComputedStyle(r).getPropertyValue('--ground').trim());
    void frameTheme(s.theme);
  }, [s.theme, s.font, s.edition, s.size, dark]);

  const kept = useRef(new Map<string, Kept>()).current, turn = useRef(0);
  const mine = kept.get(screen), [, a, b, veiled] = partsOf(kept.get('mushaf')?.hash ?? ''), heart = screen === 'index' && veiled === 'hidden' ? verseAt(a, b) ?? -1 : -1;
  if (mine?.hash !== hash || mine.heart !== heart) kept.set(screen, { hash, page: pageOf(hash, heart), used: ++turn.current, heart });
  else mine.used = ++turn.current;
  if (kept.size > KEEP) { const old = [...kept].reduce((a, b) => (b[1].used < a[1].used ? b : a))[0]; kept.delete(old); if (old.includes('/')) forget(old); }

  // The mushaf is what most people open next. While nothing happens it is made ready, so that it is there at once.
  const [, ready] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => (typeof requestIdleCallback === 'function' ? requestIdleCallback : setTimeout)(() => {
      if (!kept.has('mushaf')) { kept.set('mushaf', { hash: HOME.mushaf, page: pageOf(HOME.mushaf), used: 0, heart: -1 }); startTransition(() => ready(true)); }
      void arrive();
    }), 900);
    return () => clearTimeout(id);
  }, [kept]);

  const tab = tabOf(screen, narrow());
  const press = (e: MouseEvent, t: Tab) => { if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); openTab(t); };
  return (
    <div className={`app${focus ? ' focus' : ''}${screen === 'mushaf' || screen === 'memory' || screen === 'places' ? ' open-book' : ''}`} data-screen={screen}>
      <nav className="side" aria-label="Main">
        <Pill page={tab} />
        <a className="brand" href="#/"><Mark />Rattil</a>
        {NAV.map((n) => <a key={n.id} className={n.id === 'progress' || n.id === 'library' ? 'nav wide-only' : 'nav'} href={n.to} onClick={(e) => press(e, n.id)} aria-current={tab === n.id ? 'page' : undefined}><n.icon />{n.name}</a>)}
        <div className="foot"><UpdateItem /></div>
        <a className="nav wide-only" href="#/settings" onClick={(e) => press(e, 'settings')} aria-current={tab === 'settings' ? 'page' : undefined}><Cog />Settings</a>
      </nav>
      {trouble && <p className="note no-room" role="alert">{TROUBLE[trouble]}</p>}
      <main>{[...kept].map(([id, k]) => <Activity key={id} mode={id === screen ? 'visible' : 'hidden'}><Screen id={id} kind={WHOLE.has(id) ? 'whole' : 'long'}><Guard at={k.hash}>{k.page}</Guard></Screen></Activity>)}</main>
    </div>
  );
}
/** The highlight behind the current page. Its front edge moves first and the back edge follows, so it stretches like a drop. */
function Pill({ page }: { page: string }) {
  const ref = useRef<HTMLSpanElement>(null), was = useRef(-1);
  useLayoutEffect(() => {
    const p = ref.current, box = p?.parentElement;
    if (!p || !box) return;
    const put = (moved: boolean) => {
      const el = box.querySelector<HTMLElement>('[aria-current="page"]');
      p.style.opacity = el && el.offsetWidth ? '1' : '0';
      if (!el || !el.offsetWidth) return;
      const at = el.offsetTop + el.offsetLeft;
      p.classList.toggle('first', !moved || was.current < 0);
      p.dataset.way = at < was.current ? 'back' : 'on';
      was.current = at;
      p.style.top = `${el.offsetTop}px`; p.style.left = `${el.offsetLeft}px`;
      p.style.bottom = `${box.clientHeight - el.offsetTop - el.offsetHeight}px`; p.style.right = `${box.clientWidth - el.offsetLeft - el.offsetWidth}px`;
    };
    put(true);
    let size = `${box.clientWidth}/${box.clientHeight}`;
    const ro = new ResizeObserver(() => { const now = `${box.clientWidth}/${box.clientHeight}`; if (now !== size) { size = now; put(false); } });
    ro.observe(box);
    return () => ro.disconnect();
  }, [page]);
  return <span ref={ref} className="pill" aria-hidden="true" />;
}
function Go({ to }: { to: string }) { useEffect(() => { go(to, 'step'); }, [to]); return null; }
