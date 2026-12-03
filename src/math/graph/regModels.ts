import { parseStatement, type Node } from './parse';
import { solveLinear } from './regression';

/**
 * The regressions a table offers from its Fit menu: each one's line, written
 * with letters nothing else uses, and a starting guess worked out from the
 * data, so the fitter lands on the right curve (a logistic or a sine wave from
 * a bad start finds a worse one, or nothing).
 */

export type RegModelId = 'linear' | 'quadratic' | 'cubic' | 'quartic' | 'exponential' | 'logarithmic' | 'power' | 'logistic' | 'sinusoidal';

interface RegModel {
  id: RegModelId;
  name: string;
  /** How it looks, for the menu. */
  shape: string;
  /** The model's right side, with {x} for the column and {0}, {1}… for the letters to find. */
  rhs: string;
  /** The letters it would like, in slot order. */
  letters: string[];
  /** Starting guesses (in slot order) from the data, or a reason it can't fit. */
  guess: (xs: number[], ys: number[], deg: boolean) => number[][] | string;
  /** Fewest points it needs. */
  min: number;
}

/** Ordinary least squares for y ≈ Σ cₖ·basisₖ(x). */
function linearFit(xs: number[], ys: number[], basis: ((x: number) => number)[]): number[] | null {
  const m = basis.length;
  const A = Array.from({ length: m }, () => new Array(m).fill(0));
  const b = new Array(m).fill(0);
  for (let i = 0; i < xs.length; i++) {
    const row = basis.map((f) => f(xs[i]));
    if (row.some((v) => !Number.isFinite(v)) || !Number.isFinite(ys[i])) continue;
    for (let j = 0; j < m; j++) {
      b[j] += row[j] * ys[i];
      for (let k = 0; k < m; k++) A[j][k] += row[j] * row[k];
    }
  }
  return solveLinear(A, b);
}

const poly = (deg: number) => (xs: number[], ys: number[]) => {
  // Highest power first, to match the line's letters.
  const basis = Array.from({ length: deg + 1 }, (_, k) => (x: number) => x ** (deg - k));
  const c = linearFit(xs, ys, basis);
  return c ? [c] : 'These points are all at the same x, so there is no curve through them.';
};

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

export const REG_MODELS: RegModel[] = [
  { id: 'linear', name: 'Linear', shape: 'mx + b', rhs: '{0} {x} + {1}', letters: ['m', 'b'], min: 2, guess: poly(1) },
  { id: 'quadratic', name: 'Quadratic', shape: 'ax² + bx + c', rhs: '{0} {x}^2 + {1} {x} + {2}', letters: ['a', 'b', 'c'], min: 3, guess: poly(2) },
  { id: 'cubic', name: 'Cubic', shape: 'ax³ + bx² + cx + d', rhs: '{0} {x}^3 + {1} {x}^2 + {2} {x} + {3}', letters: ['a', 'b', 'c', 'd'], min: 4, guess: poly(3) },
  { id: 'quartic', name: 'Quartic', shape: 'ax⁴ + … + k', rhs: '{0} {x}^4 + {1} {x}^3 + {2} {x}^2 + {3} {x} + {4}', letters: ['a', 'b', 'c', 'd', 'k'], min: 5, guess: poly(4) },
  {
    id: 'exponential',
    name: 'Exponential',
    shape: 'a·bˣ',
    rhs: '{0} {1}^({x})',
    letters: ['a', 'b'],
    min: 2,
    guess: (xs, ys) => {
      const sign = ys.every((y) => y > 0) ? 1 : ys.every((y) => y < 0) ? -1 : 0;
      if (!sign) return 'An exponential stays on one side of the x-axis, but these y values are above and below it (or 0).';
      const c = linearFit(xs, ys.map((y) => Math.log(sign * y)), [() => 1, (x) => x]);
      return c ? [[sign * Math.exp(c[0]), Math.exp(c[1])]] : 'These points are all at the same x.';
    },
  },
  {
    id: 'logarithmic',
    name: 'Logarithmic',
    shape: 'a + b ln x',
    rhs: '{0} + {1} ln({x})',
    letters: ['a', 'b'],
    min: 2,
    guess: (xs, ys) => {
      if (xs.some((x) => x <= 0)) return 'ln x needs every x to be above 0.';
      const c = linearFit(xs, ys, [() => 1, (x) => Math.log(x)]);
      return c ? [c] : 'These points are all at the same x.';
    },
  },
  {
    id: 'power',
    name: 'Power',
    shape: 'a·xᵇ',
    rhs: '{0} {x}^{1}',
    letters: ['a', 'b'],
    min: 2,
    guess: (xs, ys) => {
      if (xs.some((x) => x <= 0)) return 'A power model needs every x to be above 0.';
      const sign = ys.every((y) => y > 0) ? 1 : ys.every((y) => y < 0) ? -1 : 0;
      if (!sign) return 'A power model stays on one side of the x-axis, but these y values are above and below it (or 0).';
      const c = linearFit(xs.map(Math.log), ys.map((y) => Math.log(sign * y)), [() => 1, (x) => x]);
      return c ? [[sign * Math.exp(c[0]), c[1]]] : 'These points are all at the same x.';
    },
  },
  {
    id: 'logistic',
    name: 'Logistic',
    shape: 'c / (1 + a·e^(−bx))',
    rhs: '{0}/(1 + {1} e^(-{2} {x}))',
    letters: ['c', 'a', 'b'],
    min: 3,
    guess: (xs, ys) => {
      if (!ys.every((y) => y > 0)) return 'A logistic curve here grows between 0 and a ceiling, so every y needs to be above 0.';
      const top = Math.max(...ys);
      const starts: number[][] = [];
      for (const k of [1.05, 1.2, 1.5, 2]) {
        const c = top * k;
        const z = ys.map((y) => Math.log(c / y - 1));
        const fit = linearFit(xs, z, [() => 1, (x) => x]);
        if (fit && fit.every(Number.isFinite)) starts.push([c, Math.exp(fit[0]), -fit[1]]);
      }
      return starts.length ? starts : [[top, 1, 1]];
    },
  },
  {
    id: 'sinusoidal',
    name: 'Sinusoidal',
    shape: 'a sin(bx + c) + d',
    rhs: '{0} sin({1} {x} + {2}) + {3}',
    letters: ['a', 'b', 'c', 'd'],
    min: 4,
    guess: (xs, ys, deg) => {
      const pts = xs.map((x, i) => [x, ys[i]]).sort((p, q) => p[0] - q[0]);
      const d = mean(ys);
      const a = (Math.max(...ys) - Math.min(...ys)) / 2 || 1;
      const span = pts[pts.length - 1][0] - pts[0][0] || 1;
      // Crossings of the midline: about two per period.
      let crossings = 0;
      for (let i = 1; i < pts.length; i++) if ((pts[i - 1][1] - d) * (pts[i][1] - d) < 0) crossings++;
      const base = crossings >= 2 ? (Math.PI * crossings) / span : (2 * Math.PI) / span;
      const toUnit = deg ? 180 / Math.PI : 1;
      const starts: number[][] = [];
      for (const scale of [1, 0.5, 2, 0.75, 1.5]) {
        const b = base * scale;
        // For each frequency, the best phase and amplitude come from a linear fit: p sin(bx) + q cos(bx) + d.
        const fit = linearFit(xs, ys, [(x) => Math.sin(b * x), (x) => Math.cos(b * x), () => 1]);
        if (fit && fit.every(Number.isFinite)) {
          const amp = Math.hypot(fit[0], fit[1]) || a;
          starts.push([amp, b * toUnit, Math.atan2(fit[1], fit[0]) * toUnit, fit[2]]);
        } else starts.push([a, b * toUnit, 0, d]);
      }
      return starts;
    },
  },
];

export const regModel = (id: RegModelId) => REG_MODELS.find((m) => m.id === id)!;

/** Letters free for a new regression's unknowns: not defined anywhere, not e, x, y, r or t. */
const POOL = ['a', 'b', 'c', 'd', 'k', 'h', 'm', 'n', 'p', 'q', 's', 'u', 'v', 'w'];

/** The line for a model: y_1 ~ a x_1^2 + b x_1 + c, with letters nothing else defines. */
export function regressionText(id: RegModelId, x: string, y: string, taken: Set<string>): string {
  const model = regModel(id);
  const used = new Set(taken);
  // A taken letter swaps for a spare one the model won't want itself, so a slider a gives k x² + b x + c.
  const letters = model.letters.map((want) => {
    const pick = !used.has(want) ? want : POOL.find((l) => !used.has(l) && !model.letters.includes(l)) ?? `${want}_${used.size}`;
    used.add(pick);
    return pick;
  });
  const rhs = model.rhs.replace(/\{x\}/g, x).replace(/\{(\d)\}/g, (_, k: string) => letters[+k]);
  return `${y} ~ ${rhs}`;
}

// ─── Recognizing a model's line ───

/** A tree as text, with the column as X and each unknown as P0, P1… in order of first use. */
function shapeOf(n: Node, params: string[], col: string): string {
  const seen: string[] = [];
  const go = (m: Node): string => {
    switch (m.t) {
      case 'num':
        return String(m.v);
      case 'var':
        if (m.name === col) return 'X';
        if (params.includes(m.name)) {
          if (!seen.includes(m.name)) seen.push(m.name);
          return `P${seen.indexOf(m.name)}`;
        }
        return m.name;
      case 'neg':
        return `-(${go(m.a)})`;
      case 'bin':
        return `(${go(m.a)}${m.op}${go(m.b)})`;
      case 'call':
        return `${m.name}(${m.args.map(go).join(',')})`;
      default:
        return '?';
    }
  };
  return go(n);
}

/** The unknowns of a tree in order of first use. */
function paramOrder(n: Node, params: string[]): string[] {
  const seen: string[] = [];
  const go = (m: Node) => {
    if (m.t === 'var' && params.includes(m.name) && !seen.includes(m.name)) seen.push(m.name);
    if ('a' in m && m.a && typeof m.a === 'object') go(m.a as Node);
    if ('b' in m && m.b && typeof m.b === 'object') go(m.b as Node);
    if (m.t === 'call') m.args.forEach(go);
  };
  go(n);
  return seen;
}

const templates = new Map<RegModelId, string>();
function templateShape(model: RegModel): string {
  let s = templates.get(model.id);
  if (s === undefined) {
    const text = `y_1 ~ ${model.rhs.replace(/\{x\}/g, 'x_1').replace(/\{(\d)\}/g, (_, k: string) => model.letters[+k])}`;
    try {
      s = shapeOf(parseStatement(text).parts[1], model.letters, 'x_1');
    } catch {
      s = '';
    }
    templates.set(model.id, s);
  }
  return s;
}

/**
 * Which model a regression line is, if it's one of the Fit menu's (however its
 * letters are named), and its unknowns in the model's slot order.
 */
export function matchModel(rhs: Node, params: string[], col: string): { model: RegModel; slots: string[] } | null {
  const shape = shapeOf(rhs, params, col);
  for (const model of REG_MODELS) {
    if (templateShape(model) === shape) {
      const order = paramOrder(rhs, params);
      // Slot k of the template is the k-th letter it uses first.
      const tOrder = paramOrder(parseStatement(`y_1 ~ ${model.rhs.replace(/\{x\}/g, 'x_1').replace(/\{(\d)\}/g, (_, k: string) => model.letters[+k])}`).parts[1], model.letters);
      const slots = model.letters.map((l) => order[tOrder.indexOf(l)]);
      if (slots.every(Boolean)) return { model, slots };
    }
  }
  return null;
}
