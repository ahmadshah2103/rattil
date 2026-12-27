# Listening model: what was measured and what changed (24 December 2026)

> Professionals in this note are from EveryAyah unless it says otherwise. They are no longer used to teach or measure anything, see [professionals.md](professionals.md) for the figures that count today.

Everything under "In the app" is built in. The scripts in `scripts/` are copied as they were: their paths point to a temporary folder and need adjusting, and the recordings are not included.

## In the app

**A better check of each letter** (`src/lib/engine/weigh.ts`). It asks how likely the whole breath is with the expected sound, and with every other sound in its place, over all possible timings ([segmentation-free goodness of pronunciation](https://arxiv.org/abs/2507.16838)). The limits were chosen on one half of the recordings and checked on the other half and on recordings that had not been used.

**Following the words** (`track.ts`). One word that is read differently no longer sends the reader back to a similar word some verses earlier. A 20-verse recitation that used to lose four words is now followed without a mistake.

**Live listening** (`live.ts`). It listens to the last 2.4 seconds instead of 6 while the voice goes on, and hears each stretch once more in one go as soon as there is a pause. So nothing is left to compute at the end.

**Telling voice from silence.** The old rule took long soft holds for silence, and could end a recitation in the middle of one. The new one did not in any of 804 recordings.

**Memory.** Following an hour of reciting took 1,130 MB, and now takes 5 MB, with the same result.

| | Before | Now |
|---|---|---|
| Phone recordings marked as correct (365): no word or letter doubted | 47 % | 75 % |
| … with a letter doubted | 164 | 82 |
| … words not found, of 1,365 | 77 | 39 |
| … words called a different word | 20 | 2 |
| … taken for something else altogether | 3.6 % | 1.4 % |
| Another verse recited, and still taken for this one | 5.5 % | 6.1 % |
| Learners (QDAT, 159): words not found, of 1,272 | 7 | 3 |
| … missing bounce noticed, of 58 | 41 | 48 |
| Verdict after the voice ends, studio, median | 1.3 to 1.5 s | 0.7 to 0.8 s |
| … learners | 1.8 s | 0.8 s |
| … on a computer four times slower | 3.2 s | 1.7 s |
| Recitations of learners that end by themselves | 12 of 20 | 19 of 20 |
| A word lights up after it begins, studio, median | 0.34 s | 0.28 s |
| Share of the time the model is busy while listening | 0.67 to 0.87 | 0.52 to 0.55 |

Professionals never used before (1,285 verses, 5,225 words): no word wrongly marked, a letter doubted in 23 verses. All 142 holds that count as off there are by one reciter, who hums for about 1.4 counts where the rule asks for 2.

The times are from a simulation of the whole path with the speed measured in the browser (`scripts/whole.ts`). In Chromium itself it was 0.8 and 0.7 s after the voice ended, in two recitations.

## Less accurate on a phone (26 December 2026)

Somebody found the Android app fast, but less accurate than the same version on a Mac. What was tried, with 98 verses recited by al-Ḥuṣarī (surahs 99 to 114), each heard as on the Recite page:

| What was changed | Judged as all right, of 98 correct verses |
|---|---|
| Nothing | 97 |
| Echo of a room | 97 |
| A phone's microphone, two kinds of loudness control | 98 and 97 |
| Pieces of sound lost: 2 × 10 ms, 5 × 10 ms, 3 × 40 ms a second | 98, 97 and 94 |

- **The processor is not the reason.** On emulated Cortex-A53 and A76 processors the model gave the same best sound as on a PC in all of 1,600 moments.
- **The cause was not reproduced.** What is left is what a phone does with the sound before an app gets it, above all noise suppression, which takes away soft consonants, and longer losses while the device is busy.
- **What was changed:** the Android app now records by itself (`Microphone.kt`), from the source meant for speech recognition. For that one, Android requires that noise reduction and automatic gain are off by default ([Android 16 CDD, 5.4.2](https://source.android.com/docs/compatibility/16/android-16-cdd)). The web view uses the ordinary microphone, without such a promise. It also asks for a buffer of a second, so that a busy phone loses nothing.
- **Not proved yet.** It takes the same person reciting the same verse on both devices.

## Weights with 7 bits

The model's own small file has 8-bit weights. On processors without VNNI (Intel's before Ice Lake, AMD's before Zen 4), a common way of multiplying such numbers overflows. One runtime for native programs (rten) then heard only nonsense. With 7 bits it cannot overflow. So the weights were rounded once more from the full model (`scripts/model/seven.py`, one scale per channel), and the web page and the native programs share that file.

| | 8 bits | 7 bits |
|---|---|---|
| Professionals never used before, 1,285 verses: words wrongly marked | 0 | 0 |
| … verses with a letter doubted | 23 | 26 |
| Correct phone recordings, 365: words not recognised, of 1,365 | 41 | 48 |
| … recordings with a letter doubted | 82 | 77 |
| Wrong phone recordings, 437: with an objection | 196 | 193 |
| Learners: hums too short noticed, of 41 | 34 | 34 |
| … missing bounce noticed, of 58 | 48 | 49 |
| Verse found from 5 seconds, of 248 | 238 | 238 |
| 6.8 s of sound in the browser, 1 thread | 562 ms | 559 ms |

The differences are small and go in both directions.

## What did not help

- **A larger model.** The small one (8-bit weights, 23 MB) and the full one (83 MB) give practically the same verdicts.
- **Listening a second time** before a letter is doubted: no gain with the new check, so it is gone.
- **Limits that depend on the quality of the recording.**
- **Slowing the sound down** before listening: only the fastest fifth of the recordings gains, 20.6 to 19.5 % wrong sounds.
- **Hidden n (ikhfāʾ).** In about half of the cases the experts marked as missing, the model itself hears a hidden n.

## Where it still fails

- Fast speech. In the slower 40 % of the phone recordings 0.5 % of the words are not found, in the fastest fifth 7 %. Loudness and noise matter much less.
- 5 of 365 correct phone recordings are not recognised at all: the model hears them garbled.
- A word that was added is only noticed if it is long enough to be five clear sounds.

## Not tested

Other browsers than Chromium, real phones, and a person at a microphone. Noise was only simulated.

## Speed in the browser

4 cores, 2.1 GHz: 6 s of sound take 548 ms with 1 thread, 282 ms with 2, 151 ms with 4. The app uses half of the cores.

## Sources and licences

- Model: https://huggingface.co/Hisnlabs/tajweed-v2 (Apache-2.0)
- Learners: https://huggingface.co/datasets/RetaSy/quranic_audio_dataset (CC BY 4.0), part of the model's training data; https://huggingface.co/datasets/obadx/qdat_bench (Apache-2.0)
- Other models, and training on top of ours: [models.md](models.md)
- Not usable here: https://huggingface.co/Quran-Lab/tajweedformer-v4 (only through its own SDK, may not be bundled)
