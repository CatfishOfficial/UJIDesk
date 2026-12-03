import type { DetectedProblem } from '../detect';
import { runProgram } from './program';

/**
 * When the backpack should graph what was typed instead of opening a solver:
 * the line is already in its final form (y = 3x + 9, y = 5, x = 3), so the
 * slope-intercept tool would only say it back, or it's an equation no solver
 * takes but the grapher draws (y = sin(x), x² + y² = 25, y > 2x + 1). Returns
 * the text to graph, or null to leave it to the solvers.
 */
export function graphInstead(text: string, detected: DetectedProblem | null): string | null {
  const t = text.trim().replace(/[−–]/g, '-');
  if (!/[=<>≤≥]/.test(t) || !/[xy]/.test(t)) return null;
  // A solver that has work to do keeps it: rearranging 2y = 4x + 6, factoring, a system...
  if (detected && !(detected.type === 'standardToSlope' && alreadyFinal(t))) return null;
  // The grapher has to draw it as it is: no errors, and no letters left over (they'd turn into sliders).
  const r = runProgram([{ id: 'q', text: t }], { deg: false })[0];
  if (!r || r.status !== 'ok' || !r.plots.length || r.missing?.length) return null;
  return t;
}

const NUM = String.raw`\d*\.?\d+(?:\/\d+)?`;
const X_TERM = new RegExp(`^[+-]?(?:${NUM})?x(?:\\/\\d+)?$`);
const C_TERM = new RegExp(`^[+-]?${NUM}$`);

/** y = mx + b (either order, one x-term and one number at most), y = c, or x = c: nothing left to simplify. */
export function alreadyFinal(eq: string): boolean {
  const m = /^\s*([xy])\s*=\s*(.+?)\s*$/.exec(eq);
  if (!m) return false;
  const rhs = m[2].replace(/\s+/g, '');
  if (m[1] === 'x') return C_TERM.test(rhs);
  const terms = rhs.split(/(?=[+-])/).filter(Boolean);
  const xs = terms.filter((s) => s.includes('x'));
  const cs = terms.filter((s) => !s.includes('x'));
  return terms.length <= 2 && xs.length <= 1 && cs.length <= 1 && xs.every((s) => X_TERM.test(s)) && cs.every((s) => C_TERM.test(s));
}
