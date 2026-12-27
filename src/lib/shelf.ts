// A few things of one kind that are all in memory, each with a number of its own, and written down whenever they change.
import { useSyncExternalStore } from 'react';
import { db, done, req, roomy, tell, whenTold } from './db.ts';
import { listOf } from './checked.ts';

export class Shelf<T extends { id: number }> {
  private items = new Map<number, T>();
  private turn = 0;
  private subs = new Set<() => void>();
  private name: 'khatmah' | 'hifz' | 'samples';
  private fits: (x: unknown) => T | undefined;
  /** `fits`: gives back what was stored, or nothing when it is damaged. */
  constructor(name: Shelf<T>['name'], fits: (x: unknown) => T | undefined) { this.name = name; this.fits = fits; whenTold(name, () => void this.load()); }
  private changed() { this.turn++; this.subs.forEach((f) => f()); }
  /** Another number whenever something has changed. */
  use() { return useSyncExternalStore((f) => { this.subs.add(f); return () => { this.subs.delete(f); }; }, () => this.turn); }
  async load() {
    try { this.items = new Map(this.from(await req((await db()).transaction(this.name).objectStore(this.name).getAll())).map((x) => [x.id, x])); this.changed(); } catch { /* no storage: it lasts until the page closes */ }
  }
  /** What fits, of what was stored or comes from a copy. */
  from(x: unknown): T[] { return listOf(this.fits)(x) ?? []; }
  all() { return [...this.items.values()]; }
  get(id: number) { return this.items.get(id); }
  async put(list: T[], gone: number[] = []) {
    for (const x of list) this.items.set(x.id, x);
    for (const id of gone) this.items.delete(id);
    this.changed();
    try { const t = (await db()).transaction(this.name, 'readwrite'), s = t.objectStore(this.name); for (const x of list) s.put(x); for (const id of gone) s.delete(id); await done(t); roomy(true); tell(this.name); } catch { roomy(false); }
  }
  /** Adds what a copy has and this device has not, or knows better. */
  async add(list: T[], newer: (x: T, here: T) => boolean) { const news = list.filter((x) => { const y = this.items.get(x.id); return !y || newer(x, y); }); if (news.length) await this.put(news); }
  async clear() { this.items = new Map(); this.changed(); try { const t = (await db()).transaction(this.name, 'readwrite'); t.objectStore(this.name).clear(); await done(t); tell(this.name); } catch { /* nothing stored */ } }
}
