// Puts a result into words: one thing to polish first, and the rest after it.
import { isOpener, type Reading, type Rule } from './tajweed/phonetize.ts';
import type { Word } from './tajweed/text.ts';
import type { HoldResult, Result } from './engine/judge.ts';
import { letterOf, SOUND } from './letters.ts';
import { RULES } from './rules.ts';
import { M, TANWIN, told, twin, type Text, type Twin } from './told.ts';

export interface Tip {
  kind: 'skipped' | 'changed' | 'unfinished' | 'vowel' | 'letter' | 'hum' | 'bounce' | 'hold' | 'stop' | 'extra';
  /** Word range it is about, and which of these words, if not all. */
  w: number;
  w1: number;
  only?: number[];
  title: Text;
  /** What to do about it, where the title does not say so already. */
  body: Text;
  rule?: Rule;
  hold?: HoldResult;
  weight: number;
}
const VOWELS = 'aiueāīūē';
const n1 = (x: number) => { const r = Math.round(x); return r < 1 ? 'less than one count' : `about ${r} ${r === 1 ? 'count' : 'counts'}`; };
/** Keeps a word with a hyphen on one line. */
const whole = (s: string) => s.replace(/-/g, '-\u2060');

/** The model's signs for sounds, the way they are written. */
const WRITTEN: Record<string, string> = { ں: 'ن', '۾': 'م', ٲ: 'ء', ۥ: 'و', ۦ: 'ي', '\u064E': '\u0640\u064E', '\u064F': '\u0640\u064F', '\u0650': '\u0640\u0650', '\u06EA': '\u0640\u06EA' };
const written = (s: string) => WRITTEN[s] ?? s;
/** The letter that carries a long vowel, or hums. */
const CARRIER: Record<string, string> = { ā: 'ا', ē: 'ا', ū: 'و', ī: 'ي', w: 'و', y: 'ي' };
const LONG: Record<string, [string, string]> = { ا: ['\u064E', ''], ۥ: ['\u064F', 'و'], ۦ: ['\u0650', 'ي'] };
/** A letter with a vowel sign. A hamza takes the seat that goes with its vowel. */
const voiced = (base: string, v: string) => { const [short, rest] = LONG[v] ?? [v, '']; return (/[ءأإؤئٱآ]/.test(base) ? (short === '\u0650' ? 'إ' : 'أ') : base) + short + rest; };
/** The n of a doubled vowel sign is not written as a letter. `la`: how it is heard here. */
const nun = (w: Word | undefined, c: number, la = 'n'): Twin => { const k = w?.clusters[c]; return w && k && /[\u064B-\u064D\u08F0-\u08F2]/.test(w.text.slice(k.from, k.to)) ? TANWIN : twin(la, k?.base ?? 'ن'); };
/** Whether a tip is about this word. */
export const isAbout = (t: Tip, w: number) => w >= t.w && w <= t.w1 && (!t.only || t.only.includes(w));
/** Some words in a row, as they are quoted. */
const quote = (ws: Word[], r: Reading, a: number, b = a, more = ''): Twin => twin(`${r.words.slice(a, b + 1).map((w) => whole(w.say)).join(' ')}${more}`, `${ws.slice(a, b + 1).map((w) => w.text).join(' ')}${more && ` ${more}`}`);

export function tips(ws: Word[], r: Reading, res: Result): Tip[] {
  const out: Tip[] = [];
  const say = (a: number, b = a) => quote(ws, r, a, b);
  const cl = (w: number, c: number) => r.words[w]?.clusters[c]?.say ?? '';

  // words
  for (let w = 0; w < res.words.length; w++) {
    const x = res.words[w];
    if (x.status === 'missed') {
      let z = w;
      while (res.words[z + 1]?.status === 'missed') z++;
      out.push({ kind: 'skipped', w, w1: z, weight: 100, title: told`You skipped ${say(w, z)}`, body: '' });
      w = z;
    } else if (x.status === 'unsaid') {
      const rest = res.words.length - w;
      out.push({ kind: 'unfinished', w, w1: res.words.length - 1, weight: 92, title: `${rest === 1 ? 'One word' : `${rest} words`} left`, body: told`Next: ${quote(ws, r, w, w + Math.min(4, rest) - 1, rest > 4 ? '…' : '')}` });
      break;
    } else if (x.named && ws[w].clusters[x.named.c]) {
      const n = ws[w].clusters.length, { c, heard } = x.named, base = ws[w].clusters[c].base, called = (ar: string) => twin(letterOf(ar)?.name ?? ar, ar);
      out.push({
        kind: 'letter', w, w1: w, weight: 91, body: '',
        title: heard ? told`The ${c === n - 1 && n > 1 ? 'last' : ['first', 'second', 'third', 'fourth', 'fifth'][c]} letter of ${say(w)} is ${called(base)}, not ${called(heard)}` : told`In ${say(w)}, the letter ${called(base)} did not come through`,
      });
    } else if (x.status === 'changed') {
      out.push({ kind: 'changed', w, w1: w, weight: 90, title: told`${say(w)} came out differently`, body: 'Say it slowly, on its own.' });
    }
    // The letters that open some surahs are said by their names, so there is no single letter or vowel to point at.
    const opener = !!ws[w] && isOpener(ws[w]);
    if (opener && x.letters.some((l) => l.kind === 'vowel' || l.kind === 'letter')) out.push({ kind: 'letter', w, w1: w, weight: 62, title: told`Say the letters of ${say(w)} by their names`, body: '' });
    for (const l of x.letters) {
      const here = cl(w, l.c), base = ws[w]?.clusters[l.c]?.base ?? '', want = SOUND[l.expected] ?? '', got = SOUND[l.heard] ?? '';
      if (opener && (l.kind === 'vowel' || l.kind === 'letter')) continue;
      if (l.kind === 'vowel') {
        const lead = [...here].filter((ch) => !VOWELS.includes(ch)).join('').replace(/(.)\1/, '$1');
        out.push({
          kind: 'vowel', w, w1: w, weight: 82,
          title: got ? told`In ${say(w)}, say ${twin(lead + want, voiced(base, l.expected))}, not ${twin(lead + got.replace('ā', 'a'), voiced(base, l.heard))}` : told`In ${say(w)}, the vowel of ${twin(lead + want, voiced(base, l.expected))} went missing`,
          body: '',
        });
      } else if (l.kind === 'letter') {
        const how = letterOf(l.expected)?.how, asked = twin(want, written(l.expected));
        out.push({
          kind: 'letter', w, w1: w, weight: 62 + (l.sure > 0.97 ? 4 : 0),
          title: got ? told`In ${say(w)}, the ${asked} sounded like ${twin(got, written(l.heard))}` : told`In ${say(w)}, the ${asked} did not come through`,
          body: how ?? '',
        });
      } else if (l.kind === 'bounce') {
        out.push({ kind: 'bounce', w, w1: w, rule: 'qalqalah', weight: 48, title: told`Let the ${want === 'n' || !here ? 'last letter' : twin([...here].filter((c) => !VOWELS.includes(c)).join('').slice(-2).replace(/^(.)\1$/, '$1'), base)} of ${say(w)} bounce`, body: 'A short echo, without a vowel.' });
      } else if (l.kind === 'nasal') {
        const rule = r.words[w].clusters[l.c]?.marks.find((m) => ['ikhfa', 'iqlab', 'ikhfa_shafawi', 'ghunnah', 'idgham_ghunnah', 'idgham_shafawi'].includes(m.rule))?.rule ?? 'ikhfa', n = nun(ws[w], l.c);
        out.push({
          kind: 'hum', w, w1: w, rule, weight: 58,
          title: rule === 'iqlab' ? told`Turn the ${n} of ${say(w)} into a hummed ${M}` : rule === 'ikhfa' ? told`Let the ${n} of ${say(w)} fade into a hum` : told`Let ${say(w)} hum`,
          body: rule === 'ikhfa' ? 'Keep the tongue off the roof of the mouth, and hum for two counts.' : RULES[rule].what,
        });
      }
    }
    if (x.status === 'ok') for (const h of x.holds) {
      if (h.verdict === 'ok' || (h.kind === 'nasal' && x.letters.some((l) => l.kind === 'nasal' && l.c === h.c))) continue;
      const la = ([...cl(w, h.c)].filter((c) => 'āīūē'.includes(c)).pop()) ?? ([...cl(w, h.c)].filter((c) => 'nmwy'.includes(c)).pop() ?? 'n');
      const letter = h.kind === 'nasal' ? nun(ws[w], h.c, la) : twin(la, opener ? ws[w].clusters[h.c].base : CARRIER[la] ?? la);
      const off = Math.min(1, Math.abs(h.target - h.counts) / h.target), body = `Yours lasted ${n1(h.counts)}.`;
      if (h.kind === 'nasal') {
        out.push({
          kind: 'hold', w, w1: w, rule: h.rule, hold: h, weight: h.verdict === 'short' ? 44 + 20 * off : 20,
          title: h.verdict === 'short' ? told`Let the ${letter} of ${say(w)} hum for 2 counts` : told`Shorten the hum on ${say(w)}`, body,
        });
      } else if (h.verdict === 'short') {
        const free = h.allowed.length > 1 && h.allowed[0] === 2;
        out.push({
          kind: 'hold', w, w1: w, rule: h.rule, hold: h, weight: (h.target >= 4 ? 46 : 36) + 34 * off,
          title: told`Hold the ${letter} of ${say(w)} for ${free ? 'at least 2' : h.target} counts`, body,
        });
      } else {
        out.push({
          kind: 'hold', w, w1: w, rule: h.rule, hold: h, weight: 26 + 10 * Math.min(1, off / 2),
          title: told`Keep the ${letter} of ${say(w)} to ${h.target} counts`, body,
        });
      }
    }
  }
  for (const e of res.extra) if (e.after >= 0 && e.after < ws.length - 1) {
    out.push({ kind: 'extra', w: e.after, w1: e.after, weight: 70, title: told`Something was added after ${say(e.after)}`, body: '' });
  }
  res.breaths.forEach((b, i) => {
    const next = res.breaths[i + 1];
    if (!next || next.from !== b.to + 1) return;
    const p = ws[b.to].pause;
    if (/[\u06D6-\u06D8\u06DA\u06DB]/.test(p) || ws[b.to].sakt) return;
    out.push({
      kind: 'stop', w: b.to, w1: b.to, weight: 24, title: told`You stopped at ${say(b.to)}`,
      body: 'Go back a word or two, then go on.',
    });
  });
  return together(out, say).sort((a, b) => b.weight - a.weight || a.w - b.w);
}

/** So many words are named one by one. */
const NAMED = 3;
/** The same thing about several words is said once: who holds one vowel too long mostly does that with all of its kind. */
function together(all: Tip[], say: (w: number) => Twin): Tip[] {
  const groups = new Map<string, Tip[]>(), out: Tip[] = [];
  for (const t of all) {
    const h = t.hold;
    if (!h) { out.push(t); continue; }
    const key = `${h.rule}/${h.verdict}/${h.target}`;
    groups.set(key, [...(groups.get(key) ?? []), t]);
  }
  for (const ts of groups.values()) {
    const only = [...new Set(ts.map((t) => t.w))];
    if (only.length < 2) { out.push(...ts); continue; }
    const h = ts.reduce((a, b) => (Math.abs(b.hold!.counts - b.hold!.target) > Math.abs(a.hold!.counts - a.hold!.target) ? b : a)).hold!, free = h.allowed.length > 1 && h.allowed[0] === 2;
    const named = only.slice(0, NAMED).map((w) => say(w)), more = only.length - named.length;
    const list = told`${named.slice(0, more ? undefined : -1).flatMap((x, i) => (i ? [', ', x] : [x]))} and ${more ? `${more} more` : named[named.length - 1]}`;
    out.push({
      kind: 'hold', w: only[0], w1: only[only.length - 1], only, rule: h.rule, hold: h, weight: Math.max(...ts.map((t) => t.weight)) + 2, body: `Yours lasted up to ${Math.round(Math.max(...ts.map((t) => t.hold!.counts)))} counts.`,
      title: h.verdict === 'long' ? (h.kind === 'nasal' ? told`Shorten the hum on ${list}` : told`Keep ${list} to ${h.target} counts`)
        : h.kind === 'nasal' ? told`Let ${list} hum for 2 counts` : told`Hold ${list} for ${free ? 'at least 2' : h.target} counts`,
    });
  }
  return out;
}
