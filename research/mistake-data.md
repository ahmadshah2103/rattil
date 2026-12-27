# Recordings with marked mistakes: what else is there? (26 December 2026)

Question: are there other sets of ordinary people reciting the Quran in which somebody marked the mistakes, so that Rattil could learn more kinds of mistake from them?

## The answer

**I found nothing that is open, natural, freely licensed, marked sound by sound and clearly better than what we have.** Three sets are worth knowing about. None can simply be taken today.

1. **QDAT, the full set. The largest number of marks, but one question must be settled first.** [An open copy](https://huggingface.co/datasets/obadx/qdat) of [the original](https://www.kaggle.com/datasets/annealdahi/quran-recitation). It is the parent of qdat_bench, which we already use as a test. I counted 1,505 recordings with 1,645 marked mistakes in three rules: 655 holds (madd munfasil) not held, 289 hums (ghunnah of the doubled noon) missing, 701 ikhfa missing. That is less than it sounds: one verse, and 87, 36 and 83 people. **It is not clear whether the people erred on purpose.** [A review](https://arxiv.org/abs/2510.12858) says the set holds "intentionally erroneous recitations". [The makers of qdat_bench](https://arxiv.org/abs/2509.00094) speak of real errors. Until that is settled, our own rule says: do not use it.
2. **Al-Mutaffifin 83:1–3 from Libya. The best fit, but the marks are not out yet.** [The set](https://github.com/faraj-elahjal/quran-recitation-dataset) has about 1,500 recordings of about 320 ordinary people, "natural, not staged", and its licence allows training. A Quran teacher is marking five rules, right or wrong: the natural hold, the hold at the stop, two kinds of idgham, and heavy letters. The page says the marks will be added when complete. Today there are none. It is the Qalun reading, not Hafs, and most files I sampled have telephone-quality sound.
3. **Elbakrin. The widest choice of verses, but no marks, and only on request.** [The set](https://huggingface.co/datasets/Elbakrin/quran-recitation-contributions) has 320 recordings of 150 learners in 64 surahs (8.8 hours, numbers from its page). We would have to mark the mistakes ourselves.

**Added afterwards: the original paper of QDAT could be opened after all** ([PDF](https://www.researchgate.net/profile/Ban-Sharief/publication/350785609_QDAT_A_data_set_for_Reciting_the_Quran/links/6071a3a192851c8a7bb7afd2/QDAT-A-data-set-for-Reciting-the-Quran.pdf)). It says that the samples "were obtained from different readers", over 150 of them aged from under 15 to 70, recorded in person or sent by WhatsApp, about ten times each, and that experts marked them. **Nowhere does it say that anybody was asked to make mistakes.** Together with the count below, that 123 of 161 people have the same marks on every recording, this speaks for habits, not for acting. It is no proof: the paper does not say in so many words that the mistakes are natural. Only its authors, at the University of Mosul, can.

**The one next step I recommend: settle how the QDAT mistakes came about.** The owner would read [the original paper](https://www.researchgate.net/publication/350785609_QDAT_A_data_set_for_Reciting_the_Quran) or ask its authors: "Did the people recite as they normally do, or were some asked to make mistakes?" The answer matters twice, because **the same doubt falls on qdat_bench, which we already use.** Meanwhile, look at the Libyan page now and then.

## Quran recitation: all serious candidates

"Counted" means I counted it in the label files. "Page" means the number is the makers' own.

| Set | Size | What is marked | Who marked | Natural? | Licence and access |
|---|---|---|---|---|---|
| [QDAT, full](https://huggingface.co/datasets/obadx/qdat) | 1,505 recordings, 161 reciter numbers, one verse (5:109), about 7.8 h (counted; hours worked out from file size) | Three rules per recording, right or wrong: 655 / 289 / 701 wrong | "Experts"; no agreement figure found | **Not settled** | The copy says MIT; [the original](https://www.kaggle.com/datasets/annealdahi/quran-recitation) says "unknown". Open, 784 MB |
| [Al-Mutaffifin, Qalun](https://github.com/faraj-elahjal/quran-recitation-dataset) | 1,511 files, about 322 people (counted), three verses, about 6.8 h (from 25 files) | **Nothing yet**; five rules announced | One qualified Quran teacher (page) | Yes (page) | Own licence: use, sharing and training allowed. Open |
| [Elbakrin](https://huggingface.co/datasets/Elbakrin/quran-recitation-contributions) | 320 recordings, 150 people, 64 surahs, 8.8 h (page); 1,766 more being checked | **Nothing yet**; no text or timings either | – | Yes, learners from memory (page) | On request. Non-commercial; models must be published openly |
| [Surah al-Ikhlas, Mendeley](https://data.mendeley.com/datasets/sxtmmr6mvk/1) ([easier copy](https://huggingface.co/datasets/MuazAhmad7/Surah_Ikhlas-Labeled_Dataset)) | 1,506 recordings, 384 people, 851 with a mistake (counted) | The word, plus a written explanation | Five Quran experts (page) | Collected from the public (page) | CC BY 4.0. Open, 419 MB |
| [quran-recitation-events](https://huggingface.co/datasets/nurlingo/quran-recitation-events) | 200 recordings from 12 accounts, 131 of them from one; sound for 162 of them, 236 min, two people | Whole words: 173 wrong, 72 left out, 9 added (counted) | One person, from the machine transcript ([paper](https://arxiv.org/abs/2609.12085)) | Yes | CC BY 4.0. Open |
| [Quran-Lab benchmark](https://huggingface.co/datasets/Quran-Lab/quran-tajweed-benchmark) | 3,910 correct recordings, 9.2 h (page) | Recordings with mistakes exist but are kept private | – | Not checked | No-profit licence, terms to accept |

### What I checked in QDAT

- **The marks are partly noisy.** qdat_bench marked 159 of the same recordings again. The two agree on 91 % for the hum and 84 % for ikhfa. For the hold it is 86 % if up to three counts is "too short", 79 % if only two counts is. The hum is the most trustworthy.
- **People repeat themselves.** There are about nine recordings per person. 123 of 161 people have the same three marks on every one. So count people, not recordings. It also looks like habit rather than acting, but it proves nothing.
- **Teaching with it would spoil our test.** qdat_bench holds recordings by the same people. We would have to keep those people out of the teaching, or stop using qdat_bench as a test.
- I looked at the marks only and downloaded no sound.

### What I checked in the Libyan set

- 25 files, 11 to 23 seconds each, 16 on average. **22 of the 25 have 8 kHz sound**, the rest 16 kHz. At 8 kHz everything above 4 kHz is gone. Holds and hums should survive that. Sharp letters such as س and ص suffer.
- The loudness varies a lot, and a few files reach the limit of the scale.

### What al-Ikhlas would add

It comes from the same source as the 1,503 recordings we use now, so **no new voices**. New are the explanations in words. My count of the marks: qalqalah of the dal 994 (in 823 recordings, 307 people), the damma of the fa in كفوا 161, its tanwin 33, meem sakinah 33, the kasra of the lam in يلد 13, the place of the ha 11, an added hold 9, and a few rarer ones. The vowel and tanwin marks may help with kinds we do not check yet. This is small, but free and allowed.

### What the memory set would add

quran-recitation-events helps to test following somebody who recites by heart: words swapped or left out, and people correcting themselves. 210 of its 254 mistakes come with sound. It says nothing about single sounds.

## Second best: Arabic that is not Quran

These people make natural mistakes in letters, but not in tajweed. They could help only with letters that get swapped.

| Set | Size | What is marked | Who marked | Licence and access |
|---|---|---|---|---|
| [L2AraSpeech](https://ieee-dataport.org/documents/l2araspeech) | 220 learners, 60 of them marked, about 2,460 marked sentences and words (page) | **What was really said**, next to what should be | Two experts apart, a third decides | The page says CC BY, its text says non-commercial research only. Needs a login. 674 MB |
| [L2-KSU](https://huggingface.co/datasets/IWAN/L2-KSU-Dataset) ([paper](https://doi.org/10.1007/s10791-024-09489-8)) | 80 people, half of them learners, 4,086 recordings, 6.1 h, only ten sentences (page) | Each sound; 818 recordings with what was said | In a listening test on 200 recordings the listeners agreed only moderately (kappa 51 %) | CC BY-NC-ND: no commercial use, no changed versions. Terms to accept. 619 MB |
| [Egyptian children](https://data.mendeley.com/datasets/x54dg53rmr/1) ([copy I counted](https://huggingface.co/datasets/MON3EMPASHA/arabic_mispronunciation_dataset), [paper](https://arxiv.org/abs/2111.01136)) | 4,842 single words, 79 children, 100 words, 0.9 h; one file empty, 50 are repeats (counted) | Word right or wrong: 686 wrong, by 56 children (counted) | Expert listeners (paper) | The original page says CC0, but lists only 21 sample folders. The copy names no licence. Open |
| [Children Arabic Utterances](https://ieee-dataport.org/documents/children-arabic-utterances-mispronunciation-detection) | 27 children, 16 words (page) | Word right or wrong | Experts of a publishing house | CC BY, needs a login |
| [Arabic-Dataset-for-CAPT](https://github.com/bhalima/Arabic-Dataset-for-CAPT) | 9 pupils, 16 phrases (page) | Right and wrong; I saw no label file | Not said | No licence. Open, 6 MB |

L2AraSpeech is the best marked of these. To get it, the owner would have to make an IEEE DataPort account and ask the makers which of the two licences holds. **I would not start here:** it is ordinary speech, not recitation.

## Not usable for us

- **Wrong on purpose** (not downloaded): [QuranMB.v2](https://huggingface.co/datasets/IqraEval/QuranMB.v2); [Iqra_Extra_IS26](https://huggingface.co/datasets/IqraEval/Iqra_Extra_IS26), whose speakers were told which sounds to swap ([paper](https://arxiv.org/abs/2603.29087)); and a set of al-Fatihah with 54 planted errors, described in [this paper](https://arxiv.org/abs/2405.02675).
- **Mistakes planted in text only:** [quran-mutashabihat-lahn-bench](https://huggingface.co/datasets/ridloabelian/quran-mutashabihat-lahn-bench). The sound is professional and correct.
- **Probably wrong on purpose:** [Hijaiyah letters, Telkom](https://data.mendeley.com/datasets/r5fy2dd98g/1), 21,600 single letters, exactly half "wrong". The page does not say how the wrong half was made. I did not open the files.
- **Not public:** the sets behind several papers on tajweed mistakes ([overview](https://arxiv.org/abs/2305.06429)), [AraVoiceL2](https://arxiv.org/abs/2211.00923) and [Waddah](https://github.com/ghaidapy/waddah-ml-public).
- **No mistakes in it, despite the name:** [tajweed-dataset on Kaggle](https://www.kaggle.com/datasets/mohammad2012191/tajweed-dataset) (professionals, sorted by rule) and [Abjad-Kids](https://arxiv.org/abs/2603.20255) (letter names only).

## The sets we already know

- [RetaSy](https://huggingface.co/datasets/RetaSy/quranic_audio_dataset) and [qdat_bench](https://huggingface.co/datasets/obadx/qdat_bench) had updates in late 2026, but only to texts and licence. No new marks.
- [quran-recitation-errors](https://huggingface.co/datasets/sobolev210/quran-recitation-errors) has a sister set ending in "-test". Its label file is the same, byte for byte.

## Searched without success

- **Hugging Face:** 72 search terms, 1,408 sets, 349 of them with sound. I read through that list.
- **GitHub:** 18 searches. [OpenSLR](https://www.openslr.org/resources.php): the whole list. [Figshare](https://figshare.com) and [DataCite](https://commons.datacite.org), which lists Zenodo, Mendeley and Dataverse sets: 20 terms.
- **Web and papers:** in English, Arabic, Indonesian, Malay, Turkish and Persian. For Urdu I searched only in English. Malay turned up [a study of students' tajweed mistakes](https://ojie.um.edu.my/article/download/5255/3051/) made from recordings; I saw no sign that the recordings are public.

## What I could not check

- **Search pages that did not answer or refused:** Zenodo, Harvard Dataverse, OSF and Kaggle. I reached them only through DataCite and web search, so a small set there may have escaped me. The LDC catalogue was down.
- **Sets behind a login, terms or a request:** Elbakrin, L2AraSpeech, L2-KSU, Children Arabic Utterances, Quran-Lab. I accepted nothing, so those numbers are the makers' own.
- **Whether the marks are right.** I compared QDAT with qdat_bench on paper, but listened to nothing.
