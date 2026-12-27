# Words of the Quran in spoken English

The small model that hears a spoken meaning in the Arabic lessons learned from audiobooks, podcasts and videos. Somebody who said “Allah” read “a law” on the page. 27 December 2026.

## Recordings

Found by searching open speech for words: [LibriSpeech](https://www.openslr.org/12) (CC BY 4.0), [Common Voice 17](https://huggingface.co/datasets/fixie-ai/common_voice_17_0) (CC0) and [People's Speech](https://huggingface.co/datasets/MLCommons/peoples_speech). `research/scripts/english/get.py` fetches them.

| Set | Recordings | Speakers |
|---|---|---|
| Sentences with “Allah” | 45 | 13 |
| Sentences with other words of the Quran | 742 | 496 |
| Ordinary speech, chosen for “a law”, “allow”, “alas”, “honor”, “aloud” | 774 | 397 |

## Telling it which words to expect

The model stays as it is. While it reads, a word from a short list (`src/lib/ear/names.ts`) gets a bonus for each of its units, and loses it again when the word goes on differently. This is known as contextual biasing. What it still writes for such a word (“a law”, “koran”) is put right afterwards, unless that is itself a possible answer.

| Written right, in sentences | Before | Now |
|---|---|---|
| Allah | 16 of 47 | 34 of 47 |
| prophet | 23 of 77 | 71 of 77 |
| prophets | 11 of 21 | 21 of 21 |
| Muhammad, in any spelling | 27 of 59 | 46 of 59 |
| Pharaoh | 0 of 16 | 14 of 16 |
| Gabriel | 29 of 44 | 36 of 44 |
| alms, where it can be the answer | 2 of 21 | 16 of 21 |
| Quran, Koran | 7 of 14 | 11 of 14 |
| worshippers | 3 of 11 | 8 of 11 |

| “Allah” cut out of the sentences, as an answer of one word | Before | Now |
|---|---|---|
| Accepted | 27 of 43 | 35 of 43 |
| Written as Allah | 24 of 43 | 38 of 43 |

What it costs, in ordinary speech (24,557 words): 12.90 % of the words were wrong before, 12.89 % are now. One of these names was heard 8 times where nobody had said it, four of them “alms”, which is therefore expected only where it can be the answer. Of 171 short pieces of other words (“law”, “a”, “all”), 9 instead of 2 were accepted as “Allah”; most of these are the syllable “a” or “law” cut from a word.

The strength of the bonus was chosen with “Allah”: 1.5 finds it as often as 2 or slightly less, 3 finds it once more but hears it 18 times instead of 4 in ordinary speech.

The recordings with “Allah” come mostly from five readers of old books, who say it in an English way. How well it works with other accents has to be seen in use.

## Teaching its last part again

The other way was tried too. The large part of the model stayed as it is, and only its head (the part that turns what was heard into letters) was taught for four rounds with these recordings. Then it was tested with speakers it had not heard: 11 recordings with “Allah”, 163 with the other words, and 299 of ordinary speech.

| | Wrong words: with “Allah” / other names / ordinary | Names found, of 9 and 46 | Names nobody had said |
|---|---|---|---|
| As it was | 16.5 % / 17.4 % / 13.5 % | 6 and 19 | 1 |
| With the list (what the app does) | 16.0 % / 16.8 % / 13.4 % | 7 and 40 | 5 |
| Taught, without a list | 14.6 % / 16.1 % / 13.3 % | 7 and 39 | 1 |
| Taught, with the list at its full strength | 14.0 % / 15.9 % / 13.5 % | 8 and 43 | 39 |
| Taught, with a quarter of the strength | 14.6 % / 16.0 % / not tested | 7 and 40 | 1, without ordinary speech |

So teaching finds as many names as the list, not more. Both together find a few more, but hear them far too often. The gain in the other words is small, so the app keeps the model as it is published, with the list. What would help more is people who say these words in many accents: most recordings with “Allah” come from five readers.
