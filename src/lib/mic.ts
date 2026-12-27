// The microphone: opening it, why that did not work, and noticing when it does after all.
import { call, native, phone, SYSTEM } from './native.ts';

export type Why = 'denied' | 'asked' | 'none' | 'insecure' | 'other';
export class MicError extends Error {
  readonly why: Why;
  /** The system keeps it away, so its settings are the place to allow it. */
  readonly bySystem: boolean;
  readonly at = Date.now();
  constructor(why: Why, message: string, bySystem = false) { super(message); this.why = why; this.bySystem = bySystem; }
}

/** Where in this browser a page is given the microphone back, or the place. */
export const inBrowser = (agent = navigator.userAgent) =>
  !/Safari/.test(agent) || /Chrom|Android|Edg|CriOS|FxiOS/.test(agent) ? 'at the left of the address bar' : /Mobile/.test(agent) ? 'at the address bar, under Website Settings' : 'in the Safari menu, under Settings for this website';
/** What it means that the microphone could not be opened. */
export function problemOf(e: unknown, app = native, system: string = SYSTEM, agent = navigator.userAgent): MicError {
  const { name, message } = e instanceof Error || e instanceof DOMException ? e : { name: '', message: '' };
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    if (/dismissed/i.test(message)) return new MicError('asked', 'Rattil needs the microphone. Press it again, and allow it.');
    if (app) return new MicError('denied', system === 'other' ? 'The microphone is blocked. Allow it in the settings of your system.' : 'The microphone is blocked.', true);
    if (/system/i.test(message)) return new MicError('denied', 'Your computer blocks the microphone for this browser.', true);
    return new MicError('denied', `The microphone is blocked. Allow it ${inBrowser(agent)}.`);
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return new MicError('none', 'No microphone found. Connect one.');
  // Windows says the same of a microphone that is in use, and of one that is blocked.
  return system === 'windows' ? new MicError('other', 'Another app is using the microphone, or it is blocked.', true) : new MicError('other', 'Another app may be using the microphone.');
}

let last: MediaStream | null = null;
export const openMic = async (device?: string) => (last = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false, ...(device ? { deviceId: device } : {}) } }));
/** Whether a page's microphone is open now. */
export const streaming = () => !!last?.getAudioTracks().some((t) => t.readyState === 'live');

/** Whether it can be used by now. Where this could only be found out with a question to the user, it is a no. */
async function works({ why }: MicError, device?: string): Promise<boolean> {
  if (why === 'none') return (await navigator.mediaDevices.enumerateDevices()).some((d) => d.kind === 'audioinput');
  if (phone) return phone.hears();
  if (!native && (await navigator.permissions.query({ name: 'microphone' as PermissionName })).state !== 'granted') return false;
  (await openMic(device)).getTracks().forEach((t) => t.stop());
  return true;
}
/** Calls `f` as soon as the microphone works after all: it was allowed in the settings, or plugged in. Gives a function that ends the waiting. */
export function whenMic(e: MicError, device: string | undefined, f: () => void): () => void {
  let on = true, busy = false, state: PermissionStatus | null = null;
  const look = async () => {
    if (!on || busy || document.visibilityState !== 'visible') return;
    busy = true;
    const yes = await works(e, device).catch(() => false);
    busy = false;
    if (yes && on) { end(); f(); }
  }, seen = () => void look();
  const end = () => { on = false; removeEventListener('focus', seen); document.removeEventListener('visibilitychange', seen); navigator.mediaDevices?.removeEventListener('devicechange', seen); state?.removeEventListener('change', seen); };
  addEventListener('focus', seen);
  document.addEventListener('visibilitychange', seen);
  navigator.mediaDevices?.addEventListener('devicechange', seen);
  navigator.permissions?.query({ name: 'microphone' as PermissionName }).then((s) => { if (on) { state = s; s.addEventListener('change', seen); } }, () => { /* some browsers do not tell */ });
  return end;
}

/** The pages of the system's settings where the microphone is allowed, and the place. */
const PAGES: Record<string, Record<'microphone' | 'location', string>> = {
  windows: { microphone: 'ms-settings:privacy-microphone', location: 'ms-settings:privacy-location' },
  mac: { microphone: 'x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension?Privacy_Microphone', location: 'x-apple.systempreferences:com.apple.settings.PrivacySecurity.extension?Privacy_LocationServices' },
};
/** How to get there from here: by a link in a browser, by asking the system in the app, and not at all where a system has no such page. */
export function settingsOf(what: 'microphone' | 'location'): { href: string } | { open: () => void } | null {
  if (phone) return { open: () => phone!.settings(what) };
  const url = PAGES[SYSTEM]?.[what];
  return !url ? null : native ? { open: () => void call('plugin:opener|open_url', { url }).catch((e) => console.warn(e)) } : { href: url };
}
