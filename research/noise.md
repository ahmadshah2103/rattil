# Only a reciting voice counts, and holds that follow each other (26 December 2026)

Two complaints from daily use. In Recite, music, noise from the street and clearing the throat lit up words. And in 2:18, *ṣummun bukmun ʿumyun*, where one hum follows the other, holds were not counted or counted wrong, every time.

The listening model itself was not changed. Both cures are small calculations on the 192 numbers it works with inside for each 20 ms, which it now hands out.

## Why noise lit up words

The model was trained on recitation only. So it has no way to say “this is nobody”. Whatever it hears, it looks for the most likely sound of the Quran in it, and two matching sounds were enough to begin a verse.

## What was built

1. **A reciting voice or not** (`src/lib/engine/reciter.ts`, 577 numbers). One sum for each 20 ms: from the numbers of that moment, their mean over the last 0.8 s and the next 0.2 s, and their mean over 0.2 s on both sides. The sounds become less likely by as much as it is sure that nobody recites. Where it is unsure, nothing changes.
2. **A verse begins later** (`BEGIN` in `rounds.ts`): with three sounds that fit instead of two, that are three quarters of all that was heard, and clearly better than their alternatives. Verses of one or two sounds begin when they are very clear.

It learned from 442 pieces of noise, 640 mixtures of a voice with something before, after or behind it, and recitations of ordinary people and professionals. Tests used other recordings and other people.

**Taught again on 26 December.** At first the professionals were 130 recordings from EveryAyah, whose terms do not allow that. They were replaced by 130 pieces of 19 recitations from [muaalem-annotated-v3](https://huggingface.co/datasets/obadx/muaalem-annotated-v3) (MIT), see [professionals.md](professionals.md). The same went for the calculation that tells one hold from the next: 920 pieces of those instead of 694 verses from EveryAyah. Everything was then played through both versions:

| 1,019 recordings | Old weights | New weights |
|---|---|---|
| Throat, coughs, music, noise (368): lit up a word | 1 | 1 |
| Talk (200): lit up a word | 11 | 10 |
| … taken for a recitation | 2 | **5** |
| 220 real recitations: words found right | 744 | 747 |
| Softly spoken, after a cough, over music or noise (231): begun | 231 | 230 |
| Hum after hum, 36 verses: holds called too short, of 246 | 5 | 5 |
| Letters that open a surah, 34 recordings: holds called wrong, of 89 | 2 | 2 |
| One moment, which kind of sound it is: right | 93.5 % | 93.8 % |

So they are as good as before, and a little easier to deceive by somebody talking. The tables below are from the old weights.

## Results in Recite

Everything was played into the same code as in the app, at the loudness of something near and of something far away, against several open verses.

| | | Lit up words before | Now | Taken for a recitation before | Now |
|---|---|---|---|---|---|
| Clearing the throat, coughing, sneezing, laughing, sighing, sniffing | 200 | 23 to 50 % | **0** | 13 to 35 % | **0** |
| Music | 26 | 53 % | **0** | 23 to 46 % | **0** |
| Noise of rooms and streets | 142 | 25 to 33 % | **1 recording** | 9 to 18 % | **the same one** |
| Somebody talking Arabic or English | 200 | 65 to 80 % | **11 recordings** | up to 44 % | **2** |

| Real recitations of ordinary people on their phones | Before | Now |
|---|---|---|
| 77 that are clearly right: words found right | 292 | 292 |
| … not begun | 0 | 0 |
| … the first word lights up later by, usually | | 0.18 s |
| … at most | | 0.72 s |
| All 220, among them half words and other verses: words found right | 754 | 744 |
| Softly spoken, right after a cough, or with music or noise 10 to 20 dB below it: begun, of 231 | | 231 |
| Verses of one or two words, three reciters (new weights): begun, of 110 | | 110 |

**What it cannot tell apart:** somebody else who recites nearby, from a loudspeaker or in the same room. That is a reciting voice.

## By heart

Here noise did little harm before, because words are only judged when it is clear what was said: of 200 sounds, 10 uncovered a word and 3 called one wrong. The filter works here as well, but takes more for a recitation (`EASE` in `live.ts`).

| | Without | As in Recite | **Milder, built in** |
|---|---|---|---|
| 200 sounds of noise, music and talk: uncovered a word | 10 | 2 | **3** |
| … called one wrong | 3 | 1 | **2** |
| 184 right recitations from phones, 730 words: false alarms | 11 | 16 | **11** |
| Planted mistakes found: words left out, of 112 | 100 | 102 | **101** |
| … another word, of 112 | 90 | 90 | **91** |
| … a word too many, of 112 | 57 | 58 | **58** |
| … another letter, of 25 | 4 | 5 | **4** |

24 recitations of professionals, 1,180 words, with the filter as in Recite: no false alarm, as before. All of this is without the decision model, which makes the app more careful and finds more wrong letters.

## 2:18, and all holds that follow each other

Two causes:

- **The second hum was only known when it was over.** The model names a sound once it hears what comes after it. Between two hums lies only a short *u* or *n*, so while the second hum went on, the display still filled the first. A second small calculation (`src/lib/engine/ahead.ts`) says for each moment what kind of sound is being said: a hum, *a*, *i*, *u*, another letter or nothing. With that the display moves on while the hum lasts.
- **The limit for a hum was too strict for quick recitation.** It was measured against the reciter's own short vowels, but was wrong by up to a quarter where these are very short.

| Hum, short sound, hum | | Before | Now |
|---|---|---|---|
| Ordinary people, 40 recordings | first hum shown more than one count too long | 22 % | **3 %** |
| | second hum never seen going on | 70 to 76 % | **31 to 38 %** |
| Professionals, 170 recordings | holds called too short | 104 | **34** |
| | second hum never seen going on | 39 to 44 % | **12 to 21 %** |
| | not accepted | 13 to 17 % | **4 %** |

The price: of the hums that teachers had marked as missing, 26 of 40 are still found (before: 33), and of the hidden *n*, 50 of 93 (before: 56). Right ones that are called wrong: 1, as before.

In a recording with a strong echo (As-Sudais) the first *m* of 2:18 is still not heard clearly.

## What did not work

- Looking at one moment only, without its surroundings. With 3 of 100 sounds of a voice lost, 5 of 100 sounds of coughs and of music were left. With the longer look back they are 3 and 1.
- Only asking for more matching sounds at the beginning. That alone did not keep talk out without beginning short verses late, so both are needed.
- Telling a recitation from talk by its sound. Of the sounds in talk 45 of 100 stay, for it is a voice as well. What keeps talk out is that its sounds do not fit the verse.

## Sources

Sounds: [VocalSound](https://huggingface.co/datasets/lmms-lab-audio/vocalsound) (CC BY-SA 4.0), [MUSAN](https://www.openslr.org/17/) (CC BY 4.0), [FLEURS](https://huggingface.co/datasets/google/fleurs) (CC BY 4.0). Recitations: the same as in [listening.md](listening.md). None of the recordings is part of the app. The scripts are in `scripts/noise` and `scripts/ahead`.

## The letters that open a surah

A learner said that الٓمٓ was marked wrong nearly every time. What was tried, and what came of it (`scripts/openers`):

| | right before | right after |
|---|---|---|
| 92 openings by four professionals, clean | 75 | 86 |
| shortened to 6 or 4 counts, noise 12 dB below the voice | 11 of 12 | 11 of 12 |
| the same, noise 5 dB below | 7 of 12 | 11 of 12 |
| the same, a dull and quiet microphone | 4 of 12 | 11 of 12 |
| the same, with an echo | 8 of 12 | 8 of 12 |

("Before" in the last four rows is without the second opinion, with the new limits. Two of the four that remain with an echo are a 3:1 that is
read with 2 counts, because it is joined to the next verse.)

1. **The display mixed up two sounds of one letter.** In lām there is a long vowel and then a hum, and counts were looked up by letter: the hum
   showed those of the vowel. The same happened to the two hums of صُمٌّۢ بُكْمٌ, and in 40 places in all. This was the fault that showed most.
2. **Limits.** The best reciters keep the hum in such a word shorter (from 0.7 counts of ours) and a natural vowel a little longer. Six counts
   are about two seconds, as teachers count (QDAT: 1.99–2.70 s). That was already judged generously, and stays.
3. **A second opinion.** In noise, the listening model is at times a second off with the border between a hum and a vowel. The step from its
   inner numbers to a kind of sound (see above) gives other borders. Letting it decide made it worse (4.6 % of the borders more than a quarter
   of a second off, instead of 1.9 %), and mixing both was hardly better than nothing (1.7 %). So a hold is now called wrong only if it is by
   both. Of 40 missing hums that teachers marked, 25 are still found (26 before), and none of 118 right ones is marked.
4. **Once more in one go.** Without a pause, as in noise, a verse had only been heard in short pieces when it was judged. Now all of it is heard
   once more before.
5. **Too unclear to judge.** Where fewer than 72 % of the sounds were made out, no length is called wrong. The poorest of the learners' phone
   recordings has 75 %.
