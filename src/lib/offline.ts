// Keeping the web version on this device, so that it works without the internet. The files are fetched by the service worker (public/sw.js).
import { useEffect, useState } from 'react';
import { native } from './native.ts';
import { getSettings } from './store.ts';

/** Only the built web version has a service worker. */
const can = import.meta.env.PROD && !native && typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
/** `here`: so many files are on this device already, `of`: out of so many. */
export interface Kept { here: number; of: number; busy: boolean }
const ask = async (what: 'keep' | 'keep all' | 'count', on: (k: Kept) => void) => {
  const r = await navigator.serviceWorker.ready, { port1, port2 } = new MessageChannel();
  port1.onmessage = (e: MessageEvent<{ here: number; of: number; done: boolean }>) => { on({ here: e.data.here, of: e.data.of, busy: !e.data.done }); if (e.data.done) port1.close(); };
  r.active?.postMessage(what, [port2]);
};
/** They pay for what they load, or have asked for little. */
const dear = () => { const c = (navigator as { connection?: { saveData?: boolean; type?: string } }).connection; return !!c?.saveData || c?.type === 'cellular'; };
/** Whoever installed it, or has begun to learn with it, wants to have it all. For somebody who only looks in, what they need to read is enough. */
const stays = () => { const s = getSettings(); return matchMedia('(display-mode: standalone)').matches || Object.keys({ ...s.lessons, ...s.steps }).length > 0; };
export function startOffline() {
  if (!can) return;
  addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').then(() => setTimeout(() => { if (!dear()) void ask(stays() ? 'keep all' : 'keep', () => {}); }, 4000)).catch(() => {}); }); // it all works without, only not offline
}
/** Null where nothing can be kept, or nothing is known yet. */
export function useKept(): [Kept | null, () => void] {
  const [kept, set] = useState<Kept | null>(null);
  useEffect(() => { if (can) void ask('count', set); }, []);
  return [kept, () => { set((k) => k && { ...k, busy: true }); void ask('keep all', set); }];
}
