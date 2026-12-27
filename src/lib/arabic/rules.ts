// The rules of the language: what each one says, where the Quran shows it, and what is asked about it. Every example is from the Quran,
// `2:2/2` being the second word of 2:2. What a verb says is put together in word.ts, so that right and wrong answers are made alike.
// In what is said, *x* has the colour of the letters it belongs to, ~x~ that of the one something is done to, @x@ that of “of”.
// A wrong answer never says anything about Allah or His messengers that is not so.
import { idx, wordsOf } from '../quran.ts';
import type { Lit } from '../../ui/bits.tsx';
import { A, brief, clause, does, done, entriesOf, indexOf, isStem, nounOf, OBJECT, OWNER, partsOf, past, place, roleOf, stemOf, SUBJECT, verbOf } from './word.ts';

/** The words `a` to `b` of verse `v`, all from 0. */
export interface Place { v: number; a: number; b: number }
export interface Shown extends Place { say: string[] }
interface Entry extends Place { f: string[]; tap?: number }
export interface Rule { id: string; title: string; ar: string; line: string; table?: [ar: string, says: string][]; count: number; show: Shown[]; bank: Entry[] }

const SAID: Record<string, { title: string; ar: string; line: string; table?: string; show: string; bank: string }> = {
  the: { title: 'The, and a', ar: 'المعرفة والنكرة', line: 'ٱلْ in front is “the”. An -n at the end is “a”.',
    show: `2:2/2 *the* book; 6:92/2 *a* book; 2:214/19 *the* messenger; 81:19/3 *a* messenger`,
    bank: `96:10/1 servant; 93:6/3 orphan; 93:9/2 orphan; 111:5/3 rope; 106:3/4 house; 105:1/7 elephant; 88:4/2 fire; 3:49/17 bird; 2:2/2 book; 5:15/22 book; 91:1/1 sun; 91:2/1 moon; 91:3/1 day; 93:2/1 night; 88:12/2 spring; 24:35/19 tree; 2:35/15 tree; 36:20/5 man; 2:259/5 town; 4:75/19 town; 7:138/4 sea; 24:40/4 sea; 24:35/15 star; 86:3/1 star; 71:19/4 earth; 2:248/26 sign; 50:37/8 heart; 55:12/1 grain; 12:36/3 prison; 12:19/10 boy; 18:74/5 boy; 18:82/2 wall; 18:77/14 wall; 18:71/6 ship` },
  of: { title: 'X of Y', ar: 'الإضافة', line: 'Two nouns side by side: the second is the “of”. It mostly ends in -i.',
    show: `1:4/2-3 the Day | *of* Judgement; 114:2/1-2 the King | *of* mankind; 48:29/2-3 the messenger | *of* Allah`,
    bank: `
    1:2/3-4 the Lord of the worlds | the worlds of the Lord | the Lord and the worlds
    114:3/1-2 the God of mankind | God and mankind | mankind before God
    113:1/3-4 the Lord of the daybreak | the Lord and the daybreak | the daybreak with the Lord
    110:1/3-4 the help of Allah | help and Allah | Allah helped
    110:2/5-6 the religion of Allah | religion and Allah | religion is for Allah
    97:1/4-5 the Night of Decree | the decree of the night | night and decree
    104:6/1-2 the fire of Allah | fire and Allah | a fire for Allah
    105:1/6-7 the companions of the elephant | the elephant of the companions | the companions and the elephant
    25:63/1-2 the servants of the Most Gracious | the servants and the Most Gracious | the Most Gracious to the servants
    24:35/2-3 the light of the heavens | the heavens of light | light and heavens
    98:1/6-7 the people of the Book | the book of the people | the people and the book
    7:44/2-3 the companions of the Garden | the garden of the companions | the companions and the garden
    2:185/1-2 the month of Ramadan | Ramadan and the month | the months after Ramadan
    78:17/2-3 the Day of Decision | the decision of the day | the day and the decision
    2:218/12-13 the mercy of Allah | mercy and Allah | Allah had mercy
    27:44/27-28 the Lord of the worlds | the worlds of the Lord | the Lord and the worlds
    12:10/9-10 the bottom of the well | the well at the bottom | the bottom and the well
    28:7/3-4 the mother of Moses | Moses and the mother | Moses of the mother
    12:30/5-6 the wife of the minister | the minister of the wife | the wife and the minister` },
  joined: { title: 'Small words in front', ar: 'حروف الجر والعطف', line: 'Words of one letter are written onto the next word.', table: 'وَ and / فَ so, then / بِ with, by, in / لِ for, to / كَ like',
    show: `96:4/3 *with* the pen; 1:2/2 *for* Allah; 110:1/5 *and* the victory; 105:5/2 *like* straw`,
    bank: `96:4/3 with | the pen; 105:4/2 with | stones; 2:119/3 with | the truth; 48:28/5 with | guidance; 101:5/3 like | wool; 101:4/4 like | moths; 55:14/5 like | pottery; 55:24/6 like | mountains; 55:37/6 like | red hide; 7:179/24 like | cattle; 2:2/7 for | those mindful of Allah; 55:10/3 for | the creatures; 3:96/5 for | mankind; 108:2/2 for | your Lord; 56:73/5 for | the travellers; 114:6/3 and | mankind; 55:7/1 and | the sky; 55:6/2 and | the trees; 106:2/4 and | the summer; 108:2/1 so | pray; 110:3/1 so | glorify; 107:4/1 so | woe; 3:51/5 so | worship Him` },
  is: { title: 'No word for “is”', ar: 'المبتدأ والخبر', line: '“Is” is not said. What is spoken of comes first, then what is said about it.',
    show: `112:1/3-4 Allah | (is) One; 1:2/1-2 praise | (is) for Allah; 97:3/1-3 the Night | of Decree | (is) better`,
    bank: `
    48:29/1-3 Muhammad is the messenger of Allah | Muhammad’s messenger from Allah | Muhammad and the messenger of Allah
    24:35/1-3 Allah is the light of the heavens | the light of Allah in heaven | Allah and the light of the heavens
    39:62/1-4 Allah is the Creator of all things | Allah, the Creator of all things | the creation of all things by Allah
    97:3/1-3 the Night of Decree is better | a better night of decree | the best of the nights
    42:15/19-20 Allah is our Lord | Allah, our Lord | for Allah, our Lord
    3:52/13-15 we are the helpers of Allah | our help is from Allah | we and the helpers of Allah
    4:128/16-17 peace is better | a better peace | peace and goodness
    2:163/1-3 your God is one God | your one God | for your one God
    18:46/1-4 wealth and sons are the adornment of life | the wealth of the sons adorned life | the adornment of wealth and sons
    2:187/8-10 they are clothing for you | their clothing and yours | clothing from them to you
    2:257/1-4 Allah is the protector of those who believed | Allah and the protector of those who believed | the protector believed in Allah
    4:34/15-16 the righteous women are obedient | the obedient, righteous women | the righteous women and the obedient women
    55:5/1-3 the sun and the moon are in calculated courses | the sun of the calculated moon | the calculation of the sun and the moon` },
  whose: { title: 'My, your, his', ar: 'الضمائر المتصلة', line: 'Whose it is hangs at the end of the word.', table: 'ـِي my / ـنَا our / ـكَ your / ـكُمْ your (all) / ـهُ his / ـهَا her / ـهُمْ their',
    show: `87:1/3 *your* Lord; 111:5/2 *her* neck; 99:6/6 *their* deeds; 109:6/2 *your* religion`,
    bank: `79:24/3 Lord; 2:5/5 Lord; 2:127/8 Lord; 2:112/11 Lord; 18:98/5 Lord; 109:6/2 religion; 2:217/42 religion; 107:5/4 prayer; 17:110/15 prayer; 94:1/4 chest; 104:3/3 wealth; 92:11/4 wealth; 94:3/3 back; 105:2/3 plot; 101:6/4 scales; 99:2/3 burdens | its; 99:4/3 news | its; 99:6/6 deeds; 2:139/9 deeds; 2:139/11 deeds; 21:75/3 mercy; 48:25/30 mercy; 21:53/3 forefathers; 26:26/4 forefathers; 26:117/4 people; 71:1/5 people; 2:54/4 people; 19:27/3 people; 12:4/4 father; 28:23/25 father; 2:10/2 hearts; 2:74/3 hearts; 28:10/14 heart; 2:97/9 heart; 75:16/4 tongue; 26:13/5 tongue; 20:17/3 right hand; 17:14/2 book; 69:19/4 book` },
  not: { title: 'Not', ar: 'النفي', line: 'The small word before the verb tells the time as well.', table: 'لَا not / لَمْ did not / لَنْ will not / مَا not',
    show: `109:2/1-2 I *do not* | worship; 112:3/1-2 He *did not* | beget; 18:67/3-4 you *will not* | be able`,
    bank: `84:20/3-4; 84:21/5-6; 8:21/7-8; 26:226/4-5; 26:152/5-6; 2:13/18-19; 2:6/10-11; 3:119/4-5; 36:22/3-4; 96:5/4-5; 90:7/3-4; 3:188/11-12; 7:87/10-11; 27:22/7-8; 49:14/5-6; 28:36/12-13` },
  now: { title: 'Who does it: now', ar: 'المضارع', line: 'For now and for later, the first letter says who.', table: 'أَ I / نَـ we / تَـ you; she / يَـ he; they',
    show: `1:5/2 *we* worship; 113:1/2 *I* seek refuge; 100:9/2 *he* knows; 109:2/4 *you all* worship`,
    bank: `114:5/2; 110:2/3; 83:11/2; 83:17/7; 107:6/3; 104:3/1; 82:12/1; 100:9/2; 96:9/3; 96:14/5; 1:5/2; 1:5/4; 26:75/5; 32:26/18; 3:154/22; 2:80/18; 2:234/24; 7:53/30; 5:80/1; 74:44/3; 26:72/5; 7:203/10; 11:38/16; 20:46/6; 2:30/25; 109:2/2; 36:64/5; 2:3/8` },
  do: { title: 'Do! Do not!', ar: 'الأمر والنهي', line: 'A command stops short at its end. With لَا before it, it is “do not”.',
    show: `109:1/1 say*!*; 1:6/1 guide us*!*; 96:1/1 read*!*; 9:40/19-20 *do not* | grieve*!*`,
    bank: `108:2/1; 109:1/1; 89:29/1; 110:3/4 Him; 3:51/5 Him; 4:36/1; 17:107/2; 9:105/2; 3:50/19; 26:16/3; 76:26/5 Him; 68:40/1; 89:28/1; 96:19/4; 96:1/1; 93:9/3-4; 96:19/2-3; 33:53/4-5; 26:156/1-2; 24:28/6-7 it; 4:6/14-15 it; 24:11/7-8 it; 2:43/5` },
  past: { title: 'Who did it', ar: 'الماضي', line: 'For what has happened, the end says who.', table: 'ـَ he / ـَتْ she / ـُوا they / ـْتَ you / ـْتُمْ you all / ـْتُ I / ـْنَا we',
    show: `96:1/5 *he* created; 1:7/3 *You* blessed; 97:1/2 *We* sent it down; 103:3/3 *they* believed`,
    bank: `92:5/3; 92:16/2; 102:2/2; 83:32/3; 84:25/3; 2:285/22; 36:25/2; 59:10/2; 13:33/8; 21:62/3; 21:53/2; 2:286/17; 51:25/2; 81:14/1; 41:52/9; 18:9/2; 44:20/2; 12:89/3; 28:33/4; 18:63/8; 28:24/11; 26:29/3; 10:72/2; 104:2/2; 7:23/3; 27:44/21; 28:16/4; 20:96/2; 26:21/1` },
  adj: { title: 'The straight path', ar: 'النعت', line: 'What describes comes second and looks like its noun. If only the first has ٱلْ, it is a sentence.',
    show: `1:6/2-3 *the* path | *the* straight; 3:51/7-8 *a* path | *a* straight; 2:218/14-15 and Allah | (is) forgiving`,
    bank: `69:40/3-4 messenger | noble; 15:87/6-7 Quran | great; 85:21/3-4 Quran | glorious; 12:1/4-5 book | clear; 5:15/22-23 book | clear; 2:10/8-9 punishment | painful; 10:88/28-29 punishment | painful; 4:13/17-18 success | great; 4:73/17-18 success | great; 2:8/7-8 day | last; 6:15/8-9 day | tremendous; 78:2/2-3 announcement | great; 2:144/13-14 mosque | sacred; 95:3/2-3 city | secure; 27:29/7-8 letter | noble; 44:51/4-5 place | secure; 14:24/9-10 tree | good; 4:1/8-9 soul | single; 89:27/2-3 soul | peaceful; 9:129/14-15 throne | great; 27:23/10-11 throne | great; 26:63/12-13 mountain | great` },
  this: { title: 'This, that, the one who', ar: 'الإشارة والموصول', line: 'They point at something, or begin to tell about it.', table: 'هَٰذَا this / هَٰذِهِ this (she) / ذَٰلِكَ that / تِلْكَ that (she) / أُولَٰئِكَ those / ٱلَّذِي the one who / ٱلَّذِينَ those who',
    show: `106:3/3-4 *this* | House; 2:35/14-15 *this* | tree; 2:2/1-2 *that* | Book; 106:4/1-2 *the One who* | fed them`,
    bank: `
    95:3/1-2 this city | that city | these cities
    106:3/3-4 this House | that House | the one who built the house
    2:35/14-15 this tree | that tree | those trees
    2:230/25-27 those are the limits | this is the limit | the one who limits
    2:5/6-8 those are the successful | this is success | the one who succeeds
    107:1/2-3 the one who denies | those who deny | this denial
    96:1/4-5 the One who created | those He created | this creation
    104:2/1-2 the one who gathered | those who gathered | that gathering
    103:3/2-3 those who believed | the one who believed | this belief
    107:6/1-3 those who show off | the one who shows off | that showing off
    114:5/1-2 the one who whispers | those who whisper | this whispering
    98:7/6-9 those are the best of creation | this is the best of creation | the one who is best
    21:92/2-3 this is your community | those are your communities | that was your community
    2:141/1-2 that is a community | this is a community | the one who leads a community
    4:78/31-32 these people | this man | the one who stands
    107:2/1-3 that is the one who pushes away | this pushes away | those who push away` },
  alone: { title: 'I, you, he', ar: 'الضمائر المنفصلة', line: '“Am”, “are” and “is” are in them already.', table: 'أَنَا I / نَحْنُ we / أَنتَ you / أَنتُمْ you all / هُوَ he / هِيَ she / هُمْ they',
    show: `109:4/2-3 *I* (am) | a worshipper; 109:3/2-3 *you all* (are) | worshippers; 112:1/2-3 *He* (is) | Allah; 3:52/13-15 *we* (are) | the helpers | of Allah`,
    bank: `109:4/2-3 I | a worshipper; 109:3/2-3 you all | worshippers; 2:5/7-8 they | the successful; 12:90/6-7 I | Joseph; 2:14/15-16 we | mocking; 2:11/10-11 we | putting things right; 2:132/15-16 you all | devoted; 26:44/8-9 we | the winners; 18:18/3-4 they | asleep; 7:12/9-10 I | better; 11:12/21-22 you | a warner; 88:21/3-4 you | one who reminds; 16:4/6-7 he | an opponent; 2:112/6-7 he | one who does good; 4:92/29-30 he | a believer; 2:217/44-45 he | a disbeliever` },
  call: { title: 'O …!', ar: 'النداء', line: 'يَا calls someone. Before ٱلْ it is يَا أَيُّهَا.',
    show: `109:1/2-3 *O* | disbelievers; 31:13/7 *O* my dear son; 2:127/8 our Lord*!*`,
    bank: `2:21/1-2 mankind; 2:35/2 Adam; 20:11/4 Moses; 3:42/4 Mary; 3:64/2-3 people of the Book | the people of the Book; 36:20/8 my people; 12:4/5 my father; 109:1/2-3 disbelievers | the disbelievers; 31:13/7 my dear son; 27:18/9-10 ants | the ants; 33:32/1-2 wives of the Prophet | the wives of the Prophet; 21:69/2 fire | the fire; 11:44/2 earth | the earth; 5:22/2 Moses; 2:40/1-2 children of Israel | the children of Israel; 12:39/1-2 my two companions of the prison` },
  root: { title: 'Three letters, one idea', ar: 'الجذر', line: 'Three letters carry the idea. What stands around them makes the word.',
    show: `1:5/2 we *worship*; 109:4/3 a *worshipper*; 19:93/10 a *servant*; 25:63/1 the *servants*`,
    bank: `1:3/2 رَحْمَة|رحم | حَرام|حرم | مَرَض|مرض; 96:4/2 عِلْم|علم | عَمَل|عمل | لَعِب|لعب; 109:2/4 عِبادَت|عبد | بَعِيد|بعد | وَعْد|وعد; 110:1/3 ناصِر|نصر | صَدْر|صدر | نَظَرَ|نظر; 96:3/3 كَرِيم|كرم | مَكَرَ|مكر | يَرْكَعُ|ركع; 2:2/2 كَتَبَ|كتب | كَسَبَ|كسب | كَذَبَ|كذب; 103:3/5 أَصْلَحَ|صلح | صاحِب|صحب | حُصِّلَ|حصل; 110:3/4 مَغْفِرَة|غفر | فَرِيق|فرق | فَرَغْ|فرغ; 1:2/1 حَمِيد|حمد | حَدِيث|حدث | حَدِيد|حدد; 96:1/5 خالِق|خلق | قَلْب|قلب | خَلْف|خلف; 109:1/3 كُفْر|كفر | يَتَفَكَّرُ|فكر | كَثِير|كثر; 1:2/4 عِلْم|علم | عَمَل|عمل | لَعِب|لعب; 2:3/8 نَفَقَة|نفق | قَوْم|قوم | نَفْس|نفس; 3:134/13 حَسَنَة|حسن | حِساب|حسب | نَحْس|نحس; 2:44/10 عَقَلُ|عقل | قالَ|قول | عَلَق|علق; 2:153/10 صَبْر|صبر | بَصِير|بصر | صَرْف|صرف; 2:11/11 صالِح|صلح | صاحِب|صحب | حُصِّلَ|حصل; 6:103/3 بَصِير|بصر | صَبْر|صبر | بِرّ|برر; 4:58/10 حِكْمَة|حكم | حَمَلَ|حمل | كَلِمَة|كلم; 12:3/5 قَصَّ|قصص | قَسَم|قسم | صِدْق|صدق` },
  doer: { title: 'The one who does it', ar: 'اسم الفاعل واسم المفعول', line: 'Like فَاعِل is the one who does it, like مَفْعُول what it is done to. Longer verbs take مُـ for both.',
    show: `109:4/3 *one who* worships; 105:5/3 *what is* eaten; 37:72/4 *those who* warn; 37:73/5 *those who are* warned`,
    bank: `113:5/3 envy | one; 85:3/1 witness | one; 85:3/2 witness | what; 37:172/3 help | those; 86:10/6 help | one; 36:3/3 send | those; 37:72/4 warn | those; 37:73/5 warn | those; 85:22/3 guard | what; 86:4/6 guard | one; 105:5/3 eat | what; 17:33/11 wrong | one; 18:35/4 wrong | one; 2:282/13 write | one | only; 109:3/3 worship | those; 2:153/10 be patient | those; 109:1/3 disbelieve | those | only; 70:22/2 pray | those | only; 101:4/5 scatter | what; 11:7/20 raise | those; 56:51/5 deny | those; 5:13/32 do good | those | only; 6:155/4 bless | what; 3:193/4 call | one; 83:21/2 bring near | those; 2:14/16 mock | those` },
  many: { title: 'More than one', ar: 'الجمع', line: 'An ending, or the word is built anew from its letters.', table: 'ـُونَ who do it / ـِينَ to them, of them / ـَات more than one “she”',
    show: `81:19/3 a messenger; 2:285/14 and His messenger*s*; 109:4/3 a worshipper; 109:3/3 worshipper*s*`,
    bank: `113:4/5 knot | knots; 114:5/4 chest | chests; 100:10/4 chest | chests; 109:1/3 disbeliever | disbelievers; 109:3/3 worshipper | worshippers; 104:7/4 heart | hearts; 88:19/2 mountain | mountains; 100:9/7 grave | graves; 20:8/7 name | names; 97:4/2 angel | angels; 31:27/7 pen | pens; 21:61/5 eye | eyes; 5:20/15 king | kings; 24:61/21 house | houses; 31:2/2 sign | signs; 7:75/23 believer | believers; 21:14/5 wrongdoer | wrongdoers; 23:19/4 garden | gardens; 2:266/6 garden | gardens; 9:18/3 mosque | mosques; 7:46/5 man | men; 36:20/5 man | men; 54:12/3 spring | springs; 21:103/6 angel | angels; 12:43/6 cow | cows; 82:2/2 star | stars; 47:15/7 river | rivers` },
  she: { title: 'She', ar: 'المؤنث', line: 'ـَة and ـَتْ are “she”. Things are he or she as well.', table: 'ـَة a noun / ـَتْ she did / تَـ she does / ـهَا her',
    show: `19:18/1 *she* said; 99:2/3 *its* burdens; 80:33/2 *it* came; 104:7/1-2 *which* | *it* mounts`,
    bank: `19:18/1; 31:14/4; 3:30/6; 81:14/1; 6:158/26; 91:11/1; 2:286/9; 80:33/2; 12:23/8; 27:23/5; 28:10/8; 28:11/4; 12:31/2; 12:31/4; 19:22/1; 19:27/1; 51:29/1; 91:1/1-2 ?1; 99:1/2-4 ?2; 99:2/1-3 ?2; 2:286/4-6 ?1; 4:1/8-11 ?1; 11:6/3-9 ?1; 14:24/9-11 ?1; 16:18/3-6 ?1; 36:38/1-4 ?1` },
  weak: { title: 'Letters that come and go', ar: 'المعتل', line: 'و, ي and ا come and go. Know the verb by the letters that stay.',
    show: `99:3/1 and he *said*; 2:8/4 he *says*; 109:1/1 *say*!; 3:16/9 and *protect* us!`,
    bank: `90:7/4; 102:2/2; 44:20/2; 7:59/16; 2:35/11; 18:77/21; 5:117/21; 19:23/8; 74:2/1; 44:49/1; 19:27/8; 20:47/13; 18:63/8; 96:17/1; 12:32/4; 5:116/8; 20:45/4` },
  forms: { title: 'More letters, more meaning', ar: 'المزيد', line: 'One more letter: mostly it makes somebody do it.', table: 'ـّ to make do / أَ to make do / ـَا to do it with, against',
    show: `82:12/1 they *know*; 2:102/14 they *teach*; 28:21/1 so he *went out*; 2:36/4 so he *brought* them both *out*`,
    bank: `20:71/11 عَلِمَ|to know | teach; 2:102/14 عَلِمَ|to know | teach; 2:36/4 خَرَجَ|to go out | bring out; 20:63/7 خَرَجَ|to go out | bring out; 26:35/3 خَرَجَ|to go out | bring out; 74:44/3 طَعِمَ|to eat | feed; 76:8/1 طَعِمَ|to eat | feed; 20:79/1 ضَلَّ|to go astray | lead astray; 26:99/2 ضَلَّ|to go astray | lead astray; 7:38/29 ضَلَّ|to go astray | lead astray; 3:146/4 قَتَلَ|to kill | fight; 9:36/30 قَتَلَ|to kill | fight; 92:16/2 كَذَبَ|to lie | deny; 83:11/2 كَذَبَ|to lie | deny; 27:34/7 فَسَدَ|to be ruined | ruin | it; 7:127/9 فَسَدَ|to be ruined | ruin; 18:71/10 غَرِقَ|to drown | make drown; 5:32/23 حَيِىَ|to live | give life; 2:33/19 بَدَا|to appear | show; 28:10/8 بَدَا|to appear | show; 6:26/7 هَلَكَ|to perish | destroy` },
  around: { title: 'Oneself, each other, ask for', ar: 'المزيد', line: 'These letters turn it back on the one who does it.', table: 'تَـ ـّ oneself / تَـ ـَا each other / ٱسْتَـ ask for / ٱنْـ by itself',
    show: `5:2/38 and help *each other*!; 110:3/4 and *ask for* His forgiveness!; 84:1/3 it split *by itself*; 92:18/4 he purifies *himself*`,
    bank: `
    103:3/6 وَصَّىٰ|to urge | they urged each other | they urged him | they were urged
    5:2/38 أَعَانَ|to help | help each other! | help him! | ask for help!
    78:1/2 سَأَلَ|to ask | they ask each other | they ask him | they are asked
    4:1/21 سَأَلَ|to ask | you all ask each other | you all ask him | you all are asked
    49:13/11 عَرَفَ|to know | so that you know each other | so that you know him | so that you are known
    68:30/5 لَامَ|to blame | they blame each other | they blame him | they are blamed
    8:46/4-5 نَزَعَ|to pull away | do not quarrel with each other! | do not pull it away! | do not ask for it!
    110:3/4 غَفَرَ|to forgive | ask for his forgiveness! | forgive him! | forgive each other!
    1:5/4 أَعَانَ|to help | we ask for help | we help | we help each other
    28:15/18 أَغَاثَ|to help | he asked him for help | he helped him | they helped each other
    18:77/7 أَطْعَمَ|to feed | they both asked for food | they both fed them | they both ate
    2:60/2 سَقَىٰ|to give to drink | he asked for water | he gave to drink | he was given to drink
    7:160/10 سَقَىٰ|to give to drink | he asked him for water | he gave him to drink | they gave each other to drink
    82:1/3 فَطَرَ|to split | it split apart | she split it | she asked to split it
    84:1/3 شَقَّ|to split | it split apart | she split it | they split each other
    54:1/3 شَقَّ|to split | it split apart | he split it | he asked to split it
    92:18/4 زَكَّىٰ|to purify | he purifies himself | he purifies them | they purify each other
    2:102/35 عَلَّمَ|to teach | they learn | they teach | they teach each other
    3:103/5-6 فَرَّقَ|to divide | do not split up! | do not divide them! | do not ask to divide it!
    87:10/1 ذَكَّرَ|to remind | he will take heed | he will remind | he will be reminded
    7:201/9 ذَكَّرَ|to remind | they remembered | they reminded him | they were reminded` },
  act: { title: 'The doing itself', ar: 'المصدر', line: 'The name of what is done. It can stand like any noun.',
    show: `103:3/9 with *patience*; 2:153/10 those who are patient; 13:28/5 in the *remembrance*; 3:191/2 they remember`,
    bank: `103:3/9 be patient | patience; 17:23/8 do good | doing good; 85:19/5 deny | denial; 90:14/2 feed | feeding; 105:2/3 plot | the plot; 13:28/5 remember | the remembrance; 2:217/28 kill | the killing; 49:14/12 believe | faith; 3:167/19 disbelieve | disbelief; 9:104/7 repent | repentance; 34:13/15 thank | thankfulness; 78:9/2 sleep | the sleep; 3:133/3 forgive | forgiveness; 32:7/7 create | the creation; 50:42/7 go out | the going out; 96:8/4 return | the return; 31:13/13 do wrong | wrongdoing; 2:85/22 drive out | driving out; 92:20/2 seek | seeking; 3:18/10 know | knowledge; 106:4/7 fear | the fear; 14:40/9 pray | the prayer; 62:9/15 sell | selling` },
  passive: { title: 'It was done', ar: 'المبني للمجهول', line: '-u at the front: it was done, and nobody says by whom.',
    show: `96:1/5 he created; 86:5/4 he *was* created; 7:191/4 he creates; 7:191/7 they *are* created`,
    bank: `99:1/2 It; 100:9/4 It; 88:18/4 It; 81:9/3; 81:8/3; 7:191/7; 52:35/2; 86:5/4; 4:28/6; 86:6/1; 2:134/12; 2:68/23; 24:51/6; 40:10/12; 20:126/8; 21:39/16; 83:33/2; 2:144/23; 9:58/7; 40:66/3; 39:11/3; 3:154/49; 18:66/10; 7:75/21; 19:75/14; 88:19/4 It; 88:20/4 It; 81:10/3 It; 2:28/13; 36:26/1 It` },
  time: { title: 'Will, already, used to', ar: 'سَـ، قَدْ، كَانَ', line: 'A word in front of the verb moves its time.', table: 'سَـ will / سَوْفَ will / قَدْ already / كَانَ used to',
    show: `96:18/1 *we will* call; 23:1/1-2 *already* | he succeeded; 2:134/14-15 they *used to* | do`,
    bank: `78:4/2 will; 102:3/2-3 will; 96:18/1 will; 10:31/23 will; 23:87/1 will; 28:27/24 will; 84:11/1-2 will; 12:98/2-3 will; 7:127/15 will; 11:43/2 will; 95:4/1-2 has; 60:1/12-13 has; 17:102/2-3 has; 9:66/3-4 has; 2:60/14-15 has; 12:77/4-5 has; 15:84/5-6 used; 2:134/14-15 used; 36:64/4-5 used; 83:36/5-6 used; 6:60/21-22 used; 26:75/4-5 used; 56:47/1-2 used; 74:46/1-2 used; 19:55/1-2 used; 2:33/21-22 used` },
  ends: { title: 'What the last vowel tells', ar: 'الإعراب', line: 'Not the order, but the last vowel says who does what.', table: 'ـُ who does it / ـَ whom or what it is done to / ـِ of, or after a small word',
    show: `5:119/1-2 said | *Allah*; 4:36/1-2 and worship | ~Allah~; 48:29/2-3 the messenger | of @Allah@`,
    bank: `110:1/3-4 2; 99:3/2; 2:251/5; 2:251/6; 95:4/3; 96:2/2; 107:1/4; 107:2/4; 107:3/5; 107:7/2; 105:5/2; 104:7/4; 104:2/3; 102:1/2; 102:2/3; 97:4/2; 2:102/15; 2:102/16; 2:258/29; 99:6/3; 110:2/2; 28:15/2; 12:25/2; 12:36/3; 27:18/6; 88:17/4; 2:266/20; 2:19/4` },
  turned: { title: 'Who did it to whom?', ar: 'تقديم المفعول', line: 'The one it is done to can come first. The endings tell.',
    show: `2:251/4-6 and killed | *David* | ~Goliath~; 2:124/2-4 tested | ~Abraham~ | *his Lord*; 35:28/9-13 fear | ~Allah~ | among | His servants | *the learned*`,
    bank: `
    2:251/4-6 David killed Goliath | Goliath killed David | David and Goliath were killed
    27:16/1-3 Solomon was the heir of David | David was the heir of Solomon | Solomon and David were heirs
    2:133/5-7 death came to Jacob | Jacob came to death | Jacob and death came
    4:18/8-10 death comes to one of them | one of them comes to death | one of their deaths comes
    10:12/2-4 hardship touches man | man touches hardship | the hardship of man touches
    15:61/2-5 the messengers came to the family of Lot | the family of Lot came to the messengers | the family of Lot sent the messengers
    54:41/2-5 the warnings came to the people of Pharaoh | the people of Pharaoh came to the warnings | the people of Pharaoh warned
    23:104/1-3 the Fire burns their faces | their faces burn the Fire | the faces of the Fire burn
    14:50/4-6 the Fire covers their faces | their faces cover the Fire | they cover their faces from the Fire
    5:119/5-7 their truthfulness helps the truthful | the truthful help their truthfulness | the truthful help each other
    26:176/1-4 the people of the wood denied the messengers | the messengers denied the people of the wood | the messengers came to the people of the wood
    6:158/20-23 its faith does not help a soul | a soul does not help its faith | a soul has no faith
    4:8/2-5 relatives are present at the division | the division is present at the relatives | the division of the relatives is present
    10:26/6-8 dust covers their faces | their faces cover the dust | they cover their faces with dust
    33:22/2-4 the believers saw the confederates | the confederates saw the believers | the believers and the confederates saw
    39:8/2-4 hardship touches man | man touches hardship | a hard man touches` },
  inna: { title: 'Indeed, but, as if', ar: 'إنّ وأخواتها', line: 'The noun after them ends in -a.', table: 'إِنَّ indeed / أَنَّ that / لَٰكِنَّ but / كَأَنَّ as if / لَعَلَّ so that, perhaps / لَيْتَ if only',
    show: `103:2/1-2 *indeed* | mankind; 2:21/10-11 *so that* you may | be mindful; 78:40/13-15 *if only* | I were | dust; 63:4/9-10 *as if* they were | timber`,
    bank: `103:2/1-2 indeed; 29:45/9-10 indeed; 96:6/2-3 indeed; 100:6/1-2 indeed; 96:14/3-4 that; 2:26/16-17 that; 8:24/12-13 that; 2:243/24-26 but; 10:44/7-8 but; 2:102/11-12 but; 63:4/9-10 as if; 54:7/6-7 as if; 7:187/25-26 as if; 37:65/2-3 as if; 31:7/10-12 as if; 2:21/10-11 so that, perhaps; 80:3/3-4 so that, perhaps; 20:44/5-6 so that, perhaps; 28:29/18-19 so that, perhaps; 78:40/13-14 if only; 89:24/2-3 if only; 19:23/7-8 if only; 28:79/11-12 if only` },
  kana: { title: 'Was, became, is not', ar: 'كان وأخواتها', line: 'What they say of someone ends in -a.', table: 'كَانَ was; is ever / أَصْبَحَ became / ظَلَّ stayed / لَيْسَ is not',
    show: `4:96/5-7 and *is ever* | Allah | forgiving; 18:82/12-14 and *was* | their father | righteous; 3:103/17-19 and you *became* | by His favour | brothers; 3:113/1-2 they *are not* | the same`,
    bank: `
    18:82/12-14 their father was righteous | their righteous father | their father became righteous
    3:103/17-19 by His favour you became brothers | by His favour you are not brothers | the brothers of His favour
    28:10/1-5 the heart of Moses’ mother became empty | the empty heart of Moses’ mother | the heart of Moses’ mother is not empty
    3:113/1-2 they are not the same | they became the same | they were the same
    2:213/1-4 mankind was one community | mankind is not one community | the people of one community
    17:11/6-8 man is ever hasty | a hasty man | man became hasty
    16:58/5-7 his face stays dark | his dark face | his face is not dark
    19:31/10-11 as long as I am alive | I became alive | I am not alive
    56:7/1-3 you were three kinds | you are not three kinds | three kinds became you
    88:22/1-3 you are not a controller over them | you became a controller over them | you were a controller over them
    25:29/8-11 Satan is ever a deserter of man | Satan became a man | man is not deserted by Satan
    101:4/2-4 people will be like moths | people are not like moths | the moths will be like people
    7:78/3-6 they became lifeless in their homes | they were not in their homes | the lifeless in their homes
    68:20/1-2 it became like a reaped field | it is not like a reaped field | the reaped field became it` },
  mood: { title: 'So that, did not, will not', ar: 'النصب والجزم', line: 'After them the verb loses its -u, or its نَ.', table: 'لِـ so that; let / أَنْ that / لَمْ did not / لَنْ will not',
    show: `112:3/1-2 He *did not* | beget; 7:70/3 *so that* we worship; 18:67/3-4 you *will not* | be able`,
    bank: `106:3/1; 96:17/1; 18:29/7; 5:97/13; 7:70/3; 57:8/8; 18:2/2; 9:118/26; 98:5/4; 49:12/20-21; 18:55/4-5; 24:61/16-17; 2:114/18-19 it; 9:113/6-7; 61:3/5-6; 26:12/5-6; 96:5/4-5; 3:188/11-12; 7:87/10-11; 49:14/5-6; 18:67/3-4; 2:24/4-5; 2:55/4-5; 3:92/1-2; 20:91/2-3` },
  letters: { title: 'Endings with letters', ar: 'الأسماء الخمسة والمثنى والجمع', line: 'Some words show it with a letter: و who does it, ا whom, ي of.', table: 'ـُونَ they / ـِينَ them, of them / ـَانِ two / ـَيْنِ two; of two / أَبُو father / أَبَا father, whom / أَبِي of the father',
    show: `111:1/2-4 the *two hands* | of @the father@ | of flame; 23:1/2-3 succeeded | *the believers*; 48:18/4-5 with | @the believers@`,
    bank: `
    12:94/4-5 their father said | they said to their father | they said: our father
    12:16/1-2 they came to their father | their father came | their father came to them
    12:63/3-4 to their father | their father came | from him to them
    26:105/1-4 the people of Noah denied the messengers | the messengers denied the people of Noah | the messengers came to the people of Noah
    36:52/11-12 the messengers told the truth | he believed the messengers | the truth of the messengers
    23:1/2-3 the believers succeeded | he made the believers succeed | the success of the believers
    12:100/1-2 he raised his parents | his parents raised him | his parents rose
    12:36/1-4 two young men entered the prison with him | he brought two young men into the prison | the prison of two young men
    18:80/3-5 his parents were believers | he and the believers’ parents | his parents had two believers
    20:42/2-3 you and your brother | you are your brother | you to your brother
    12:69/5-7 he took his brother to himself | his brother took him in | he went to his brother
    12:87/4-6 about Joseph and his brother | Joseph is his brother | Joseph found his brother
    63:1/2-3 the hypocrites come to you | you come to the hypocrites | he brings you the hypocrites
    33:22/2-3 the believers saw | he saw the believers | the sight of the believers` },
  if: { title: 'If, when, whoever', ar: 'الشرط', line: 'First the condition, then what follows from it.', table: 'إِنْ if / إِذَا when / لَوْ if; but it is not so / مَنْ whoever / مَا whatever',
    show: `47:7/4-7 *if* | you help | Allah | He will help you; 110:1/1-4 *when* | comes | the help | of Allah; 99:7/1-2 *whoever* | does; 59:21/1-2 *if* (but it is not so) | We had sent down`,
    bank: `
    110:1/1-4 when the help of Allah comes | the help of Allah came | the help of Allah is near
    99:1/1-3 when the earth is shaken | the earth was shaken | if the earth had been shaken
    99:7/1-5 whoever does an atom’s weight of good | he did an atom’s weight of good | he did not do an atom’s weight of good
    2:23/1-4 if you are in doubt | you were in doubt | you were not in doubt
    17:7/1-4 if you do good, you do it for yourselves | you did not do good to yourselves | do good to yourselves!
    18:29/5-7 whoever wills, let him believe | he willed, and he believed | he does not will to believe
    59:21/1-4 if We had sent down this Quran | when We sent down this Quran | We sent down this Quran
    67:10/2-4 if we had listened | when we listened | we used to listen
    2:89/1-3 when a book came to them | a book did not come to them | if a book had come to them
    28:29/1-4 when Moses had completed the term | Moses did not complete the term | if Moses had completed the term
    2:197/16-19 whatever good you do | you do no good | you did good
    8:19/11-13 if you return, We return | you returned, and We returned | do not return, for We return
    16:18/1-4 if you count the favour of Allah | you counted the favour of Allah | do not count the favour of Allah
    12:77/2-3 if he steals | he stole | he did not steal
    26:113/6-7 if you only knew | when you know | you do not know` },
  how: { title: 'How, in what, how much', ar: 'الحال والتمييز والمفعول المطلق', line: 'A word ending in -a can tell how it is done.',
    show: `28:21/1-3 so he went out | of it | *in fear*; 20:114/16-17 increase me | *in* knowledge; 73:4/4-6 recite | the Quran | *in measured recitation*; 4:164/11-14 and spoke to | Allah | Moses | *truly*`,
    bank: `
    27:19/1-2 he smiled, laughing | he smiled at one who laughs | the one who smiled laughed
    3:191/2-5 they remember Allah standing and sitting | they remember to stand and sit | those who stand remember those who sit
    28:21/1-3 he left it in fear | the fearful one drove him out | he left the fearful behind
    31:18/5-9 do not walk on the earth in arrogance | do not walk to the arrogant | the arrogant do not walk on the earth
    4:28/6-8 man was created weak | man created something weak | a weak creature is not man
    7:55/1-3 call upon your Lord humbly | your Lord calls the humble | they called their humble ones
    110:2/3-7 they enter the religion of Allah in crowds | they enter crowds | the crowds see them enter
    99:6/2-4 people come out in separate groups | people separate the groups | separate groups bring people out
    33:41/4-7 remember Allah much | many remembered Allah | remember many things!
    19:4/7-9 the head is aflame with grey hair | the grey hair lost its flame | the grey head set fire
    12:16/1-3 they came to their father in the evening | the evening came to their father | their father came to the evening
    71:5/4-7 I called my people night and day | my people called the night and the day | I called night and day my people
    54:12/1-3 We made the earth burst with springs | the springs made the earth burst | We burst the springs into the earth
    18:34/8-11 I have more wealth than you | my wealth is yours | your wealth is more than mine` },
  only: { title: 'Nothing but, only', ar: 'الحصر', line: '“Not”, and then “but”: only one is left.', table: 'مَا … إِلَّا nothing but / إِنْ … إِلَّا nothing but / إِنَّمَا only',
    show: `3:144/1-4 *not* | Muhammad | *but* | a messenger; 21:107/1-4 and *not* | We sent you | *but* | as a mercy; 49:10/1-3 *only* | the believers | brothers`,
    bank: `
    49:10/1-3 the believers are nothing but brothers | the believers are not brothers | only some believers are brothers
    6:32/1-5 the life of this world is only play | the life of this world is not play | in this world there is no play
    3:185/18-23 the life of this world is only enjoyment of delusion | the life of this world is not a delusion | delusion is not the life of this world
    2:9/5-8 they deceive only themselves | they do not deceive themselves | they deceive all but themselves
    53:39/2-6 man has only what he strove for | man does not have what he strove for | man strives for nothing
    36:15/2-6 you are only humans like us | you are not humans like us | all humans are like you
    36:29/1-5 it was only one blast | it was not one blast | if there had been one blast
    64:15/1-4 your wealth and children are only a test | your wealth and children are not a test | only your wealth is a test
    3:7/42-46 only people of understanding take heed | people of understanding do not take heed | nobody takes heed
    55:60/1-5 the reward of good is nothing but good | the reward of good is not good | all but the good are rewarded
    26:99/1-4 only the criminals led us astray | the criminals did not lead us astray | we led only the criminals astray
    18:56/1-5 We send the messengers only to bring good news | We sent the messengers good news | the messengers have sent good news
    2:14/14-16 we are only mocking | we are not mocking | only they mock us` },
  front: { title: 'What stands in front', ar: 'التقديم', line: 'What comes earlier than usual is meant above all, or alone.',
    show: `1:5/1-2 *You alone* | we worship; 1:5/3-4 and *You alone* | we ask for help; 3:109/8-11 and *to* | *Allah* | are returned | all matters`,
    bank: `
    109:6/1-2 to you alone belongs your religion | your religion is yours and mine | my religion is for you
    2:57/17-18 it was themselves that they wronged | others wronged them | they did not wrong themselves
    2:87/25-28 some you denied, and some you killed | some denied you, and some killed you | you denied that you killed them
    93:9/2-4 the orphan: do not oppress him | the orphan does not oppress | do not let the orphan be
    93:10/2-4 the one who asks: do not turn him away | the one who asks does not turn away | do not ask to turn away
    74:4/1-2 your clothes: purify them | your clothes are pure | your clothes purify you
    74:5/1-2 the filth of idols: leave it | the filth left | do not leave the idols
    36:39/1-3 the moon: We set stages for it | the moon set its stages | stages for the moon
    2:4/10-12 of the Hereafter they are certain | they are not certain of the Hereafter | the Hereafter is certain of them
    80:20/2-3 the way: He made it easy for him | the way is not easy | he made his own way` },
};
/** In how many words of the Quran a rule is at work. tests/arabic.test.ts counts them again. */
const COUNT: Record<string, number> = { the: 8377, of: 3596, joined: 17210, is: 1650, whose: 4968, not: 2696, now: 8321, do: 2204, past: 9160, adj: 2296, this: 4654, alone: 1369, call: 361, doer: 3525, many: 6615, she: 5532, weak: 9024, forms: 5146, around: 1895, act: 674, passive: 1139, time: 576, ends: 27065, mood: 2747, if: 1029, how: 943, only: 816 };

/** The rules of the course that a word is an example of. */
export function rulesAt(v: number, w: number): string[] {
  const parts = partsOf(v, w), codes = parts.map((p) => p.code), has = (re: RegExp) => codes.some((c) => re.test(c)), role = roleOf(v, w)?.role ?? '', stems = parts.filter(isStem);
  const verb = verbOf(stems.find((p) => p.code[0] === 'V')), noun = stems.map(nounOf).find(Boolean), root = verb ? (A.words[entriesOf(v, w)[0]]?.[0].split('|')[1] ?? '') : '', name = noun && !noun.kind;
  const at: Record<string, unknown> = {
    the: has(/^\+the$/), of: role === 'g', joined: has(/^\+(and|then|by|with|for|like)$/), is: role === 'n', whose: name && has(/^-\d/), not: has(/^P\.neg$/), now: verb?.tense === 'now', do: verb?.tense === 'do' || has(/^P\.pro$/), past: verb?.tense === 'past', adj: role === 'a',
    this: noun?.kind === 'dem' || noun?.kind === 'rel', alone: noun?.kind === 'pron' && !has(/^(P\.p|\+(by|for|like|with))$/) && !/^و?[اإ]ي/.test(wordsOf(v)[w].text.normalize('NFC').replace(/[^\u0621-\u064A]/g, '')), call: has(/^\+o$/), doer: noun?.from === 'doer' || noun?.from === 'done', many: name && /p$/.test(noun.size), she: name && /^f/.test(noun.size),
    weak: verb && /[وي]/.test(root), forms: verb && verb.form >= 2 && verb.form <= 4, around: verb && verb.form >= 5, passive: verb?.passive, act: noun?.from === 'act', time: has(/^(\+will|P\.fut|P\.cert)$/), ends: name && noun.ending,
    inna: /^[iI]$/.test(role), kana: /^[kK]$/.test(role), mood: verb?.mood === 'a' || verb?.mood === 'o', if: has(/^P\.cond$/) || noun?.kind === 'cond', how: /^[hzm]$/.test(role), only: has(/^P\.(res|exp|only)$/),
  };
  return Object.keys(at).filter((id) => at[id]);
}

// --- reading what is written above
const placeOf = (m: RegExpExecArray): Place => ({ v: idx(+m[1], +m[2]), a: +m[3] - 1, b: +(m[4] ?? m[3]) - 1 });
const lines = (t: string) => t.split(/\n|; (?=\d+:)/).map((x) => /^(\d+):(\d+)\/(\d+)(?:-(\d+))? ?(.*)$/.exec(x.trim())).filter((m) => m !== null);
const made = new Map<string, Rule>();
export function ruleOf(id: string): Rule | null {
  const r = SAID[id];
  if (!r) return null;
  let rule = made.get(id);
  if (!rule) {
    rule = {
      id, title: r.title, ar: r.ar, line: r.line, count: COUNT[id] ?? 0, table: r.table?.split(' / ').map((x) => { const i = x.search(/ [a-z(I]/); return [x.slice(0, i), x.slice(i + 1)]; }),
      show: lines(r.show).map((m) => ({ ...placeOf(m), say: m[5].split(' | ') })),
      bank: lines(r.bank).map((m) => { const tap = /^\?(\d)$/.exec(m[5]); return { ...placeOf(m), f: tap || !m[5] ? [] : m[5].split(' | '), tap: tap ? +tap[1] - 1 : undefined }; }),
    };
    made.set(id, rule);
  }
  return rule;
}
/** A few letters that stand for it, on a tile. */
export const SIGN: Record<string, string> = {
  the: 'ٱلْ', of: 'ـِ', joined: 'بِـ', is: 'أَحَدٌ', whose: 'ـهُ', not: 'لَا', now: 'يَـ', do: 'قُلْ', past: 'ـَتْ', adj: 'ٱلْ ٱلْ', this: 'هَٰذَا', alone: 'هُوَ', call: 'يَا',
  root: 'ع ب د', doer: 'فَاعِل', many: 'ـُونَ', she: 'ـَة', weak: 'قَالَ', forms: 'فَعَّلَ', around: 'ٱسْتَـ', act: 'فِعْل', passive: 'فُعِلَ', time: 'سَـ',
  ends: 'ـُ ـَ ـِ', turned: 'ـَ ـُ', inna: 'إِنَّ', kana: 'كَانَ', mood: 'لَمْ', letters: 'أَبُو', if: 'إِنْ', how: 'ـًا', only: 'إِلَّا', front: 'إِيَّاكَ',
};
/** Its name, without the Quran being there yet. */
export const nameOfRule = (id: string): { title: string; ar: string } | null => SAID[id] ?? null;
export const RULES = Object.keys(SAID);

// --- the letters that tell
const all = (v: number, w: number): Lit => ({ a: 0, b: wordsOf(v)[w].clusters.length - 1, hue: 'part' });
const lit = (a: number, b = a, hue: Lit['hue'] = 'part'): Lit => ({ a, b, hue });
const having = (v: number, w: number, re: RegExp) => partsOf(v, w).filter((p) => re.test(p.code)).map((p) => lit(p.a, p.b));
/** The last letter that has a sound of its own: not the alif after an -an, nor one that is not read. */
function lastOf(v: number, w: number, to = wordsOf(v)[w].clusters.length - 1): number { const cs = wordsOf(v)[w].clusters; return to > 0 && /^[اى]$/.test(cs[to].base) && (/[\u064B\u08F0]/.test(cs[to - 1].marks) || /\u06DF/.test(cs[to].marks)) ? to - 1 : to; }
/** Where each letter of the root is written; -1 if it is not. */
function rootOf(v: number, w: number): number[] {
  const p = stemOf(v, w), root = [...(A.words[entriesOf(v, w)[0]]?.[0].split('|')[1] ?? '')], cs = wordsOf(v)[w].clusters;
  if (!p) return [];
  const one = (c: string) => c.replace(/[أإئؤء]/g, 'ء').replace(/ى/g, 'ي'), own = (i: number) => (/\u0654/.test(cs[i].marks) ? 'ء' : one(cs[i].base)), from = p.a + (verbOf(p)?.tense === 'now' ? 1 : 0), out = root.map(() => -1);
  let to = p.b - (soundPlural(v, w) ? 2 : 0);
  for (let r = root.length - 1; r >= 0; r--) for (let i = to; i >= from; i--) if (own(i) === one(root[r])) { out[r] = i; to = i - 1; break; }
  return out;
}
export const rootAt = (v: number, w: number): number[] => rootOf(v, w).filter((i) => i >= 0);
/** With ـُونَ or ـِينَ after a word that stays as it is: مُؤْمِن, مُؤْمِنُونَ, but not عُيُون. */
function soundPlural(v: number, w: number): boolean {
  const p = stemOf(v, w), n = nounOf(p), t = p && n && /p$/.test(n.size) ? wordsOf(v)[w].clusters.slice(p.a, p.b + 1).map((c) => c.base).join('') : '', plain = (x: string) => x.replace(/[\u064B-\u0652\u0670ـاى]/g, '').replace(/[أإئؤ]/g, 'ء');
  return /[وي]ن$/.test(t) && plain(A.words[entriesOf(v, w)[0]]?.[1] ?? '').replace(/ي$/, '') === plain(t.slice(0, -2)).replace(/ي$/, '');
}
/** Letters that make a longer verb out of the root. */
function longer(v: number, w: number): Lit[] {
  const p = stemOf(v, w)!, verb = verbOf(p)!, cs = wordsOf(v)[w].clusters, root = rootAt(v, w), now = verb.tense === 'now', at = p.a + (now ? 1 : 0);
  const is = (i: number, c: string) => (i <= p.b && cs[i].base === c ? [lit(i)] : []), twice = root.slice(1).filter((i) => /\u0651/.test(cs[i].marks)).slice(0, 1).map((i) => lit(i));
  const long = () => { for (let i = at + 1; i <= p.b; i++) if (/^[اـ]$/.test(cs[i].base) && !root.includes(i)) return [lit(i)]; return []; };
  switch (verb.form) {
    case 2: return twice;
    case 3: return long();
    case 4: return [lit(p.a)];
    case 5: return [...is(at, 'ت'), ...twice];
    case 6: return [...is(at, 'ت'), ...long()];
    case 7: return now ? is(at, 'ن') : [lit(p.a, p.a + 1)];
    case 8: return is((root[0] ?? at) + 1, 'ت');
    case 10: return [lit(at, at + (now ? 1 : 2))];
  }
  return [];
}
/** What a plural has and its singular has not: the letters around those of the root. */
function around(v: number, w: number): Lit[] {
  const p = stemOf(v, w)!, root = rootAt(v, w), to = lastOf(v, w, p.b), one = [...(A.words[entriesOf(v, w)[0]]?.[1] ?? '')].filter((c) => /[\u0621-\u064A\u0671]/.test(c)), cs = wordsOf(v)[w].clusters, out: Lit[] = [];
  for (let i = p.a; i <= to; i++) if (!root.includes(i) && !one.includes(cs[i].base)) out.push(lit(i));
  return out;
}
const HUE: Record<string, Lit['hue']> = { d: 'part', y: 'part', k: 'part', o: 'whom', g: 'of', j: 'of' };
/** By its ending: who does it, whom, of whom. */
const byEnding = (v: number, w: number): Lit['hue'] => ({ u: 'part', a: 'whom', i: 'of', '': 'part' }) [nounOf(partsOf(v, w).find((x) => x.code[0] === 'N'))?.ending ?? ''] as Lit['hue'];
/** The letter that tells it: the last one of the noun, before whose it is. */
const caseAt = (v: number, w: number, hue: Lit['hue']): Lit => { const p = stemOf(v, w)!; return soundPlural(v, w) ? lit(p.b - 1, p.b, hue) : lit(lastOf(v, w, p.b), undefined, hue); };
const byRole = (v: number, w: number): Lit[] => { const r = roleOf(v, w)?.role ?? '', hue = HUE[r] ?? (r === 'I' && nounOf(stemOf(v, w))?.ending === 'u' ? 'part' : undefined); return hue ? [caseAt(v, w, hue)] : []; };
const kindOf = (v: number, w: number) => partsOf(v, w).map((p) => nounOf(p)?.kind).find(Boolean) ?? '';
/** For each rule: what is coloured in a word `w` of an example. */
const LETTERS: Record<string, (p: Place, w: number) => Lit[]> = {
  the: ({ v }, w) => { const the = having(v, w, /^\+the$/); return the.length ? the : [lit(lastOf(v, w))]; },
  of: ({ v, a }, w) => (w > a && roleOf(v, w)?.role === 'g' ? [soundPlural(v, w) ? lit(stemOf(v, w)!.b - 1, stemOf(v, w)!.b) : lit(lastOf(v, w))] : []),
  joined: ({ v }, w) => having(v, w, /^\+(and|then|by|with|for|like)$/).slice(0, 1),
  is: () => [],
  whose: ({ v }, w) => having(v, w, /^-\d/),
  not: ({ v, a }, w) => (w === a ? having(v, w, /^P/) : []),
  now: ({ v }, w) => { const p = stemOf(v, w); return p ? [lit(p.a), ...having(v, w, /^=/)] : []; },
  do: ({ v, a, b }, w) => (a < b && w === a ? having(v, w, /^P/) : ((e) => (e.length ? e : [lit(stemOf(v, w)!.b)]))(having(v, w, /^=/))),
  past: ({ v }, w) => { const e = having(v, w, /^=/); return e.length ? e : [lit(stemOf(v, w)!.b)]; },
  adj: ({ v }, w) => { const the = having(v, w, /^\+the$/); return the.length ? the : kindOf(v, w) === 'pn' ? [] : [lit(lastOf(v, w))]; },
  this: ({ v }, w) => (/^(dem|rel)$/.test(kindOf(v, w)) ? [all(v, w)] : []),
  alone: ({ v }, w) => (kindOf(v, w) === 'pron' ? having(v, w, /^N/) : []),
  call: ({ v }, w) => { const o = having(v, w, /^\+o$/); return o.length ? (/ي.*ه/.test(wordsOf(v)[w].clusters.map((c) => c.base).join('')) && partsOf(v, w).some((p) => /^N\.\.\.\.a/.test(p.code)) ? [all(v, w)] : o) : w === 7 ? [lit(stemOf(v, w)!.b)] : []; },
  root: ({ v }, w) => rootAt(v, w).map((i) => lit(i)),
  doer: ({ v }, w) => { const p = stemOf(v, w)!, cs = wordsOf(v)[w].clusters, all_ = rootOf(v, w), root = rootAt(v, w), m = cs[p.a].base === 'م' && all_[0] !== p.a, long = m && nounOf(p)!.form > 1, out = m ? [lit(p.a)] : [], second = all_[all_.length - 2]; if (long) { if (second > p.a) out.push(lit(second)); } else for (let i = p.a + 1; i < (root[root.length - 1] ?? 0); i++) if (!root.includes(i) && /[اوـ]/.test(cs[i].base)) out.push(lit(i)); return out; },
  many: ({ v }, w) => { const p = stemOf(v, w)!, cs = wordsOf(v)[w].clusters, t = cs.slice(p.a, p.b + 1).map((c) => c.base).join(''); return !/p$/.test(nounOf(p)!.size) ? [] : soundPlural(v, w) || /[اـ]ت$/.test(t) ? [lit(p.b - 1, p.b)] : around(v, w); },
  she: ({ v }, w) => { const verb = verbOf(stemOf(v, w)), own = having(v, w, /^(-3fs|N\.pron\.3fs.*)$/), p = stemOf(v, w); return own.length ? own : verb?.who === '3fs' ? [lit(verb.tense === 'now' ? p!.a : p!.b)] : p && /ة/.test(wordsOf(v)[w].clusters[p.b].base) ? [lit(p.b)] : kindOf(v, w) === 'rel' ? [all(v, w)] : []; },
  weak: ({ v }, w) => rootAt(v, w).map((i) => lit(i)),
  forms: ({ v }, w) => longer(v, w),
  around: ({ v, b }, w) => (w === b ? longer(v, w) : []),
  act: ({ v }, w) => having(v, w, /^N/),
  passive: ({ v }, w) => { const p = stemOf(v, w)!, verb = verbOf(p)!, root = rootOf(v, w), second = root[root.length - 2] ?? -1; return verb.passive ? [lit(p.a), ...(second > p.a && (verb.tense === 'now' ? /\u064E/ : /\u0650/).test(wordsOf(v)[w].clusters[second].marks) ? [lit(second)] : [])] : []; },
  time: ({ v, a, b }, w) => (a === b ? having(v, w, /^\+will$/) : w === a ? having(v, w, /^[VP]|^=/) : []),
  ends: ({ v }, w) => byRole(v, w),
  turned: ({ v }, w) => byRole(v, w),
  inna: ({ v, a }, w) => (w === a ? having(v, w, /^P/) : []),
  kana: ({ v, a }, w) => (w === a ? having(v, w, /^[V=]/) : []),
  mood: ({ v, a, b }, w) => (a < b && w === a ? having(v, w, /^P/) : [...having(v, w, /^\+(so|let)$/), ...((e) => (e.length ? e : [lit(stemOf(v, w)!.b)]))(having(v, w, /^=/))]),
  letters: ({ v }, w) => { const p = partsOf(v, w).find((x) => x.code[0] === 'N'), n = nounOf(p); if (!p || !n || n.kind) return []; const h = byEnding(v, w); return /[dp]$/.test(n.size) ? (p.b === wordsOf(v)[w].clusters.length - 1 && /ن/.test(wordsOf(v)[w].clusters[p.b].base) ? [lit(p.b - 1, p.b, h)] : /d$/.test(n.size) ? [lit(p.b, p.b, h)] : []) : /^(أَب|أَخ)\|/.test(A.words[entriesOf(v, w)[0]]?.[0] ?? '') && /[اويى]/.test(wordsOf(v)[w].clusters[p.b].base) ? [lit(p.b, p.b, h)] : []; },
  if: ({ v, a }, w) => (w === a ? having(v, w, /^[PN]/) : []),
  how: ({ v, a }, w) => (w > a && /[\u064B\u08F0]/.test(wordsOf(v)[w].text) ? [lit(lastOf(v, w), wordsOf(v)[w].clusters.length - 1)] : []),
  only: ({ v }, w) => (partsOf(v, w).some((p) => /^P\.(neg|res|exp|only|cert)$/.test(p.code)) ? having(v, w, /^P/) : []),
  front: ({ v, a }, w) => (w === a ? [all(v, w)] : []),
};
export const lettersIn = (id: string, p: Place): Lit[][] => Array.from({ length: p.b - p.a + 1 }, (_, i) => LETTERS[id]?.(p, p.a + i) ?? []);

// --- what is said, and what is not: the right answer first, then the wrong ones
const an = (n: string) => `${/^[aeio]/i.test(n) && !/^one/.test(n) ? 'an' : 'a'} ${n}`;
interface Said { he: string; him: string; v: string; o: string; who: string }
/** The verb of an exercise, the last word of it, with the one it is done to. An exercise can say that this is Him, or a thing. */
function verbIn(e: Entry): Said {
  const ps = partsOf(e.v, e.b), at = ps.findIndex((p) => p.code[0] === 'V'), verb = verbOf(ps[at])!, whom = ps.slice(at + 1).find((p) => /^-\d/.test(p.code));
  const o = whom ? e.f.find((x) => x === 'Him' || x === 'it') ?? OBJECT[whom.code.slice(1)] : '';
  return { he: SUBJECT[verb.who], him: OBJECT[verb.who], v: place(brief(A.words[entriesOf(e.v, e.b)[0]][3]), o), o, who: verb.who };
}
const one = (who: string) => who === '3ms' || who === '3fs';
const saw = (s: Said, tense: 'past' | 'now', who = s.who, passive = false) => clause(s.v, { tense, who, passive });
const notSo = (s: Said, tense: 'past' | 'now', who = s.who) => clause(s.v, { tense, who, passive: false }, 'ما'), never = (s: Said) => clause(s.v, { tense: 'now', who: s.who, passive: false }, 'لن');
const order = (s: Said, not = false) => clause(s.v, { tense: not ? 'now' : 'do', who: s.who[0] === '2' ? s.who : '2ms', passive: false }, not ? 'لا' : '');
/** Other persons that a verb could be about. “She” and “you” look alike in the present, so they never stand together. */
const ELSE: Record<string, string[]> = { '3ms': ['3mp', '1s', '1p'], '3fs': ['3ms', '3mp', '1s'], '3mp': ['3ms', '2mp', '1p'], '3fp': ['3ms', '2mp', '1p'], '2ms': ['3ms', '1s', '1p'], '2fs': ['3ms', '1s', '1p'], '2mp': ['3mp', '1p', '1s'], '1s': ['3ms', '1p', '2ms'], '1p': ['1s', '3mp', '2mp'] };
const persons = (who: string) => ELSE[who] ?? ['3ms', '3mp', '1p'];
/** Verbs that are done to nobody. */
const ALONE = new Set(['go out', 'go astray', 'be ruined', 'drown', 'live', 'appear', 'perish', 'lie']);
const CALM = new Set(['say', 'enter', 'do', 'read', 'return', 'ask', 'eat']);
const PARTICLES = ['indeed', 'that', 'but', 'as if', 'so that, perhaps', 'if only'];
type Rnd = () => number;
const pickOf = <T,>(l: T[], rnd: Rnd): T => l[Math.floor(rnd() * l.length)];
const SAY: Record<string, (e: Entry, bank: Entry[], rnd: Rnd) => string[]> = {
  the: (e, bank, rnd) => { const the = partsOf(e.v, e.a).some((p) => p.code === '+the'), n = e.f[0], x = pickOf(bank.filter((y) => y.f[0] !== n), rnd).f[0], two = [`the ${n}`, an(n)]; return [...(the ? two : two.reverse()), `the ${x}`, an(x)]; },
  joined: (e) => { const [small, rest] = e.f, verb = partsOf(e.v, e.a).some((p) => p.code[0] === 'V'); return verb ? [`${small} ${rest}!`, `and ${rest}!`, `${rest}!`] : [small, ...['and', 'with', 'for', 'like'].filter((x) => x !== small)].slice(0, 4).map((x) => `${x} ${rest}`); },
  whose: (e, _, rnd) => { const code = partsOf(e.v, e.a).find((p) => /^-\d/.test(p.code))!.code.slice(1), own = e.f[1] ?? OWNER[code], rest = mixed(['his', 'her', 'their', 'your', 'my', 'our'].filter((x) => !own.startsWith(x) && !(own === 'its' && /^h/.test(x))), rnd); return [own, ...rest.slice(0, 3)].map((x) => `${x.replace(' (all)', '')} ${e.f[0]}`); },
  not: (e) => { const s = verbIn(e), no = wordsOf(e.v)[e.a].clusters.map((c) => c.base).join('').replace(/^[وف]/, ''), past3 = no === 'ما' && verbOf(stemOf(e.v, e.b))!.tense === 'past'; const f = { 'yes': saw(s, no === 'لم' || past3 ? 'past' : 'now'), 'لا': notSo(s, 'now'), 'لم': notSo(s, 'past'), 'لن': never(s) }; const right = past3 ? 'لم' : (no as 'لا'); return [f[right], ...(Object.keys(f) as (keyof typeof f)[]).filter((k) => k !== right).map((k) => f[k])]; },
  now: (e) => { const s = verbIn(e); return [s.who, ...persons(s.who)].map((w) => saw(s, 'now', w)); },
  do: (e) => { const s = verbIn(e); return e.a < e.b ? [order(s, true), order(s), saw(s, 'past'), notSo(s, 'now', '3ms')] : [order(s), saw(s, 'past', '3ms'), saw(s, 'now', '1s'), CALM.has(s.v) ? order(s, true) : saw(s, 'now', '3mp')]; },
  past: (e) => { const s = verbIn(e); return [saw(s, 'past'), ...persons(s.who).slice(0, 2).map((w) => saw(s, 'past', w)), saw(s, 'now')]; },
  adj: (e) => { const [n, j] = e.f, the = partsOf(e.v, e.a).some((p) => p.code === '+the'), two = [`the ${j} ${n}`, an(`${j} ${n}`)]; return [...(the ? two : two.reverse()), `the ${n} is ${j}`]; },
  alone: (e) => { const [who, rest] = e.f, be = (x: string) => `${x} ${x === 'I' ? 'am' : /^(he|she)$/.test(x) ? 'is' : 'are'} ${rest}`; return [who, ...(/^(I|you|he|she)$/.test(who) ? ['I', 'you', 'he'] : ['we', 'you all', 'they']).filter((x) => x !== who)].map(be); },
  call: (e) => [`O ${e.f[0]}!`, `${e.f[1] ?? e.f[0]} said`, `to ${e.f[1] ?? e.f[0]}`],
  doer: (e) => { const [v, who, only] = e.f, act = nounOf(stemOf(e.v, e.a))!.from === 'doer', be = v.startsWith('be '), [w, is, they, does1] = who === 'those' ? ['those who', 'are', 'they', (x: string) => x] : who === 'what' ? ['what', 'is', 'it', does] : ['one who', 'is', 'he', does];
    const a = be ? `${w} ${is} ${v.slice(3)}` : `${w} ${does1(v)}`, b = `${w} ${is} ${done(v)}`, c = be ? `${they} ${is} ${v.slice(3)}` : `${they} ${does1(v)}`, d = `${they} ${is} ${done(v)}`; return be || only ? [a, c, `${they} ${be ? 'were' : ''} ${be ? v.slice(3) : past(v)}`.replace(/ +/, ' '), be ? `${v}!` : `${they} did not ${v}`] : act ? [a, b, c, d] : [b, a, d, c]; },
  many: (e, bank, rnd) => { const p = partsOf(e.v, e.a), n = nounOf(stemOf(e.v, e.a))!, own = p.find((x) => /^-\d/.test(x.code)), x = pickOf(bank.filter((y) => y.f[0] !== e.f[0]), rnd).f, lots = /p$/.test(n.size), as = (t: string, more: boolean) => (own ? `${OWNER[own.code.slice(1)]} ${t}` : !n.indefinite ? `the ${t}` : more ? t : an(t)); const [a, b] = [as(e.f[0], false), as(e.f[1], true)]; return [...(lots ? [b, a] : [a, b]), as(x[0], false), as(x[1], true)]; },
  she: (e) => { const s = verbIn(e), verb = verbOf(partsOf(e.v, e.b).find((p) => p.code[0] === 'V'))!; return ['3fs', ...ELSE['3fs']].map((w) => saw(s, verb.tense as 'past', w, verb.passive)); },
  forms: (e, bank, rnd) => { const s = verbIn(e), verb = verbOf(stemOf(e.v, e.b))!, base = (f: string[]) => f[0].split('|to ')[1], x = pickOf(bank.filter((y) => y.f[1] !== e.f[1] && base(y.f) !== base(e.f)), rnd).f, as = (v: string) => clause(v, verb); return [as(place(e.f[1], s.o)), ...[base(e.f), x[1], base(x)].map((v) => as(ALONE.has(v) ? v : place(v, s.o)))]; },
  act: (e) => { const [v, n] = e.f; return [n, `he ${does(v)}`, `one who ${does(v)}`, `he ${past(v)}`]; },
  passive: (e) => { const s = verbIn(e), t = verbOf(stemOf(e.v, e.b))!.tense as 'past' | 'now', u = t === 'past' ? 'now' : 'past'; return [saw(s, t, s.who, true), saw(s, t), saw(s, u, s.who, true), saw(s, u)].map((x) => (e.f[0] === 'It' ? x.replace(/^s?he /, 'it ') : x)); },
  time: (e) => { const s = verbIn(e), f: Record<string, string> = { will: `${s.he} will ${s.v}`, has: `${s.he} ${one(s.who) ? 'has' : 'have'} already ${done(s.v)}`, used: `${s.he} used to ${s.v}`, now: saw(s, 'now') }; const k = e.f[0]; return [f[k], ...Object.keys(f).filter((x) => x !== k).map((x) => f[x])]; },
  ends: (e) => { const r = HUE[roleOf(e.v, e.a)?.role ?? ''], f = { part: 'Who does it', whom: 'Whom or what it is done to', of: 'Of, or after a small word' }; return [f[r], ...(Object.keys(f) as (keyof typeof f)[]).filter((x) => x !== r).map((x) => f[x])]; },
  inna: (e, _, rnd) => [e.f[0], ...mixed(PARTICLES.filter((x) => x !== e.f[0]), rnd).slice(0, 3)],
  mood: (e) => { const s = verbIn(e), at = partsOf(e.v, e.a), small = wordsOf(e.v)[e.a].clusters.map((c) => c.base).join(''), k = at.some((p) => p.code === '+let') ? 'let' : at.some((p) => p.code === '+so') ? 'so' : /لم$/.test(small) ? 'not' : /لن$/.test(small) ? 'never' : 'that';
    const f: Record<string, string> = { so: `so that ${saw(s, 'now')}`, that: `that ${saw(s, 'now')}`, let: `let ${s.him} ${s.v}`, not: notSo(s, 'past'), never: never(s) }; return [f[k], ...Object.keys(f).filter((x) => x !== k && !(k === 'so' && x === 'that') && !(k === 'that' && x === 'so') && !(x === 'that' && k !== 'so' && k !== 'that')).map((x) => f[x])].slice(0, 4); },
};
const mixed = <T,>(l: T[], rnd: Rnd): T[] => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** What an exercise says, and what it might be taken for. (`around`: the verb it comes from stands first and is shown apart.) */
const answers = (id: string, e: Entry, bank: Entry[], rnd: Rnd): string[] => [...new Set(SAY[id]?.(e, bank, rnd) ?? (id === 'around' ? e.f.slice(1) : e.f))];

// --- questions
/** One thing to choose: a text, a word of the dictionary, or a place in the Quran. */
export type Choice = { say: string } | { k: number } | { at: Place };
/** `tap`: the words that are right, when the answer is a word of the line itself. `under`: what is shown there instead of the word's own meaning. */
export interface Task { id: string; at: Place; ask: string; choices: Choice[]; right: number; tap?: number[]; focus?: number; under?: string }
const textOf = (p: Place) => wordsOf(p.v).slice(p.a, p.b + 1).map((w) => w.text).join(' ');
const mainOf = (id: string, e: Place) => entriesOf(e.v, ['joined', 'the', 'whose', 'many'].includes(id) ? e.a : e.b)[0] ?? -1;
const EXPLICIT = (id: string) => !SAY[id];
/** The other verbs of the rule, each once. */
const verbsOf = (bank: Entry[]) => [...new Set(bank.map((e) => entriesOf(e.v, e.b)[0]))];
export function ask(id: string, e: Entry, way: 'say' | 'which' | 'tap', rnd: Rnd): Task | null {
  const { bank } = ruleOf(id)!, at: Place = { v: e.v, a: e.a, b: e.b };
  const from = (choices: Choice[], rest: Omit<Task, 'choices' | 'right' | 'id' | 'at'> & { at?: Place }): Task => { const right = choices[0], list = mixed(choices, rnd); return { id, at, ...rest, choices: list, right: list.indexOf(right) }; };
  if (e.tap !== undefined) return { id, at, ask: 'Which word does ـهَا stand for?', choices: [], right: 0, tap: [e.a + e.tap] };
  if (way === 'tap') {
    const doer = Array.from({ length: e.b - e.a + 1 }, (_, i) => e.a + i).filter((w) => roleOf(e.v, w)?.role === 'd');
    if (doer.length !== 1) return null;
    const tap = [...doer];
    for (let w = doer[0] + 1; w <= e.b && /[ga]/.test(roleOf(e.v, w)?.role ?? ''); w++) tap.push(w);
    return { id, at, ask: 'Find the one who does it', choices: [], right: 0, tap };
  }
  if (id === 'root') return from(e.f.map((k) => ({ k: indexOf(k) })), { ask: 'Which word has the same root?' });
  if (id === 'weak') { const k = entriesOf(e.v, e.b)[0]; return from([k, ...mixed(verbsOf(bank).filter((x) => x !== k), rnd).slice(0, 3)].map((x) => ({ k: x })), { ask: 'Which verb is it?', focus: e.b }); }
  const said = answers(id, e, bank, rnd);
  if (way === 'which') {
    const main = mainOf(id, e), others = mixed(bank.filter((x) => x.tap === undefined && textOf(x) !== textOf(e)), rnd).map((x) => ({ x, say: answers(id, x, bank, rnd)[0] })).filter((o) => o.say !== said[0]).sort((a, b) => +(mainOf(id, b.x) === main) - +(mainOf(id, a.x) === main));
    const list: Entry[] = [], seen = new Set([said[0], ...(id === 'inna' ? [] : [])]);
    for (const o of others) if (list.length < (EXPLICIT(id) ? 2 : 3) && !seen.has(o.say) && !list.some((y) => textOf(y) === textOf(o.x))) { list.push(o.x); seen.add(o.say); }
    return from([e, ...list].map((x) => ({ at: { v: x.v, a: x.a, b: x.b } })), { ask: `Which one says “${said[0]}”?` });
  }
  const small = id === 'ends' ? { at: { v: e.v, a: Math.max(0, e.a - 2), b: Math.min(wordsOf(e.v).length - 1, e.b + 1) }, focus: e.a } : id === 'inna' ? { focus: e.a } : {};
  const under = id === 'forms' || id === 'around' ? e.f[0].replace('|', ' ') : id === 'doer' || id === 'act' ? `to ${e.f[0]}` : undefined;
  return from(said.map((say) => ({ say })), { ask: id === 'ends' ? 'What does its last vowel tell?' : id === 'inna' ? 'What does the first word say?' : 'What does it say?', under, ...small });
}
/** Ways to ask, in the order of a lesson. */
const waysOf = (id: string): ('say' | 'which' | 'tap')[] => (id === 'turned' ? ['say', 'tap', 'say', 'tap', 'say', 'which'] : id === 'ends' || id === 'root' || id === 'weak' ? ['say', 'say', 'say', 'say', 'say', 'say'] : ['say', 'say', 'which', 'say', 'which', 'say']);
/** `n` questions about a rule, first about words that are known. No two about the same words. */
export function tasksOf(id: string, n: number, rnd: Rnd, known: (k: number) => boolean): Task[] {
  const { bank } = ruleOf(id)!, ways = waysOf(id), used = new Set<string>(), out: Task[] = [];
  const by = bank.map((e) => ({ e, c: Array.from({ length: e.b - e.a + 1 }, (_, i) => entriesOf(e.v, e.a + i).filter((k) => !known(k)).length).reduce((x, y) => x + y, 0) + rnd() * 1.6 })).sort((a, b) => a.c - b.c).map((x) => x.e);
  const taps = by.filter((e) => e.tap !== undefined);
  for (let i = 0; i < n; i++) {
    const way = ways[(n < 6 ? 4 + i : i) % ways.length], e = taps.length && i === n - 2 ? taps[0] : by.find((x) => x.tap === undefined && !used.has(textOf(x)) && (way !== 'tap' || ask(id, x, 'tap', () => 0) !== null)) ?? by[i % by.length];
    used.add(textOf(e));
    const t = ask(id, e, way, rnd);
    if (t) out.push(t);
  }
  return out;
}
