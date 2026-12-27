// Is there a newer version, and how does it get here? The installed app builds or loads it by itself (src-tauri/src/update.rs) and only
// needs a word. On Android it loads the next release and hands it to the system (apk.ts). In a browser the new version is there as soon as the page opens anew.
// Whatever way it takes, what was reached stays where it is: see db.ts.
import { useSyncExternalStore } from 'react';
import { apk, type File } from './apk.ts';
import { sounding } from './audio.ts';
import { flush } from './journal.ts';
import { hearing } from './sound.ts';
import { call, native, phone } from './native.ts';
import { getSettings } from './store.ts';
import { later, points } from './version.ts';
import { repository, version } from '../../package.json';

/** What is new, in short. `more`: so many further points. `page`: where it can be loaded, when the app cannot do that itself. `file`: what an Android app loads. */
export interface News { version?: string; day?: string; notes: string[]; more: number; page?: string; file?: string }
export interface Update {
  /** `new`: there is one. `busy`: it is on its way. `ready`: it is there after a restart. `done`: this is it. */
  at: 'none' | 'new' | 'busy' | 'ready' | 'failed' | 'done';
  news: News | null; share: number;
  /** Why it did not work, and what the tools said. `closed`: GitHub shows nothing to somebody it does not know. */
  why?: { what: string; more: string; closed?: boolean };
  /** When it was looked for last, and whether that is happening now. */
  asked: number; asking: boolean;
}
let now: Update = { at: 'none', news: null, share: 0, asked: 0, asking: false };
const subs = new Set<() => void>();
const set = (p: Partial<Update>) => { now = { ...now, ...p }; subs.forEach((f) => f()); };
export const useUpdate = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => now);
/** The Rust side says what went wrong in two parts. Anything else is an error of its own. */
const whyOf = (e: unknown) => { const x = e as { what?: string; more?: string; closed?: boolean }; return typeof x?.what === 'string' ? { what: x.what, more: x.more ?? '', closed: x.closed } : { what: 'It did not work', more: String(e) }; };

const HOME = repository.url.replace(/^git\+|\.git$/g, '');
/** Asks GitHub for the last release. */
async function released(): Promise<News | null> {
  const ask = async () => { const r = await fetch(HOME.replace('https://github.com/', 'https://api.github.com/repos/') + '/releases/latest', { headers: { Accept: 'application/vnd.github+json' } }); return { code: r.status, text: await r.text() }; };
  const { code, text } = await (apk ? apk.latest() : ask());
  if (code === 401) throw { what: 'GitHub did not accept the key', closed: true };
  if (code === 404) throw { what: apk?.hasKey() ? 'The key does not open the project, or nothing has been published yet' : 'Nothing has been published yet', closed: true };
  if (code !== 200) throw { what: 'GitHub could not be reached', more: code ? String(code) : '' };
  const x = JSON.parse(text) as { tag_name: string; body?: string | null; assets?: File[] }, all = points(x.body ?? '');
  return later(x.tag_name, version) ? { version: x.tag_name.replace(/^v/, ''), notes: all.slice(0, 12), more: Math.max(0, all.length - 12), file: apk?.fileOf(x.assets ?? []), page: `${HOME}/releases/tag/${x.tag_name}` } : null;
}

/** Looks whether there is something new. `loud`: somebody asked, and wants to hear when it did not work. */
export async function look(loud = false): Promise<void> {
  if (!native || now.asking || now.at === 'busy' || now.at === 'ready') return;
  set({ asking: true, why: undefined });
  try {
    const x = phone ? { way: 'page', news: null } : await call<{ way: 'source' | 'release' | 'page'; news: News | null }>('look'), news = x.way === 'page' ? await released() : x.news;
    set({ at: news ? 'new' : now.at === 'done' ? 'done' : 'none', news, asked: Date.now() });
  } catch (e) { if (loud) set({ why: whyOf(e) }); }
  set({ asking: false });
}

/** They have not touched the app since the update began. */
let quiet = true;
const touched = () => { quiet = false; };
/** One word is enough: it is fetched, put in place, and the app opens anew. Whoever goes on using it meanwhile is not interrupted, and restarts it when it suits them. */
export async function begin(): Promise<void> {
  if (now.at === 'busy' || now.at === 'ready' || !now.news) return;
  set({ at: 'busy', share: 0, why: undefined });
  quiet = true;
  // The click that began it is not over yet.
  setTimeout(() => { for (const e of ['pointerdown', 'keydown', 'wheel'] as const) addEventListener(e, touched, { capture: true, passive: true }); }, 400);
  try {
    // An installer of Windows closes the app by itself.
    await settle();
    const share = (n: number) => { if (now.at === 'busy') set({ share: Math.max(now.share, n) }); };
    if (apk && now.news.file) await apk.load(now.news.file, share);
    else { const { Channel } = await import('@tauri-apps/api/core'); await call('update', { share: new Channel<number>(share) }); }
    set({ at: 'ready', share: 1 });
    if (quiet && !hearing() && !sounding()) await restart();
  } catch (e) { set({ at: 'failed', why: whyOf(e) }); }
  for (const e of ['pointerdown', 'keydown', 'wheel'] as const) removeEventListener(e, touched, { capture: true });
}

/** Everything that waits to be written down is written. */
async function settle() { await flush(); await new Promise((ok) => setTimeout(ok, 700)); }
const KEY = 'rattil.again';
/** Opens the new version, on the page where they are. */
export async function restart(): Promise<void> {
  try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), hash: location.hash })); } catch { /* it opens on the first page */ }
  dispatchEvent(new Event('pagehide'));
  await settle();
  if (apk) {
    // Android closes the app for this, or says why it did not.
    try { await apk.install(); set({ at: 'new', share: 0 }); } catch (e) { set({ at: 'failed', why: whyOf(e) }); }
    try { localStorage.removeItem(KEY); } catch { /* it was not kept either */ }
  } else if (native) await call('again'); else location.reload();
}
/** Before the first page is shown: whether this is the new version, just after the restart. */
export function arrived(): boolean {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { at: number; hash: string } | null;
    localStorage.removeItem(KEY);
    if (!x || Date.now() - x.at > 600_000) return false;
    if (typeof x.hash === 'string' && x.hash.startsWith('#/')) history.replaceState(null, '', x.hash);
    set({ at: 'done' });
    setTimeout(() => { if (now.at === 'done') set({ at: 'none' }); }, 10_000);
    return true;
  } catch { return false; }
}

const HOUR = 3_600_000;
/** Looks once the app has started, and then a few times a day while it is open. */
export function startUpdates() {
  if (!import.meta.env.PROD) return;
  if (native) {
    const soon = () => { if (getSettings().updates && !document.hidden && Date.now() - now.asked > 6 * HOUR) void look(); };
    setTimeout(soon, 6000); setInterval(soon, HOUR);
    document.addEventListener('visibilitychange', soon);
  } else if ('serviceWorker' in navigator) {
    // The page that is open was made by the version before the one that has just taken over.
    const had = navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) set({ at: 'ready', news: { notes: [], more: 0 } }); });
    setInterval(() => void navigator.serviceWorker.getRegistration().then((r) => r?.update()).catch(() => {}), 6 * HOUR);
  }
}
