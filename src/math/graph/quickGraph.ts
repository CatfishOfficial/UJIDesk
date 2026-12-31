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

/**
 * "Graph y = x² − 4", "sketch the line 2x + 3y = 6", "plot x^2 and 2x + 1": they
 * said graph, so it's graphed, whatever a solver could have done with it. One
 * curve a line. Null when it didn't start that way, or there's nothing to draw.
 */
export function askedToGraph(text: string): string | null {
  const t = text.trim().replace(/[−–]/g, '-').replace(/[?.]+$/, '');
  const m = /^(?:please\s+)?(?:(?:can you\s+)?(?:graph|plot|sketch|draw)|(?:the\s+|show\s+(?:me\s+)?the\s+)?graph\s+of)\s*:?\s+(?:me\s+)?(?:the\s+)?(?:(?:graph|line|parabola|function|equation|curve|inequality|circle|ellipse|hyperbola|system|lines|functions|equations)s?\s+)?(?:of\s+)?(?:the\s+)?(?:(?:line|function|equation|parabola)\s+)?(.+)$/i.exec(t);
  if (!m) return null;
  const draws = (one: string): string | null => {
    const eq = /[=<>≤≥]/.test(one) ? one : /x/.test(one) && !/[a-z]{3,}/i.test(one.replace(/sqrt|cbrt|abs|sin|cos|tan|sec|csc|cot|arc|log|ln|exp|floor|ceil/gi, '')) ? `y = ${one}` : null;
    if (!eq || !/[xy]|\br\b|θ|theta/.test(eq)) return null;
    const r = runProgram([{ id: 'q', text: eq }], { deg: false })[0];
    return r && r.status === 'ok' && r.plots.length && !r.missing?.length ? eq : null;
  };
  const whole = draws(m[1].trim());
  if (whole) return whole;
  const parts = m[1].split(/\s+and\s+|\s*;\s*|\s*,\s*(?:and\s+)?/).map((p) => draws(p.trim()));
  return parts.length > 1 && parts.length < 6 && parts.every(Boolean) ? parts.join('\n') : null;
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
