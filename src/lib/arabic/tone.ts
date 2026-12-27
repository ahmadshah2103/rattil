// What may stand beside a word when its meaning is asked for. A wrong answer is read as well: beside a name of Allah stands only what is
// true of Him, and beside His messengers and what is holy never anything bad. The words are named by their meanings in the dictionary.
import { A } from './word.ts';

const of = (t: string) => new Set(t.split('|').map((x) => x.replace(/\s+/g, ' ').trim()));
/** Said of Allah alone. */
const HIS = of(`
  the Most Gracious | most merciful | lord | glory be to | highest | worthy of praise | the one all depend on | ever accepting repentance | all-aware |
  most just | most generous, noblest | the one who keeps all in being | most high | knower | the Holy | watching over, guardian | creator | maker | one who gives
  form | all-knowing | blessed is He | all-powerful | forgiving | all-hearing | all-seeing | high above is He | to create | to give life | to make die |
  to bring into being`);
/** Said of Him, and of others as well. */
const FIT = of(`
  owner, master | great | glorious | one, anyone | king | truth, right | severe, strong | judge | living, alive | protector, master | mighty | the best
  | wise | noble, generous | rich, free of need | subtle, kind | helper | ally, protector | guardian, trustee | big, great | one | knowing best |
  guardian, keeper | near | keeper, guardian | able | strong | enough for | forbearing | kind, compassionate | very thankful | vast, all-embracing | to
  guide | to bless | to hear | to say | to give | to see | to feed | to make | to send | to make known | to know | to show | to send down | to open,
  widen | to raise | to teach | to command | to surround | to will | to hold, encompass | to separate | to pardon | to forgive | to have mercy on | to
  help | to decide | to raise, bring up | to love | to put right | to protect | to promise | to test | to give good news | to repay | to be enough | to
  raise, send | to judge | to write, decree | to provide for | to rescue | to prepare | to increase | to make clear | to answer, respond | to give time
  | to grant | to explain in detail | to measure out, decree | to remind | to let enjoy | to make easy | to favour over | to open | to lighten | to
  bestow a favour | to purify | to supply, help with | to make grow | to choose | to permit | to make enter | to make serve | to count | to show, reveal
  | to remove, uncover | to establish, empower | to do good | to begin | to bring back, repeat | to fulfil | to make firm | to speak to | to accept | to
  answer | to give to drink | to make lawful | to complete | to make a duty | to support | to make, do`);
/** His messengers, what they brought, and what is good. */
const DEAR = of(`
  Muhammad | Abraham | Luqmān | Moses | Noah | Lot | Israel | Aaron | Adam | Joseph | Hūd; Jews | Isaac | Jacob | Shuʿayb | Ishmael | Mary | Messiah |
  Jesus | Solomon | David | greeting | prayer | peace; of Allah: the Giver of Peace | prophet | mercy | blessing | righteous, good | messenger | one who prays | bliss | angel |
  spirit | reward | reminder, remembrance | guidance | mindfulness of Allah | believer; of Allah: the Giver of Security | book | forgiveness | wisdom | faith | most mindful of Allah |
  blessed | sign, verse | righteous, kind; dry land | Quran, recitation | right way | one who prostrates | good, good deed | garden, Paradise | truthful
  | sending down, revelation | warner | one who does good | chosen, made pure | one who submits, Muslim | one who is sent | one mindful of Allah |
  successful | conveying the message | triumph, success | sincere | rightly guided | zakat, alms | bringer of good news | patient | worship | humble |
  Eden, lasting stay | submission, Islam | mosque, place of prayer | turned to Allah alone | devoutly obedient | pleasure, approval | surah | charity |
  Gospel | Torah | message | one who bows | fasting | pilgrimage | to worship | to pray, bless | to believe | to glorify | to ask forgiveness | to call,
  pray to | to prostrate | to turn (to Allah) | to be patient | to be thankful | to repent, turn back | to put one’s trust in | to be guided | to
  confirm, believe`);
/** What is bad, or what one fears. */
const HARSH = of(`
  Hell | Pharaoh | ʿĀd | Thamūd | Iblīs, Satan | one who slinks away | eaten | kindled | closed in | scorching | lowest | boastful | humbled, driven
  back | barren | painful | humiliating | very ungrateful | weak | one who is met with anger | astray | evil, worse | one who blows | envier | whisperer
  | jinn; madness | one who hates | cut off | loss | flame | fire | disbeliever | woe | heedless | plot | coming to nothing | one who sneers | one who
  finds fault | the Crusher (a name of the Fire) | rivalry for more | graves | blazing Fire | striking blow, the Last Day | pit | ungrateful | grave |
  quake | low | cut off, ending | burden | hardship | liar | sinful, sin | guards of Hell | “ugh” | worship of others beside Allah | wrong, injustice |
  weakness | what is wrong | insolence | conceited | harshest | donkey | nicknames | disobedience | wrongdoer | sin | dead | falsehood | punishment |
  bad deed | death | flaw, unevenness | crack | worn out | crookedness | might, punishment | lie | one who kills himself with grief | sorrow | ignorant
  | lasting torment | penalty of sin | humiliated | one who denies | sinner, criminal | loser | magic | turning away | rebellious | error, going astray
  | legends | magician | devil, Satan | one who worships others beside Allah | blaze | partner | hypocrite | mad, possessed | doubt | blind | one who
  spreads corruption | curse | enemy | evil, harm | disaster | mockery | shameful deed | further astray | desires | desire | darkness | wrong, envy |
  disbelief | more unjust | error | false gods | one who goes to excess | blast, loud cry | deaf | harm, hardship | mistake, sin | corruption |
  punishment, plague | idle talk | disgrace | amusement | play | sickness | delusion | filth | evil | aggression | harsh, heavy | plotting | harm |
  harm, hurt | thunderbolt | fighting | blame | difficulty, blame | killing | anger | going beyond all bounds | bad, impure | sick | blood | to envy |
  to whisper | to perish | to deny, call a lie | to push away | to show off | to throw; to accuse | to throw aside | to distract | to stir up | to shake
  | to weigh down | to detest | to oppress | to scold, drive away | to go beyond all bounds | to think oneself free of need | to seize, drag | to forget
  | to make a mistake | to worship others beside Allah | to disbelieve, be ungrateful | to turn away in pride | to ridicule | to find fault with | to
  call each other names | how bad | to spy | to speak ill of the absent | to dislike | to disgrace | to break (a promise) | to turn back | to give short
  | to turn away | to be bad; to distress, make sad [grieve] | to go too far, waste | to be tight-fisted | to kill | to commit adultery | to wrong | to
  punish | to make up (a lie) | to go astray | to lead astray | to die | to be arrogant | to disobey | to turn away, delude | to argue | to turn away,
  bar | to differ | to mock | to destroy | to lose | to harm | to seek; to wrong, oppress, rebel [transgress] | to dispute | to grieve | to reject | to
  argue with | to drown | to lie | to come to nothing | to refuse | to fight | to mix up, confuse | to plot | to hurt | to curse | to spread corruption
  | to let go to waste | to rebel, disobey | to fall down | to deceive | to be stingy | to cut to pieces | to talk idly | to go beyond the limits | to
  doubt | to despair | to divorce`);
/** These are asked for, but are never offered as a wrong answer. */
const NEVER = of(`
  Allah | god | O Allah | to beget, give birth | the Compeller; of people: tyrant, insolent | supremely great; (of people) arrogant | to put down; to
  give birth, deliver | Christian | Jews | drop of fluid | chaste or married woman | boiling water; close friend [intimate]`);
/** So near to each other that whoever picks one for the other is not wrong. */
const NEAR = [
  'owner, master | lord | king', 'most merciful | the Most Gracious | kind, compassionate', 'most high | highest | high above is He', 'great | glorious',
  'mighty | strong | severe, strong | all-powerful | able', 'all-knowing | knower | knowing best | all-aware', 'creator | maker | one who gives form', 'judge | most just',
  'to create | to bring into being | to make | to make, do | to shape, make even | to do', 'to give | to grant | to bestow a favour | to provide for', 'to pardon | to forgive',
  'to make clear | to explain in detail | to make known | to show | to show, reveal | to teach', 'to help | to support', 'to judge | to decide', 'to surround | to hold, encompass', 'to begin | to create',
  'to send | to raise, send', 'to increase | to stretch, extend', 'to rescue | to protect',
].map(of);

type Tone = 'his' | 'fit' | 'dear' | 'harsh' | 'plain';
export function toneOf(k: number): Tone { const m = A.words[k][3]; return HIS.has(m) || m === 'Allah' || m === 'O Allah' || m === 'god' ? 'his' : FIT.has(m) ? 'fit' : DEAR.has(m) ? 'dear' : HARSH.has(m) ? 'harsh' : 'plain'; }
const BESIDE: Record<Tone, Tone[]> = { his: ['his', 'fit'], fit: ['his', 'fit'], dear: ['dear', 'fit', 'plain'], plain: ['plain', 'dear', 'fit'], harsh: ['harsh', 'plain'] };
/** Whether `x` may be offered as a wrong answer where `k` is asked for. */
export const mayStand = (k: number, x: number) => !NEVER.has(A.words[x][3]) && BESIDE[toneOf(k)].includes(toneOf(x));
/** Whether two words say nearly the same. */
export const nearly = (a: number, b: number) => { const x = A.words[a][3], y = A.words[b][3]; return NEAR.some((s) => s.has(x) && s.has(y)); };
/** What one may do towards Him. Where a verse says that somebody worships Him, no wrong answer says anything else that would be improper. */
const TOWARDS = of(`
  to worship | to ask | to obey | to call, pray to | to love | to remember, mention | to fear | to fear, be in awe of | to be mindful of, guard against | to
  glorify | to ask forgiveness | to ask for help | to answer, respond | to seek`);
/** What may be said to be His, or to be “ours” where He speaks. */
const BELONGS = of(`
  sign, verse | messenger | servant | matter, command | mercy | bounty, favour | face | way | blessing, favour | permission | punishment | reward | book |
  army, forces | ally, protector | reminder, remembrance | promise | word | house | name | word, saying | knowledge | spirit | praise | covenant, promise |
  angel | help, victory | light | provision | judgement | message | earth, land | garden, Paradise | covenant, pledge | dominion, rule | creation | guidance |
  measure, decree | pleasure, approval | forgiveness | limits | path | power, worth | throne | way, practice | share`);
export type Whose = 'His' | 'maybe' | 'no';
/** Whether `x` may be a wrong answer where `k` stands with somebody who does it, whom it is done to, or whose it is: “we helped them”, “His mercy”.
 *  Where that may be Allah, only what is true of Him stands there. Of a single person nothing bad is said either: it may be a prophet. */
export function mayStandWith(k: number, x: number, { doer, whom, owner, lone }: { doer?: Whose; whom?: Whose; owner?: Whose; /** One person, not many. */ lone: boolean }): boolean {
  const m = A.words[x][3], tone = toneOf(x);
  if (NEVER.has(m)) return false;
  if (whom && whom !== 'no') return TOWARDS.has(m);
  if (owner && owner !== 'no') return BELONGS.has(m);
  if (doer === 'His') return tone === 'his' || tone === 'fit';
  if (doer === 'maybe') return tone === 'fit';
  return tone !== 'his' && !(lone && tone === 'harsh') && mayStand(k, x);
}
export const TONES = { HIS, FIT, DEAR, HARSH, NEVER, NEAR, TOWARDS, BELONGS };
