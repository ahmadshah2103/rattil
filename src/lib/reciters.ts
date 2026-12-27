// Who can be heard, where their recitations are, and when they say each word.
import { place } from './quran.ts';
import type { Seg } from './trace.ts';

export interface Reciter { id: string; name: string; note?: string; timed: boolean }
export const RECITERS: Reciter[] = [
  { id: 'Husary_64kbps', name: 'Maḥmūd Khalīl al-Ḥuṣarī', timed: true },
  { id: 'Husary_Muallim_128kbps', name: 'al-Ḥuṣarī, teaching', timed: true },
  { id: 'Minshawy_Murattal_128kbps', name: 'Muḥammad Ṣiddīq al-Minshāwī', timed: true },
  { id: 'Minshawy_Mujawwad_192kbps', name: 'al-Minshāwī, melodic', timed: true },
  { id: 'Abdul_Basit_Murattal_64kbps', name: 'ʿAbd al-Bāsiṭ ʿAbd aṣ-Ṣamad', timed: true },
  { id: 'Abdul_Basit_Mujawwad_128kbps', name: 'ʿAbd al-Bāsiṭ, melodic', timed: true },
  { id: 'Alafasy_128kbps', name: 'Mishary Rashid Alafasy', timed: true },
  { id: 'Abu_Bakr_Ash-Shaatree_128kbps', name: 'Abū Bakr ash-Shāṭirī', timed: true },
  { id: 'Hani_Rifai_192kbps', name: 'Hānī ar-Rifāʿī', timed: true },
  { id: 'Mohammad_al_Tablaway_128kbps', name: 'Muḥammad aṭ-Ṭablāwī', timed: true },
  { id: 'Saood_ash-Shuraym_128kbps', name: 'Saʿūd ash-Shuraym', timed: true },
  { id: 'Abdurrahmaan_As-Sudais_192kbps', name: 'ʿAbd ar-Raḥmān as-Sudays', note: 'Whole verses only', timed: false },
];
export const reciterOf = (id: string) => RECITERS.find((r) => r.id === id) ?? RECITERS[0];
const three = (n: number) => String(n).padStart(3, '0');
export const audioUrl = (reciter: string, i: number) => { const p = place(i); return `https://everyayah.com/data/${reciter}/${three(p.s)}${three(p.a)}.mp3`; };

// --- when each word is said
const timing = new Map<string, Promise<(i: number) => Seg[]>>();
export function timings(id: string): Promise<(i: number) => Seg[]> {
  const r = reciterOf(id);
  if (!r.timed) return Promise.resolve(() => []);
  let t = timing.get(id);
  if (!t) {
    t = fetch(new URL(`data/timing/${id}.bin`, document.baseURI.split('#')[0])).then((x) => { if (!x.ok) throw new Error('no timings'); return x.arrayBuffer(); }).then((buf) => {
      const b = new Uint8Array(buf);
      let p = 0;
      const u = () => { let n = 0, k = 1, c: number; do { c = b[p++]; n += (c & 127) * k; k *= 128; } while (c > 127); return n; };
      const z = () => { const n = u(); return n % 2 ? -(n + 1) / 2 : n / 2; };
      const all: Seg[][] = [];
      while (p < b.length) {
        const n = u(), g: Seg[] = [];
        let w = 0, t0 = 0;
        for (let i = 0; i < n; i++) { const a = w + z(), c = a + u(), s = t0 + z(), e = s + u(); g.push([a, c, s / 100, e / 100]); w = c; t0 = e; }
        all.push(g);
      }
      return (i: number) => all[i] ?? [];
    });
    t.catch(() => timing.delete(id));
    timing.set(id, t);
  }
  return t;
}
