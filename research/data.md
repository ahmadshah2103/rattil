# Recordings for training: what the app keeps, and how to use it

Rattil's listening gets better with recordings, above all with recordings in which mistakes are marked ([models.md](models.md)). The app can keep them, if its user wants that.

- **What is recited along in the mushaf** is recorded from the beginning, because hearing it later is part of that. Settings, Recordings, “Record what I recite along” switches it off.
- **Everything else is off until it is switched on:** Settings, Recordings, “Recordings for training”.
- **Under Progress, Recordings,** each one can be heard, cut shorter and deleted. What is cut out is gone from the files, too.
- **On the device only.** Nothing is sent. The files leave it when the user saves them, and are gone when they delete them.
- **Nobody is asked to recite wrongly.** Only what happens by itself is kept.
- At most 1, 5 or 20 hours (115 MB an hour). The oldest go first, those with an answer last. One that somebody has reviewed (below) never goes by itself.

## The files

`rattil-training-<date>.tar`, in parts of about 170 MB: a README, and for each recording a pair `<number>.wav` (16 kHz, one channel, 16 bit) and `<number>.json`. Readers for [WebDataset](https://github.com/webdataset/webdataset) take this form as it is.

| Field | Meaning |
|---|---|
| `voice` | A random number for this device. One voice belongs either to training or to the test |
| `kind` | `heart`: from memory in the mushaf, cut in a pause after 45 seconds or later. `along`: read in the mushaf, cut the same way. `recite`: one verse on the Recite page |
| `models` | Which models listened |
| `way`, `count_seconds` | How long the holds are in the chosen reading, in counts, and how long one count takes this reciter |
| `words` | What was recited, in order: `surah`, `ayah`, `word` (from 1; 0: said before the verse), `text`, `from`, `to` (seconds), `share` (how much of it was made out, 0 to 1) |
| `doubted` | What the app took for a mistake: `kind` (`skipped`, `other`, `letter`, or on the Recite page `missed`, `changed`, `vowel`, `bounce`, a hold …), and for one letter which one and what was `heard`. `mended`: the reciter put it right |
| `answers` | What the reciter said about a word: `right` (marked, and it was right), `wrong` (marked, and rightly so), `missed` (wrong, and not marked) |
| `judged_rightly` | Whether the reciter found that a verse was judged rightly |

What is not there can be found again from the sound at any time: scores, exact places of the letters, what another model hears.

## Reviews

At the address `#/review` (or: Settings, About, press the version five times) somebody who works on the app goes through the recordings, judges the marks of the app and adds what it missed. From then on Settings leads there too. What they say is kept in a store of its own, `rattil-review`, and is in the files under `reviews`, one entry for each person. Files without reviews look as before.

| Field in `reviews` | Meaning |
|---|---|
| `by`, `seat`, `changed` | The name they typed, a random number for their device, and when they last changed something |
| `complete`, `completed` | **Only when this is true are words without a mark right.** Otherwise nobody has said anything about them |
| `app_marks` | For a mark of the app (`doubted`: which one of that list, from 1): `app_was` `right`, `wrong` or `unsure`. `blind`: they had marked the same before they saw it. `from`, `to`: the moment, if they corrected it. The entry in `doubted` is never changed |
| `marks` | What they marked themselves: place, `kind`, `letter`, `said` (heard instead; empty for nothing), `from`, `to`, `note`, `blind`. `instead_of`: it puts this mark of the app right |
| `first` | For one recording in three the marks of the app are hidden at first. This is what they had marked until then, so it shows what the app misses and what it makes up without any influence |

`kind` has the names of the judge (`ikhfa short`, `tabii long`, `short`, `long`, `nasal`, `bounce`, `letter`, `vowel`, `missed`, `changed`) and three more: `bounced` (a bounce where none belongs), `extra` (a word too many) and `note` (something else). Too short and too long are judged by the reciter's own pace.

- `recitations.jsonl`: answers about whole recitations, a line each: `even` (`even`, `holds`, `pace`, `both`, `unsure`) and which `recordings`. This is style. Do not mix it with the marks on single sounds.
- `set-aside.jsonl`: recordings that must not be used, and why: `sound` (nothing can be told from it) or `purpose` (recited wrong on purpose). Only their numbers. Such recordings and what was marked in them are in no file.
- Files can be saved without the sound, and opened on another device. Of what one person said the last counts, and different people stand side by side. Recordings from elsewhere are kept apart, at most 20 hours, and never push out others.

## Consistency and pace

Slow, medium and fast recitation are all accepted, so three things are kept apart: whether *one hold* is right at this pace (the judge, and the reviewer), whether holds *of one kind* are equally long in a recitation, and whether the *pace* drifts or jumps in a longer one. The last two are shown to reviewers only and change no judgement (`src/lib/review/even.ts`).

The limits there are **provisional**, until teachers of tajweed set them. They were chosen after 16 recitations by four professionals and then held against 97 recitations of whole surahs by three others, with 4,099 holds ([professionals.md](professionals.md#how-even-professionals-are)):

| | Measured | Limit |
|---|---|---|
| Holds of 2 counts, away from the usual one | 95 % within 0.63, 99 % within 1.06, at most 1.7 | 1.2 |
| Holds of 4 or 6 counts | 95 % within 1.0, 99 % within 1.5, at most 1.8 | 1.7 |
| Pace from the first verse to the last | 95 % within 17 %, at most 31 % | 30 % |
| Pace from one verse to the next | 99 % within 22 %, at most 36 % | 30 % |

With them, 8 of the 97 have a note, which may as well be errors in measuring.

## How to use them

`scripts/decide/own.py <out> <files>` cuts them into verses and stores the same features as the other recordings have, sorted into `train`, `mistake` and `none`. Reviews count like answers of the reciter; it does not yet use `complete`, `kind` or the exact moments. Words that nobody has said anything about are no proof that all was right; use them like other ordinary recitations, which is what the decision model was taught with.

Beside this there is the journal (no sound): every mistake with its place, and for one letter what was heard. It is on by default, and part of the copy that Settings can save.
