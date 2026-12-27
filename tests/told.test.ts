// Meanings that learners write or say in their own words.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { SAME } from '../src/lib/arabic/same.ts';
import { isMeant, sayings } from '../src/lib/arabic/told.ts';
import { A, eachBy, entriesOf, setArabic } from '../src/lib/arabic/word.ts';
import { setEnglish, setQuran } from '../src/lib/quran.ts';
import { englishWords, missing } from './private.ts';

const read = (f: string) => JSON.parse(readFileSync(join(import.meta.dirname, '../public/data', f), 'utf8'));
setQuran(read('quran.json'));
setArabic(read('arabic.json'));
const none = missing('words'), words = none ? null : await englishWords();
if (words) setEnglish(words);
const gloss = eachBy((v, w) => words?.words[v].split('|')[w] ?? '');
const find = (mean: string) => { const k = A.words.findIndex((w) => w[3] === mean); assert.ok(k >= 0, `no word means “${mean}”`); return k; };

/** What the dictionary says | right answers | wrong ones, and some of them look or sound alike. */
const TOLD = `
name | name, names, the name, nmae, in the name | noun, number, lord, nothing
mercy | mercy, the mercy, mercey, his mercy | mercenary, forgiveness, praise
lord | lord, my lord, our Lord, LORD | load, king
day | day, days | night, daylight saving time, today is good
to worship | worship, worships, we worship, worshipped, to worhsip | ask, to pray for rain
to guide | guide us, guided, guidance | hide, to go
path | path, way, road | bath, past, truth
straight | straight, strait, upright | street, strange
to disbelieve, be ungrateful | disbelieve, deny, ungrateful, reject faith | believe, to be grateful
no, not | no, not, don't, never | yes, now, know
from, of | from, of, than | form, to, off
him, his, it | him, his, it | her, he, them
who, whoever | who, whoever, those who | what, why
indeed | indeed, surely, verily, truly | in deed not, need, if
to say | said, he said, they say, tell | see, sat, pay
to create | create, created, he created, creation | crate, great, destroy
earth, land | earth, land, ground | birth, heart, sand
punishment | punishment, torment, punish, chastisement | reward, publishing
heart | heart, hearts, hart | hear, heard, heat, earth
patience | patience, patient | patent leather, peace
to be patient | patient, be patient, persevere | impatient, sick
to send down | send down, sent down, revealed, he sent down | send, come down, sit down
prophet | prophet, prophets, profit | propeller, poet
people | people, mankind, folk | purple, animal
knowledge | knowledge, to know, knowlege | now, college
truth, right | truth, right, true | wrong, lie, tooth
Abraham | abraham, ibrahim | moses, adam
to forgive | forgive, forgiven, forgave, pardon | forget, give
except | except, but, unless | accept, expect
to see | see, saw, he sees, seen | sea monster, say, set
to create | it means to create, um… create, I think it's created | it means, maybe, I think so
mercy | is it mercy or grace, joy or mercy | it means joy`;

test('what means the same is right, however it is put, and what only looks alike is not', () => {
  // What a translation says counts, too. Here it is one of our own, in which every path is called a way.
  const path = find('path'), own = (v: number, w: number) => (entriesOf(v, w)[0] === path ? 'the way' : ''), wrong: string[] = [];
  for (const line of TOLD.trim().split('\n')) {
    const [mean, yes, no] = line.split('|').map((x) => x.trim()), k = find(mean);
    for (const t of yes.split(',')) if (!isMeant(t.trim(), k, undefined, own)) wrong.push(`${mean}: “${t.trim()}” was not taken`);
    for (const t of no.split(',')) if (isMeant(t.trim(), k, undefined, own)) wrong.push(`${mean}: “${t.trim()}” was taken`);
  }
  assert.deepEqual(wrong, []);
});

test('the meaning that the dictionary shows is right for every word, and so is all that the microphone listens for', { skip: none }, () => {
  const wrong: string[] = [];
  A.words.slice(0, A.taught).forEach((w, k) => {
    if (!isMeant(w[3], k, undefined, gloss)) wrong.push(w[3]);
    const said = sayings(k, undefined, gloss);
    if (!said.length) wrong.push(`nothing to say for “${w[3]}”`);
    for (const t of said) if (!isMeant(t, k, undefined, gloss)) wrong.push(`${w[3]}: ${t}`);
  });
  assert.deepEqual(wrong, []);
});

test('words of the same meaning stand once in their list', () => {
  const heads = SAME.trim().split('\n').map((l) => l.split(':')[0]);
  assert.equal(new Set(heads).size, heads.length);
});
