// The privacy policy and the terms of use. They are written once, here: the app shows them under About, and the website as pages of
// their own. Say only what is true. When something changes that concerns them, change the text and the date.
//
// [Words](address) is a link. An address with # leads into the app. %REPO% is the project on GitHub.
export interface Part { h: string; p?: string[]; l?: string[] }
export interface Legal { id: 'privacy' | 'terms'; name: string; parts: Part[] }
export const SINCE = '27 December 2026';

export const PRIVACY: Legal = { id: 'privacy', name: 'Privacy policy', parts: [
  { h: 'In short', p: ['Rattil has no account, no ads and no tracking. What you recite, and what you do in the app, stays on your device.'] },
  { h: 'What stays on your device', l: [
    '**Your voice.** It is listened to on the device. If you keep [recordings](#/progress/recordings), they are only there.',
    '**Your progress, journal, memorization and settings.** They show you what you have done and what comes next. You can switch the journal off.',
    '**Where you are,** if you allow it, for the prayer times.',
  ], p: ['This can show your religion, which the law protects more than other things. So we get none of it. It is not sent, sold, used for ads or used to teach a model. It leaves your device only when you save a copy and pass it on yourself.'] },
  { h: 'What comes from the internet', p: ['Whoever sends you something learns your internet address and what you load, as with every website. They can be in another country.'], l: [
    '**Cloudflare:** our own server, with the English words and the books of hadith. The app tells it which edition of each it has. We keep no record of who asks. [Their privacy policy](https://www.cloudflare.com/privacypolicy/)',
    '**EveryAyah,** by Quran Foundation: the recitations. [Quran.com’s privacy policy](https://quran.com/privacy)',
    '**GitHub:** the website, new versions, and the sections of the mushaf. [Their privacy policy](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)',
  ] },
  { h: 'Quran Foundation', p: ['The English words come from the Quran Foundation APIs, made by the people behind Quran.com and QuranReflect. Our server fetches them, so Quran Foundation does not learn who reads them. Rattil is independent, and not an app of theirs.'] },
  { h: 'See, copy, delete', p: ['All of it is in the app: [see it](#/progress), or [save a copy or delete it](#/settings/progress). We have no copy, so there is nothing that we could look up or delete for you. Delete it there before you remove the app, because some systems keep what an app has stored.'] },
  { h: 'Children', p: ['Rattil is not made for children under 13. A younger child should use it together with a parent. It collects nothing from anybody.'] },
  { h: 'Security', p: ['Everything is loaded over an encrypted connection. If somebody breaks into our server, we act within 24 hours and say so on GitHub.'] },
  { h: 'Changes and questions', p: ['When this text changes, so does its date, and the notes of the new version say so. Ask us on [GitHub Issues](%REPO%/issues). You get an answer within 30 days. Everybody can read what you write there, so leave out what is private.'] },
] };

export const TERMS: Legal = { id: 'terms', name: 'Terms of use', parts: [
  { h: 'The app', p: ['Rattil is free of charge, for everybody. Its program is free software: you may use, change and share it under the [GNU GPL 3](https://www.gnu.org/licenses/gpl-3.0.html), and nothing here takes any of that away.'] },
  { h: 'It can be wrong', p: ['Rattil helps you practise. It can miss a mistake, or object to something you said correctly. A teacher has the last word.', 'Prayer times are calculated: compare them with those of your mosque. Meanings in another language help you understand, but they are not the Quran. For a ruling, ask a scholar.'] },
  { h: 'Texts and recitations', p: ['They belong to others, and each has its own conditions. [About](#/about) names them all. The text of the Quran must not be changed.', 'The English words and the recitations are provided by [Quran Foundation](https://quran.foundation), the books of hadith by [sunnah.com](https://sunnah.com), except for the Muwaṭṭaʾ. They are for use in the app. Do not sell them, pass them on by themselves, or teach a model with them. If the owner takes a text back, the app deletes it.'] },
  { h: 'Our server', p: ['It is there for the app. Do not overload it, and do not copy its texts for something else. It can change or stop at any time. What does not need it goes on working.'] },
  { h: 'No warranty', p: ['Rattil comes as it is. As far as the law allows, nobody who works on it answers for damage that comes from using it.'] },
  { h: 'Your data', p: ['It stays with you: see the [privacy policy](#/about/privacy).'] },
  { h: 'Changes and questions', p: ['When these terms change, so does their date. Rattil is made by Ahmad Shah. Ask on [GitHub Issues](%REPO%/issues), where everybody can read along.'] },
] };
export const LEGAL = [PRIVACY, TERMS];

/** A piece of text: plain, strong, or a link. */
export type Bit = string | { b: string } | { a: string; to: string };
export const bitsOfText = (t: string): Bit[] => t.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/).filter(Boolean).map((x) => {
  const a = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(x), b = /^\*\*(.+)\*\*$/.exec(x);
  return a ? { a: a[1], to: a[2] } : b ? { b: b[1] } : x;
});

const safe = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
/** For the website. The app is in `app/` there. */
export function htmlOf(x: Legal): string {
  const own: Record<string, string> = { '#/about/privacy': './privacy.html', '#/about/terms': './terms.html' };
  const say = (t: string) => bitsOfText(t).map((y) => (typeof y === 'string' ? safe(y) : 'b' in y ? `<b>${safe(y.b)}</b>` : `<a href="${safe(own[y.to] ?? (y.to.startsWith('#') ? `./app/${y.to}` : y.to))}">${safe(y.a)}</a>`)).join('');
  const list = (l?: string[]) => (l ? `<ul>${l.map((t) => `<li>${say(t)}</li>`).join('')}</ul>` : ''), all = (p?: string[]) => (p ?? []).map((t) => `<p>${say(t)}</p>`).join('');
  // A sentence that leads to a list stands before it, one that speaks of it stands behind it.
  return `<h1>${x.name}</h1><p class="since">Since ${SINCE}</p>${x.parts.map((q) => `<section><h2>${q.h}</h2>${isAfter(q) ? list(q.l) + all(q.p) : all(q.p) + list(q.l)}</section>`).join('')}`;
}
export const isAfter = (q: Part) => q.h.startsWith('What stays');
