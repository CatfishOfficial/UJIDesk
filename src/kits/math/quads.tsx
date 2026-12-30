import { fmtR, type Markup } from '../../math/markup';
import type { Rational } from '../../math/rational';
import { fmtSurd, sqrtRational, surdValue } from '../../math/surd';
import { useWorkspace } from '../../state/store';
import { askNum, askPick, eqn, has, fail, int, khan, n, np, stepList, text, type Inputs, type KitDef, type KitField, type KitOk, type Rng } from '../kit';
import { Plot } from '../figures';
import { DragGrid } from './DragGrid';
import { R, nums, plain, ptM, readPt, type Pt } from './geo';

/** What shape do these points make? Quadrilaterals and triangles from their corners, and the missing corner of a parallelogram. */

type Slope = Rational | null;
const slope = (p: Pt, q: Pt): Slope => { const dx = q[0].sub(p[0]); return dx.isZero() ? null : q[1].sub(p[1]).div(dx); };
const len2 = (p: Pt, q: Pt) => { const [dx, dy] = [q[0].sub(p[0]), q[1].sub(p[1])]; return dx.mul(dx).add(dy.mul(dy)); };
const same = (a: Slope, b: Slope) => (a === null || b === null ? a === b : a.equals(b));
const perp = (a: Slope, b: Slope) => (a === null ? !!b?.isZero() : b === null ? a.isZero() : a.mul(b).equals(R(-1)));
const cross = (o: Pt, p: Pt, q: Pt) => p[0].sub(o[0]).mul(q[1].sub(o[1])).sub(p[1].sub(o[1]).mul(q[0].sub(o[0])));
const sM = (s: Slope): Markup => (s === null ? '"straight up"' : fmtR(s));
const lM = (l2: Rational): Markup => fmtSurd(sqrtRational(l2));
const br = (r: Rational) => (r.isNegative() || !r.isInteger() ? `(${fmtR(r)})` : fmtR(r));
const slopeEq = (p: Pt, q: Pt) => `{${fmtR(q[1])} - ${br(p[1])}/${fmtR(q[0])} - ${br(p[0])}}`;

export interface Shape { name: string; why: string }
const crosses = (a: Pt, b: Pt, c: Pt, d: Pt) => { const s = (r: Rational) => Math.sign(r.toNumber()); return s(cross(a, b, c)) !== s(cross(a, b, d)) && s(cross(c, d, a)) !== s(cross(c, d, b)); };

export function nameQuad(p: Pt[]): Shape {
  const m = p.map((_, k) => slope(p[k], p[(k + 1) % 4]));
  const l = p.map((_, k) => len2(p[k], p[(k + 1) % 4]));
  const [p1, p2] = [same(m[0], m[2]), same(m[1], m[3])];
  const right = perp(m[0], m[1]);
  if (p1 && p2) {
    const even = l[0].equals(l[1]);
    if (right && even) return { name: 'Square', why: 'Opposite sides are parallel, the corners are square, and all four sides are equal.' };
    if (right) return { name: 'Rectangle', why: 'Opposite sides are parallel, and the slopes at each corner multiply to −1, so the corners are square.' };
    if (even) return { name: 'Rhombus', why: 'Opposite sides are parallel and all four sides are equal, but the corners aren’t square.' };
    return { name: 'Parallelogram', why: 'Both pairs of opposite sides are parallel, but the corners aren’t square and the sides aren’t all equal.' };
  }
  if (p1 || p2) {
    const [x, y] = p1 ? [1, 3] : [0, 2];
    if (l[x].equals(l[y])) return { name: 'Isosceles trapezoid', why: 'Only one pair of sides is parallel, and the other two are the same length.' };
    const base = p1 ? 0 : 1;
    if (perp(m[base], m[x]) || perp(m[base], m[y])) return { name: 'Right trapezoid', why: 'Only one pair of sides is parallel, and one of the others meets it at a right angle.' };
    return { name: 'Trapezoid', why: 'Exactly one pair of sides is parallel.' };
  }
  if ((l[0].equals(l[1]) && l[2].equals(l[3])) || (l[1].equals(l[2]) && l[3].equals(l[0]))) return { name: 'Kite', why: 'No sides are parallel, but two pairs of neighbors are equal.' };
  return { name: 'Just a quadrilateral', why: 'No sides are parallel, and there aren’t two pairs of equal neighbors.' };
}
export function nameTri(p: Pt[]): Shape {
  const l = [len2(p[1], p[2]), len2(p[0], p[2]), len2(p[0], p[1])].sort((a, b) => a.sub(b).toNumber());
  const gap = l[0].add(l[1]).sub(l[2]).toNumber();
  const kind = gap === 0 ? 'right' : gap > 0 ? 'acute' : 'obtuse';
  const sides = l[0].equals(l[2]) ? 'equilateral' : l[0].equals(l[1]) || l[1].equals(l[2]) ? 'isosceles' : 'scalene';
  return { name: `${kind.charAt(0).toUpperCase()}${kind.slice(1)} ${sides} triangle`, why: `${sides === 'scalene' ? 'All three sides are different' : 'Two sides are equal'}, and ${kind === 'right' ? 'the two short ones squared add up to the long one squared' : kind === 'acute' ? 'the short sides squared add to more than the long one squared' : 'the short sides squared add to less than the long one squared'}.` };
}

const KEYS = ['p', 'q', 'r', 's'];
const read = (i: Inputs, k: number) => readPt(text(i, KEYS[k], `Type corner ${'ABCD'[k]}, like (2, 3).`), KEYS[k]);
const quiet = (i: Inputs, count: number, fallback: [number, number][]): Pt[] => fallback.slice(0, count).map((f, k) => { try { return has(i, KEYS[k]) ? readPt(i[KEYS[k]], KEYS[k]) : [R(f[0]), R(f[1])]; } catch { return [R(f[0]), R(f[1])]; } });
const typed = ([x, y]: [number, number]) => `(${x}, ${y})`;

/** Corners to drag. Out of a lesson, it says what you've made as you go. */
function Live({ i, set, count }: { i: Inputs; set: (p: Inputs) => void; count: 3 | 4 }) {
  const lesson = useWorkspace((s) => s.mode === 'lesson');
  const pts = quiet(i, count, count === 4 ? [[0, 0], [5, 1], [6, 4], [1, 3]] : [[0, 0], [5, 1], [2, 4]]);
  const flat = pts.some((_, k) => cross(pts[k], pts[(k + 1) % count], pts[(k + 2) % count]).isZero());
  const twisted = count === 4 && (crosses(pts[0], pts[1], pts[2], pts[3]) || crosses(pts[1], pts[2], pts[3], pts[0]));
  const name = flat ? 'Three corners in a line' : twisted ? 'The sides cross over' : count === 4 ? nameQuad(pts).name : nameTri(pts).name;
  return <DragGrid pts={pts.map(nums)} label="The shape on a grid" caption={lesson ? 'Drag the corners, or type them.' : name} onMove={(k, p) => set(Object.fromEntries(pts.map((q, j) => [KEYS[j], j === k ? typed(p) : typed(nums(q))])))} />;
}

function Fig({ p, diagonals, extra }: { p: Pt[]; diagonals?: boolean; extra?: Pt[] }) {
  const all = [...p, ...(extra ?? [])].map(nums);
  const [xs, ys] = [all.map((q) => q[0]), all.map((q) => q[1])];
  const pad = Math.max(1, Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 0.18);
  const q = p.map(nums);
  return (
    <Plot label="The shape on a grid" square w={300} h={216} x={[Math.min(...xs) - pad, Math.max(...xs) + pad]} y={[Math.min(...ys) - pad, Math.max(...ys) + pad]}
      paths={[{ pts: q, close: true, fill: true }, ...(diagonals ? [{ pts: [q[0], q[2]], dash: true, tone: 'coral' as const }, { pts: [q[1], q[3]], dash: true, tone: 'coral' as const }] : [])]}
      points={[...p.map((v, k) => ({ x: nums(v)[0], y: nums(v)[1], label: extra?.includes(v) ? undefined : 'ABCD'[k] })), ...(extra ?? []).map((v) => ({ x: nums(v)[0], y: nums(v)[1], label: `D ${plain(ptM(v))}`, tone: 'coral' as const }))]} />
  );
}
const area2 = (p: Pt[]) => p.reduce((a, v, k) => { const w = p[(k + 1) % p.length]; return a.add(v[0].mul(w[1]).sub(w[0].mul(v[1]))); }, R(0));

function quad(i: Inputs): KitOk {
  let p = [0, 1, 2, 3].map((k) => read(i, k));
  for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) if (len2(p[a], p[b]).isZero()) fail(`${'ABCD'[a]} and ${'ABCD'[b]} are the same point.`, KEYS[b]);
  const { steps, add } = stepList();
  if (crosses(p[0], p[1], p[2], p[3]) || crosses(p[1], p[2], p[3], p[0])) {
    // Typed out of order: walk round the shape instead of across it.
    p = crosses(p[0], p[1], p[2], p[3]) ? [p[0], p[2], p[1], p[3]] : [p[0], p[1], p[3], p[2]];
    add('Go around in order', p.map(ptM).join(',  '), 'In the order typed, the sides cross over. So these are the corners going around.');
  }
  for (let k = 0; k < 4; k++) if (cross(p[k], p[(k + 1) % 4], p[(k + 2) % 4]).isZero()) fail('Three of those are in a line, so it only has three corners. Try the triangle tab.', KEYS[(k + 1) % 4]);
  const at = (k: number) => 'ABCD'[k % 4];
  const m = p.map((_, k) => slope(p[k], p[(k + 1) % 4]));
  const l = p.map((_, k) => len2(p[k], p[(k + 1) % 4]));
  const side = (k: number) => `"${at(k)}${at(k + 1)}"`;
  add('Slope of each side', p.map((_, k) => `${side(k)}: ${sM(m[k])}`).join(',  '), 'Rise over run between the two ends.', 'm0');
  const [p1, p2] = [same(m[0], m[2]), same(m[1], m[3])];
  const corner = perp(m[0], m[1]);
  add('Parallel sides?', p1 && p2 ? '"AB" ∥ "CD",  "BC" ∥ "DA"' : p1 ? '"only AB" ∥ "CD"' : p2 ? '"only BC" ∥ "DA"' : '"none"', 'Parallel sides have the same slope.', 'par');
  if (p1 && p2) add('Square corners?', m[0] && m[1] ? `${br(m[0])} · ${br(m[1])} = ${fmtR(m[0].mul(m[1]))}` : corner ? '"one flat, one straight up"' : '"no"', corner ? 'The slopes are perpendicular, so yes.' : 'Perpendicular slopes would multiply to −1, so no.', 'sq');
  add('Length of each side', p.map((_, k) => `${side(k)} = ${lM(l[k])}`).join(',  '), undefined, 'l0');
  const shape = nameQuad(p);
  const A = area2(p).abs().div(R(2));
  const per = l.reduce((s, v) => s + surdValue(sqrtRational(v)), 0);
  const [d1, d2] = [len2(p[0], p[2]), len2(p[1], p[3])];
  const answer = `"${shape.name}"`;
  const picks = ['Square', 'Rectangle', 'Rhombus', 'Parallelogram', 'Trapezoid', 'Kite'].filter((s) => !shape.name.toLowerCase().includes(s.toLowerCase()));
  return {
    ok: true, answer, answerPlain: shape.name, answerSize: 'xl', steps, label: p.map((v) => plain(ptM(v))).join(' '), caption: shape.why,
    details: [{ label: 'Area', value: fmtR(A) }, { label: 'Perimeter', value: `${eqn(per).startsWith('≈') ? '≈ ' : ''}${n(per)}` }, { label: 'Diagonals', value: `"AC" = ${lM(d1)},  "BD" = ${lM(d2)}${perp(slope(p[0], p[2]), slope(p[1], p[3])) ? ',  "perpendicular"' : ''}` }],
    figure: <Fig p={p} diagonals />,
    things: [{ kind: 'shape', shape: 'polygon', key: 'shape', label: shape.name, at: p.map(nums), names: ['A', 'B', 'C', 'D'] }],
    quantities: [{ key: 'area', label: 'Area', symbol: 'A', value: A.toNumber() }, { key: 'per', label: 'Perimeter', symbol: 'P', value: per }],
    asks: [
      ...(m[0] ? [askNum({ id: 'm0', teach: 'Slopes show which sides are **parallel** and which corners are **square**. Slope is rise over run.', prompt: 'What’s the slope of AB?', context: slopeEq(p[0], p[1]), answer: m[0].toNumber(), slip: m[0].isZero() ? [] : [[R(1).div(m[0]).toNumber(), 'That’s run over rise. Put the y’s on top.']], why: 'Change in y over change in x.', after: p.map((_, k) => `${side(k)}: ${sM(m[k])}`).join(',  ') })] : []),
      askPick({ id: 'par', teach: '**Same slope means parallel.** Compare opposite sides: AB with CD, and BC with DA.', prompt: 'How many pairs of opposite sides are parallel?', context: p.map((_, k) => `${side(k)}: ${sM(m[k])}`).join(',  '), options: p1 && p2 ? ['Both pairs', 'Just one pair', 'None'] : p1 || p2 ? ['Just one pair', 'Both pairs', 'None'] : ['None', 'Just one pair', 'Both pairs'], why: 'Match up the slopes.', after: p1 && p2 ? '"both pairs"' : p1 || p2 ? '"one pair"' : '"none"' }),
      ...(p1 && p2 ? [askPick({ id: 'sq', teach: 'Perpendicular slopes multiply to **−1** (or one side is flat and the other goes straight up).', prompt: 'Are the corners right angles?', context: `${side(0)}: ${sM(m[0])},  ${side(1)}: ${sM(m[1])}`, options: corner ? ['Yes', 'No'] : ['No', 'Yes'], why: corner ? 'They’re perpendicular.' : 'The slopes don’t multiply to −1.', after: corner ? '"square corners"' : '"no square corners"' })] : []),
      askNum({ id: 'l0', teach: 'Lengths tell a square from a rectangle, and a rhombus from a plain parallelogram. Use the distance formula.', prompt: 'How long is AB?', answer: surdValue(sqrtRational(l[0])), places: 1, slip: [[l[0].toNumber(), 'That’s the length squared. Take the root.']], why: `The square root of ${np(l[0].toNumber())}.`, after: p.map((_, k) => `${side(k)} = ${lM(l[k])}`).join(',  ') }),
      askPick({ id: 'name', teach: 'Use the most exact name that fits.', prompt: 'So what is it?', options: [shape.name, ...picks.slice(-3)], why: shape.why, after: answer }),
    ],
    guide: { goal: 'Name the shape from its corners.', idea: 'A drawing can fool you, but numbers can’t. **Slopes** show parallel sides and square corners; **lengths** show equal sides.', plan: ['Find the slope of all four sides.', 'Same slopes: parallel.', 'Slopes that multiply to −1: a right angle.', 'Find the lengths.', 'Pick the most exact name.'], watch: ['A square is also a rectangle and a rhombus. Give the most exact name.', 'Go around the shape in order.'], check: 'In a parallelogram the diagonals cut each other in half: their midpoints match.' },
  };
}

function tri(i: Inputs): KitOk {
  const p = [0, 1, 2].map((k) => read(i, k));
  const turn = cross(p[0], p[1], p[2]);
  if (turn.isZero()) fail('Those three points are in a line, so there’s no triangle.', 'r');
  const { steps, add } = stepList();
  const pairs = [[0, 1], [1, 2], [0, 2]] as const;
  const sides = pairs.map(([a, b]) => ({ name: `"${'ABC'[a]}${'ABC'[b]}"`, l2: len2(p[a], p[b]) }));
  add('Length of each side', sides.map((s) => `${s.name} = ${lM(s.l2)}`).join(',  '), 'The distance formula, three times.', 'l0');
  const [x, y, z] = [...sides].sort((a, b) => a.l2.sub(b.l2).toNumber());
  const sum = x.l2.add(y.l2);
  const c = Math.sign(sum.sub(z.l2).toNumber());
  add('Compare the squares', `${fmtR(x.l2)} + ${fmtR(y.l2)} = ${fmtR(sum)} ${c === 0 ? '=' : c > 0 ? '>' : '<'} ${fmtR(z.l2)}`, 'The two shorter sides squared, against the longest one squared. Equal means a right angle.', 'cmp');
  const shape = nameTri(p);
  const A = turn.abs().div(R(2));
  add('Area', `{1/2} · |${fmtR(turn)}| = ${fmtR(A)}`, 'From the corners alone: half of (across₁ · up₂ − up₁ · across₂).');
  const per = sides.reduce((s, v) => s + surdValue(sqrtRational(v.l2)), 0);
  const cg: Pt = [p[0][0].add(p[1][0]).add(p[2][0]).div(R(3)), p[0][1].add(p[1][1]).add(p[2][1]).div(R(3))];
  const kind = c === 0 ? 'right' : c > 0 ? 'acute' : 'obtuse';
  const answer = `"${shape.name}"`;
  return {
    ok: true, answer, answerPlain: shape.name, answerSize: 'xl', steps, label: p.map((v) => plain(ptM(v))).join(' '), caption: shape.why,
    details: [{ label: 'Area', value: fmtR(A) }, { label: 'Perimeter', value: n(per) }, { label: 'Centroid', value: ptM(cg) }],
    figure: <Fig p={p} />,
    things: [{ kind: 'shape', shape: 'polygon', key: 'shape', label: shape.name, at: p.map(nums), names: ['A', 'B', 'C'], also: [{ at: nums(cg), name: 'G' }] }],
    quantities: [{ key: 'area', label: 'Area', symbol: 'A', value: A.toNumber() }, { key: 'per', label: 'Perimeter', symbol: 'P', value: per }],
    asks: [
      askNum({ id: 'l0', teach: 'Find each side with the **distance formula**: across squared plus up squared, then the root.', prompt: 'How long is AB?', answer: surdValue(sqrtRational(sides[0].l2)), places: 1, slip: [[sides[0].l2.toNumber(), 'That’s the length squared. Take the root.']], why: `The square root of ${np(sides[0].l2.toNumber())}.`, after: sides.map((s) => `${s.name} = ${lM(s.l2)}`).join(',  ') }),
      askPick({ id: 'cmp', teach: 'Add the two smaller squares and compare with the biggest. **Equal**: right. **More**: acute. **Less**: obtuse.', prompt: 'Which kind is it?', context: `${fmtR(x.l2)} + ${fmtR(y.l2)}  "against"  ${fmtR(z.l2)}`, options: [kind, ...['right', 'acute', 'obtuse'].filter((k) => k !== kind)], why: shape.why, after: answer }),
    ],
    guide: { goal: 'Name the triangle from its corners.', idea: 'Find the three lengths. Equal ones make it isosceles; Pythagoras tells you if there’s a **right angle**.', plan: ['Distance formula for each side.', 'Look for equal sides.', 'Test a² + b² against c².'], watch: ['Keep the lengths as squares. There’s no need to take roots to compare.'], check: 'A right angle also shows in the slopes: two of them multiply to −1.' },
  };
}

function fourth(i: Inputs): KitOk {
  const p = [0, 1, 2].map((k) => read(i, k));
  if (cross(p[0], p[1], p[2]).isZero()) fail('Those three points are in a line, so they can’t be corners of a parallelogram.', 'r');
  const make = (a: Pt, b: Pt, c: Pt): Pt => [a[0].add(c[0]).sub(b[0]), a[1].add(c[1]).sub(b[1])];
  const D = make(p[0], p[1], p[2]);
  const [E, F] = [make(p[1], p[0], p[2]), make(p[0], p[2], p[1])];
  const { steps, add } = stepList();
  const [dx, dy] = [p[0][0].sub(p[1][0]), p[0][1].sub(p[1][1])];
  add('From B to A', `"across": ${fmtR(dx)},  "up": ${fmtR(dy)}`, 'Opposite sides are parallel and equal, so C to D is the very same step.', 'dx');
  add('Take the same step from C', `(${fmtR(p[2][0])} + ${br(dx)}, ${fmtR(p[2][1])} + ${br(dy)}) = ${ptM(D)}`, undefined, 'x');
  const mid: Pt = [p[0][0].add(p[2][0]).div(R(2)), p[0][1].add(p[2][1]).div(R(2))];
  add('Check with the diagonals', `"middle of AC" = "middle of BD" = ${ptM(mid)}`, 'A parallelogram’s diagonals cut each other in half.');
  const answer = `D = ${ptM(D)}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: `Fourth corner after ${p.map((v) => plain(ptM(v))).join(' ')}`, caption: `This makes ABCD a ${nameQuad([...p, D]).name.toLowerCase()}, going around in that order.`,
    details: [{ label: 'If the order isn’t fixed', value: `${ptM(E)}  "or"  ${ptM(F)}  "also work"` }, { label: 'Area', value: fmtR(cross(p[0], p[1], p[2]).abs()) }],
    figure: <Fig p={[...p, D]} extra={[D]} diagonals />,
    things: [{ kind: 'shape', shape: 'polygon', key: 'shape', label: 'Parallelogram', at: [...p, D].map(nums), names: ['A', 'B', 'C', 'D'] }],
    quantities: [{ key: 'x', label: 'D across', symbol: 'x', value: D[0].toNumber() }, { key: 'y', label: 'D up', symbol: 'y', value: D[1].toNumber() }],
    asks: [
      askNum({ id: 'dx', teach: 'Opposite sides of a parallelogram are the **same step**. So see how you get from B to A.', prompt: 'How far across is it from B to A?', answer: dx.toNumber(), why: `${np(p[0][0].toNumber())} − ${np(p[1][0].toNumber())}. And it’s ${np(dy.toNumber())} up.`, after: `"across": ${fmtR(dx)},  "up": ${fmtR(dy)}` }),
      askNum({ id: 'x', teach: 'Now take that step from C to land on D.', prompt: 'What’s the x of D?', answer: D[0].toNumber(), why: `And y is ${np(D[1].toNumber())}.`, after: answer }),
    ],
    guide: { goal: 'Find the missing corner.', idea: 'Getting from B to A is the same step as from C to D.', plan: ['Find the step from B to A.', 'Take it from C.'], watch: ['Go around in order: A, B, C, D.', 'If the order isn’t given, there are three answers.'], check: 'The diagonals should share a midpoint.' },
  };
}

const P = (k: number): KitField => ({ kind: 'expr', key: KEYS[k], label: `Corner ${'ABCD'[k]}`, placeholder: ['(0, 0)', '(4, 1)', '(5, 5)', '(1, 4)'][k] });
const pts = (...ps: [number, number][]): Inputs => Object.fromEntries(ps.map((p, k) => [KEYS[k], typed(p)]));
const some = (r: Rng): [number, number] => [int(r, -5, 5), int(r, -4, 4)];
function makeQuad(r: Rng): Inputs {
  const [x, y] = some(r);
  const [a, b] = [int(r, 1, 5), int(r, 0, 4)];
  const kind = int(r, 0, 4);
  if (kind === 0) return pts([x, y], [x + a, y + b], [x + a - b, y + b + a], [x - b, y + a]);
  if (kind === 1) return pts([x, y], [x + 2 * a, y + 2 * b], [x + 2 * a - b, y + 2 * b + a], [x - b, y + a]);
  if (kind === 2) return pts([x, y], [x + a, y - b - 1], [x + 2 * a, y], [x + a, y + b + 1]);
  if (kind === 3) { const c = int(r, 1, 4); return pts([x, y], [x + a + 3, y], [x + a + 3 + c, y + 3], [x + c, y + 3]); }
  return pts([x, y], [x + a + 5, y], [x + a + 3, y + 4], [x + 2, y + 4]);
}
const kit: KitDef = {
  modes: [
    { id: 'quad', label: 'Four corners', title: 'Square, rhombus, trapezoid…: name the shape', solve: quad, fields: [0, 1, 2, 3].map(P), live: (i, set) => <Live i={i} set={set} count={4} />, examples: [pts([0, 0], [4, 1], [5, 5], [1, 4]), pts([-2, 1], [2, 3], [3, 1], [-1, -1]), pts([0, 0], [6, 0], [4, 3], [2, 3]), pts([0, 3], [2, 0], [0, -5], [-2, 0])], make: makeQuad },
    { id: 'tri', label: 'Three corners', title: 'Right, isosceles…: name the triangle', solve: tri, fields: [0, 1, 2].map(P), live: (i, set) => <Live i={i} set={set} count={3} />, examples: [pts([1, 1], [5, 1], [1, 4]), pts([0, 0], [6, 0], [3, 5]), pts([-3, 0], [4, 1], [0, 2])], make: (r) => pts(some(r), some(r), some(r)) },
    { id: 'fourth', label: 'Missing corner', title: 'The fourth corner of a parallelogram', solve: fourth, fields: [0, 1, 2].map(P), examples: [pts([1, 2], [5, 3], [7, 7]), pts([-2, 0], [1, 4], [6, 4])], make: (r) => pts(some(r), some(r), some(r)) },
  ],
  khan: [khan('unit', 'Shapes on the coordinate plane', 'https://www.khanacademy.org/math/geometry')],
};
export default kit;
