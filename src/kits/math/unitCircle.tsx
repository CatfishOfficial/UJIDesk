import { plainNumber } from '../../math/typed';
import { Rational } from '../../math/rational';
import { fmtR, toPlain, type Markup } from '../../math/markup';
import { readNumber } from '../../math/surd';
import { askNum, askPick, choiceOf, eqn, fail, int, khan, n, np, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk, frac } from '../kit';
import { Row } from '../figures';
import { Dial } from '../toys';

/** The unit circle: exact values, reference angles, degrees and radians, and solving sin x = k. */

const R = Rational.of;
const plain = (m: Markup) => toPlain(m).replace(/-/g, '−');
const rad = (d: number) => (d * Math.PI) / 180;

/** Exact sine of the first-quadrant special angles. */
const SIN: Record<number, Markup> = { 0: '0', 15: '{√{6} - √{2}/4}', 30: '{1/2}', 45: '{√{2}/2}', 60: '{√{3}/2}', 75: '{√{6} + √{2}/4}', 90: '1' };
const TAN: Record<number, Markup> = { 0: '0', 15: '2 - √{3}', 30: '{√{3}/3}', 45: '1', 60: '√{3}', 75: '2 + √{3}' };
const CSC: Record<number, Markup> = { 15: '√{6} + √{2}', 30: '2', 45: '√{2}', 60: '{2√{3}/3}', 75: '√{6} - √{2}', 90: '1' };
const minus = (m: Markup) => (m === '0' ? '0' : / [+-] /.test(m) && !m.startsWith('{') ? `-(${m})` : `-${m}`);

export const wrapDeg = (d: Rational): Rational => { let k = d.n / (d.d * 360n); if (d.n < 0n && k * d.d * 360n !== d.n) k -= 1n; return d.sub(R(k * 360n)); };
interface Info { deg: number; quad: 0 | 1 | 2 | 3 | 4; ref: number }
function info(deg: number): Info {
  const quad = deg % 90 === 0 ? 0 : ((Math.floor(deg / 90) + 1) as 1 | 2 | 3 | 4);
  const ref = deg <= 90 ? deg : deg <= 180 ? 180 - deg : deg <= 270 ? deg - 180 : 360 - deg;
  return { deg, quad, ref };
}
/** The six values, exact for multiples of 15°. */
export function valuesAt(deg: number): Record<'sin' | 'cos' | 'tan' | 'csc' | 'sec' | 'cot', { m: Markup; v: number; exact: boolean }> {
  const { ref } = info(deg);
  const r = rad(deg);
  const clean = (v: number) => (Math.abs(v) < 1e-12 ? 0 : v);
  const [s, c] = [clean(Math.sin(r)), clean(Math.cos(r))];
  const known = Number.isInteger(ref) && ref % 15 === 0;
  const sgn = (v: number, m: Markup | undefined, exact = known) => ({ m: !Number.isFinite(v) ? '"undefined"' : exact && m !== undefined ? (v < 0 ? minus(m) : m) : n(v), v, exact });
  return {
    sin: sgn(s, SIN[ref]),
    cos: sgn(c, SIN[90 - ref]),
    tan: sgn(c === 0 ? Infinity : clean(s / c), TAN[ref]),
    csc: sgn(s === 0 ? Infinity : 1 / s, CSC[ref]),
    sec: sgn(c === 0 ? Infinity : 1 / c, CSC[90 - ref]),
    cot: sgn(s === 0 ? Infinity : clean(c / s), TAN[90 - ref]),
  };
}
/** 150° as radians: 5π/6. */
export function radM(d: Rational): Markup {
  const k = d.div(R(180));
  if (k.isZero()) return '0';
  const top = k.n === 1n ? 'π' : k.n === -1n ? '-π' : `${k.n}π`;
  return k.d === 1n ? top : `${k.isNegative() ? '-' : ''}{${top.replace('-', '')}/${k.d}}`;
}

/** Reads "150", "150°", "5π/6", "-pi/4", "2 rad". Degrees unless there's a π or "rad". */
function readAngle(raw: string, key: string, inRad: boolean): { d: Rational | null; deg: number; fromRad: boolean } {
  const s = raw.replace(/[−–]/g, '-').replace(/\s+/g, '').replace(/pi/gi, 'π');
  const m = /^(-?)(\d+(?:\.\d+)?)?\*?(?:π)(?:\/(\d+))?$/.exec(s) ?? /^(-?)\(?(\d+(?:\.\d+)?)\/(\d+)\)?\*?π$/.exec(s);
  if (m) {
    const d = (m[2] ? frac(m[2]) : R(1)).mul(R(180)).div(m[3] ? frac(m[3]) : R(1));
    const v = m[1] ? d.neg() : d;
    return { d: v, deg: v.toNumber(), fromRad: true };
  }
  const explicit = /rad(ians?)?$/i.test(s);
  const body = plainNumber(s.replace(/(°|deg(rees?)?|rad(ians?)?)$/i, ''));
  const v = readNumber(body)?.value;
  if (v === undefined || !Number.isFinite(v)) return fail('Type an angle, like 150 or 5π/6.', key);
  if (explicit || (inRad && !/°|deg/i.test(s))) return { d: null, deg: (v * 180) / Math.PI, fromRad: true };
  return { d: Rational.parse(body), deg: v, fromRad: false };
}

// ─── The picture ───────────────────────────────────────────────────────

function Circle({ deg, marks, onTurn }: { deg: number; marks?: number[]; onTurn?: (deg: number) => void }) {
  const S = 250;
  const C = S / 2;
  const r = 92;
  const P = (d: number, k = r): [number, number] => [C + k * Math.cos(rad(d)), C - k * Math.sin(rad(d))];
  const { quad, ref } = info(((deg % 360) + 360) % 360);
  const at = marks ?? [deg];
  const [px, py] = P(at[0]);
  const v = valuesAt(((deg % 360) + 360) % 360);
  const turn = ((deg % 360) + 360) % 360;
  const [ax, ay] = P(turn, 26);
  // Drag anywhere on the circle: it snaps to the angles worth knowing, or to every degree with Shift.
  const turnTo = (e: React.PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const d = (Math.atan2(b.top + b.height / 2 - e.clientY, e.clientX - b.left - b.width / 2) * 180) / Math.PI;
    const step = e.shiftKey ? 1 : 15;
    onTurn!((((Math.round(d / step) * step) % 360) + 360) % 360);
  };
  const drag = onTurn && {
    onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      turnTo(e);
    },
    onPointerMove: (e: React.PointerEvent<SVGSVGElement>) => e.currentTarget.hasPointerCapture(e.pointerId) && turnTo(e),
  };
  return (
    <svg {...drag} className={`fig kit-circle ${onTurn ? 'is-live' : ''}`} viewBox={`0 0 ${S} ${S}`} role="img" aria-label={marks ? `Angles ${marks.map((k) => np(k)).join(' and ')} degrees on the unit circle` : `${np(deg)} degrees on the unit circle, in ${quad ? `quadrant ${quad}` : 'line with an axis'}`}>
      <line x1={8} y1={C} x2={S - 8} y2={C} className="fig-axis" />
      <line x1={C} y1={8} x2={C} y2={S - 8} className="fig-axis" />
      <circle cx={C} cy={C} r={r} className="kit-ring" />
      {Array.from({ length: 24 }, (_, k) => k * 15).filter((d) => d % 30 === 0 || d % 45 === 0).map((d) => { const [x, y] = P(d); return <circle key={d} cx={x} cy={y} r={2} className="kit-ring-dot" />; })}
      {!marks && (
        <>
          <line x1={C} y1={C} x2={px} y2={C} className="kit-curve" data-tone="coral" />
          <line x1={px} y1={C} x2={px} y2={py} className="kit-curve" data-tone="green" />
          {turn > 0 && <path d={`M${C + 26},${C} A26,26 0 ${turn > 180 ? 1 : 0} 0 ${ax},${ay}`} className="kit-curve is-faint" />}
        </>
      )}
      {at.map((d) => { const [x, y] = P(d); return <g key={d}><line x1={C} y1={C} x2={x} y2={y} className="kit-curve" /><circle cx={x} cy={y} r={5} className="kit-dot" />{marks && <text x={P(d, r + 17)[0]} y={P(d, r + 17)[1] + 4} textAnchor="middle" className="fig-label kit-point-label">{np(Number(d.toFixed(1)))}°</text>}</g>; })}
      {!marks && <text x={Math.min(Math.max(px, 52), S - 52)} y={py + (py <= C ? -12 : 22)} textAnchor="middle" className="fig-label kit-point-label">({plainShort(v.cos.m)}, {plainShort(v.sin.m)})</text>}
      {!marks && quad > 1 && <text x={C} y={S - 1} textAnchor="middle" className="fig-tick-label">{np(ref)}° from the x-axis</text>}
    </svg>
  );
}
const plainShort = (m: Markup) => plain(m).replace(/\s/g, '');

function Live({ i, set }: { i: Inputs; set: (p: Inputs) => void }) {
  let deg = 0;
  try {
    deg = i.ang?.trim() ? readAngle(i.ang, 'ang', false).deg : 0;
  } catch {
    /* half-typed: leave the dial at 0 */
  }
  const turn = Math.round((((deg % 360) + 360) % 360) * 10) / 10;
  return (
    <Row>
      <Circle deg={turn} onTurn={(v) => set({ ang: String(v) })} />
      <Dial label="Spin the angle" value={turn} max={360} step={15} size={132} onChange={(v) => set({ ang: String(v) })} />
    </Row>
  );
}

// ─── Values at an angle ────────────────────────────────────────────────

const SIGNS = ['', 'all positive', 'only sine is positive', 'only tangent is positive', 'only cosine is positive'];
function values(i: Inputs): KitOk {
  const a = readAngle(text(i, 'ang', 'Type an angle, like 150 or 5π/6.'), 'ang', false);
  const turnR = a.d ? wrapDeg(a.d) : null;
  const deg = turnR ? turnR.toNumber() : ((a.deg % 360) + 360) % 360;
  const { quad, ref } = info(deg);
  const v = valuesAt(deg);
  const { steps, add } = stepList();
  const shown = a.fromRad && a.d ? radM(a.d) : `${a.d ? fmtR(a.d) : n(a.deg)}°`;
  const label = `Unit circle at ${plain(shown)}`;
  if (a.fromRad) add('Turn radians into degrees', `${a.d ? radM(a.d) : `${n(rad(a.deg))}`} · {180°/π} ${a.d ? `= ${fmtR(a.d)}` : `≈ ${n(a.deg)}`}°`, 'π radians is half a turn, 180°.');
  if (Math.abs(deg - a.deg) > 1e-9) add('Take off (or add) full turns', `${n(a.deg)}° ${a.deg < 0 ? '+' : '-'} ${np(Math.abs(Math.round((a.deg - deg) / 360)) * 360)}° = ${n(deg)}°`, 'A full turn of 360° lands in the same place.');
  const asks: KitOk['asks'] = [];
  if (quad) {
    add('Which quadrant?', `${n(deg)}° "is in quadrant" ${quad}`, `There, ${SIGNS[quad]}.`, 'quad');
    asks.push(askPick({ id: 'quad', teach: 'Quadrants go counterclockwise from the top right: 1 (0° to 90°), 2 (to 180°), 3 (to 270°), 4 (to 360°).', prompt: `Which quadrant is ${np(deg)}° in?`, options: [quad, ...[1, 2, 3, 4].filter((q) => q !== quad)].map((q) => `Quadrant ${q}`), why: `And there, ${SIGNS[quad]}.`, after: `"Quadrant" ${quad}` }));
    if (quad > 1) {
      const eq = quad === 2 ? `180° - ${n(deg)}°` : quad === 3 ? `${n(deg)}° - 180°` : `360° - ${n(deg)}°`;
      add('Find the reference angle', `${eq} = ${n(ref)}°`, 'How far it is from the x-axis, always between 0° and 90°.', 'ref');
      asks.push(askNum({ id: 'ref', teach: 'The **reference angle** is how far it is from the x-axis. Angles with the same one have the same sizes of sine and cosine; only the signs change.', prompt: `What’s the reference angle for ${np(deg)}°?`, answer: ref, why: `${plain(eq)} = ${np(ref)}°.`, after: `${eq} = ${n(ref)}°` }));
    }
  } else add('It’s right on an axis', `(${v.cos.m}, ${v.sin.m})`, 'So the sine and cosine are just 0, 1 or −1.');
  add('Read off the point: (cos, sin)', `(${v.cos.m}, ${v.sin.m})`, v.sin.exact ? (quad > 1 ? `The sizes are those of ${np(ref)}°, with the signs for quadrant ${quad}.` : undefined) : 'It isn’t one of the special angles, so these are rounded.', 'pt');
  add('Tangent is sine over cosine', `tan = {${v.sin.m.startsWith('{') ? `(${v.sin.m})` : v.sin.m}/${v.cos.m.startsWith('{') ? `(${v.cos.m})` : v.cos.m}} ${Number.isFinite(v.tan.v) ? `${v.tan.exact ? '=' : '≈'} ${v.tan.m}` : ''}`.trim(), Number.isFinite(v.tan.v) ? undefined : 'Dividing by 0: the tangent is undefined here.', 'tan');
  asks.push(askNum({ id: 'pt', teach: 'On a circle of radius 1, the point at an angle is **(cos, sin)**. Across is cosine; up is sine.', prompt: `What’s the sine of ${np(deg)}°? (A fraction with √ is fine.)`, answer: v.sin.v, places: 3, why: `sin = ${plain(v.sin.m)}.`, after: `(${v.cos.m}, ${v.sin.m})` }));
  if (Number.isFinite(v.tan.v)) asks.push(askNum({ id: 'tan', teach: 'Tangent is sine ÷ cosine: how steep the line from the middle is.', prompt: 'And the tangent?', answer: v.tan.v, places: 3, why: `tan = ${plain(v.tan.m)}.`, after: `tan = ${v.tan.m}` }));
  const answer = `(${v.cos.m}, ${v.sin.m})`;
  const co = turnR ?? null;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label,
    caption: `cos ${v.cos.exact ? '=' : '≈'} ${plain(v.cos.m)}, sin ${v.sin.exact ? '=' : '≈'} ${plain(v.sin.m)}.`,
    details: [
      { label: 'Angle', value: co ? `${fmtR(co)}° = ${radM(co)}` : `${n(deg)}° ≈ ${n(rad(deg))} "rad"` },
      { label: 'sin', value: v.sin.m },
      { label: 'cos', value: v.cos.m },
      { label: 'tan', value: v.tan.m },
      { label: 'csc,  sec,  cot', value: `${v.csc.m},   ${v.sec.m},   ${v.cot.m}` },
      ...(quad > 1 ? [{ label: 'Reference angle', value: `${n(ref)}°` }] : []),
    ],
    graph: { text: 'x^2 + y^2 = 1', around: [[-1, -1], [1, 1]] },
    things: [{ kind: 'shape', shape: 'segment', key: 'r', label: 'The radius', at: [[0, 0], [v.cos.v, v.sin.v]], names: ['', 'P'] }],
    quantities: [{ key: 'sin', label: 'Sine', symbol: 'sin', value: v.sin.v }, { key: 'cos', label: 'Cosine', symbol: 'cos', value: v.cos.v }, { key: 'deg', label: 'Angle', symbol: 'θ', value: deg, unit: '°', dim: 'angle' }],
    asks,
    guide: { goal: `Find the exact trig values at ${plain(shown)}.`, idea: 'Walk around a circle of radius 1, starting on the right and going counterclockwise. Where you stop is the point **(cos θ, sin θ)**. Learn the first quarter; the rest are the same numbers with different signs.', plan: ['Get the angle between 0° and 360°.', 'Find its quadrant and reference angle.', 'Use the values for 30°, 45° or 60°, with the right signs.'], vocab: [{ term: 'reference angle', meaning: 'how far the angle is from the x-axis' }], watch: ['Cosine comes first in the point: across, then up.'], check: 'cos² + sin² should come to 1.' },
  };
}

// ─── Degrees and radians ───────────────────────────────────────────────

const WAY: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_way', label: '', options: [{ id: 'rad', label: 'Degrees → radians' }, { id: 'deg', label: 'Radians → degrees' }] };
function convert(i: Inputs): KitOk {
  const toRad = choiceOf(WAY, i) === 'rad';
  const a = readAngle(text(i, 'from', toRad ? 'Type an angle in degrees.' : 'Type an angle in radians, like 5π/6.'), 'from', !toRad);
  const { steps, add } = stepList();
  const degM = a.d ? `${fmtR(a.d)}°` : `${n(a.deg)}°`;
  const rM = a.d ? radM(a.d) : n(rad(a.deg));
  let answer: Markup;
  if (toRad) {
    if (a.fromRad) fail('That’s already in radians. Switch to Radians → degrees above.', 'from');
    add('Multiply by π over 180', `${degM} · {π/180°}`, '180° is π radians, so this swaps the unit without changing the angle.', 'by');
    add('Simplify', a.d ? `${rM}` : `≈ ${rM}`, undefined, 'dec');
    answer = `${degM} = ${rM}`;
  } else {
    add('Multiply by 180 over π', `${rM} · {180°/π}`, 'π radians is 180°.', 'by');
    add('Simplify', a.d ? `${degM}` : `≈ ${degM}`, undefined, 'dec');
    answer = `${rM} ${a.d ? '=' : '≈'} ${degM}`;
  }
  const label = toRad ? `${plain(degM)} in radians` : `${plain(rM)} radians in degrees`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label,
    details: toRad ? [{ label: 'As a decimal', value: `${n(rad(a.deg))} "rad"` }] : undefined,
    quantities: [toRad ? { key: 'rad', label: 'In radians', symbol: 'θ', value: rad(a.deg), unit: 'rad', dim: 'angle' } : { key: 'deg', label: 'In degrees', symbol: 'θ', value: a.deg, unit: '°', dim: 'angle' }],
    figure: <Circle deg={((a.deg % 360) + 360) % 360} />,
    asks: [
      askPick({ id: 'by', teach: 'Half a turn is 180°, and it’s also **π radians**. So multiply by whichever fraction cancels the unit you have.', prompt: `To get ${toRad ? 'radians' : 'degrees'}, multiply by…`, options: toRad ? ['π / 180', '180 / π', 'π / 360'] : ['180 / π', 'π / 180', '360 / π'], why: 'The unit you started with has to cancel.', after: steps[0].eq }),
      askNum({ id: 'dec', teach: toRad ? 'Simplify the fraction and keep the π.' : 'The π’s cancel.', prompt: toRad ? 'What is it, as a decimal or with π?' : 'How many degrees?', answer: toRad ? rad(a.deg) : a.deg, why: `${plain(answer)}.`, after: answer }),
    ],
    guide: { goal: label.replace(/^/, 'Write ') + '.', idea: 'A **radian** is the angle you get by wrapping one radius along the circle. The whole way around is 2π of them, so 180° = π.', plan: ['Multiply by π/180 to get radians, or 180/π to get degrees.', 'Simplify the fraction.'], check: 'Think of landmarks: 90° is π/2, 180° is π, 360° is 2π.' },
  };
}

// ─── sin x = k ─────────────────────────────────────────────────────────

const FN: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_fn', label: '', options: [{ id: 'sin', label: 'sin' }, { id: 'cos', label: 'cos' }, { id: 'tan', label: 'tan' }] };
function solve(i: Inputs): KitOk {
  const f = choiceOf(FN, i) as 'sin' | 'cos' | 'tan';
  const raw = text(i, 'k', 'Type what it equals, like 1/2 or √3/2.');
  const got = readNumber(raw.replace(/[−–]/g, '-'));
  const k = got?.value;
  if (k === undefined || !Number.isFinite(k)) return fail('Type a number, like 1/2, −0.4 or √3/2.', 'k');
  if (f !== 'tan' && Math.abs(k) > 1) fail(`${f === 'sin' ? 'Sine' : 'Cosine'} only goes from −1 to 1, so it’s never ${np(k)}.`, 'k');
  const { steps, add } = stepList();
  const size = Math.abs(k);
  let ref = ((f === 'sin' ? Math.asin(size) : f === 'cos' ? Math.acos(size) : Math.atan(size)) * 180) / Math.PI;
  const near = Math.round(ref / 15) * 15;
  const neat = Math.abs(ref - near) < 1e-4;
  if (neat) ref = near;
  const km = readsK(raw);
  const label = `${f} θ = ${plain(km)} for 0° to 360°`;
  add('Find the reference angle', `${f}^{-1}(${n(size)}) ${neat ? '=' : '≈'} ${n(ref)}°`, k < 0 ? 'Leave the minus sign out for now; it only picks the quadrants.' : undefined, 'ref');
  const pos = k > 0;
  const quads = f === 'sin' ? (pos ? [1, 2] : [3, 4]) : f === 'cos' ? (pos ? [1, 4] : [2, 3]) : pos ? [1, 3] : [2, 4];
  const angle = (q: number) => (q === 1 ? ref : q === 2 ? 180 - ref : q === 3 ? 180 + ref : 360 - ref);
  let out = k === 0 ? (f === 'cos' ? [90, 270] : [0, 180]) : size === 1 && f !== 'tan' ? [f === 'sin' ? (pos ? 90 : 270) : pos ? 0 : 180] : quads.map(angle);
  out = [...new Set(out)].sort((a, b) => a - b);
  if (k !== 0 && !(size === 1 && f !== 'tan')) {
    add(`Where is ${f} ${pos ? 'positive' : 'negative'}?`, `"Quadrants" ${quads[0]} "and" ${quads[1]}`, f === 'sin' ? 'Sine is the height, so it’s positive above the x-axis.' : f === 'cos' ? 'Cosine is how far across, so it’s positive on the right.' : 'Tangent is positive where sine and cosine have the same sign.', 'quad');
    add('Put the reference angle in each one', quads.map((q) => `${q === 1 ? '' : `${q === 2 ? '180° - ' : q === 3 ? '180° + ' : '360° - '}${n(ref)}° = `}${n(angle(q))}°`).join(',   '), undefined, 'last');
  } else add('Read it off the axes', out.map((d) => `${d}°`).join(',  '), undefined, 'last');
  const every = f === 'tan' || k === 0 ? 180 : 360;
  const answer = out.map((d) => `${n(d)}°`).join(',  ');
  const F = { sin: Math.sin, cos: Math.cos, tan: Math.tan }[f];
  const M = (d: number): Markup => (neat || k === 0 ? radM(R(Math.round(d))) : `${n(rad(d))}`);
  const top = out[out.length - 1];
  return {
    ok: true, answer: `θ ${neat || k === 0 ? '=' : '≈'} ${answer}`, answerPlain: `θ ${neat || k === 0 ? '=' : '≈'} ${plain(answer)}`.replace(/\s+/g, ' '), answerSize: 'lg', steps, label,
    details: [{ label: 'In radians', value: out.map(M).join(',  ') }, { label: 'Every answer', value: (every === 180 ? out.slice(0, 1) : out).map((d) => `${n(d)}° + ${every}°n`).join(',  ') }],
    caption: `${f === 'tan' ? 'Tangent repeats every half turn' : 'It repeats every full turn'}, so there are more outside 0° to 360°.`,
    figure: <Circle deg={out[0]} marks={out} />,
    graph: { text: `y = ${f}(x)`, more: [`y = ${k}`], points: out.map((d): [number, number] => [rad(d), F(rad(d))]) },
    asks: [
      askNum({ id: 'ref', teach: `Work backwards with $${f}^{-1}$, ignoring any minus sign. That gives the **reference angle**.`, prompt: 'What’s the reference angle, in degrees?', answer: ref, places: 1, why: `${f}⁻¹(${np(size)}) ${plain(eqn(ref))}°.`, calc: `${f}⁻¹(${np(size)})`, after: `"reference angle" ${neat ? '=' : '≈'} ${n(ref)}°` }),
      ...(k !== 0 && !(size === 1 && f !== 'tan') ? [askPick({ id: 'quad', teach: 'Now the sign. Sine is height, cosine is how far across, and tangent is positive when they agree.', prompt: `In which quadrants is ${f} ${pos ? 'positive' : 'negative'}?`, options: [quads, ...[[1, 2], [3, 4], [1, 4], [2, 3], [1, 3], [2, 4]].filter((q) => q.join() !== quads.join())].slice(0, 4).map((q) => `${q[0]} and ${q[1]}`), why: 'So there’s one answer in each.', after: `"Quadrants" ${quads[0]} "and" ${quads[1]}` })] : []),
      askNum({ id: 'last', teach: 'Quadrant 1: the angle itself. Quadrant 2: 180° −. Quadrant 3: 180° +. Quadrant 4: 360° −.', prompt: out.length > 1 ? 'What’s the biggest answer under 360°?' : 'So what’s the angle?', answer: top, places: 1, why: `The answers are ${plain(answer)}.`, after: `θ ${neat ? '=' : '≈'} ${answer}` }),
    ],
    guide: { goal: `Find every angle from 0° to 360° where ${f} θ = ${plain(km)}.`, idea: 'A calculator only gives **one** angle, but the circle usually has two. Find the reference angle, then put it in both quadrants with the right sign.', plan: ['Use the inverse, leaving out the minus sign.', 'Pick the two quadrants with the right sign.', 'Build the angle in each.'], watch: ['Don’t stop at the calculator’s answer.'], check: `Take the ${f} of each answer: it should be ${plain(km)}.` },
  };
}
const readsK = (v: string): Markup => {
  const s = v.replace(/[−–]/g, '-').replace(/\s/g, '').replace(/sqrt/gi, '√').replace(/√\(?(\d+)\)?/g, '√{$1}');
  const m = /^(-?)([^/]+)\/(\d+)$/.exec(s);
  return m ? `${m[1]}{${m[2]}/${m[3]}}` : s;
};

const NICE = [30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
const kit: KitDef = {
  modes: [
    { id: 'at', label: 'Exact values', title: 'sin, cos and tan at an angle', fields: [{ kind: 'expr', key: 'ang', label: 'Angle', placeholder: '150 or 5π/6', hint: 'Degrees, or radians with π.', reads: (v) => { const a = readAngle(v, '', false); return a.fromRad ? `${a.d ? radM(a.d) : n(rad(a.deg))} = ${a.d ? fmtR(a.d) : n(a.deg)}°` : a.d ? `${fmtR(a.d)}° = ${radM(a.d)}` : `${n(a.deg)}°`; } }], live: (i, set) => <Live i={i} set={set} />, solve: values, examples: [{ ang: '150' }, { ang: '5π/4' }, { ang: '−60' }, { ang: '270' }, { ang: '200' }], make: (r) => { const d = pick(r, NICE) + pick(r, [0, 0, 360, -360]); return { ang: r() < 0.5 ? String(d).replace('-', '−') : toPlain(radM(R(d))).replace(/-/g, '−') }; } },
    { id: 'conv', label: 'Convert', title: 'Degrees ↔ radians', fields: [WAY, { kind: 'expr', key: 'from', label: 'Angle', placeholder: '150' }], solve: convert, examples: [{ c_way: 'rad', from: '150' }, { c_way: 'deg', from: '7π/12' }, { c_way: 'deg', from: '2.5' }], make: (r, cur) => { const d = int(r, 1, 48) * 7.5; return cur.c_way === 'deg' ? { c_way: 'deg', from: toPlain(radM(frac(String(d)))) } : { c_way: 'rad', from: String(d) }; } },
    { id: 'solve', label: 'Find the angle', title: 'Solve sin θ = ½ on 0° to 360°', fields: [FN, { kind: 'num', key: 'k', label: 'equals', placeholder: '1/2 or √3/2' }], solve, examples: [{ c_fn: 'sin', k: '1/2' }, { c_fn: 'cos', k: '−√2/2' }, { c_fn: 'tan', k: '−1' }, { c_fn: 'sin', k: '0.3' }], make: (r, cur) => ({ c_fn: cur.c_fn || 'sin', k: `${pick(r, ['', '−'])}${pick(r, ['1/2', '√2/2', '√3/2', '0.4', '0.75', '1'])}` }) },
  ],
  khan: [khan('unit', 'Trigonometry', 'https://www.khanacademy.org/math/trigonometry/unit-circle-trig-func')],
};
export default kit;
