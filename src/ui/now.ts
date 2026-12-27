import { useEffect, useSyncExternalStore } from 'react';
import { exposed, GLANCE } from '../lib/hifz.ts';
import { dayOf } from '../lib/store.ts';

// Tabs are kept, and a phone sleeps: when somebody looks again, the time is asked for anew.
const watch = (tell: () => void) => {
  const id = setInterval(tell, 15000);
  document.addEventListener('visibilitychange', tell);
  return () => { clearInterval(id); document.removeEventListener('visibilitychange', tell); };
};
/** The time, kept up to date to the minute. */
export function useNow(): Date { useSyncExternalStore(watch, () => Math.floor(Date.now() / 60000)); return new Date(); }
/** The start of today. */
export const useDay = () => useSyncExternalStore(watch, () => dayOf(Date.now()));

/** These verses can be read here. What is open for a while is still in the ear when it is recited by heart after that. */
export function useOpen(from: number, to: number, off = false) {
  useEffect(() => {
    if (off) return;
    let id = 0;
    const seen = () => { if (!document.hidden) exposed(from, to); id = window.setTimeout(seen, GLANCE); };
    id = window.setTimeout(seen, GLANCE);
    return () => clearTimeout(id);
  }, [from, to, off]);
}
