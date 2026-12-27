// What the scholars of the King Fahd Complex say about single words of the Quran: «الميسر في غريب القرآن الكريم», in Arabic.
// node scripts/build-gharib.ts <the text of MuyassarGhareeb.docx, one paragraph a line>
// The Complex offers the file to developers: https://qurancomplex.gov.sa/quran-dev/. Not a sign of what it says is changed. Only the words
// that each explanation belongs to are found here, by their letters: the Complex and Tanzil write the marks around them in different ways.
import { readFileSync, writeFileSync } from 'node:fs';
import { idx, Q, setQuran, wordsOf } from '../src/lib/quran.ts';

const root = new URL('../public/data/', import.meta.url);
setQuran(JSON.parse(readFileSync(new URL('quran.json', root), 'utf8')));

/** The letters alone, without what the two ways of writing do not share. */
const bare = (t: string) => t.normalize('NFD').replace(/[ٱ]/g, 'ا').replace(/[ىۍ]/g, 'ي').replace(/[^\u0621-\u063A\u0641-\u064A]/g, '').replace(/[ءـ]/g, '');
const lines: string[] = [];
for (const l of readFileSync(process.argv[2], 'utf8').split('\n')) {
  // A paragraph that begins with neither a surah nor the number of a verse goes on with the one before.
  if (/^سورة /.test(l) || /^\([\d،\s]+\)\s*﴿/.test(l)) lines.push(l.trim()); else if (l.trim()) lines[lines.length - 1] += ` ${l.trim()}`;
}
type Entry = [from: number, to: number, says: string];
const out: Record<number, Entry[]> = {}, lost: string[] = [];
let surah = 0, all = 0, quotes = 0;
for (const l of lines) {
  if (l.startsWith('سورة ')) { surah++; continue; }
  const m = /^\(([\d،\s]+)\)\s*(.*)$/s.exec(l)!, verses = m[1].split('،').map(Number).sort((a, b) => a - b);
  // Two entries go over the end of a verse, and one stands with the verse before its own.
  if (surah === 30 && verses[0] === 49) verses.push(50);
  const places = verses.flatMap((a) => wordsOf(idx(surah, a)).map((_, w) => [idx(surah, a), w])), words = places.map(([x, w]) => bare(wordsOf(x)[w].text));
  let at = 0;
  const found: { from: number; to: number; start: number; end: number }[] = [];
  for (const q of m[2].matchAll(/﴿([^﴾]*)﴾/g)) {
    // Some full stops are missing, and a few explanations quote the Quran themselves.
    const before = m[2].slice(0, q.index).trimEnd(), opens = !before || /[.؟!]$/.test(before) || (!before.endsWith(':') && /^\s*:/.test(m[2].slice(q.index + q[0].length)));
    if (!opens) { quotes++; continue; }
    // Spaces are not always where the words end: what counts is that the letters run from the beginning of a word to the end of one.
    const want = bare(q[1].replace(/[\s۞]+/g, ''));
    const span = (i: number, w = want): number => { let t = '', j = i; while (j < words.length && t.length < w.length) t += words[j++]; return t === w ? j - 1 : -1; };
    const seek = (from: number, to: number) => { for (let i = from; i < to; i++) { const j = Math.max(span(i), span(i, `و${want}`)); if (j >= 0) return [i, j]; } return null; };
    const hit = seek(at, words.length) ?? seek(0, at);
    if (!hit) { lost.push(`${surah}:${verses[0]} ${q[1]}`); continue; }
    found.push({ from: hit[0], to: hit[1], start: q.index, end: q.index + q[0].length }); at = hit[0] + 1;
  }
  all += found.length;
  found.forEach((f, k) => {
    const says = m[2].slice(f.end, found[k + 1]?.start).replace(/^\s*:?\s*/, '').trim(), part = places.slice(f.from, f.to + 1);
    for (const x of new Set(part.map(([x]) => x))) { const ws = part.filter(([y]) => y === x).map(([, w]) => w); (out[x] ??= []).push([ws[0], ws[ws.length - 1], says]); }
  });
}
console.log(all, 'explained,', quotes, 'quotations within them,', lost.length, 'not found');
console.log(lost.join('\n'));
const inVerse = Object.values(out).flat();
console.log('without a text', inVerse.filter((e) => !e[2]).length, 'longest', Math.max(...inVerse.map((e) => e[2].length)), 'words of one', inVerse.filter((e) => e[0] === e[1]).length, 'verses', Object.keys(out).length, 'of', Q.text.length);
writeFileSync(new URL('gharib.json', root), JSON.stringify(out));
