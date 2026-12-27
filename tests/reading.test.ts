// Transliteration and rules of well-known verses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { at, KEYS, readingAt, textAt, wordsAt } from './quran.ts';
import { PAUSE, signs } from '../src/lib/tajweed/text.ts';
import { LESSONS, wordsFor } from '../src/lib/lessons.ts';

const VERSES: [s: number, a: number, say: string, holds: string, bounces: number][] = [
  [1, 1, 'bi-smi llāhi r-raḥmāni r-raḥīm', 'tabii 2, tabii 2, arid 4', 0],
  [1, 7, 'ṣirāṭa lladhīna anʿamta ʿalayhim ghayri l-maghḍūbi ʿalayhim wa-la ḍ-ḍāllīn', 'tabii 2, tabii 2, tabii 2, lazim 6, arid 4', 0],
  [2, 1, 'alif lām mīm', 'lazim 6, idgham_shafawi 2, lazim 6', 0],
  [2, 18, 'ṣummum bukmun ʿumyun fa-hum lā yarjiʿūn', 'ghunnah 2, iqlab 2, ikhfa 2, tabii 2, arid 4', 0],
  [36, 1, 'yā sīn', 'tabii 2, lazim 6', 0],
  [75, 27, 'wa-qīla man rāq', 'tabii 2, arid 4', 1],
  [104, 4, 'kallā la-yumbadhanna fi l-ḥuṭamah', 'tabii 2, iqlab 2, ghunnah 2', 0],
  [108, 1, 'innā aʿṭaynāka l-kawthar', 'ghunnah 2, munfasil 4, tabii 2', 0],
  [110, 1, 'idhā jāʾa naṣru llāhi wa-l-fatḥ', 'tabii 2, muttasil 4, tabii 2', 0],
  [112, 1, 'qul huwa llāhu aḥad', 'tabii 2', 1],
  [112, 3, 'lam yalid wa-lam yūlad', 'tabii 2', 2],
  [113, 3, 'wa-min sharri ghāsiqin idhā waqab', 'ikhfa 2, tabii 2, tabii 2', 1],
];
for (const [s, a, say, holds, bounces] of VERSES) test(`${s}:${a} reads “${say}”`, () => {
  const r = readingAt(at(s, a));
  assert.equal(r.words.map((w) => w.say).join(' '), say);
  assert.equal(r.holds.map((h) => `${h.rule} ${h.target}`).join(', '), holds);
  assert.equal(r.phones.filter((p) => p.kind === 'bounce').length, bounces);
});

test('every verse can be read, and every word of it has a sound', () => {
  assert.equal(KEYS.length, 6236);
  for (let i = 0; i < KEYS.length; i++) for (const w of readingAt(i).words) assert.ok(w.say.trim(), KEYS[i].join(':'));
});

test('nothing of the text is lost on the way to the screen: every word and every sign after it', () => {
  const bare = (t: string) => t.replace(/[\s\u06DE\u06E9]/g, ''); // the signs for a rub and a sajdah are drawn on their own
  for (let i = 0; i < KEYS.length; i++) assert.equal(wordsAt(i).map((w) => w.text + signs(w)).join(''), bare(textAt(i)), KEYS[i].join(':'));
  const sakt = KEYS.flatMap((k, i) => (wordsAt(i).some((w) => w.sakt) ? [k.join(':')] : []));
  assert.deepEqual(sakt, ['18:1', '36:52', '69:28', '75:27', '83:14']);
  assert.ok(sakt.length && [...'\u06DC'].every((c) => PAUSE[c]));
});

test('each lesson has its rule in the verses to look through and in the verse to say', () => {
  // The lesson on stopping is about whole verses, not about a rule.
  for (const l of LESSONS.filter((x) => x.id !== 'stops')) for (const [s, a] of [...(l.find?.verses ?? []), l.say]) assert.ok(wordsFor(l, readingAt(at(s, a))).target.size, `${l.id} in ${s}:${a}`);
});
