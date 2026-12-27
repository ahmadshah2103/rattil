# Word meanings: where they may come from

Read on 26 December 2026. The question: what can stand in for the English word meanings that came from Quran.com, in an app that anyone may download and a repository that anyone may read?

## Nobody can give them away but their authors

The meanings on Quran.com, in the Quranic Arabic Corpus and in the projects that copied them read alike. The Corpus names its source: [“derived from work originally compiled by Shehnaz Shaikh and Kausar Khatri”](https://corpus.quran.com/contact.jsp). That is a book, *The Glorious Quran, Word-for-Word Translation*. An [edition of 2020](https://ilannoor.com/storage/bookstore/book/pdf/zdY0oKviXQEEB4w7mbBBU8GJaCm7kHkhwTdVMq15.pdf) says: “Text Copyright © Compilers”, and that no part may be reproduced “without the permission of the publisher and copyright owner”.

| Source | What it says | For us |
|---|---|---|
| [Quran Foundation](https://api-docs.quran.foundation/legal/developer-terms/) | Free in an app that fetches them and renews them every 7 days. Not in a public repository, not built into an app | only over a server of our own |
| [Quranic Arabic Corpus](https://corpus.quran.com/faq.jsp) | The site names the GNU GPL. The [file it offers](https://corpus.quran.com/download/) has forms and roots, no English | not clear, one question to its author |
| [Corpus 2.0](https://github.com/kaisdukes/quranic-corpus) | GPL 3 for the page; the [part that holds the data](https://github.com/kaisdukes/quranic-corpus-api) has no licence | the same |
| [QUL](https://qul.tarteel.ai/resources/translation/92) | “Permission required” | no |
| [QuranWBW](https://github.com/marwan/quranwbw) | MIT for the code, nothing about the meanings | no |
| [quran-word-by-word](https://github.com/Mushaf-Learning/quran-word-by-word) | “MIT”, but taken from Quran.com's service | no |
| Scans on archive.org | marked as public domain by whoever uploaded them, against what the book says | no |

## Works by scholars

Decided on 26 December 2026: meanings that stand under the words of the Quran come from a recognised scholar, not from us. Our own do not meet that.

The present ones came down this way: Shehnaz Shaikh (a physician) and Kausar Khatri (a teacher) compiled them, the Quranic Arabic Corpus
changed them a little, and Quran.com has them from there. [Their book](https://ilannoor.com/storage/bookstore/book/pdf/zdY0oKviXQEEB4w7mbBBU8GJaCm7kHkhwTdVMq15.pdf)
says that the English words were chosen from the translations of Saheeh International, Yusuf Ali, Pickthall, Shakir, Mohar Ali, Asad, and
Hilali and Khan, and that Dr. Abdul-Moiz, a graduate of Jamia Nizamia and lecturer in Arabic at Delhi University, reviewed the work. So a
scholar did look over them. The rights are with the two compilers, who give an address for questions: one letter could settle it.

| Work | Who | What it covers | May we? |
|---|---|---|---|
| [A Word for Word Meaning of the Quran](https://archive.org/details/word-for-word-meaning-of-the-quran), 3 volumes, 2003 | [Muhammad Mohar Ali](https://en.wikipedia.org/wiki/Muhammad_Mohar_Ali), formerly professor at the Islamic University of Madinah, researcher at the King Fahd Complex | every word, with grammar, in English | “© M.M. Ali”, published by JIMAS, Ipswich: ask |
| [Word for word translation](https://www.farhathashmi.com/word-for-word-translation-text/) | Farhat Hashmi, Al-Huda | every word, in English | no licence found: ask |
| [Study the Noble Quran Word for Word](https://darussalamstore.com/products/study-the-noble-quran-word-for-word-3-volumes) | after Hilali and Khan, Darussalam | every word, in English | copyrighted: ask |
| [The Easy Dictionary of the Quran](https://download.understandquran.com/fileadmin/user_upload/vocabulary/dictionary/english/Easy_Dictionary_of_Quran_English_AK%20Parekh.pdf), 2000 | [Abdul Karim Parekh](https://en.wikipedia.org/wiki/Abdul_Karim_Parekh), foreword by Abul-Hasan Ali Nadwi | 6,678 entries in the order of recitation, in English | “There are no copyrights.” (page xi) |
| [الميسر في غريب القرآن الكريم](https://github.com/quran-ws/kfgqpc-resources) | the Quranic Studies Centre of the King Fahd Complex | 11,391 words and phrases, each in its place, in Arabic | “a service the Complex offers developers, researchers and publishers, to use in the content of their applications”. Nothing about a public repository |
| [Vocabulary of the Holy Quran](https://islamhouse.com/en/books/401302), 1983 | [Abdullah Abbas Nadwi](https://en.wikipedia.org/wiki/Abdullah_Abbas_Nadwi), Umm al-Qura University, Makkah | a dictionary by roots, in English, scanned | no licence found, published by Iqra, Chicago: ask |
| [السراج في بيان غريب القرآن](https://quranenc.com/en/browse/arabic_seraj) | Muhammad al-Khudayri | the difficult words, in Arabic | yes, unchanged and with its source. Already among the tafsirs |

The Complex's own page could not be reached from here. The sentence is translated from the copy of that page in the archive that is linked, and
so is the file that was counted (`MuyassarGhareeb.docx`, SHA-256 8a7af5de…). [Another version](https://beta.quran.tech/resources/cms-145) says
for each entry which words of the verse it explains, counted out of 77,432.

About the Easy Dictionary, as it is the only one in English that says it is free:

- The sentence stands in a note by its two revisers, next to an invitation to translate and print it. One of them, Abdulazeez Abdulraheem,
  now leads the Understand Al-Quran Academy. The author died in 2007.
- Parekh was a timber merchant and a well-known teacher of the Quran, who also translated all of it into Urdu. He served on the managing
  committee of Nadwatul Ulama. The book does not name any
  formal studies of his, and Nadwi says in the foreword that he “could only browse through the book casually”.
- He took the meanings “with the help of authentic translations and according to the context in which the word is used” (Nadwi's foreword).
- A word is explained where it first comes. It does not say what each of the 77,433 words means in its place, so most would show the
  meaning from another verse.
- The Arabic in the file is in an old font's own code and has to be decoded. The revisers offer the original files.

The Complex's meanings are in the word card since 26 December 2026 (`scripts/build-gharib.ts`), and nobody has to be asked for them. No letters
are going to be written: that is more than this project can carry.

So nothing by a scholar in English is both complete and free. The best is Mohar Ali's, and that takes a letter to JIMAS.

## Our own

This is not going to stand under the words of the Quran. It is written down for the lessons.

The Arabic course has a dictionary of 4,817 entries, written for Rattil, and knows the form of each word from the morphology of the Corpus (GPL 3). Put together, they say what a word means where it stands: خَلَقْنَا “we created”.

A first try, without looking at the present meanings:

| Of 77,433 words | |
|---|---|
| have a meaning | all but 1 |
| the same text as now | 19,875 |
| the same main word | 41,207 |
| only small words like “from” on one side | 18,539 |
| another main word | 17,686 |

(The same text is counted in the lines below it as well.) Of 40 of the last kind, spread over the Quran, most say the same with another word: “purchase” and “buy”, “lofty” and “high”. The faults have a few causes:

- Small words show all their senses: “in, about”, “no, not”. One has to be chosen.
- Plurals of phrases: “the one who is sents”.
- A verb takes after a feminine word: “she takes him” for slumber, which should be “it”.
- After لَمْ and in a condition the tense is another one.
- Which sense of a word fits is not chosen yet.
