// The Arabic course: the words and their parts, the cuts, the questions of the rules, and when something comes back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
(globalThis as { document?: unknown }).document ??= { baseURI: 'http://localhost/' };
const file = (n: string) => JSON.parse(readFileSync(new URL(`../public/data/${n}.json`, import.meta.url), 'utf8'));
const { setEnglish, setQuran, wordsOf, idx, ref, VERSES } = await import('../src/lib/quran.ts');
const { englishWords, missing } = await import('./private.ts');
const W = await import('../src/lib/arabic/word.ts');
setQuran(file('quran')); W.setArabic(file('arabic'));
const { A, brief, clause, done, does, eachBy, entriesOf, indexOf, label, meant, partsOf, past, place, placesOf, sense, stemOf, SUBJECT, verbOf } = W;
const { after, chance, gap, next } = await import('../src/lib/arabic/fsrs.ts');
const { AGAIN, isPassage, isRule, linkOf, MOST_NEW, nextOf, passageOf, PRAYER, ROUNDS, sorted, stepOf } = await import('../src/lib/arabic/course.ts');
const { knewAll, setMemory } = await import('../src/lib/arabic/memory.ts');
const { TONES, toneOf } = await import('../src/lib/arabic/tone.ts');
const { dice, exampleOf, freshOf, known, later, others, reviewOf, same, unitsOf } = await import('../src/lib/arabic/passage.ts');
const { nameOfRule, ruleOf, RULES, rulesAt, SIGN, tasksOf } = await import('../src/lib/arabic/rules.ts');
const none = missing('words'), words = none ? { words: [], said: {} } : await englishWords(); // tests that need them are left out without them
setEnglish(words);
const book = words.words.map((g) => g.split('|')), gloss = eachBy((v, w) => book[v][w] ?? '');
const STEPS = ROUNDS.flatMap((r) => r.steps);

test('every word of the Quran has its parts, and every part its letters', { skip: none }, () => {
  for (let v = 0; v < VERSES; v++) {
    const ws = wordsOf(v);
    assert.equal(A.lem[v].split(' ').length, ws.length, ref(v)); assert.equal(A.role[v].split(' ').length, ws.length, ref(v)); assert.equal(book[v].length, ws.length, ref(v));
    ws.forEach((x, w) => { const ps = partsOf(v, w); assert.ok(ps.length > 0 || (ref(v) === '37:130' && w === 2), `${ref(v)}/${w + 1}`); /* there the analysis takes two words for one */ for (const p of ps) assert.ok(p.a >= 0 && p.b < x.clusters.length, `${ref(v)}/${w + 1} ${p.code}`); });
  }
});
test('a phrase that stood under several words is shared out among them', { skip: none }, () => {
  for (const [k, t] of Object.entries(words.said)) { const [v, a] = k.split('.').map(Number), l = t.split('|'); assert.ok(l.length > 1 && a + l.length <= wordsOf(v).length, `${ref(v)} ${t}`); l.forEach((x, i) => { assert.ok(x.trim(), `${ref(v)} ${t}`); assert.equal(gloss(v, a + i), x, ref(v)); }); }
});
test('a verb says in English when, who and whom', () => {
  assert.equal(past('go away'), 'went away'); assert.equal(done('choose'), 'chosen'); assert.equal(does('carry'), 'carries'); assert.equal(place('ask forgiveness', 'him'), 'ask him for forgiveness'); assert.equal(place('bring out', 'them'), 'bring them out');
  assert.equal(clause('create', { tense: 'past', who: '3ms', passive: true }), `${SUBJECT['3ms']} was created`); assert.equal(clause('know', { tense: 'now', who: '3mp', passive: false }, 'لا'), 'they do not know');
});

test('the dictionary shows whole words, with a meaning each', () => {
  const bare = (t: string) => t.replace(/[\u0610-\u061A\u064B-\u0652\u0670\u06D6-\u06ED]/g, ''), OPEN = new Set('بنت أخت خيرات ملكوت طاغوت تابوت عنكبوت عفريت هيهات ياقوت'.split(' '));
  for (const [key, show, now, mean, kind] of A.words) {
    assert.ok(show.trim() && mean.trim() && label(mean) && (kind !== 'v' || brief(mean)), key);
    assert.doesNotMatch(label(mean) + brief(mean) + sense(mean).all.join(), /[[\]|]/, key); // words in [ ] only help to find the right sense
    for (const one of sense(mean).all) { const t = label(one); assert.ok(t && !/[:;]|^[,.)]|[,(]$|[\u0600-\u06FF]/.test(t) && t.split('(').length === t.split(')').length, `${key} ${t}`); }
    if (kind === 'v') { if (now) { assert.match(mean, /^to /, key); assert.match(bare(now), /^ي/, key); } }
    else if (kind === 'n' && bare(show).endsWith('ت')) assert.ok(key.split('|')[1].includes('ت') || OPEN.has(bare(show)), `${key} ${show}`); // “she” ends in ة, and only cut off words in an open ت
  }
});
test('a word has the sense that its verse is about', () => {
  // The last text is what a translation could say there.
  const at = (s: number, a: number, w: number, say: string) => label(A.words[entriesOf(idx(s, a), w - 1)[0]][3], say);
  for (const [s, a, w, is, say] of [[2, 60, 13, 'spring', 'springs'], [90, 8, 4, 'eye', 'two eyes'], [41, 34, 17, 'close friend', 'a close friend'], [13, 26, 6, 'to restrict, straiten', 'and He restricts'], [4, 15, 2, 'to commit, do', 'commit'], [2, 9, 5, 'not', 'and not'], [67, 5, 4, 'nearer, nearest, lower', 'the nearest'], [2, 85, 38, 'this world', 'of this world'], [19, 89, 2, 'to bring', 'you have brought'], [2, 11, 9, 'only', 'only'], [4, 78, 1, 'wherever', 'wherever']] as const) assert.equal(at(s, a, w, say), is, `${s}:${a}/${w}`);
});
test('whose verb it is, and what is done to whom', () => {
  const said = (s: number, a: number, w: number, say: string) => { const v = idx(s, a), i = w - 1; return partsOf(v, i).map((p) => meant(v, i, p, say)).join(' | '); }, who = (s: number, a: number, w: number) => verbOf(stemOf(idx(s, a), w - 1))!;
  // تَفْعَلُ is “you” as well as “she”: the open source confuses them, so what we put right stays right.
  for (const [s, a, w] of [[29, 8, 15], [9, 40, 20], [28, 88, 2], [31, 15, 13]]) assert.equal(who(s, a, w).who, '2ms', `${s}:${a}/${w}`);
  for (const [s, a, w] of [[3, 120, 2], [58, 1, 6], [63, 9, 5], [88, 11, 2]]) assert.equal(who(s, a, w).who, '3fs', `${s}:${a}/${w}`);
  for (const [s, a, w] of [[21, 47, 7], [36, 54, 3], [9, 35, 7]]) assert.ok(who(s, a, w).passive, `${s}:${a}/${w}`);
  for (const [s, a, w] of [[23, 82, 3], [7, 27, 14], [29, 18, 2]]) assert.ok(!who(s, a, w).passive, `${s}:${a}/${w}`);
  assert.equal(said(28, 11, 3, 'tell him'), 'tell! | you | him'); assert.equal(said(18, 16, 7, 'so take refuge'), 'so | take refuge! | you all'); assert.equal(who(79, 22, 3).tense, 'now'); assert.equal(who(9, 74, 20).tense, 'past');
});

test('every step has an address, and each way goes through all of them', () => {
  assert.equal(new Set(STEPS).size, STEPS.length);
  for (const id of STEPS) { assert.equal(stepOf(linkOf(id).split('/').pop()!), id); assert.ok(isRule(id) ? ruleOf(id) : passageOf(id) || PRAYER[id] || AGAIN[id], id); }
  assert.deepEqual(STEPS.filter(isRule).sort(), [...RULES].sort()); // a rule that nobody meets would be lost
  for (const r of RULES) assert.ok(SIGN[r] && nameOfRule(r), r);
  for (const route of ['both', 'meaning', 'system'] as const) {
    const seen: Record<string, number> = {};
    for (let id = nextOf(seen, route); id; id = nextOf(seen, route)) { assert.ok(!seen[id]); seen[id] = 1; }
    assert.equal(Object.keys(seen).length, STEPS.length, route);
    for (const r of ROUNDS) assert.deepEqual([...sorted(r.steps, route)].sort(), [...r.steps].sort());
  }
});
test('a passage brings few new words, and each has a meaning', { skip: none }, () => {
  setMemory([]);
  for (const id of sorted(STEPS, 'both').filter((x) => isPassage(x) && !AGAIN[x])) {
    const units = unitsOf(id, gloss), fresh = freshOf(units);
    assert.ok(units.length > 0 && fresh.length <= MOST_NEW, `${id}: ${fresh.length}`);
    for (const u of units) for (const x of u.items) { assert.ok(x.say.trim(), `${id} ${x.word.text}`); for (const k of x.keys) assert.ok(k >= 0 && k < A.alone && label(A.words[k][3]), `${id} ${x.word.text}`); }
    knewAll(fresh.map((f) => A.words[f.k][0]));
  }
  assert.equal(later().length, A.taught - A.alone);
  setMemory([]);
});
test('the texts of the prayer have a meaning for each word', { skip: none }, () => {
  for (const [id, p] of Object.entries(PRAYER)) unitsOf(id, gloss).forEach((u, i) => { const n = u.items.length; assert.equal(p.lines[i].say.split(' / ').length, n, `${id} ${i}`); assert.equal(p.lines[i].keys.split(' / ').length, n, `${id} ${i}`); assert.ok(u.whole && u.from); });
});
test('al-Fātiḥah taken apart has as many parts as it has words, within their letters', { skip: none }, () => {
  for (const id of Object.keys(AGAIN)) for (const u of unitsOf(id, gloss)) if (AGAIN[id].lines[u.v + 1]) for (const x of u.items) { assert.ok(x.hangs?.length, `${id} ${x.word.text}`); x.hangs!.forEach((h, i) => { assert.ok(h.say && h.a <= h.b && h.b < x.word.clusters.length, `${id} ${x.word.text} ${h.say}`); assert.equal(h.a, i ? x.hangs![i - 1].b + 1 : 0); }); }
});
test('every word of the course can be shown and asked for', { skip: none }, () => {
  setMemory([]); knewAll(A.words.slice(0, 200).map((w) => w[0]));
  for (let k = 0; k < A.taught; k++) {
    const rnd = dice(k), other = others(k, [], 3, rnd);
    assert.equal(other.length, 3, A.words[k][1]); for (const o of other) assert.ok(!same(o, k), `${A.words[k][1]}: ${A.words[o][3]}`); assert.equal(new Set(other.map((o) => label(A.words[o][3]))).size, 3);
    assert.ok(reviewOf(k, gloss, rnd).items.some((x) => x.keys.includes(k)), A.words[k][1]);
    if (k >= A.alone) assert.ok(exampleOf(k, gloss).items.some((x) => x.keys.includes(k)), A.words[k][1]);
  }
  setMemory([]);
});

test('a wrong answer never says anything improper of Allah, His messengers or what is holy', { skip: none }, () => {
  const taught = A.words.slice(0, A.taught), means = new Set(taught.map((w) => w[3])), at = (m: string) => taught.findIndex((w) => w[3] === m);
  for (const [name, l] of Object.entries(TONES)) for (const m of name === 'NEAR' ? (l as Set<string>[]).flatMap((x) => [...x]) : (l as Set<string>)) assert.ok(means.has(m), `${name}: no word means “${m}”`);
  const all = (k: number) => { const got = new Set<number>(); for (let seed = 1; seed <= 12; seed++) for (const near of [[], [at('Allah'), at('evil, worse'), at('Hell'), at('servant'), at('to lie')]]) others(k, near, 3, dice(seed * 97 + k)).forEach((x) => got.add(x)); return [...got]; };
  for (let k = 0; k < A.taught; k++) {
    const mine = toneOf(k), list = all(k), said = `${A.words[k][1]} ${A.words[k][3]}`;
    assert.ok(list.length >= 6, `${said}: always the same ${list.length}`);
    for (const x of list) {
      const its = toneOf(x), m = A.words[x][3];
      assert.ok(!['Allah', 'O Allah', 'god'].includes(m), `${said}: ${m}`);
      if (mine === 'his' || mine === 'fit') assert.ok(its === 'his' || its === 'fit', `${said}: ${m}`); else assert.notEqual(its, 'his', `${said}: ${m}`);
      if (mine === 'dear' || mine === 'plain') assert.notEqual(its, 'harsh', `${said}: ${m}`);
      if (mine === 'harsh') assert.ok(its === 'harsh' || its === 'plain', `${said}: ${m}`);
    }
  }
});

test('the examples of the rules have a meaning for each word', () => {
  for (const id of RULES) { const r = ruleOf(id)!; assert.ok(r.show.length > 1 && r.bank.length >= 8, id); for (const x of [...r.show, ...r.bank]) assert.ok(x.v >= 0 && x.a <= x.b && x.b < wordsOf(x.v).length, `${id} ${ref(x.v)}/${x.a + 1}`); for (const x of r.show) assert.equal(x.say.length, x.b - x.a + 1, `${id} ${ref(x.v)}/${x.a + 1}`); }
});
test('the questions of the rules have one right answer', () => {
  const texts = (c: ReturnType<typeof tasksOf>[number]['choices'][number]) => ('say' in c ? c.say : 'k' in c ? label(A.words[c.k][3]) : wordsOf(c.at.v).slice(c.at.a, c.at.b + 1).map((x) => x.text).join(' '));
  for (const id of RULES) for (let seed = 1; seed <= 25; seed++) {
    const list = tasksOf(id, 10, dice(seed), known);
    assert.ok(list.length >= 6, `${id}: ${list.length}`);
    for (const t of list) {
      const where = `${id} ${ref(t.at.v)}/${t.at.a + 1}`, all = t.choices.map(texts);
      assert.ok(t.ask.trim() && !/undefined|NaN|\?\?|[|~*@#_<>{}[\]]/.test(t.ask + (t.under ?? '') + all.join()), `${where}: ${t.ask} ${all.join(' | ')}`); // no signs of the notation either
      assert.ok(!/“[^”]*[\u0600-\u06FF]/.test(t.ask), `${where}: ${t.ask}`);
      if (t.tap) { assert.ok(t.tap.length > 0 && t.tap.every((w) => w >= t.at.a && w <= t.at.b), where); continue; }
      assert.ok(all.length >= 2 && all.length <= 4 && t.right >= 0 && t.right < all.length, `${where}: ${all.join(' | ')}`); assert.equal(new Set(all).size, all.length, `${where}: ${all.join(' | ')}`); assert.ok(all.every((x) => x.trim()), where);
    }
  }
});
test('the card of a word knows its family, its places and its rules', () => {
  const k = entriesOf(idx(1, 2), 0)[0];
  assert.equal(A.words[k][1], 'حَمْد'); assert.equal(placesOf(k).length, 43);
  A.words.forEach((x, i) => assert.equal(placesOf(i).length, x[5], x[1]));
  assert.deepEqual(rulesAt(idx(2, 25), 13).filter((r) => r === 'passive' || r === 'past'), ['past', 'passive']); // رُزِقُوا۟
  assert.ok(rulesAt(idx(1, 4), 2).includes('of') && rulesAt(idx(2, 3), 1).includes('forms') && rulesAt(idx(112, 1), 1).includes('alone'));
});
test('it is true how often a rule is met', () => {
  const n: Record<string, number> = {};
  for (let v = 0; v < VERSES; v++) for (let w = 0; w < A.lem[v].split(' ').length; w++) for (const id of rulesAt(v, w)) n[id] = (n[id] ?? 0) + 1;
  for (const id of RULES) { const said = ruleOf(id)!.count; if (said) assert.equal(n[id], said, id); }
});

test('what was learned comes back later and later, and sooner when it was forgotten', () => {
  // Reviews as [grade, days since the last one], and what ts-fsrs 5.4.2 makes of them.
  const cases: [[1 | 3 | 4, number][], number, number][] = [[[[3, 0], [3, 2], [3, 7], [3, 24]], 106.2865, 2.0975], [[[1, 0], [3, 1], [3, 1], [1, 4], [3, 1]], 2.0332, 8.7854], [[[4, 0], [3, 8], [1, 40], [3, 0], [3, 2]], 6.822, 7.0034]];
  for (const [list, s, d] of cases) { let t: { s: number; d: number } | null = null; for (const [g, days] of list) t = next(t, g, days); assert.ok(Math.abs(t!.s - s) < 1e-3 && Math.abs(t!.d - d) < 1e-3, `${t!.s} ${t!.d}`); }
  assert.ok(Math.abs(chance(10, 10) - 0.9) < 1e-9 && Math.abs(gap(10) - 10) < 1e-9);
  const evening = new Date(2026, 2, 3, 22, 30).getTime(), a = after(null, 3, evening, 0.5), b = after(a, 3, a.due + 36e5, 0.5), c = after(b, 1, b.due + 36e5, 0.5);
  assert.ok(a.due > evening && new Date(a.due).getHours() === 0 && b.due - a.due > a.due - evening && c.due - b.due < b.due - a.due && c.lost === 1 && c.n === 3);
});
test('a meaning can be found by its key, however its signs are ordered', () => {
  for (const k of [0, 5, 50, 500]) assert.equal(indexOf(A.words[k][0].normalize('NFD')), k);
  assert.ok(entriesOf(0, 0).length === 1);
});
