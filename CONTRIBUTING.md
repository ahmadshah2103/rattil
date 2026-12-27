# Taking part

Every report helps, and you do not have to write code.

## You recite

When Rattil marks something that you said correctly, or misses a mistake, [tell us the verse and what it said](https://github.com/ahmadshah2103/rattil/issues/new?template=wrong-mark.yml). On phone recordings that listeners had called correct, about one in four still got an objection. Your reports show where to look.

## You teach

**Tajweed:** read the lessons, or let the app judge a recitation of yours, and [say what is wrong or unclear](https://github.com/ahmadshah2103/rattil/issues/new?template=lesson.yml). The rules follow Ḥafṣ ʿan ʿĀṣim. Where teachers differ, the length can be chosen in Settings.

**Arabic:** no teacher has checked the course yet. Look at a rule, its examples and its questions, or at the meanings of [the words it teaches](scripts/arabic/words.tsv) and of [all others](scripts/arabic/rest.tsv), and [tell us what is not right](https://github.com/ahmadshah2103/rattil/issues/new?template=lesson.yml). A wrong answer must never say something improper about Allah or His messengers.

**Prayer times:** compare them with those of your mosque, most of all in a country for which [no official table was found](research/prayer.md), and tell us where they are published.

## You write code

[The README](README.md#work-on-it) says how to start it and which folder has what. A few things are good to know:

- **The text of the Quran is never changed.** It is Tanzil's, letter by letter. How it is drawn may differ, as in `src/lib/print.ts`.
- **Everything runs on the reader's device.** No account, no counting of visitors. The journal (`src/lib/journal.ts`) stays on the device too. Only texts and recitations come from elsewhere: the server (`server`) hears which edition of a text a device has, and nothing else.
- **The privacy policy and the terms of use** are in `src/lib/legal.ts`, for the app and the website. When a change makes a sentence in them untrue, change the sentence and the date, and say so in the notes of the version.
- **Texts with conditions are not in the repository:** the English words and the books of hadith. A few tests need them and are left out without them. Whoever has the packed files puts them into `private/`, which git leaves alone. Quran.com and sunnah.com can correct them any day, so neither the code nor a test may depend on their wording, their numbers or how many there are.
- **A change in how it listens needs numbers.** It should catch at least as many mistakes, and object to no more correct recitations. [What was measured, and how](research/listening.md), is written down.
- **When it is not sure, it stays silent.** A wrong objection does more harm than a missed one.
- **The app of its own shows the same page.** What it does differently is in `src/lib/native.ts`, and everything else should not know about it.
- **It has to work** on a phone 320 pixels wide, by keyboard, in the light and in the dark, and without motion for those who have turned it off.

Before you send a change, run both, in this order. GitHub does the same with every change that is sent in:

```bash
npm run build
```

```bash
npm test
```

If your change touches the mushaf, its fonts or the text of the Quran, also run this. It photographs all 604 pages in Chrome and names every word that looks different from before. GitHub does it too, and publishes no version while a page differs:

```bash
npm run pages
```

A page that was meant to change has to be compared with the printed mushaf by somebody who knows the Quran. Then `npm run pages accept` takes it.

What you send is published under the licence of the project, the [GPL 3](LICENSE).

## Publishing the apps

This part is for whoever looks after the repository. GitHub builds the apps for all systems ([`apps.yml`](.github/workflows/apps.yml)), and nothing about it needs a paid account. In a private copy, the builds use up some of the free minutes of the account.

**Once, before the first version:** make the keys that every version is signed with. People's apps only take an update when it has the same signature as the one before. This makes the keys, and gives them to GitHub, which keeps them hidden. It needs [GitHub's program for the terminal](https://cli.github.com), signed in with `gh auth login`.

```bash
npm run keys
```

The keys are in the folder `.rattil-keys` in your home folder. **Keep a copy of it in a safe place**, and never put it into the repository. If it is lost, everybody has to install Rattil anew.

**Every time you want to publish:**

```bash
npm run release
```

It shows what is new and asks you, runs the tests, raises the number, and sends it to GitHub. There the apps are built, tried out, signed and published under **Releases**. After that the website offers them, and the apps that people have say that there is a new version. The next number is 1.1.0 after 1.0.0. For another one, say so, for example `npm run release patch`, or `npm run release 2.0.0`.

If one of the apps cannot be built, nothing is published. When what was wrong has been put right, `npm run release again` sends the same number once more. In a private copy, only the apps for Linux, Android and a Mac with an Apple chip are made, to save the free minutes. Without keys there is no app for Android, and the other apps only say that there is a new version, and open its page.

To build all of it without publishing, open **Actions**, choose **Apps**, then **Run workflow**. The files are at the end of the page of that run.

**How an update gets to people.** An app that was downloaded loads the next one and restarts. On Android, the system asks the first time whether Rattil may install apps, and Rattil has to be opened again afterwards. An app that was built with `npm run app:build` gets the newest source and builds itself anew, also between two versions.

**The name `io.github.ahmadshah2103.rattil` never changes**, not even when the app is called something else. The system keeps what people have done under this name.

**When you change how something is stored**, add a step to the end of `STEPS` in `src/lib/steps.ts`, and an example of the old form to `tests/steps.test.ts`. Never change a step that has been published.

**To try Android on your own computer**, you need [what Tauri needs for it](https://v2.tauri.app/start/prerequisites/#android). This makes a version for testing, without a key:

```bash
npx tauri android build --debug --apk --split-per-abi --target aarch64
```

With your phone on a cable, and debugging over USB switched on there, this installs it:

```bash
adb install -r src-tauri/gen/android/app/build/outputs/apk/arm64/debug/app-arm64-debug.apk
```

**What has been tried so far.** On Linux, the packages were installed and used: reciting, hearing the reciters, saving a recording, starting again. On Android, the app ran on a simulated phone with Android 15: a recitation with its result, the questions for the microphone and the place, the keyboard, going back, dark and light, saving. It is also in use on a Mac with an Apple chip. Nobody has tried it on a real phone or on Windows yet. If you do, please [tell us how it went](https://github.com/ahmadshah2103/rattil/issues/new).

**What people see the first time**, because no company vouches for the app: Windows asks once (“More info”, then “Run anyway”). macOS blocks it once (System Settings, “Privacy & Security”, “Open Anyway”). Android asks whether the browser may install apps.
