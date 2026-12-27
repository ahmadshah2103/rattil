import { useEffect, useRef } from 'react';
import { lamps, sounding, still, type Hue } from './strand.ts';

export type Mood = 'rest' | 'play' | 'live' | 'busy';
/** How strong the light is after v counts of n: a step on every count, that settles before the next one. */
const swell = (n: number, v: number) => {
  if (n < 2) return 0.55 + 0.45 * Math.exp(-v * 2.4);
  const c = Math.floor(v), t = Math.min(1, (v - c) * 1.6);
  return 0.6 + (0.4 * Math.min(n, c + t * t * (3 - 2 * t))) / Math.max(3, n);
};

/** Light at the foot of the page, in the colour of the sound that is held right now. It grows with every count and is gone in silence.
 *  Only the place and the strength of a few soft discs change, so it costs next to nothing. */
export function Glow({ mood, level, sound = null }: { mood: Mood; level?: () => number; /** What sounds, where no pill shows it. */ sound?: { hue: Hue; v: number; n: number } | null }) {
  const host = useRef<HTMLDivElement>(null), now = useRef({ mood, level, sound }), wake = useRef(() => {});
  now.current = { mood, level, sound };
  useEffect(() => { wake.current(); }, [mood]);
  useEffect(() => {
    const box = host.current!, page = box.parentElement!, slots = [...box.querySelectorAll<HTMLElement>('.slot')].map((el) => ({ el, hue: '', a: 0, lobes: [...el.children] as HTMLElement[] }));
    let raf = 0, last = 0, t = 0, use = 0, loud = 0, tone = '', lit = false;
    const paint = (time: number) => {
      const dt = Math.min(0.05, last ? (time - last) / 1000 : 0.016), { mood: m, level: read, sound: own } = now.current, calm = !!still?.matches, w = box.clientWidth, h = box.clientHeight;
      last = time; t += dt;
      const said = m === 'live' ? read?.() ?? 0 : 0;
      loud += (said - loud) * Math.min(1, dt * (said > loud ? 14 : 5));
      const at = sounding.on && sounding.hue ? { hue: sounding.hue, v: sounding.v, n: sounding.n } : own;
      let hue: string = at?.hue ?? '', goal = 0;
      if (m === 'busy') { slots.forEach((s, i) => { const f = i ? 'dusk' : 'dawn'; if (s.hue !== f && s.a < 0.06) { s.hue = f; s.el.dataset.f = f; } }); hue = ''; goal = 0.62; }
      else if (at) goal = swell(at.n, at.v) * (m === 'play' ? 0.88 : 1);
      else if (m === 'live') { hue = 'none'; goal = 0.16 + 0.5 * loud; }
      else if (m === 'play') { hue = 'none'; goal = 0.14; }
      if (hue && slots[use].hue !== hue) { // the colour that was there fades out in one slot while the new one comes up in the other
        use = slots[0].a <= slots[1].a ? 0 : 1;
        slots[use].hue = hue; slots[use].el.dataset.f = hue;
      }
      let left = 0;
      slots.forEach((s, i) => {
        const all = s.hue === 'dawn' || s.hue === 'dusk', want = m === 'busy' ? (all ? goal + 0.3 * Math.sin(t * 1.9 + i * Math.PI) : 0) : i === use && !all ? goal : 0;
        s.a += (want - s.a) * (1 - Math.exp(-dt / (m === 'busy' ? 0.3 : want > s.a ? 0.13 : goal > 0.2 && hue !== 'none' ? 0.11 : 0.42)));
        left = Math.max(left, s.a);
        s.el.style.opacity = s.a.toFixed(3);
        const sway = calm ? 0 : 1, up = 0.62 + 0.3 * s.a + 0.08 * loud, wide = Math.max(w * 0.98, Math.min(w * 1.3, 420));
        s.lobes.forEach((l, j) => {
          const side = j ? 1 : -1, x = w * (0.5 + side * (0.2 + (m === 'busy' ? 0.12 : 0.03) * sway * Math.sin(t * 0.7 + j * 2 + i))), sx = (wide * (1 + 0.06 * sway * Math.sin(t * 0.9 + j * 1.7))) / 100, sy = (h * up * (j ? 0.9 : 1.04) * (1 + 0.06 * sway * Math.sin(t * 1.3 + j * 2.6 + i))) / 50;
          l.style.transform = `translate(${x.toFixed(1)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
        });
      });
      // While it is bright, the words on it take the full colour of the text.
      const on = goal > 0.2 || (lit && left > 0.04);
      if (on !== lit) { lit = on; box.toggleAttribute('data-on', on); }
      const c = slots[use].hue && goal > 0.02 ? slots[use].hue : '';
      if (c !== tone) { tone = c; if (c && c !== 'none') page.style.setProperty('--glow', `var(--r-${c}, var(--${c}))`); else page.style.removeProperty('--glow'); }
      if (goal > 0 || left > 0.004) raf = requestAnimationFrame(paint);
      else { raf = 0; for (const s of slots) { s.a = 0; s.hue = ''; s.el.style.opacity = '0'; } }
    };
    const go = wake.current = () => { if (!raf) { last = 0; raf = requestAnimationFrame(paint); } };
    lamps.add(go); go();
    return () => { cancelAnimationFrame(raf); lamps.delete(go); page.style.removeProperty('--glow'); };
  }, []);
  return <div ref={host} className="glow" aria-hidden="true"><div className="slot"><i /><i /></div><div className="slot"><i /><i /></div></div>;
}
