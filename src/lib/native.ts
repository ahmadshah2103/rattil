// Rattil as an installed app (Tauri, `src-tauri/`). The page is the same as in a browser; what is different there goes through here.
import type { InvokeArgs, InvokeOptions } from '@tauri-apps/api/core';
import type { Question } from './engine/decide.ts';

/** Whether this is the installed app, and not a page in a browser. */
export const native = '__TAURI_INTERNALS__' in globalThis;
export const call = async <T>(name: string, args?: InvokeArgs, options?: InvokeOptions) => (await import('@tauri-apps/api/core')).invoke<T>(name, args, options);

/** What the Android app lets the page ask of the phone (`MainActivity.kt`). */
export const phone = (globalThis as { Phone?: { covered(): string; theme(dark: boolean): void; immersed(on: boolean): void; awake(on: boolean): void; hears(): boolean; settings(what: string): void; place(): void; save(name: string, type: string, data: string): string } }).Phone;
/** The system, where it matters. An iPad calls itself a Mac. */
export const SYSTEM = phone ? 'phone' : /Windows/.test(navigator.userAgent) ? 'windows' : /Macintosh/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1) ? 'mac' : 'other';
/** Somebody writes with a keyboard on the screen. `high`: the pixels that it leaves. Of a very low rest only what is needed most stays. */
export function typing(on: boolean, high: number) { const r = document.documentElement; if (on) r.dataset.typing = high < 380 ? 'low' : ''; else delete r.dataset.typing; }
if (phone) {
  // The page reaches behind the clock and the buttons of the system, and keeps its own things clear of them.
  const clear = () => {
    const r = document.documentElement, [top, right, bottom, left, keyboard] = phone.covered().split(',');
    Object.entries({ top, right, bottom, left }).forEach(([side, v]) => r.style.setProperty(`--${side}`, `${v}px`));
    typing(+keyboard > 0, innerHeight);
  };
  clear();
  addEventListener('covered', clear);
}

/** Hides the clock and the buttons of the phone in the Android app, while a page of the mushaf has the whole screen. */
export const immersed = phone && ((on: boolean) => phone.immersed(on));
/** Keeps the screen on in the Android app, where a page cannot do that itself. */
export const awake = phone && ((on: boolean) => phone.awake(on));
/** Whether the page may ask where the device is. In the Android app the phone is asked first, because a page would repeat its question after a "no". */
export function mayLocate(): Promise<boolean> {
  if (!phone) return Promise.resolve(true);
  return new Promise((ok) => { addEventListener('place', (e) => ok((e as CustomEvent<boolean>).detail), { once: true }); phone.place(); });
}

/** Bytes on their way to Rust. A page on Android can only send text. */
function packed(b: Uint8Array): InvokeArgs {
  if (!phone) return b;
  let s = '';
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768));
  return { bytes: btoa(s) };
}
const bytesOf = (x: ArrayBufferView) => new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
/** Lets a model hear some frames of sound, or decide about some sounds, in Rust. Without any they are only started, which fails when they do not work on this device. */
export async function askNative(of: Float32Array | Question | null): Promise<Float32Array> {
  if (!of) { await call('start'); return new Float32Array(0); }
  if (of instanceof Float32Array) return new Float32Array(await call<ArrayBuffer>('hear', packed(bytesOf(of))));
  const all = new Uint8Array(of.x.byteLength + of.g.byteLength);
  all.set(bytesOf(of.x)); all.set(bytesOf(of.g), of.x.byteLength);
  return new Float32Array(await call<ArrayBuffer>('decide', packed(all)));
}

/** Hands over a file: a browser puts it where downloads go and shows that itself, the app says so. */
export async function saveFile(name: string, file: Blob): Promise<string> {
  if (phone) {
    const data = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok((r.result as string).split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(file); });
    const at = phone.save(name, file.type, data);
    if (!at) throw new Error('The phone did not take the file.');
    return at === name ? `Saved in Downloads as “${name}”` : `Saved as ${at}`;
  }
  if (native) return `Saved in Downloads as “${await call<string>('save', await file.arrayBuffer(), { headers: { name } })}”`;
  const u = URL.createObjectURL(file), a = document.createElement('a');
  a.href = u; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(u), 5000);
  return '';
}

const frame = async () => (await import('@tauri-apps/api/webviewWindow')).getCurrentWebviewWindow();
/** What shows behind the page while the window opens or grows. */
const ground = () => getComputedStyle(document.body).backgroundColor.match(/\d+/g)!.slice(0, 3).map(Number) as [number, number, number];
/** The window stays hidden until there is something to see in it. Not after the first drawing: a hidden page is never drawn. `front`: it was there a moment ago, before an update, and belongs in front. */
export async function showWindow(front = false) {
  if (!native || phone) return;
  const w = await frame();
  await w.setBackgroundColor(ground()).catch(() => {});
  await w.show().catch(() => {});
  if (front) await w.setFocus().catch(() => {});
}
/** The frame of the window, or the bars of the phone, follow the theme that was chosen in the app. */
export async function frameTheme(theme: 'auto' | 'light' | 'dark') {
  if (phone) { phone.theme(document.documentElement.dataset.theme === 'dark'); return; }
  if (!native) return;
  const w = await frame();
  await w.setTheme(theme === 'auto' ? null : theme).catch(() => {});
  await w.setBackgroundColor(ground()).catch(() => {});
}

/** Where recitations are kept on this device. */
export const AUDIO_CACHE = 'rattil-audio';
/** When it came to this device: what was only heard does not stay for long (`kept.ts`). `sw.js` writes the same. */
export const HEARD = 'x-heard';
export const stamped = (r: Response, now = Date.now()) => { const h = new Headers(r.headers); h.set(HEARD, String(now)); return new Response(r.body, { status: 200, headers: h }); };
const files = new Map<string, Promise<ArrayBuffer>>();
/**
 * A recording, whole. In a browser the service worker (`sw.js`) keeps what has been heard before on this device; the app has none, so
 * there it is kept here. The last few stay at hand.
 */
export function fileOf(url: string): Promise<ArrayBuffer> {
  let f = files.get(url);
  if (!f) {
    f = (async () => {
      const c = native ? await caches.open(AUDIO_CACHE).catch(() => null) : null, hit = await c?.match(url);
      if (hit) return hit.arrayBuffer();
      const r = await fetch(url, { mode: 'cors' });
      if (!r.ok) throw new Error(String(r.status));
      if (c) void c.put(url, stamped(r.clone())).catch(() => {});
      return r.arrayBuffer();
    })();
    f.catch(() => files.delete(url));
  }
  files.delete(url); files.set(url, f); // the ones used last are at the end
  if (files.size > 8) files.delete(files.keys().next().value!);
  return f;
}
/** Whether it is on this device already, or on its way. */
export const isNear = async (url: string): Promise<boolean> => files.has(url) || ('caches' in self && !!(await caches.match(url, { cacheName: AUDIO_CACHE }).catch(() => undefined)));
