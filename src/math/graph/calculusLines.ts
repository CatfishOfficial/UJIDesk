import { nodeText, parseStatement, type Node } from './parse';
import { substitute, type Plot } from './program';

/**
 * The lines "Explain this curve" can add to take a curve further: its
 * derivative, its inverse (the curve reflected in y = x) and the area under
 * it. Written as ordinary lines, so students see how each one is typed.
 */

export interface CalculusLines {
  derivative: string;
  inverse: string;
  /** Does the curve pass the horizontal line test (so its inverse is a function)? */
  oneToOne: boolean;
  /** The integral from one letter to another, as a line. */
  area: (from: string, to: string) => string;
}

const Y: Node = { t: 'var', name: 'y' };

/**
 * The horizontal line test, across x = −10…10: each unbroken piece of the
 * curve goes steadily up or down, and no two pieces reach the same height
 * (1/x passes; x² doesn't).
 */
export function oneToOne(f: (x: number) => number): boolean {
  const ys = Array.from({ length: 801 }, (_, k) => f(-10 + k / 40));
  const steps = ys.slice(1).map((y, k) => Math.abs(y - ys[k])).filter(Number.isFinite).sort((a, b) => a - b);
  if (!steps.length) return false;
  const typical = steps[Math.floor(steps.length / 2)] || 1e-9;
  // Break into pieces at gaps and at jumps far bigger than the curve's usual step (an asymptote).
  const pieces: number[][] = [];
  let cur: number[] = [];
  ys.forEach((y, k) => {
    if (!Number.isFinite(y) || (cur.length && Math.abs(y - ys[k - 1]) > 50 * typical)) {
      if (cur.length > 1) pieces.push(cur);
      cur = Number.isFinite(y) ? [y] : [];
    } else cur.push(y);
  });
  if (cur.length > 1) pieces.push(cur);
  if (!pieces.length) return false;
  const spans: [number, number][] = [];
  for (const p of pieces) {
    const dir = Math.sign(p[1] - p[0]);
    if (!dir || p.some((y, k) => k > 0 && Math.sign(y - p[k - 1]) !== dir)) return false;
    spans.push([Math.min(p[0], p[p.length - 1]), Math.max(p[0], p[p.length - 1])]);
  }
  return spans.every(([a, b], i) => spans.every(([c, d], j) => i === j || b < c || d < a));
}

/** Limits for a first area: a stretch near the origin where the curve is defined all the way. */
export function areaBounds(f: (x: number) => number): [number, number] {
  for (const [a, b] of [
    [0, 2],
    [1, 3],
    [-2, 0],
    [3, 5],
    [-5, -3],
  ]) {
    if (Array.from({ length: 41 }, (_, k) => f(a + ((b - a) * k) / 40)).every(Number.isFinite)) return [a, b];
  }
  return [0, 1];
}

/** For a y = f(x) curve's line: what to add. Null for anything else (a circle, a table). */
export function calculusFor(text: string, fnNames: Set<string>, plot: Plot | undefined): CalculusLines | null {
  if (!plot || plot.type !== 'fx' || plot.fill) return null;
  let st;
  try {
    st = parseStatement(text, fnNames);
  } catch {
    return null;
  }
  const passes = oneToOne(plot.f);
  const [L, R] = st.parts;
  // f(x) = …: use the function's own name, so the notation shows.
  if (st.rels.length === 1 && st.rels[0] === '=' && L.t === 'call' && fnNames.has(L.name) && L.args.length === 1 && L.args[0].t === 'var' && L.args[0].name === 'x') {
    const f = L.name;
    return { derivative: `y = ${f}'(x)`, inverse: `y = ${f}^(-1)(x)`, oneToOne: passes, area: (a, b) => `int_(${a})^(${b}) ${f}(x) dx` };
  }
  const body = st.rels.length === 0 ? L : st.rels.length === 1 && st.rels[0] === '=' && L.t === 'var' && L.name === 'y' ? R : null;
  if (!body) return null;
  const t = nodeText(body);
  const grouped = body.t === 'var' || body.t === 'num' || body.t === 'call' ? t : `(${t})`;
  return {
    derivative: `y = d/dx${body.t === 'call' || body.t === 'var' ? ` ${t}` : grouped}`,
    inverse: `x = ${nodeText(substitute(body, 'x', Y))}`,
    oneToOne: passes,
    area: (a, b) => `int_(${a})^(${b}) ${grouped} dx`,
  };
}
