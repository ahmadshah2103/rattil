// A parcel is one file with many parts, each packed by itself: a book comes over the line at once, and a chapter opens without unpacking the rest.
// Four bytes say how long the list of parts is, then comes the list as JSON, then the parts one after the other.
const text = new TextEncoder();

/** Parts that are packed already (gzip). Written by the job that prepares the data (server/jobs). */
export function wrap(parts: [name: string, packed: Uint8Array][]): Uint8Array<ArrayBuffer> {
  let at = 0;
  const list = text.encode(JSON.stringify(Object.fromEntries(parts.map(([n, p]) => [n, [at, at += p.length]])))), out = new Uint8Array(4 + list.length + at);
  new DataView(out.buffer).setUint32(0, list.length, true); out.set(list, 4);
  at = 4 + list.length; for (const [, p] of parts) { out.set(p, at); at += p.length; }
  return out;
}
export type Parts = Record<string, [from: number, to: number]>;
/** The list of what is in it. Throws when it is no parcel, or not all of it. */
export function listed(b: Uint8Array): { parts: Parts; from: number } {
  const n = b.length > 4 ? new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(0, true) : 0;
  if (!n || 4 + n > b.length) throw new Error('This is no parcel.');
  const parts = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as Parts, from = 4 + n;
  if (Object.values(parts).some(([a, z]) => !(a >= 0 && z >= a && from + z <= b.length))) throw new Error('A part is missing.');
  return { parts, from };
}
/** One part, unpacked. */
export async function unwrap<T>(b: Uint8Array<ArrayBuffer>, name: string): Promise<T> {
  const { parts, from } = listed(b), p = Object.hasOwn(parts, name) ? parts[name] : null;
  if (!p) throw new Error(`There is no ${name} in it.`);
  return new Response(new Blob([b.subarray(from + p[0], from + p[1])]).stream().pipeThrough(new DecompressionStream('gzip'))).json() as Promise<T>;
}
