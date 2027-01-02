// The page's side of the English listener: one question after another, and a microphone that stays open between them.
import EarWorker from '../../worker/ear.ts?worker';
import type { FromEar, ToEar } from '../../worker/ear.ts';
import { appBase } from '../engine/base.ts';
import { MicError, whenMic } from '../mic.ts';
import { openSound, type Sound } from '../sound.ts';
import { getSettings } from '../store.ts';

export type Heard = Extract<FromEar, { t: 'heard' }>;
export interface EarState { phase: 'off' | 'opening' | 'on'; /** Why there is no microphone. */ error: MicError | null; /** The listener itself does not work here. */ failed: boolean }
/** Milliseconds without a question until the microphone is closed, and until the listener is let go. */
const REST = 8000, GONE = 180_000;
/** Seconds in which nobody says anything, until the microphone is closed. */
const SILENT = 12;

let state: EarState = { phase: 'off', error: null, failed: false }, worker: Worker | null = null, sound: Sound | null = null, turn = 0, n = 0, rest = 0, gone = 0;
let question: { phrases: string[]; on: (h: Heard) => void } | null = null;
const watchers = new Set<() => void>();
export const earState = () => state;
export const watchEar = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
const set = (s: Partial<EarState>) => { state = { ...state, ...s }; watchers.forEach((f) => f()); };
const tell = (m: ToEar, move: Transferable[] = []) => worker?.postMessage(m, move);
/** Loudness now, 0 to 1. */
export const earLevel = () => (question ? sound?.level() ?? 0 : 0);

/** Gets the listener ready, 5 MB. It is small, so nobody has to wait for it for long. */
export function loadEar() {
  clearTimeout(gone);
  if (worker) return;
  const mine = worker = new EarWorker();
  worker.onmessage = (e: MessageEvent<FromEar>) => {
    const m = e.data;
    if (worker !== mine) return;
    if (m.t === 'failed') { console.warn(m.message); fail(); }
    else if (m.t === 'heard' && m.n === n && question) {
      const q = question;
      q.on(m);
      if (question === q && m.silent > SILENT) closeEar();
    }
  };
  worker.onerror = (e) => { console.warn(e.message); if (worker === mine) fail(); };
  tell({ t: 'load', base: appBase(document.baseURI) });
}
const drop = () => { worker?.terminate(); worker = null; };
function fail() { closeEar(); drop(); set({ failed: true }); }

const put = () => { if (question && sound) tell({ t: 'ask', n: ++n, phrases: question.phrases, rate: sound.rate }); };
/** What is asked now, and who wants to know what is said. Null: nothing for the moment. An open microphone goes on with the next question. */
export function askEar(q: typeof question) {
  question = q;
  clearTimeout(rest);
  sound?.hold(!q);
  if (q) put(); else { tell({ t: 'rest' }); if (state.phase !== 'off') rest = window.setTimeout(closeEar, REST); }
}
export async function openEar() {
  if (state.phase !== 'off') return;
  const me = ++turn;
  loadEar();
  set({ phase: 'opening', error: null, failed: false });
  try {
    const s = await openSound({ device: getSettings().mic || undefined, onSound: (x) => { if (question) tell({ t: 'audio', pcm: x }, [x.buffer]); }, onLost: closeEar });
    if (me !== turn) { s.close(); return; }
    sound = s;
    s.hold(!question);
    put();
    await s.begin();
    if (me === turn) set({ phase: 'on' });
  } catch (e) {
    if (me === turn) set({ phase: 'off', error: e instanceof MicError ? e : new MicError('other', e instanceof Error ? e.message : 'The microphone does not work.') });
  }
}
export function closeEar() {
  turn++;
  clearTimeout(rest); clearTimeout(gone);
  sound?.close();
  sound = null;
  tell({ t: 'rest' });
  gone = window.setTimeout(drop, GONE);
  if (state.phase !== 'off') set({ phase: 'off' });
}
/** Takes the note about the microphone away as soon as nothing is in its way any more. */
export const mindEar = () => (state.error ? whenMic(state.error, getSettings().mic || undefined, () => set({ error: null })) : undefined);
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') closeEar(); });
