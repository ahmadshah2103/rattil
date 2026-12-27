// Reads what `tar.ts` writes, and what the usual tools make of it. The file comes from somebody else, so nothing in it is believed: every
// number is checked before anything is read, and names are only names, never a place.
export interface Entry { name: string; data: Blob }
const BLOCK = 512, dec = new TextDecoder();
const text = (h: Uint8Array, at: number, len: number) => { const b = h.subarray(at, at + len), z = b.indexOf(0); return dec.decode(z < 0 ? b : b.subarray(0, z)); };
/** A number as it stands there, or NaN. */
const octal = (h: Uint8Array, at: number, len: number) => { const t = text(h, at, len).trim(); return /^[0-7]{1,12}$/.test(t) ? parseInt(t, 8) : NaN; };
export class BadFile extends Error {}

/** The files in it, without their content. `most`: more are not looked at. */
export async function untar(file: Blob, most = 50_000): Promise<Entry[]> {
  const out: Entry[] = [];
  for (let at = 0, n = 0; at + BLOCK <= file.size; n++) {
    if (n >= most) throw new BadFile('There are too many parts in this file.');
    const h = new Uint8Array(await file.slice(at, at + BLOCK).arrayBuffer());
    if (h.every((x) => !x)) return out; // the end
    const sum = h.reduce((a, b, i) => a + (i >= 148 && i < 156 ? 32 : b), 0), size = octal(h, 124, 12);
    if (octal(h, 148, 8) !== sum || Number.isNaN(size)) throw new BadFile('This is not a file with recordings from Rattil.');
    at += BLOCK;
    if (at + size > file.size) throw new BadFile('This file is not complete.');
    const type = h[156];
    if (type === 0 || type === 48) out.push({ name: text(h, 0, 100), data: file.slice(at, at + size) });
    at += Math.ceil(size / BLOCK) * BLOCK;
  }
  // The last blocks are empty. Without them something was cut off.
  throw new BadFile(out.length ? 'This file is not complete.' : 'This is not a file with recordings from Rattil.');
}

/** The samples of a WAV file as Rattil writes it: one voice, 16 kHz, 16 bit. Null for any other. */
export function pcmIn(b: ArrayBuffer): Int16Array | null {
  const d = new DataView(b), word = (o: number) => String.fromCharCode(...new Uint8Array(b, o, 4));
  if (b.byteLength < 44 || word(0) !== 'RIFF' || word(8) !== 'WAVE') return null;
  let fits = false;
  for (let at = 12; at + 8 <= b.byteLength;) {
    const id = word(at), size = d.getUint32(at + 4, true), from = at + 8;
    if (from + size > b.byteLength) return null;
    if (id === 'fmt ') { if (size < 16 || d.getUint16(from, true) !== 1 || d.getUint16(from + 2, true) !== 1 || d.getUint32(from + 4, true) !== 16000 || d.getUint16(from + 14, true) !== 16) return null; fits = true; }
    if (id === 'data') return fits && size % 2 === 0 ? new Int16Array(b.slice(from, from + size)) : null;
    at = from + size + (size % 2);
  }
  return null;
}
