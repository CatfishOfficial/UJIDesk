import { KHAN, type KhanLink } from '../../data/khan';
import type { WindowType } from '../../state/types';
import { extremaIn, fmtCoord, poisFx, rootsIn, snap } from './analyze';
import { classifyConic, fitQuadric } from './conics';
import { solveLinear } from './regression';
import type { Plot } from './program';

/**
 * "Explain this curve": what a student would want said about it, in plain
 * words. Recognition is numeric (sampling the compiled curve), so it works
 * however the equation was typed: y = 2(x − 1)² + 3 and y = 2x² − 4x + 5 are
 * the same parabola.
 */

export interface SolverOffer {
  type: WindowType;
  label: string;
  inputs: Record<string, string>;
}

export interface Explanation {
  title: string;
  /** Sentences with $math$ inline (RichText markup). */
  lines: string[];
  khan?: KhanLink[];
  solvers: SolverOffer[];
  /** The line as plain text, when it is one: lets two lines go to the Systems tool. */
  linear?: string;
}

// ─── Nice numbers ───────────────────────────────────────────────────

/** p/q with a small q, when v is (very nearly) one. */
function fraction(v: number): [number, number] | null {
  for (let q = 1; q <= 64; q++) {
    const p = Math.round(v * q);
    if (Math.abs(p / q - v) < 1e-9 * Math.max(1, Math.abs(v))) return [p, q];
  }
  return null;
}

const tidy = (v: number) => {
  const f = fraction(v);
  return f ? f[0] / f[1] : snap(v);
};

/** For RichText math: 3, {1/2}, −{2/3}, 1.4142. */
export function niceM(v: number): string {
  const f = fraction(v);
  if (f) {
    if (f[1] === 1) return String(f[0]);
    return `${f[0] < 0 ? '-' : ''}{${Math.abs(f[0])}/${f[1]}}`;
  }
  // Square roots of small integers read better exactly.
  for (let n = 2; n <= 200; n++) {
    const r = Math.sqrt(n);
    if (Number.isInteger(r)) continue;
    for (const k of [1, 2, 3, 4, 5]) {
      if (Math.abs(Math.abs(v) - k * r) < 1e-9) return `${v < 0 ? '-' : ''}${k === 1 ? '' : k}√${n}`;
    }
  }
  return fmtCoord(v).replace('−', '-');
}

/** x^2 as x², the way the other tools write it. */
const squared = (s: string) => s.replace(/\^2(?![0-9])/g, '²');

/** For solver inputs: 3, 1/2, -2/3, 1.4142. */
function niceP(v: number): string {
  const f = fraction(v);
  if (f) return f[1] === 1 ? String(f[0]) : `${f[0]}/${f[1]}`;
  return String(+snap(v).toFixed(6));
}

const pt = (x: number, y: number) => `$(${niceM(x)}, ${niceM(y)})$`;

/** a_n xⁿ + … + a_0 as text; coefficients low → high. */
function polyText(c: number[], v: string, markup: boolean): string {
  const fmt = markup ? niceM : niceP;
  let out = '';
  for (let d = c.length - 1; d >= 0; d--) {
    const a = c[d];
    if (a === 0) continue;
    const neg = a < 0;
    const mag = Math.abs(a);
    const coef = d > 0 && mag === 1 ? '' : fmt(mag);
    const term = `${coef}${d > 0 ? v : ''}${d > 1 ? `^${d}` : ''}`;
    out += out ? (neg ? ' - ' : ' + ') + term : (neg ? '-' : '') + term;
  }
  return out || '0';
}

// ─── Recognizers ────────────────────────────────────────────────────

const PROBE = [0.5, -1.7, 2.3, 3.9, -3.1, 6.2];
const okNear = (a: number, b: number) => Math.abs(a - b) <= 1e-7 * (1 + Math.abs(a) + Math.abs(b));

/** Coefficients (low → high) if f is a polynomial of degree ≤ 4. */
export function polyCoeffs(f: (x: number) => number): number[] | null {
  const base = [0, 1, -1, 2, -2];
  for (let d = 0; d <= 4; d++) {
    const xs = base.slice(0, d + 1);
    const ys = xs.map(f);
    if (!ys.every(Number.isFinite)) return null;
    const c = solveLinear(
      xs.map((x) => Array.from({ length: d + 1 }, (_, k) => x ** k)),
      ys,
    );
    if (!c) continue;
    const at = (x: number) => c.reduce((s, ck, k) => s + ck * x ** k, 0);
    if (PROBE.every((x) => Number.isFinite(f(x)) && okNear(f(x), at(x)))) {
      const t = c.map(tidy);
      while (t.length > 1 && t[t.length - 1] === 0) t.pop();
      return t;
    }
  }
  return null;
}

/** y = a|x − h| + k */
function absShape(f: (x: number) => number): { a: number; h: number; k: number } | null {
  const mL = f(-40) - f(-41);
  const mR = f(41) - f(40);
  if (![mL, mR].every(Number.isFinite) || !okNear(mL, -mR) || Math.abs(mR) < 1e-9) return null;
  // The two arms meet at the corner.
  const bL = f(-40) + 40 * mL;
  const bR = f(40) - 40 * mR;
  const h = (bR - bL) / (mL - mR);
  const k = bL + mL * h;
  const a = mR;
  const g = (x: number) => a * Math.abs(x - h) + k;
  if (![...PROBE, h + 0.3, h - 0.7].every((x) => okNear(f(x), g(x)))) return null;
  return { a: tidy(a), h: tidy(h), k: tidy(k) };
}

/** y = a·bˣ + k */
function expShape(f: (x: number) => number): { a: number; b: number; k: number } | null {
  const d0 = f(0) - f(-1);
  const d1 = f(1) - f(0);
  if (![d0, d1].every(Number.isFinite) || Math.abs(d0) < 1e-12) return null;
  const b = d1 / d0;
  if (!(b > 0) || okNear(b, 1)) return null;
  const a = d1 / (b - 1);
  const k = f(0) - a;
  const g = (x: number) => a * b ** x + k;
  if (!PROBE.slice(0, 4).every((x) => okNear(f(x), g(x)))) return null;
  return { a: tidy(a), b: tidy(b), k: tidy(k) };
}

/** A repeating wave: its period, midline and amplitude. */
function waveShape(f: (x: number) => number): { period: number; mid: number; amp: number } | null {
  const ex = extremaIn(f, -20, 20, 4000).filter((e) => e.kind === 'max');
  if (ex.length < 3) return null;
  const gaps = ex.slice(1).map((e, i) => e.x - ex[i].x);
  const period = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  if (!gaps.every((g) => Math.abs(g - period) < 1e-4 * Math.max(1, period))) return null;
  if (![0.3, 1.1, -2.6, 4.4].every((x) => okNear(f(x), f(x + period)) || Math.abs(f(x) - f(x + period)) < 1e-6)) return null;
  const mins = extremaIn(f, ex[0].x, ex[0].x + period, 2000).filter((e) => e.kind === 'min');
  const top = ex[0].y;
  const bottom = mins.length ? Math.min(...mins.map((m) => m.y)) : NaN;
  if (!Number.isFinite(bottom)) return null;
  return { period: tidy(period), mid: tidy((top + bottom) / 2), amp: tidy((top - bottom) / 2) };
}

/** π-friendly: 2π, π/2, 4π/3. */
function piText(v: number): string {
  const f = fraction(v / Math.PI);
  if (f && f[1] <= 12) {
    const [p, q] = f;
    const top = `${p === 1 ? '' : p === -1 ? '-' : p}π`;
    return q === 1 ? top : `{${top}/${q}}`;
  }
  return niceM(v);
}

function listOf(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

// ─── Explain ────────────────────────────────────────────────────────

export function explainPlot(plot: Plot): Explanation | null {
  switch (plot.type) {
    case 'fx':
      return explainFx(plot.f, !!plot.fill);
    case 'fy':
      return explainFy(plot.f);
    case 'implicit':
      return explainImplicit(plot.g, !!plot.fill);
    case 'polar':
      return { title: 'Polar curve', lines: ['Polar curves are drawn by angle: for each angle $θ$ around the origin, $r$ says how far out to go.', `This one is traced for $θ$ from $${piText(plot.range[0])}$ to $${piText(plot.range[1])}$.`], solvers: [] };
    case 'param':
      return { title: 'Parametric curve', lines: ['A parametric curve is traced over time: at each moment $t$, the point is at $(x(t), y(t))$.', `This one is traced for $t$ from $${piText(plot.range[0])}$ to $${piText(plot.range[1])}$.`], solvers: [] };
    case 'point': {
      const { x, y } = plot;
      const where = x === 0 && y === 0 ? 'the origin' : x === 0 ? 'the y-axis' : y === 0 ? 'the x-axis' : `quadrant ${x > 0 ? (y > 0 ? 'I' : 'IV') : y > 0 ? 'II' : 'III'}`;
      return { title: 'Point', lines: [`The point ${pt(x, y)} is on ${where}: ${niceM(Math.abs(x))} ${x < 0 ? 'left' : 'right'} and ${niceM(Math.abs(y))} ${y < 0 ? 'down' : 'up'} from the origin.`.replace(/: 0 (left|right) and/, ':').replace(/ and 0 (up|down) from/, ' from')], solvers: [] };
    }
  }
}

function explainFx(f: (x: number) => number, shaded: boolean): Explanation {
  const region = shaded ? ' The shading shows every point that makes the inequality true; a dashed edge means the edge itself is left out.' : '';
  const c = polyCoeffs(f);
  if (c) {
    if (c.length === 1) {
      const k = c[0];
      return { title: 'Horizontal line', lines: [`A **horizontal line**: $y$ is ${niceM(k)} everywhere, so its slope is $0$.${region}`], solvers: [], linear: `y = ${niceP(k)}`, khan: KHAN.slope };
    }
    if (c.length === 2) {
      const [b, m] = c;
      const lines = [
        `A **line** with slope $${niceM(m)}$: every step of 1 to the right, it goes ${m > 0 ? 'up' : 'down'} ${niceM(Math.abs(m))}.`,
        `It crosses the y-axis at ${pt(0, b)}${b === 0 ? '' : ` and the x-axis at ${pt(-b / m, 0)}`}.${region}`,
      ];
      const eq = `y = ${polyText(c, 'x', false)}`;
      return {
        title: 'Line',
        lines,
        khan: KHAN.slope,
        linear: eq,
        solvers: [
          { type: 'standardToSlope', label: 'Standard → slope-intercept', inputs: { eq } },
          { type: 'pointSlope', label: 'Point-slope form', inputs: { mode: 'slope', x1: '0', y1: niceP(b), m: niceP(m), x2: '', y2: '' } },
        ],
      };
    }
    if (c.length === 3) {
      const [cc, b, a] = c;
      const h = -b / (2 * a);
      const k = f(h);
      const D = b * b - 4 * a * cc;
      const roots = D < 0 ? [] : D === 0 ? [h] : [(-b - Math.sqrt(D)) / (2 * a), (-b + Math.sqrt(D)) / (2 * a)].sort((p, q) => p - q);
      const poly = polyText(c, 'x', false);
      return {
        title: 'Parabola',
        lines: [
          `A **parabola** (a quadratic) that opens ${a > 0 ? 'up' : 'down'}, since the $x^2$ term is ${a > 0 ? 'positive' : 'negative'}.`,
          `Its vertex, the ${a > 0 ? 'lowest' : 'highest'} point, is ${pt(h, k)}, and it's symmetric about the line $x = ${niceM(h)}$.`,
          D < 0
            ? 'It never touches the x-axis, so $' + polyText(c, 'x', true) + ' = 0$ has no real solutions.'
            : roots.length === 1
              ? `It just touches the x-axis at ${pt(roots[0], 0)}: one repeated root.`
              : `It crosses the x-axis at ${pt(roots[0], 0)} and ${pt(roots[1], 0)}: those are the roots.`,
          `It crosses the y-axis at ${pt(0, cc)}.${region}`,
        ],
        khan: KHAN.quadratic,
        solvers: [
          { type: 'quadratic', label: 'Quadratic formula', inputs: { eq: `${squared(poly)} = 0` } },
          { type: 'factoring', label: 'Factoring', inputs: { expr: squared(poly) } },
        ],
      };
    }
    const deg = c.length - 1;
    const name = deg === 3 ? 'cubic' : 'quartic';
    const roots = rootsIn(f, -50, 50, 4000);
    const turns = poisFx(f, -50, 50).filter((p) => p.kind === 'max' || p.kind === 'min');
    return {
      title: deg === 3 ? 'Cubic' : 'Quartic',
      lines: [
        `A **${name}**: a polynomial of degree ${deg}, $y = ${polyText(c, 'x', true)}$.`,
        roots.length ? `It crosses the x-axis at ${listOf(roots.slice(0, 4).map((r) => pt(r, 0)))}.` : "It doesn't cross the x-axis.",
        turns.length ? `It turns around at ${listOf(turns.slice(0, 4).map((p) => pt(p.x, p.y)))}.` : "It never turns around: it keeps going the same way.",
        `${deg === 3 ? 'Like every cubic, its two ends head in opposite directions.' : 'Its two ends head the same way.'}${region}`,
      ],
      solvers: [],
    };
  }
  const v = absShape(f);
  if (v) {
    return {
      title: 'Absolute value',
      lines: [
        `A **V shape** (absolute value) with its corner at ${pt(v.h, v.k)}, opening ${v.a > 0 ? 'up' : 'down'}.`,
        `Each arm is a straight line, with slopes $${niceM(Math.abs(v.a))}$ and $${niceM(-Math.abs(v.a))}$.${region}`,
      ],
      solvers: [],
    };
  }
  const ex = expShape(f);
  if (ex) {
    return {
      title: 'Exponential',
      lines: [
        `An **exponential** curve: each step of 1 to the right multiplies its distance from $y = ${niceM(ex.k)}$ by $${niceM(ex.b)}$, so it ${ex.b > 1 ? 'grows faster and faster' : 'shrinks toward that line'}.`,
        `It gets closer and closer to $y = ${niceM(ex.k)}$ (its asymptote) without reaching it, and crosses the y-axis at ${pt(0, ex.a + ex.k)}.${region}`,
      ],
      solvers: [],
    };
  }
  const w = waveShape(f);
  if (w) {
    return {
      title: 'Wave',
      lines: [
        `A **wave** that repeats every $${piText(w.period)}$ (its period).`,
        `It swings $${niceM(w.amp)}$ above and below its midline $y = ${niceM(w.mid)}$, so it runs from $${niceM(w.mid - w.amp)}$ to $${niceM(w.mid + w.amp)}$.${region}`,
      ],
      solvers: [],
    };
  }
  // Anything else: where it crosses, where it turns, where it's defined.
  const pois = poisFx(f, -20, 20);
  const roots = pois.filter((p) => p.kind === 'root');
  const turns = pois.filter((p) => p.kind === 'max' || p.kind === 'min');
  const y0 = pois.find((p) => p.kind === 'yint');
  const lines: string[] = [];
  const start = domainEdge(f);
  if (start) lines.push(`It's only defined for $x ${start.side === 'left' ? '≥' : '≤'} ${niceM(start.x)}$${Number.isFinite(f(start.x)) ? `, ${start.side === 'left' ? 'starting' : 'ending'} at ${pt(start.x, f(start.x))}` : ''}.`);
  lines.push(roots.length ? `Between $x = -20$ and $20$ it crosses the x-axis at ${listOf(roots.slice(0, 4).map((p) => pt(p.x, 0)))}${roots.length > 4 ? ' and more' : ''}.` : "It doesn't cross the x-axis between $x = -20$ and $20$.");
  if (turns.length) lines.push(`It turns around at ${listOf(turns.slice(0, 3).map((p) => pt(p.x, p.y)))}${turns.length > 3 ? ' and more' : ''}.`);
  if (y0) lines.push(`It crosses the y-axis at ${pt(0, y0.y)}.`);
  if (region) lines.push(region.trim());
  lines.push('Click the grey dots on the curve for exact coordinates.');
  return { title: 'Curve', lines, solvers: [] };
}

/** Where a curve like √(x − 2) starts. */
function domainEdge(f: (x: number) => number): { x: number; side: 'left' | 'right' } | null {
  const left = Number.isFinite(f(-1000));
  const right = Number.isFinite(f(1000));
  if (left === right) return null;
  let a = -1000;
  let b = 1000;
  for (let i = 0; i < 80; i++) {
    const m = (a + b) / 2;
    if (Number.isFinite(f(m)) === right) b = m;
    else a = m;
  }
  const edge = right ? b : a;
  return { x: tidy(edge), side: right ? 'left' : 'right' };
}

function explainFy(f: (y: number) => number): Explanation {
  const c = polyCoeffs(f);
  if (c && c.length === 1) {
    return { title: 'Vertical line', lines: [`A **vertical line**: every point on it has $x = ${niceM(c[0])}$.`, 'Its slope is undefined: it rises without ever running sideways.'], solvers: [], linear: `x = ${niceP(c[0])}`, khan: KHAN.slope };
  }
  if (c && c.length === 3) {
    const [cc, b, a] = c;
    const k = -b / (2 * a);
    return {
      title: 'Sideways parabola',
      lines: [`A **sideways parabola**, opening ${a > 0 ? 'right' : 'left'}, with its vertex at ${pt(f(k), k)}.`, `It's symmetric about the line $y = ${niceM(k)}$ and crosses the x-axis at ${pt(cc, 0)}.`],
      solvers: [],
    };
  }
  return { title: 'Curve', lines: ['A curve written as $x = $ something of $y$, so it can turn back on itself sideways.'], solvers: [] };
}

function explainImplicit(g: (x: number, y: number) => number, shaded: boolean): Explanation {
  const region = shaded ? ' The shading shows every point that makes the inequality true.' : '';
  const q = fitQuadric(g);
  const conic = q && classifyConic(q);
  if (conic) {
    switch (conic.kind) {
      case 'circle':
        return {
          title: 'Circle',
          lines: [
            `A **circle** centred at ${pt(conic.h, conic.k)} with radius $${niceM(conic.r)}$.`,
            `In standard form: $(x ${conic.h < 0 ? '+' : '-'} ${niceM(Math.abs(conic.h))})^2 + (y ${conic.k < 0 ? '+' : '-'} ${niceM(Math.abs(conic.k))})^2 = ${niceM(conic.r * conic.r)}$.`.replace(/\(x - 0\)/g, 'x').replace(/\(y - 0\)/g, 'y'),
            `Every point on it is exactly ${niceM(conic.r)} from the centre.${region}`,
          ],
          solvers: [],
        };
      case 'ellipse':
        return {
          title: 'Ellipse',
          lines: conic.tilted
            ? [`A tilted **ellipse** (an oval) centred at ${pt(conic.h, conic.k)}.${region}`]
            : [
                `An **ellipse** (an oval) centred at ${pt(conic.h, conic.k)}.`,
                `It reaches $${niceM(conic.a)}$ left and right of the centre and $${niceM(conic.b)}$ up and down.${region}`,
              ],
          solvers: [],
        };
      case 'parabola':
        return {
          title: 'Parabola',
          lines: conic.opens === 'tilted' ? [`A tilted **parabola**.${region}`] : [`A **parabola** opening ${conic.opens}, with its vertex at ${pt(conic.h, conic.k)}.${region}`],
          solvers: [],
          khan: conic.opens === 'up' || conic.opens === 'down' ? KHAN.quadratic : undefined,
        };
      case 'hyperbola':
        return {
          title: 'Hyperbola',
          lines: [
            `A **hyperbola**: two curves that open ${conic.opens === 'sideways' ? 'left and right' : conic.opens === 'up and down' ? 'up and down' : 'away from each other at a tilt'}, centred at ${pt(conic.h, conic.k)}.`,
            conic.a !== undefined && conic.b !== undefined
              ? `Far from the centre they hug two straight lines (asymptotes) with slopes $±${niceM(conic.opens === 'sideways' ? conic.b / conic.a : conic.a / conic.b)}$...`.replace('...', `.${region}`)
              : `Far from the centre they hug two straight lines, the asymptotes.${region}`,
          ],
          solvers: [],
        };
      case 'empty':
        return { title: 'No points', lines: [`No real point makes that true, so there's nothing to draw.${region}`], solvers: [] };
      case 'line':
        break;
    }
  }
  return { title: 'Curve', lines: [`An equation in $x$ and $y$: the curve is every point that makes it true.${region}`, 'Click the grey dots for where it crosses the axes.'], solvers: [] };
}
