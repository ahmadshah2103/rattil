// Turns the open sources into the compact files the app loads. Run once; the result is committed in public/data.
// Usage: node scripts/build-data.ts <folder with the downloaded sources> <public/data>
// Sources and licences are listed in the app under About, and in the README.
import { SPLIT, srcWord } from './split.ts';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { words, splitBasmala, clusters, type Word } from '../src/lib/tajweed/text.ts';

const [src, out] = process.argv.slice(2);
mkdirSync(join(out, 'tr'), { recursive: true });
mkdirSync(join(out, 'timing'), { recursive: true });
const raw = (f: string) => readFileSync(join(src, f), 'utf8');
const save = (f: string, x: unknown) => { const s = JSON.stringify(x); writeFileSync(join(out, f), s); console.log(f.padEnd(28), (s.length / 1e6).toFixed(2), 'M chars'); };

const NAMES = `Al-Fātiḥah|The Opening;Al-Baqarah|The Cow;Āl ʿImrān|The Family of ʿImrān;An-Nisāʾ|Women;Al-Māʾidah|The Table Spread;Al-Anʿām|Cattle;Al-Aʿrāf|The Heights;Al-Anfāl|The Spoils of War;At-Tawbah|Repentance;Yūnus|Jonah;Hūd|Hud;Yūsuf|Joseph;Ar-Raʿd|Thunder;Ibrāhīm|Abraham;Al-Ḥijr|The Rocky Tract;An-Naḥl|The Bee;Al-Isrāʾ|The Night Journey;Al-Kahf|The Cave;Maryam|Mary;Ṭā-Hā|Ṭā-Hā;Al-Anbiyāʾ|The Prophets;Al-Ḥajj|The Pilgrimage;Al-Muʾminūn|The Believers;An-Nūr|Light;Al-Furqān|The Criterion;Ash-Shuʿarāʾ|The Poets;An-Naml|The Ants;Al-Qaṣaṣ|The Stories;Al-ʿAnkabūt|The Spider;Ar-Rūm|The Romans;Luqmān|Luqman;As-Sajdah|Prostration;Al-Aḥzāb|The Allied Forces;Sabaʾ|Sheba;Fāṭir|The Originator;Yā-Sīn|Yā-Sīn;Aṣ-Ṣāffāt|Those Ranged in Rows;Ṣād|Ṣād;Az-Zumar|The Throngs;Ghāfir|The Forgiver;Fuṣṣilat|Explained in Detail;Ash-Shūrā|Consultation;Az-Zukhruf|Ornaments of Gold;Ad-Dukhān|Smoke;Al-Jāthiyah|Kneeling;Al-Aḥqāf|The Sand Dunes;Muḥammad|Muhammad;Al-Fatḥ|The Victory;Al-Ḥujurāt|The Private Rooms;Qāf|Qāf;Adh-Dhāriyāt|The Scattering Winds;Aṭ-Ṭūr|The Mount;An-Najm|The Star;Al-Qamar|The Moon;Ar-Raḥmān|The Most Merciful;Al-Wāqiʿah|The Inevitable Event;Al-Ḥadīd|Iron;Al-Mujādilah|The Woman Who Pleads;Al-Ḥashr|The Gathering;Al-Mumtaḥanah|She Who Is Examined;Aṣ-Ṣaff|The Ranks;Al-Jumuʿah|Friday;Al-Munāfiqūn|The Hypocrites;At-Taghābun|Mutual Loss;Aṭ-Ṭalāq|Divorce;At-Taḥrīm|The Prohibition;Al-Mulk|Sovereignty;Al-Qalam|The Pen;Al-Ḥāqqah|The Sure Reality;Al-Maʿārij|The Ways of Ascent;Nūḥ|Noah;Al-Jinn|The Jinn;Al-Muzzammil|The Enwrapped One;Al-Muddaththir|The Cloaked One;Al-Qiyāmah|The Resurrection;Al-Insān|The Human Being;Al-Mursalāt|Those Sent Forth;An-Nabaʾ|The Great News;An-Nāziʿāt|Those Who Pull Out;ʿAbasa|He Frowned;At-Takwīr|The Folding Up;Al-Infiṭār|The Splitting Open;Al-Muṭaffifīn|Those Who Give Less;Al-Inshiqāq|The Rending;Al-Burūj|The Constellations;Aṭ-Ṭāriq|The Night-Comer;Al-Aʿlā|The Most High;Al-Ghāshiyah|The Overwhelming;Al-Fajr|The Dawn;Al-Balad|The City;Ash-Shams|The Sun;Al-Layl|The Night;Aḍ-Ḍuḥā|The Morning Brightness;Ash-Sharḥ|Relief;At-Tīn|The Fig;Al-ʿAlaq|The Clinging Clot;Al-Qadr|The Night of Decree;Al-Bayyinah|The Clear Proof;Az-Zalzalah|The Earthquake;Al-ʿĀdiyāt|The Chargers;Al-Qāriʿah|The Striking Calamity;At-Takāthur|Rivalry for More;Al-ʿAṣr|Passing Time;Al-Humazah|The Slanderer;Al-Fīl|The Elephant;Quraysh|Quraysh;Al-Māʿūn|Small Kindnesses;Al-Kawthar|Abundance;Al-Kāfirūn|The Disbelievers;An-Naṣr|Divine Help;Al-Masad|The Palm Fibre;Al-Ikhlāṣ|Sincerity;Al-Falaq|The Daybreak;An-Nās|People`
  .split(';').map((x) => x.split('|'));

// --- text and structure
const xml = raw('quran-data.xml');
const attr = (tag: string) => [...xml.matchAll(new RegExp(`<${tag} ([^>]*)/>`, 'g'))].map((m) =>
  Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map((k) => [k[1], k[2]])));
const suras = attr('sura');
const start = suras.map((s) => +s.start);
const idx = (s: number, a: number) => start[s - 1] + a - 1;
const text: string[] = [];
const block: string[] = [];
for (const l of raw('tanzil-uthmani.txt').split('\n')) {
  const m = /^(\d+)\|(\d+)\|(.*)$/.exec(l.trimEnd());
  if (m) text[idx(+m[1], +m[2])] = m[3];
  else if (l.startsWith('#')) block.push(l);
}
if (text.length !== 6236 || text.includes(undefined as never)) throw new Error('text is incomplete');
writeFileSync(join(out, 'TANZIL-LICENCE.txt'), block.join('\n') + '\n');
const vs: Word[][] = [];
suras.forEach((s, i) => { for (let a = 1; a <= +s.ayas; a++) vs.push(words(splitBasmala(i + 1, a, text[idx(i + 1, a)]).text)); });


// --- where prefixes end (for hyphens)
const segs = new Map<string, { form: string; tags: string[] }[]>();
for (const l of raw('morphology.txt').split('\n')) {
  const p = l.split('\t');
  if (p.length < 4) continue;
  const [s, a, w] = p[0].split(':');
  const k = `${s}:${a}:${w}`;
  if (!segs.has(k)) segs.set(k, []);
  segs.get(k)!.push({ form: p[1], tags: p[3].split('|') });
}
const letters = (t: string) => clusters(t).filter((c) => !(c.base === 'ـ' && c.marks.includes('\u0670'))).length;
const hyph: string[] = [];
/** Every verse by its name: 1:1, 1:2 and so on. */
const keys: string[] = [];
suras.forEach((s, i) => { for (let a = 1; a <= +s.ayas; a++) keys.push(`${i + 1}:${a}`); });
keys.forEach((k, i) => {
  const H: string[] = [];
  vs[i].forEach((w, j) => {
    const sg = segs.get(`${k}:${srcWord(k, j) + 1}`) ?? [];
    const second = j === SPLIT[k] + 1;
    // hyphens: after each prefix, placed on the cluster where the next part begins
    const at: number[] = [];
    let n = 0;
    if (!second) for (let g = 0; g < sg.length - 1; g++) {
      if (!sg[g].tags.includes('PREF')) break;
      n += letters(sg[g].form);
      let seen = 0, c = 0;
      while (c < w.clusters.length && (seen < n || (w.clusters[c].base === 'ـ' && w.clusters[c].marks.includes('\u0670')))) {
        if (!(w.clusters[c].base === 'ـ' && w.clusters[c].marks.includes('\u0670'))) seen++;
        c++;
      }
      if (c < w.clusters.length) at.push(c);
    }
    H.push(at.join('.'));
  });
  hyph.push(H.join(',').replace(/,+$/, ''));
});

// --- two prints of the Madinah mushaf: the first verse of every page, and how many words and verse numbers stand on each of its 15 lines.
// 0 is the line of a surah's name or of the basmala. The first two pages have 8 lines. Which words stand on a line is from QUL, and the
// words as each print writes them are from DigitalKhatt (apps/site-angular/src/app/services in github.com/DigitalKhatt/digitalkhatt-js).
type Row = [first: number, last: number] | [kind: string, surah: number];
const NUMBER = /^\u06E9?\u06DD/, SIGNS = /[\u06D6-\u06DB]/g, signsOf = (t: string) => (t.match(SIGNS) ?? []).join('');
function printOf(layout: string, corpus: string, moved: [page: number, line: number, by: 1 | -1][] = []) {
  const theirs = (JSON.parse(raw(`pages/${corpus}`)) as { words: string[] }).words, pages = (JSON.parse(raw(`pages/${layout}`)) as { pages: Row[][] }).pages;
  // A word that the print has at the end of this line (1), or not (−1), but at the start of the next.
  for (const [p, l, by] of moved) {
    const up = pages[p - 1][l] as [number, number], down = pages[p - 1][l + 1] as [number, number], word = theirs[(by > 0 ? down[0] : up[1]) - 1];
    if (word !== 'مَا') throw new Error(`${word} is not the word to be moved on page ${p}`);
    up[1] += by; down[0] += by;
  }
  // What each of their pieces is here: its verse, how many words, and the last of them. A number that closes a verse is −1. In one
  // place, 37:130, two words of ours are one piece there.
  let v = 0, w = 0;
  const at = theirs.map((t) => {
    if (!NUMBER.test(t)) { const n = t.replace('\u06DE ', '').split(' ').length; w += n; return { v, w: w - 1, n }; }
    if (w !== vs[v].length) throw new Error(`${keys[v]} has ${vs[v].length} words, and ${w} in ${corpus}`);
    w = 0;
    return { v: v++, w: -1, n: 1 };
  });
  if (v !== keys.length || pages.length !== 604) throw new Error(`${layout} is incomplete`);
  const isWords = (r: Row): r is [number, number] => typeof r[0] === 'number';
  const page = pages.map((rows) => { const x = at[rows.find(isWords)![0] - 1]; if (x.w) throw new Error(`a page of ${layout} begins within ${keys[x.v]}`); return x.v; });
  const lines = pages.map((rows) => rows.map((r) => (isWords(r) ? at.slice(r[0] - 1, r[1]).reduce((n, x) => n + x.n, 0) : 0).toString(36)).join(''));
  return { page, lines, signs: at.flatMap((x, i): [number, number, string][] => (x.w < 0 ? [] : [[x.v, x.w, signsOf(theirs[i])]])) };
}
// The text has the signs for stopping of the older print. The latest one has others after some words: verse, word, signs. In seven places
// DigitalKhatt has the sign of a print between the two. There it is the text of the King Fahd Complex that counts (hafsData_v18.json).
const LATEST: Record<string, string> = { '3:78:22': '\u06D6', '3:80:6': '\u06DA', '3:144:23': '\u06DA', '3:176:10': '\u06DA', '4:141:28': '\u06DA', '6:128:30': '\u06DA', '19:38:4': '' };
const theirs = JSON.parse(raw('pages/hafsData_v18.json')) as { sora: number; aya_no: number; aya_text: string }[];
const complex = new Map(theirs.map((x) => [`${x.sora}:${x.aya_no}`, signsOf(x.aya_text)]));
// In two places the pages of the Complex itself break a line one word later (4:91), or one earlier (13:37), than the list of QUL.
const latest = printOf('1441.json', 'madina.json', [[92, 11, 1], [254, 5, -1]]), older = printOf('1405.json', 'oldmadina.json');
latest.signs = latest.signs.map(([v, w, t]) => [v, w, LATEST[`${keys[v]}:${w}`] ?? t]);
const whole = keys.map(() => ''); for (const [v, , t] of latest.signs) whole[v] += t;
keys.forEach((k, i) => { if (whole[i] !== complex.get(k)) throw new Error(`${k} has other signs for stopping in the text of the Complex`); });
// The line over the words that speak of prostrating: verse, first and last word. The text of the Complex has a sign on each of them. In two
// places the older print draws it over one word more, as pictures of its pages show.
const OVER = '\u06E4', bows = theirs.flatMap((x, v): [number, number, number][] => {
  const at = x.aya_text.replace(/[\u06DE\u06E9]\u00A0?/g, '').split(' ').flatMap((w, k) => (w.includes(OVER) ? [k] : []));
  if (at.length && at[at.length - 1] - at[0] !== at.length - 1) throw new Error(`the line over ${keys[v]} is broken`);
  return at.length ? [[v, at[0], at[at.length - 1]]] : [];
});
if (bows.length !== 15) throw new Error(`${bows.length} lines over words of prostration`);
const OLDER: Record<string, [number, number]> = { '27:25': [0, 2], '84:21': [4, 5] };
const prints = {
  1441: { ...latest, signs: latest.signs.filter(([v, w, t]) => t !== vs[v][w].pause), bows },
  1405: { ...older, signs: [], bows: bows.map(([v, a, b]) => [v, ...(OLDER[keys[v]] ?? [a, b])]) },
};
if (attr('page').some((x, p) => idx(+x.sura, +x.aya) !== prints[1405].page[p])) throw new Error('the older print has other pages');
console.log('signs for stopping that the latest print has changed:', prints[1441].signs.length);

// --- the thirtieths, and their eighths: each is a quarter of a hizb. The text has a sign where one begins, but not at the head of a surah.
const starts = (tag: string) => attr(tag).map((x) => idx(+x.sura, +x.aya)), signed = keys.map((_, i) => i).filter((i) => text[i].includes('\u06DE'));
const rub = [...new Set([...starts('quarter').filter((i) => keys[i].endsWith(':1')), ...signed])].sort((x, y) => x - y), juz = starts('juz');
// The list has one of them a verse too late, at 15:50. The sign in the text is where the prints have it.
console.log('eighths that the list has elsewhere:', starts('quarter').filter((v, k) => v !== rub[k]).map((v) => keys[v]).join(', '));
if (rub.length !== 240 || juz.some((v, k) => v !== rub[k * 8])) throw new Error('the thirtieths and their eighths do not agree');

save('quran.json', {
  surahs: suras.map((s, i) => ({ ar: s.name, name: NAMES[i][0], en: NAMES[i][1], place: s.type === 'Meccan' ? 'Makkah' : 'Madinah', order: +s.order, ayahs: +s.ayas })),
  text, hyph,
  prints, juz, rub,
  sajdah: attr('sajda').map((x) => idx(+x.sura, +x.aya)),
});

// --- translations
for (const [file, id] of [['en.sahih.txt', 'sahih'], ['en.pickthall.txt', 'pickthall'], ['en.itani.txt', 'itani']]) {
  const t: string[] = [];
  for (const l of raw(file).split('\n')) { const m = /^(\d+)\|(\d+)\|(.*)$/.exec(l.trim()); if (m) t[idx(+m[1], +m[2])] = m[3]; }
  if (t.length !== 6236 || t.includes(undefined as never)) throw new Error(file + ' is incomplete');
  save(`tr/${id}.json`, t);
}

// --- word timings: varints of 10 ms steps
for (const f of readdirSync(join(src, 'qalign')).filter((x) => x.endsWith('.json'))) {
  let J: { surah: number; ayah: number; segments: [number, number, number, number][] }[];
  try { J = JSON.parse(raw('qalign/' + f)); } catch (e) { console.log('SKIP', f, String(e).slice(0, 80), JSON.stringify(raw('qalign/' + f).slice(0, 60))); continue; }
  const by = new Map(J.map((v) => [`${v.surah}:${v.ayah}`, v.segments]));
  const b: number[] = [];
  const u = (n: number) => { while (n > 127) { b.push((n & 127) | 128); n = Math.floor(n / 128); } b.push(n); };
  const z = (n: number) => u(n < 0 ? -2 * n - 1 : 2 * n);
  let none = 0;
  keys.forEach((k, i) => {
    const N = vs[i].length;
    const g = (by.get(k) ?? []).map((x) => [Math.min(x[0], N - 1), Math.min(x[1], N), Math.round(x[2] / 10), Math.round(x[3] / 10)]).filter((x) => x[1] > x[0]);
    if (!g.length) none++;
    u(g.length);
    let w = 0, t = 0;
    for (const [a, c, s, e] of g) { z(a - w); u(c - a); z(s - t); u(Math.max(0, e - s)); w = c; t = e; }
  });
  writeFileSync(join(out, 'timing', f.replace('.json', '.bin')), Uint8Array.from(b));
  console.log('timing', f.padEnd(44), (b.length / 1024).toFixed(0), 'KB', none ? `verses without timings ${none}` : '');
}

// --- the parts in which long verses are recited
await import('./build-cuts.ts');
