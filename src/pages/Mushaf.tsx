// The mushaf: the 604 pages of the print, one after another. After “Hide words” they are hidden, and appear as they
// are recited. Under Memorize the same pages are there, always hidden, for what is to be recited from memory. On a phone a tap leaves the page alone on the screen, and a word that is held opens what there is to know about it. With a
// mouse a click on a word opens that beside the page, and a button leaves the page alone.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from 'react';
import { ArrowRight, BookOpen, ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, Ellipsis, Eye, EyeOff, Maximize2, Mic, Minimize2, Pause, Play, SkipBack, SkipForward, SlidersHorizontal } from 'lucide-react';
import { Seg, Switch, useWidth } from '../ui/bits.tsx';
import { Back } from '../ui/bar.tsx';
import { clock, ReciteAlong, type Along } from '../ui/along.tsx';
import { ByHeart, HeartSet, learning, type Hands, type Learnt, type Sight } from '../ui/heart.tsx';
import { at as spotAt, Blank, Leaf } from '../ui/leaf.tsx';
import { signOn, Signs, type Lifted } from '../ui/sign.tsx';
import { ListenSheet } from '../ui/listen.tsx';
import { Help, Look, Prints, Sections } from '../ui/look.tsx';
import { LEFT, Pager, RIGHT, THIRDS, written, type Turning } from '../ui/pager.tsx';
import { useHold } from '../ui/hold.ts';
import { useFit } from '../ui/fit.ts';
import { WordSheet } from '../ui/word.tsx';
import { PlacesBar, useAmong, type Among } from '../ui/kin.tsx';
import { VerseSheet } from '../ui/verse.tsx';
import { useOpen } from '../ui/now.ts';
import { BookmarkChip, BookmarkNews, KhatmahSheet, nameOfK, Ribbon, toKhatmah, useBookmark } from '../ui/khatmah.tsx';
import type { FlowHands, Place } from '../ui/flow.tsx';
import { Verses } from '../ui/verses.tsx';
import { useAwake } from '../ui/recital.ts';
import { toHeart, toHidden, toPage, toRoot, toVerse } from '../lib/to.ts';
import { cover, narrow, note, useCame, useLed } from '../lib/nav.ts';
import { immersed } from '../lib/native.ts';
import { numbered, verseIn, wordIn } from '../lib/arabic/kin.ts';
import { PAGES, WIDE } from '../lib/print.ts';
import { firstOf, juzOf, lastOf, nameOf, pageOf, place, ref, startOf, useTranslation, VERSES } from '../lib/quran.ts';
import { pageAt, readTo, useKhatmahs } from '../lib/khatmah.ts';
import { lastRead, pause, play, resume, stop, useReader } from '../lib/audio.ts';
import { reciterOf } from '../lib/reciters.ts';
import { getSettings, save, useSettings } from '../lib/store.ts';

const HELD = 'rattil.held';
/** So far below the bar a verse begins that somebody went to. */
const BELOW = 6;
/** What is open beside the page, or over it. `x`: where on the page that is. */
type Card = { is: 'word'; verse: number; w: number; x: number } | { is: 'verse'; verse: number; x: number } | { is: 'look' | 'ears' | 'list' | 'khatmah' };

/** `page`: the page its address means, 0 for the one that was read last. `verse`: the verse it means, or −1. `hidden`: the words are, from that verse on. `recall`: this is the page under Memorize. `khatmah`: the one that is read, whose bookmark goes on with the pages. `among`: all places of a root are lit, and the reader goes from one to the other. */
export function Mushaf({ page: asked, verse: sought, hidden = false, recall = false, khatmah = 0, among }: { page: number; verse: number; hidden?: boolean; recall?: boolean; khatmah?: number; among?: Among }) {
  const s = useSettings(), player = useReader(), came = useCame(), led = useLed(among ? 'places' : recall ? 'memory' : 'mushaf'), tr = useTranslation(s.translation), wide = useWidth() > 860;
  const [page, setPage] = useState(() => asked || pageOf(getSettings().readAt));
  /** By heart: which time that is, or 0. What was recited belongs to the way that led here. */
  const [heart, setHeart] = useState(hidden ? 1 : 0), times = useRef(1), learnt = useRef(new Map<number, Learnt>()), [sight, setSight] = useState<Sight | null>(null);
  const box = useRef<HTMLDivElement>(null), { fit, two, top, bottom, side, w: width, right } = useFit(box, heart);
  /** Without the bars. `lid`: the words were hidden with the switch, and “Back” on a phone shows them again. */
  const [bare, setBare] = useState(false), [lid, setLid] = useState(false);
  /** The printed pages, or all verses one below the other, without pages. What is recited by heart is recited from the page, and places are shown on it. */
  const flow = s.flow === 'verse' && !heart && !among, print = !flow;
  const [card, setCard] = useState<Card | null>(null), [repeat, setRepeat] = useState(1), [hint, setHint] = useState(() => !localStorage.getItem(HELD) && matchMedia('(hover: none)').matches);
  /** They recite along, and nothing is marked. `came_of`: what they said the last time, until something else is done. */
  const [along, setAlong] = useState(false), [cameOf, setCameOf] = useState<Along | null>(null);
  /** What was looked for in the list of words to go over. */
  const [sent, setSent] = useState(-1);

  // A link or “Back” leads to another place. The address that follows the pages as they are turned does not.
  const [seen, setSeen] = useState(led), leaves = useRef<[number, number]>(null);
  const mind = learnt.current.get(led) ?? learning(sought >= 0 ? sought : firstOf(page));
  if (led !== seen) {
    const to = asked || pageOf(getSettings().readAt);
    setSeen(led); setCard(null); setLid(false); setSent(-1); setAlong(false); setCameOf(null);
    if (to !== page) { if (!among) leaves.current = [page, to]; setPage(to); }
    if (hidden) setHeart(++times.current); else if (heart) setHeart(0);
  }
  useEffect(() => { // the list has a link to the place that was left
    const x = leaves.current;
    leaves.current = null;
    if (x && Math.abs(x[0] - x[1]) > 1) save({ places: [x[0], ...getSettings().places.filter((p) => x.every((y) => Math.abs(p - y) > 1))].slice(0, 3) });
  }, [page]);
  const spread = two && print, many = spread ? PAGES / 2 : PAGES, slot = spread ? (page - 1) >> 1 : page - 1;
  const from = spread ? 2 * slot + 1 : page, to = spread ? from + 1 : page, first = firstOf(from), shows = useCallback((p: number) => p >= from && p <= to, [from, to]);
  const turnTo = useCallback((k: number) => {
    setHint(false); setCameOf(null); setPage(spread ? 2 * k + 1 : k + 1);
    setCard((c) => (c?.is === 'word' || c?.is === 'verse' ? null : c)); // that was about something on this page
  }, [spread]);
  const turning = useRef<Turning>({ quick: false, busy: false });
  /** Without pages: which verses are in view, and where the reader was, for each way that led here. */
  const [span, setSpan] = useState<[number, number]>([0, 0]), verses = useRef<FlowHands>(null), stops = useRef(new Map<number, Place>());
  const moved = useCallback((a: number, b: number, at: Place) => {
    const m = stops.current;
    m.delete(led); m.set(led, at); if (m.size > 30) m.delete(m.keys().next().value!);
    setSpan((o) => (o[0] === a && o[1] === b ? o : [a, b])); setPage(pageOf(a));
  }, [led]);
  /** Where the verses begin: at the place that was left, as long as its page is still open. Or else at the verse that was asked for, or the first of the page. */
  const begins = (): Place => { const was = stops.current.get(led); return was && shows(pageOf(was.i)) ? was : { i: sought >= 0 && shows(pageOf(sought)) ? sought : first, off: BELOW }; };
  const led_ = useRef(led);
  useLayoutEffect(() => { if (led_.current !== led && flow) verses.current?.show(begins()); led_.current = led; }, [led]); // eslint-disable-line react-hooks/exhaustive-deps
  const places = useAmong(among, sought, led, first, lastOf(to)), lights = places?.here.map((x) => `${verseIn(x)}/${wordIn(x)}`).join(' ') ?? '', light = places?.shown ? `${places.verse}/${places.word}` : '';
  const top_ = flow && shows(pageOf(span[0])) ? span[0] : first;
  /** Leads to a verse. */
  const goTo = (v: number, gently = false) => { if (flow) verses.current?.show({ i: v, off: BELOW }, gently); else setPage(pageOf(v)); };
  const khatmahs = useKhatmahs(), mine = khatmahs.find((k) => k.id === khatmah), reads = mine?.id ?? 0, mark = useBookmark(mine, from, to, !!heart);
  /** Where the reader is, as an address. In a khatmah that is one of its pages. */
  const pageTo = useCallback((p: number) => (reads ? toKhatmah(reads, p) : toPage(p)), [reads]), verseTo = useCallback((v: number) => (reads ? toKhatmah(reads, pageOf(v)) : toVerse(v)), [reads]), spotTo = places?.address;
  const turn = (by: number) => { if (flow) { goTo(Math.max(0, Math.min(VERSES - 1, span[0] + by)), true); return; } const k = slot + by; if (k >= 0 && k < many) turnTo(k); };

  // --- by heart
  const hands = useRef<Hands>(null);
  const keep = useCallback((x: Learnt) => { const m = learnt.current; m.delete(led); m.set(led, x); if (m.size > 8) m.delete(m.keys().next().value!); }, [led]);
  const hide = (v: number) => { setAlong(false); setCameOf(null); if (heart) hands.current?.hideFrom(v); else { keep(learning(v)); setLid(true); setHeart(++times.current); } };
  const toggle = () => {
    setCard(null); setHint(false); setSent(-1); setAlong(false); setCameOf(null);
    if (heart) { setHeart(0); return; }
    if (player.on || player.paused) stop();
    const m = learnt.current.get(led);
    if (m?.done.said.size && m.done.next.v < VERSES && shows(pageOf(m.done.next.v))) { setLid(true); setHeart(++times.current); } else hide(first);
  };
  useEffect(() => (heart && lid && narrow() ? cover(() => setHeart(0), true) : undefined), [!!heart && lid]); // eslint-disable-line react-hooks/exhaustive-deps
  const pages = useRef<HTMLDivElement>(null), signs = useRef<(x: Lifted) => void>(null);

  // Where the reader is by now.
  useEffect(() => {
    if (heart) { const { start } = learnt.current.get(led) ?? mind; note((recall ? toHeart : toHidden)(shows(pageOf(start)) ? start : first), 350); return; }
    if (spotTo) { note(spotTo, 350); return; } // this is not where somebody reads
    if (flow) { if (!shows(pageOf(top_))) return; if (heard < 0) note(verseTo(top_), 350); const id = setTimeout(() => save({ readAt: top_ }), 350); return () => clearTimeout(id); }
    const there = sought >= 0 && shows(pageOf(sought)) && !hidden;
    if (!there) note(pageTo(page), 350);
    const id = setTimeout(() => { if (there) save({ readAt: sought }); else if (pageOf(getSettings().readAt) !== page) save({ readAt: firstOf(page) }); }, 350);
    return () => clearTimeout(id);
  }, [page, sought, hidden, heart, led, shows, first, s.edition, pageTo, flow, top_, spotTo]); // eslint-disable-line react-hooks/exhaustive-deps

  useOpen(first, lastOf(to), !!heart);

  // --- the bars
  useEffect(() => (bare ? cover(() => setBare(false)) : undefined), [bare]);
  useLayoutEffect(() => { const r = document.documentElement; r.toggleAttribute('data-bare', bare); immersed?.(bare); return () => { r.removeAttribute('data-bare'); immersed?.(false); }; }, [bare]);
  useLayoutEffect(() => { document.documentElement.toggleAttribute('data-veiled', !!heart); return () => document.documentElement.removeAttribute('data-veiled'); }, [!!heart]);
  const past = hint ? () => setHint(false) : undefined;

  // --- what is open. Beside the page, it leaves room for the page that it is about.
  // Some of what was open can be gone by itself: then there is nothing to make room for.
  if ((card?.is === 'list' && !heart) || (card?.is === 'khatmah' && !mine)) setCard(null);
  const beside = wide && !!card, pane = Math.round(Math.min(440, Math.max(340, width * 0.36))) + right;
  const L = bare ? 0 : side, R = width - pane, one = (WIDE * fit.f + 2 * fit.pad) * (bare ? 1 : fit.s), n = spread ? 2 : 1, free = R - L - 24, crowded = beside && print && n * one > free;
  const shift = (() => {
    if (!beside || !print) return 0;
    const mid = width / 2 + (bare ? 0 : fit.dx);
    if (!crowded) return (L + R) / 2 - mid;
    const p = 'verse' in card ? pageOf(card.verse) : from, c = spread ? mid + (p === from ? one / 2 : -one / 2) : mid;
    return one <= free ? (L + R) / 2 - c : Math.max(R - 12 - c - one / 2, Math.min(L + 12 - c + one / 2, (L + R) / 2 - ('x' in card ? card.x : c + one / 2)));
  })();
  // The page in view is drawn in its new size at once, and only moved from the old one to it.
  const was = useRef({ bare, shift });
  useLayoutEffect(() => {
    const { bare: before, shift: aside } = was.current, { dx, dy, s } = fit;
    was.current = { bare, shift };
    if (before === bare || fit.tall || !print || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const from = bare ? `translate(${dx}px, ${dy}px) scale(${s})` : `scale(${1 / s}) translate(${-dx}px, ${-dy}px)`;
    for (const e of pages.current?.querySelectorAll('.pane[data-now] .shifts') ?? []) e.animate({ transform: [`translateX(${aside}px) ${from}`, `translateX(${shift}px)`] }, { duration: 380, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  }, [bare, shift]); // eslint-disable-line react-hooks/exhaustive-deps
  /** The arrows stand halfway down. Where a page has its sign there, and there is no room for both beside each other, the arrow gives way. */
  const giveWay = (p: number) => {
    const sign = bare || fit.tall || !print ? null : signOn(p), size = fit.sign * fit.s, half = size * 0.7 + 30;
    if (!sign || (R - L - n * one) / 2 > size + 66) return 0;
    const off = fit.dy + ((fit.head - fit.foot) / 2 + (sign.line - 7) * fit.line * fit.f) * fit.s;
    return Math.abs(off) >= half ? 0 : Math.round(off <= 0 ? off + half : off - half);
  };
  const show = (c: Card | null) => setCard(c);
  const close = () => show(null);
  /** Opens what there is about a word, or a verse. */
  const open = (el: HTMLElement | null | undefined) => {
    if (!el?.dataset.v) return false;
    const b = el.getBoundingClientRect(), x = b.left + b.width / 2 - shift, v = +el.dataset.v, w = el.dataset.w;
    if (flow) verses.current?.hold(v); // the lines are set anew beside the card, and this verse stays where it is
    setCard(w === undefined ? { is: 'verse', verse: v, x } : { is: 'word', verse: v, w: +w, x });
    if (w !== undefined) { setHint(false); localStorage.setItem(HELD, '1'); }
    return true;
  };
  const picked = card?.is === 'word' ? `${card.verse}/${card.w}` : '', pickedOn = card?.is === 'word' ? pageOf(card.verse) : 0;

  // --- a tap, a click, or a finger that is held
  const mouse = useRef(true), tabbed = useRef(false);
  /** The word or the number of a verse at a place on the page. */
  const spot = (t: HTMLElement, x: number, y: number) => t.closest<HTMLElement>('.vw, .mark[data-v]') ?? (t.closest('.leaf') ? spotAt(t.closest('.leaf')!, x, y) : null);
  const press = (e: MouseEvent) => {
    const t = e.target as HTMLElement, el = spot(t, e.clientX, e.clientY);
    if (el?.classList.contains('mark') && (mouse.current || t.closest('.mark'))) { open(el); return; }
    if (t.closest('button, a') || String(getSelection() ?? '')) return;
    const word = el?.dataset.w === undefined ? null : el;
    if (heart) { if (word && !hands.current?.press(+word.dataset.v!, +word.dataset.w!)) open(word); return; }
    if (!mouse.current) { setBare(!bare); setHint(false); return; }
    if (word) open(word); else if (card && 'verse' in card) close();
  };
  useHold(pages, (t, x, y) => { const el = spot(t, x, y); return !(heart && (sight?.busy || el?.classList.contains('hide'))) && open(el); });

  // --- listening
  const heard = player.on || player.paused ? player.verse : -1, here = heard >= 0 && (flow ? heard >= span[0] && heard <= span[1] + 1 : shows(pageOf(heard))), at = here ? heard : flow ? top_ : heart && shows(pageOf(mind.start)) ? mind.start : places?.shown ? places.verse : !heart && sought >= 0 && shows(pageOf(sought)) ? sought : first;
  useAwake(player.on);
  const start = useCallback((v: number) => { const p = place(v); void play({ reciter: s.reciter, verse: v, rate: s.rate, until: among ? v : startOf[p.s - 1] + p.surah.ayahs - 1, repeat, reading: true }); }, [s.reciter, s.rate, repeat, !!among]); // eslint-disable-line react-hooks/exhaustive-deps
  /** What the bar at the foot is about: the verse that is recited, even while the reader looks at another page. */
  const away = player.on && !here, bar = away ? heard : at;
  const sound = () => { if (player.on) pause(); else if (player.paused && here) void resume(); else start(at); };
  const step = (by: number) => { const p = place(bar), v = Math.max(startOf[p.s - 1], Math.min(startOf[p.s - 1] + p.surah.ayahs - 1, bar + by)); if (heard >= 0) start(v); else { note(verseTo(v)); goTo(v, true); } };
  /** To another place of the same root. If this one was recited, that one is too. */
  const hopTo = (x: number | null) => { if (x === null) return; places!.put(x); setPage(pageOf(verseIn(x))); setCard(null); if (player.on) start(verseIn(x)); else if (player.paused) stop(); };
  // The page turns with the reciter, unless the reader has gone elsewhere in the meantime.
  const last = useRef(0);
  useEffect(() => {
    if (heart) return;
    if (flow) { if (here) note(verseTo(heard), 350); last.current = heard < 0 ? 0 : pageOf(heard); return; } // there the view goes along with the words
    if (heard < 0) {
      const v = last.current && shows(last.current) ? lastRead() : -1; // it may have gone on for a while in another tab
      last.current = 0;
      if (v >= 0) { note(verseTo(v)); if (!shows(pageOf(v))) setPage(pageOf(v)); }
      return;
    }
    if (here) note(verseTo(heard), 350);
    const p = pageOf(heard);
    if (p !== last.current && (!last.current || shows(last.current)) && !shows(p)) setPage(p);
    last.current = p;
  }, [heard, here, shows, heart, verseTo, flow]);

  // --- reciting along
  const told = useRef({ span, flow, goTo });
  told.current = { span, flow, goTo };
  const recites = useCallback((v: number) => { const { span, flow, goTo } = told.current; if (flow && (v < span[0] || v >= span[1])) goTo(v, true); }, []);
  const reaches = useCallback((p: number) => { if (!told.current.flow) setPage(p); }, []);
  useEffect(() => { if (!cameOf) return; const id = setTimeout(() => setCameOf(null), 9000); return () => clearTimeout(id); }, [cameOf]);
  const recite = () => { setCard(null); setHint(false); setCameOf(null); setAlong(true); };

  // --- what is taller than the screen moves with the word, and to the verse that was looked for
  const tall = fit.tall || !print, veiled = heart ? sight : null, eye = veiled ? veiled.eye : here && player.word >= 0 ? `${heard}/${player.word}` : '';
  const find = useCallback((what: string, smooth: boolean, named = false) => {
    const el = pages.current?.querySelector<HTMLElement>(what), scroll = el?.closest<HTMLElement>('.pane');
    if (!el || !scroll) return;
    const at = el.getBoundingClientRect(), b = scroll.getBoundingClientRect();
    // The first verse comes with the name of its surah above it.
    const r = (named && [...scroll.querySelectorAll('.heading')].map((h) => h.getBoundingClientRect()).filter((h) => h.top < at.top).pop()) || at;
    if (smooth && r.top > b.top + top + 8 && r.bottom < b.bottom - bottom - 8) return;
    scroll.scrollTo({ top: scroll.scrollTop + r.top - b.top - (smooth ? b.height * 0.3 : top + 14), behavior: smooth ? 'smooth' : 'instant' });
  }, [top, bottom]);
  // While it goes on to a verse that is not in view yet, the view follows. Whoever has moved on meanwhile is left where they are.
  useEffect(() => { if (tall && eye) { const [v, w] = eye.split('/'); find(`[data-now] .vw[data-v="${v}"][data-w="${w}"]`, true); } }, [tall, eye, find, page]);
  // That verse stays in its place while its page is still being loaded, until the reader moves it. Who comes back finds the page as it was left.
  const showing = useRef(find), lightAt = useRef({ led, light }), shown = useRef(''), mode = `${print} ${width}`;
  showing.current = find;
  /** How far down the reader was, for each way that led here. */
  const depths = useRef(new Map<number, { page: number; mode: string; top: number }>()), view = useRef({ seen, page, mode });
  view.current = { seen, page, mode };
  useEffect(() => {
    if (!print) return;
    const el = pages.current!, f = (e: Event) => {
      const pane = e.target as HTMLElement, { seen, page, mode } = view.current, m = depths.current;
      if (pane.dataset.now === undefined) return;
      m.delete(seen); m.set(seen, { page, mode, top: pane.scrollTop });
      if (m.size > 30) m.delete(m.keys().next().value!);
    };
    el.addEventListener('scroll', f, { capture: true, passive: true });
    return () => el.removeEventListener('scroll', f, { capture: true });
  }, [print]);
  useLayoutEffect(() => {
    const key = `${seen} ${print} ${tall}`, was = depths.current.get(seen), back = was?.page === page && was.mode === mode ? was.top : -1;
    if (!tall || !print || shown.current === key) return;
    shown.current = key;
    const pane = back < 0 && sought < 0 ? null : pages.current!.querySelector<HTMLElement>(back < 0 ? `.pane[data-k="${pageOf(sought) - 1}"]` : '.pane[data-now]');
    if (!pane) return;
    const put = back < 0 ? () => { showing.current(`.pane[data-k="${pageOf(sought) - 1}"] .vw[data-v="${sought}"]${among ? `[data-w="${among.w}"]` : ''}`, false, place(sought).a === 1); } : () => { pane.scrollTop = back; };
    put();
    const size = new ResizeObserver(put), more = new MutationObserver(() => { for (const x of pane.children) size.observe(x); put(); });
    size.observe(pane);
    for (const x of pane.children) size.observe(x);
    more.observe(pane, { childList: true, subtree: true });
    let held = true;
    const hands = ['pointerdown', 'wheel', 'keydown'], end = () => { held = false; size.disconnect(); more.disconnect(); clearTimeout(id); for (const e of hands) removeEventListener(e, end, true); }, id = setTimeout(end, 5000);
    for (const e of hands) addEventListener(e, end, { capture: true, passive: true });
    return () => { if (held) shown.current = ''; end(); };
  }, [seen, print, tall]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { // from place to place on such a page
    const was = lightAt.current;
    lightAt.current = { led, light };
    if (tall && light && was.led === led && was.light !== light) { const [v, w] = light.split('/'); find(`[data-now] .vw[data-v="${v}"][data-w="${w}"]`, true); }
  }, [tall, light, led, find]);

  // --- keys
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    const t = e.target as HTMLElement;
    if (e.key === 'Tab') tabbed.current = true;
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog:modal') || t.closest('input, select, textarea')) return;
    const scroll = pages.current?.querySelector<HTMLElement>('[data-now]'), on = t.closest('.pane') && t.matches('.vw, .mark') ? t : null, inCard = !!t.closest('dialog'), by = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0;
    /** Moves what is taller than the screen, and says whether it could. */
    const roll = (by: number) => { if (!scroll || (by > 0 ? scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 2 : scroll.scrollTop <= 0)) return false; scroll.scrollBy({ top: by, behavior: 'smooth' }); return true; };
    const far = innerHeight * 0.8, free = !inCard && !t.closest('button, a');
    if (by && on && tabbed.current) { const all = [...scroll!.querySelectorAll<HTMLElement>('.vw')], next = all[all.indexOf(on) + by]; if (next) { next.tabIndex = 0; next.focus({ preventScroll: true }); } } // whoever came to a word with Tab goes on from word to word
    else if (by) { if (!e.repeat) turn(by); else if (!turning.current.busy) { turning.current.quick = true; turn(by); } } // held down, the pages fly by
    else if (on && (e.key === 'Enter' || e.key === ' ')) { if (!heart || on.dataset.w === undefined || !hands.current?.press(+on.dataset.v!, +on.dataset.w)) open(on); }
    else if (e.key === 'Escape' && bare) setBare(false);
    else if (inCard) return;
    else if (e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey && free)) { if (!roll(far)) turn(1); }
    else if (e.key === 'PageUp' || (e.key === ' ' && e.shiftKey && free)) { if (!roll(-far)) turn(-1); }
    else if (e.key === 'ArrowDown') roll(90);
    else if (e.key === 'ArrowUp') roll(-90);
    else return;
    e.preventDefault();
  };
  useEffect(() => { // the printed page is not a text to be selected
    const f = (e: Event) => { if (print && !(e.target instanceof Element && e.target.closest('input, textarea, dialog'))) e.preventDefault(); };
    document.addEventListener('selectstart', f);
    return () => document.removeEventListener('selectstart', f);
  }, [print]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => keys.current(e), down = (e: PointerEvent) => { mouse.current = e.pointerType === 'mouse'; tabbed.current = false; };
    document.addEventListener('keydown', f); document.addEventListener('pointerdown', down, true);
    return () => { document.removeEventListener('keydown', f); document.removeEventListener('pointerdown', down, true); };
  }, []);

  const found = sent >= 0 ? sent : !heart && !among && heard < 0 ? sought : -1;
  const lit = veiled ? veiled.v : here ? heard : -1, litWord = veiled ? veiled.w : here ? player.word : -1, beat = veiled?.beat ?? 0, veil = veiled?.veil;
  /** The bookmarks, by the page on which they are. */
  const ribbons = useMemo(() => {
    const m = new Map<number, ReactNode>();
    for (const k of khatmahs) if (!k.done) { const p = pageAt(k); if (!m.has(p) || k.id === khatmah) m.set(p, <a className={`hangs${k.id === khatmah ? ' on' : ''}`} href={toKhatmah(k.id)} aria-label={`Bookmark of ${nameOfK(k)}`}><Ribbon /></a>); }
    return m;
  }, [khatmahs.map((k) => `${k.id}${k.name}${k.at}${k.done}`).join(), khatmah, s.edition]); // eslint-disable-line react-hooks/exhaustive-deps
  const draw = useCallback((k: number, on_: number) => {
    const on = (p: number) => { const mine = lit >= 0 && pageOf(lit) === p; return { verse: mine ? lit : -1, word: mine ? litWord : -1, beat: mine ? beat : 0, picked: pickedOn === p ? picked : '', lights: lights && lights.split(' ').filter((x) => pageOf(parseInt(x)) === p).join(' '), light }; };
    const leaf = (p: number, side: number) => !written(on_, side) ? <Blank key={-p} /> : <Leaf key={p} upto={(written(on_, side) * 15) / THIRDS} ribbons={ribbons.get(p)} page={p} way={s.way} {...on(p)} found={found >= 0 && pageOf(found) === p ? found : -1} veil={veil} signed={tall} />;
    // Each page lies in a box that can be cut off along a fold, whichever way that runs.
    const lies = (p: number, is: number, side?: string) => <div className="cut" data-side={side}><div className="lies"><div className="shifts"><div className="spread">{leaf(p, is)}</div></div></div></div>;
    return spread ? <>{lies(2 * k + 1, RIGHT, 'right')}{lies(2 * k + 2, LEFT, 'left')}</> : lies(k + 1, RIGHT);
  }, [spread, s.way, s.edition, lit, litWord, beat, picked, pickedOn, lights, light, found, veil, ribbons, tall]); // eslint-disable-line react-hooks/exhaustive-deps

  const layout = <Seg label="Layout" value={s.flow} onChange={(flow) => save({ flow })} options={[{ id: 'page', name: 'Page' }, { id: 'verse', name: 'Verses' }]} />;
  const numbers = spread ? `${from}–${to}` : page, off = heart > 0 || undefined;
  return (
    <div ref={box} className={`book ${print ? 'paged' : 'listed'}${heart ? ' heart' : ''}${along ? ' along' : ''}${sight?.busy && heart ? ' live' : ''}${bare ? ' bare' : ''}${tall ? ' tall' : ''}${crowded ? ' crowded' : ''}`} style={{ '--f': `${fit.f}px`, '--lh': fit.line, '--pad': `${fit.pad}px`, '--span': `${(n * (WIDE * fit.f + 2 * fit.pad)).toFixed(2)}px`, '--sign': `${fit.sign.toFixed(2)}px`, '--out': `${fit.out.toFixed(2)}px`, '--s': fit.s, '--dx': `${fit.dx}px`, '--dy': `${fit.dy}px`, '--over': `${top}px`, '--under': `${bottom}px`, '--card': `${pane}px`, '--pane': beside ? `${pane}px` : '0px', '--shift': `${tall ? 0 : shift.toFixed(1)}px` } as CSSProperties}>
      <h1 className="sr">Mushaf</h1>
      <div className="clear" aria-hidden="true" />
      <div ref={pages} className="pages" style={{ transform: tall && shift ? `translateX(${shift.toFixed(1)}px)` : undefined }} onClick={press} onTouchMove={past} onWheel={past}>{flow ? <Verses start={begins()} over={top} under={bottom + 30} onMove={moved} hands={verses} way={s.way} verse={heard} word={player.word} picked={picked} tr={s.showTranslation ? tr : null} onPlay={start} />
        : <><Pager count={many} at={slot} two={spread} onAt={turnTo} onDrag={past} onLift={(x) => signs.current?.(x)} draw={draw} paper={!fit.tall} whole={bare} label={`Page ${numbers} of ${PAGES}`} turning={turning} />{!tall && <Signs at={slot} two={spread} count={many} hands={signs} />}</>}</div>
      <header className="bar" inert={bare}>
        {among ? <Back to={toRoot(among.key, among.n)} /> : recall ? <Back to="#/hifz" /> : came && <Back to="#/" />}
        {among ? <span className="to-list"><span className="where"><b>{nameOf(at)}</b><span className="small muted num">Page {numbers}, juz {juzOf(first)}</span></span></span> : <a className="btn quiet to-list" href={recall ? `#/hifz/${place(at).s}` : '#/mushaf/index'}><span className="where"><b>{nameOf(at)}</b><span className="small muted num">Page {numbers}, juz {juzOf(first)}</span></span><ChevronDown /></a>}
        <span className="grow" />
        {wide && !recall && !among && <span className="now-and-then layout">{layout}</span>}
        {among ? <a className="btn quiet hides" href={toVerse(at)}><BookOpen /><span>Read from here</span></a> : mine ? <BookmarkChip k={mine} away={mark.away} open={card?.is === 'khatmah'} onClick={() => show(card?.is === 'khatmah' ? null : { is: 'khatmah' })} />
          : !recall && <button className="btn quiet hides" onClick={toggle}>{heart ? <Eye /> : <EyeOff />}<span>{heart ? 'Show words' : 'Hide words'}</span></button>}
        <button className="btn quiet slim-s now-and-then" onClick={() => show({ is: 'look' })} aria-label={wide ? 'Display' : 'More'}>{wide ? <><SlidersHorizontal /><span>Display</span></> : <Ellipsis />}</button>
        {wide && <button className="btn quiet slim-s now-and-then reads" onClick={() => setBare(true)} inert={off} aria-label="Reading view"><Maximize2 /><span>Reading view</span></button>}
      </header>
      {wide && bare && <button className="btn icon leave" onClick={() => setBare(false)} aria-label="Leave the reading view" title="Leave the reading view (Esc)"><Minimize2 /></button>}
      <button className="btn icon flip next" style={spread ? { marginTop: giveWay(to) } : undefined} onClick={() => turn(1)} disabled={slot >= many - 1} aria-label="Next page"><ChevronLeft /></button>
      <button className="btn icon flip prev" style={{ marginTop: giveWay(from) }} onClick={() => turn(-1)} disabled={!slot} aria-label="Page before"><ChevronRight /></button>
      {heart ? <ByHeart key={heart} recall={recall} kept={mind} onKeep={keep} from={from} to={to} onSight={setSight} onPage={setPage} onFind={(v) => { setSent(-1); requestAnimationFrame(() => setSent(v)); if (!wide) setCard(null); }} list={card?.is === 'list'} onList={(on) => show(on ? { is: 'list' } : null)} hands={hands} /> : along ? <ReciteAlong v={at} shows={shows} onPage={reaches} onVerse={recites} onEnd={(x) => { setAlong(false); setCameOf(x); }} /> : places ? (
        <div className="foot" inert={bare}>{places.kin && <PlacesBar kin={places.kin} n={places.n} count={places.spots.length} at={places.nth} ref_={ref(places.verse)} away={places.shown ? 0 : pageOf(places.verse)} loading={player.loading} on={player.on} onPlay={sound} onHop={(by) => hopTo(places.hop(by))} ends={[places.hop(-1) === null, places.hop(1) === null]} onBack={() => hopTo(numbered(places.verse, places.word))} />}</div>
      ) : (
        <div className="foot" inert={bare}>
          <div className="toast">{cameOf ? <a className="hint came-of num" role="status" href="#/progress/journal">{cameOf.verses} {cameOf.verses === 1 ? 'verse' : 'verses'}, {clock(cameOf.seconds)}<b>Look at it</b><ArrowRight /></a> : mine && mark.news ? <BookmarkNews k={mine} b={mark} page={from} onGo={(p) => goTo(firstOf(p))} /> : hint && <p className="hint" role="status">Tap to read. Hold a word to look it up.</p>}</div>
          <div className="player">
            <button className="btn icon quiet" onClick={() => step(-1)} aria-label="Verse before"><SkipBack /></button>
            <button className={`btn icon main${player.loading ? ' wait' : ''}`} onClick={sound} aria-label={player.on ? 'Pause' : `Listen from ${ref(at)}`}>{player.on ? <Pause /> : <Play />}</button>
            <button className="btn icon quiet" onClick={() => step(1)} aria-label="Verse after"><SkipForward /></button>
            <button className="btn icon quiet" onClick={recite} aria-label="Recite along, nothing is marked" title="Recite along"><Mic /></button>
            {away ? <button className="meta" onClick={() => goTo(heard)}><span><b><i>{nameOf(heard)}</i> {ref(heard)}</b><span className="small">{flow ? 'Back to it' : `Back to page ${pageOf(heard)}`}</span></span></button>
              : <button className="meta" onClick={() => show({ is: 'ears' })} aria-label={`${player.error ? 'Not available' : `${nameOf(at)} ${ref(at)}`} ${player.error || reciterOf(s.reciter).name}, reciter, speed and repeat`}><span><b>{player.error ? 'Not available' : <><i>{nameOf(at)}</i> {ref(at)}</>}</b> <span className="small">{player.error || reciterOf(s.reciter).name}</span></span><ChevronsUpDown /></button>}
          </div>
        </div>
      )}

      <WordSheet beside at={card?.is === 'word' ? card : null} onWrong={veiled && !veiled.busy && card?.is === 'word' && veiled.veil(card.verse, card.w) === 's' ? () => { hands.current?.wrong(card.verse, card.w); close(); } : undefined} onClose={close} onVerse={(v) => setCard((c) => ({ is: 'verse', verse: v, x: c && 'x' in c ? c.x : 0 }))} />
      <VerseSheet beside v={card?.is === 'verse' ? card.verse : null} onClose={close} onPlay={heart ? (v) => hands.current?.hear(v) : start} onHeart={among ? undefined : (v) => { close(); hide(v); }} onRead={mine && !mine.done ? (v) => { readTo(mine.id, v + 1, 'moved'); close(); } : undefined} hidden={!!heart} tr={tr} />
      {mine && <KhatmahSheet beside k={mine} open={card?.is === 'khatmah'} onClose={close} page={from} away={mark.away} onGo={(p) => { if (!wide) close(); goTo(firstOf(p)); }} onMove={() => { mark.move(); if (!wide) close(); }} />}
      <Look beside open={card?.is === 'look'} print={print} onClose={close}>
        {heart ? <HeartSet recall={recall} /> : !wide && <div className="set"><h3>Reading view</h3><Switch on={bare} onChange={() => { close(); setBare(true); }} label="Reading view" /></div>}
        {!wide && !recall && !among && layout}
        <Sections />
        {print ? <Prints /> : !heart && <Help />}
      </Look>
      <ListenSheet beside open={card?.is === 'ears'} onClose={close} surah={place(at).s} repeat={repeat} onRepeat={setRepeat} />
    </div>
  );
}
