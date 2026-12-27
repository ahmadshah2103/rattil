// The way through Arabic: passages and rules, in three rounds. Why it goes like this is written down in research/arabic.md.
// A passage is `surah:verse`, `surah:verse-verse`, or some words of a verse, `2:255/1-19`. What starts with @ is said in the prayer
// besides the Quran. All others are rules (rules.ts). scripts/build-arabic.ts checks that no passage brings too many new words.

export type Route = 'both' | 'meaning' | 'system';
export interface Round { name: string; steps: string[] }
export const ROUNDS: Round[] = [
  { name: 'The prayer', steps: '1:1 the 1:2-4 of 1:5-6 joined 1:7 @bowing is @greeting whose @witness @blessing 112:1-2 112:3-4 not 113:1-2 now 113:3-5 114:1-6 108:1-3 do 103:1-2 103:3 past 110:1-2 110:3 adj 111:1 111:2-3 111:4-5 this 109:1-6 alone call'.split(' ') },
  { name: 'How words are built', steps: '@again2 root 107:1-3 107:4-7 doer 106:1-2 106:3-4 105:1-2 105:3-5 many 104:1-2 104:3-5 104:6-9 she 102:1-4 102:5-8 weak 101:1-5 101:6-7 101:8-11 100:1-4 100:5-8 100:9-11 forms 99:1-4 99:5-8 97:1-3 97:4-5 around 95:1-3 95:4-5 95:6-8 94:1-4 94:5-8 act 93:1-3 93:4-7 93:8-11 passive 96:1-4 96:5-9 96:10-13 96:14-16 96:17-19 time 2:255/1-19 2:255/20-40 2:255/41-50 2:285 2:286/1-12 2:286/13-30 2:286/31-43 2:286/44-49'.split(' ') },
  { name: 'How sentences hang together', steps: '@again3 ends 59:22 59:23 59:24 turned 17:23/1-8 17:23/9-19 17:23/20-25 17:24 inna 31:12 31:13 31:14 31:15/1-22 31:15/23-29 kana 31:16 31:17 31:18 31:19 mood 49:10 49:11/1-22 49:11/23-39 49:12/1-17 49:12/18-31 49:13 letters 24:35/1-9 24:35/10-23 24:35/24-48 if 3:190 3:191/1-21 3:192 3:193 3:194 how 67:1-2 67:3 67:4 55:1-5 55:6-9 55:10-13 55:14-16 only 18:1-2 18:3-4 18:5 18:6-7 18:8-9 18:10 front 25:63-64 25:65-66 25:67 25:68 25:69-70'.split(' ') },
];
/** At most so many new words in a step. */
export const MOST_NEW = 9;
export const isPassage = (id: string) => /^[\d@]/.test(id), isRule = (id: string) => !/^[\d@+]/.test(id);
/** The address of a step: `2:255/1-19` is `2.255_1-19` there. */
export const linkOf = (id: string) => `#/learn/arabic/${id.replace(':', '.').replace('/', '_')}`;
export const stepOf = (at: string) => at.replace('.', ':').replace('_', '/');
/** The steps of a round in the order that somebody has chosen. What was done stays done, only what is left is sorted anew. */
export function sorted(steps: string[], route: Route): string[] {
  if (route === 'both') return steps;
  const say = steps.filter(isPassage), rules = steps.filter(isRule);
  return route === 'meaning' ? [...say, ...rules] : [...rules, ...say];
}
/** The first step that is left, round by round. */
export function nextOf(done: Record<string, number>, route: Route): string | null {
  for (const r of ROUNDS) { const id = sorted(r.steps, route).find((x) => !done[x]); if (id) return id; }
  return null;
}
/** Verses, and words of the first one when it is a part. All from 1. */
export function passageOf(id: string): { s: number; from: number; to: number; words?: [number, number] } | null {
  const m = /^(\d+):(\d+)(?:-(\d+))?(?:\/(\d+)-(\d+))?$/.exec(id);
  return m ? { s: +m[1], from: +m[2], to: +(m[3] ?? m[2]), words: m[4] ? [+m[4], +m[5]] : undefined } : null;
}

// --- the prayer, besides the Quran
export interface Line { ar: string; say: string; keys: string; whole: string; from: [book: string, n: string] }
export interface Prayer { title: string; /** The word that everybody knows it by. */ sign: string; lines: Line[] }
/** The words of a line are parted by spaces, their meanings and keys by “ / ”. A key is `lemma|root`, as in the dictionary; none for كَمَا. */
export const PRAYER: Record<string, Prayer> = {
  '@bowing': { title: 'Bowing and prostrating', sign: 'سُبْحَانَ', lines: [
    { ar: 'ٱللَّهُ أَكْبَرُ', say: 'Allah / (is) greatest', keys: 'اللَّه|أله / أَكْبَر|كبر', whole: 'Allah is the greatest.', from: ['bukhari', '795'] },
    { ar: 'سُبْحَانَ رَبِّيَ ٱلْعَظِيمِ', say: 'glory be to / my Lord / the Great', keys: 'سُبْحان|سبح / رَبّ|ربب / عَظِيم|عظم', whole: 'Glory be to my Lord, the Great.', from: ['abudawud', '871'] },
    { ar: 'سَمِعَ ٱللَّهُ لِمَنْ حَمِدَهُ', say: 'hears / Allah / the one who / praises Him', keys: 'سَمِعَ|سمع / اللَّه|أله / مَن| / حَمْد|حمد', whole: 'Allah hears the one who praises Him.', from: ['bukhari', '795'] },
    { ar: 'رَبَّنَا وَلَكَ ٱلْحَمْدُ', say: 'our Lord / and to You belongs / (all) praise', keys: 'رَبّ|ربب / كَ| / حَمْد|حمد', whole: 'Our Lord, and all praise is Yours.', from: ['bukhari', '795'] },
    { ar: 'سُبْحَانَ رَبِّيَ ٱلْأَعْلَىٰ', say: 'glory be to / my Lord / the Most High', keys: 'سُبْحان|سبح / رَبّ|ربب / أَعْلَى|علو', whole: 'Glory be to my Lord, the Most High.', from: ['abudawud', '871'] },
  ] },
  '@greeting': { title: 'The greeting', sign: 'ٱلتَّحِيَّاتُ', lines: [
    { ar: 'ٱلتَّحِيَّاتُ لِلَّهِ وَٱلصَّلَوَاتُ وَٱلطَّيِّبَاتُ', say: 'the greetings / (are) for Allah / and the prayers / and the good things', keys: 'تَحِيَّة|حيي / اللَّه|أله / صَلاة|صلو / طَيِّبَة|طيب', whole: 'All greetings are for Allah, and all prayers and good things.', from: ['bukhari', '831'] },
    { ar: 'ٱلسَّلَامُ عَلَيْكَ أَيُّهَا ٱلنَّبِيُّ وَرَحْمَةُ ٱللَّهِ وَبَرَكَاتُهُ', say: 'peace / (be) upon you / O / Prophet / and the mercy / of Allah / and His blessings', keys: 'سَلام|سلم / عَلَى| / أَيّ|أيي / نَبِيّ|نبأ / رَحْمَة|رحم / اللَّه|أله / بَرَكَة|برك', whole: 'Peace be upon you, O Prophet, and the mercy of Allah and His blessings.', from: ['bukhari', '831'] },
  ] },
  '@witness': { title: 'The testimony', sign: 'أَشْهَدُ', lines: [
    { ar: 'ٱلسَّلَامُ عَلَيْنَا وَعَلَىٰ عِبَادِ ٱللَّهِ ٱلصَّالِحِينَ', say: 'peace / (be) upon us / and upon / the servants / of Allah / the righteous', keys: 'سَلام|سلم / عَلَى| / عَلَى| / عَبْد|عبد / اللَّه|أله / صالِح|صلح', whole: 'Peace be upon us, and upon the righteous servants of Allah.', from: ['bukhari', '831'] },
    { ar: 'أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا ٱللَّهُ', say: 'I bear witness / that / (there is) no / god / except / Allah', keys: 'شَهِدَ|شهد / أَن| / لا| / إِلٰه|أله / إِلّا| / اللَّه|أله', whole: 'I bear witness that there is no god but Allah.', from: ['bukhari', '831'] },
    { ar: 'وَأَشْهَدُ أَنَّ مُحَمَّدًا عَبْدُهُ وَرَسُولُهُ', say: 'and I bear witness / that / Muhammad / (is) His servant / and His messenger', keys: 'شَهِدَ|شهد / أَنّ| / مُحَمَّد|حمد / عَبْد|عبد / رَسُول|رسل', whole: 'And I bear witness that Muhammad is His servant and messenger.', from: ['bukhari', '831'] },
    { ar: 'ٱلسَّلَامُ عَلَيْكُمْ وَرَحْمَةُ ٱللَّهِ', say: 'peace / (be) upon you all / and the mercy / of Allah', keys: 'سَلام|سلم / عَلَى| / رَحْمَة|رحم / اللَّه|أله', whole: 'Peace be upon you, and the mercy of Allah.', from: ['abudawud', '996'] },
  ] },
  '@blessing': { title: 'The blessing on the Prophet', sign: 'صَلِّ', lines: [
    { ar: 'ٱللَّهُمَّ صَلِّ عَلَىٰ مُحَمَّدٍ وَعَلَىٰ آلِ مُحَمَّدٍ', say: 'O Allah / bless / (upon) / Muhammad / and (upon) / the family / of Muhammad', keys: 'اللَّهُمَّ|أله / صَلَّى|صلو / عَلَى| / مُحَمَّد|حمد / عَلَى| / آل|أول / مُحَمَّد|حمد', whole: 'O Allah, bless Muhammad and the family of Muhammad,', from: ['bukhari', '3370'] },
    { ar: 'كَمَا صَلَّيْتَ عَلَىٰ إِبْرَاهِيمَ وَعَلَىٰ آلِ إِبْرَاهِيمَ', say: 'as / You blessed / (upon) / Abraham / and (upon) / the family / of Abraham', keys: ' / صَلَّى|صلو / عَلَى| / إِبْراهِيم| / عَلَى| / آل|أول / إِبْراهِيم|', whole: 'as You blessed Abraham and the family of Abraham.', from: ['bukhari', '3370'] },
    { ar: 'إِنَّكَ حَمِيدٌ مَجِيدٌ', say: 'indeed You (are) / worthy of praise / glorious', keys: 'إِنّ| / حَمِيد|حمد / مَجِيد|مجد', whole: 'You are worthy of all praise, glorious.', from: ['bukhari', '3370'] },
    { ar: 'ٱللَّهُمَّ بَارِكْ عَلَىٰ مُحَمَّدٍ وَعَلَىٰ آلِ مُحَمَّدٍ', say: 'O Allah / give blessing / to / Muhammad / and to / the family / of Muhammad', keys: 'اللَّهُمَّ|أله / بارَكَ|برك / عَلَى| / مُحَمَّد|حمد / عَلَى| / آل|أول / مُحَمَّد|حمد', whole: 'O Allah, give blessing to Muhammad and the family of Muhammad,', from: ['bukhari', '3370'] },
    { ar: 'كَمَا بَارَكْتَ عَلَىٰ إِبْرَاهِيمَ وَعَلَىٰ آلِ إِبْرَاهِيمَ إِنَّكَ حَمِيدٌ مَجِيدٌ', say: 'as / You gave blessing / to / Abraham / and to / the family / of Abraham / indeed You (are) / worthy of praise / glorious', keys: ' / بارَكَ|برك / عَلَى| / إِبْراهِيم| / عَلَى| / آل|أول / إِبْراهِيم| / إِنّ| / حَمِيد|حمد / مَجِيد|مجد', whole: 'as You gave blessing to Abraham and the family of Abraham. You are worthy of all praise, glorious.', from: ['bukhari', '3370'] },
  ] },
};
/**
 * Al-Fātiḥah comes back in the second and in the third round, and more of it is seen. First each word is taken apart: a number says how many
 * letters a part has, the last one has the rest. Then each word answers a question, which is the old way to find its place in the sentence.
 */
export const AGAIN: Record<string, { title: string; lines: Record<number, string> }> = {
  '@again2': { title: 'Al-Fātiḥah, taken apart', lines: {
    1: '1 in|name / (of) Allah / 2 the|Most Gracious / 2 the|Most Merciful', 2: '2 all|praise / 1 for|Allah / Lord / 2 of the|worlds', 4: 'Master / (of the) Day / 2 of the|Judgement',
    5: '3 only|You / 1 we|worship / 1 and|3 only|You / 1 we|ask for help', 6: '3 guide!|us / 2 the|path / 2 the|straight',
    7: 'path / of those whom / 4 blessed|You / 3 on|them / not / 2 the ones|met with anger / 3 on|them / 1 and|not / 2 the ones|astray',
  } },
  '@again3': { title: 'Al-Fātiḥah, word by word a question', lines: {
    1: 'with what? / whose name? / what is He like? / what is He like?', 2: 'what is it about? / whose is it? / who is He? / Lord of what?', 4: 'who is He? / Master of what? / which day?',
    5: 'whom alone? / what do we do? / and whom alone? / what do we ask for?', 6: 'what do we ask? / to where? / what is it like?',
  } },
};
