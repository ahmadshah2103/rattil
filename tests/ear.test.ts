// The listener for English meanings, in the build for browsers. The recordings are from Speech Commands (Pete Warden, Google, CC BY 4.0), “Allah” is
// from LibriSpeech (CC BY 4.0), and “prophet” from Common Voice (CC0).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, test } from 'node:test';
import * as ort from 'onnxruntime-web/wasm';
import { Ear } from '../src/lib/ear/ear.ts';
import { expected, misread, named } from '../src/lib/ear/names.ts';
import { Reading } from '../src/lib/ear/reader.ts';

const bytes = (f: string) => { const b = readFileSync(join(import.meta.dirname, f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer; };
/** The samples of a recording with 16 bits each, which begin after 44 bytes. */
const wav = (name: string) => Float32Array.from(new Int16Array(bytes(`english/${name}.wav`), 44), (v) => v / 32768);
let ear: Ear;
before(async () => { ort.env.wasm.numThreads = 1; ort.env.logLevel = 'error'; ear = await Ear.open(new Uint8Array(bytes('../public/model/english.onnx')), bytes('../public/model/english.bin')); });
async function hear(x: Float32Array, phrases: string[]) {
  ear.reset();
  const r = new Reading(ear.reader, phrases);
  ear.push(x); ear.push(new Float32Array(9600));
  while (await ear.step(r)) { /* until all was heard */ }
  const best = r.closest();
  return { text: r.free(), fits: best && best.by >= 0 ? best.text : null, quiet: r.quiet };
}
const near = (x: Float32Array, by: number) => x.map((v) => v * by);

test('a phrase is cut into the units of the model, and put together again', () => {
  for (const t of ['mercy', 'he created', 'the day of judgement', "don't", 'those who do good']) assert.equal(ear.reader.textOf(ear.reader.unitsOf(t)!), t);
});
test('a word is recognised, loud or soft, and nothing else is taken for it', async () => {
  const ALL = ['house', 'happy', 'three', 'go'];
  for (const by of [1, 0.03]) for (const word of ALL) {
    const own = await hear(near(wav(word), by), [word, `the ${word}`]);
    assert.equal(own.fits, word, `${word}, times ${by}: ${own.text}`);
    assert.equal((await hear(near(wav(word), by), [...ALL.filter((x) => x !== word), 'mercy', 'he created'])).fits, null, `${word}, times ${by}`);
  }
});
test('Allah and a prophet are written as what they are, not as a law and profit', async () => {
  for (const word of ['allah', 'prophet']) {
    const x = wav(word), plain = new Reading(ear.reader, [], []);
    ear.reset(); ear.push(x); ear.push(new Float32Array(9600));
    while (await ear.step(plain)) { /* until all was heard */ }
    assert.doesNotMatch(plain.free(), new RegExp(word), 'the model on its own');
    const h = await hear(x, [word]);
    assert.match(h.text, new RegExp(`^${word}`)); assert.equal(h.fits, word);
    assert.equal((await hear(x, ['mercy', 'he created'])).fits, null);
  }
});
test('the names keep apart from real words', () => {
  for (const [said, phrases, shown] of [
    ['a law', ['mercy'], 'Allah'], ['by a law', ['god'], 'by Allah'], ['a law', ['law', 'a law'], 'a law'], ['because a law has nothing', [], 'because a law has nothing'], ['a lawyer', [], 'a lawyer'],
    ['the profit', ['messenger'], 'the prophet'], ['profit', ['to bring profit'], 'profit'], ['arms', ['hands'], 'arms'], ['arms', ['zakat', 'alms'], 'alms'], ['koran', ['book'], 'Quran'],
  ] as [string, string[], string][]) assert.equal(named(said, phrases), shown, `${said}, where ${phrases} may be said`);
  assert.ok(misread('of Allah').includes('of a law')); assert.deepEqual(misread('mercy'), []);
  assert.ok(!expected(['to bring profit']).includes('prophet')); assert.ok(expected(['zakat, alms']).includes('alms')); assert.ok(!expected(['hands']).includes('alms'));
});
test('silence and noise are no words', async () => {
  const noise = (a: number, f = (_: number) => 1) => Float32Array.from({ length: 32000 }, (_, i) => (Math.random() * 2 - 1) * a * f(i));
  const breath = (i: number) => Math.max(0, Math.sin((i / 16000) * Math.PI / 1.2)) ** 2;
  for (const x of [new Float32Array(32000), noise(1e-3), noise(0.03), noise(0.03, breath)]) { const h = await hear(x, ['mercy', 'and', 'so']); assert.equal(h.text, ''); assert.equal(h.fits, null); }
});
