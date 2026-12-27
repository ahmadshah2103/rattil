import { useEffect, useRef, type MouseEvent } from 'react';
import { SPOTS, type Spot } from '../lib/letters.ts';
import { smooth, type P } from './curve.ts';

/** The tongue at rest: twelve points, from the tip along its back, down the root and forward again underneath. */
const REST: P[] = [[182, 302], [200, 276], [240, 258], [290, 250], [345, 254], [388, 282], [404, 330], [406, 390], [384, 430], [310, 408], [240, 372], [194, 336]];
/** What moves for each place: point number and where it goes. */
const MOVES: Partial<Record<Spot, Record<number, P>>> = {
  teeth: { 0: [156, 298], 1: [186, 282], 2: [236, 266] },
  roots: { 0: [176, 270], 1: [198, 262], 2: [240, 262] },
  whistle: { 0: [178, 310], 1: [192, 270], 2: [234, 250] },
  'tip-n': { 0: [192, 252], 1: [214, 254], 2: [252, 264] },
  edge: { 0: [210, 239], 1: [234, 250], 2: [264, 262], 11: [204, 328] },
  'tip-r': { 0: [232, 231], 1: [256, 246], 2: [284, 256], 3: [312, 252], 11: [210, 322] },
  side: { 1: [200, 262], 2: [240, 242], 3: [290, 232], 4: [345, 240] },
  middle: { 1: [204, 268], 2: [242, 236], 3: [292, 214], 4: [348, 234] },
  'back-front': { 3: [296, 250], 4: [348, 220], 5: [394, 266] },
  back: { 3: [292, 262], 4: [346, 242], 5: [394, 242], 6: [414, 318] },
  'throat-top': { 4: [346, 252], 5: [398, 256], 6: [424, 312], 7: [416, 388] },
  'throat-mid': { 5: [392, 286], 6: [420, 340], 7: [432, 398] },
  open: { 1: [202, 290], 2: [240, 280], 3: [290, 274], 4: [345, 272] },
};
/** Heavy letters raise the back of the tongue as well. */
const HEAVY: Record<number, P> = { 4: [350, 234], 5: [394, 258], 6: [412, 322] };
const shape = (spot: Spot | null, heavy: boolean): P[] => REST.map((p, i) => (spot && MOVES[spot]?.[i]) || (heavy && HEAVY[i]) || p);

const AT: Record<Spot, P> = {
  lips: [113, 290], 'lip-teeth': [146, 304], teeth: [162, 292], whistle: [178, 316], roots: [175, 262], 'tip-n': [195, 243], edge: [215, 230], 'tip-r': [238, 219], middle: [292, 208],
  side: [264, 288], 'back-front': [350, 213], back: [394, 233], 'throat-top': [452, 296], 'throat-mid': [446, 398], 'throat-low': [440, 512], nose: [300, 158], open: [300, 238],
};
const JAW: Partial<Record<Spot, string>> = { lips: 'translate(0px, -12px)', 'lip-teeth': 'translate(12px, -8px)', open: 'translate(0px, 8px)' };

/** The mouth from the side. The tongue moves to the place that is chosen. */
export function MouthSide({ spot, heavy = false, nasal = false, onPick, label }: { spot: Spot | null; heavy?: boolean; nasal?: boolean; onPick?: (s: Spot) => void; label?: string }) {
  const tongue = useRef<SVGPathElement>(null), now = useRef<P[]>(shape(spot, heavy));
  useEffect(() => {
    const from = now.current, to = shape(spot, heavy), t0 = performance.now(), ms = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 420;
    let id = 0;
    const f = (t: number) => {
      const x = Math.min(1, Math.max(0, (t - t0) / ms)), e = 1 - (1 - x) ** 3;
      now.current = from.map((p, i) => [p[0] + (to[i][0] - p[0]) * e, p[1] + (to[i][1] - p[1]) * e]);
      tongue.current?.setAttribute('d', smooth(now.current));
      if (x < 1) id = requestAnimationFrame(f);
    };
    id = requestAnimationFrame(f);
    return () => cancelAnimationFrame(id);
  }, [spot, heavy]);
  const at = spot ? AT[spot] : null;
  const pins = (Object.keys(AT) as Spot[]).filter((s) => s !== 'open' && s !== spot);
  // The points are small and close together, so a tap near one goes to the nearest.
  const near = (e: MouseEvent<SVGSVGElement>) => {
    const box = e.currentTarget, m = box.getScreenCTM();
    if (!onPick || !m) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()), far = (s: Spot) => Math.hypot(AT[s]![0] - p.x, AT[s]![1] - p.y);
    const best = pins.reduce((a, b) => (far(b) < far(a) ? b : a));
    if (far(best) < 42) onPick(best);
  };
  return (
    <svg className="mouth" viewBox="70 60 500 480" role={onPick ? 'group' : 'img'} aria-label={label ?? 'The mouth and throat from the side'} onClick={onPick && near} style={onPick && { cursor: 'pointer' }}>
      <defs>
        <linearGradient id="mouth-fade" x1="0" x2="1"><stop offset=".72" stopColor="#fff" /><stop offset="1" stopColor="#000" /></linearGradient>
        <linearGradient id="mouth-drop" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#000" /><stop offset=".16" stopColor="#fff" /><stop offset=".86" stopColor="#fff" /><stop offset="1" stopColor="#000" /></linearGradient>
        <mask id="mouth-mask"><rect x="70" y="60" width="500" height="480" fill="url(#mouth-fade)" /><rect x="70" y="60" width="500" height="480" fill="url(#mouth-drop)" style={{ mixBlendMode: 'multiply' }} /></mask>
      </defs>
      <g mask="url(#mouth-mask)">
        <path className="flesh" d="M236 40C222 66 196 92 168 124C142 152 104 168 96 188C92 204 112 210 134 212C138 226 130 240 116 252C100 264 104 282 124 285C140 286 148 276 150 262L172 262C184 244 204 232 226 222C270 202 330 202 372 220C404 234 424 262 428 296C430 308 442 306 442 294C442 254 434 228 420 208L468 200L470 236C474 330 472 440 470 560L620 560L620 40Z" />
        <path className="air" d="M470 236C469 206 462 186 442 168C400 134 300 128 226 146C170 160 126 186 116 209L133 213C146 215 166 212 184 202C240 172 330 170 388 192C410 200 426 216 434 236" />
        {nasal && <path className="breath" d="M452 280C452 200 400 158 300 158C220 158 160 178 118 214" />}
        <g className="jaw" style={{ transform: spot ? JAW[spot] : undefined }}>
          <path className="flesh" d="M126 296C104 294 100 312 116 326C128 336 128 350 122 364C116 388 126 410 156 418C200 428 262 424 292 446C308 460 312 510 312 560L414 560L412 470C412 444 402 432 384 428C330 420 240 396 186 350C176 342 172 336 172 328L151 328C149 308 142 297 126 296Z" />
          <path className="tooth" d="M152 332C151 314 155 304 162 301C169 305 173 318 172 332Z" />
        </g>
        <path className="flesh" d="M410 446C414 426 424 408 432 402C432 420 424 440 416 452Z" />
        <path className="flesh" d="M412 502L432 511L412 520ZM470 502L450 511L470 520Z" />
        <path ref={tongue} className="tongue" d={smooth(now.current)} />
        <path className="tooth" d="M151 257L172 260C173 274 169 288 162 295C155 292 151 276 151 257Z" />
      </g>
      {onPick && pins.map((s) => (
        <g key={s} className="pin" role="button" tabIndex={0} aria-label={SPOTS[s]} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(s); } }}>
          <circle cx={AT[s][0]} cy={AT[s][1]} r="15" fill="transparent" /><circle className="spot" cx={AT[s][0]} cy={AT[s][1]} r="5.500" />
        </g>
      ))}
      {at && <g key={spot} className="here"><circle className="halo" cx={at[0]} cy={at[1]} r="13" /><circle className="spot on" cx={at[0]} cy={at[1]} r="8.500" /></g>}
    </svg>
  );
}

/** Parts of the palate and gum, as arcs over the dental arch: how far in, from and to in degrees, and thickness. */
const ZONES: Partial<Record<Spot, [k: number, a: number, b: number, w: number][]>> = {
  teeth: [[1, -13, 13, 16]], whistle: [[1.02, -13, 13, 16]], roots: [[0.83, -13, 13, 13]], 'tip-n': [[0.75, -20, 20, 13]], edge: [[0.79, -52, 52, 14]], 'tip-r': [[0.64, -14, 14, 15]],
  side: [[0.84, 60, 104, 17], [0.84, -104, -60, 17]], 'lip-teeth': [[1, -13, 13, 16]],
};
const arch = (k: number, deg: number): P => { const t = (deg * Math.PI) / 180; return [170 + 118 * k * Math.sin(t), 214 - 172 * k * Math.cos(t)]; };
const arc = (k: number, a: number, b: number) => { const n = 16; return Array.from({ length: n + 1 }, (_, i) => { const [x, y] = arch(k, a + ((b - a) * i) / n); return `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`; }).join(''); };
const TEETH = [-97, -80, -63, -49, -36, -23, -8, 8, 23, 36, 49, 63, 80, 97];

/** The upper teeth and the roof of the mouth from below: which part the tongue touches. */
export function MouthTop({ spot }: { spot: Spot | null }) {
  const z = spot ? ZONES[spot] : undefined;
  const back = spot === 'middle' ? 166 : spot === 'back-front' ? 214 : spot === 'back' ? 262 : null;
  return (
    <svg className="mouth" viewBox="20 14 300 290" role="img" aria-label="The upper teeth and the roof of the mouth, from below">
      <path className="flesh" d={`${arc(1.12, -104, 104)}C286 296 236 300 170 300C104 300 54 296 42 260Z`} />
      <path className="ridge" d={arc(0.55, -70, 70)} />
      <path className="ridge" d={`M170 ${214 - 172 * 0.52}L170 262`} />
      {TEETH.map((a) => {
        const [x, y] = arch(1, a), big = Math.abs(a) > 45, r = Math.atan2(118 * Math.cos((a * Math.PI) / 180), 172 * Math.sin((a * Math.PI) / 180)) * 57.300;
        return <rect key={a} className="tooth" x={-(big ? 14 : 11)} y={-(big ? 13 : 8)} width={big ? 28 : 22} height={big ? 26 : 16} rx={big ? 9 : 6} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(90 - r).toFixed(1)})`} />;
      })}
      {z?.map(([k, a, b, w], i) => <path key={i} className="zone" d={arc(k, a, b)} strokeWidth={w} />)}
      {back !== null && <path className="zone" d={`M112 ${back}C140 ${back + 12} 200 ${back + 12} 228 ${back}`} strokeWidth={spot === 'middle' ? 34 : 26} />}
    </svg>
  );
}
