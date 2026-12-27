// Malik's Muwaṭṭaʾ, as Yaḥyā al-Laythī handed it down, from the pages of Arabic Wikisource (the README says where they come from).
// The words are left as they are. What goes: the marks of footnotes that are not there, the signs of the wiki, and the numbers of the
// chapters. Quotations from the Quran get the brackets that belong to them, and only where the words are really in the Quran.
export interface Pages { [title: string]: { text: string } }
export interface MText { n: string; t: string; /** The chapter that begins here. */ h?: string }
export const INDEX = 'الموطأ', ROOT = 'موطأ الإمام مالك/';
/** Its 45 books in English, in their order. */
export const KUTUB = ['The Times of Prayer', 'Purity', 'Prayer', 'Forgetfulness in Prayer', 'Friday Prayer', 'Prayer in Ramadan', 'Prayer at Night', 'Prayer in Congregation', 'Shortening the Prayer', 'The Two Eids', 'Prayer in Danger', 'Prayer at an Eclipse', 'Asking for Rain', 'The Qibla', 'The Quran', 'Funerals', 'Zakat', 'Fasting', 'Iʿtikāf', 'Hajj', 'Jihad', 'Vows and Oaths', 'Sacrifices', 'Slaughtering', 'Hunting', 'ʿAqīqah', 'Inheritance', 'Marriage', 'Divorce', 'Nursing', 'Sales', 'Shares in a Profit', 'Shares in a Harvest', 'Renting Land', 'The Right to Buy First', 'Judgements', 'Wills', 'Freeing Slaves', 'Buying One’s Freedom', 'Freedom after the Owner’s Death', 'Punishments', 'Drinks', 'Blood Money', 'Oaths about a Killing', 'Madinah and the Plague'];
/** The last book, on all sorts of things, is as long as many together. The page divides it into these parts, and so does the app. */
const PARTS = ['Predestination', 'Good Character', 'Clothing', 'The Prophet’s Looks and Ways', 'The Evil Eye', 'Hair', 'Seeking Refuge, and Love for Allah', 'Dreams and Dice', 'Greetings', 'Asking to Enter', 'The Pledge', 'Speech, and What the Prophet Left', 'Hellfire', 'Charity, Knowledge and the Wronged', 'The Names of the Prophet'];
/** The page where a book stands. */
export const pageOf = (id: number, ar: string) => ROOT + (id < KUTUB.length ? ar : 'كتاب الجامع');
/** Slips in the numbers of the pages: the number that stands there, after which one, and what it has to be. */
const SLIPS: Record<string, string> = { '146>145': '147', '232>231': '233', '2606>2606': '2607', '2839>3840': '2840' };

/** What the mushaf and today's spelling share: the letters without the long vowels, the hamza, the signs and the spaces. */
export const skeleton = (t: string) => t.replace(/ة/g, 'ه').replace(/[^\u0628-\u0647]|\u0640/g, '').replace(/ل{2,}/g, 'ل').replace(/منم/g, 'مم').replace(/لعنتله/g, 'لعنهله');
const NOTE = /\s*\(\d+(?:\/\d+)?\)|(?<=[\u0621-\u0652])\d+\)/g, BLESSING = 'صلى الله عليه وسلم';
/** `inQuran`: whether these words, as a skeleton, stand somewhere in the Quran. */
export function muwatta(pages: Pages, inQuran: (words: string) => boolean): { chapters: { id: number; en: string; ar: string; texts: MText[] }[]; doubtful: string[] } {
  const titles = [...pages[INDEX].text.matchAll(/\[\[(موطأ الإمام مالك\/[^|\]]+)/g)].map((m) => m[1].trim()), doubtful: string[] = [];
  if (titles.length !== KUTUB.length) throw new Error(`${titles.length} books`);
  const clean = (t: string) => {
    // “بِـ (التين)”: the sign of the ب slipped to the other side of the bracket.
    let s = t.replace(/ـ \(\s*\u0650/g, '\u0650ـ (').replace(/<[^>]*>/g, ' ').replace(/<?\[\[[^\]]*\]\]/g, ' ').replace(/\{\{نثر\}\}/g, ' ').replace(/\(\s*\{\{صل\}\}\s*\)|\{\{صل\}\}/g, BLESSING)
      // In an old font the letter r was the sign for the blessing. In one place both stand there.
      .replace(/وسلم r /g, 'وسلم ').replace(/ r /g, ` ${BLESSING} `).replace(NOTE, '').replace(/['’]+/g, ' ').replace(/\*{3}/g, '٭');
    // “16,11” stands for the verses 11 to 16.
    s = s.replace(/\[\s*(?:بالإسراء|([^\][:]+?))\s*:\s*([\d ,–-]+?)\s*\]/g, (_, name: string | undefined, n: string) => { const l = n.split(/[ ,–-]+/).map(Number).sort((a, b) => a - b); return `[${name ?? 'الإسراء'}: ${l.join('–')}]`; });
    s = s.replace(/\(([^()]{3,})\)/g, (all, x: string) => { const y = skeleton(x); if (y.length > 4 && inQuran(y)) return `﴿${x.trim()}﴾`; doubtful.push(x.trim()); return all; });
    s = s.replace(/﴾\s*([\u0621-\u0652 ]+?)\s*:\s*(\d+)\]/g, '﴾ [$1: $2]'); // one bracket is missing on the page
    return s.split(/\n\s*\n/).map((p) => p.replace(/\s+/g, ' ').replace(/ ([،.:؛؟!»﴾])/g, '$1').replace(/([«﴿]) /g, '$1').replace(/ ,/g, '،').replace(/,/g, '،').trim()).filter((p) => p && p !== '.').join('\n');
  };
  let last = '0';
  const chapters = titles.flatMap((title, k) => {
    let texts: MText[] = [], head = '';
    // A heading stands in the middle and begins with its number; verses of poetry stand in the middle too, without one.
    const page = pages[title].text.replace(/^\s*20 - كتاب الحج\s*$/m, '').replace(/<div[^>]*>([\s\S]*?)<\/div>/g, (_, x: string) => { return /^[\s']*\d+\s*[-–]/.test(x) ? `\n\n@@${x.replace(/'/g, '').replace(/\s+/g, ' ').trim()}\n\n` : `\n\n${x}\n\n`; });
    const books: { id: number; en: string; ar: string; texts: MText[] }[] = [{ id: k + 1, en: KUTUB[k], ar: title.slice(ROOT.length), texts }];
    for (const p of page.replace(/^==\s*(.*?)\s*==\s*$/gm, '\n##$1\n').split(/\n(?=##|@@|[\s:*]*\d{1,4}\s*[-–ـ])/)) {
      if (p.startsWith('##')) {
        const [name, ...more] = p.slice(2).split('\n'); if (clean(more.join('\n')) || head) throw new Error(`Something stands around ${name}`);
        texts = []; books.push({ id: k + 1 + books.length, en: PARTS[books.length - 1], ar: clean(name).replace(/^[أا]بواب /, ''), texts });
        continue;
      }
      if (p.trimStart().startsWith('@@')) {
        const [h, ...more] = p.trim().split('\n'); head = clean(h.slice(2)).replace(/^\d+\s*[-–]\s*/, '');
        const rest = clean(more.join('\n')); if (rest) { texts.push({ n: '', t: rest, h: head }); head = ''; }
        continue;
      }
      const m = /^[\s:*]*(\d{1,4})\s*[-–ـ]\s*([\s\S]*)$/.exec(p);
      if (!m) { const rest = clean(p); if (rest) { if (texts.length && !head) texts[texts.length - 1].t += `\n${rest}`; else { texts.push({ n: '', t: rest, ...(head && { h: head }) }); head = ''; } } continue; }
      const n = SLIPS[`${last}>${m[1]}`] ?? m[1]; last = n;
      texts.push({ n, t: clean(m[2]), ...(head && { h: head }) }); head = '';
    }
    if (head) throw new Error(`An empty chapter in ${title}: ${head}`);
    if (books.length - 1 !== (k === KUTUB.length - 1 ? PARTS.length : 0)) throw new Error(`${title} has ${books.length} parts`);
    return books;
  });
  return { chapters, doubtful };
}
