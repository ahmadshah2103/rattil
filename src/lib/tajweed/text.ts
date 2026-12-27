// Reads the Tanzil Uthmani text (v1.1) into words and letter clusters.
// The text itself is never altered: every cluster is a [from, to) slice of the original word.

export const MARK = {
  fathatan: '\u064B', dammatan: '\u064C', kasratan: '\u064D',
  fatha: '\u064E', damma: '\u064F', kasra: '\u0650',
  shadda: '\u0651', sukun: '\u0652', madda: '\u0653',
  hamzaAbove: '\u0654', dagger: '\u0670',
  zero: '\u06DF', // small high rounded zero: the letter is never said
  rect: '\u06E0', // small high upright zero: said only when stopping on it
  meemHigh: '\u06E2', meemLow: '\u06ED',
  seenHigh: '\u06DC', seenLow: '\u06E3',
  yehHigh: '\u06E7', noonHigh: '\u06E8',
  imala: '\u06EA', ishmam: '\u06EB', tashil: '\u06EC',
} as const;

const TATWEEL = '\u0640';
const RUB = '\u06DE';
const SAJDAH = '\u06E9';
export const SMALL_WAW = '\u06E5';
export const SMALL_YEH = '\u06E6';

/** Pause signs, in their own token in the Tanzil file. */
export const PAUSE: Record<string, { id: StopId; label: string }> = {
  '\u06D8': { id: 'must', label: 'Stop here' },
  '\u06DA': { id: 'may', label: 'Stop or go on' },
  '\u06D7': { id: 'better-stop', label: 'Better to stop' },
  '\u06D6': { id: 'better-go', label: 'Better to go on' },
  '\u06D9': { id: 'no', label: 'Do not stop here' },
  '\u06DB': { id: 'pair', label: 'Stop at one of the two' },
  '\u06DC': { id: 'sakt', label: 'A short silence, without a breath' },
};
export type StopId = 'must' | 'may' | 'better-stop' | 'better-go' | 'no' | 'pair' | 'sakt';
/** The signs written after a word, in the order of the text. */
export const signs = (w: Pick<Word, 'sakt' | 'pause'>) => (w.sakt ? MARK.seenHigh : '') + w.pause;

const isMark = (ch: string) => {
  const c = ch.codePointAt(0)!;
  return (c >= 0x064b && c <= 0x0655) || c === 0x0670 || (c >= 0x06d6 && c <= 0x06dc) ||
    (c >= 0x06df && c <= 0x06e4) || c === 0x06e7 || c === 0x06e8 || (c >= 0x06ea && c <= 0x06ed);
};

export interface Cluster {
  from: number;
  to: number;
  base: string;
  marks: string;
}

export interface Word {
  /** The word as written, without its pause sign. */
  text: string;
  /** How the text goes on after it. */
  next: string;
  clusters: Cluster[];
  /** Pause sign characters that follow the word, as written. */
  pause: string;
  /** A short breathless pause (sakt) follows this word. */
  sakt: boolean;
  /** The verse has a rub-al-hizb sign before this word. */
  rub: boolean;
  /** The verse has a sajdah sign after this word. */
  sajdah: boolean;
  /** Its letters are said by their names, though no surah begins with them. */
  named?: boolean;
}

export function clusters(text: string): Cluster[] {
  const out: Cluster[] = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (isMark(ch) && out.length) {
      const c = out[out.length - 1];
      c.marks += ch;
      c.to = i + 1;
    } else out.push({ from: i, to: i + 1, base: ch, marks: '' });
  }
  // A bare tatweel only stretches the letter before it.
  return out.reduce<Cluster[]>((acc, c) => {
    if (c.base === TATWEEL && !c.marks && acc.length) acc[acc.length - 1].to = c.to;
    else acc.push(c);
    return acc;
  }, []);
}

export function words(verse: string): Word[] {
  const out: Word[] = [];
  let rub = false;
  for (const tok of verse.split(/\s+/)) {
    if (!tok) continue;
    if (tok === RUB) { rub = true; continue; }
    if (tok === SAJDAH) { if (out.length) out[out.length - 1].sajdah = true; continue; }
    if ([...tok].every(isMark)) {
      const w = out[out.length - 1];
      if (w) {
        if (tok === MARK.seenHigh) w.sakt = true;
        else w.pause += tok;
      }
      continue;
    }
    if (out.length) out[out.length - 1].next = tok;
    out.push({ text: tok, next: '', clusters: clusters(tok), pause: '', sakt: false, rub, sajdah: false });
    rub = false;
  }
  return out;
}

/** Tanzil writes the basmala at the head of verse 1 (all surahs but 1 and 9). Split it off, unchanged. */
export function splitBasmala(surah: number, ayah: number, verse: string): { basmala: string; text: string } {
  if (ayah !== 1 || surah === 1 || surah === 9) return { basmala: '', text: verse };
  const parts = verse.split(' ');
  return { basmala: parts.slice(0, 4).join(' '), text: parts.slice(4).join(' ') };
}

/** Words back to text, pause signs included. */
export const spell = (ws: Word[]) => ws.map((w) => w.text + (w.sakt ? ' \u06DC' : '') + (w.pause ? ` ${w.pause}` : '')).join(' ');
