// The path through tajweed, rule by rule, and the reading course that comes before it.
import type { Reading, Rule } from './tajweed/phonetize.ts';
import type { Family } from './rules.ts';
import { A, B, I, L, M, N, R, TANWIN, told, twin, U, W, Y, type Text, type Twin } from './told.ts';

/** Surah and verse, and the first and the last word of a part of it (words from 0). */
export type Passage = [s: number, a: number] | [s: number, a: number, w0: number, w1: number];
export interface Lesson {
  id: string;
  rules: Rule[];
  family: Family;
  title: string;
  /** What it is called in Arabic. */
  term: Twin;
  /** The idea in one line. */
  short: Text;
  body: Text[];
  /** The letters that matter, for a glance. */
  letters?: { label: string; ar: string }[];
  /** Whole verses where there are short ones, so that nothing has to be cut out of a recitation. */
  examples: Passage[];
  /** Task for the finding step, and the verses for it. */
  find?: { task: Text; verses: [number, number][] };
  say: [number, number];
  /** False where listening cannot tell whether it was right. */
  heard?: false;
}
export interface Path { name: string; lessons: Lesson[] }

const AL = told`${L} of ${twin('al-', 'ٱلْ')}`;
export const PATHS: Path[] = [
  {
    name: 'First steps', lessons: [
      {
        id: 'natural', rules: ['tabii'], family: 'two', title: 'The natural hold', term: twin('madd ṭabīʿī', 'مَدّ طَبِيعِيّ'), short: 'A long vowel lasts two counts.',
        body: [told`A count is as long as a short vowel, so ${twin('bā', 'بَا')} takes twice the time of ${twin('ba', 'بَ')}.`],
        letters: [{ label: 'They stretch', ar: 'ا و ي' }], examples: [[1, 4], [112, 3], [109, 6]],
        find: { task: 'Find every word with a two-count hold', verses: [[1, 5], [113, 3], [114, 5]] }, say: [1, 5],
      },
      {
        id: 'hum', rules: ['ghunnah'], family: 'hum', title: 'The hum', term: twin('ghunnah', 'غُنَّة'), short: told`A doubled ${N} or ${M} hums for two counts.`,
        body: ['Let the sound pass through your nose. Pinch it to check: if the sound stops, it was right.'],
        letters: [{ label: 'They hum', ar: 'نّ مّ' }], examples: [[94, 6], [114, 2], [93, 11]],
        find: { task: 'Find every word with a hum', verses: [[108, 3], [114, 6], [102, 7]] }, say: [114, 6],
      },
      {
        id: 'bounce', rules: ['qalqalah'], family: 'bounce', title: 'The bounce', term: twin('qalqalah', 'قَلْقَلَة'), short: 'Five letters ring when they are at rest.',
        body: [told`A short echo, not a vowel: ${twin('aḥad', 'أَحَدْ')}, never ${twin('aḥada', 'أَحَدَ')}. It is clearest when you stop on the letter.`],
        letters: [{ label: 'They bounce', ar: 'ق ط ب ج د' }], examples: [[112, 1], [94, 8], [96, 3]],
        find: { task: 'Find every word with a bounce', verses: [[112, 3], [90, 4], [113, 5]] }, say: [112, 3],
      },
      {
        id: 'heavy', rules: ['heavy'], family: 'heavy', title: 'Heavy and light', term: twin('tafkhīm wa-tarqīq', 'تَفْخِيم وَتَرْقِيق'), short: 'Some letters fill the mouth.',
        body: ['Raise the back of your tongue, and the sound turns deep.', told`${R} and the ${L} of ${twin('Allah', 'ٱللَّه')} go with the vowel: heavy with ${A} or ${U}, light with ${I}, as in ${twin('bismi llāh', 'بِسْمِ ٱللَّهِ')}.`],
        letters: [{ label: 'Always heavy', ar: 'خ ص ض غ ط ق ظ' }], examples: [[112, 2], [103, 1], [93, 1]],
        find: { task: 'Find every word that has a heavy letter', verses: [[113, 1], [1, 6], [114, 4]] }, say: [1, 6], heard: false,
      },
      {
        id: 'sun', rules: ['shamsi'], family: 'silent', title: 'Sun and moon letters', term: twin('lām shamsiyyah wa-qamariyyah', 'لَام شَمْسِيَّة وَقَمَرِيَّة'), short: told`Sometimes the ${AL} is not said.`,
        body: [told`Before a sun letter it is silent, and that letter is doubled: ${twin('ash-shams', 'ٱلشَّمْسُ')}. Before a moon letter you say it: ${twin('al-qamar', 'ٱلْقَمَرُ')}.`],
        letters: [{ label: 'Sun letters', ar: 'ت ث د ذ ر ز س ش ص ض ط ظ ل ن' }, { label: 'Moon letters', ar: 'ا ب ج ح خ ع غ ف ق ك م ه و ي' }], examples: [[91, 1], [91, 2], [1, 3]],
        find: { task: told`Find the words where the ${AL} is silent`, verses: [[1, 4], [1, 6], [114, 6]] }, say: [1, 3], heard: false,
      },
      {
        id: 'joining', rules: ['wasl'], family: 'silent', title: 'The joining alif', term: twin('hamzat al-waṣl', 'هَمْزَة الوَصْل'), short: 'An alif you only say when you start on it.',
        body: ['Coming from the word before, skip it.', told`Starting on it, say ${twin('a', 'أَ')} in ${twin('al-', 'ٱلْ')}, ${twin('i', 'إِ')} in ${twin('ism', 'ٱسْم')} and most verbs, and ${twin('u', 'أُ')} in some, like ${twin('udʿu', 'ٱدْعُ')}.`],
        letters: [{ label: 'It looks like this', ar: 'ٱ' }], examples: [[1, 2], [1, 6], [96, 1]],
        find: { task: 'Find the words whose first alif is skipped', verses: [[114, 4], [113, 1], [110, 2]] }, say: [114, 4], heard: false,
      },
    ],
  },
  {
    name: 'The long holds', lessons: [
      {
        id: 'connected', rules: ['muttasil'], family: 'four', title: 'Hamza in the same word', term: twin('madd muttaṣil', 'مَدّ مُتَّصِل'), short: 'Long vowel, then a hamza: four counts.',
        body: ['The mushaf marks it with a wavy line above the letter: آ. Five counts are read too.'],
        examples: [[86, 1], [106, 2], [93, 10]],
        find: { task: 'Find the word with a four-count hold', verses: [[110, 1], [84, 1], [107, 6]] }, say: [110, 1],
      },
      {
        id: 'separated', rules: ['munfasil'], family: 'four', title: 'Hamza in the next word', term: twin('madd munfaṣil', 'مَدّ مُنْفَصِل'), short: 'The long vowel ends a word, the hamza opens the next.',
        body: ['Four counts when you join the two words, two when you stop between them.'],
        examples: [[84, 16], [87, 4], [97, 1]],
        find: { task: 'Find the word that is held because of the next one', verses: [[109, 2], [104, 3], [108, 1]] }, say: [109, 2],
      },
      {
        id: 'stopping', rules: ['arid', 'lin'], family: 'free', title: 'Before a stop', term: twin('madd ʿāriḍ lis-sukūn', 'مَدّ عَارِض لِلسُّكُون'), short: 'Stopping lets the last long vowel stretch.',
        body: ['Two, four or six counts are all right. Choose one, and keep to it.', told`A resting ${W} or ${Y} after ${A} does the same: ${twin('khawf', 'خَوْف')}, ${twin('bayt', 'بَيْت')}.`],
        examples: [[1, 3], [114, 3], [106, 1]], say: [1, 2],
      },
      {
        id: 'necessary', rules: ['lazim'], family: 'six', title: 'Six full counts', term: twin('madd lāzim', 'مَدّ لَازِم'), short: 'Long vowel, then a letter at rest: six counts.',
        body: [told`You say it in every prayer: ${twin('wa-la ḍ-ḍāllīn', 'وَلَا ٱلضَّآلِّينَ')}. So do the letters that open some surahs: ${twin('alif lām mīm', 'الٓمٓ')}.`],
        examples: [[69, 1], [1, 7, 7, 8], [2, 1]],
        find: { task: 'Find the word with a six-count hold', verses: [[93, 7], [80, 33], [79, 34]] }, say: [93, 7],
      },
    ],
  },
  {
    name: 'The resting nūn', lessons: [
      {
        id: 'clear-n', rules: [], family: 'silent', title: 'The clear nūn', term: twin('iẓhār', 'إِظْهَار'), short: told`Before six throat letters, ${N} stays as it is.`,
        body: [told`Short and clear, with no hum. The same goes for ${TANWIN}, the ${N} at the end of words like ${twin('ḥāmiyatun', 'حَامِيَةٌ')}.`],
        letters: [{ label: 'It stays clear before', ar: 'ء ه ع ح غ خ' }], examples: [[89, 2], [108, 2], [80, 18]],
        find: { task: told`Find the word whose ${N} stays clear`, verses: [[113, 5], [97, 5], [101, 11]] }, say: [97, 5],
      },
      {
        id: 'hidden-n', rules: ['ikhfa'], family: 'hum', title: 'The hidden nūn', term: twin('ikhfāʾ', 'إِخْفَاء'), short: told`Before fifteen letters, ${N} fades into a hum.`,
        body: ['Hold the tongue ready for the next letter, off the gum, and hum for two counts.'],
        letters: [{ label: 'It hides before', ar: 'ت ث ج د ذ ز س ش ص ض ط ظ ف ق ك' }], examples: [[113, 2], [87, 14], [94, 7]],
        find: { task: told`Find the word whose ${N} turns into a hum`, verses: [[113, 3], [94, 2], [109, 3]] }, say: [97, 1],
      },
      {
        id: 'turned-n', rules: ['iqlab'], family: 'hum', title: 'Nūn turns into mīm', term: twin('iqlāb', 'إِقْلَاب'), short: told`Before ${B}, say a hummed ${M}.`,
        body: [told`Close the lips, hum for two counts, then open into the ${B}. The mushaf writes a small ${M} over it.`],
        letters: [{ label: 'It turns before', ar: 'ب' }], examples: [[80, 16], [80, 27], [90, 2]],
        find: { task: told`Find the word whose ${N} turns into ${M}`, verses: [[92, 8], [104, 4], [91, 12]] }, say: [104, 4],
      },
      {
        id: 'melting-n', rules: ['idgham_ghunnah'], family: 'hum', title: 'Nūn melts, with a hum', term: twin('idghām bi-ghunnah', 'إِدْغَام بِغُنَّة'), short: told`Before ${Y}, ${N}, ${M} and ${W} it joins the next word.`,
        body: [told`Drop the ${N}, double the next letter, and hum: ${twin('man yaʿmal', 'مَن يَعْمَلْ')} becomes ${twin('may-yaʿmal', 'مَيَّعْمَلْ')}.`, told`Only between two words. In ${twin('dunyā', 'دُنْيَا')} the ${N} stays.`],
        letters: [{ label: 'It melts into', ar: 'ي ن م و' }], examples: [[80, 28], [87, 10], [85, 21]],
        find: { task: told`Find every word whose last ${N} melts into the next word`, verses: [[99, 7], [111, 5], [105, 4]] }, say: [111, 5],
      },
      {
        id: 'melting-lr', rules: ['idgham'], family: 'silent', title: 'Nūn melts, with no hum', term: twin('idghām bi-ghayri ghunnah', 'إِدْغَام بِغَيْر غُنَّة'), short: told`Before ${L} and ${R} it disappears.`,
        body: [told`Double the ${L} or ${R}, with no hum: ${twin('yakun lahū', 'يَكُن لَّهُۥ')} becomes ${twin('yakul-lahū', 'يَكُلَّهُۥ')}.`],
        letters: [{ label: 'It vanishes before', ar: 'ل ر' }], examples: [[112, 4], [56, 3], [80, 32]],
        find: { task: told`Find every word whose ${N} disappears`, verses: [[104, 1], [101, 7], [107, 4]] }, say: [104, 1],
      },
    ],
  },
  {
    name: 'Finishing touches', lessons: [
      {
        id: 'resting-m', rules: ['ikhfa_shafawi', 'idgham_shafawi'], family: 'hum', title: 'The resting mīm', term: twin('ikhfāʾ wa-idghām shafawī', 'إِخْفَاء وَإِدْغَام شَفَوِيّ'), short: told`Before ${B} and ${M} it hums, elsewhere it is clear.`,
        body: [told`Before ${B}, close the lips lightly. Before ${M}, join the two. Both hum for two counts.`],
        letters: [{ label: 'It hums before', ar: 'ب م' }], examples: [[105, 4], [79, 14], [85, 20]],
        find: { task: told`Find every word whose last ${M} hums`, verses: [[106, 4], [100, 11], [88, 22]] }, say: [106, 4],
      },
      {
        id: 'stops', rules: [], family: 'free', title: 'Where and how to stop', term: twin('waqf', 'وَقْف'), short: 'The last letter comes to rest.',
        body: [told`Drop the last vowel: ${twin('al-ʿālamīna', 'ٱلْعَـٰلَمِينَ')} becomes ${twin('al-ʿālamīn', 'ٱلْعَـٰلَمِينْ')}.`, told`${twin('afwājan', 'أَفْوَاجًا')} becomes ${twin('afwājā', 'أَفْوَاجَا')}, and ${twin('ḥāmiyatun', 'حَامِيَةٌ')} becomes ${twin('ḥāmiyah', 'حَامِيَهْ')}.`],
        examples: [[1, 2], [101, 11], [110, 2, 6, 6]], say: [101, 11],
      },
    ],
  },
];
export const LESSONS: Lesson[] = PATHS.flatMap((p) => p.lessons);
export const lessonOf = (id: string) => LESSONS.find((l) => l.id === id);
export const lessonFor = (rule: Rule) => LESSONS.find((l) => l.rules.includes(rule));

const THROAT = 'ءهعحغخ';
/** Words of a reading that a lesson is about, and words that only take part in it. */
export function wordsFor(l: Lesson, r: Reading): { target: Set<number>; near: Set<number> } {
  const target = new Set<number>(), near = new Set<number>();
  if (l.id === 'clear-n') {
    r.phones.forEach((p, i) => { const n = r.phones[i + 1]; if (p.s === 'ن' && p.kind === 'cons' && p.n === 1 && n?.kind === 'cons' && THROAT.includes(n.s)) target.add(p.w); });
    return { target, near };
  }
  const held = r.holds.filter((h) => l.rules.includes(h.rule));
  held.forEach((h) => target.add(h.w));
  r.words.forEach((w) => { if (w.clusters.some((c) => c.marks.some((m) => l.rules.includes(m.rule)))) (held.length ? near : target).add(w.w); });
  target.forEach((w) => near.delete(w));
  return { target, near };
}

// --- the reading course
/** `ar`: what the step is about, at a glance. */
export interface Unit { id: string; title: string; ar: string; body: string[] }
export const UNITS: Unit[] = [
  { id: 'letters', title: 'The letters', ar: 'ا ب ت', body: ['Arabic runs from right to left. Letters that share a shape differ in their dots: ب ت ث.'] },
  { id: 'shapes', title: 'How they join', ar: 'بـ ـبـ ـب', body: ['Letters change a little at the beginning, in the middle and at the end of a word.', 'Six never join the letter after them: ا د ذ ر ز و.'] },
  { id: 'short', title: 'Short vowels', ar: 'بَ بِ بُ', body: ['A stroke above (فَتْحَة) is “a”, a stroke below (كَسْرَة) is “i”, and a small loop (ضَمَّة) is “u”.'] },
  { id: 'long', title: 'Long vowels and rest', ar: 'بَا بِي بُو', body: ['A letter after the vowel makes it long, two counts: بَا is “bā”.', 'After “a”, a resting و or ي makes “aw” or “ay”: بَوْ بَيْ.', 'A small circle (سُكُون) means there is no vowel: قُلْ is “qul”.'] },
  { id: 'double', title: 'Doubling and tanwīn', ar: 'بّ بًا', body: ['The small w-shaped sign (شَدَّة) doubles its letter: رَبَّ is “rab-ba”.', 'A doubled vowel sign (تَنْوِين) ends in an n: أَحَدٌ is “aḥadun”.'] },
  { id: 'words', title: 'Reading words', ar: 'قُلْ هُوَ', body: ['Real words from the Quran. Say each one aloud, then listen.'] },
];
