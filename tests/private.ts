// Texts that come from the server and may not be in the repository. Whoever has them in private/ (CONTRIBUTING.md) tests with them, too.
// Others look after them, and correct them whenever they like. So a test never expects a certain wording or number of them, only what has to
// be true of any state of them. Where a test needs a certain text, it brings its own.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { English } from '../src/lib/quran.ts';
import type { Here } from '../src/lib/remote.ts';
import { unwrap } from '../src/lib/parcel.ts';

const at = (id: string) => join(import.meta.dirname, '../private', `${id}.pack`);
export const missing = (...ids: string[]) => { const l = ids.filter((id) => !existsSync(at(id))); return l.length ? `private/ has no ${l.join(', ')}` : false; };
export const file = (id: string): Here => { const bytes = new Uint8Array(readFileSync(at(id))); return { id, hash: id, bytes }; };
export const englishWords = () => unwrap<English>(file('words').bytes, 'en');
