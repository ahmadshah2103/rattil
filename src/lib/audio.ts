// Plays reciters (streamed from EveryAyah; `kept.ts` says what stays on this device) and the user's own recordings.
import { useSyncExternalStore } from 'react';
import { place, wordsOf } from './quran.ts';
import { audioUrl, reciterOf, timings } from './reciters.ts';
import { trace, type Seg, type Span, type Trace } from './trace.ts';
import { fileOf, isNear } from './native.ts';
import { cut, pcmFile, wavOf } from './clip.ts';
import { voiced } from './voiced.ts';
import { soundFor } from './session.ts';
import { getSettings } from './store.ts';
import { exposed } from './hifz.ts';
import { jot } from './journal.ts';

// --- what is played
/** Seconds of silence ahead of the voice in what is played. */
const LEAD = 0.12;
/** Verses of up to this many seconds are written out in samples; longer ones are played as they are. */
const WHOLE = 75;
/** Seconds in which words swell and die away that were cut out of a recitation. */
const RISE = 0.008, FALL = 0.03;
/** Recordings that take longer to fetch than this, in kilobytes, are played while they come. */
const HEAVY = 1600;
/** `base`: where in the recording the beginning of `src` is. `seek`: it has to be started here instead, in seconds of the recording. */
interface Piece { src: string; base: number; seek?: number }
const pieces = new Map<string, Promise<Piece>>();
/** It is played while it comes. `long`: how many seconds the recording has, about, and `kbps`: how much it weighs. */
const isFar = async (url: string, long: number, kbps: number) => (long * kbps) / 8 > HEAVY && !(await isNear(url));
/** What to play for a stretch of a recording. */
function pieceOf(url: string, t0: number, t1: number, long: number, kbps: number): Promise<Piece> {
  const key = `${url} ${t0} ${t1}`;
  let p = pieces.get(key);
  if (!p) {
    p = (async (): Promise<Piece> => {
      const all = !t0 && t1 === Infinity;
      if (await isFar(url, long, kbps)) return { src: url, base: 0, seek: all ? undefined : t0 };
      const file = await fileOf(url);
      if (all && long > WHOLE) return { src: URL.createObjectURL(new Blob([file], { type: 'audio/mpeg' })), base: 0 };
      const c = await cut(file, t0, t1);
      return { src: URL.createObjectURL(wavOf(c, LEAD, t0 ? RISE : 0, t1 < Infinity ? FALL : 0)), base: c.t0 - LEAD };
    })();
    p.catch(() => pieces.delete(key));
  }
  pieces.delete(key); pieces.set(key, p); // the ones used last are at the end
  if (pieces.size > 5) { const [old, was] = pieces.entries().next().value!; pieces.delete(old); void was.then((x) => { if (x.src.startsWith('blob:') && x.src !== el.src) URL.revokeObjectURL(x.src); }, () => {}); }
  return p;
}

// --- the player
/**
 * `own`: a recording of the user is played, not a reciter. `paused`: it can go on from there. `reading`: it was begun in the mushaf, and
 * goes on when the reader opens another tab. `voice`: which recording of the teacher is heard (voice.ts), and `all`: the others follow it.
 */
export interface Playing { on: boolean; loading: boolean; paused: boolean; verse: number; word: number; error: string; follow: boolean; own: boolean; reading: boolean; voice: string; all: boolean }
const NOTHING: Playing = { on: false, loading: false, paused: false, verse: -1, word: -1, error: '', follow: false, own: false, reading: false, voice: '', all: false };
let st = NOTHING;
const subs = new Set<() => void>();
const set = (p: Partial<Playing>) => { st = { ...st, ...p }; if (p.loading === false) show(null); subs.forEach((f) => f()); };
/** The button that was pressed shows that the sound is on its way. */
let button: Element | null = null;
const show = (b: Element | null) => { button?.removeAttribute('data-wait'); button = b; b?.setAttribute('data-wait', ''); };
const watch = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** What a page has begun to play, for that page. */
/** Whether anything is played now. */
export const sounding = () => st.on || st.loading;
export const usePlayer = () => useSyncExternalStore(watch, () => (st.reading ? NOTHING : st));
/** The same for the mushaf. */
export const useReader = () => useSyncExternalStore(watch, () => (st.reading ? st : NOTHING));
/** The last verse that was played there. */
let reached = -1;
export const lastRead = () => reached;

/** `hum` plays almost nothing, to wake up the loudspeaker. */
const el = typeof Audio === 'undefined' ? null! : new Audio(), hum = typeof Audio === 'undefined' ? null! : new Audio();
if (el) { el.crossOrigin = 'anonymous'; el.preload = 'auto'; hum.loop = true; }
let nothing = '', free = false, sounded = -Infinity;
/**
 * A loudspeaker that has been still for a while takes a moment to wake up, headphones even longer, and the first letters are lost in it.
 * This has to be called right after a touch, or some browsers play nothing. Gives back when there is sound to be heard.
 */
function wake(): Promise<void> {
  nothing ||= URL.createObjectURL(wavOf({ parts: [new Float32Array(0)], rate: 22050, t0: 0, t1: 0 }, 1));
  if (!free) { free = true; el.src = nothing; void el.play().catch(() => {}); }
  if (performance.now() - sounded < 3000) return Promise.resolve();
  if (!hum.src) hum.src = nothing;
  const t = performance.now();
  void hum.play().catch(() => {});
  return new Promise((ok) => { const id = setInterval(() => { if (hum.currentTime > 0.28 || performance.now() - t > 750) { clearInterval(id); ok(); } }, 15); });
}
let run = 0, doing: PlayOptions | null = null, base = 0, tick: (() => void) | null = null;
let span: { word: number; from: number; t0: number; t1: number } | null = null, exact: Trace | null = null, late: Trace | null = null;
export interface Heard {
  verse: number;
  /** The word being recited, how far into it the reciter is (0 to 1), and the first word that is played. */
  word: number; share: number; from: number;
  /** Seconds into the recording, and from when to when this word lasts. */
  t: number; t0: number; t1: number;
  /** When each sound is heard in the recording, once the model has listened to it. */
  sounds: Map<number, Span> | null;
}
export function heard(): Heard | null {
  if (!st.on || st.loading || !span) return null;
  const t = el.currentTime + base;
  return { verse: st.verse, word: span.word, from: span.from, share: Math.max(0, Math.min(1, (t - span.t0) / (span.t1 - span.t0 || 1))), t, t0: span.t0, t1: span.t1, sounds: exact?.sounds ?? null };
}

export interface PlayOptions {
  reciter: string;
  verse: number;
  /** Words to play, both included. Left out: the whole verse. */
  from?: number;
  to?: number;
  rate?: number;
  /** Carries on with the next verse, up to this one. */
  until?: number;
  /** How many times each verse is played. */
  repeat?: number;
  /** For the mushaf. */
  reading?: boolean;
  onEnd?: () => void;
}
/** What a phone or a keyboard with media keys shows and does while somebody recites. */
function announce(o: PlayOptions) {
  const m = navigator.mediaSession, p = place(o.verse);
  if (!m || typeof MediaMetadata === 'undefined') return;
  m.metadata = new MediaMetadata({ title: `${p.surah.name} ${p.s}:${p.a}`, artist: reciterOf(o.reciter).name, album: 'Rattil', artwork: [{ src: new URL('icon-512.png', document.baseURI.split('#')[0]).href, sizes: '512x512', type: 'image/png' }] });
  const first = o.verse - p.a + 1, to = (verse: number) => () => void play({ ...o, verse, from: undefined, to: undefined });
  const does: [MediaSessionAction, (() => void) | null][] = [['pause', pause], ['stop', stop], ['play', () => void (st.paused ? resume() : play(o))],
    ['previoustrack', o.until !== undefined && o.verse > first ? to(o.verse - 1) : null], ['nexttrack', o.until !== undefined && o.verse < o.until ? to(o.verse + 1) : null]];
  for (const [k, f] of does) try { m.setActionHandler(k, f); } catch { /* this browser does not have that key */ }
}
/** Another reciter, speed or number of repeats, while something is played. */
export function change(p: Partial<Pick<PlayOptions, 'reciter' | 'rate' | 'repeat'>>) {
  if (!(st.on || st.paused) || !doing) return;
  Object.assign(doing, p);
  if (p.reciter) { if (st.on) void play(doing); else stop(); } else if (p.rate) el.playbackRate = p.rate;
}
/** Fetches words and listens to them before anybody wants to hear them, one after the other. */
export async function prepare(list: { verse: number; from: number; to: number }[], still: () => boolean): Promise<void> {
  const { reciter } = getSettings();
  try {
    const times = await timings(reciter);
    for (const { verse, from, to } of list) if (still() && times(verse).length) await trace(audioUrl(reciter, verse), verse, from, to, times(verse)).rough;
  } catch { /* offline, for instance: then it is tried again when a button is pressed */ }
}
const failed = () => (navigator.onLine ? 'It could not be played' : 'Offline, and not saved yet');
/** `round`: how often this verse has been played, with this time. `on`: it follows another one. */
export async function play(o: PlayOptions, round = 1, on = round > 1): Promise<void> {
  const me = ++run;
  if (!el.paused) el.pause();
  const awake = wake();
  doing = o = { ...o };
  span = exact = late = tick = null;
  stopOwn();
  const n = wordsOf(o.verse).length, part = (o.from ?? 0) > 0 || (o.to ?? n - 1) < n - 1;
  if (!on) show((window.event?.target as Element | null)?.closest?.('button') ?? null);
  set({ on: true, loading: true, paused: false, verse: o.verse, word: -1, error: '', follow: o.until !== undefined, reading: !!o.reading, voice: '', all: false });
  if (o.reading) reached = o.verse;
  let segs: Seg[] = [], times: (i: number) => Seg[] = () => [];
  try { times = await timings(o.reciter); segs = times(o.verse); } catch { /* the verse still plays, without following the words */ }
  if (me !== run) return;
  let t0 = 0, t1 = Infinity;
  if (part && segs.length) {
    const a = segs.find((s) => s[1] > (o.from ?? 0)), z = [...segs].reverse().find((s) => s[0] <= (o.to ?? n - 1));
    if (a) t0 = a[2];
    if (z && segs[segs.length - 1] !== z) t1 = z[3];
  } else if (!on && segs.length && segs[0][2] > 0.4 && segs[segs.length - 1][3] < WHOLE) t0 = segs[0][2] - 0.25; // who pressed the button does not wait for a breath
  const url = audioUrl(o.reciter, o.verse), kbps = +(/_(\d+)kbps/.exec(o.reciter)?.[1] ?? 128), long = (v: number) => { const g = times(v); return g.length ? g[g.length - 1][3] : wordsOf(v).length * 1.5; };
  try {
    // Words on their own are followed closely, and nothing of the others may be heard. So let the model hear them first, unless that takes long.
    const ear = o.until === undefined ? trace(url, o.verse, o.from ?? 0, o.to ?? n - 1, part ? segs : []) : null, cuts = !!ear && part && segs.length > 0 && !(await isFar(url, long(o.verse), kbps));
    void ear?.full.then((x) => { if (me === run) { if (st.loading) exact = x; else late = x; } });
    const known = () => Promise.race([ear!.full, new Promise<null>((ok) => setTimeout(() => ok(null), 600))]);
    if (cuts) { const rough = await ear.rough; [t0, t1] = (await known())?.cut ?? rough; }
    if (me !== run) return;
    const piece = await pieceOf(url, t0, t1, long(o.verse), kbps);
    if (me !== run) return;
    if (ear && !cuts) await known();
    await awake;
    if (me !== run) return;
    base = piece.base;
    if (el.src !== piece.src || el.error) el.src = piece.src; // after an error, the same address has to be loaded anew
    else if (el.currentTime) el.currentTime = 0;
    el.playbackRate = o.rate ?? 1;
    el.preservesPitch = true;
    if (piece.seek) {
      if (el.readyState < 1) await new Promise<void>((ok, no) => { el.onloadedmetadata = () => ok(); el.onerror = () => no(new Error('load')); });
      if (me !== run) return;
      el.currentTime = piece.seek;
    }
    await el.play();
  } catch (e) {
    if (me !== run) return;
    if (e instanceof DOMException && e.name === 'AbortError') return;
    hum.pause();
    set({ on: false, loading: false, word: -1, error: failed() });
    return;
  }
  if (me !== run) return;
  hum.pause();
  set({ loading: false });
  announce(o);
  if (!part || (o.to ?? n - 1) - (o.from ?? 0) > 1) exposed(o.verse, o.verse);
  jot({ kind: 'listen', v: o.verse, ...(part && { from: o.from ?? 0, to: o.to ?? n - 1 }), reciter: o.reciter, rate: o.rate ?? 1, round });
  if (o.until !== undefined && o.verse < o.until) void pieceOf(audioUrl(o.reciter, o.verse + 1), 0, Infinity, long(o.verse + 1), kbps).catch(() => {}); // the next one is ready then
  /** At the end: once more, the next verse, or nothing. */
  const over = () => {
    if (me !== run || !(el.ended || el.currentTime + base >= t1)) return me !== run;
    el.pause();
    sounded = performance.now();
    if (round < (o.repeat ?? 1)) void play(o, round + 1);
    else if (o.until !== undefined && o.verse < o.until) void play({ ...o, verse: o.verse + 1, from: undefined, to: undefined }, 1, true);
    else { run++; tick = null; set({ on: false, word: -1 }); o.onEnd?.(); }
    return true;
  };
  el.onended = el.ontimeupdate = over; // in a hidden tab, or with the screen off, nothing is drawn: the sound itself has to say when it is over
  el.onwaiting = () => { if (me === run && st.on) set({ loading: true }); }; // the network is slower than the reciter
  el.onplaying = () => { if (me === run && st.on) { set({ loading: false }); if (piecemeal(url)) void fileOf(url).catch(() => {}); } };
  el.onpause = () => { if (me === run && st.on && !el.ended && el.currentTime + base < t1) set({ on: false, loading: false, paused: true }); }; // a call came in, or the headphones went out
  tick = () => {
    if (me !== run || !st.on || over()) return;
    sounded = performance.now();
    const t = el.currentTime + base;
    if (late && !exact) { // times that came during the verse take over where a word begins, so that nothing jumps
      const y = [...late.words].find(([, [a, b]]) => t >= a && t < b);
      if (y && y[0] >= (span?.word ?? 0) && t - y[1][0] < 0.2) exact = late;
    }
    const s = segs.find((x) => t >= x[2] - 0.02 && t < x[3]), x = exact && [...exact.words].find(([, [a, b]]) => t >= a - 0.02 && t < b);
    if (x) {
      span = { word: x[0], from: o.from ?? 0, t0: x[1][0], t1: x[1][1] };
      if (span.word !== st.word) set({ word: span.word });
    } else if (s && !exact) { // a stretch may hold several words: they share it evenly
      const many = Math.max(1, s[1] - s[0]), one = (s[3] - s[2]) / many, k = Math.max(0, Math.min(many - 1, Math.floor((t - s[2]) / (one || 1))));
      span = { word: s[0] + k, from: o.from ?? 0, t0: s[2] + k * one, t1: s[2] + (k + 1) * one };
      if (span.word !== st.word) set({ word: span.word });
    }
    if (tick) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
/** It is played while it comes from the network, and not kept yet. */
const piecemeal = (url: string) => el.src === url;
/** Holds the recitation, so that it can go on from there. */
export function pause() {
  if (!st.on) return;
  if (st.loading || st.voice) { stop(); return; }
  set({ on: false, paused: true });
  el.pause();
}
export async function resume(): Promise<void> {
  if (!st.paused) return;
  const me = run;
  set({ on: true, paused: false, loading: true });
  await wake();
  if (me !== run || !st.on) { hum.pause(); return; }
  el.currentTime = Math.max(0, el.currentTime - 0.3); // the sound that was cut off
  try { await el.play(); } catch { if (me === run) set({ on: false, loading: false, word: -1, error: failed() }); return; }
  hum.pause();
  if (me !== run) return;
  set({ loading: false });
  if (tick) requestAnimationFrame(tick);
}
/** For a page that is left. */
export const hush = () => { if (!st.reading) stop(); };
export function stop() { run++; tick = null; el.pause(); hum.pause(); stopOwn(); if (st.on || st.loading || st.paused) set({ on: false, loading: false, paused: false, word: -1, voice: '', all: false }); }

// --- the teacher
const voices = new Map<string, Promise<{ src: string; long: number }>>();
function voiceOf(id: string) {
  let v = voices.get(id);
  if (!v) {
    v = fetch(new URL(`${id.includes('/') ? id : `voice/${id}`}.mp3`, document.baseURI.split('#')[0])).then((r) => { if (!r.ok) throw new Error('no such sound'); return r.arrayBuffer(); })
      .then(async (file) => { const c = await cut(file); return { src: URL.createObjectURL(wavOf(c, LEAD)), long: c.t1 - c.t0 }; });
    v.catch(() => voices.delete(id));
    voices.set(id, v);
    if (voices.size > 120) { const [old, was] = voices.entries().next().value!; voices.delete(old); void was.then((x) => { if (x.src !== el.src) URL.revokeObjectURL(x.src); }, () => {}); }
  }
  return v;
}
/** Fetches a recording that is about to be wanted. */
export const readyVoice = (id: string) => void voiceOf(id).catch(() => {});
/** A word that is said on its own (spoken.ts). `verse` and `w` are where it is shown. */
export const playWord = (id: string, verse: number, w: number) => { if (verse >= 0) jot({ kind: 'listen', v: verse, from: w, to: w, reciter: 'word', rate: 1, round: 1 }); return playVoice([id], verse, w); };
/** Plays recordings of the teacher. After each of several there is time to say it after him. */
export async function playVoice(ids: string[], verse = -1, word = -1): Promise<void> {
  const me = ++run, all = ids.length > 1;
  if (!el.paused) el.pause();
  const awake = wake();
  doing = span = exact = late = tick = null;
  stopOwn();
  show(all ? null : (window.event?.target as Element | null)?.closest?.('button') ?? null);
  el.onwaiting = el.onplaying = null;
  for (const [i, id] of ids.entries()) {
    set({ on: true, loading: !i, paused: false, verse, word, error: '', follow: false, reading: false, voice: id, all });
    try {
      const { src, long } = await voiceOf(id);
      if (i + 1 < ids.length) readyVoice(ids[i + 1]);
      await awake;
      if (me !== run) return;
      base = 0;
      if (el.src !== src || el.error) el.src = src; else if (el.currentTime) el.currentTime = 0;
      el.playbackRate = 1;
      const over = new Promise<void>((ok) => { el.onended = el.onpause = () => ok(); });
      el.ontimeupdate = null;
      await el.play();
      hum.pause();
      if (me === run) set({ loading: false });
      await over;
      sounded = performance.now();
      if (me === run && i + 1 < ids.length) { await new Promise((ok) => setTimeout(ok, long * 1000 + 250)); }
    } catch (e) {
      if (me !== run || (e instanceof DOMException && e.name === 'AbortError')) return;
      hum.pause();
      set({ on: false, loading: false, error: failed(), voice: '', all: false });
      return;
    }
    if (me !== run) return;
  }
  run++;
  set({ on: false, word: -1, voice: '', all: false });
}

// --- the user's own voice
let ctx: AudioContext | null = null, own: AudioBufferSourceNode | null = null, turn = 0;
function stopOwn() { turn++; try { own?.stop(); } catch { /* already over */ } own = null; if (st.own) { soundFor('auto'); set({ own: false }); } }
/** Plays a recording of the user, from `t0` to `t1` or from the first word to the last. */
export async function playOwn(pcm: Int16Array, [t0, t1] = voiced(pcm), onEnd?: () => void): Promise<void> {
  stop();
  soundFor('playback');
  const me = ++turn, awake = wake();
  ctx ??= new AudioContext();
  void ctx.resume();
  set({ own: true, reading: false, voice: '', all: false });
  const b = ctx.createBuffer(1, pcm.length, 16000), d = b.getChannelData(0);
  let top = 0.05;
  for (let i = 0; i < pcm.length; i++) { d[i] = pcm[i] / 32768; if (Math.abs(d[i]) > top) top = Math.abs(d[i]); }
  const g = ctx.createGain();
  g.gain.value = Math.min(6, 0.9 / top);
  const s = ctx.createBufferSource();
  s.buffer = b; s.connect(g).connect(ctx.destination);
  await awake;
  hum.pause();
  if (me !== turn) return;
  s.onended = () => { sounded = performance.now(); if (own === s) { stopOwn(); onEnd?.(); } };
  s.start(ctx.currentTime + 0.03, Math.max(0, t0), Math.max(0.05, t1 - t0));
  own = s;
}

/** A WAV file of a recording, to keep or to send to a teacher. */
export const wav = (pcm: Int16Array): Blob => pcmFile(pcm);
