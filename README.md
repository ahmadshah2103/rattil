# Rattil

A free tajweed coach. You recite, it listens, and it names one thing to polish. Everything runs on your own computer, and your voice never leaves it.

- **Recite:** letters that are held or hummed carry a pill with their counts, and the counts fill while you hold the sound.
- **Mushaf:** the pages of the Madinah mushaf, in the newest print (1441H) or the old one (1405H), which you take at a corner and turn like paper, with a finger, the mouse or the trackpad. On a phone a tap hides everything else, and on a computer the reading view does. With the rules in colour, 12 recitations, three translations, and the meaning of every word. From a word you go on to its root, the other words of that root, and every place of them, one after another in the mushaf itself.
- **Learn tajweed:** reading the letters, 17 lessons on the rules, with their Arabic names, and a map of the mouth.
- **Learn Arabic**, to understand the Quran: 114 passages and 33 rules, beginning with the words of the prayer. Meaning first, the system first, or both in turn. You write or say what a word means, or choose it, and words come back shortly before they are forgotten. At the end of a passage only the meanings are left, and you say the verse. The mushaf can then show the meaning of only the words you have not learned. [Why the course is built this way](research/arabic.md)
- **Library:** ten books of hadith in Arabic and English with the verdicts of the scholars, the Muwaṭṭaʾ of Mālik in Arabic, 2,328 hadiths with their explanation, and six books of tafsir, one of them in English.
- **Hide words**, in the mushaf and in Recite, covers the words, and they appear as you recite them. In the mushaf a wrong or forgotten word buzzes, rings and turns red, and so does a word with a wrong letter or ending, when the app is sure of it. With **Check tajweed too** in the mushaf's settings it also listens for tajweed, without interrupting you, and afterwards names only what keeps coming back. In Recite you hear about your tajweed after each verse.
- **Recite along:** the microphone in the mushaf listens while you read, and marks nothing. The page turns by itself. How it went, and the recording, are there when you want them.
- **Memorize** plans what to go over today, shows what you know, how often you went over it, and the words you forget or mix up. Only what you recite from memory before you have read or heard it that day counts. Verses come back at growing distances, and a map shows how far each of the 604 pages is.
- **Khatmah:** as many as you like side by side, each with its own bookmark and goal. The bookmark goes on by itself when you have read a page and turn it.
- **Find a verse** looks for a few words you recite.
- **Today** and **Progress** bring back what needs practice.
- **Your recordings** of a verse are in its card in the mushaf, in the listening card of Recite, and all together under Progress. You can hear them, cut them shorter and delete them.
- **Your data:** a journal on your device notes what you recite, repeat, miss and answer, each with its place. Under Progress you can read it, by day, with the words that keep going wrong. In Settings you can switch it off, save a copy of everything, or delete it. If you want, more of your recordings are kept, for [training better models](research/data.md). They stay on your device until you save them.

## Get it

From [the website](https://ahmadshah2103.github.io/rattil/): in the browser, or as an app for Mac, Linux and Android. If a Mac says “Not Opened”, [three steps](https://ahmadshah2103.github.io/rattil/help.html#mac) help.

## Start it from the source

You need [Node](https://nodejs.org) 22.12 or newer (20.19 also works).

```bash
git clone https://github.com/ahmadshah2103/rattil.git
```

```bash
cd rattil
```

```bash
npm install
```

```bash
npm run build
```

```bash
npm start
```

Then open <http://localhost:4173> and allow the microphone. Later, `npm start` is enough. In Chrome or Edge you can install it from the address bar.

It was tested on Linux in Chromium, which is what Chrome and Edge are made of, in Firefox, and in WebKit, the engine of Safari. Safari itself has not been tried.

## As an app of its own

With [Tauri](https://tauri.app), the same page becomes a small program for Linux, Windows, Mac and Android. It uses the web view your system already has, and the speech model runs in Rust:

| On the same computer | In Chromium | As an app |
|---|---|---|
| Hearing 6.8 seconds of sound, with two threads | 260 ms | 50 ms |
| Memory with the model loaded | 400 to 570 MB | about 300 MB |

This computer has a processor with AVX-512. Without it, expect a smaller difference.

Build it on the system it is for, with [Rust](https://rustup.rs) and [what Tauri needs there](https://v2.tauri.app/start/prerequisites/). If something is missing, this says what:

```bash
npm run app:build
```

The packages are then in `src-tauri/target/release/bundle/`, on a Mac the app itself: `macos/Rattil.app`. GitHub can build them for every system: see [Publishing the apps](CONTRIBUTING.md#publishing-the-apps).

### Updates

The app looks for a newer version a few times a day, and shows **Update** above the settings. One press does the rest, and the app opens again on the same page. Settings, **Updates**, says what is new, and can switch the looking off.

| How you got the app | What **Update** does |
|---|---|
| Built with `npm run app:build` on a Mac or on Linux | Gets the newest source, builds it in the background, tries it out, and puts it in place. The folder with the source has to stay where it is |
| Downloaded, for Linux, Windows or Mac | Loads the next release, and checks its signature |
| Android | Loads the new version and hands it to the phone, which asks the first time. Rattil closes for this; open it again then |
| In a browser | Nothing to do: the newest version is there when the page opens |

Until the new version is built and has shown that it works, the old one stays as it is. If you changed something in the source yourself, it is left alone, and the app says so.

What you have done in the app stays. When a new version keeps something in another way, it brings the old data into that form when it starts, all of it or nothing (`src/lib/steps.ts`), and puts a copy aside first: Settings, **Your progress**, **Before an update**.

## The models, and what they need

What hears your recitation is one speech model, [tajweed-v2](https://huggingface.co/Hisnlabs/tajweed-v2) (24 MB), on the processor. With it loaded, the whole browser took 400 to 570 MB of memory in tests, and up to 690 MB while reciting. After five minutes without reciting it is let go. When you recite from memory, a second one (3 MB), made for Rattil, decides from what the first one hears whether each letter and ending was right ([how it was taught](research/models.md)).

A third, small one (5 MB) hears English, for the meanings you say in the Arabic course. It is loaded when you first press that microphone.

The voices of the reciters come from the internet, from everyayah.com. What you have heard is kept for a week, and a surah that you save until you delete it. **Offline** in Settings shows everything that is on the device or can be saved, with its size. The English words and the books of hadith come from Rattil's own server: the words at the start, a book when it is opened, and in the installed app all of them. Once a day Rattil asks there which of them have changed. While the sections of the mushaf are shaded, Rattil also asks GitHub once a day whether there is a later version of them. In a browser, the pages you read work offline after the first visit. The models come when they are first needed, or with **Save it all** in Settings (86 MB).

## How far to trust it

It checks the words, clear slips of a letter, and lengths. It does not judge the finer points of each letter, and it can be wrong. It does not replace a teacher.

Measured on three professional reciters ([openly licensed recordings](research/professionals.md)), on 159 learners whose mistakes were marked by experts (QDAT), and on 365 phone recordings that listeners had marked as correct (RetaSy):

| | |
|---|---|
| Professional reciters, 7,577 words | one word wrongly marked, and a letter wrongly doubted in 20 of 1,706 verses |
| Phone recordings marked as correct, 1,365 words | 53 words not recognised, and a letter doubted in 71 of the 365 recordings |
| Learners who held 2 counts instead of 4 | 35 of 39 noticed, 1 of 103 correct ones flagged |
| Learners who hummed too short | 25 of 40 noticed, 0 of 118 correct ones flagged |
| Learners who hid the n badly (ikhfāʾ) | 50 of 93 noticed, 0 of 65 correct ones flagged |
| Learners who left out a bounce (qalqalah) | 47 of 54 noticed, 0 of 101 correct ones flagged |
| Finding a verse from 5 seconds of a professional | right at once in 1,060 of 1,164. Nearly all the others sound like another verse for as long |

These numbers are on the friendly side: the model learned from professional reciters like these and from phone recordings like these, and the limits for “too short” were set on the same recordings of learners. With another voice and microphone, expect a little less. Most of the words that were not recognised had been said very fast. When it is not sure, it stays silent, so some slips go unnoticed.

**With the words hidden**, the alarm comes about a second after the mistake. “Check each letter” in the mushaf's settings is on at first:

| Phone recordings, 1,365 words | With “Check each letter” | Without |
|---|---|---|
| False alarms | 20, one in 68 words | 16, one in 85 |
| A word left out | 194 of 206 noticed | 194 of 206 |
| Another word in its place | 166 of 206 noticed | 156 of 206 |
| A word too many | 115 of 206 noticed | 107 of 206 |
| One wrong letter, t for y | 29 of 37 noticed | 4 of 37 |
| A wrong last vowel | 90 of 139 noticed | 10 of 139 |

With professional reciters there were 15 false alarms in 3,790 words, one in 250, and only 1 without it.

The mistakes were made by changing the text that was expected, see [the notes](research/heart.md). Real mistakes are harder to hear than these. Nobody who forgets and corrects themselves has been measured yet.

**Tajweed while reciting from memory** is judged verse by verse, by your own pace. Single slips are only noted in the journal, because the check is sometimes wrong. A habit is named when the same slip came back at least four times, in two different words or more:

| | |
|---|---|
| Learners who held 2 counts instead of 4 | 36 of 39 noticed, 1 of 103 correct ones flagged |
| Professional reciters, 6,188 holds | 33 doubted with the lengths set that each of them uses, and no habit named in 112 surahs |

When somebody changes their pace a lot within one verse, more holds are doubted: 640 instead of 22 of 4,227 when the second half was only half as fast as the first. [The notes](research/professionals.md)

The rules follow Ḥafṣ ʿan ʿĀṣim. The lengths that differ within it can be set in Settings.

**The Arabic course** is new. No teacher of Arabic has checked its meanings and exercises yet, and nobody has measured how much somebody understands after it. [Teachers can help](CONTRIBUTING.md#you-teach).

**Meanings said in English** are heard by the small model. An answer counts when it is heard, and what is not understood is never called wrong. Measured with 7,026 pairs of a recording and a word that was asked for:

| | Right answers accepted | Wrong answers let through |
|---|---|---|
| Single words by many different speakers (Speech Commands) | 370 of 390 | 6 of 1,950 |
| Strong accents, imitated by a computer voice | 667 of 781 | 76 of 3,905 |

No real learner has tried it yet. An answer in writing is compared with the meanings of the dictionary and with words that mean the same, and whoever was right all the same can say so.

**The letters and first words** were cut out of longer recordings. Two speech recognisers were asked whether each word is the one it should be, and doubtful ones were left out. No teacher has listened to all of them yet.

## Work on it

```bash
npm install
```

```bash
npm run dev
```

`npm run build` makes `dist/`, and `npm test` then runs the tests (Node 22.18 or newer). `npm run app` starts the app of its own instead of the page in a browser.

| Folder | What is in it |
|---|---|
| `src/lib/tajweed` | reads the text: words, letters, sounds, rules, transliteration |
| `src/lib/arabic` | the Arabic course: its steps (`course.ts`), rules (`rules.ts`) and passages, the parts of a word (`word.ts`), and when a word comes back (`fsrs.ts`, `memory.ts`). `scripts/build-arabic.ts` makes its data, from the meanings in `scripts/arabic` |
| `src/lib/ear` | hears the meaning of a word in English: `reader.ts` looks for the answers that would be right, and for the words they could be mistaken for. `scripts/build-ear.py` makes its model. Whether an answer is right, said or written, decides `src/lib/arabic/told.ts` |
| `src/lib/voice.ts` | the sounds that a teacher says: letters, syllables and first words, in `public/voice`. `scripts/build-voice.ts` cuts them out of the recordings |
| `src/lib/spoken.ts` | the words that are said one by one in the Arabic course, in `public/words`. `scripts/build-words.ts` makes them |
| `src/lib/journal.ts` | what the journal notes: the type `Doing` lists every kind of entry. `db.ts` and `store.ts` keep everything else on the device, `copy.ts` makes and reads a copy, and `offline.ts` with `public/sw.js` keeps the files |
| `src/lib/steps.ts`, `src/lib/before.ts` | how data of older versions gets its new form, and the copy that is put aside before |
| `src/lib/update.ts` | looks for newer versions. `scripts/update.mjs` builds them, `src-tauri/src/update.rs` loads them, and `Updates.kt` does on Android (`src/lib/apk.ts`). `scripts/release.mjs` publishes one |
| `src/lib/hifz.ts`, `src/lib/khatmah.ts` | what is memorized, and since when; the bookmarks. `src/lib/samples.ts` keeps recordings of what is recited in the mushaf, `own.ts` finds the recordings of a verse, and `diary.ts` makes the journal readable |
| `src/lib/review/`, `src/pages/Review.tsx` | for developers: going through those recordings, judging the marks of the app and adding what it missed (`#/review`). `reviews.ts` has a store of its own, `files.ts` saves and opens files, `even.ts` compares holds and pace over a whole recitation |
| `src/lib/prayer` | prayer times, with the table of each country |
| `src/lib/engine` | listens: the model, following the words, going on from verse to verse (`rounds.ts`), measuring lengths, judging, finding verses, what somebody recites from memory (`mind.ts`), and the second opinion on each letter (`decide.ts`) |
| `src/ui`, `src/pages` | what you see. The verse: `lines.tsx` sets the lines, `strand.ts` places and moves the pills and the ball, `pour.ts` has the shapes, `ink.ts` finds the underside of a letter, `glow.tsx` is the light. `river.tsx` has the verses that are moved with the thumb, `pager.tsx` and `leaf.tsx` the pages of the mushaf, `heart.tsx` hides their words until they are said, and `src/lib/nav.ts` knows the way back |
| `public` | the model, the text and the data |
| `src/fonts` | the letters of the Quran text and of the mushaf pages, and fonts for browsers that misplace vowel signs. `scripts/fonts.py` makes them, and `scripts/lines.py` measures the lines of the mushaf |
| `site` | the website: `npm run site:dev` shows it, `npm run site` makes `dist-site/`, with the app in it. `parts.ts` has what all its pages share, and writes the numbers, parts of this README and the notes of the versions into them |
| `src/ui/mark.ts` | the mark, a tanween. `node scripts/logo.ts` makes the icons of every system from it. The one for macOS 26 is compiled on GitHub (`icon.yml`) |
| `src/ui/ornament.ts` | the ornament around the name of each surah. `scripts/ornament.ts` draws it |
| `src/ui/verse-sign.ts` | the sign at the end of a verse, in the gold of the other ornaments |
| `src-tauri` | the app of its own. `src/listen.rs` hears with the model, `src/lib.rs` opens the window, `gen/android` is the Android project. On the side of the page, `src/lib/native.ts` has everything that is different there |
| `server` | the server for texts that may not be in a repository: `src` answers what has changed, with links to the files, and `jobs` fetches the texts. `npm run server` sets one up. On the side of the app, `src/lib/remote.ts` loads the files, checks and keeps them |
| `scripts` | how the data was made and checked. `build-cuts.ts` cuts long verses where reciters stop. After a change in `src/lib/tajweed`, run `node scripts/build-sounds.ts`, and after a change in what is built in, `node scripts/notices.ts` |

**On a phone or for others:** browsers allow the microphone only on `https` or `localhost`. Run `npm run build` and put `dist/` on any web host with `https`.

**Help is welcome.** [Taking part](CONTRIBUTING.md) says how, also without writing code.

## Licence

Copyright © 2026 Ahmad Shah

Rattil is free software: you may use it, change it and pass it on under the terms of the [GNU General Public License, version 3](LICENSE). It comes without any warranty. Texts, recitations, models and fonts by others have their own terms, listed below.

## Sources

| What | From | Licence |
|---|---|---|
| Quran text (Uthmani, v1.1) | [Tanzil](https://tanzil.net) | CC BY 3.0, unchanged. The mushaf shows it with the signs for stopping of its print |
| Letters, surah names, page heads and page numbers of the 1441H pages | the [digital mushaf](https://qurancomplex.gov.sa/mushaf-printing) of the King Fahd Glorious Quran Printing Complex | free to use, in programs too. Cut into words, curves joined within 0.03 pt, and the lines set at equal distances; no letter is changed (`scripts/plates`). |
| Which word stands on which line of a page | [QUL](https://qul.tarteel.ai), for the [1441H print](https://qul.tarteel.ai/resources/mushaf-layout/kfgqpc-v4-layout-1441h-print?tab=licence) and the [1405H print](https://qul.tarteel.ai/resources/mushaf-layout/kfgqpc-v1-layout-1405h-print?tab=licence), through [digitalkhatt-js](https://github.com/DigitalKhatt/digitalkhatt-js) | CC BY 4.0, and MIT. Counted here how many words a line has. Two lines (pages 92 and 254) follow the pages of the King Fahd Complex |
| Signs for stopping of the 1441H print | the text of that print in [digitalkhatt-js](https://github.com/DigitalKhatt/digitalkhatt-js) | MIT. Compared with the text of the King Fahd Complex; seven signs follow that text |
| Juz, and their eighths | [Tanzil](https://tanzil.net/docs/quran_metadata) | CC BY 3.0. One begins at 15:49, where the text has its sign |
| Sections of the surahs | [al-Unwan](https://github.com/ashamsITQAN/unwan) by Ahmad Mahmoud Shams, after the doctoral thesis of Dr. Muna al-Suwailmi | free, as long as an app [takes later versions from there](https://github.com/ashamsITQAN/unwan/blob/main/LICENSE.md). Rattil looks once a day. Most of its titles were proposed by a machine and wait for review, so they are not included |
| Translations: Saheeh International, Pickthall, Itani | [Tanzil](https://tanzil.net/trans) | non-commercial use |
| Speech model | [Hisnlabs/tajweed-v2](https://huggingface.co/Hisnlabs/tajweed-v2) | Apache 2.0, its weights rounded to 7 bits here (`research/scripts/model/seven.py`). |
| Letter check while memorizing | made for Rattil (`research/scripts/decide`), and taught with recitations from [user_recited_verses_full](https://huggingface.co/datasets/greentechapps/user_recited_verses_full) by Greentech Apps, [muaalem-annotated-v3](https://huggingface.co/datasets/obadx/muaalem-annotated-v3) and the [Quranic Audio Dataset](https://huggingface.co/datasets/RetaSy/quranic_audio_dataset) by RetaSy | the recitations: CC BY 4.0, MIT, CC BY 4.0. They are not included |
| Telling a reciting voice from noise, and one hold from the next | made for Rattil ([research/noise.md](research/noise.md)), and taught with [VocalSound](https://huggingface.co/datasets/lmms-lab-audio/vocalsound), [MUSAN](https://www.openslr.org/17/), [FLEURS](https://huggingface.co/datasets/google/fleurs) and recitations from [muaalem-annotated-v3](https://huggingface.co/datasets/obadx/muaalem-annotated-v3) and the [Quranic Audio Dataset](https://huggingface.co/datasets/RetaSy/quranic_audio_dataset) by RetaSy | GPL 3. The sounds, not included: CC BY-SA 4.0, CC BY 4.0, CC BY 4.0, MIT, CC BY 4.0 |
| Model that hears English | [sherpa-onnx-kws-zipformer-gigaspeech-3.3M](https://github.com/k2-fsa/sherpa-onnx/releases/tag/kws-models) by the k2-fsa project | Apache 2.0. Its three parts are joined into one here (`scripts/build-ear.py`). Names from the Quran are [told to it](research/english.md). It learned from GigaSpeech, recordings of audiobooks, podcasts and YouTube |
| English words that an answer could be mistaken for | [SCOWL](http://wordlist.aspell.net) by Kevin Atkinson, through Debian | free to use with its notice, in [licences.txt](public/licences.txt) |
| Six English words for the tests (not included) | [Speech Commands](https://huggingface.co/datasets/google/speech_commands) by Pete Warden, Google, [LibriSpeech](https://www.openslr.org/12), and [Common Voice](https://commonvoice.mozilla.org) | CC BY 4.0, CC BY 4.0, CC0 |
| When each word is recited | [quran-align](https://github.com/cpfair/quran-align) | CC BY 4.0 |
| Word meanings in English | Quran data provided by [Quran Foundation](https://quran.foundation) (Quran.com) | not in this repository. [Their terms](https://api-docs.quran.foundation/legal/developer-terms/) allow it through a server of one's own that looks for a newer edition at least every seven days |
| Word meanings in Arabic | [الميسر في غريب القرآن الكريم](https://qurancomplex.gov.sa/quran-dev/) by the King Fahd Complex, unchanged, by way of an [archive](https://github.com/quran-ws/kfgqpc-resources) of its site | offered to developers for the content of their apps. All rights stay with the Complex |
| Forms, parts and roots of the words | [Quranic Arabic Corpus](https://corpus.quran.com), through [quran-morphology](https://github.com/mustafa0x/quran-morphology) | GPL 3 |
| What a word does in its sentence | the dataset [Quranic](https://doi.org/10.17632/rk96pn66m4.1) by Wadee Nashir and others | CC BY 4.0. Taken over only where the ending of the word agrees |
| Meanings of the dictionary forms, rules and exercises of the Arabic course | written for Rattil | GPL 3 |
| When a word comes back | [FSRS-6](https://github.com/open-spaced-repetition), a published formula | our own code |
| Tafsir in English: al-Mukhtasar | [Tafsir Center for Quranic Studies, through QUL](https://qul.tarteel.ai/resources/tafsir/english-al-mukhtasar?tab=licence) | may be passed on unchanged, with its source |
| Tafsir in Arabic: al-Mukhtaṣar, al-Muyassar, as-Sirāj | [QuranEnc.com](https://quranenc.com) | may be passed on unchanged, with source and version |
| Tafsir in Arabic: al-Jalālayn, Ibn Kathīr | [QUL](https://qul.tarteel.ai), through [tafsir_api](https://github.com/spa5k/tafsir_api) | the works are in the public domain |
| Books of hadith, in Arabic and English, with verdicts | [sunnah.com](https://sunnah.com), through [its service for developers](https://sunnah.com/developers) | not in this repository. Apps may keep a copy on a server of their own and refresh it at least once a month. Seven chapters of al-Adab al-Mufrad are not in it: the app links to them |
| The Muwaṭṭaʾ of Mālik, in the narration of Yaḥyā al-Laythī | [Arabic Wikisource](https://ar.wikisource.org/wiki/الموطأ), dump of 1 December 2026 (`research/scripts/muwatta`) | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The words are unchanged. The marks of its footnotes are left out, and verses of the Quran have their brackets (`scripts/muwatta.ts`) |
| Hadith in English, explained | [HadeethEnc.com](https://hadeethenc.com) | may be passed on unchanged, with its source |
| Recitations, streamed | [EveryAyah](https://everyayah.com), run by [Quran Foundation](https://quran.foundation), and the reciters | [terms](https://api-docs.quran.foundation/legal/developer-terms/): may be played with credit. What was only heard stays on a device for a week at most, longer only what somebody saves. Not for teaching or measuring models |
| The voice that says the letters and first words | the books Al Qaida Al Nooraniya and Ahsanul Qawaid by [Qamar Apps](https://qamarapps.com/license), recited by Mufti Mohammed Ghiyas Mohiuddin | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Cut into single sounds and made equally loud here |
| The voice that says single words in the Arabic course | the [Word-by-Word Audio Dataset](https://github.com/quranhive/quran-word-by-word-audio) of [QuranHive](https://quranhive.com), © QuranHive | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Cut to the word and made equally loud here. Problems with a recording: qh@quranhive.com |
| Check of the sounds (not included) | [quran-transcript](https://github.com/obadx/quran-transcript) | MIT |
| Prayer times | [adhan](https://github.com/batoulapps/adhan-js), with the table of each country ([research/prayer.md](research/prayer.md)) | MIT |
| Cities | [GeoNames](https://www.geonames.org) | CC BY 4.0 |
| Runtime | [ONNX Runtime](https://onnxruntime.ai), and [RTen](https://github.com/robertknight/rten) in the app of its own | MIT, and MIT or Apache 2.0 |
| Window of the app | [Tauri](https://tauri.app) | MIT or Apache 2.0 |
| Fonts: Readex Pro, Scheherazade New, Amiri Quran | Fontsource | OFL |
| Font of the Quran text, and of the 1441H pages with tajweed colours | [DigitalKhatt New Madina](https://github.com/DigitalKhatt/madinafont) | OFL |
| Font of the 1405H pages | [DigitalKhatt Old Madina](https://github.com/DigitalKhatt/oldmadinafont) | OFL |
| Icons | [Lucide](https://lucide.dev) | ISC |

The licences of all the software that is built in are in [`public/licences.txt`](public/licences.txt), and in the app under About.

If you want to publish the app or earn money with it, look at the terms of the translations and the recitations first.
