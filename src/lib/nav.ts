// Where the reader is, and the way back. An address is a hash. Every screen they come to has an entry in the history of the browser, and
// so has a sheet that lies over it. That way “Back” on a phone and the arrow in a header lead to the same place. A step within a screen,
// like the next verse, takes no entry.
import { useSyncExternalStore } from 'react';

export type Tab = 'today' | 'recite' | 'mushaf' | 'hifz' | 'learn' | 'library' | 'progress' | 'settings';
export const HOME: Record<Tab, string> = { today: '#/', recite: '#/recite', mushaf: '#/mushaf', hifz: '#/hifz', learn: '#/learn', library: '#/library', progress: '#/progress', settings: '#/settings' };

export const partsOf = (hash: string) => hash.replace(/^#\/?/, '').split('/').filter(Boolean).map((x) => { try { return decodeURIComponent(x); } catch { return ''; } });
const PAGES = new Set(['recite', 'memory', 'khatmah', 'hifz', 'find', 'mushaf', 'learn', 'library', 'hadith', 'tafsir', 'progress', 'settings', 'about', 'review', 'root', 'places']);
/** The screen an address belongs to. A screen is kept as it was left: a lesson at its step, the mushaf at its page. */
export function screenOf(hash: string): string {
  const [page, a, b, c] = partsOf(hash);
  if (!PAGES.has(page)) return 'today';
  // From hadith to hadith it stays one page, like from verse to verse.
  if (page === 'library') return !a ? page : a === 'topics' ? (c ? 'entry' : `topics/${b ?? ''}`) : a === 'forty' && !b ? 'forty' : 'entry';
  if (page === 'hadith') return b ? `chapter/${a}/${b}` : `book/${a ?? ''}`;
  if (page === 'mushaf') return a === 'index' ? 'index' : 'mushaf';
  if (page === 'root') return `root/${a ?? ''}`; // which of its words is chosen is no new place
  if (page === 'hifz' || page === 'progress' || page === 'about') return a ? `${page}/${a}` : page;
  // The list of the settings, and the part that is open. There is one page for all of them, so that they do not push other screens out.
  if (page === 'settings') return a ? 'settings/part' : page;
  if (page === 'khatmah') return a ? 'mushaf' : 'khatmah'; // the same pages, with a bookmark that goes on
  return page !== 'learn' || !a ? page : a === 'letters' ? 'letters' : a === 'read' ? `read/${b ?? ''}` : a === 'arabic' ? `arabic/${b ?? ''}` : `lesson/${a}`;
}
/** These fill a phone, without the tabs. */
export const isFocus = (screen: string) => screen === 'find' || /^(arabic|lesson|read)\//.test(screen);
const isHome = (screen: string) => screen in HOME;
const BOOKS = /^(library|tafsir|forty|entry|topics|book|chapter)\b/;
/** `narrow`: a phone has room for five tabs. The library, the progress and the settings are opened from the first, and have none of their own. */
export const tabOf = (screen: string, narrow: boolean): Tab =>
  screen === 'index' || screen === 'khatmah' || screen === 'places' || screen.startsWith('root/') ? 'mushaf' : screen === 'memory' || screen.startsWith('hifz/') ? 'hifz' : screen === 'find' ? 'recite' : narrow && (/^progress\b/.test(screen) || BOOKS.test(screen)) ? 'today' : screen.startsWith('progress/') ? 'progress' : /^(settings|about|review)\b/.test(screen) ? (narrow ? 'today' : 'settings')
    : isHome(screen) ? (screen as Tab) : BOOKS.test(screen) ? 'library' : 'learn';

/**
 * `by`: how the reader came here: over a link, or with a tab. `over`: how many things lie over the screen; each has an entry of its own.
 * `id`: tells apart what they were led to. On the way back it is still the same, and so is the screen.
 */
interface Entry { n: number; by: 'link' | 'tab'; over?: number; id?: number }
const KEY = 'rattil.way', small = typeof matchMedia === 'undefined' ? null : matchMedia('(max-width: 860px)');
export const narrow = () => !!small?.matches;
/** The addresses of all entries up to this one. */
let trail: string[] = ['#/'];
/** Where each tab was left. */
let left: Partial<Record<Tab, string>> = {};
/** For an entry with a page of another tab: where that tab had been left. Whoever goes back has closed the page. */
let before: (string | null)[] = [];
let at: Entry = { n: 0, by: 'link' }, hash = '#/';
/** The entry with which each screen was last shown, and its address. */
const led = new Map<string, number>(), last = new Map<string, string>();
let count = 0;
/** What lies over the screen, the uppermost last. `stays`: when a link leads on from there, it is still as it was on the way back. */
let lids: { close: () => void; stays: boolean }[] = [];
const above = () => at.over ?? 0;
/** On the way through the history, which takes the browser a moment, and what comes after. */
let away = 0, then: (() => void) | null = null, closes = true;
/** A link leads on from a sheet: then one that `stays` is only left, and not closed. */
let leads = false;

const subs = new Set<() => void>(), again = new Set<() => void>();
const watch = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const useHash = () => useSyncExternalStore(watch, () => hash);
/** Another number whenever a link leads a screen to an address. Not when the reader comes back to it, or came to a place on it by themselves. */
export const useLed = (screen: string) => useSyncExternalStore(watch, () => led.get(screen) ?? 0);
/** Whether the reader came to this page from another one, and not with a tab. */
export const useCame = () => useSyncExternalStore(watch, () => at.n > 0 && at.by === 'link');
/** The tab of the page that is open was pressed once more. */
export const onAgain = (f: () => void) => { again.add(f); return () => { again.delete(f); }; };

const tabNow = (address: string) => tabOf(screenOf(address), narrow());
function arrive() {
  trail.length = Math.max(trail.length, at.n + 1);
  trail[at.n] = hash;
  left[tabNow(hash)] = hash;
  led.set(screenOf(hash), at.id ?? 0); last.set(screenOf(hash), hash);
  try { sessionStorage.setItem(KEY, JSON.stringify({ trail, left, before })); } catch { /* then a reload forgets the way */ }
  subs.forEach((f) => f());
}
function put(to: string, e: Entry, fresh: boolean, how: 'link' | 'tab' | 'step') {
  const screen = screenOf(to), tab = tabNow(to), open = lids;
  if (e.n > at.n) {
    trail.length = Math.min(trail.length, e.n);
    before.length = e.n;
    before[e.n] = how === 'link' && tab !== tabNow(hash) ? left[tab] ?? HOME[tab] : null;
  }
  const id = (how === 'tab' && last.get(screen) === to && led.get(screen)) || ++count;
  lids = [];
  at = { ...e, id }; hash = to;
  if (fresh) history.pushState(at, '', to); else history.replaceState(at, '', to);
  open.forEach((x) => { if (!x.stays) x.close(); });
  arrive();
}
function travel(d: number, f: (() => void) | null = null, tab = false) {
  then = f;
  closes = !tab;
  away = window.setTimeout(land, 1200); // there was nowhere to go
  history.go(d);
}
function land() {
  clearTimeout(away);
  away = 0;
  closes = true;
  const f = then;
  then = null;
  f?.();
}

/** Opens an address. `step`: it takes the place of this one. */
export function go(to: string, how: 'link' | 'tab' | 'step' = 'link') {
  if (!to.startsWith('#')) to = `#${to}`;
  if (away) { then = () => go(to, how); return; }
  settle();
  const over = above();
  if (to === hash) { if (over) travel(-over); return; }
  const now = screenOf(hash), next = screenOf(to), step = () => { if (to !== hash) put(to, at, false, how === 'tab' ? 'tab' : 'step'); };
  // Going from one place in the mushaf to another can be undone. Elsewhere, what is chosen within a screen is no new place.
  if (how === 'step' || (next === now && next !== 'mushaf' && next !== 'memory')) return over ? travel(-over, step) : step();
  // The page they came from: that is a way back, and no way on. But who chose another place in the mushaf can return to the one they left.
  if (next !== now && at.n > 0 && screenOf(trail[at.n - 1]) === next) return travel(-over - 1, now === 'index' && how === 'link' ? () => { if (to !== hash) put(to, { n: at.n + 1, by: 'link' }, true, how); } : step, how === 'tab');
  // From tab to tab, nothing piles up.
  if (how === 'tab' && at.by === 'tab' && !over && isHome(now) && !isFocus(next)) return put(to, { n: at.n, by: 'tab' }, false, how);
  if (over > 1) { leads = true; return travel(1 - over, () => { leads = false; go(to, how); }); } // the new place takes the entry of the lowest
  put(to, { n: at.n + 1, by: how }, !over, how);
}
let noted = '', noting = 0;
/**
 * The place on this screen that the reader has come to by themselves has this address, for the way back and for a reload.
 * `soon`: it may take so many milliseconds, unless they go somewhere else before that. A browser does not like to be told too often.
 */
export function note(to: string, soon = 0) {
  noted = to;
  clearTimeout(noting);
  if (soon) noting = window.setTimeout(settle, soon); else settle();
}
function settle() {
  const to = noted;
  if (away) return; // it is written down on the way
  clearTimeout(noting);
  noted = '';
  if (!to || to === hash || screenOf(to) !== screenOf(hash)) return;
  hash = to;
  history.replaceState(at, '', to);
  arrive();
}
/** The arrow in a header. `parent`: where it leads for somebody who came here with a tab, or from outside. */
export function back(parent: string) {
  if (away) return;
  settle();
  const last = at.n > 0 ? screenOf(trail[at.n - 1]) : '';
  if (last && (at.by !== 'tab' || last === screenOf(parent))) travel(-above() - 1);
  else go(parent, 'step');
}
/** A tab opens as it was left. Pressed once more, it leads to its first page, and there to the top. */
export function openTab(tab: Tab) {
  if (away) return;
  settle();
  const now = screenOf(hash), home = screenOf(HOME[tab]);
  if (tabOf(now, narrow()) !== tab) return go(left[tab] ?? HOME[tab], 'tab');
  if (now === home) { again.forEach((f) => f()); return; }
  let k = at.n - 1;
  while (k > 0 && screenOf(trail[k]) !== home && tabOf(screenOf(trail[k]), narrow()) === tab) k--;
  if (k >= 0 && screenOf(trail[k]) === home) travel(k - at.n - above()); else go(HOME[tab], 'step');
}
/** Something lies over the screen now, and “Back” calls `close`. Gives back what to do when it was closed in another way. */
export function cover(close: () => void, stays = false): () => void {
  const lid = { close, stays };
  settle();
  lids.push(lid);
  if (above() < lids.length) { at = { ...at, over: lids.length }; history.pushState(at, ''); }
  // A link in a sheet closes it, and leads on: then the address takes the place of its entry. So wait for that.
  return () => { const k = lids.indexOf(lid); if (k >= 0) { lids.splice(k, 1); setTimeout(() => { if (above() > lids.length && !away) travel(lids.length - above()); }); } };
}

/** Takes over the links of the app, and the way back. */
export function startNav() {
  hash = location.hash || '#/';
  const was = history.state as Entry | null;
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { trail: string[]; left: typeof left; before?: typeof before } | null;
    if (was && typeof was.n === 'number' && kept) { at = was; trail = kept.trail; left = kept.left; before = kept.before ?? []; }
  } catch { /* the way begins here */ }
  count = Date.now(); // entries from before a reload have their numbers
  at = { ...at, id: at.id ?? ++count };
  history.replaceState(at, '');
  history.scrollRestoration = 'manual';
  arrive();
  if (above()) travel(-above()); // what lay over the page is gone after a reload
  window.addEventListener('popstate', (e) => {
    const to = e.state as Entry | null;
    if (noted && screenOf(noted) === screenOf(hash)) { trail[at.n] = noted; left[tabOf(screenOf(noted), narrow())] = noted; }
    noted = '';
    hash = location.hash || '#/';
    if (to && typeof to.n === 'number') {
      if (closes) for (let k = at.n; k > to.n; k--) { const was = before[k], page = trail[k]; if (was && (screenOf(was) !== screenOf(page) || partsOf(was)[0] !== partsOf(page)[0])) left[tabNow(page)] = was; }
      at = to;
      // An entry below keeps the address it had when something was laid over it. The trail knows where the reader went since.
      const kept = trail[at.n];
      if (kept && kept !== hash && screenOf(kept) === screenOf(hash)) { hash = kept; history.replaceState(at, '', kept); }
    } else { at = { n: at.n + 1, by: 'link', id: ++count }; trail.length = Math.min(trail.length, at.n); before.length = at.n; history.replaceState(at, ''); } // typed by hand
    if (above() > lids.length) { const f = then; clearTimeout(away); travel(lids.length - above(), f); return; } // it was closed long ago
    while (lids.length > above()) { const lid = lids.pop()!; if (!leads || !lid.stays) lid.close(); }
    arrive();
    land();
  });
  document.addEventListener('click', (e) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#/"]');
    if (!a) return;
    e.preventDefault();
    const to = a.getAttribute('href')!;
    if (a.dataset.back !== undefined) back(to); else go(to, a.dataset.step !== undefined ? 'step' : 'link');
  });
}
