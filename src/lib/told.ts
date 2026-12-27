// Sentences that quote Arabic. Whatever they quote is there in Arabic letters, and how it is read stands beside it for those who want that.
// Nothing is ever quoted in transliteration alone.

/** Something quoted: how it is read, and as it is written. */
export interface Twin { la: string; ar: string }
export type Text = string | (string | Twin)[];
export const twin = (la: string, ar: string): Twin => ({ la, ar });

export const isText = (x: unknown): x is Text => typeof x === 'string' || (Array.isArray(x) && x.every((y: unknown) => typeof y === 'string' || (typeof y === 'object' && y !== null && typeof (y as Twin).la === 'string' && typeof (y as Twin).ar === 'string')));

/** Puts a sentence together, as in told`Hold ${word} for ${4} counts`. */
export function told(parts: TemplateStringsArray, ...values: (Text | Twin | number)[]): Text {
  const out: (string | Twin)[] = [];
  const add = (x: Text | Twin | number): void => {
    if (Array.isArray(x)) { x.forEach(add); return; }
    if (typeof x === 'object') { out.push(x); return; }
    const last = out[out.length - 1];
    if (typeof last === 'string') out[out.length - 1] = last + x; else out.push(String(x));
  };
  parts.forEach((t, i) => { add(t); if (i < values.length) add(values[i]); });
  return out;
}
/** The sentence as plain text. */
export const plain = (t: Text): string => (typeof t === 'string' ? t : t.map((x) => (typeof x === 'string' ? x : x.ar)).join(''));

/** Letters and vowel signs that the texts speak of. The signs go by their names, as they are too small to be told apart in a line of text. */
export const N = twin('n', 'ن'), M = twin('m', 'م'), B = twin('b', 'ب'), L = twin('l', 'ل'), R = twin('r', 'ر'), W = twin('w', 'و'), Y = twin('y', 'ي');
export const A = twin('fatḥah', 'فَتْحَة'), I = twin('kasrah', 'كَسْرَة'), U = twin('ḍammah', 'ضَمَّة'), TANWIN = twin('tanwīn', 'تَنْوِين');
