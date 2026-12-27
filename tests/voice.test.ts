// The teacher's recordings, and the tables and questions made from them.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { UNITS } from '../src/lib/lessons.ts';
import { LETTERS } from '../src/lib/letters.ts';
import { setQuran, wordsOf } from '../src/lib/quran.ts';
import { quiz } from '../src/lib/quiz.ts';
import { allSyllables, chartsOf, nameOf, spoken, syllablesOf, wordsWith, type Sound } from '../src/lib/voice.ts';

const root = join(import.meta.dirname, '..'), folder = join(root, 'public/voice');
setQuran(JSON.parse(readFileSync(join(root, 'public/data/quran.json'), 'utf8')));
const KINDS = ['short', 'long', 'glide', 'tanwin'] as const;
const all = (): Sound[] => [...LETTERS.map(nameOf), ...KINDS.flatMap(allSyllables), ...spoken()];

test('every sound has its recording, and every recording is used', () => {
  const ids = all().map((x) => x.id), files = readdirSync(folder).map((f) => f.replace('.mp3', ''));
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(files.sort(), [...ids].sort());
});

test('a word stands in the Quran as it is shown', () => {
  for (const x of spoken()) assert.equal(wordsOf(x.verse)[x.w].text, x.ar, x.id);
});

test('each letter has its name, its vowels and words that contain it', () => {
  for (const l of LETTERS) {
    const words = wordsWith(l);
    assert.ok(words.length >= 2, `${l.name}: ${words.length} words`);
    assert.equal(new Set(words.map((x) => x.id)).size, words.length);
    assert.equal(syllablesOf(l, 'short').length, l.ar === 'ا' ? 0 : 3);
  }
});

test('the tables fit their units', () => {
  for (const u of UNITS) {
    const charts = chartsOf(u.id);
    assert.ok(charts.length, u.id);
    if (charts.length > 1) assert.equal(charts.length, u.body.length, `${u.id}: one sentence for each table`);
    for (const c of charts) {
      assert.ok(c.sets.length > 5, `${u.id} ${c.name}`);
      assert.equal(new Set(c.sets.map((x) => x.length)).size, 1);
      for (const x of c.sets.flat()) assert.ok(x && existsSync(join(folder, `${x.id}.mp3`)), x.id);
    }
  }
});

test('every question has one right answer among different ones, and a recording that says it', () => {
  const known = new Map(all().map((x) => [x.id, x]));
  for (const u of UNITS) for (let round = 0; round < 60; round++) {
    const list = quiz(u.id);
    assert.equal(list.length, 8, u.id);
    for (const q of list) {
      const shown = q.options.map((o) => o.ar ?? o.la), x = known.get(q.sound);
      assert.ok(x, `${u.id}: ${q.sound}`);
      assert.equal(new Set(shown).size, shown.length, `${u.id}: ${shown.join(' ')}`);
      assert.ok(shown.length >= 3, `${u.id}: ${q.ask} ${shown.join(' ')}`);
      assert.ok(q.options[q.right], u.id);
      if (!'letters shapes'.includes(u.id)) assert.ok([x.ar, x.la].includes(shown[q.right]!), `${u.id}: ${shown[q.right]} is not ${x.ar}`);
      else assert.ok(LETTERS.some((l) => nameOf(l).id === q.sound && [l.ar, l.la].includes(shown[q.right]!)), `${u.id}: ${shown[q.right]}`);
    }
  }
});

test('the name of Allah is not misread for an exercise', () => {
  for (let round = 0; round < 400; round++) for (const q of quiz('double')) assert.ok(!/ل\u0651[\u064E\u0670]*ه/.test(q.ar ?? ''), q.ar);
});
