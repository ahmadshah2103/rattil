// Cuts recordings. A verse that is played from the middle of a compressed file loses its first letters: the player has to find its way
// into it, and the first frames after a jump lean on the ones before. So what is played is written out in samples first, with a little
// silence ahead, in which the loudspeaker wakes up.

/** The frames of an MP3 file. `per`: samples in each, `skip`: how many samples at the very beginning a player leaves out. */
export interface Frames { at: number[]; end: number; rate: number; per: number; skip: number }
const KBPS = [[0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]];
export function framesOf(b: Uint8Array): Frames | null {
  let i = b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33 ? 10 + ((b[6] & 127) << 21 | (b[7] & 127) << 14 | (b[8] & 127) << 7 | (b[9] & 127)) : 0;
  const head = (k: number) => {
    if (k + 4 > b.length || b[k] !== 0xff || (b[k + 1] & 0xe6) !== 0xe2) return null; // layer III
    const v = (b[k + 1] >> 3) & 3, r = (b[k + 2] >> 2) & 3, kb = b[k + 2] >> 4;
    if (v === 1 || r === 3 || !kb || kb === 15) return null;
    const one = v === 3, rate = [44100, 48000, 32000][r] / (one ? 1 : v === 2 ? 2 : 4);
    return { one, rate, size: Math.floor(((one ? 144 : 72) * KBPS[one ? 0 : 1][kb] * 1000) / rate) + ((b[k + 2] >> 1) & 1), mono: b[k + 3] >> 6 === 3 };
  };
  let h = head(i);
  while (!h && i < Math.min(b.length, 1 << 16)) h = head(++i);
  if (!h) return null;
  const { rate, one } = h, per = one ? 1152 : 576, at: number[] = [];
  // The first frame may hold no sound, but notes about the file.
  let skip = 0;
  const word = (k: number) => String.fromCharCode(...b.subarray(k, k + 4)), side = i + 4 + (one ? (h.mono ? 17 : 32) : h.mono ? 9 : 17);
  const tag = [side, side + 2].find((k) => word(k) === 'Info' || word(k) === 'Xing'); // some count a checksum in there, some do not
  if (tag !== undefined) {
    const has = b[tag + 7], from = tag + 8 + (has & 1 ? 4 : 0) + (has & 2 ? 4 : 0) + (has & 4 ? 100 : 0) + (has & 8 ? 4 : 0);
    if (/^(LAME|Lavf|Lavc)/.test(word(from))) skip = ((b[from + 21] << 4) | (b[from + 22] >> 4)) + 529;
    i += h.size;
  }
  for (let x = head(i); x && i + x.size <= b.length; x = head(i)) { at.push(i); i += x.size; }
  return at.length ? { at, end: i, rate, per, skip } : null;
}
/** The frames from `t0` to `t1`, with enough before them to lean on. `from`: at which second of the recording they begin. */
export function sliced(b: Uint8Array, f: Frames, t0: number, t1: number): { bytes: Uint8Array<ArrayBuffer>; from: number } {
  const frame = (t: number) => Math.floor((t * f.rate + f.skip) / f.per);
  const a = Math.max(0, frame(t0) - 12), z = Math.min(f.at.length, frame(t1) + 4);
  return { bytes: new Uint8Array(b.slice(f.at[a], f.at[z] ?? f.end)), from: (a * f.per - f.skip) / f.rate };
}

/** Longer ones are not written out whole. */
const LONG = 75;
export interface Cut { /** One or two channels. */ parts: Float32Array[]; rate: number; /** From which second of the recording to which. */ t0: number; t1: number }
/** Some seconds of a recording as samples, or all of it. `rate`: how many samples a second; left out: as many as the file has. */
export async function cut(file: ArrayBuffer, t0 = 0, t1 = Infinity, rate?: number): Promise<Cut> {
  const b = new Uint8Array(file), f = framesOf(b), long = f ? (f.at.length * f.per) / f.rate : 0;
  const some = f && long > LONG && (t0 > 0 || t1 < long) ? sliced(b, f, t0, Math.min(t1, long)) : null, hz = rate ?? f?.rate ?? 44100;
  const open = (r: number) => new OfflineAudioContext(1, 1, r);
  let ctx: OfflineAudioContext;
  try { ctx = open(hz); } catch { ctx = open(44100); } // some browsers want at least that
  const all = await ctx.decodeAudioData(some ? some.bytes.buffer : file.slice(0)), from = some ? some.from : 0, r = all.sampleRate;
  const a = Math.max(0, Math.round((t0 - from) * r)), z = Math.min(all.length, Math.round((t1 - from) * r) || all.length);
  let parts = Array.from({ length: Math.min(2, all.numberOfChannels) }, (_, c) => all.getChannelData(c).slice(a, Math.max(a, z)));
  if (parts.length === 2) { // most have the same voice in both
    const [l, rt] = parts;
    let far = 0;
    for (let i = 0; i < l.length; i += 7) far = Math.max(far, Math.abs(l[i] - rt[i]));
    if (far < 0.02) parts = [l];
  }
  return { parts, rate: r, t0: from + a / r, t1: from + z / r };
}
/** In one channel, for the model. */
export const mono = ({ parts: [l, r] }: Cut): Float32Array => { if (r) for (let i = 0; i < l.length; i++) l[i] = (l[i] + r[i]) / 2; return l; };

/** A WAV file. `lead`: seconds of silence ahead. `rise`, `fall`: seconds in which it swells and dies away, where it was cut out of a recitation. */
export function wavOf({ parts, rate }: Cut, lead: number, rise = 0, fall = 0): Blob {
  const many = parts.length, before = Math.round(lead * rate), n = before + parts[0].length, out = new Int16Array(n * many);
  // Not quite silent, or some headphones stay asleep.
  for (let i = 0; i < before * many; i++) out[i] = Math.random() < 0.5 ? 1 : -1;
  const up = Math.max(1, Math.round(rate * rise)), down = Math.max(1, Math.round(rate * fall)), len = parts[0].length;
  const ease = (x: number) => (x >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * x));
  for (let c = 0; c < many; c++) for (let i = 0; i < len; i++) {
    const x = parts[c][i] * ease((i + 1) / up) * ease((len - i) / down);
    out[(before + i) * many + c] = Math.max(-1, Math.min(1, x)) * 32767;
  }
  return pcmFile(out, rate, many);
}
/** The samples in a file that every program can open. */
export function pcmFile(pcm: Int16Array, rate = 16000, many = 1): Blob {
  const h = new DataView(new ArrayBuffer(44));
  const s = (o: number, t: string) => { for (let i = 0; i < t.length; i++) h.setUint8(o + i, t.charCodeAt(i)); };
  s(0, 'RIFF'); h.setUint32(4, 36 + pcm.length * 2, true); s(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, many, true);
  h.setUint32(24, rate, true); h.setUint32(28, rate * 2 * many, true); h.setUint16(32, 2 * many, true); h.setUint16(34, 16, true); s(36, 'data'); h.setUint32(40, pcm.length * 2, true);
  return new Blob([h.buffer, new Int16Array(pcm).buffer], { type: 'audio/wav' });
}
