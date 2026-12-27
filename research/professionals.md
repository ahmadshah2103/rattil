# Professionals, measured with open recordings (27 December 2026)

## Why again

Until 26 December the professional recitations in these measurements came from EveryAyah. It belongs to Quran Foundation, whose [terms](https://api-docs.quran.foundation/legal/developer-terms/) do not allow recordings to teach or measure a model. This was noticed only after 130 of them had helped to teach the noise filter, and 694 the small calculation that tells one hold from the next ([noise.md](noise.md)).

- **Both were taught again**, with recordings from [muaalem-annotated-v3](https://huggingface.co/datasets/obadx/muaalem-annotated-v3) (MIT): 130 pieces of 19 recitations for the filter, 920 for the other. None of the weights made for Rattil comes from EveryAyah any more. The listening model is by others, [tajweed-v2](https://huggingface.co/Hisnlabs/tajweed-v2), Apache 2.0, and was not changed.
- **The figures in the README were measured again** with the recordings below.
- **Tables in the other notes that compare an old version with a newer one** are left as they were, as a record of how something was decided. Where professionals in them are from EveryAyah, the note says so.

## The recordings

Three reciters of muaalem-annotated-v3 whom nothing made for Rattil was taught with: Mahmoud Abdel-Hakam, Ibrahim al-Akhdar and Ali Haggag al-Swisie, surahs 67 and 78 to 114. The data set cuts them at each breath. `scripts/open/verses.py` puts whole verses together: 1,706 verses, 7,577 words. The listening model may know some of these voices, because its makers do not name the reciters that it learned from.

Al-Swisie holds the separated madd for 2 counts, as the data set says itself. That is one of the recognised lengths, and Rattil has a setting for it. Everybody was measured with their own setting. Without it, 72 more of his holds are called too short, and the app names it as a habit, 20 of 20 times.

## Results

| Recite | |
|---|---|
| Words wrongly marked, of 7,577 | 1 |
| Verses with a letter wrongly doubted, of 1,706 | 20 |
| Holds and hums doubted, of 6,188 | 33 |
| Verses of one or two words, of 110: begun and judged | 110 |

| Finding a verse from its first 5 seconds, 1,164 verses that are longer | |
|---|---|
| Right at once | 1,060 |
| Another verse that begins with the same four words | 61 |
| Another place that sounds the same or nearly so for these 5 seconds (80:32 and 79:33, 83:10 and 52:11) | 43 |
| The app was sure, and wrong | 3, all of them repeats in the same surah (94:5 for 94:6, twice, and 109:3 for 109:5) |

The app goes on listening until it is sure, so most of these are settled by the words that follow. Before, 238 of 248 were right at once. Those were other verses, so the two cannot be compared.

| By heart, 104 passages with 3,790 words | With “Check each letter” | Without |
|---|---|---|
| False alarms | 15 | 1 |

11 of the 15 were with one reciter, Abdel-Hakam. In all of them a letter was taken for another one, and none was mended by itself. In the earlier test with EveryAyah it was 4 in 2,887 words.

The tajweed that is judged quietly at the same time doubted 49 of 3,054 holds. 35 of these are al-Swisie's separated madd, because this test ran with the usual lengths for everybody.

| Changing pace: the second half of a verse half as fast (stretched by a computer), 969 verses | As recited | Stretched |
|---|---|---|
| Holds doubted, of 4,227 | 22 | 640 |

**Habits:** none named in any of the 112 surahs, and none when everything by one reciter was put together.

## How even professionals are

For the page for reviewers ([data.md](data.md#consistency-and-pace)), 97 recitations of whole surahs with 1,302 verses and 4,099 holds (`scripts/open/even.ts`):

| | Measured | Limit |
|---|---|---|
| Holds of 2 counts, away from the reciter's usual one | half within 0.11 counts, 95 % within 0.63, 99 % within 1.06, at most 1.7 | 1.2 |
| Holds of 4 or 6 counts | half within 0.26, 95 % within 1.0, 99 % within 1.5, at most 1.8 | 1.7 |
| Pace from the first verse to the last | 95 % within 17 %, at most 31 % | 30 % |
| Pace from one verse to the next | 99 % within 22 %, at most 36 % | 30 % |

So the limits stay: 6 of 97 recitations have a note on a hold, one on a drift and one on a jump in pace.

## The learners, with the version of today

The figures in the README were older than the noise filter and the second opinion on holds. Measured again with `scripts/open/learners.ts`:

| | In the README until now | With the weights from before 26 December | **Now** |
|---|---|---|---|
| 4 counts held for 2 | 36 of 37 | 35 of 39 | **35 of 39** |
| Hum too short | 33 of 41 | 25 of 40 | **25 of 40** |
| *n* not hidden (ikhfāʾ) | 57 of 94 | 50 of 93 | **50 of 93** |
| Bounce left out | 48 of 58 | 47 of 54 | **47 of 54** |
| Correct ones flagged, all four kinds | 2 of 387 | 1 of 387 | **1 of 387** |
| Phone recordings marked as correct: words not recognised, of 1,365 | 48 | 52 | **53** |
| … recordings with a letter doubted, of 365 | 77 | 74 | **71** |

Teaching the two parts again changed next to nothing here. The difference to the first column came earlier, with the noise filter and the second opinion on holds, and the README had not followed. The app has become more careful since: it stays silent where the two opinions about a hold differ. That took away false alarms in noise and quick recitation, and with them some of the hums that teachers had marked.
