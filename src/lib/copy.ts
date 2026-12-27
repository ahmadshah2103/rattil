// A copy of everything that was reached: for another device, for another browser, or to be safe. It is a file that people can read.
import { between, listOf, oneOf, text } from './checked.ts';
import { addAttempts, allAttempts, attemptsFrom, getSettings, save, settingsFrom } from './store.ts';
import { addKept, allKept, keptFrom } from './arabic/memory.ts';
import { addEntries, journal, KINDS, type Entry } from './journal.ts';
import { addKhatmahs, allKhatmahs, khatmahsFrom } from './khatmah.ts';
import { addKnown, allKnown, knownFrom } from './hifz.ts';
import { COPY, PARTS } from './before.ts';
import { brought, DATA, FIRST } from './steps.ts';

export async function makeCopy(version: string): Promise<Blob> {
  const { mic: _, ...settings } = getSettings(); // the number of a microphone means nothing on another device
  const all = { what: COPY, version, data: DATA, made: new Date().toISOString(), settings, attempts: allAttempts().map((x) => ({ ...x, audio: false })), memory: allKept(), khatmahs: allKhatmahs(), hifz: allKnown(), journal: await journal() };
  return new Blob([JSON.stringify(all)], { type: 'application/json' });
}

const time = between(0, 8.64e15), kind = oneOf(...KINDS);
const entriesFrom = (x: unknown): Entry[] => listOf((e) => { const y = e as Partial<Entry> | null; return y && time(y.at) !== undefined && kind(y.kind) && text(y.in) !== undefined ? (y as Entry) : undefined; })(x) ?? [];
/** Adds what is in a copy to what is here. Nothing that was reached here is lost; for the settings, the copy counts. */
export async function takeCopy(file: Blob): Promise<void> {
  let x: Record<string, unknown> | null = null;
  try { x = JSON.parse(await file.text()) as Record<string, unknown> | null; } catch { /* another file */ }
  if (x?.what !== COPY) throw new Error('This is not a copy from Rattil.');
  const state = typeof x.data === 'number' ? x.data : FIRST, copy = x;
  if (state > DATA) throw new Error('This copy is from a newer version of Rattil.');
  /** A part of it, as it is stored today. */
  const part = (name: keyof typeof PARTS) => brought(PARTS[name], copy[name], state);
  const old = settingsFrom(JSON.stringify(x.settings ?? {})), now = getSettings();
  save({ ...old, mic: now.mic, train: now.train, hours: now.hours, welcomed: now.welcomed || old.welcomed, lessons: { ...old.lessons, ...now.lessons }, steps: { ...old.steps, ...now.steps } });
  await addAttempts(attemptsFrom(part('attempts')));
  await addKept(keptFrom(part('memory')));
  await addKhatmahs(khatmahsFrom(part('khatmahs')));
  await addKnown(knownFrom(part('hifz')));
  await addEntries(entriesFrom(part('journal')));
}
