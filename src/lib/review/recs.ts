// All recordings that can be reviewed: those of this device and those that came in a file, and in which order they come up.
import { allSamples, dropSamples, soundOf, type Sample } from '../samples.ts';
import { place } from '../quran.ts';
import { getSettings } from '../store.ts';
import { recitations } from './even.ts';
import { groupOf, type Group } from './kinds.ts';
import { allGuests, dropGuests, forgetReviews, guestSound, isAside, keyOfOwn, opinionOf, OWN, type Opinion, type Who } from './reviews.ts';

/** `mine`: it was made on this device. `voice`: the number of the device it was made on. */
export interface Rec { key: string; mine: boolean; voice: string; s: Sample }
export const allRecs = (): Rec[] => [...allSamples().map((s): Rec => ({ key: keyOfOwn(s.id), mine: true, voice: getSettings().voice || OWN, s })), ...allGuests().map(({ key, voice, s }): Rec => ({ key, mine: false, voice, s }))];
export const pcmOf = async (r: Rec) => (await (r.mine ? soundOf(r.s.id) : guestSound(r.key))) ?? undefined;
/** Deletes recordings. That one was set aside stays known, so that it does not come back with a file from elsewhere. */
export async function dropRecs(list: Rec[]) {
  const mine = list.filter((r) => r.mine), rest = list.filter((r) => !r.mine);
  if (mine.length) { await dropSamples(mine.map((r) => r.s.id)); await forgetReviews(mine.map((r) => r.key).filter((k) => !isAside(k))); }
  if (rest.length) await dropGuests(rest.map((r) => r.key));
}

/** A number from 0 to 1 that is always the same for a recording, on every device. */
export function lot(id: number, salt: number): number {
  let h = 0x811c9dc5 ^ salt;
  for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 2 ** 32;
}
/** For one recording in three, the marks of the app are hidden until the reviewer has listened: people tend to agree with what they are shown. */
const HIDDEN = 1 / 3;
export const isBlind = (s: Pick<Sample, 'id'>) => lot(s.id, 1) < HIDDEN;
/** They must not see yet what the app thinks. */
export const isHidden = (s: Pick<Sample, 'id'>, o: Opinion) => isBlind(s) && !o.first && o.done === undefined && !o.aside;
/** They have nothing more to say about it. */
export const isOver = (o: Opinion) => o.done !== undefined || !!o.aside;

/** `kind`: any, only those with a mark of the app or without one, or with one of this kind. `surah`: 0 for all. */
export interface Filter { state: 'open' | 'all' | 'over'; kind: '' | 'some' | 'none' | Group; surah: number }
export const ALL: Filter = { state: 'open', kind: '', surah: 0 };
/** Recordings without a mark come up as well, or nobody would ever find what the app misses. Those with one come about twice as early. */
const EARLY = 0.5;
const turnOf = ({ s }: Rec) => lot(s.id, 2) * (s.doubts.length ? EARLY : 1);
/** What is there for this reviewer. `kept`: so many are left out, because it would show whether the app has marked something in them. */
export function queue(list: Rec[], f: Filter, me: Who): { list: Rec[]; kept: number } {
  const mine = new Map(list.map((r) => [r.key, opinionOf(r.key, me)]));
  let kept = 0;
  const out = list.filter((r) => {
    const o = mine.get(r.key)!;
    if (f.state !== 'all' && isOver(o) !== (f.state === 'over')) return false;
    if (f.surah && !r.s.words.some(([v]) => place(v).s === f.surah)) return false;
    if (!f.kind) return true;
    if (isHidden(r.s, o)) { kept++; return false; }
    const has = r.s.doubts.map((d) => groupOf(d.kind));
    return f.kind === 'some' ? has.length > 0 : f.kind === 'none' ? !has.length : has.includes(f.kind) || o.marks.some((m) => groupOf(m.kind) === f.kind);
  });
  // What is still to be done is mixed. Otherwise the last recording comes first.
  return { list: out.sort(f.state === 'open' ? (a, b) => turnOf(a) - turnOf(b) : (a, b) => b.s.id - a.s.id), kept };
}

/** What was said of each verse, from the first word to the last. `at`: only from this word on. */
export function spansOf(s: Pick<Sample, 'words'>, at?: { v: number; w: number }): { v: number; from: number; to: number }[] {
  const by = new Map<number, { v: number; from: number; to: number }>();
  for (const [v, w] of s.words) { if (w < 0) continue; const x = by.get(v); if (x) { x.from = Math.min(x.from, w); x.to = Math.max(x.to, w); } else by.set(v, { v, from: w, to: w }); }
  const all = [...by.values()].sort((a, b) => a.v - b.v);
  return at ? all.filter((x) => x.v > at.v || (x.v === at.v && x.to >= at.w)).map((x) => (x.v === at.v ? { ...x, from: Math.max(x.from, at.w) } : x)) : all;
}
/** The recordings of the recitation that this one belongs to. What was set aside is not looked at. */
export function recitationOf(r: Rec, list: Rec[]): Rec[] {
  const by = new Map(list.map((x) => [x.key, x])), part = (x: Rec) => {
    const said = x.s.words.filter((y) => y[1] >= 0), a = said[0], z = said.at(-1);
    return a && z ? [{ key: x.key, id: x.s.id, voice: x.voice, kind: x.s.kind, seconds: x.s.seconds, first: [a[0], a[1]] as [number, number], last: [z[0], z[1]] as [number, number] }] : [];
  };
  const all = recitations(list.filter((x) => x.voice === r.voice && !isAside(x.key)).flatMap(part)).find((l) => l.includes(r.key));
  return all?.map((k) => by.get(k)!) ?? [r];
}
