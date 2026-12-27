// The words that are said one by one in the Arabic course.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { idx, setQuran, wordsOf } from '../src/lib/quran.ts';
import { alone, spokenOf } from '../src/lib/spoken.ts';
import { wanted } from '../scripts/word-list.ts';

const root = join(import.meta.dirname, '..'), folder = join(root, 'public/words'), ids: string[] = JSON.parse(readFileSync(join(root, 'src/lib/spoken.json'), 'utf8'));
setQuran(JSON.parse(readFileSync(join(root, 'public/data/quran.json'), 'utf8')));

test('every word has its recording, and every recording is used', () => {
  assert.deepEqual(readdirSync(folder).sort(), ids.map((id) => `${id}.mp3`).sort());
  for (const id of ids) assert.ok(statSync(join(folder, `${id}.mp3`)).size > 1000, id);
});

test('each sounds different from the others, and is found again', () => {
  const says = ids.map((id) => { const [s, a, w] = id.split('-').map(Number); return alone(wordsOf(idx(s, a))[w]); });
  assert.equal(new Set(says).size, says.length);
  const [s, a, w] = ids[100].split('-').map(Number);
  assert.equal(spokenOf(wordsOf(idx(s, a))[w]), `words/${ids[100]}`);
});

test('nearly every word of the course has one', () => {
  const must = wanted(0), without = must.filter((x) => !spokenOf(wordsOf(x.at[0][0])[x.at[0][1]]));
  assert.ok(must.length > 3000 && without.length < must.length * 0.01, `${without.length} of ${must.length}`);
});
