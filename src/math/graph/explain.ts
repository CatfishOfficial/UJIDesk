import { KHAN, type KhanLink } from '../../data/khan';
import type { WindowType } from '../../state/types';
import { extremaIn, fmtCoord, poisFx, snap } from './analyze';
import { classifyConic, fitQuadric } from './conics';
import { solveLinear } from './regression';
import { analyzeRational, evalP, factorP, polyMarkup, wholeFraction, type Root } from './polyfit';
import type { Node } from './parse';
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

/** Coefficients (low → high) if f is a polynomial of degree ≤ 10. */
export function polyCoeffs(f: (x: number) => number, maxDeg = 10): number[] | null {
  const base = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5];
  for (let d = 0; d <= maxDeg; d++) {
    const xs = base.slice(0, d + 1);
    const ys = xs.map(f);
    if (!ys.every(Number.isFinite)) return null;
    const c = solveLinear(
      xs.map((x) => Array.from({ length: d + 1 }, (_, k) => x ** k)),
      ys,
    );
    if (!c) continue;
    const t = c.map(tidy);
    // Rounding grows with the degree, so the tidied coefficients get a say too.
    const fits = (cs: number[]) => PROBE.every((x) => Number.isFinite(f(x)) && okNear(f(x), evalP(cs, x)));
    if (fits(c) || fits(t)) {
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
      return explainFx(plot.f, !!plot.fill, plot.node);
    case 'fy':
      return explainFy(plot.f);
    case 'implicit':
      return explainImplicit(plot.g, !!plot.fill);
    case 'polar':
      return { title: 'Polar curve', lines: ['Polar curves are drawn by angle: for each angle $θ$ around the origin, $r$ says how far out to go.', `This one is traced for $θ$ from $${piText(plot.range[0])}$ to $${piText(plot.range[1])}$.`], solvers: [] };
    case 'param':
      return { title: 'Parametric curve', lines: ['A parametric curve is traced over time: at each moment $t$, the point is at $(x(t), y(t))$.', `This one is traced for $t$ from $${piText(plot.range[0])}$ to $${piText(plot.range[1])}$.`], solvers: [] };
    case 'area': {
      const { from, to, value, v } = plot;
      // Whether any of the region dips under the axis.
      let under = false;
      let over = false;
      for (let k = 0; k <= 200; k++) {
        const y = plot.f(from + ((to - from) * k) / 200);
        if (y < 0) under = true;
        if (y > 0) over = true;
      }
      return {
        title: 'Definite integral',
        lines: [
          `The shading is the region between the curve and the x-axis, from $${v} = ${niceM(from)}$ to $${v} = ${niceM(to)}$.`,
          over && under
            ? `The integral adds it up with signs: the part above the x-axis counts as positive and the part under it as negative, so it comes to $${niceM(value)}$.`
            : under
              ? `It's all under the x-axis, so the integral is negative: $${niceM(value)}$. The area itself is $${niceM(Math.abs(value))}$.`
              : `That area is the integral: $${niceM(value)}$.`,
          'Change the limits to watch it grow or shrink.',
        ],
        solvers: [],
      };
    }
    case 'path': {
      const { pts, closed, arrow } = plot;
      const len = (a: [number, number], b: [number, number]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (closed) {
        const sides = pts.map((p, i) => len(p, pts[(i + 1) % pts.length]));
        // The shoelace formula.
        const area = Math.abs(pts.reduce((s, p, i) => s + p[0] * pts[(i + 1) % pts.length][1] - pts[(i + 1) % pts.length][0] * p[1], 0)) / 2;
        return { title: pts.length === 3 ? 'Triangle' : pts.length === 4 ? 'Quadrilateral' : `Polygon with ${pts.length} sides`, lines: [`Its sides are ${listOf(sides.map((s) => `$${niceM(s)}$`))}, so its perimeter is $${niceM(sides.reduce((a, b) => a + b, 0))}$.`, `Its area is $${niceM(area)}$.`], solvers: [] };
      }
      if (pts.length > 2) return { title: 'Path', lines: [`${pts.length - 1} segments joined end to end, $${niceM(pts.slice(1).reduce((s, p, i) => s + len(pts[i], p), 0))}$ long in all.`], solvers: [] };
      const [a, b] = pts;
      const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
      const line = `From ${pt(...a)} to ${pt(...b)}: $${niceM(Math.abs(dx))}$ ${dx < 0 ? 'left' : 'right'} and $${niceM(Math.abs(dy))}$ ${dy < 0 ? 'down' : 'up'}.`;
      return { title: arrow ? 'Vector' : 'Segment', lines: [line, `By the Pythagorean theorem its length is $${niceM(len(a, b))}$.`], solvers: [] };
    }
    case 'point': {
      const { x, y } = plot;
      const where = x === 0 && y === 0 ? 'the origin' : x === 0 ? 'the y-axis' : y === 0 ? 'the x-axis' : `quadrant ${x > 0 ? (y > 0 ? 'I' : 'IV') : y > 0 ? 'II' : 'III'}`;
      return { title: 'Point', lines: [`The point ${pt(x, y)} is on ${where}: ${niceM(Math.abs(x))} ${x < 0 ? 'left' : 'right'} and ${niceM(Math.abs(y))} ${y < 0 ? 'down' : 'up'} from the origin.`.replace(/: 0 (left|right) and/, ':').replace(/ and 0 (up|down) from/, ' from')], solvers: [] };
    }
  }
}

function explainFx(f: (x: number) => number, shaded: boolean, node?: Node): Explanation {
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
    return explainPoly(f, c, region);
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
  const rat = analyzeRational(f, node);
  if (rat) return explainRational(f, rat, region);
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
  lines.push('Click the gray dots on the curve for exact coordinates.');
  return { title: 'Curve', lines, solvers: [] };
}

const POLY_NAMES: Record<number, string> = { 3: 'cubic', 4: 'quartic', 5: 'quintic' };
const MULT_NAMES: Record<number, string> = { 2: 'double', 3: 'triple', 4: 'quadruple' };

/** A root for a sentence: exact when known, else a rounded decimal. */
function rootText(r: Root): string {
  if (r.exact && !r.exact.includes('±')) return `$(${r.exact}, 0)$`;
  return pt(r.x, 0);
}

/** Crossing and touching roots, said the way a teacher would. */
function rootSentences(roots: Root[]): string[] {
  if (!roots.length) return ["It never touches the x-axis: it has no real roots."];
  const out: string[] = [];
  const cross = roots.filter((r) => r.mult % 2 === 1);
  const touch = roots.filter((r) => r.mult % 2 === 0);
  if (cross.length) out.push(`It crosses the x-axis at ${listOf(cross.slice(0, 6).map(rootText))}${cross.length > 6 ? ' and more' : ''}.`);
  if (touch.length) out.push(`It touches the x-axis without crossing at ${listOf(touch.map(rootText))}: ${touch.length === 1 ? 'a' : 'each a'} ${MULT_NAMES[touch[0].mult] ?? `${touch[0].mult}-fold`} root, so the curve bounces off.`);
  const flat = cross.filter((r) => r.mult >= 3);
  if (flat.length) out.push(`At ${listOf(flat.map(rootText))} it flattens out as it crosses (a ${MULT_NAMES[flat[0].mult] ?? `${flat[0].mult}-fold`} root).`);
  const surds = [...new Set(roots.filter((r) => r.exact?.includes('±')).map((r) => r.exact!))];
  for (const sd of surds) out.push(`Exactly, two of those roots are $x = ${sd}$.`);
  return out;
}

/** A polynomial of degree 3 or more: roots, factored form, ends and turns. */
function explainPoly(f: (x: number) => number, c: number[], region: string): Explanation {
  const deg = c.length - 1;
  const name = POLY_NAMES[deg] ?? `degree-${deg} polynomial`;
  const lead = c[deg];
  const { roots, factored } = factorP(c);
  const turns = poisFx(f, -50, 50).filter((p) => p.kind === 'max' || p.kind === 'min');
  const even = deg % 2 === 0;
  const right = lead > 0 ? '∞' : '-∞';
  const left = even ? right : lead > 0 ? '-∞' : '∞';
  const lines = [
    `A **${name}**: a polynomial of degree ${deg}, $y = ${polyMarkup(c)}$.`,
    ...(factored ? [`Factored, it's $y = ${factored}$.`] : []),
    ...rootSentences(roots),
    `Its ends follow the leading term $${polyMarkup([...new Array(deg).fill(0), lead])}$: the degree is ${even ? 'even' : 'odd'} and the leading coefficient is ${lead > 0 ? 'positive' : 'negative'}, so as $x → ∞$, $y → ${right}$, and as $x → -∞$, $y → ${left}$.`,
    turns.length
      ? `It turns around ${turns.length === 1 ? 'once' : `${turns.length} times`} (a degree-${deg} polynomial can turn at most ${deg - 1} times): at ${listOf(turns.slice(0, 5).map((p) => pt(p.x, p.y)))}${turns.length > 5 ? ' and more' : ''}.`
      : `It never turns around: it keeps going ${lead > 0 ? 'up' : 'down'} to the right.`,
    `It crosses the y-axis at ${pt(0, c[0])}.${region}`,
  ];
  return { title: name[0].toUpperCase() + name.slice(1), lines, solvers: [] };
}

/** One polynomial over another: holes, asymptotes, zeros and domain. */
function explainRational(f: (x: number) => number, r: NonNullable<ReturnType<typeof analyzeRational>>, region: string): Explanation {
  const { P, Q, poles, holes, zeros, asymptote } = r;
  // A polynomial with a hole: explain the polynomial, then the hole.
  if (Q.length < 2) {
    const base = explainFx((x) => evalP(P, x), false);
    const hole = holes.map((h) => `$(${h.exact ?? niceM(h.x)}, ${niceM(h.y)})$`);
    return {
      ...base,
      title: `${base.title} with ${holes.length === 1 ? 'a hole' : 'holes'}`,
      lines: [
        ...base.lines,
        `But it has ${holes.length === 1 ? 'a **hole**' : '**holes**'} at ${listOf(hole)}: the expression divides by 0 there (a factor cancels from the top and bottom), so ${holes.length === 1 ? 'that point is' : 'those points are'} missing from the graph.${region}`,
      ],
      solvers: [],
    };
  }
  const shown = wholeFraction(P, Q);
  const lines = [`A **rational function**: one polynomial divided by another. With common factors canceled, it's $y = {${polyMarkup(shown.P)}/${polyMarkup(shown.Q)}}$.`];
  const xs = (list: { x: number; exact?: string }[]) => listOf(list.map((p) => `$x = ${p.exact && !p.exact.includes('±') ? p.exact : niceM(p.x)}$`));
  if (poles.length) {
    const same = poles.filter((p) => p.mult % 2 === 0);
    lines.push(
      `It has ${poles.length === 1 ? 'a **vertical asymptote**' : '**vertical asymptotes**'} at ${xs(poles)}: the bottom is 0 there and the top isn't, so the curve shoots off toward $±∞$ on either side.` +
        (same.length ? ` At ${xs(same)} both sides go the same way (the bottom's factor is squared).` : ''),
    );
  } else lines.push("The bottom is never 0, so it has no vertical asymptotes.");
  if (holes.length) lines.push(`It has ${holes.length === 1 ? 'a **hole**' : '**holes**'} at ${listOf(holes.map((h) => `$(${h.exact ?? niceM(h.x)}, ${niceM(h.y)})$`))}: the top and bottom are both 0 there, because a factor cancels. The curve passes right by, but that point is missing.`);
  const degP = P.length - 1;
  const degQ = Q.length - 1;
  if (asymptote.kind === 'horizontal')
    lines.push(
      degP < degQ
        ? `Far to the left and right it gets closer and closer to $y = 0$, its **horizontal asymptote**, because the bottom has the higher degree.`
        : `Far to the left and right it levels off toward $y = ${niceM(asymptote.y)}$, its **horizontal asymptote**: the top and bottom have the same degree, so it's the ratio of their leading coefficients.`,
    );
  else if (asymptote.kind === 'slant') lines.push(`Its top is one degree higher than its bottom, so far out it follows the **slant asymptote** $y = ${polyMarkup([asymptote.b, asymptote.m])}$ (what you get by dividing the top by the bottom).`);
  else lines.push(`Its top is ${degP - degQ} degrees higher than its bottom, so far out it has no flat or slanted asymptote: it follows $y = ${polyMarkup(asymptote.q)}$.`);
  lines.push(...(zeros.length ? rootSentences(zeros) : ["It never touches the x-axis: the top is never 0 where the function is defined."]));
  const y0 = f(0);
  if (Number.isFinite(y0)) lines.push(`It crosses the y-axis at ${pt(0, y0)}.`);
  else if (poles.some((p) => p.x === 0)) lines.push("It never crosses the y-axis: $x = 0$ is one of its asymptotes.");
  const gaps = [...poles, ...holes].sort((p, q) => p.x - q.x);
  if (gaps.length) lines.push(`Its domain is every real number except ${listOf(gaps.map((p) => `$${p.exact && !p.exact.includes('±') ? p.exact : niceM(p.x)}$`))}.${region}`);
  else if (region) lines.push(region.trim());
  const solvers: SolverOffer[] = [];
  // Only quadratics that factor over the reals (x² + 1 doesn't).
  const quad = (c: number[]) => c.length === 3 && c.every(Number.isInteger) && c[1] * c[1] - 4 * c[2] * c[0] >= 0;
  if (quad(shown.P)) solvers.push({ type: 'factoring', label: 'Factor the top', inputs: { expr: squared(polyText(shown.P, 'x', false)) } });
  if (quad(shown.Q)) solvers.push({ type: 'factoring', label: 'Factor the bottom', inputs: { expr: squared(polyText(shown.Q, 'x', false)) } });
  return { title: 'Rational function', lines, solvers };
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
            `A **circle** centered at ${pt(conic.h, conic.k)} with radius $${niceM(conic.r)}$.`,
            `In standard form: $(x ${conic.h < 0 ? '+' : '-'} ${niceM(Math.abs(conic.h))})^2 + (y ${conic.k < 0 ? '+' : '-'} ${niceM(Math.abs(conic.k))})^2 = ${niceM(conic.r * conic.r)}$.`.replace(/\(x - 0\)/g, 'x').replace(/\(y - 0\)/g, 'y'),
            `Every point on it is exactly ${niceM(conic.r)} from the center.${region}`,
          ],
          solvers: [],
        };
      case 'ellipse':
        return {
          title: 'Ellipse',
          lines: conic.tilted
            ? [`A tilted **ellipse** (an oval) centered at ${pt(conic.h, conic.k)}.${region}`]
            : [
                `An **ellipse** (an oval) centered at ${pt(conic.h, conic.k)}.`,
                `It reaches $${niceM(conic.a)}$ left and right of the center and $${niceM(conic.b)}$ up and down.${region}`,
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
            `A **hyperbola**: two curves that open ${conic.opens === 'sideways' ? 'left and right' : conic.opens === 'up and down' ? 'up and down' : 'away from each other at a tilt'}, centered at ${pt(conic.h, conic.k)}.`,
            conic.a !== undefined && conic.b !== undefined
              ? `Far from the center they hug two straight lines (asymptotes) with slopes $±${niceM(conic.opens === 'sideways' ? conic.b / conic.a : conic.a / conic.b)}$...`.replace('...', `.${region}`)
              : `Far from the center they hug two straight lines, the asymptotes.${region}`,
          ],
          solvers: [],
        };
      case 'empty':
        return { title: 'No points', lines: [`No real point makes that true, so there's nothing to draw.${region}`], solvers: [] };
      case 'line':
        break;
    }
  }
  return { title: 'Curve', lines: [`An equation in $x$ and $y$: the curve is every point that makes it true.${region}`, 'Click the gray dots for where it crosses the axes.'], solvers: [] };
}
