# Reciting by heart: what was measured (24 December 2026)

> Professionals in this note are from EveryAyah unless it says otherwise. They are no longer used to teach or measure anything, see [professionals.md](professionals.md) for the figures that count today.

The page hides the words, shows each one as it is recited, and raises an alarm when one is wrong or missing (`src/ui/heart.tsx`). `src/lib/engine/mind.ts` decides that, from what the listening model heard. The scripts in `scripts/heart/` are copied as they were: their paths point to a temporary folder and need adjusting, and the recordings are not included.

## How it decides

- **A word was said** once the voice is certain to be in it or past it. It is then shown, and never taken back.
- **A word was another one** when it fits badly. That is a mixture of how much each of its sounds is doubted (`weigh.ts`) and how much worse the word explains the sound than the best reading of it. It is judged as soon as three sounds of the next word have followed, and once more in the next pause, when the whole breath has been heard in one go.
- **Words were left out** when six sounds after the gap have come in the right order, and more if the jump goes far. Verses that go on alike are a trap. If what follows shows that the reciter was never at the later one, the mistake is taken back.
- **The reciter is somewhere else** when what is said fits nowhere near. In the middle of a surah that raises one alarm. After a surah, or before the first word, they may go anywhere, and the page follows them. Several surahs begin with the same word, so the first few sounds of one do not count as certain yet: they belong to whichever it turns out to be.
- **A place that was certain stays so.** What comes after it may be something else, and does not speak against it.
- Whoever goes back and says it right has put the word right. Words that are said again light up again.
- **The letters that open a surah are told apart by their names.** Alif lam ra is another word than alif lam mim, although two of three names are the same. A word at the start of a verse is only shown when it is clearly that one.

The Recite page has the same switch. There a word shows itself once half of it was said, and nothing rings: after the verse it says what to polish, in the words and in the tajweed.

The limits were set on 6,500 right words and 4,300 words that had another one in their place (`feat.ts`, `fit.py`, `fit2.py`).

## How well that works

`sim.ts` plays each recording as if it were recited live, at the speed at which a browser hears. First it expects what was recited: every alarm is a false one. Then it expects a text that differs from the recording in one place, which is the same as a reciter who makes that mistake.

| | Phones, short recordings | Studio, whole surahs |
|---|---|---|
| Recordings | 365, 28 minutes | 29, 40 minutes |
| Words | 1,365 | 1,444 |
| **False alarms** | 13, one in 105 words, in 9 recordings | 0 |
| Words shown | 1,301 of 1,321 | all |
| … after they begin, half of them within | 0.63 s | 0.66 s |
| … 9 of 10 within | 1.10 s | 1.20 s |
| **A word left out: noticed** | 192 of 206 | 86 of 87 |
| … half of them within | 0.94 s | 1.00 s |
| **Another word in its place: noticed** | 163 of 206 | 82 of 87 |
| … half of them within | 0.68 s | 0.66 s |
| **A word too many: noticed** | 108 of 206 | 37 of 87 |
| **One letter or vowel changed: noticed** | 4 of 37 | 0 of 87 |

- A whole verse that was left out was noticed in 48 of 48 cases.
- The alarm itself does not disturb the listening. Its sound and the hum of the phone were mixed into five recitations, half as loud to twice as loud as the voice, 10 to 12 times in each. Every word was still recognised.
- Our own part of the work takes 1.5 to 22 ms each time, depending on how much has been recited.

## A second model checks each letter (26 December 2026)

`decide.ts` asks the decision model ([models.md](models.md#how-large-and-how-many-recordings-26-december-2026), 2.6 MB of numbers, 2.76 MB as a file) about every word: once when the next one has begun, once more in the pause. It gets what the listening model made of the sound inside, and says for each sound which one it was. Only when another sound is much more likely than the written one is the word marked. Pairs that many do not keep apart (ṣād and sīn, for example) count as the same.

The limit is the logarithm of how much more likely the other sound is: 7 in the pause, 8 while the reciter goes on. `scripts/trial/live2.ts` plays the recordings as if they were recited live:

| 365 phone recordings, 1,365 words | False alarms | Left out, 206 | Other word, 206 | Word too many, 206 | t for y, 37 | Wrong last vowel, 139 |
|---|---|---|---|---|---|---|
| Without it | 13 | 193 | 157 | 107 | 4 | 8 |
| Limit 5 and 6 | 28 | 195 | 169 | 118 | 32 | 114 |
| Limit 6 and 7 | 21 | 194 | 169 | 116 | 32 | 100 |
| **Limit 7 and 8, in the app** | 16 | 194 | 167 | 115 | 31 | 89 |
| Limit 8 and 9 | 14 | 194 | 166 | 113 | 28 | 66 |

- **Measured again on 26 December,** after the changes for opening letters and for noise: 17 false alarms, 195, 166, 116, 31 and 89 noticed.
- **And on 27 December,** with the two small parts that were taught again ([professionals.md](professionals.md)): 20 false alarms, 194, 166, 115, 29 and 90 noticed. Without the second model: 16, 194, 156, 107, 4 and 10. The same run with the weights from before gives 16 false alarms with it. Three of the additional alarms are in one recording of 1:7, one is in a recording of 2:255.
- Half of the alarms about a letter come within 0.8 s after the word.
- **The limit was chosen on the same people.** Chosen on one half of them and tested on the other, counted as in the next point, it was about a tenth worse.
- **The model hears more than the app shows.** Counting whenever it is sure of another sound gives 179, 132 and 35 instead of 167, 115 and 31. The rest are in the first words of a recitation: until enough right sounds have followed, the app does not claim that this is the place, and says nothing.
- **Professionals,** 344 recordings with 2,887 words: 4 false alarms, three of them in one recording (84:1–15). Without it none.
- **A vowel that belongs to the next word** ("al-ʿaẓīm", a short stop, "alladhī") was first taken for a wrong ending. Now it is not, see `seam()` in `live.ts`.
- The mistakes were planted: the recording is right, and the expected text is another. On real mistakes the same model is much weaker, see [models.md](models.md). It can be switched off ("Check each letter").
- Asking it to confirm the first check's alarms as well was tried and rejected: it took away more right alarms than false ones (`veto.py`).

## What counts as remembered

A verse recited by heart is evidence only if nothing of it was read or heard shortly before, and only the first time on a day (`src/lib/hifz.ts`). Everything else counts as practice. "Memorized" takes three such days in a row without a slip, with at least three days between the last two. A verse that the person says they know, but has not recited here, is shown as an outline.

## What it does not do

- **It misses many wrong letters.** The second model speaks up only when it is quite sure. Without it, a wrong ending passes without an alarm: even with a false alarm every 50 words, the first check alone would notice only about one such change in five (`fit2.py`).
- **A word too many** is noticed only half of the time.
- **The mistakes were made by changing the text**, not by people who forgot it. The recordings are of professionals, and of volunteers who read from their phones. Nobody has measured yet how it does with somebody who hesitates, repeats and corrects themselves.

## Going astray

`lead1.ts` plays 21 recordings that go elsewhere, and all of them came out right. Among them: the end of al-Fatiha and then al-Ikhlas, a surah passed over, one that begins with the same words as the one expected, al-Ikhlas three times, another surah after a basmala, al-Falaq said within an-Nas, 109:3 left out, 2:282 taken up in the middle, a verse said again before going on, "sadaqa llahu l-azim" after the end, and al-Ikhlas while the page was open at an-Naba. One is reported in another way than a listener would: whoever slips from 2:255 into 3:2, which begins alike, sees the two words after the fork in red, and the page goes on at 3:2.

## Tajweed noted quietly

With "Check tajweed too" each verse is judged as soon as the reciter has gone on to the next one, from what the model heard anyway. Nothing is shown before the end. `quiet.ts` plays recordings as if they were recited live and by heart.

| | Studio, whole surahs | Phones, short recordings |
|---|---|---|
| Recordings | 32, 45 minutes | 365, 28 minutes |
| Verses judged | 350 of 350, none twice | 355 |
| Words judged | 1,553 of 1,554 | 1,291 of 1,365 |
| Holds and hums doubted | 51 of 1,230 | 110 of 923 |
| Letters and bounces doubted | 11 | 146 |

The people on the phones are ordinary readers. Listeners had marked their words as correct, not their tajweed, so many of these doubts are probably right. The longest judgement of a verse took 36 ms.

Held against the marks of experts (QDAT, 159 recordings of the end of 5:109, `qd.ts`):

| | Slips noticed | Correct ones doubted |
|---|---|---|
| 4 counts held for 2 | 36 of 39 | 1 of 103 |
| Hum cut short | 35 of 41, since the noise filter 27 | 0 of 118 |
| n not hidden (ikhfāʾ) | 57 of 94, since the noise filter 51 | 1 of 65 |
| Bounce left out | 45 of 53 | 0 of 101 |

### What counts as a habit

The same slip at least four times, in at least two different words, in 40 of 100 places where the rule came up, or 50 of 100 for a letter. Only the last twenty places count, so a habit goes away once it is mended.

- Professionals: no habit in 32 recordings, and none when all recordings of one person were put together. With three times instead of four, one was named.
- Phones: a habit in 2 of the 11 people who had read 15 words or more.

### Changing pace within a verse

One half of a verse was played faster and the other slower (`stretch.ts`, `pace.ts`). At first the counts were measured by the pace of the whole verse. Now a hold is only doubted when it is wrong by the pace of the whole verse **and** by the pace around it. Recite does the same. The table counts the holds that were doubted:

| Speed of the first and the second half | Studio, 673 holds: before | now | Phones: before | now |
|---|---|---|---|---|
| As recited | 20 | 20 | 65 | 63 |
| 0.8 and 1.25 | 29 | 22 | 84 | 79 |
| 1.25 and 0.8 | 85 | 60 | 87 | 74 |
| 0.72 and 1.4 | 104 | 55 | 102 | 88 |
| 1.4 and 0.72 | 172 | 122 | 123 | 112 |

Of the slips the experts had marked, Recite then notices one hum and one bounce fewer. Nobody has been recorded who changes their pace on purpose; this is recordings stretched by a computer.
