import { useRef } from 'react';
import type { Ctx, Inputs, PMode, TopicOk } from '../../physics/topic';
import { DragHandle } from '../../components/tools/physics/PhysicsStage';
import { useSolver } from '../../components/tools/problem/solverContext';
import { khan, type TopicKit } from '../kit';
import { box, clamp, eng, finite, notZero, Scene, T } from './sci';

/** Rays of light: bending, bouncing back, lenses and mirrors. */

const LEN = ['cm', 'm', 'mm'];
const MATS = [{ id: 'air', label: 'Air', n: '1.00' }, { id: 'water', label: 'Water', n: '1.33' }, { id: 'glass', label: 'Glass', n: '1.50' }, { id: 'diamond', label: 'Diamond', n: '2.42' }, { id: 'other', label: 'Something else', n: '' }];
const from = (first: string) => [...MATS].sort((a, b) => Number(b.id === first) - Number(a.id === first)).map(({ id, label }) => ({ id, label }));
const index = (c: Ctx, choice: string, key: string) => (c.choice(choice) === 'other' ? c.si(key) : Number(MATS.find((m) => m.id === c.choice(choice))!.n));
const indexes = (c: Ctx) => [['c_m1', 'n_1'], ['c_m2', 'n_2']].flatMap(([k, name]) => (c.choice(k) === 'other' ? [] : [{ name, value: MATS.find((m) => m.id === c.choice(k))!.n }]));
const two = [{ key: 'c_m1', label: 'Light goes from', options: from('air') }, { key: 'c_m2', label: 'into', options: from('water') }];
const n1 = box('n1', 'First index n₁', '', { name: 'n_1', when: (i) => i.c_m1 === 'other' });
const n2 = box('n2', 'Second index n₂', '', { name: 'n_2', when: (i) => i.c_m2 === 'other' });
const DEG = 180 / Math.PI;
const okIndex = (c: Ctx) => { for (const k of ['n1', 'n2']) if (c.find !== k && c.si(k) !== null && c.si(k)! < 1) return { error: 'An index is 1 for empty space and more for everything else.', field: k }; return null; };
const inward = (i: Inputs) => i.c_kind === 'diverging' || i.c_kind === 'convex';
const mirror = (i: Inputs) => i.c_kind === 'concave' || i.c_kind === 'convex';

const modes: PMode[] = [
  {
    id: 'bend', label: 'Bending', title: 'Snell’s law: light crossing into something new',
    choices: two,
    fields: [box('t1', 'Angle in θ₁', '°', { name: 'θ_1' }), box('t2', 'Angle out θ₂', '°', { name: 'θ_2' }), n1, n2],
    finds: ['t2', 't1', 'n1', 'n2'],
    consts: indexes,
    equations: ['n_1*sin(θ_1) = n_2*sin(θ_2)'],
    check: (c) => {
      const bad = okIndex(c);
      if (bad) return bad;
      for (const k of ['t1', 't2']) if (c.find !== k && (c.si(k) ?? 0) >= Math.PI / 2) return { error: 'Angles are measured from the line straight across the surface, so they’re under 90°.', field: k };
      if (c.find === 'n1' || c.find === 'n2') return notZero(['t1', 'The angle'], ['t2', 'The angle'])(c);
      const [a, b] = [index(c, 'c_m1', 'n1'), index(c, 'c_m2', 'n2')];
      if (a === null || b === null) return null;
      const [t, up, down] = c.find === 't2' ? [c.si('t1'), a, b] : [c.si('t2'), b, a];
      if (t !== null && (up * Math.sin(t)) / down > 1 + 1e-12) return { error: c.find === 't2' ? `None of it gets through! Past ${(Math.asin(down / up) * DEG).toFixed(1)}° it all bounces back inside. That’s total internal reflection.` : 'No angle in could make it come out that far over. Check the angle out.', field: c.find === 't2' ? 't1' : 't2' };
      return null;
    },
    verdict: (s) => (Math.abs(s.n_1 - s.n_2) < 1e-9 || s.θ_1 === 0 ? 'It goes straight on.' : s.n_2 > s.n_1 ? 'It slows down, so it bends toward the straight-across line.' : 'It speeds up, so it bends away from the straight-across line.'),
    assumptions: () => ['Angles are measured from the normal: the line straight across the surface.'],
    teach: { θ_2: { teach: 'The **index** n says how much a material slows light. $n sin θ$ stays the same on both sides.', why: '$sin θ_2 = n_1 sin θ_1 / n_2$, then sin⁻¹.' } },
    guide: () => ({ goal: 'Find how much light bends at a surface.', idea: 'Push a shopping cart from pavement onto grass at an angle: the wheel that hits first slows first, and the cart turns. Light does the same: $n_1 sin θ_1 = n_2 sin θ_2$.', plan: ['Measure from the normal, not from the surface.', '$n_1 sin θ_1$.', 'Divide by n₂, then sin⁻¹.'], watch: ['If sin comes out over 1, no light gets through.', '30° from the surface is 60° from the normal.'], check: 'Bigger index, smaller angle.' }),
  },
  {
    id: 'crit', label: 'Trapped light', title: 'The critical angle: when light can’t get out',
    choices: [{ ...two[0], options: from('glass') }, { ...two[1], options: from('air') }],
    fields: [box('tc', 'Critical angle θ_c', '°', { name: 'θ_c' }), n1, n2],
    finds: ['tc', 'n1', 'n2'],
    consts: indexes,
    equations: ['sin(θ_c) = n_2/n_1'],
    check: (c) => {
      const bad = okIndex(c) ?? notZero(['tc', 'The angle'])(c);
      if (bad) return bad;
      const [a, b] = [index(c, 'c_m1', 'n1'), index(c, 'c_m2', 'n2')];
      if ((c.si('tc') ?? 0) >= Math.PI / 2) return { error: 'It has to be under 90°.', field: 'tc' };
      return a !== null && b !== null && c.find === 'tc' && b >= a ? { error: 'Light only gets trapped going from a higher index to a lower one, like glass into air.' } : null;
    },
    verdict: () => 'Any steeper than this and all of it bounces back: total internal reflection.',
    assumptions: () => ['This is how optical fibers carry light, and why diamonds sparkle.'],
    teach: { θ_c: { teach: 'At the critical angle, the light coming out just skims the surface: $θ_2 = 90°$. And sin 90° is 1.', why: 'Snell’s law becomes $sin θ_c = n_2 / n_1$.' } },
    guide: () => ({ goal: 'Find the angle where light stops getting out.', idea: 'Leaving glass, light bends **away** from the normal. Tilt it enough and it would have to bend past 90°, which it can’t. So it all reflects.', plan: ['Put θ₂ = 90° in Snell’s law.', '$sin θ_c = n_2 / n_1$.', 'sin⁻¹.'], watch: ['It only happens going to a **lower** index.'], check: 'n₂ ÷ n₁ must be less than 1.' }),
  },
  {
    id: 'lens', label: 'Lens or mirror', title: 'Where the picture forms, and how big',
    choices: [{ key: 'c_kind', label: 'It’s a', options: [{ id: 'converging', label: 'Converging lens', title: 'Fat in the middle' }, { id: 'diverging', label: 'Diverging lens', title: 'Thin in the middle' }, { id: 'concave', label: 'Concave mirror', title: 'Curves in, like a spoon’s bowl' }, { id: 'convex', label: 'Convex mirror', title: 'Bulges out, like a shop mirror' }] }],
    fields: [box('di', 'Image distance dᵢ', LEN, { name: 'd_i', signed: true }), box('do', 'Object distance dₒ', LEN, { name: 'd_o' }), box('f', 'Focal length f', LEN), box('ho', 'Object height hₒ', LEN, { name: 'h_o', optional: true, placeholder: 'optional' })],
    finds: ['di', 'do', 'f'],
    want: (c) => ['m', ...(c.si('ho') !== null ? ['h_i'] : [])], out: { h_i: 'ho' }, labels: { m: 'Magnification m', h_i: 'Image height' },
    main: (c) => [c.find === 'di' ? 'd_i' : c.find === 'do' ? 'd_o' : 'f'],
    equations: (c) => [inward(c.inputs) ? '1/d_i = -1/f - 1/d_o' : '1/d_i = 1/f - 1/d_o', 'm = -d_i/d_o', ...(c.si('ho') !== null ? ['h_i = m*h_o'] : [])],
    check: (c) => {
      const [f, o, i] = [c.si('f'), c.si('do'), c.si('di')];
      const neg = inward(c.inputs);
      if (c.find === 'di' && !neg && f !== null && o !== null && Math.abs(f - o) < 1e-12) return { error: 'Right at the focal point, the rays come out parallel and never meet. There’s no image (or it’s infinitely far away).', field: 'do' };
      if (c.find !== 'di' && neg && (i ?? -1) > 0) return { error: `This kind always makes its image on the ${mirror(c.inputs) ? 'far side of the mirror' : 'same side as the object'}, so dᵢ should be negative.`, field: 'di' };
      if (c.find === 'f' && o !== null && i !== null && i !== 0 && o !== 0 && (1 / o + 1 / i > 0) === neg) return { error: neg ? 'Those distances need the other kind: one that brings light together.' : 'Those distances need the other kind: one that spreads light out.', field: 'di' };
      if (c.find === 'do' && f !== null && i !== null && i !== 0 && (neg ? -1 / f : 1 / f) - 1 / i <= 1e-12) return { error: 'No object distance gives that image. A real image is always farther than f.', field: 'di' };
      return notZero(['f', 'The focal length'], ['do', 'The object distance'], ['di', 'The image distance'], ['ho', 'The height'])(c);
    },
    verdict: (s) => `The image is ${s.d_i > 0 ? 'real (you could catch it on a screen)' : 'virtual (you see it by looking in)'}, ${s.m > 0 ? 'upright' : 'upside down'}, and ${Math.abs(Math.abs(s.m) - 1) < 0.005 ? 'the same size' : `${Number(Math.abs(s.m).toPrecision(3))} times the size`}.`,
    assumptions: (c) => [`Type f as a plain size: UJI knows ${inward(c.inputs) ? 'this kind counts as negative' : 'this kind is positive'}.`, mirror(c.inputs) ? 'A negative dᵢ is behind the mirror.' : 'A negative dᵢ is on the same side as the object.'],
    teach: { d_i: { teach: 'The three distances fit together as 1-overs: $1/f = 1/d_o + 1/d_i$. Subtract, then **flip**.', why: 'Spreading lenses and bulging mirrors use a negative f.' }, m: { teach: 'How big is it? $m = -d_i / d_o$. Negative means upside down.', why: 'Farther images are bigger.' }, h_i: { teach: 'Multiply the height by m.', why: '$h_i = m h_o$.' } },
    guide: () => ({ goal: 'Find where the image is, how big, and which way up.', idea: 'Every point of the object sends out rays, and the lens or mirror sends them to meet again somewhere. That spot is the **image**: $1/f = 1/d_o + 1/d_i$.', plan: ['Give f its sign: + brings light together, − spreads it.', '1/f − 1/dₒ, then flip.', 'm = −dᵢ ÷ dₒ.'], watch: ['Don’t forget to flip at the end.', 'Negative dᵢ means virtual.'], check: 'Drag the object in the picture: the rays should meet at the image.' }),
  },
];

const M1: [number, number] = [150, 84];
function Bend({ r }: { r: TopicOk }) {
  const svg = useRef<SVGSVGElement>(null);
  const solver = useSolver();
  const s = r.si;
  const crit = r.mode.id === 'crit';
  const [a, b] = crit ? [s.θ_c, Math.PI / 2] : [s.θ_1, s.θ_2];
  if (!finite(a, b, s.n_1, s.n_2)) return null;
  const [cx, cy] = M1;
  const R = 74;
  const p1 = [cx - R * Math.sin(a), cy - R * Math.cos(a)];
  const p2 = [cx + R * Math.sin(b), cy + R * Math.cos(b)];
  const turn = !crit && r.find === 't2' && solver ? (deg: number) => {
    const max = s.n_1 > s.n_2 ? Math.asin(s.n_2 / s.n_1) * DEG - 0.5 : 88;
    solver.resolve({ t1: String(Math.round(clamp(deg, 0, max))) });
  } : null;
  const arc = (t: number, down: boolean, q: number) => (t < 0.03 ? '' : `M${cx},${cy + (down ? q : -q)} A${q},${q} 0 0 0 ${cx + (down ? 1 : -1) * q * Math.sin(t)},${cy + (down ? 1 : -1) * q * Math.cos(t)}`);
  return (
    <Scene label="A ray of light bending at a surface" svg={svg}>
      <rect x={0} y={0} width={300} height={cy} className="sci-fill" data-tone="accent" opacity={clamp((s.n_1 - 1) / 1.6, 0.03, 1)} />
      <rect x={0} y={cy} width={300} height={170 - cy} className="sci-fill" data-tone="accent" opacity={clamp((s.n_2 - 1) / 1.6, 0.03, 1)} />
      <path className="sci-line" d={`M0,${cy} H300`} />
      <path className="sci-line is-faint is-dash" d={`M${cx},4 V166`} />
      <path className="sci-ray" d={`M${p1[0]},${p1[1]} L${cx},${cy} L${p2[0]},${p2[1]}`} />
      {crit && <path className="sci-ray is-faint" d={`M${cx},${cy} L${cx + R * Math.sin(a)},${cy - R * Math.cos(a)}`} />}
      <path className="sci-line" data-tone="green" d={`${arc(a, false, 26)} ${arc(b, true, 26)}`} />
      <T x={cx - 40 * Math.sin(a / 2 + 0.05) - 10} y={cy - 40 * Math.cos(a / 2)}>{`${(a * DEG).toFixed(1).replace(/\.0$/, '')}°`}</T>
      <T x={cx + 42 * Math.sin(b / 2 + 0.05) + 12} y={cy + 42 * Math.cos(b / 2) + 8}>{`${(b * DEG).toFixed(1).replace(/\.0$/, '')}°`}</T>
      <T x={10} y={20} anchor="start">{`n = ${Number(s.n_1.toPrecision(4))}`}</T>
      <T x={10} y={160} anchor="start">{`n = ${Number(s.n_2.toPrecision(4))}`}</T>
      {turn && <DragHandle svg={svg} x={p1[0]} y={p1[1]} label={`Angle in, ${Math.round(a * DEG)}°`} onDrag={(p) => turn(Math.atan2(cx - p.x, Math.max(1, cy - p.y)) * DEG)} onKey={(d, big) => turn(a * DEG + d * (big ? 5 : 1))} />}
    </Scene>
  );
}
function Lens({ r }: { r: TopicOk }) {
  const svg = useRef<SVGSVGElement>(null);
  const solver = useSolver();
  const s = r.si;
  if (!finite(s.d_o, s.d_i, s.f, s.m)) return null;
  const isMirror = mirror(r.inputs);
  const f = s.f * (inward(r.inputs) ? -1 : 1);
  // Everything in focal lengths, fitted to the picture; the middle of the lens is at x = 0, light going right.
  const away = isMirror ? -1 : 1;
  const xi = away * s.d_i;
  const lo = Math.min(-s.d_o, xi, -s.f * (isMirror ? 2.2 : 1.2));
  const hi = Math.max(xi, s.f * (isMirror ? 0.5 : 1.3), isMirror ? s.f * 0.4 : 0);
  const span = Math.min(hi - lo, 9 * s.f + s.d_o);
  const left = Math.max(lo, hi - span);
  const X = (v: number) => 16 + ((v - left) / span) * 268;
  const cy = 84;
  const ho = Math.min(38, 62 / Math.max(1, Math.abs(s.m)));
  const hi2 = ho * s.m;
  const [ox, oy] = [X(-s.d_o), cy - ho];
  const [ix, iy] = [X(xi), cy - hi2];
  const x0 = X(0);
  const real = s.d_i > 0;
  // Each ray hits the middle at some height, then heads for the image (or away from it).
  const ray = (h: number) => {
    const y = cy - h;
    const end = isMirror ? 4 : 296;
    const slope = (iy - y) / (ix - x0 || 1e-6);
    const ye = y + slope * (end - x0);
    return { solid: `M${ox},${oy} L${x0},${y} L${end},${ye}`, ghost: real ? '' : `M${x0},${y} L${ix},${iy}` };
  };
  // Parallel to the axis; through the middle (or the mirror's centre point); through the focus when that lands on the lens.
  const third = Math.abs(s.d_o - f) > 1e-9 ? (ho * f) / (f - s.d_o) : NaN;
  const rays = [ray(ho), ray(0), ...(Number.isFinite(third) && Math.abs(third) < 66 ? [ray(third)] : [])];
  const move = r.find === 'di' && solver ? (d: number) => {
    const u = { cm: 0.01, m: 1, mm: 0.001 }[r.inputs.doU ?? 'cm'] ?? 0.01;
    const step = 0.05 * s.f;
    let v = Math.max(step, Math.round(d / step) * step);
    if (f > 0 && Math.abs(v - s.f) < step / 2) v += d > s.f ? step : -step;
    solver.resolve({ do: String(Number((v / u).toPrecision(3))) });
  } : null;
  const curve = r.inputs.c_kind;
  return (
    <Scene label="Rays from the object meeting at the image" svg={svg}>
      <path className="sci-line is-faint" d={`M4,${cy} H296`} />
      {curve === 'converging' || !curve ? <path className="sci-fill sci-lens" data-tone="accent" d={`M${x0},14 Q${x0 + 13},${cy} ${x0},154 Q${x0 - 13},${cy} ${x0},14 Z`} /> : curve === 'diverging' ? <path className="sci-fill sci-lens" data-tone="accent" d={`M${x0 - 8},14 H${x0 + 8} Q${x0 - 2},${cy} ${x0 + 8},154 H${x0 - 8} Q${x0 + 2},${cy} ${x0 - 8},14 Z`} /> : <path className="sci-line" strokeWidth={3} d={curve === 'concave' ? `M${x0 - 9},14 Q${x0 + 9},${cy} ${x0 - 9},154` : `M${x0 + 9},14 Q${x0 - 9},${cy} ${x0 + 9},154`} />}
      <clipPath id="sci-lens"><rect width={300} height={170} /></clipPath>
      <g clipPath="url(#sci-lens)">
        {rays.map((q, k) => <g key={k}><path className="sci-ray" d={q.solid} />{q.ghost && <path className="sci-ray is-faint is-dash" d={q.ghost} />}</g>)}
      </g>
      {[-s.f, ...(isMirror && f > 0 ? [-2 * s.f] : isMirror ? [s.f] : [s.f])].map((v, k) => (X(v) > 5 && X(v) < 295 && !(isMirror && f < 0 && v < 0) ? <g key={k}><circle cx={X(v)} cy={cy} r={2.6} className="sci-charge" /><T x={X(v)} y={cy + 15} small>{isMirror && v === -2 * s.f ? 'C' : 'F'}</T></g> : null))}
      <Thing x={ox} y0={cy} y1={oy} tone="coral" />
      {ix > -20 && ix < 320 && <Thing x={ix} y0={cy} y1={iy} tone="green" ghost={!real} />}
      <T x={clamp(ox, 24, 276)} y={164}>object</T>
      {ix > 0 && ix < 300 && <T x={clamp(ix, 24, 276)} y={Math.abs(ix - ox) < 46 ? 12 : 164}>image</T>}
      {move && <DragHandle svg={svg} x={ox} y={cy} label={`Object distance, ${eng(s.d_o, 'm')}`} onDrag={(p) => move(-(left + ((p.x - 16) / 268) * span))} onKey={(d, big) => move(s.d_o - d * s.f * (big ? 0.25 : 0.05))} />}
    </Scene>
  );
}
const Thing = ({ x, y0, y1, tone, ghost }: { x: number; y0: number; y1: number; tone: string; ghost?: boolean }) => {
  const k = y1 < y0 ? 1 : -1;
  return (
    <g className={`kit-arrow ${ghost ? 'is-dash' : ''}`} data-tone={tone}>
      <line x1={x} y1={y0} x2={x} y2={y1 + 7 * k} />
      <path d={`M${x},${y1} l5,${8 * k} h-10 Z`} />
    </g>
  );
};

const kit: TopicKit = {
  topic: { id: 'optics', title: 'Light rays', khan: [khan('unit', 'Geometric optics', 'https://www.khanacademy.org/science/physics/geometric-optics')], modes },
  examples: [
    { mode: 'bend', find: 't2', t1: '40', c_m1: 'air', c_m2: 'water' },
    { mode: 'bend', find: 'n2', t1: '45', t2: '28', c_m1: 'air', c_m2: 'other' },
    { mode: 'bend', find: 't2', t1: '30', c_m1: 'glass', c_m2: 'air' },
    { mode: 'crit', find: 'tc', c_m1: 'glass', c_m2: 'air' },
    { mode: 'crit', find: 'n1', tc: '38', c_m1: 'other', c_m2: 'air' },
    { mode: 'lens', find: 'di', do: '30', f: '10', ho: '4', c_kind: 'converging' },
    { mode: 'lens', find: 'di', do: '6', f: '10', c_kind: 'converging' },
    { mode: 'lens', find: 'di', do: '20', f: '15', c_kind: 'diverging' },
    { mode: 'lens', find: 'di', do: '25', f: '15', ho: '3', c_kind: 'concave' },
    { mode: 'lens', find: 'di', do: '40', f: '20', c_kind: 'convex' },
    { mode: 'lens', find: 'f', do: '60', di: '20', c_kind: 'converging' },
  ],
  figure: (r) => (r.mode.id === 'lens' ? <Lens r={r} /> : <Bend r={r} />),
};
export default kit;
