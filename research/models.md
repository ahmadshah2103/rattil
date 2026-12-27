# Which other models are there? (25 December 2026)

> Studio recordings in this note are from EveryAyah unless it says otherwise. They are no longer used to teach or measure anything, see [professionals.md](professionals.md) for the figures that count today.

390 public listening models for the Quran on Hugging Face were listed, the descriptions of about 30 read, and two measured on the same recordings as ours. Nothing in the app has changed.

## Most are copies or do not fit

- **Copies of our model, byte for byte:** tryzahid/rawaan-tajweed-v2, 4msar/tilawah-models, AiArtifisens/michkat-tajweed-v1.
- **Whisper models:** by far the most. They write words and take 30 s of sound at a time, so they cannot follow a voice live. (See below for one that was measured.)
- **Too large for the app:** uabbas79/quran-phoneme-w2v-bert v4.6 (MIT, one to three parts of 2.4 GB). Its makers' test on real mistakes: the mistaken word, and only that, named in 61 % (studio) and 59 % (simulated phone), with 5 and 12 % of the correct recitations flagged. Useful as a teacher.
- **About 120 MB:** obadx/muaalem-fastconformer-base-v1 (its own licence, QML 1.0, with conditions beyond Apache 2.0), mahmud71/muaalem-streaming and sysofwan/hifzguide-muaalem-mini (AGPL 3.0).

## Measured

| | Ours | Salam Hafs | Tilawa v6 |
|---|---|---|---|
| Built on | tarteel whisper-base, taught by muaalem | ours | its own |
| Licence | Apache 2.0 | CC BY-NC 4.0 | MIT |
| Size | 23 MB | 23 MB | 26 + 14 MB |
| Planted wrong letters found, 0.5 % of right ones doubted | 42 % | 78 % | 89 % |
| Planted wrong vowels found, the same | 89 % | 96 % | 96 % |
| Recordings marked wrong by people: how well they are told apart (0.5 = guessing) | 0.70 | 0.73 | 0.68 |
| By heart, live: false alarms in 1,365 words | 13 | 27 | see below |
| Short hums noticed, 41 | 35 | 33 | cannot |
| Bounces left out noticed | 45 of 53 | 46 of 52 | cannot |
| 4 counts held for 2 noticed, 39 | 36 | 36 | cannot |

- Phone recordings: RetaSy, 359 correct and 415 marked wrong. Holds, hums and bounces: qdat_bench, 159 recordings.
- With the app's present limits Salam doubts 14 of 7,638 right sounds, ours 132 of 7,588. It then finds fewer of the planted ones (62 instead of 76 % of the letters), so it needs limits of its own.
- The advantage of Salam on recordings judged by people is small: +0.003 to +0.054 (95 %).
- The same model as ours with 8 instead of 7 bits gives the same results as ours: the gain comes from the further training.
- Salam and ours were both trained with RetaSy, Tilawa was not. Salam kept surahs 1 and 78 to 114 out, which are 781 of the 802 recordings here, but it may know the voices. Ours may have heard some of the recordings.
- Two models that must agree are no better than Salam alone (0.72). Adding up their doubts is better, see "A model that writes text, asked to decide".

## Mistakes named by people

sobolev210/quran-recitation-errors (MIT): 427 recordings in Hafs could be used, 45 with a named wrong word. Of 38 words marked for a letter or vowel, ours notices 6 and Salam 5. Most marks seem to be about how a letter is formed (ح, ض, heavy and light), which models that write down sounds cannot tell. It is not known who made the marks.

## Training on top of ours

Salam shows that it works: same model, same size, further training. With open data only, the result could carry a free licence:

- obadx/muaalem-annotated-v3 (MIT, professionals), greentechapps/user_recited_verses_full (CC BY 4.0, 23 h of app users), RetaSy (CC BY 4.0, learners), azizbekphd/ikhlas_recitations (MIT, learners with marked mistakes), tarteel-ai/tlog (CC BY 4.0, app users).
- Tilawa's full weights and training scripts are open too (MIT): https://github.com/yazinsai/tilawa/releases/tag/models-v6-checkpoints
- It needs a graphics card. Recordings used for testing must stay out of it.

## Both ears together: ours and Tilawa

The app's own listening code ran live over 365 correct phone recordings (66 people) and 312 studio recordings (Alafasy, Husary). Tilawa's stream model listened at the same time and was only allowed to use what it would have heard by that moment. For the mistakes, one place in the text was changed, so that the recording no longer fits it.

- **Agreeing:** an alarm of ours is shown only when Tilawa, too, hears something other than the text (gap over 12 between its best free reading and the text). No extra wait.
- **Letters by heart (new):** a word is doubted when both ears doubt the same sound, or the one beside it, and the two doubts add up to more than a limit. The doubt comes about 0.8 s after the word.

Limits set on half of the people and used on the other half, six splits, phone recordings:

| By heart | Ours, as in the app | Ours + agreeing | Ours + agreeing + letters |
|---|---|---|---|
| False alarms in 1,365 words | 13 | 6 | 12 |
| Left-out word noticed, 206 | 193 | 192 | 192 |
| Other word noticed, 206 | 157 | 157 | 173 |
| Added word noticed, 206 | 107 | 104 | 140 |
| Wrong letter noticed (ya/ta at the beginning), 37 | 4 | 4 | 25 |
| Wrong last vowel noticed, 139 | 8 | 8 | 86 |

- The last column was counted from the doubts, not in the app. The app says nothing about the first words until it is sure of the place, so it would show some 10 to 20 fewer of the other and added words.
- Watching the letters with our model alone gives 20 false alarms, 13 of 37 letters and 26 of 139 vowels.
- Studio recordings, with the limits of the phone recordings: 1 false alarm in 1,333 words (ours alone 0), 60 of 60 letters, 165 of 166 vowels (ours alone 6 and 2).
- The last sound before a stop is never doubted for its missing vowel.
- A word may be judged only when sounds after it were really heard. Without that rule the follower was sometimes ahead of the voice, and what had not been said yet counted as missing, in both ears at once.
- Recite's letter check, offline: only what both doubt leaves 38 instead of 132 false doubts and 23 instead of 79 of 359 recordings, with the same planted letters and nearly the same vowels found. It does not tell real learners' recordings apart better (0.714 against 0.702, −0.026 to +0.046). Tilawa also takes back many ط→ت and ض→ت, which are common real mistakes.
- Price: 26 MB more to load, about 55 MB more memory, 13 ms of one core for each 0.32 s here, natively. Not measured in a browser.
- Tilawa's output for long recitations over many verses has not been tried.

## All combinations, side by side (26 December 2026)

The two live tests above and in [heart.md](heart.md#a-second-model-checks-each-letter-26-december-2026) used the same 365 phone recordings with the same planted mistakes, so what Tilawa and the decision model said can be joined word by word (`scripts/pair/three.py`, 1,159 runs, all alike). Limits for at most 12 false alarms in 1,000 words, set on half of the people and used on the other half, six splits:

| | Noticed, 794 | Left out, 206 | Other word, 206 | Word too many, 206 | t for y, 37 | Last vowel, 139 | False alarms, 1,365 words |
|---|---|---|---|---|---|---|---|
| Listening model alone | 469 | 193 | 157 | 107 | 4 | 8 | 13 |
| … + Tilawa | **627** | 192 | 174 | 143 | 28 | 89 | **13** |
| … + decision model (2.6 MB) | 595 | 194 | 176 | 126 | 31 | 69 | 20 |
| … + both, a letter only when both doubt it | 624 | 192 | 174 | 131 | 33 | 95 | 17 |
| … + both, Tilawa only confirms the first alarms | 612 | 193 | 178 | 128 | 33 | 80 | 15 |
| *The app: decision model, limit 7 and 8* | *629* | *194* | *179* | *132* | *35* | *89* | *19* |

- With one limit for everybody Tilawa is ahead of the decision model by 5 points of all mistakes (95 % range 3 to 9), at the same number of false alarms.
- All three are no better than the listening model with Tilawa: 1 point less (−4 to 0). What the decision model adds in letters it loses in added words.
- Tilawa costs 26 MB more to load and about 55 MB more memory, the decision model 2.8 MB. So the small one stays the default. Tilawa would be worth it as an optional download.
- Counted from the doubts, not in the app, which says nothing until it is sure of the place. Planted mistakes only. The limit of the app was chosen on these same people.

## Models that write text, measured

Phone recordings again. For the second line one word was cut out of 107 correct recordings, as if the reciter had left it out.

| | Size | Licence | Right words written wrongly, 481 (vowels and spaces aside) | Missing word written anyway, 107 | Recordings marked wrong by people told apart |
|---|---|---|---|---|---|
| mrmuminov/quran-fastconformer-ctc-ar | 174 MB (8 bits) | CC BY 4.0 | 54 | 1 | 0.67 |
| zaidm124/quran-s2t-v3 | 967 MB | Apache 2.0 | 156 | 2 | 0.71 |
| m-shalll/whisper-small-quran | 967 MB | Apache 2.0 | 142 | 4 | 0.67 |
| jodijhouranda/ayata-whisper-quran-v2 | 290 MB, 60 MB (5 bits) | Apache 2.0 | 231 | 3 | 0.62 |

The last column: the same 118 correct and 112 wrong recordings for all; 0.5 = guessing, ours 0.71. Ours, live by heart, names the missing word in 97 of the 107 and raises no other alarm.

- The 107 recordings were chosen by ours (the words around the gap had to be heard firmly), which favours ours a little.
- These models hardly ever fill in what is missing. Their trouble is the other way round: they were mostly taught with professionals and write many right words of ordinary people wrongly. Ayata's description does not say what it was taught with.
- The FastConformer takes 0.06 s of one core for each second of sound here, the large Whisper ones about 0.5 s of two cores.
- m-shalll/whisper-large-v3-turbo-quran (3.2 GB, MIT) was not tried. Its makers say it needs 1.6 GB on a graphics card and tens of seconds for each verse without one.

## A model that writes text, asked to decide

The FastConformer need not write. Underneath it gives a score to each of its 62 signs, 25 times a second. So it can be asked, letter by letter: which fits the sound better, the verse as it is or the verse with this letter changed? This is how our own model is used already. No training is needed.

| Planted mistakes found, 0.5 % of right sounds doubted | Letters | Vowels |
|---|---|---|
| Ours | 42 % | 89 % |
| FastConformer, asked | 71 % | 92 % |
| Tilawa | 89 % | 96 % |

(The FastConformer was asked about the letters as they are spelled, the others about sounds; the letters are not exactly the same.)

Recordings judged by people, 359 correct and 412 marked wrong; pairs by the sum of their ranks:

| | Told apart (0.5 = guessing) | Against ours alone (95 %) | Wrong ones found, 5 % of correct ones doubted |
|---|---|---|---|
| Ours | 0.70 | | 17 % |
| Tilawa | 0.68 | −0.06 to +0.02 | 16 % |
| FastConformer, asked | 0.73 | −0.01 to +0.08 | 16 % |
| Ours + Tilawa | 0.73 | +0.00 to +0.05 | 27 % |
| Ours + FastConformer, asked | **0.75** | +0.03 to +0.08 | 30 % |
| All three | 0.76 | +0.03 to +0.08 | 30 % |

- Only changed letters count for it. With left-out letters it becomes worse (0.70), because it often leaves out silent ones itself. This choice was made on the same recordings; without it the pair with ours reaches 0.74 (+0.02 to +0.06).
- Seven times the size of ours, and it takes the whole verse at once. So: a check after the verse on a computer, as an optional download, or a teacher for our own small model. The licence allows both, with credit to its maker and to NVIDIA.

## A decision model on top

The idea: models such as Jev or Gemini Decision 2 do not write, they choose between given answers and say how sure they are.

- **From text:** they cannot hear. What should be said is known exactly already, 77,433 words, and a model that knows the text well is drawn towards it.
- **Gemini Decision 2** takes sound too, but only as Google's service: recordings would leave the device.
- **Tried:** a decision model of 2,705 numbers (11 KB) that gets the numbers of both ears about a word and says how likely a mistake is. Taught with half of the people, tested on the other half, at 10 false doubts in 1,365 words:

| | Wrong letter, 37 | Wrong vowel, 139 | Other word, 206 |
|---|---|---|---|
| Rule by hand, both ears | 81 % | 65 % | 54 % |
| Decision model, both ears | 77 % | 70 % | 56 % |
| The same, never shown a wrong vowel | 72 % | 21 % | 55 % |
| The same, never shown a wrong letter | 6 % | 71 % | 56 % |

- uabbas79/quran-phoneme-w2v-bert v4.6 has such a part: a logistic model with 10 inputs that decides which word a doubt belongs to.
- It learns the kinds of mistakes it is shown, and hardly any others. With planted mistakes it would learn how they were planted. It becomes worth it once there are many real mistakes, marked by teachers.

## How large, and how many recordings? (26 December 2026)

An earlier test here (678 planted mistakes, only the numbers of the two ears) said that size does not matter. It had far too few examples to say so and is replaced by this study.

**The model.** It hears: for every sound of the verse it gets the inner layer of our listening model around that place (0.32 s and its middle), looks at ten places on either side, and decides which of 43 sounds was said, or that nothing was. It is not told what is written. Our listening model (23 MB) stays as it is; the decision model comes on top.

**The recordings.** 23,514 recordings, 66 hours, 1.26 million decisions: app users 23 h ([user_recited_verses_full](https://huggingface.co/datasets/greentechapps/user_recited_verses_full), CC BY 4.0), professionals 41 h ([muaalem-annotated-v3](https://huggingface.co/datasets/obadx/muaalem-annotated-v3), MIT; more than half made to sound like a phone in a room), RetaSy phone recordings 2.4 h. Tested on 90 other people from RetaSy: 1,264 planted wrong letters and 954 planted wrong vowels against 4,301 right letters.

![Left: planted wrong letters found by size and hours. Right: real missing qalqalah found by the number of people whose mistakes were taught.](decision-sizes.svg)

Planted wrong letters found while 0.5 % of right ones are doubted (vowels in brackets):

| Size at 8 bits | 1 hour | 4 hours | 16 hours | 66 hours |
|---|---|---|---|---|
| 0.01 MB | 7 (82) | 22 (71) | 32 (79) | 41 (84) |
| 0.3 MB | 43 (87) | 48 (92) | 71 (96) | 87 (97) |
| 2.6 MB | 56 (92) | 44 (90) | 72 (96) | 92 (99), longer 91 (98) |
| 10 MB | 52 (84) | 56 (90) | 75 (95) | 87 (98) |
| 26 MB | 52 (90) | 63 (93) | 80 (96) | 89 (98), longer 94 (98) |

For comparison on the same places: our app's own check 42 (89), Tilawa 89 (96).

- **Data matters more than size.** From 1 to 66 hours the 0.3 MB model goes from 43 to 87 %; from 0.3 to 26 MB at 66 hours it is 87 to 94 %. Nothing has flattened at 66 hours; only the 0.01 MB model is too small.
- **Size.** Averaged over three limits, 26 MB is ahead of 0.3 MB by 8 points (95 % range 3 to 12) and of 2.6 MB by 3 to 4 (1 to 7 against the normal run, −1 to 5 against the longer one). At 66 hours it fits what it was taught with much better than new recordings (0.057 against 0.080), so it would use more recordings.
- **It is mostly hearing.** With the sound and two on either side hidden, 0.3 MB and 2.6 MB find 4 and 5 % of the planted letters at the same limit.
- **False doubts** on three professionals who were not taught: at most 0.13 % of letters, 0.02 % of vowels.
- **Cost** on one core of the server, for each sound: 0.04 ms (0.3 MB), 0.11 ms (2.6 MB), 0.7 ms (26 MB).

**Real mistakes are another matter.** Planted mistakes are right recordings with a changed text. On real ones the picture is different:

- Learners' recordings judged by people: told apart 0.69 to 0.71 whatever the size or the hours; our own check has 0.70. The judgements are noisy ([agreement between judges 0.63](https://arxiv.org/abs/2405.02675)) and do not say what was wrong.
- 1,503 recordings of surah al-Ikhlas by 384 people with every sound marked as it was really said ([ikhlas_recitations](https://huggingface.co/datasets/azizbekphd/ikhlas_recitations), MIT). The final qalqalah is missing 991 times. More hours of ordinary recitation do not help there: at 5 % false doubts the models find 21 to 27 %, our own check 28 %.

Then a short second lesson with the marked mistakes of 12, 48 or 192 people, tested on the other half of the people (mean of both halves), missing qalqalah found at 5 % false doubts:

| Size | None | 12 people | 48 people | 192 people |
|---|---|---|---|---|
| 0.01 MB | 25 | 38 | 34 | 38 |
| 0.3 MB | 21 | 34 | 41 | 44 |
| 2.6 MB | 23 | 33 | 47 | 54 |
| 10 MB | 27 | 41 | 56 | 62 |
| 26 MB | 26 | | | 59 |

- For the qalqalah, about 40 marked mistakes already do more than 65 more hours of ordinary recitation. With them size pays up to 10 MB; 26 MB is no better. More people still help.
- It carries over to other verses: taught with verses 1 and 2 only, 2.6 MB finds 25 → 50 % and 19 → 37 % in verses 3 and 4 (our own check 19 and 21 %).
- It does not spoil the rest: planted letters 91 % after it, against 92 %.
- The vowel left out in "kufuwan" (148 times) did not get better from it: 42 to 50 % before, 32 to 43 % after (0.3 MB and larger). 5 % false doubts is also far too many for the app, which allows about 0.5 %.

**What follows.** The gains are in recordings with marked mistakes, of many kinds and verses. 2.6 MB is the sensible size for what there is now, 10 MB once there are thousands of marked mistakes; so far nothing here asks for 26 MB. One surah and three kinds of mistake are too narrow to promise anything for the whole Quran.

**In the app.** The 2.6 MB model after the longer run checks every word in By heart, without the lesson about marked mistakes. Live, with the app's own rules, it raises the wrong last vowels noticed from 8 to 89 of 139 and the wrong letters from 4 to 31 of 37, for 16 false alarms in 1,365 words instead of 13 ([heart.md](heart.md#a-second-model-checks-each-letter-26-december-2026)).

Scripts: `scripts/decide/` (`feat.py`, `pack.py`, `train.py`, `judge.py`, `real.py`, `tune.py`, `guess.py`, `ci.py`).

## A large model as teacher? (26 December 2026)

The question: can [uabbas79/quran-phoneme-w2v-bert](https://huggingface.co/uabbas79/quran-phoneme-w2v-bert) label recordings for our 2.6 MB decision model? First it has to be clearly better than that model on recordings judged by people or on real mistakes. **It is not, so it did not become the teacher.**

**What it is.**

| | |
|---|---|
| Licence | MIT |
| Size | 606 million numbers, 2.4 GB, and two heads of 25 MB each. The maker's full checker uses three such parts; only the first was tested. |
| On this machine | 2.4 GB on the disk, 1 to 3 GB of memory, 20 s of sound for each second with four processes |
| Sounds | The same 43 signs in the same order as ours: nothing is left without a counterpart. Only its two heads never write the bounce and a few rare signs. One answer every 40 ms, ours every 20 ms. |
| Taught with | [muaalem-annotated-v3](https://huggingface.co/datasets/obadx/muaalem-annotated-v3) (professionals), [tlog](https://huggingface.co/datasets/tarteel-ai/tlog) (84.5 h of app users), [quran-audio](https://huggingface.co/datasets/fawazahmed0/quran-audio) (545 h) |
| Overlap with our tests | Main part: none named. Its head for the qalqalah learned from al-Ikhlas by 384 learners, very probably the same recordings that we test with, so that head does not count there. |

Its published figures for real mistakes rest on QuranMB, where 18 people [mispronounced on purpose](https://arxiv.org/abs/2506.07722). Such recordings are not used here.

**Planted mistakes, and recordings judged by people.** Same places and same share of false doubts for all. Letters and vowels: found while 0.1 / 0.25 / 0.5 / 1 % of right ones are doubted. By people: 775 recordings, 416 of them marked wrong, told apart (0.5 is guessing).

| | Planted letters | Planted vowels | By people |
|---|---|---|---|
| Our listening model | 18 33 42 66 | 70 88 89 94 | 0.703 |
| **Decision model, 2.6 MB** | **76 84 91 96** | 83 92 98 99 | 0.702 |
| Tilawa | 19 70 89 96 | 87 92 96 98 | 0.683 |
| Teacher | 12 52 83 94 | 69 93 98 100 | 0.703 |
| Its vowel head | 12 24 64 90 | 82 92 97 99 | 0.718 |
| Its mistake head | 4 17 42 84 | 71 79 92 98 | 0.717 |

Against the decision model the teacher is between 0.038 worse and 0.046 better by people (95 % range), its heads between 0.021 worse and 0.058 better: no difference that can be seen. Read the maker's way, sound by sound over the whole verse, it is worse (0.633).

**Real mistakes,** marked sound by sound in surah al-Ikhlas (384 learners). Found while 5 / 10 % of right ones are doubted:

| | Missing qalqalah, 991 | Vowel left out in "kufuwan", 148 | Other vowel, 12 |
|---|---|---|---|
| Our listening model | 26 54 | 32 46 | 92 92 |
| Decision model in the app | 22 36 | 18 68 | 92 100 |
| The same kind of model from another run | 23 38 | 41 62 | |
| Teacher | 24 46 | 55 73 | 83 92 |

Tilawa was not run on these recordings.

- **The rule** was written down before any result ([RULE.txt](scripts/teach/RULE.txt)). By its letter the teacher passed at one point: 55 against 18 % of the left-out vowels, 95 % range of the lead +3 to +53.
- **That lead does not hold.** Five more of our models, taught the same way, find 26 to 43 % there; against the one of the same size the lead is −4 to +40. So it was mostly bad luck of the one model in the app, in one word of one surah. That is not "clearly better".
- **Does it lean towards what is expected?** For the qalqalah yes: where people marked it as missing, it writes it in 97 % of the cases (where it was said, 99 %). As a teacher it would teach just that. Our listening model writes it in 6 and 77 %. For the left-out vowel it does not lean: 18 and 87 %.
- **Two ears are better than one, again:** together with our listening model it tells recordings apart with 0.731 by people (+0.002 to +0.075 against the decision model). Our listening model with the decision model, which the app has already, reaches 0.720 (+0.007 to +0.045).

**Not done.** The second step (three versions of the decision model: today's labels, all of the teacher's, only those that Tilawa agrees with) was prepared and stopped before any label was made.

**What follows.** A model that is some 900 times as large on the disk and heard over 600 hours hears the mistakes of real learners no better than ours. It learned from recitations labelled with the text, as ours did. What is missing is recordings in which people marked what was really said.

Scripts: `scripts/teach/` (`listen.py`, `ctc.py`, `compare.py`, `fair.py`, `marked.py`, `rates.py`, `sisters.py`).

## Training on a Mac

One training step of our model (20.6 million numbers), measured here on 4 cores without a graphics card: 8 clips of 6 s take 1.0 s and 1.6 GB of memory, 8 clips of 10 s 2.1 GB. That is about 50 s of sound for each second.

- Memory: fits a Mac with 8 GB.
- Apple's graphics chip: PyTorch 2.15 and later has the CTC loss for it, forwards and backwards. Before that it was missing.
- Speed: a published test (bert-base, 16 texts of 128 words, 100 steps) takes 321 s here, 149 s on the processor of an M1 Max and 63 s on its graphics chip. A plain M1 has half the fast cores and a quarter of the graphics cores, so it should be about as fast as the machine here: some 35 minutes for one pass over 29 h of sound, a night for ten. An estimate, not measured on a Mac.
- Enough for further training with the 23 h of app users and the 6 h of RetaSy, not for the 126 GB of professionals.
