# A more beautiful voice, and advanced tajweed: what is worth building (24 December 2026)

A report. Nothing in it is built into the app yet, except one repair: the sign for a short silence (sakt) is now shown.

## In short

1. **Listen and repeat, phrase by phrase**, is the feature to build for the voice. The app plays one phrase, you repeat it, and then it draws both melodies, yours moved to your own height. No score, no names of maqāmāt. It needs no model.
2. **A lesson on the special words of Ḥafṣ** and an exercise **"heavy against light"** are the two things to build for advanced tajweed.
3. **Leave out** a beauty score, a steadiness score and anything that names a maqām. The measurements below show that such scores would mark professionals down.

## A more beautiful voice

### What scholars say

The sources agree on the first half and differ on the second. This is a summary, not a ruling.

- Beautifying the voice is recommended, and a melody that comes naturally is praiseworthy ([IslamQA](https://islamqa.info/en/answers/169799)).
- Reciting by musical maqāmāt is disputed. Ibn Bāz and others do not allow it ([IslamQA](https://islamqa.info/en/answers/169799)). The Jordanian fatwa department allows learning them as long as tajweed and the dignity of the Quran are kept ([IslamQA.org](https://islamqa.org/shafii/darul-iftaa-jordan/229031/ruling-on-learning-maqaamaat-and-using-them-in-reciting-the-quran/)); [SeekersGuidance](https://seekersguidance.org/answers/halal-and-haram/what-is-the-ruling-on-reciting-the-quran-with-scales-maqamat/) also allows it with conditions.
- Imitating a reciter is disputed too. Ibn ʿUthaymīn found it acceptable, Bakr Abū Zayd did not, and [Islamweb](https://islamweb.net/en/printfatwa.php?id=392941) advises reciting in your own voice.
- Tajweed comes first, then the voice ([SeekersGuidance](https://seekersguidance.org/answers/hanafi-fiqh/beautifying-ones-voice/)).

Learning by ear, without the theory of music, stays closest to the ground they share. The app should put the learner's own voice first, let the comparison be skipped, and say that opinions differ.

### How reciters learn it

By listening and repeating with a teacher. Muṣṭafā Ismāʿīl learned by ear and did not know the names of the modes. Breath control comes early, the melody follows the meaning, and each phrase ends in a closing turn before the breath ([interview with Kristina Nelson and Michael Frishkopf](https://old.afropop.org/articles/michael-frishkopf-kristina-nelson-on-koranic-recitation)).

### Does it help to see your own melody?

Sometimes. Of 75 adults who practised for 20 minutes, only those who saw their pitch improved clearly, mostly on patterns of four notes ([Berglin and others, 2022](https://journals.sagepub.com/doi/10.1177/03057356211026730)). Beginners gain more than trained singers, people sing less accurately while they watch, and one study of ten weeks found no difference ([review, 2021](https://pmc.ncbi.nlm.nih.gov/articles/PMC8297736/)). So: short phrases, and the picture after reciting, not during it.

### What the recordings show

I traced the melody of 2,070 recitations: 1,590 by professionals, 159 by students, 321 by learners on phones.

![The melody of al-Fātiḥah 2 by al-Ḥuṣarī and al-Minshāwī](melody.png)

| Question | Result |
|---|---|
| Is there one right melody for a verse? | No. On a scale where 1 is the same melody, two reciters of the same verse reach 0.14, and one reciter on two different verses 0.11. Even al-Ḥuṣarī's own two recordings of a verse reach only 0.10. |
| Is a steadier voice a better one? | No. In long vowels the pitch of professionals moves by 28 cents, that of learners by 14 to 15. The movement is deliberate. |
| Does evenness or loudness show quality? | No. Students are as even as professionals, and loudness mostly shows the microphone. |
| Is the longest breath a sign of quality? | No, it depends on the verse. It is only useful against your own earlier ones. |
| Does a learner's voice sit where the reciter's does? | Rarely. Men on phones speak around 132 Hz, women around 215, al-Ḥuṣarī recites around 185. The melody has to be moved to the learner's own height. |
| Can the app trace a melody? | Yes, within 0.06 of a semitone on the same melody an octave apart. It takes 7 to 18 ms per second of sound, without a model. |

**One thing I could not test:** whether the comparison helps real learners. The teaching recordings with a second, higher voice looked ideal, but that voice is almost certainly a copy of the teacher's own, exactly one octave up. Only trying it with people will tell.

### What to build

1. **Listen and repeat.** One phrase, one breath. Afterwards both melodies, lined up by word, with the end of the phrase marked. The translation stands next to it, because the melody should follow the meaning.
2. **A reciter near your voice.** Suggest one from the height of the learner's own recordings.
3. **Breath.** Show the longest phrase in one breath over time, and where to breathe in the next verse.
4. **Care for the voice**, one short card: water, pauses, no reciting through hoarseness, support from the breath ([NIDCD](https://www.nidcd.nih.gov/health/taking-care-your-voice)).

## Advanced tajweed

One teaching site counts four subjects as advanced: stopping at the ends of words, the special words of Ḥafṣ, words written joined or apart, and the feminine ة written as ت ([About Tajweed](https://abouttajweed.com/05110205.htm)).

| Subject | In the app | What listening can do |
|---|---|---|
| Heavy and light letters | A lesson and colours, no verdict | Measurable, see below |
| Sakt, the short silence at [18:1, 36:52, 75:27, 83:14](https://surahquran.com/Tajweed/alsakt-en.html), and by choice at 69:28 | The sign, new | Can confirm the pause, cannot object to its absence |
| Imāla in 11:41, tashīl in 41:44 | The sign in the text, no explanation | Nothing: the model writes ordinary sounds |
| Ishmām in 12:11 | The sign in the text, no explanation | Nothing: it is a silent rounding of the lips ([Al-Azhar Message](https://alazharmessage.com/en/special-words-in-hafs-recitation/)) |
| Stopping: ishmām and rawm at word ends | A lesson on stopping without these two | Not tested |
| Joined and separate words, ة as ت | Missing | A matter of reading, not of listening |
| Warsh | Missing | The model accepts it. Not tested; text and rules would be needed. |

### Heavy and light

- **The sound itself tells.** After a heavy letter the second resonance of a long ā lies at 1,077 Hz, after a light one at 1,568 Hz (professionals, 76 against 308 places). That alone tells the two apart 95 % of the time.
- **An exercise with pairs is safe.** Three heavy against three light ā by the same voice: the difference is found in 87.5 % of cases, and claimed wrongly in 0.1 %.
- **The model's own answer is not.** It has ten more outputs for the qualities of letters ([paper](https://arxiv.org/abs/2509.00094)), only 70 KB in size. But it calls 9 % of the professionals' heavy letters light, and with learners its answer hardly follows the sound.
- **Both together** call 2 % of the professionals' heavy letters light. Whether they find real mistakes is unknown, because no recordings with a teacher's judgement on this exist here.

### The special words

Five reciters, five places with a sign of their own: the model wrote the special sound in none of the 25. The app does not object to these words, and it should not praise them either.

A sakt shows in the loudness: 0.4 to 2.7 seconds of silence with three of the five reciters. The other two leave no gap, and some authentic ways of Ḥafṣ have no sakt at all ([About Tajweed](https://abouttajweed.com/05110205.htm)). So a pause can be confirmed, but a missing one is no mistake.

### What to build

1. **Special words:** a lesson and a short text in the word card, with several reciters to hear. The only feedback is "a pause was heard".
2. **Heavy against light:** say three pairs, and see how far apart your own two sounds are.
3. **Stopping:** add rawm and ishmām to the lesson, as text.

**Only with more material:** a verdict on heavy and light in normal recitation. It needs learners' recordings judged by a teacher.

## How this was measured

The scripts are in `scripts/voice/`, copied as they were: their paths point to a temporary folder. The recitations come from everyayah.com, the learners from [RetaSy](https://huggingface.co/datasets/RetaSy/quranic_audio_dataset) (CC BY 4.0) and QDAT (Apache-2.0). They are not included.
