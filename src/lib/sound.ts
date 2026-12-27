// The open microphone: its sound in small pieces, how loud it is, and what is done when it stops by itself.
import { MicError, openMic, problemOf, streaming } from './mic.ts';
import { native } from './native.ts';
import { soundFor } from './session.ts';

/** Milliseconds without any sound, not even silence, after which the microphone is opened again. */
const STALLED = 3000;
/** Seconds of nothing but zeros, from the start, that mean the microphone is muted, or the system keeps it closed. */
const DEAF = 5;
let ctx: AudioContext | null = null, spare: AudioContext | null = null;

/** Two soft notes, one going down from the other. A phone hardly plays any that are lower. */
export function chime() {
  const c = ctx?.state === 'running' ? ctx : (spare ??= new AudioContext()); // the one of the microphone, if it is open
  void c.resume();
  [523, 392].forEach((hz, k) => {
    const t = c.currentTime + 0.02 + k * 0.13, o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle';
    o.frequency.value = hz;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.24, t + 0.012); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g).connect(c.destination);
    o.start(t); o.stop(t + 0.24);
  });
}

export interface Sound {
  /** Samples in a second. */
  readonly rate: number;
  /** Loudness now, 0 to 1, for the animation. */
  level(): number;
  /** Seconds since recording began. */
  elapsed(): number;
  /** Nothing is passed on while this is on. */
  hold(on: boolean): void;
  /** The sound begins. It is there once this is over. */
  begin(): Promise<void>;
  close(): void;
}
export interface SoundOptions {
  device?: string;
  /** Each 40 ms of sound. It belongs to whoever gets it. */
  onSound(x: Float32Array): void;
  /** It has stopped, and could not be opened again. */
  onLost(): void;
  /** Not a single sound has come from the microphone, not even noise, or there is one now after all. */
  onDeaf?(on: boolean): void;
}
/** Where the sound comes from. `open` may be called again when nothing comes any more. */
interface Input { rate: number; open(take: (x: Float32Array) => void, lost: () => void): Promise<void>; close(): void }

/** The microphone as a page gets it. Noise suppression would treat a long hum as noise and cut it, so all clean-up is off. */
function pageInput(device?: string): Input {
  let stream: MediaStream | null = null, src: MediaStreamAudioSourceNode | null = null, node: AudioWorkletNode | null = null, open = true;
  const silent = (s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop());
  const input: Input = {
    rate: 0,
    async open(take, lost) {
      const s = await openMic(device);
      if (!open) { silent(s); return; }
      src?.disconnect(); silent(stream); // the new one is there
      stream = s;
      try {
        if (!ctx || ctx.state === 'closed') {
          const c = new AudioContext({ latencyHint: 'interactive' });
          await c.audioWorklet.addModule(new URL('mic.js', document.baseURI).href);
          ctx = c;
        }
        await Promise.race([ctx.resume(), new Promise((_, no) => setTimeout(no, 8000))]); // without a loudspeaker, some browsers never begin
      } catch {
        silent(s); // or the browser would go on showing an open microphone
        throw new MicError('other', 'The recorder did not start. Reload the page and try again.');
      }
      if (!open) { silent(s); return; }
      const c = ctx;
      node ??= new AudioWorkletNode(c, 'mic', { numberOfOutputs: 0 });
      node.port.onmessage = (e: MessageEvent<Float32Array>) => take(e.data);
      input.rate = c.sampleRate;
      c.onstatechange = () => { if (open && c.state !== 'running') void c.resume(); };
      src = c.createMediaStreamSource(s);
      src.connect(node);
      s.getAudioTracks()[0].addEventListener('ended', () => { if (stream === s) lost(); });
    },
    close() { open = false; if (ctx) ctx.onstatechange = null; if (node) node.port.onmessage = null; src?.disconnect(); silent(stream); },
  };
  return input;
}

/** What the Android app hands over (`Microphone.kt`): the sound as the phone hears it, which a page there does not get. */
const raw = (globalThis as { Microphone?: { postMessage(x: string): void; onmessage: ((e: MessageEvent<string | ArrayBuffer>) => void) | null } }).Microphone;
let using: Input | null = null;
function phoneInput(): Input {
  const input: Input = {
    rate: 0,
    open: (take) => new Promise((ok, no) => {
      using = input;
      raw!.onmessage = ({ data }) => {
        if (typeof data !== 'string') { take(Float32Array.from(new Int16Array(data), (v) => v / 32768)); return; }
        if (+data) { input.rate = +data; ok(); } else no(data === 'denied' ? new DOMException('', 'NotAllowedError') : new Error(data));
      };
      raw!.postMessage('open');
    }),
    close() { if (using !== input) return; using = null; raw!.onmessage = null; raw!.postMessage('close'); },
  };
  return input;
}
/** Whether the microphone is open now. */
export const hearing = () => !!using || streaming();

export async function openSound(o: SoundOptions): Promise<Sound> {
  // Somebody who has chosen a microphone gets that one, and only a page can open it.
  const input = raw && !o.device ? phoneInput() : pageInput(o.device);
  if (!raw && !navigator.mediaDevices?.getUserMedia) throw new MicError('insecure', native ? 'This system gives Rattil no microphone.' : 'The microphone needs https, or localhost.');
  let watch = 0, level = 0, peak = 0.02, samples = 0, open = true, held = false, going = false, begun = () => {}, last = performance.now(), sounds = false, deaf = false;
  const close = () => { if (!open) return; open = false; clearInterval(watch); input.close(); soundFor('auto'); };
  const take = (x: Float32Array) => {
    if (!open || !going) return;
    last = performance.now();
    if (held) { level = 0; return; }
    let s = 0;
    for (const v of x) s += v * v;
    const r = Math.sqrt(s / x.length);
    peak = Math.max(peak * 0.999, r, 0.01);
    level = Math.max(level * 0.6, Math.min(1, r / peak));
    samples += x.length;
    if (s) { begun(); sounds = true; }
    if (deaf !== (!sounds && samples > DEAF * input.rate)) { deaf = !deaf; o.onDeaf?.(deaf); }
    o.onSound(x);
  };
  // Another microphone is plugged in, the computer wakes up, another app takes the sound: then it is opened again, once at a time.
  let opening = false;
  const again = async () => {
    if (!open || opening) return;
    opening = true;
    try { await input.open(take, lost); last = performance.now(); } catch { if (open) o.onLost(); } finally { opening = false; }
  }, lost = () => void again();
  soundFor('play-and-record');
  try { await input.open(take, lost); } catch (e) { input.close(); soundFor('auto'); throw e instanceof MicError ? e : problemOf(e); }
  return {
    rate: input.rate, close,
    level: () => (open ? level : 0),
    elapsed: () => samples / input.rate,
    hold: (on) => { held = on; },
    begin() {
      last = performance.now();
      watch = window.setInterval(() => { if (performance.now() - last > STALLED && document.visibilityState === 'visible') void again(); }, 1000);
      going = true;
      // A phone gives the microphone away before it hears anything with it. Until then nobody is told to begin. One that is muted stays at zero.
      return new Promise<void>((ok) => { begun = ok; setTimeout(ok, 1500); });
    },
  };
}
