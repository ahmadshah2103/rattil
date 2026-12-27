// The names of Allah, where a word is said as one of them. “Mighty”, “believer” and “peace” are what those words mean of people and things.
// Of Him they are the Almighty, the Giver of Security and the Giver of Peace, and the wrong answers beside such a name are other names.
import { ref } from '../quran.ts';
import { A } from './word.ts';

/** Each line has names that say something alike, so that none of them is a wrong answer for another. Behind the name: how a translation
 *  writes it when it is one, or the only verse where it is. */
const LIST = `
  رَحِيم Most Merciful /Merciful/ | رَءُوف Most Kind /Kind/ | وَدُود Most Loving /Loving/ | بَرّ Most Kind /Kind/ | لَطِيف Most Subtle /Subtle/
  غَفُور Most Forgiving /Forgiv/ | غَفّار Ever Forgiving /Forgiv/ | تَوّاب Accepter of Repentance /Oft-|Accept/ | عَفُوّ Ever Pardoning /Pardon/ | حَلِيم Most Forbearing /Forbearing/
  عَزِيز Almighty /All-Mighty|Almighty/ | قَدِير All-Powerful /All-Powerful/ | قَوِيّ All-Strong /All-Strong/ | مَتِين Strong 51:58 | جَبّار Compeller 59:23 | قَهّار Prevailing /Irresistible|Prevail/ | قاهِر Subjugator /Subjugat/ | مُقْتَدِر All-Powerful 54:55
  عَلِيم All-Knowing /All-Know|All-Aware/ | خَبِير All-Aware /All-Aware/ | عَلّام All-Knower /Knower/ | حَكِيم All-Wise /All-Wise|Most Wise/ | سَمِيع All-Hearing /All-Hear/ | بَصِير All-Seeing /All-See/ | شَهِيد Witness /\bWitness\b/ | رَقِيب Ever-Watchful /Watch/
  عَلِيّ Most High /Most High/ | كَبِير Most Great /Most Great/ | عَظِيم Most Great /Most Great/ | مُتَعال Most High 13:9 | مُتَكَبِّر Supreme 59:23
  خالِق Creator /\bCreator\b/ | بارِئ Maker 59:24 | مُصَوِّر Fashioner 59:24 | فاطِر Originator /Creator|Originator/ | خَلّاق Creator of all /Creator/
  مُهَيْمِن Guardian 59:23 | وَلِيّ Protector /^\W*(the |a )?(\(.*?\) ?)?Protect/ | مَوْلَى Protector /^\W*(the |a )?(\(.*?\) ?)?Protect/ | نَصِير Helper /^\W*(and |the |a )*Helper/ | وَكِيل Trustee /Disposer|Trustee/
  شَكُور Most Appreciative /Appreciative/ | شاكِر All-Appreciative /Appreciative/
  غَنِيّ Free of need /Free (of|from) need|Self-[Ss]ufficient/ | حَمِيد Praiseworthy /Praiseworthy/ | واسِع All-Encompassing /All-Encompassing/ | مُحِيط All-Encompassing /All-Encompassing/
  رَزّاق Provider /Provider/ | وَهّاب Bestower /Bestower/
  مَلِك King /\b(King|Sovereign)\b/ | فَتّاح Judge 34:26
  قُدُّوس Holy One /Holy/ | سَلام Giver of Peace 59:23 | حَقّ Truth /\bTrue\b/ | مُؤْمِن Giver of Security 59:23
  حَيّ Ever-Living /Ever-Living/ | قَيُّوم Sustainer of all /Sustain|Subsist/
  أَوَّل First 57:3 | آخِر Last 57:3 | ظاهِر Evident 57:3 | باطِن Hidden 57:3`;
interface Name { says: string; like: number; is: (v: number, say: string) => boolean }
const NAMES = new Map<string, Name>(LIST.trim().split('\n').flatMap((line, like) => line.trim().split(' | ').map((t): [string, Name] => {
  const [, word, says, , test, at] = /^(\S+) (.*?) (\/(.*)\/|(\d+:\d+))$/.exec(t)!, seen = test ? new RegExp(test) : null;
  return [word, { says, like, is: (v, say) => (at ? ref(v) === at : seen!.test(say) || (!say && /^59:2[234]$/.test(ref(v)))) }];
})));
const nameOf = (k: number) => NAMES.get(A.words[k][0].split('|')[0]);
/** Whether the word is said there as a name of Allah. `say`: what stands under it. */
export const isName = (k: number, v: number, say: string) => !!nameOf(k)?.is(v, say);
/** The name in English, without “the”. */
export const sayName = (k: number) => nameOf(k)?.says ?? '';
/** English says these with “the” only. */
const ONLY = /^(First|Last|Evident|Hidden|Truth|King|Judge|Strong|Supreme|Compeller|Prevailing|Holy One|Maker|Fashioner|Guardian)$/;
/** Whether the word `x` is another name, with another meaning. `the`: they are said with “the”. */
export const otherName = (k: number, x: number, the: boolean) => { const a = nameOf(k), b = nameOf(x); return !!a && !!b && a.like !== b.like && a.says !== b.says && (the || !ONLY.test(b.says)); };
