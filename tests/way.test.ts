// The way through a lesson: what is open, what comes back, and what is left of it for another day.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
(globalThis as { document?: unknown }).document ??= { baseURI: 'http://localhost/' };
const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
const file = (n: string) => JSON.parse(readFileSync(new URL(`../public/data/${n}.json`, import.meta.url), 'utf8'));
const { setEnglish, setQuran } = await import('../src/lib/quran.ts'), { englishWords, missing } = await import('./private.ts'), W = await import('../src/lib/arabic/word.ts');
setQuran(file('quran')); W.setArabic(file('arabic'));
const { A, eachBy, indexOf } = W;
const { begin, doorOf, forgetLeft, got, isLeft, leave, leftAt, on, put, shareOf, stagesOf, to } = await import('../src/lib/way.ts');
const { afterTest, anew, broughtBy, fits, repeat, stageOf, startOf, testOf } = await import('../src/lib/arabic/moves.ts');
const { AGAIN, isPassage, PRAYER, ROUNDS } = await import('../src/lib/arabic/course.ts');
const { knewAll, setMemory } = await import('../src/lib/arabic/memory.ts');
const { dice, unitsOf } = await import('../src/lib/arabic/passage.ts');
const none = missing('words'), words = none ? { words: [], said: {} } : await englishWords(); // tests that need them are left out without them
setEnglish(words);
const book = words.words.map((g) => g.split('|')), gloss = eachBy((v, w) => book[v]?.[w] ?? '');
const PASSAGES = ROUNDS.flatMap((r) => r.steps).filter(isPassage), names = (id: string, done = false) => stagesOf(startOf(id, unitsOf(id, gloss), done, dice(1)).way.moves, stageOf).map((s) => s.name);

test('only what was tried is open, and it stays open', () => {
  let w = begin(['a', 'b', 'c']);
  assert.equal(to(w, 2).n, 0);
  w = on(got(on(w), 2));
  assert.deepEqual([w.n, w.far, w.got], [2, 2, [null, 2, null]]);
  w = to(w, 0);
  assert.deepEqual([w.n, w.far], [0, 2]);
  assert.deepEqual([on(w).n, on(w).far], [1, 2]);
  w = on(to(w, 2));
  assert.deepEqual([w.n, w.far, on(w).n], [3, 3, 3]); // the end
  assert.equal(to(begin(['a', 'b'], true), 1).n, 1);
});
test('a stage opens where somebody stopped, and otherwise at its beginning', () => {
  let w = begin(['Words 1', 'Words 2', 'Match 1', 'Match 2', 'Match 3', 'Read']);
  const l = stagesOf(w.moves, (m) => m.split(' ')[0]);
  assert.deepEqual(l, [{ name: 'Words', from: 0, to: 1 }, { name: 'Match', from: 2, to: 4 }, { name: 'Read', from: 5, to: 5 }]);
  for (let i = 0; i < 3; i++) w = on(w);
  assert.equal(doorOf(w, l[1]), 2); // it is open already: to its beginning
  assert.equal(doorOf(w, l[0]), 0);
  assert.equal(doorOf(to(w, 0), l[1]), 3);
  assert.deepEqual(l.map((s) => shareOf(w, s)), [{ far: 1, at: null }, { far: 1 / 3, at: 1 / 3 }, { far: 0, at: null }]);
  assert.deepEqual(l.map((s) => shareOf(got(w, 0), s))[1], { far: 2 / 3, at: 2 / 3 });
});
test('every passage of the course goes through its stages in the same order', { skip: none }, () => {
  setMemory([]);
  for (const id of PASSAGES) {
    const l = names(id), order = ['Words', 'Recall', 'Match', 'Read', 'Say', 'Tafsir'].filter((n) => l.includes(n));
    assert.deepEqual(l, order, id);
    assert.equal(l.includes('Tafsir'), !PRAYER[id] && !AGAIN[id], id);
  }
  assert.deepEqual(names('1:2-4'), ['Words', 'Recall', 'Match', 'Read', 'Say', 'Tafsir']);
  assert.deepEqual(names('@again2'), ['Match', 'Read']);
});
test('a lesson that is done brings its own words again, and all of it is open', { skip: none }, () => {
  setMemory([]);
  const units = unitsOf('1:5-6', gloss), mine = broughtBy('1:5-6');
  assert.ok(mine.size > 3);
  assert.ok(!mine.has(indexOf('اللَّه|أله')));
  knewAll(A.words.slice(0, 600).map((w) => w[0]));
  assert.deepEqual(startOf('1:5-6', units, false, dice(1)).first, []);
  const s = startOf('1:5-6', units, true, dice(1));
  assert.deepEqual(new Set(s.first), mine);
  assert.deepEqual(s.news, []); // they are not new any more: it is practice
  assert.equal(s.way.far, s.way.moves.length);
  assert.deepEqual(stagesOf(s.way.moves, stageOf).map((x) => x.name), ['Words', 'Recall', 'Match', 'Read', 'Say', 'Tafsir']);
  setMemory([]);
  // Each word is brought by one passage only.
  const by = new Map<number, string>();
  for (const id of PASSAGES) for (const k of broughtBy(id)) { assert.ok(!by.has(k), `${A.words[k][0]}: ${by.get(k)}, ${id}`); by.set(k, id); }
});
test('what was wrong comes back in the same stage, and is asked for until it is right', { skip: none }, () => {
  setMemory([]);
  for (const [i, id] of PASSAGES.filter((x) => !AGAIN[x]).entries()) {
    const rnd = dice(i), units = unitsOf(id, gloss), s = startOf(id, units, false, rnd), wrong = new Map<number, number>(), right = new Set<number>();
    let w = s.way, n = 0;
    while (w.n < w.moves.length) {
      assert.ok(++n < 400, id);
      const m = w.moves[w.n];
      if ('k' in m && m.kind !== 'meet') {
        const ok = (wrong.get(m.k) ?? 0) >= 2 || rnd() < 0.5;
        w = got(w, ok ? 1 : 0);
        if (!ok) { wrong.set(m.k, (wrong.get(m.k) ?? 0) + 1); w = repeat(w, m); } else if (m.last) { assert.ok(!right.has(m.k), `${id}: ${A.words[m.k][0]} counts once`); right.add(m.k); }
      }
      w = on(w);
    }
    assert.deepEqual([...right].sort(), [...s.news].sort(), id);
    const l = stagesOf(w.moves, stageOf).map((x) => x.name);
    assert.equal(new Set(l).size, l.length, `${id}: ${l}`);
  }
});
test('who did not understand it puts all its lines together again', { skip: none }, () => {
  setMemory([]);
  const units = unitsOf('1:2-4', gloss);
  let w = startOf('1:2-4', units, false, dice(3)).way;
  while (w.moves[w.n].kind !== 'read') w = on(got(w, 1));
  const a = anew(w, units), l = stagesOf(a.moves, stageOf), match = l.find((s) => s.name === 'Match')!;
  assert.equal(a.n, match.from);
  assert.equal(match.to - match.from + 1, units.filter((u) => u.items.length > 1).length);
  assert.ok(a.got.slice(match.from, match.to + 1).every((x) => x === null));
  assert.equal(a.moves[a.far].kind, 'read'); // that far it stays open
  assert.ok(a.got.slice(0, match.from).every((x) => x === 1));
});
test('one more move does not shift what was answered', () => {
  let w = on(got(on(got(begin(['a', 'b', 'c', 'd']), 1)), 2));
  w = put(w, 'b again', 3);
  assert.deepEqual([w.moves, w.got, w.n, w.far], [['a', 'b', 'c', 'b again', 'd'], [1, 2, null, null, null], 2, 2]);
  const all = put(begin(['a', 'b'], true), 'x', 1);
  assert.equal(all.far, 3);
});
test('a lesson that is left goes on where it was, unless the course has changed', { skip: none }, () => {
  setMemory([]);
  const units = unitsOf('112:1-2', gloss), s = startOf('112:1-2', units, false, dice(5)), w = on(got(on(s.way), 2));
  leave('a/112:1-2', { ...s, way: w }, 'v1');
  assert.ok(isLeft('a/112:1-2'));
  const back = leftAt<typeof s>('a/112:1-2', 'v1')!;
  assert.deepEqual(back.way, w);
  assert.ok(fits(back.way.moves, units));
  assert.ok(!fits(back.way.moves, unitsOf('111:1', gloss)));
  assert.equal(leftAt('a/112:1-2', 'v2'), null);
  leave('a/112:1-2', null);
  assert.ok(!isLeft('a/112:1-2'));
  for (let i = 0; i < 12; i++) leave(`x${i}`, i);
  assert.equal(Object.keys(JSON.parse(store.get('rattil.left')!) as object).length, 8); // only the last ones are kept
  forgetLeft();
  assert.equal(leftAt('x11'), null);
});

test('whoever knows a passage shows it line by line, and then reads the tafsir', { skip: none }, () => {
  for (const [i, id] of PASSAGES.filter((x) => !x.startsWith('@again')).entries()) {
    const rnd = dice(i), units = unitsOf(id, gloss);
    let w = testOf(id, units, rnd);
    assert.deepEqual(stagesOf(w.moves, stageOf).map((s) => s.name), id.startsWith('@') ? ['Test'] : ['Test', 'Tafsir'], id);
    assert.ok(fits(w.moves, units), id);
    const asked = new Set(w.moves.flatMap((m) => ('unit' in m ? [m.unit] : [])));
    assert.equal(asked.size, units.filter((u) => u.items.some((x) => x.keys.length)).length, `${id}: every line is asked`);
    const before = w;
    while (w.moves[w.n] && 'test' in w.moves[w.n]) w = on(afterTest(id, got(w, 1), units, [], rnd));
    assert.equal(w.moves.length, before.moves.length);
  }
});
test('what was missed in the test is learned, and nothing else', { skip: none }, () => {
  for (const id of ['1:2-4', '112:1-2', '55:1-4', '@greeting', '2:255/1-19']) {
    const rnd = dice(3), units = unitsOf(id, gloss), k = units[units.length - 1].items[0].keys[0];
    let w = testOf(id, units, rnd);
    const tests = w.moves.filter((m) => 'test' in m).length;
    for (let i = 0; i < tests; i++) w = on(afterTest(id, got(w, 1), units, [k], rnd));
    assert.equal(w.n, tests); assert.equal(w.far, tests);
    assert.equal(w.got.length, w.moves.length);
    assert.ok(fits(w.moves, units));
    const rest = w.moves.slice(tests);
    assert.equal(rest[0].kind, 'meet');
    assert.deepEqual([...new Set(rest.flatMap((m) => ('k' in m ? [m.k] : [])))], [k]);
    assert.deepEqual(rest.map((m) => m.kind).slice(-3), id.startsWith('@') ? ['ask', 'place', 'read'] : ['read', 'say', 'note'], id);
  }
});
