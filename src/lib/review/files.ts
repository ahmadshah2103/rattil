// Reviews and recordings as files, and the way back. There is no server: what is in a file leaves the device when somebody saves it and hands it
// on, and in no other way. The form is described in research/data.md.
//
// A file may come from anybody. Everything in it is checked, down to whether a word is in its verse, before any of it is stored. In the
// rest of the app, what does not fit is left out, one thing at a time. A label that is left out in silence would be worse than none, so here a
// recording or a review is taken whole or not at all, and the reader is told.
import { between, oneOf, shaped, text, whole, yesNo } from '../checked.ts';
import { RATE } from '../engine/measure.ts';
import { pcmFile } from '../clip.ts';
import { idx, place, Q, wordsOf } from '../quran.ts';
import { ABOUT, described, HOUR, PART, who, type Answer, type Doubt, type Heard, type Sample } from '../samples.ts';
import type { Way } from '../tajweed/phonetize.ts';
import { tar, type Packed } from '../tar.ts';
import { groupOf, nameOfMark } from './kinds.ts';
import { allRecs, pcmOf, type Rec } from './recs.ts';
import { addGuest, allEvens, allGuests, allReviews, evenKey, isAside, keyOfOwn, LONGEST_NAME, loadReviews, mergeEven, mergeReview, OWN, reviewOf, says, unjudged, type Aside, type Even, type Mark, type Opinion, type Own, type Verdict } from './reviews.ts';
import { BadFile, pcmIn, untar, type Entry } from './untar.ts';

const EVENS = 'recitations.jsonl', ASIDES = 'set-aside.jsonl';
const time = (at: number) => new Date(at).toISOString(), short = (n: number) => Math.round(n * 1000) / 1000;
const wordAt = (v: number, w: number) => { const { s, a } = place(v); return { surah: s, ayah: a, word: w + 1 }; };
const written = (m: Mark) => ({
  ...wordAt(m.v, m.w), ...(m.w >= 0 ? { text: wordsOf(m.v)[m.w]?.text } : {}), kind: m.kind, ...(m.letter === undefined ? {} : { letter: m.letter + 1 }), ...(m.said === undefined ? {} : { said: m.said }),
  from: short(m.from), to: short(m.to), ...(m.note ? { note: m.note } : {}),
});
/** What people said about a recording, as it is written into a file. */
export function reviewsIn(s: Sample, by: Opinion[]) {
  const nth = (of: string) => s.doubts.findIndex((d) => nameOfMark(d) === of) + 1;
  return by.filter(says).map((o) => ({
    by: o.name, seat: o.seat, changed: time(o.at), complete: o.done !== undefined, ...(o.done === undefined ? {} : { completed: time(o.done) }),
    app_marks: o.verdicts.filter((x) => nth(x.of)).map((x) => { const d = s.doubts[nth(x.of) - 1]; return { doubted: nth(x.of), ...wordAt(d.v, d.w), kind: d.kind, app_was: x.app, blind: x.blind, judged: time(x.at), ...(x.from === undefined || x.to === undefined ? {} : { from: short(x.from), to: short(x.to) }) }; }),
    marks: o.marks.map((m) => ({ id: m.id, ...written(m), blind: m.blind, made: time(m.at), ...(m.instead && nth(m.instead) ? { instead_of: nth(m.instead) } : {}) })),
    ...(o.first ? { first: { shown: time(o.first.at), marks: o.first.marks.map(written) } } : {}),
  }));
}
const lines = (list: unknown[]) => new TextEncoder().encode(list.map((x) => `${JSON.stringify(x)}\n`).join(''));
/** `missing`: so many recordings are not in it, because their sound is gone. */
export async function pack(list: Rec[], sound: boolean): Promise<{ file: Blob; missing: number }> {
  // Another tab may have set something aside a moment ago.
  await loadReviews();
  const files: Packed[] = [{ name: 'README.txt', data: new TextEncoder().encode(ABOUT) }], keys = new Set<string>(), mine = who();
  let missing = 0;
  for (const r of list) {
    if (isAside(r.key)) continue;
    // Two people may have pressed the button in the same thousandth of a second.
    const id = keys.has(`${r.s.id}`) ? null : r.s.id;
    if (id === null) { missing++; continue; }
    if (sound) {
      const pcm = await pcmOf(r);
      if (!pcm) { missing++; continue; }
      files.push({ name: `${id}.wav`, data: new Uint8Array(await pcmFile(new Int16Array(pcm)).arrayBuffer()) });
    }
    const by = reviewsIn(r.s, reviewOf(r.key));
    files.push({ name: `${id}.json`, data: new TextEncoder().encode(JSON.stringify({ ...described(r.s, r.mine ? mine : r.voice), ...(by.length ? { reviews: by } : {}) })) });
    keys.add(`${id}`); keys.add(r.key);
  }
  const named = (key: string) => { const [voice, id] = key.split('/'); return { voice: voice === OWN ? mine : voice, id: +id }; };
  const evens = allEvens().filter((e) => e.of.some((k) => keys.has(k)) && !e.of.some(isAside));
  if (evens.length) files.push({ name: EVENS, data: lines(evens.map((e) => ({ by: e.name, seat: e.seat, changed: time(e.at), even: e.answer, ...(e.note ? { note: e.note } : {}), blind: e.blind, recordings: e.of.map(named) }))) });
  // Only which ones they are, so that nobody uses them elsewhere. Neither their sound nor what was said in them.
  const asides = allReviews().flatMap((r) => r.by.filter((o) => o.aside).map((o) => ({ ...named(r.key), why: o.aside, by: o.name, seat: o.seat, changed: time(o.at) })));
  if (asides.length) files.push({ name: ASIDES, data: lines(asides) });
  return { file: tar(files), missing };
}
/** Recordings in files that are not too large. Without the sound, one is enough. */
export function inParts(list: Rec[], sound: boolean): Rec[][] {
  const out: Rec[][] = [];
  let n = Infinity;
  for (const r of list) { const b = sound ? r.s.seconds * RATE * 2 : 0; if (n + b > PART) { out.push([]); n = 0; } out[out.length - 1].push(r); n += b; }
  return out;
}

// --- from a file
/** Recordings from elsewhere have a room of their own, of so many hours, and leave so many bytes for what the reader does themselves. */
export const GUEST_HOURS = 20;
const LEAVE = 1e9;
/** The largest that are looked at: a whole file, what is known about a recording, and its sound (half an hour). */
const LARGEST = 1e9, JSON_MOST = 4e6, WAV_MOST = HOUR / 2 + 1000;

type Check<T> = (x: unknown) => T | undefined;
/** All of a list fits, or none of it is taken. */
const every = <T,>(f: Check<T>, most: number): Check<T[]> => (x) => { if (!Array.isArray(x) || x.length > most) return undefined; const out = x.map(f); return out.includes(undefined) ? undefined : (out as T[]); };
const brief = (most: number): Check<string> => (x) => { const t = text(x); return t !== undefined && t.length <= most ? t : undefined; };
const moment: Check<number> = (x) => { const t = brief(40)(x), n = t === undefined ? NaN : Date.parse(t); return n >= 0 && n <= 8.64e15 ? n : undefined; };
const voiceIn: Check<string> = (x) => { const t = brief(40)(x); return t && /^[\w-]+$/.test(t) && t !== OWN ? t : undefined; };
const idIn = whole(0, 8.64e15), second = between(0, 1e5), kindIn: Check<string> = (x) => { const t = brief(40)(x); return t !== undefined && groupOf(t) ? t : undefined; };
/** A name, on one line and without signs that nobody sees. */
const nameIn: Check<string> = (x) => { const t = brief(LONGEST_NAME)(x); return t && t.trim() === t && !/[\p{C}\n\r]/u.test(t) ? t : undefined; };
const seatIn: Check<string> = (x) => { const t = brief(12)(x); return t !== undefined && /^[0-9a-f]{12}$/.test(t) ? t : undefined; };
type Raw = Record<string, unknown>;
const raw = (x: unknown): Raw | undefined => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Raw) : undefined);
/** A word that is there. `lowest`: −1 where it may belong to no verse. */
function wordIn(x: Raw, lowest = 0): { v: number; w: number } | undefined {
  const s = whole(1, 114)(x.surah), a = s && whole(1, Q.surahs[s - 1].ayahs)(x.ayah), w = whole(0, 1000)(x.word);
  if (!s || !a || w === undefined) return undefined;
  const v = idx(s, a);
  return w - 1 >= lowest && w <= wordsOf(v).length ? { v, w: w - 1 } : undefined;
}
/** Null when none is named, and nothing when that letter is not there. */
const letterIn = (x: Raw, at: { v: number; w: number }): number | null | undefined => (x.letter === undefined ? null : at.w < 0 ? undefined : whole(1, wordsOf(at.v)[at.w].clusters.length)(x.letter));
const wayIn = shaped<Way>({ munfasil: oneOf(2, 4, 5), muttasil: oneOf(4, 5), arid: oneOf(2, 4, 6) });
const heardIn: Check<Heard> = (x) => { const y = raw(x), at = y && wordIn(y, -1), a = second(y?.from), b = second(y?.to), share = between(0, 1)(y?.share); return at && a !== undefined && b !== undefined && b >= a && share !== undefined ? [at.v, at.w, a, b, share] : undefined; };
const doubtIn: Check<Doubt> = (x) => {
  const y = raw(x), at = y && wordIn(y, -1);
  if (!y || !at) return undefined;
  const t = second(y.at), kind = kindIn(y.kind), mended = yesNo(y.mended), letter = letterIn(y, at), heard = y.heard === undefined ? null : brief(20)(y.heard);
  return t === undefined || kind === undefined || mended === undefined || letter === undefined || heard === undefined ? undefined : { ...at, t, kind, mended, ...(letter === null ? {} : { letter: letter - 1 }), ...(heard === null ? {} : { heard }) };
};
const answerIn: Check<Answer> = (x) => { const y = raw(x), at = y && wordIn(y, -1), is = oneOf<Answer['is']>('right', 'wrong', 'missed')(y?.is); return at && is ? { ...at, is } : undefined; };
/** A recording as it was described, or nothing. */
export function sampleIn(x: Raw): Sample | undefined {
  const fair = x.judged_rightly === undefined ? null : yesNo(x.judged_rightly);
  const s = shaped<Omit<Sample, 'fair'>>({
    id: idIn, kind: oneOf('heart', 'recite', 'along'), ears: brief(200), way: wayIn, pace: between(0, 10), seconds: between(0.1, 1800), words: every(heardIn, 20_000), doubts: every(doubtIn, 5000), answers: every(answerIn, 5000),
  })({ ...x, ears: x.models, pace: x.count_seconds, doubts: x.doubted });
  return !s || fair === undefined || !s.words.length || x.rate !== RATE || s.words.some((w) => w[3] > s.seconds + 1) ? undefined : { ...s, ...(fair === null ? {} : { fair }) };
}
const markIn = (s: Sample): Check<Mark> => (x) => {
  const y = raw(x), at = y && wordIn(y);
  if (!y || !at) return undefined;
  const kind = kindIn(y.kind), letter = letterIn(y, at), said = y.said === undefined ? null : brief(20)(y.said), note = y.note === undefined ? null : brief(LONGEST_NOTE)(y.note), from = second(y.from), to = second(y.to);
  if (kind === undefined || letter === undefined || said === undefined || note === undefined || from === undefined || to === undefined || to < from || to > s.seconds + 1) return undefined;
  return { ...at, kind, from, to, ...(letter === null ? {} : { letter: letter - 1 }), ...(said === null ? {} : { said }), ...(note ? { note } : {}) };
};
export const LONGEST_NOTE = 500;
/** What one person said about this recording, or nothing. */
export function opinionIn(s: Sample): Check<Opinion> {
  const mark = markIn(s), nth = (n: unknown) => { const k = whole(1, s.doubts.length)(n); return k ? nameOfMark(s.doubts[k - 1]) : undefined; };
  const verdict: Check<Verdict> = (x) => {
    const y = raw(x), of = nth(y?.doubted), app = oneOf<Verdict['app']>('right', 'wrong', 'unsure')(y?.app_was), at = moment(y?.judged), blind = yesNo(y?.blind);
    if (!y || !of || !app || at === undefined || blind === undefined) return undefined;
    if (y.from === undefined && y.to === undefined) return { of, app, at, blind };
    const from = second(y.from), to = second(y.to);
    return from === undefined || to === undefined || to < from ? undefined : { of, app, at, blind, from, to };
  };
  const own: Check<Own> = (x) => {
    const y = raw(x), m = mark(x), id = idIn(y?.id), at = moment(y?.made), blind = yesNo(y?.blind), instead = y?.instead_of === undefined ? null : nth(y.instead_of);
    return !m || id === undefined || at === undefined || blind === undefined || instead === undefined ? undefined : { ...m, id, at, blind, ...(instead ? { instead } : {}) };
  };
  return (x) => {
    const y = raw(x), name = nameIn(y?.by), seat = seatIn(y?.seat), at = moment(y?.changed), verdicts = every(verdict, 5000)(y?.app_marks), marks = every(own, 5000)(y?.marks), over = yesNo(y?.complete);
    if (!y || name === undefined || seat === undefined || at === undefined || !verdicts || !marks || over === undefined) return undefined;
    const done = over ? moment(y.completed) : null, f = raw(y.first), first = y.first === undefined ? null : f && { at: moment(f.shown), marks: every(mark, 5000)(f.marks) };
    // Nobody can have finished without a word about each mark of the app.
    if (done === undefined || first === undefined || (first && (first.at === undefined || !first.marks)) || new Set(verdicts.map((v) => v.of)).size !== verdicts.length || (over && unjudged(s.doubts, { verdicts }).length > 0)) return undefined;
    return { name, seat, at, verdicts, marks, ...(first ? { first: first as Opinion['first'] } : {}), ...(done === null ? {} : { done }) };
  };
}

/** What came of files that were opened. */
export interface Taken {
  /** Recordings that are new here, and those that were here already. */
  added: number; known: number;
  /** Reviews that were new or newer, and those that were older than what is here. */
  reviews: number; older: number;
  /** Answers about whole recitations, and recordings that were set aside elsewhere. */
  evens: number; asides: number;
  /** Not taken: damaged or not what they seem to be; reviews of recordings that are not here; no room; set aside before. */
  bad: number; badReviews: number; unknown: number; full: number; refused: number;
}
const same = (a: Sample, b: Sample) => a.id === b.id && Math.abs(a.seconds - b.seconds) < 0.02 && a.words.length === b.words.length && a.words.every((w, i) => w[0] === b.words[i][0] && w[1] === b.words[i][1])
  && a.doubts.length === b.doubts.length && a.doubts.every((d, i) => nameOfMark(d) === nameOfMark(b.doubts[i]));
const json = async (b: Blob): Promise<Raw | undefined> => { if (b.size > JSON_MOST) return undefined; try { return raw(JSON.parse(await b.text())); } catch { return undefined; } };
async function roomLeft(): Promise<number> { const e = await navigator.storage?.estimate?.().catch(() => null); return e?.quota ? e.quota - (e.usage ?? 0) - LEAVE : Infinity; }

/** Takes in what is in a file: recordings that are not here yet, and what was said about those that are. Nothing that is here is changed or makes way. */
export async function take(file: Blob): Promise<Taken> {
  if (file.size > LARGEST) throw new BadFile('This file is too large.');
  const out: Taken = { added: 0, known: 0, reviews: 0, older: 0, evens: 0, asides: 0, bad: 0, badReviews: 0, unknown: 0, full: 0, refused: 0 }, pairs = new Map<string, { json?: Entry; wav?: Entry }>(), extra = new Map<string, Entry>();
  for (const e of await untar(file)) {
    const m = /^(?:\.\/)?(\d{1,16})\.(json|wav)$/.exec(e.name);
    if (m) { const p = pairs.get(m[1]) ?? {}; p[m[2] as 'json' | 'wav'] = e; pairs.set(m[1], p); } else extra.set(e.name.replace(/^\.\//, ''), e);
  }
  if (!pairs.size && !extra.has(EVENS) && !extra.has(ASIDES)) throw new BadFile('There are no recordings from Rattil in this file.');
  // What is here has to be known first, or something would be taken for new.
  await loadReviews();
  const mine = who(), keyFor = (voice: string, id: number) => (voice === mine ? keyOfOwn(id) : `${voice}/${id}`), found = (voice: string, id: number) => allRecs().find((r) => r.s.id === id && r.voice === voice);
  let room = Math.min(GUEST_HOURS * HOUR - allGuests().reduce((n, g) => n + g.s.seconds * RATE * 2, 0), await roomLeft());
  // The number of this device may have changed since it made a file: then a recording is known by what is in it.
  const own = new Map(allRecs().filter((r) => r.mine).map((r) => [r.s.id, r])), mineToo = new Set<string>();
  for (const [name, p] of pairs) {
    const x = p.json && await json(p.json.data), s = x && sampleIn(x), voice = voiceIn(x?.voice);
    if (!x || !s || !voice || String(s.id) !== name) { out.bad++; continue; }
    const at = own.get(s.id), here = at && same(at.s, s) ? at : found(voice, s.id), key = here?.key ?? keyFor(voice, s.id);
    if (here?.mine && voice !== mine) mineToo.add(`${voice}/${s.id}`);
    // Something else under the name of a recording that is here.
    if (here && !same(here.s, s)) { out.bad++; continue; }
    const list = x.reviews === undefined ? [] : Array.isArray(x.reviews) && x.reviews.length <= 100 ? x.reviews.map(opinionIn(here?.s ?? s)) : [undefined], come = list.filter((o) => o !== undefined);
    out.badReviews += list.length - come.length;
    if (here) { out.known++; const { news, older } = await mergeReview(key, come); out.reviews += news; out.older += older; continue; }
    if (isAside(key) || isAside(`${voice}/${s.id}`)) { out.refused++; continue; }
    if (!p.wav) { out.unknown++; continue; }
    if (p.wav.data.size > WAV_MOST) { out.bad++; continue; }
    if (p.wav.data.size > room) { out.full++; continue; }
    const pcm = pcmIn(await p.wav.data.arrayBuffer());
    if (!pcm || Math.abs(pcm.length / RATE - s.seconds) > 0.05) { out.bad++; continue; }
    try { out.reviews += await addGuest({ key, voice, added: Date.now(), s }, pcm, come); } catch { out.full++; continue; }
    out.added++; room -= p.wav.data.size;
  }
  const keyIn = (x: unknown) => { const y = raw(x), voice = voiceIn(y?.voice), id = idIn(y?.id); return !voice || id === undefined ? undefined : mineToo.has(`${voice}/${id}`) ? keyOfOwn(id) : found(voice, id)?.key ?? keyFor(voice, id); };
  const rows = async (name: string) => { const e = extra.get(name); return !e ? [] : e.data.size > JSON_MOST ? [undefined] : (await e.data.text()).split('\n').filter((l) => l.trim()).map((l) => { try { return raw(JSON.parse(l)); } catch { return undefined; } }); };
  for (const y of await rows(EVENS)) {
    const name = nameIn(y?.by), seat = seatIn(y?.seat), at = moment(y?.changed), answer = oneOf<Even['answer']>('even', 'holds', 'pace', 'both', 'unsure')(y?.even), blind = yesNo(y?.blind), of = every(keyIn, 100)(y?.recordings), note = y?.note === undefined ? '' : brief(LONGEST_NOTE)(y.note);
    if (name === undefined || seat === undefined || at === undefined || !answer || blind === undefined || !of?.length || note === undefined) { out.badReviews++; continue; }
    if (await mergeEven({ key: evenKey(of, { name, seat }), of, name, seat, at, answer, blind, ...(note ? { note } : {}) })) out.evens++;
  }
  for (const y of await rows(ASIDES)) {
    const key = keyIn(y), aside = oneOf<Aside>('sound', 'purpose')(y?.why), name = nameIn(y?.by), seat = seatIn(y?.seat), at = moment(y?.changed);
    if (!key || !aside || name === undefined || seat === undefined || at === undefined) { out.badReviews++; continue; }
    // What they had marked before stays, if it is here.
    const was = reviewOf(key).find((o) => o.name === name && o.seat === seat), { done: _, ...rest } = was ?? { verdicts: [], marks: [], done: undefined };
    if ((await mergeReview(key, [{ ...rest, name, seat, at, aside }])).news) out.asides++;
  }
  return out;
}
/** The same in words. */
export function toldOf(t: Taken): string[] {
  const n = (k: number, one: string, more: string) => `${k} ${k === 1 ? one : more}`, out: string[] = [];
  if (t.added) out.push(`${n(t.added, 'recording', 'recordings')} added.`);
  if (t.known) out.push(`${n(t.known, 'recording was', 'recordings were')} here already.`);
  if (t.reviews) out.push(`${n(t.reviews, 'review', 'reviews')} taken over.`);
  if (t.evens) out.push(`${n(t.evens, 'answer', 'answers')} about whole recitations taken over.`);
  if (t.asides) out.push(`${n(t.asides, 'recording', 'recordings')} set aside elsewhere.`);
  if (t.older) out.push(`${n(t.older, 'review is', 'reviews are')} older than what is here, and was left out.`.replace('are older than what is here, and was', 'are older than what is here, and were'));
  if (t.unknown) out.push(`${n(t.unknown, 'review belongs', 'reviews belong')} to recordings that are not here. Open the file with their sound first.`);
  if (t.refused) out.push(`${n(t.refused, 'recording', 'recordings')} not taken: set aside here before.`);
  if (t.full) out.push(`No room for ${n(t.full, 'recording', 'recordings')}. Recordings from elsewhere may take ${GUEST_HOURS} hours.`);
  if (t.bad) out.push(`${n(t.bad, 'recording does', 'recordings do')} not fit and ${t.bad === 1 ? 'was' : 'were'} left out.`);
  if (t.badReviews) out.push(`${n(t.badReviews, 'review does', 'reviews do')} not fit and ${t.badReviews === 1 ? 'was' : 'were'} left out.`);
  return out.length ? out : ['There was nothing new in it.'];
}
