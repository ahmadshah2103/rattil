// The Android app brings its next version by itself. `Updates.kt` loads it from GitHub and hands it to Android, which puts it in the place
// of this one, but only when it is signed with the same key.
interface Updates { kinds(): string; key(key: string): void; hasKey(): boolean; look(): void; load(file: string): void; install(): void }
const own = (globalThis as { Updates?: Updates }).Updates;

/** Files of a release, as GitHub lists them. */
export interface File { id: number; name: string }
/** The file for this phone, by the kinds of processor it has. Its number, or nothing when there is none. */
export function fileFor(kinds: string[], files: File[]): string | undefined {
  const ends: Record<string, string> = { 'arm64-v8a': '_android.apk', 'armeabi-v7a': '_android-old-phones.apk', x86_64: '_android-x86_64.apk' };
  for (const k of kinds) { const f = ends[k] && files.find((x) => x.name.endsWith(ends[k])); if (f) return String(f.id); }
  return undefined;
}

type Said = { is: 'latest'; code: number; text: string } | { is: 'share'; share: number } | { is: 'loaded' } | { is: 'stopped' } | { is: 'failed'; code: number; more: string };
/** Asks for something, and waits for one of the answers it can have. */
const answer = (ask: () => void, ends: Said['is'][], heard?: (x: Said) => void) => new Promise<Said>((ok) => {
  const hear = (e: Event) => { const x = (e as CustomEvent<Said>).detail; heard?.(x); if (ends.includes(x.is)) { removeEventListener('release', hear); ok(x); } };
  addEventListener('release', hear);
  ask();
});
/** What `PackageInstaller` says when it did not work: https://developer.android.com/reference/android/content/pm/PackageInstaller */
const WHY: Record<number, string> = { 2: 'The phone does not allow it', 5: 'It is signed with another key', 6: 'There is not enough room', 7: 'It is not made for this phone' };
const AFTER: Record<number, string> = { 5: 'Android only replaces an app with one from the same maker. Save a copy of your data in the settings, uninstall Rattil, install the new version from its page, and open the copy there.\n' };
export const whyNot = (code: number, more: string) => ({ what: WHY[code] ?? (code ? 'The phone did not take it' : 'It could not be loaded'), more: (AFTER[code] ?? '') + more });

export const apk = own && {
  latest: async () => { const x = await answer(() => own.look(), ['latest']); return x.is === 'latest' ? x : { code: 0, text: '' }; },
  fileOf: (files: File[]) => fileFor(own.kinds().split(','), files),
  /** Loads it. It fails with why it did not work. */
  load: async (file: string, share: (n: number) => void) => { const x = await answer(() => own.load(file), ['loaded', 'failed'], (y) => { if (y.is === 'share') share(y.share); }); if (x.is === 'failed') throw whyNot(x.code, x.more); },
  /** Puts it in its place. When that works, this app is gone. So there is only an answer when it did not: false when they said no. */
  install: async (): Promise<false> => { const x = await answer(() => own.install(), ['stopped', 'failed']); if (x.is === 'failed') throw whyNot(x.code, x.more); return false; },
  /** While the project is private, GitHub wants a key that may read it. */
  key: (key: string) => own.key(key), hasKey: () => own.hasKey(),
};
