import type { WindowType } from '../state/types';
import type { FeedSheet } from './types';
import { readQuadratic } from '../math/quadratic';

/**
 * The formula behind a math solver's problem, as a sheet a linked Formula
 * window can show and work through (links/follow.ts), like the physics
 * solvers share theirs. Plain numbers only: a box with a surd, a fraction of
 * x or an expression (2√5, x + 3) has no sheet, so the Formula window says
 * this problem's formulas can't be shown instead of showing a wrong one.
 *
 * Solvers whose work isn't a formula to plug into (factoring, statistics,
 * standard form, the triangle-facts tools) share none yet, nor do systems:
 * the formula engine works out one unknown at a time.
 */

type Inputs = Record<string, string>;
const NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;
const clean = (v: string | undefined) => (v ?? '').trim().replace(/[−–]/g, '-');
const isNum = (v: string | undefined) => NUMBER.test(clean(v));
const blank = (v: string | undefined) => !clean(v) || clean(v) === '?';

/**
 * A sheet from letters: `known` maps each formula letter to its box key. The
 * letters left blank (or "?") are found; anything else that isn't a number means no sheet.
 */
function fromBoxes(
  inputs: Inputs,
  lines: string[],
  known: Record<string, string>,
  opts: { unit?: (name: string) => string; meanings?: Record<string, string>; extraFind?: string[]; findUnits?: Record<string, string> } = {},
): FeedSheet | null {
  const values: FeedSheet['values'] = {};
  const find: string[] = [];
  const boxes: NonNullable<FeedSheet['boxes']> = {};
  for (const [name, key] of Object.entries(known)) {
    const v = inputs[key];
    const unit = opts.unit?.(name) ?? '';
    if (blank(v)) {
      find.push(name);
      values[name] = { value: '', unit };
    } else if (isNum(v)) {
      values[name] = { value: clean(v), unit };
      boxes[name] = { key, units: [unit] };
    } else return null;
  }
  for (const name of opts.extraFind ?? []) {
    find.push(name);
    values[name] = { value: '', unit: opts.findUnits?.[name] ?? '' };
  }
  if (!find.length) return null;
  // "c > 0" picks the positive answer; it's only worth showing for a letter being found.
  const kept = lines.filter((l) => {
    const m = /^(\S+) > 0$/.exec(l);
    return !m || find.includes(m[1]);
  });
  return { lines: kept.join('\n'), values, find, boxes, ...(opts.meanings ? { meanings: opts.meanings } : {}) };
}

/** An equation the student typed, as the one line to solve. */
function equationSheet(eqs: string[], find: string[]): FeedSheet | null {
  const lines = eqs.map((e) => e.trim().replace(/[−–]/g, '-').replace(/×|·/g, '*').replace(/²/g, '^2').replace(/³/g, '^3'));
  if (lines.some((l) => !l || (l.match(/=/g) ?? []).length !== 1)) return null;
  return { lines: lines.join('\n'), values: Object.fromEntries(find.map((f) => [f, { value: '', unit: '' }])), find };
}

/** The quadratic formula with a, b and c read from the equation: both roots, as the tool finds them. */
function quadraticSheet(eq: string): FeedSheet | null {
  const r = readQuadratic(eq);
  if (!r.ok || r.value.poly.length !== 3) return null;
  const [c, b, a] = r.value.poly.map((q) => Number(q.n) / Number(q.d));
  if (!a || b * b - 4 * a * c < 0) return null;
  const n = (x: number) => String(Number(x.toPrecision(12)));
  return {
    lines: ['x_1 = (-b + sqrt(b^2 - 4 a c)) / (2 a)', 'x_2 = (-b - sqrt(b^2 - 4 a c)) / (2 a)'].join('\n'),
    values: { a: { value: n(a), unit: '' }, b: { value: n(b), unit: '' }, c: { value: n(c), unit: '' }, x_1: { value: '', unit: '' }, x_2: { value: '', unit: '' } },
    find: ['x_1', 'x_2'],
    meanings: { a: 'x² coefficient', b: 'x coefficient', c: 'Constant', x_1: 'Root', x_2: 'Root' },
  };
}

const AREA: Record<string, { lines: string[]; known: Record<string, string>; find: string[]; area?: string[] }> = {
  rectangle: { lines: ['A = l w', 'P = 2 l + 2 w'], known: { l: 'l', w: 'w' }, find: ['A', 'P'], area: ['A'] },
  square: { lines: ['A = s^2', 'P = 4 s'], known: { s: 's' }, find: ['A', 'P'], area: ['A'] },
  triangle: { lines: ['A = 1/2 b h'], known: { b: 'b', h: 'h' }, find: ['A'], area: ['A'] },
  parallelogram: { lines: ['A = b h'], known: { b: 'b', h: 'h' }, find: ['A'], area: ['A'] },
  trapezoid: { lines: ['A = 1/2 (b_1 + b_2) h'], known: { b_1: 'b1', b_2: 'b2', h: 'h' }, find: ['A'], area: ['A'] },
  circle: { lines: ['A = π r^2', 'C = 2 π r'], known: { r: 'r' }, find: ['A', 'C'], area: ['A'] },
};

export function mathSheet(type: WindowType, inputs: Inputs | null | undefined): FeedSheet | null {
  if (!inputs) return null;
  switch (type) {
    case 'pythag':
      if ((inputs.mode ?? 'one') !== 'one') return null;
      return fromBoxes(inputs, ['a^2 + b^2 = c^2', 'a > 0', 'b > 0', 'c > 0'], { a: 'a', b: 'b', c: 'c' }, { meanings: { a: 'Leg', b: 'Leg', c: 'Hypotenuse' } });
    case 'trig':
      // Single letters: the Formula window reads "opp" as o·p·p.
      return fromBoxes(inputs, ['sin(θ) = o / h', 'cos(θ) = a / h', 'tan(θ) = o / a', 'o > 0', 'a > 0', 'h > 0'], { θ: 'angle', o: 'opp', a: 'adj', h: 'hyp' }, {
        unit: (n) => (n === 'θ' ? '°' : ''),
        meanings: { θ: 'Angle A', o: 'Opposite side', a: 'Adjacent side', h: 'Hypotenuse' },
      });
    case 'triangleAngles':
      // Plain numbers of degrees, as the tool reads them (a formula line can't hold 180°).
      if ((inputs.mode ?? 'sum') === 'sum') return fromBoxes(inputs, ['A + B + C = 180'], { A: 'ang1', B: 'ang2', C: 'ang3' });
      return fromBoxes(inputs, ['D = A + B'], { A: 'ang1', B: 'ang2', D: 'ext' }, { meanings: { D: 'Exterior angle', A: 'Remote interior angle', B: 'Remote interior angle' } });
    case 'slopeFromPoints':
      return fromBoxes(inputs, ['m = (y_2 - y_1) / (x_2 - x_1)', 'b = y_1 - m x_1'], { x_1: 'x1', y_1: 'y1', x_2: 'x2', y_2: 'y2' }, { extraFind: ['m', 'b'], meanings: { m: 'Slope', b: 'y-intercept' } });
    case 'pointSlope':
      if (inputs.mode === 'points') return fromBoxes(inputs, ['m = (y_2 - y_1) / (x_2 - x_1)', 'b = y_1 - m x_1'], { x_1: 'x1', y_1: 'y1', x_2: 'x2', y_2: 'y2' }, { extraFind: ['m', 'b'], meanings: { m: 'Slope', b: 'y-intercept' } });
      return fromBoxes(inputs, ['b = y_1 - m x_1'], { x_1: 'x1', y_1: 'y1', m: 'm' }, { extraFind: ['b'], meanings: { m: 'Slope', b: 'y-intercept' } });
    case 'area': {
      const shape = AREA[inputs.shape ?? 'rectangle'];
      if (!shape) return null;
      // A circle from its diameter.
      const known = inputs.shape === 'circle' && blank(inputs.r) && isNum(inputs.d) ? { d: 'd' } : shape.known;
      const lines = known.d ? ['r = d / 2', ...shape.lines] : shape.lines;
      const u = (inputs.unit ?? '').trim();
      const sheet = fromBoxes(inputs, lines, known, { unit: () => u, extraFind: shape.find, findUnits: Object.fromEntries(shape.find.map((f) => [f, u ? (shape.area?.includes(f) ? `${u}^2` : u) : ''])) });
      // Every box must be filled: nothing in an area problem is "to find" but the area and perimeter.
      return sheet && sheet.find.every((f) => shape.find.includes(f)) ? sheet : null;
    }
    case 'linearEq':
      return equationSheet([inputs.eq ?? ''], ['x']);
    case 'quadratic':
      return quadraticSheet(inputs.eq ?? '');
    default:
      return null;
  }
}
