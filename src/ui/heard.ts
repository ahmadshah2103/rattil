// The listening model hears a kept recording again, for the page on which recordings are reviewed (lib/review/lengths.ts).
import { useEffect, useState } from 'react';
import { analyse, engineState, watchEngine } from '../lib/engine/client.ts';
import { wordsOf } from '../lib/quran.ts';
import { heardIn, runsOf, soundIn, type Heard } from '../lib/review/lengths.ts';
import { pcmOf, type Rec } from '../lib/review/recs.ts';
import { spell } from '../lib/tajweed/text.ts';

/** So many recordings stay known. */
const KEEP = 300;
const known = new Map<string, Heard[]>();
/** Goes through one part. Null when there is nothing in it, or when the model does not work here: then nobody waits for it. */
const ask = (verse: string, r: Rec, part: Float32Array) => new Promise<Awaited<ReturnType<typeof analyse>>>((ok) => {
  const off = watchEngine(() => { if (engineState().status === 'failed') { off(); ok(null); } });
  analyse([verse], r.s.way, part).then((x) => { off(); ok(x); }, () => { off(); ok(null); });
});
const failed = () => engineState().status === 'failed';
async function hear(r: Rec, still: () => boolean): Promise<Heard[] | null> {
  const pcm = await pcmOf(r), runs = runsOf(r.s), out: Heard[] = [];
  if (!pcm) return [];
  for (const [k, x] of runs.entries()) {
    if (!still()) return null;
    const { pcm: part, at } = soundIn(pcm, runs, k);
    if (part.length < 8000) continue;
    const res = await ask(spell(wordsOf(x.v).slice(x.from, x.to + 1)), r, part), h = heardIn(r.key, x, at, res);
    if (failed()) return null;
    if (h) out.push(h);
  }
  known.set(r.key, out);
  if (known.size > KEEP) known.delete(known.keys().next().value!);
  return out;
}
/** What was heard in each of these recordings, as far as that is known by now. The first ones come first. */
export function useHeard(list: Rec[]): Map<string, Heard[]> {
  const [, more] = useState(0), keys = list.map((r) => r.key).join(' ');
  useEffect(() => {
    let live = true;
    void (async () => { for (const r of list) { if (!live) return; if (known.has(r.key)) continue; const x = await hear(r, () => live).catch(() => null); if (live) more((n) => n + 1); if (!x && failed()) return; } })();
    return () => { live = false; };
  }, [keys]); // eslint-disable-line react-hooks/exhaustive-deps
  return new Map(list.flatMap((r) => { const x = known.get(r.key); return x ? [[r.key, x] as const] : []; }));
}
