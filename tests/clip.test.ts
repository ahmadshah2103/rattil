import { test } from 'node:test';
import assert from 'node:assert/strict';
import { framesOf, pcmFile, sliced, wavOf } from '../src/lib/clip.ts';

/** Frames of 64 kbit/s and 22050 Hz, as in most of the recitations, each filled with its number. */
function file({ tag = 0, info = false, crc = 0, n = 100 } = {}) {
  const size = Math.floor((72 * 64000) / 22050), out: number[] = [];
  if (tag) { const len = tag - 10; out.push(0x49, 0x44, 0x33, 3, 0, 0, 0, 0, len >> 7, len & 127, ...Array(len).fill(0xaa)); }
  const frame = (k: number) => [0xff, crc ? 0xf2 : 0xf3, 0x80, 0x40, ...Array(size - 4).fill(k)];
  if (info) {
    const f = frame(0), at = 4 + 17 + (crc === 2 ? 2 : 0), put = (k: number, t: string) => [...t].forEach((c, i) => { f[k + i] = c.charCodeAt(0); });
    put(at, 'Info'); f[at + 7] = 0; put(at + 8, 'LAME'); // 576 samples of its own, so 1105 with those of the decoder
    f[at + 8 + 21] = 576 >> 4; f[at + 8 + 22] = (576 & 15) << 4;
    out.push(...f);
  }
  for (let k = 1; k <= n; k++) out.push(...frame(k));
  return Uint8Array.from(out);
}
test('the frames of a recording are found, behind a tag and behind the notes about the file', () => {
  const plain = framesOf(file())!, noted = framesOf(file({ tag: 300, info: true }))!;
  assert.deepEqual([plain.at.length, plain.rate, plain.per, plain.skip, plain.at[0]], [100, 22050, 576, 0, 0]);
  assert.deepEqual([noted.at.length, noted.skip], [100, 1105]);
  assert.equal(file({ tag: 300, info: true })[noted.at[0] + 4], 1, 'the first is the first with sound');
  assert.equal(framesOf(new Uint8Array(500)), null);
  // Files with checksums: some leave room for one before the notes, and some, like those of Alafasy, do not.
  for (const crc of [1, 2]) assert.deepEqual([framesOf(file({ info: true, crc }))!.skip, framesOf(file({ info: true, crc }))!.at.length], [1105, 100]);
});
test('a piece has the frames that are asked for, and some before them', () => {
  const b = file({ info: true }), f = framesOf(b)!, { bytes, from } = sliced(b, f, 1, 1.5), first = bytes[4], last = bytes[bytes.length - 1];
  const time = (k: number) => ((k - 1) * 576 - 1105) / 22050; // when frame k begins
  assert.ok(Math.abs(from - time(first)) < 1e-9);
  assert.ok(from < 1 - 0.25 && time(last + 1) > 1.5 + 0.05);
  assert.equal(sliced(b, f, 0, 0.1).bytes[4], 1);
  const end = sliced(b, f, 2, 99).bytes;
  assert.equal(end[end.length - 1], 100);
});
test('the file that is played has a quiet moment ahead, and every sample after it', async () => {
  const x = Float32Array.from({ length: 1000 }, (_, i) => Math.sin(i / 5) * 0.5), c = { parts: [x], rate: 8000, t0: 0, t1: 0.125 };
  const all = await wavOf(c, 0.1).arrayBuffer(), v = new DataView(all), pcm = new Int16Array(all, 44);
  assert.deepEqual([v.getUint32(24, true), v.getUint16(22, true), v.getUint32(40, true)], [8000, 1, 1800 * 2]);
  assert.ok(pcm.subarray(0, 800).every((s) => Math.abs(s) === 1));
  for (let i = 0; i < 1000; i++) assert.ok(Math.abs(pcm[800 + i] - x[i] * 32767) <= 1.1);
  const soft = new Int16Array(await wavOf(c, 0, 0.01, 0.03).arrayBuffer(), 44);
  assert.ok(Math.abs(soft[1]) < Math.abs(pcm[801]) && Math.abs(soft[500] - pcm[1300]) <= 1);
  assert.ok(Math.abs(soft[998]) < 60 && Math.abs(soft[880]) < Math.abs(pcm[1680]) * 0.7);
  const two = new DataView(await wavOf({ ...c, parts: [x, x] }, 0).arrayBuffer());
  assert.deepEqual([two.getUint16(22, true), two.getUint32(28, true)], [2, 32000]);
  assert.equal(pcmFile(new Int16Array(16000)).size, 44 + 32000);
});
