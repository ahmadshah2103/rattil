// What a word means in the form in which it stands, and the answers that are offered beside it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { idx, ref, setQuran, wordsOf } from '../src/lib/quran.ts';
import { A, lemOf, placesOf, setArabic } from '../src/lib/arabic/word.ts';
import { bitsOf, says, several, shapeOf } from '../src/lib/arabic/form.ts';
import { dice, others, unitsOf } from '../src/lib/arabic/passage.ts';
import { isName, otherName, sayName } from '../src/lib/arabic/names.ts';
import { toneOf, TONES } from '../src/lib/arabic/tone.ts';
import { PRAYER } from '../src/lib/arabic/course.ts';

const read = (f: string) => JSON.parse(readFileSync(new URL(`../public/data/${f}`, import.meta.url), 'utf8'));
const none = !existsSync(new URL('../public/data/arabic.json', import.meta.url));
if (!none) { setQuran(read('quran.json')); setArabic(read('arabic.json')); }
const bare = (t: string) => t.replace(/\u0671|\u0640?\u0670/g, 'ا').replace(/[^\u0621-\u063A\u0641-\u064A]/g, '');
/** What the word means that is written so, without signs, in this verse. `say`: what stands under it there. */
const right = (s: number, a: number, word: string, say: string) => {
  const v = idx(s, a), w = wordsOf(v).findIndex((x) => bare(x.text) === word), keys = lemOf(v)[w];
  assert.ok(w >= 0, `${s}:${a} ${word}: ${wordsOf(v).map((x) => bare(x.text)).join(' ')}`);
  return says(keys[0], shapeOf({ word: wordsOf(v)[w], v, w, keys, say }, keys[0]), say);
};

test('a verb says who does it, when, and to whom', { skip: none }, () => {
  assert.equal(right(2, 6, 'كفروا', 'disbelieve[d]'), 'they disbelieved');
  assert.equal(right(1, 5, 'نعبد', 'we worship'), 'we worship');
  assert.equal(right(1, 6, 'اهدنا', 'Guide us'), 'guide us!');
  assert.equal(right(2, 3, 'رزقناهم', 'We have provided them'), 'We provided for them');
  assert.equal(right(2, 25, 'رزقوا', 'they are provided'), 'they were provided for');
  assert.equal(right(3, 97, 'كفر', 'disbelieved'), 'disbelieved'); assert.equal(right(3, 97, 'كفر', 'disbelieves'), 'disbelieves');
  assert.equal(right(18, 47, 'وحشرناهم', 'and We will gather them'), 'We will gather them');
  assert.equal(right(20, 32, 'وأشركه', 'And make him share'), 'let him share!');
  assert.equal(right(6, 80, 'أتحاجونى', 'Do you argue with me'), 'you argue with me');
  assert.equal(right(55, 50, 'تجريان', 'flowing'), 'they flow');
});
test('the one who does it is not said twice when he is named beside the verb', { skip: none }, () => {
  assert.equal(right(2, 26, 'فيقولون', 'they say'), 'they say'); assert.equal(right(5, 109, 'يجمع', '(Allah) gathers'), 'gathers'); assert.equal(right(2, 7, 'ختم', 'has set a seal'), 'sealed');
});
test('a noun says how many there are, and whose they are', { skip: none }, () => {
  assert.equal(right(2, 7, 'قلوبهم', 'their hearts'), 'their hearts');
  assert.equal(right(1, 2, 'العالمين', 'of the universe'), 'the worlds');
  assert.deepEqual(['one who denies', 'bringer of good news', 'body', 'wife', 'people', 'owner of', 'one mindful of Allah', 'gathering, host'].map((x) => several(x.split(',')[0])), ['those who deny', 'bringers of good news', 'bodies', 'wives', 'people', 'owners of', 'those mindful of Allah', 'gatherings']);
});
test('the words of the prayer have their forms as well', { skip: none }, () => {
  const all = Object.keys(PRAYER).flatMap((id) => unitsOf(id, () => '')).flatMap((u) => u.items).flatMap((x) => x.keys.filter((k) => A.words[k][4] === 'v' || A.words[k][4] === 'n').map((k) => [x.say, says(k, shapeOf(x, k), x.say)]));
  for (const [say, is] of all) assert.ok(!is.startsWith('to '), `${say}: ${is}`);
  const has = (x: string) => assert.ok(all.some(([, is]) => is === x), `${x} is not among ${[...new Set(all.map((y) => y[1]))].join(' | ')}`);
  for (const x of ['I bear witness', 'my Lord', 'our Lord', 'His servant', 'His messenger', 'His blessings', 'the greetings', 'bless!', 'You blessed']) has(x);
});

/** Each word of the course at up to six of its places. */
const PLACES = none ? [] : Array.from({ length: A.taught }, (_, k) => { const all = placesOf(k), step = Math.max(1, Math.floor(all.length / 6)); return all.filter((_, i) => i % step === 0).slice(0, 6).map(([v, w]) => ({ k, v, w })); }).flat();
test('the form never tells which answer is right', { skip: none }, () => {
  const form = (t: string) => (/!$/.test(t) ? 'do' : /^(to|he|He|she|it|they|we|We|I|you|You|let|the|his|His|her|its|their|our|Our|my|My|your|Your|two) /.exec(t)?.[1] ?? '');
  for (const { k, v, w } of PLACES) {
    const x = { word: wordsOf(v)[w], v, w, keys: lemOf(v)[w], say: '' }, s = shapeOf(x, k), other = others(k, [], 3, dice(k + w), s), all = [k, ...other].map((n) => says(n, s)); const where: string = `${ref(v)}/${w + 1} ${all.join(' | ')}`;
    assert.equal(other.length, 3, where); assert.equal(new Set(all).size, 4, where);
    if (s && 'verb' in s) { for (const t of all) assert.equal(form(t), form(all[0]), where); if (s.whom) for (const t of all.slice(1)) assert.ok(t.includes(s.whom), where); }
    else if (s && 'whose' in s && s.whose) for (const t of all) assert.ok(t.startsWith(s.whose), where);
  }
});
test('with somebody who does it, a wrong answer is still never improper', { skip: none }, () => {
  const { TOWARDS, BELONGS } = TONES;
  for (const { k, v, w } of PLACES) {
    const x = { word: wordsOf(v)[w], v, w, keys: lemOf(v)[w], say: '' }, s = shapeOf(x, k);
    if (!s) continue;
    for (const o of others(k, [], 3, dice(k * 3 + w), s)) {
      if ('name' in s) continue; // names of Allah, and nothing else
      const its = toneOf(o), m = A.words[o][3]; const where: string = `${ref(v)}/${w + 1}: ${says(o, s)}`;
      if ('verb' in s) {
        if (s.him !== 'no') assert.ok(TOWARDS.has(m), where);
        else if (s.doer === 'His') assert.ok(its === 'his' || its === 'fit', where);
        else if (s.doer === 'maybe') assert.equal(its, 'fit', where);
        else { assert.notEqual(its, 'his', where); if (!/p$/.test(s.verb.who)) assert.notEqual(its, 'harsh', where); }
      } else if (s.owner !== 'no') assert.ok(BELONGS.has(m), where);
    }
  }
});

/** The parts of a word, as `letters=meaning`, the small ones in brackets. */
const parts = (s: number, a: number, w: number, say: string) => {
  const v = idx(s, a), x = { word: wordsOf(v)[w - 1], v, w: w - 1, keys: lemOf(v)[w - 1], say }, cs = x.word.clusters;
  return bitsOf(x)?.map((b) => { const t = `${bare(x.word.text.slice(cs[b.a].from, cs[b.b].to))}=${b.say}`; return b.keys.length ? t : `(${t})`; }).join(' ') ?? null;
};
test('what is joined to a word hangs from its own letters, and only the word itself is asked for', () => {
  assert.equal(parts(88, 23, 4, 'and disbelieves'), '(و=and) كفر=disbelieves');
  assert.equal(parts(1, 5, 3, 'and You Alone'), '(و=and) إياك=You Alone');
  assert.equal(parts(114, 1, 3, 'in (the) Lord'), '(ب=in) رب=(the) Lord');
  assert.equal(parts(1, 7, 4, 'on them'), 'علي=on (هم=them)');
  assert.equal(parts(2, 10, 7, 'and for them'), '(و=and) (ل=for) هم=them');
  assert.equal(parts(2, 34, 6, '[so] they prostrated'), '(ف=so) سجدوا=they prostrated');
  assert.equal(parts(24, 45, 17, 'and of them'), '(و=and) من=of (هم=them)');
});
test('what a translation does not say apart stays together', () => {
  assert.equal(parts(1, 2, 3, 'Lord'), null);
  assert.equal(parts(2, 65, 1, 'And indeed'), '(و=And) لقد=indeed');
  assert.equal(parts(55, 13, 1, 'So which'), '(ف=So) بأى=which');
  assert.equal(parts(2, 7, 3, 'their hearts'), null);
  assert.equal(parts(88, 23, 4, ''), null);
});
test('every word of the Quran falls into parts that follow one another', () => {
  for (let v = 0; v < 6236; v++) lemOf(v).forEach((keys, w) => {
    const word = wordsOf(v)[w], cut = bitsOf({ word, v, w, keys, say: 'and so for them they gave it' });
    if (cut) { assert.deepEqual(cut.flatMap((b) => b.keys), keys, ref(v)); assert.equal(cut[cut.length - 1].b, word.clusters.length - 1, ref(v)); cut.forEach((b, i) => assert.ok(b.say && b.b >= b.a && b.a === (i ? cut[i - 1].b + 1 : 0), ref(v))); }
  });
});

test('a name of Allah is asked for as a name, beside other names', { skip: none }, () => {
  assert.equal(right(59, 23, 'المؤمن', 'the Giver of Security'), 'the Giver of Security'); assert.equal(right(59, 23, 'السلام', 'the Giver of Peace'), 'the Giver of Peace');
  assert.equal(right(59, 24, 'العزيز', '(is) the All-Mighty'), 'the Almighty'); assert.equal(right(2, 209, 'عزيز', '(is) All-Mighty'), 'Almighty');
  assert.equal(right(12, 30, 'العزيز', 'Aziz'), 'mighty'); assert.equal(right(9, 71, 'والمؤمنون', 'And the believing men'), 'the believers'); // of people
  const ks = new Map(A.words.map((w, k) => [w[0].split('|')[0], k])), v = idx(59, 23);
  for (const [w, k] of lemOf(v).map((l, w) => [w, l[0]])) {
    const s = shapeOf({ word: wordsOf(v)[w], v, w, keys: [k], say: '' }, k);
    if (s && 'name' in s) for (const o of others(k, [], 3, dice(w), s)) assert.ok(isName(o, idx(59, 23), '') || sayName(o), says(o, s));
  }
  assert.ok(otherName(ks.get('عَزِيز')!, ks.get('حَكِيم')!, true)); assert.ok(!otherName(ks.get('خالِق')!, ks.get('بارِئ')!, true)); // “Creator” and “Maker”
});
