import { useEffect, useRef } from 'react';
import { smooth, type P } from './curve.ts';

export type BlobMode = 'rest' | 'live' | 'busy';
const N = 10, C = 80;

/** A soft shape behind a round button: it swells with the voice, leans towards the pointer and gives when pressed. */
export function Blob({ level, mode }: { level: () => number; mode: BlobMode }) {
  const host = useRef<SVGSVGElement>(null), front = useRef<SVGPathElement>(null), back = useRef<SVGPathElement>(null);
  const live = useRef({ level, mode });
  live.current = { level, mode };
  useEffect(() => {
    const button = host.current?.closest('button');
    if (!button) return;
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let id = 0, before = 0, t = Math.random() * 9, loud = 0, give = 0, down = false, frame = 0;
    let x = 0, y = 0, tx = 0, ty = 0;
    const draw = (radius: number, wave: number, lean: number, turn: number) => {
      const far = Math.hypot(x, y), to = Math.atan2(y, x), out: P[] = [];
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2;
        const w = 0.5 * Math.sin(2 * a + t * 1.1 + turn) + 0.34 * Math.sin(3 * a - t * 1.5 + turn * 2) + 0.16 * Math.sin(5 * a + t * 2.1);
        const r = radius * (1 + wave * w) + lean * far * Math.max(0, Math.cos(a - to)) ** 2;
        out.push([C + r * Math.cos(a) * (1 + give * 0.1), C + r * Math.sin(a) * (1 - give * 0.13)]);
      }
      return smooth(out);
    };
    const step = (now: number) => {
      id = requestAnimationFrame(step);
      const { level: read, mode: m } = live.current;
      if (m === 'rest' && !far() && frame++ % 2) return; // at rest, half the frames are plenty
      const dt = Math.min(0.05, (now - before) / 1000 || 0.016);
      before = now;
      const want = m === 'live' ? read() : 0;
      loud += (want - loud) * Math.min(1, dt * (want > loud ? 22 : 7));
      x += (tx - x) * Math.min(1, dt * 9); y += (ty - y) * Math.min(1, dt * 9);
      give += ((down ? 1 : 0) - give) * Math.min(1, dt * 18);
      if (!calm) t += dt * (m === 'busy' ? 3.4 : 0.9 + loud * 3.2);
      const wave = calm ? 0 : m === 'busy' ? 0.075 : 0.035 + loud * 0.1, lean = calm ? 0 : 9;
      front.current?.setAttribute('d', draw(m === 'busy' ? 35 : 39, wave, lean, 0));
      back.current?.setAttribute('d', draw(39 + (m === 'live' ? 5 + loud * (calm ? 8 : 15) : 4), wave * 1.7, lean * 1.5, 1.9));
    };
    const far = () => Math.abs(tx) + Math.abs(ty) + Math.abs(x) + Math.abs(y) > 0.02 || down;
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const r = button.getBoundingClientRect(), dx = (e.clientX - r.left) / r.width - 0.5, dy = (e.clientY - r.top) / r.height - 0.5, d = Math.hypot(dx, dy);
      const pull = d < 1.7 ? Math.min(1, (1.7 - d) * 1.4) / Math.max(d, 0.35) : 0;
      tx = dx * pull; ty = dy * pull;
    };
    const press = () => { down = true; }, release = () => { down = false; }, leave = () => { tx = ty = 0; };
    addEventListener('pointermove', move, { passive: true }); addEventListener('pointerup', release); addEventListener('pointercancel', release);
    document.addEventListener('pointerleave', leave); button.addEventListener('pointerdown', press);
    id = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(id);
      removeEventListener('pointermove', move); removeEventListener('pointerup', release); removeEventListener('pointercancel', release);
      document.removeEventListener('pointerleave', leave); button.removeEventListener('pointerdown', press);
    };
  }, []);
  return <svg ref={host} className={`blob ${mode}`} viewBox="0 0 160 160" aria-hidden="true"><path ref={back} className="aura" /><path ref={front} className="core" /></svg>;
}
