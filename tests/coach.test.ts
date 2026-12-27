// What the feedback and the lessons say, and that whatever they quote is there in Arabic.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { at, readingAt, wordsAt } from './quran.ts';
import { isAbout, tips } from '../src/lib/coach.ts';
import { LETTERS } from '../src/lib/letters.ts';
import { LESSONS } from '../src/lib/lessons.ts';
import { FAMILIES, RULES } from '../src/lib/rules.ts';
import { joined } from '../src/lib/said.ts';
import { plain, told, twin, type Text, type Twin } from '../src/lib/told.ts';
import type { HoldResult, LetterResult, Result, WordResult } from '../src/lib/engine/judge.ts';

const VERSES = [[1, 7], [2, 1], [2, 255], [5, 109], [41, 44], [68, 1], [108, 1], [112, 1], [112, 4], [114, 6]].map(([s, a]) => at(s, a));
const HEARD = ['', '\u064E', '\u064F', '\u0650', 'ت', 'س', 'ه', 'ك', 'ۥ', 'ں'];

/** Every slip the judge can report, one at a time, on every letter of these verses. */
function* slips(): Generator<{ where: string; i: number; res: Result }> {
  for (const i of VERSES) {
    const ws = wordsAt(i), r = readingAt(i);
    const result = (change: (words: WordResult[]) => Partial<Result> | void): Result => {
      const words: WordResult[] = ws.map((_, w) => ({ w, status: 'ok', t0: w, t1: w + 1, times: 1, holds: [], letters: [], bounces: [] }) as unknown as WordResult);
      return { words, breaths: [], extra: [], pace: 0.25, fit: 1, seconds: ws.length, ...change(words) } as Result;
    };
    for (let w = 0; w < ws.length; w++) {
      const one = (what: string, change: Parameters<typeof result>[0]) => ({ where: `${what} at ${w} of verse ${i}`, i, res: result(change) });
      yield one('missed', (x) => { x[w].status = 'missed'; if (x[w + 1]) x[w + 1].status = 'missed'; });
      yield one('changed', (x) => { x[w].status = 'changed'; });
      if (w) yield one('unsaid', (x) => { for (const y of x.slice(w)) y.status = 'unsaid'; });
      yield one('added', () => ({ extra: [{ after: w, sounds: 'x', t0: 0, t1: 1 }] }));
      if (ws[w + 1]) yield one('stopped', () => ({ breaths: [{ from: 0, to: w, t0: 0, t1: 1 }, { from: w + 1, to: ws.length - 1, t0: 1, t1: 2 }] }));
      for (const p of r.phones.filter((x) => x.w === w && x.kind !== 'long' && x.kind !== 'sakt')) for (const heard of p.kind === 'bounce' ? [''] : HEARD) {
        const kind = p.kind === 'bounce' || p.kind === 'nasal' ? p.kind : /[\u064E-\u0650\u06EA]/.test(p.s) ? 'vowel' : 'letter';
        yield one(`${kind} ${p.s} as “${heard}”`, (x) => { x[w].letters.push({ c: p.c, expected: p.s, heard, kind, sure: 0.98 } as LetterResult); });
      }
      for (const h of r.holds.filter((x) => x.w === w)) for (const [verdict, counts] of [['short', 1], ['long', 9], ['ok', h.target]] as const) {
        yield one(`${h.rule} ${verdict}`, (x) => { x[w].holds.push({ rule: h.rule, kind: h.kind, note: h.note, c: h.c, target: h.target, allowed: [h.target], counts, verdict, t0: 0, t1: 1 } as unknown as HoldResult); });
      }
    }
  }
}
const ARABIC = /[\u0600-\u06FF]/, SIGNS = /[āīūēḥṣḍṭẓʿʾ]/;
/** Names of letters and rules stay in Latin letters: they are words of the sentence, not of the Quran. */
const NAMES = new RegExp(`tanwīn|${[...new Set(LETTERS.map((l) => l.name))].sort((a, b) => b.length - a.length).join('|')}`, 'gi');

/** Everything that is quoted somewhere in here. */
function* quotes(x: unknown): Generator<Twin> {
  if (Array.isArray(x)) for (const y of x) yield* quotes(y);
  else if (x && typeof x === 'object') { if ('la' in x && 'ar' in x && Object.keys(x).length === 2) yield x as Twin; else for (const y of Object.values(x)) yield* quotes(y); }
}

test('feedback quotes in Arabic, whatever went wrong', () => {
  const kinds = new Set<string>();
  let n = 0;
  for (const { where, i, res } of slips()) {
    const ws = wordsAt(i), r = readingAt(i);
    for (const t of tips(ws, r, res)) {
      kinds.add(t.kind); n++;
      for (const { la, ar } of quotes([t.title, t.body])) {
        assert.ok(ARABIC.test(ar) && !/[A-Za-z]/.test(ar), `${where}: ${ar}`);
        assert.ok(la.trim() === la && la && !ARABIC.test(la), `${where}: ${la}`);
      }
      for (const text of [t.title, t.body]) {
        const s = plain(text);
        assert.doesNotMatch(s.replace(NAMES, ''), SIGNS, `${where}: ${s}`);
        assert.ok(s.trim() === s && (s.length > 3 || (text === t.body && !s)) && !/undefined|NaN| {2}| [,.]|“”/.test(s), `${where}: “${s}”`);
      }
    }
  }
  assert.deepEqual([...kinds].sort(), ['bounce', 'changed', 'extra', 'hold', 'hum', 'letter', 'skipped', 'stop', 'unfinished', 'vowel']);
  assert.ok(n > 3000, `${n} notes`);
});

test('the word in the feedback is the word of the verse, letter for letter', () => {
  const i = at(108, 1), ws = wordsAt(i), r = readingAt(i);
  const words = ws.map((_, w) => ({ w, status: w === 1 ? 'changed' : 'ok', holds: [], letters: [] })) as unknown as WordResult[];
  const [t] = tips(ws, r, { words, breaths: [], extra: [], pace: 0.25, fit: 1, seconds: 3 } as Result);
  assert.equal(plain(t.title), `${ws[1].text} came out differently`);
  assert.deepEqual([...quotes(t.title)], [twin('aʿṭaynāka', ws[1].text)]);
});

test('the same wrong hold on several words is said once, and a letter called by another name is named', () => {
  const i = at(1, 1), ws = wordsAt(i), r = readingAt(i), hold = (c: number, counts: number) => ({ rule: 'tabii', kind: 'long', c, target: 2, allowed: [2], counts, verdict: 'long', t0: 0, t1: 1 }) as unknown as HoldResult;
  const words = ws.map((_, w) => ({ w, status: 'ok', holds: r.holds.filter((h) => h.w === w && h.rule === 'tabii').map((h) => hold(h.c, 4 + w)), letters: [] })) as unknown as WordResult[];
  const all = tips(ws, r, { words, breaths: [], extra: [], pace: 0.25, fit: 1, seconds: 3 } as Result);
  assert.equal(all.length, 1);
  assert.deepEqual([plain(all[0].title), all[0].body], [`Keep ${ws[1].text} and ${ws[2].text} to 2 counts`, 'Yours lasted up to 6 counts.']);
  assert.deepEqual(ws.map((_, w) => isAbout(all[0], w)), [false, true, true, false]);

  const k = at(2, 1), opening = [{ w: 0, status: 'changed', named: { c: 2, heard: 'ر', by: 40 }, holds: [], letters: [] }] as unknown as WordResult[];
  const [t] = tips(wordsAt(k), readingAt(k), { words: opening, breaths: [], extra: [], pace: 0.25, fit: 1, seconds: 3 } as Result);
  assert.equal(plain(t.title), `The last letter of ${wordsAt(k)[0].text} is م, not ر`);
});

test('what was said again takes the place of what was heard before', () => {
  const word = (w: number, times: number, t0: number) => ({ w, status: times ? 'ok' : 'unsaid', times, t0, t1: t0 + 1, holds: [{ t0, t1: t0 + 0.5 }], letters: [], bounces: times ? [[0, t0]] : [] }) as unknown as WordResult;
  const first = { words: [word(0, 1, 0), word(1, 1, 1), word(2, 0, 2)], breaths: [{ from: 0, to: 1, t0: 0, t1: 2 }], extra: [{ after: 0, sounds: 'x', t0: 0.9, t1: 1 }, { after: 1, sounds: 'y', t0: 2, t1: 2.1 }], pace: 0.2, fit: 0.9, seconds: 3 } as unknown as Result;
  const again = { words: [word(0, 0, 0), word(1, 1, 0.2), word(2, 1, 1.2)], breaths: [{ from: 1, to: 2, t0: 0, t1: 2.2 }], extra: [], pace: 0.3, fit: 0.8, seconds: 2.5 } as unknown as Result;
  const all = joined(first, again, 3);
  assert.deepEqual(all.words.map((w) => [w.status, w.times, w.t0]), [['ok', 1, 0], ['ok', 2, 3.2], ['ok', 1, 4.2]]);
  assert.deepEqual([all.words[1].holds[0].t0, all.words[1].bounces[0][1]], [3.2, 3.2]);
  assert.deepEqual(all.extra.map((e) => e.after), [0], 'what was added after a word that is said again is forgotten');
  assert.deepEqual([all.seconds, all.fit, all.pace, all.breaths[1].t0], [5.5, 0.9, 0.3, 3]);
});

test('sentences are put together from words and quotations', () => {
  const a = twin('innā', 'إِنَّآ'), t = told`Hold ${a} for ${4} counts`;
  assert.deepEqual(t, ['Hold ', a, ' for 4 counts']);
  assert.equal(plain(told`${t}, not ${2}`), 'Hold إِنَّآ for 4 counts, not 2');
});

test('no letter, word or rule is named in transliteration alone', () => {
  const alone: string[] = [];
  const look = (x: unknown, at: string): void => {
    if (typeof x === 'string') { if (SIGNS.test(x.replace(NAMES, '')) || /(^|[ “(])[bdfhklmnqrstwyz]([ ,.;:”)]|$)/i.test(x)) alone.push(`${at}: ${x}`); } else if (Array.isArray(x)) x.forEach((y) => look(y, at));
  };
  for (const l of LESSONS) { look([l.title, l.short, l.body, l.find?.task], l.id); assert.ok(ARABIC.test(l.term.ar) && !ARABIC.test(l.term.la), l.id); }
  for (const [id, r] of Object.entries(RULES)) { look([r.name, r.what], id); assert.ok(ARABIC.test(r.term.ar) && !ARABIC.test(r.term.la), id); }
  for (const f of FAMILIES) assert.match(f.ar, ARABIC);
  assert.deepEqual(alone, []);
});

test('the Arabic in the lessons is quoted from the Quran as it is written there', () => {
  const same = (s: string) => s.normalize('NFD').replace(/[\u06D6-\u06DB\u06DE\u06E9]/g, '').replace(/\s+/g, ' ');
  const quran = same((JSON.parse(readFileSync(new URL('../public/data/quran.json', import.meta.url), 'utf8')) as { text: string[] }).text.join(' '));
  // Not quotations: how a word sounds when you stop on it or join it, a word without its article, and lists of letters.
  const SAID = ['أَحَدْ', 'أَفْوَاجَا', 'فَتْحَة', 'كَسْرَة', 'ضَمَّة', 'تَنْوِين', 'ٱلْعَـٰلَمِينْ', 'حَامِيَهْ', 'مَيَّعْمَلْ', 'يَكُلَّهُۥ', 'دُنْيَا'].map(same);
  const quoted = [...quotes([LESSONS.map(({ term: _, ...l }) => l), Object.values(RULES).map((r) => r.what), LETTERS.map((l) => l.how as Text)])];
  const words = quoted.map((t) => same(t.ar)).filter((s) => !/ـ[\u064B-\u0652]|^.[\u064B-\u0655]*$/.test(s));
  assert.ok(words.length > 15, `${words.length} examples`);
  assert.deepEqual([...new Set(words)].filter((s) => !quran.includes(s) && !SAID.includes(s)), []);
});
