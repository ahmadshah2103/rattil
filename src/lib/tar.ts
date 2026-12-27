// Many files as one, in the oldest and simplest form there is: every system opens it, and tools for training read it file by file.
export interface Packed { name: string; data: Uint8Array<ArrayBuffer> }
const BLOCK = 512, enc = new TextEncoder();
/** `at`: when they were made, in milliseconds. */
export function tar(files: Packed[], at = Date.now()): Blob {
  const parts: BlobPart[] = [];
  for (const { name, data } of files) {
    const h = new Uint8Array(BLOCK), put = (o: number, t: string) => h.set(enc.encode(t), o), oct = (n: number, len: number) => `${n.toString(8).padStart(len - 1, '0')}\0`;
    if (enc.encode(name).length > 99) throw new Error('This name is too long.');
    put(0, name); put(100, oct(0o644, 8)); put(108, oct(0, 8)); put(116, oct(0, 8)); put(124, oct(data.length, 12)); put(136, oct(Math.floor(at / 1000), 12));
    put(148, '        '); put(156, '0'); put(257, 'ustar\x0000');
    put(148, `${h.reduce((a, b) => a + b, 0).toString(8).padStart(6, '0')}\0 `);
    parts.push(h, data, new Uint8Array((BLOCK - (data.length % BLOCK)) % BLOCK));
  }
  parts.push(new Uint8Array(BLOCK * 2));
  return new Blob(parts, { type: 'application/x-tar' });
}
