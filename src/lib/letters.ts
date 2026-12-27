// The letters: how each is said and where in the mouth or throat it is made.
import { told, twin, type Text } from './told.ts';

export type Spot = 'open' | 'throat-low' | 'throat-mid' | 'throat-top' | 'back' | 'back-front' | 'middle' | 'side' | 'edge' | 'tip-n' | 'tip-r' | 'roots' | 'whistle' | 'teeth' | 'lip-teeth' | 'lips' | 'nose';
export const SPOTS: Record<Spot, string> = {
  open: 'Open mouth and throat',
  'throat-low': 'Bottom of the throat',
  'throat-mid': 'Middle of the throat',
  'throat-top': 'Top of the throat',
  back: 'Back of the tongue, on the soft palate',
  'back-front': 'Back of the tongue, a little further forward',
  middle: 'Middle of the tongue, on the roof of the mouth',
  side: 'Side of the tongue, on the upper back teeth',
  edge: 'Front edges of the tongue, on the upper gum',
  'tip-n': 'Tip of the tongue, on the gum',
  'tip-r': 'Tip of the tongue, just behind the n',
  roots: 'Tip of the tongue, at the roots of the upper teeth',
  whistle: 'Tip of the tongue, behind the lower teeth',
  teeth: 'Tip of the tongue, at the edge of the upper teeth',
  'lip-teeth': 'Lower lip, on the upper teeth',
  lips: 'Both lips',
  nose: 'The nose',
};
export interface Letter { ar: string; name: string; la: string; spot: Spot; how: Text; heavy?: boolean; joins?: false }
export const LETTERS: Letter[] = [
  { ar: 'ا', name: 'alif', la: 'ā', spot: 'open', how: 'It carries a hamza, or stretches an “a” before it. On its own it has no sound.', joins: false },
  { ar: 'ب', name: 'bāʾ', la: 'b', spot: 'lips', how: 'Press the lips together and let go, as in “book”.' },
  { ar: 'ت', name: 'tāʾ', la: 't', spot: 'roots', how: told`A light t with a little breath. Keep it thin, never like ${twin('ṭ', 'ط')}.` },
  { ar: 'ث', name: 'thāʾ', la: 'th', spot: 'teeth', how: 'As in “think”: the tip of the tongue shows between the teeth.' },
  { ar: 'ج', name: 'jīm', la: 'j', spot: 'middle', how: 'As in “jam”, with the middle of the tongue pressed to the roof.' },
  { ar: 'ح', name: 'ḥāʾ', la: 'ḥ', spot: 'throat-mid', how: 'A warm breath from the middle of the throat, like misting a window. No rasp.' },
  { ar: 'خ', name: 'khāʾ', la: 'kh', spot: 'throat-top', how: 'As in Scottish “loch”, from the top of the throat.', heavy: true },
  { ar: 'د', name: 'dāl', la: 'd', spot: 'roots', how: 'As in “day”, with the tongue at the roots of the teeth.', joins: false },
  { ar: 'ذ', name: 'dhāl', la: 'dh', spot: 'teeth', how: 'As in “this”: the tip of the tongue at the edge of the teeth.', joins: false },
  { ar: 'ر', name: 'rāʾ', la: 'r', spot: 'tip-r', how: 'One light tap of the tongue. Heavy with “a” and “u”, light with “i”.', joins: false },
  { ar: 'ز', name: 'zāy', la: 'z', spot: 'whistle', how: 'As in “zoo”, with a slight whistle.', joins: false },
  { ar: 'س', name: 'sīn', la: 's', spot: 'whistle', how: 'As in “see”: thin, with a clear whistle.' },
  { ar: 'ش', name: 'shīn', la: 'sh', spot: 'middle', how: 'As in “ship”. The air spreads through the whole mouth.' },
  { ar: 'ص', name: 'ṣād', la: 'ṣ', spot: 'whistle', how: 'An s with a full mouth: raise the back of the tongue.', heavy: true },
  { ar: 'ض', name: 'ḍād', la: 'ḍ', spot: 'side', how: 'Press the side of the tongue along the upper back teeth. No English sound is like it.', heavy: true },
  { ar: 'ط', name: 'ṭāʾ', la: 'ṭ', spot: 'roots', how: 'A strong t without breath, with a full mouth.', heavy: true },
  { ar: 'ظ', name: 'ẓāʾ', la: 'ẓ', spot: 'teeth', how: 'Like the th of “this”, with a full mouth.', heavy: true },
  { ar: 'ع', name: 'ʿayn', la: 'ʿ', spot: 'throat-mid', how: 'A gentle squeeze in the middle of the throat, with voice.' },
  { ar: 'غ', name: 'ghayn', la: 'gh', spot: 'throat-top', how: 'Like a soft gargle, from the top of the throat.', heavy: true },
  { ar: 'ف', name: 'fāʾ', la: 'f', spot: 'lip-teeth', how: 'As in “fig”.' },
  { ar: 'ق', name: 'qāf', la: 'q', spot: 'back', how: 'A k from the very back of the tongue, deeper than any English k.', heavy: true },
  { ar: 'ك', name: 'kāf', la: 'k', spot: 'back-front', how: 'As in “key”, light, with a little breath.' },
  { ar: 'ل', name: 'lām', la: 'l', spot: 'edge', how: 'As in “light”. In the name of Allah it is heavy after “a” or “u”.' },
  { ar: 'م', name: 'mīm', la: 'm', spot: 'lips', how: 'Close the lips and let the sound pass through the nose.' },
  { ar: 'ن', name: 'nūn', la: 'n', spot: 'tip-n', how: 'As in “noon”. When it rests, it changes with the letter after it.' },
  { ar: 'ه', name: 'hāʾ', la: 'h', spot: 'throat-low', how: 'A light breath from deep in the throat, as in “house”.' },
  { ar: 'و', name: 'wāw', la: 'w', spot: 'lips', how: 'Round the lips, as in “way”. After a “u” it makes the vowel long.', joins: false },
  { ar: 'ي', name: 'yāʾ', la: 'y', spot: 'middle', how: 'As in “yes”. After an “i” it makes the vowel long.' },
  { ar: 'ء', name: 'hamza', la: 'ʾ', spot: 'throat-low', how: 'A clean catch in the throat, as in the middle of “uh-oh”.', joins: false },
];
export const letterOf = (ar: string) => LETTERS.find((l) => l.ar === ar);
/** Names for the model's symbols, for tips. */
export const SOUND: Record<string, string> = { ...Object.fromEntries(LETTERS.map((l) => [l.ar, l.la])), '\u064E': 'a', '\u064F': 'u', '\u0650': 'i', '\u06EA': 'e', ا: 'ā', ۥ: 'ū', ۦ: 'ī', ں: 'n', '۾': 'm', ٲ: 'ʾ' };
/** Letters that learners often swap. */
export const ALIKE: string[][] = [['ح', 'ه', 'خ'], ['ع', 'ء', 'غ'], ['ص', 'س', 'ث'], ['ط', 'ت', 'د'], ['ض', 'د', 'ظ'], ['ذ', 'ز', 'ظ', 'ث'], ['ق', 'ك', 'غ'], ['ش', 'س', 'ج'], ['ر', 'ل', 'غ'], ['م', 'ن', 'ب'], ['ف', 'ث', 'و'], ['ي', 'ج', 'و']];
