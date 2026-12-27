import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { idx, setQuran, wordsOf } from '../src/lib/quran.ts';
import { described, type Sample } from '../src/lib/samples.ts';
import { DEFAULT_WAY } from '../src/lib/tajweed/phonetize.ts';
import { tar } from '../src/lib/tar.ts';

setQuran(JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')));

test('a file of files can be opened by the tools everybody has', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tar-')), file = join(dir, 'x.tar'), sound = new Uint8Array(1500).map((_, i) => i % 251), words = new TextEncoder().encode('{"text":"قُلْ"}');
  writeFileSync(file, new Uint8Array(await tar([{ name: '1.wav', data: sound }, { name: '1.json', data: words }, { name: 'none', data: new Uint8Array(0) }], 1.7e12).arrayBuffer()));
  assert.deepEqual(execFileSync('tar', ['-tf', file]).toString().trim().split('\n'), ['1.wav', '1.json', 'none']);
  execFileSync('tar', ['-xf', file, '-C', dir]);
  assert.deepEqual(new Uint8Array(readFileSync(join(dir, '1.wav'))), sound);
  assert.equal(readFileSync(join(dir, '1.json'), 'utf8'), '{"text":"قُلْ"}');
});

test('a recording is described so that nobody needs the app to understand it', () => {
  const v = idx(112, 1), x: Sample = {
    id: 1.7e12, kind: 'heart', ears: 'a, b', way: DEFAULT_WAY, pace: 0.2, seconds: 4, words: [[v, -1, 0, 1, 1], [v, 0, 1, 1.5, 1], [v, 1, 1.5, 2, 0.5]],
    doubts: [{ v, w: 1, t: 1.6, kind: 'letter', mended: false, letter: 0, heard: 'ء' }], answers: [{ v, w: 1, is: 'right' }],
  };
  const y = described(x, 'abc');
  assert.deepEqual(y.words.map((w) => [w.surah, w.ayah, w.word]), [[112, 1, 0], [112, 1, 1], [112, 1, 2]]);
  assert.equal(y.words[0].text, undefined);
  assert.equal(y.words[1].text, wordsOf(v)[0].text);
  assert.deepEqual([y.doubted[0].word, y.doubted[0].letter, y.doubted[0].heard, y.answers[0].is, y.voice], [2, 1, 'ء', 'right', 'abc']);
});
