import type { Hold, Rule } from './tajweed/phonetize.ts';
import { A, B, L, M, N, told, twin, W, Y, type Text, type Twin } from './told.ts';

/** Colour families, after the convention of printed tajweed mushafs. */
export type Family = 'six' | 'four' | 'free' | 'two' | 'hum' | 'bounce' | 'heavy' | 'silent';
export const FAMILIES: { id: Family; name: string; ar: string }[] = [
  { id: 'six', name: 'Hold 6', ar: 'مَدّ لَازِم' },
  { id: 'four', name: 'Hold 4', ar: 'مَدّ مُتَّصِل وَمُنْفَصِل' },
  { id: 'free', name: 'Hold 2, 4 or 6', ar: 'مَدّ عَارِض وَلِين' },
  { id: 'two', name: 'Hold 2', ar: 'مَدّ طَبِيعِيّ' },
  { id: 'hum', name: 'Hum', ar: 'غُنَّة' },
  { id: 'bounce', name: 'Bounce', ar: 'قَلْقَلَة' },
  { id: 'heavy', name: 'Heavy', ar: 'تَفْخِيم' },
  { id: 'silent', name: 'Silent', ar: 'لَا يُلْفَظ' },
];
export const familyOf: Record<Rule, Family> = {
  lazim: 'six', muttasil: 'four', munfasil: 'four', arid: 'free', lin: 'free', tabii: 'two',
  ghunnah: 'hum', ikhfa: 'hum', iqlab: 'hum', idgham_ghunnah: 'hum', ikhfa_shafawi: 'hum', idgham_shafawi: 'hum',
  qalqalah: 'bounce', heavy: 'heavy', idgham: 'silent', shamsi: 'silent', wasl: 'silent', silent: 'silent',
};

/** `term`: what the rule is called in Arabic. */
export interface RuleInfo { name: string; term: Twin; what: Text }
export const RULES: Record<Rule, RuleInfo> = {
  tabii: { name: 'Natural hold', term: twin('madd ṭabīʿī', 'مَدّ طَبِيعِيّ'), what: 'A plain long vowel: two counts.' },
  muttasil: { name: 'Connected hold', term: twin('madd muttaṣil', 'مَدّ مُتَّصِل'), what: 'A long vowel, then a hamza in the same word: four counts.' },
  munfasil: { name: 'Separated hold', term: twin('madd munfaṣil', 'مَدّ مُنْفَصِل'), what: 'A long vowel, then a hamza in the next word: four counts, or two if you stop between them.' },
  lazim: { name: 'Necessary hold', term: twin('madd lāzim', 'مَدّ لَازِم'), what: 'A long vowel, then a doubled or resting letter: six counts.' },
  arid: { name: 'Stopping hold', term: twin('madd ʿāriḍ lis-sukūn', 'مَدّ عَارِض لِلسُّكُون'), what: 'A long vowel just before a stop: two, four or six counts.' },
  lin: { name: 'Soft hold', term: twin('madd līn', 'مَدّ لِين'), what: told`A resting ${W} or ${Y} after ${A}, just before a stop: two, four or six counts.` },
  ghunnah: { name: 'Hum on a doubled letter', term: twin('ghunnah', 'غُنَّة'), what: told`A doubled ${N} or ${M} hums for two counts.` },
  ikhfa: { name: 'Hidden nūn', term: twin('ikhfāʾ', 'إِخْفَاء'), what: told`The tongue waits near the next letter, and the ${N} hums for two counts.` },
  iqlab: { name: 'Nūn turns into mīm', term: twin('iqlāb', 'إِقْلَاب'), what: told`Before ${B}, ${N} becomes a light ${M}, hummed for two counts.` },
  idgham_ghunnah: { name: 'Nūn melts, with a hum', term: twin('idghām bi-ghunnah', 'إِدْغَام بِغُنَّة'), what: told`The ${N} melts into the next word, and hums for two counts.` },
  idgham: { name: 'Merging', term: twin('idghām', 'إِدْغَام'), what: 'It disappears into the next letter, with no hum.' },
  ikhfa_shafawi: { name: 'Mīm before bāʾ', term: twin('ikhfāʾ shafawī', 'إِخْفَاء شَفَوِيّ'), what: 'Close the lips lightly, and hum for two counts.' },
  idgham_shafawi: { name: 'Mīm into mīm', term: twin('idghām shafawī', 'إِدْغَام شَفَوِيّ'), what: 'The two become one, hummed for two counts.' },
  qalqalah: { name: 'Bounce', term: twin('qalqalah', 'قَلْقَلَة'), what: 'At rest, it rings with a short echo.' },
  heavy: { name: 'Heavy letter', term: twin('tafkhīm', 'تَفْخِيم'), what: 'Raise the back of the tongue, so that the sound fills the mouth.' },
  shamsi: { name: 'Sun letter', term: twin('lām shamsiyyah', 'لَام شَمْسِيَّة'), what: told`The ${L} of ${twin('al-', 'ٱلْ')} is silent, and the next letter is doubled.` },
  wasl: { name: 'Joining alif', term: twin('hamzat al-waṣl', 'هَمْزَة الوَصْل'), what: 'Said only when you start on this word.' },
  silent: { name: 'Silent letter', term: twin('lā yulfaẓ', 'لَا يُلْفَظ'), what: 'Written, but not said here.' },
};

/** Counts each rule is held for, where there are any. */
export const sizeOf: Partial<Record<Rule, number>> = { lazim: 6, muttasil: 4, munfasil: 4, arid: 4, lin: 4, tabii: 2, ghunnah: 2, ikhfa: 2, iqlab: 2, idgham_ghunnah: 2, ikhfa_shafawi: 2, idgham_shafawi: 2 };

/** What to do on a hold, in one word. */
export const actOf = (h: Pick<Hold, 'kind'>) => (h.kind === 'nasal' ? 'hum' : 'hold');

/** Rules that are practised and reviewed on their own. */
export const TRAINED: Rule[] = ['tabii', 'muttasil', 'munfasil', 'lazim', 'arid', 'ghunnah', 'ikhfa', 'iqlab', 'idgham_ghunnah', 'ikhfa_shafawi', 'idgham_shafawi', 'qalqalah'];
