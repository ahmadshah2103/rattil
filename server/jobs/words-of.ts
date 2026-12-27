// Puts the rows of Quran.com into the order of the app: one text for each verse, its words separated by “|”.
import { SPLIT, srcWord } from '../../scripts/split.ts';
import { setArabic } from '../../src/lib/arabic/word.ts';
import { setQuran } from '../../src/lib/quran.ts';
import { splitBasmala, words } from '../../src/lib/tajweed/text.ts';

export interface Row { verse_key: string | null; position: number | null; char_type_name: string | null; text: string | null }
/** For each verse its name, such as 2:255, and how many words it has in the app. */
export type Count = [key: string, words: number];
export const countsOf = (q: { surahs: { ayahs: number }[]; text: string[] }): Count[] => { let i = 0; return q.surahs.flatMap((s, k) => Array.from({ length: s.ayahs }, (_, a): Count => [`${k + 1}:${a + 1}`, words(splitBasmala(k + 1, a + 1, q.text[i++]).text).length])); };

/** What single words say where the translation has one phrase for some of them: the same as in the course (scripts/arabic/phrases.ts).
 *  A phrase that is new and cannot be shared out stays under all of its words: the corrections of the others must not wait for it. */
export async function saidFrom(words: string[], quran: Parameters<typeof setQuran>[0], arabic: Parameters<typeof setArabic>[0]): Promise<Record<string, string>> {
  setQuran(quran); setArabic(arabic);
  const { phrasesOf, share } = await import('../../scripts/arabic/phrases.ts'), l = words.map((g) => g.split('|')), said: Record<string, string> = {};
  for (const p of phrasesOf(l)) { let s: string[]; try { s = share(p); if (s.some((x) => !x.trim())) throw new Error('a word would have nothing'); } catch (e) { console.warn(`not shared out: ${p.say} (${(e as Error).message})`); continue; } said[`${p.v}.${p.a}`] = s.join('|'); s.forEach((x, i) => { l[p.v][p.a + i] = x; }); }
  return said;
}
/** Throws when anything is missing or does not fit: then the app keeps what it has. */
export function wordsFrom(rows: Row[], counts: Count[]): string[] {
  const by = new Map<string, string[]>();
  for (const r of rows) {
    if (r.char_type_name !== 'word' || !r.verse_key || !r.position) continue; // the number at the end of a verse is a row too
    const l = by.get(r.verse_key) ?? by.set(r.verse_key, []).get(r.verse_key)!, t = (r.text ?? '').replace(/<[^>]*>/g, '').replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
    if (l[r.position - 1] !== undefined && l[r.position - 1] !== t) throw new Error(`Two texts for ${r.verse_key} word ${r.position}`);
    l[r.position - 1] = t;
  }
  return counts.map(([k, n]) => {
    const l = by.get(k) ?? [], theirs = SPLIT[k] === undefined ? n : n - 1;
    if (l.length !== theirs) throw new Error(`${k} has ${l.length} words instead of ${theirs}`);
    const empty = Array.from(l, (t) => !t).indexOf(true);
    if (empty >= 0) throw new Error(`${k} word ${empty + 1} says nothing`);
    return Array.from({ length: n }, (_, w) => l[srcWord(k, w)]).join('|');
  });
}
