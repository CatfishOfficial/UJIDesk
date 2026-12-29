import { compute } from '../math/calcCompute';
import { detectProblem, type DetectedProblem } from '../math/detect';
import { procedureFromText } from '../math/formula/procedure';

/**
 * Where a question typed after `ai` goes. Code answers first, with no AI call,
 * whenever it can do so exactly: plain arithmetic goes to the calculator, a
 * problem a UJI tool recognizes opens that tool, and formulas written out
 * (lines with "=", separated by ; or new lines) go to the formula engine.
 * Everything else, and anything asking why or how, goes to the AI.
 */
export type AiRoute =
  | { kind: 'calc'; expr: string; value: string; exact: string | null }
  | { kind: 'problem'; problem: DetectedProblem }
  | { kind: 'formula'; text: string }
  | { kind: 'ask'; prompt: string };

/** Asking for an explanation, not just an answer: that's the AI's job, even if a tool could solve it. */
const EXPLAIN = /\b(why|how|explain|what does|what do|mean|meaning|difference|understand|teach|show me how|help me|should i|when do)\b/i;
const LEAD = /^(?:what\s+is|what's|whats|calculate|compute|evaluate|work out|find)\s+/i;
/** Digits, operators and the calculator's own words, nothing else. */
const ARITHMETIC = /^(?:[\d\s.,+\-*/^()%×÷−√π!]|sqrt|cbrt|sin|cos|tan|asin|acos|atan|log|ln|abs|pi|e(?![a-z]))+$/i;

export function routeQuestion(question: string, opts: { force?: boolean; angle?: 'deg' | 'rad' } = {}): AiRoute {
  const q = question.trim();
  if (opts.force || !q) return { kind: 'ask', prompt: q };

  const bare = q.replace(LEAD, '').replace(/\s*[?=]\s*$/, '').trim();
  if (ARITHMETIC.test(bare) && /\d/.test(bare) && /[+\-*/^×÷−√!%]|sqrt|cbrt|sin|cos|tan|log|ln|abs/i.test(bare)) {
    const r = compute(bare.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/'), opts.angle ?? 'deg');
    if (!('error' in r)) return { kind: 'calc', expr: bare, value: r.value, exact: r.exact };
  }

  if (EXPLAIN.test(q)) return { kind: 'ask', prompt: q };

  if (looksLikeFormulas(q)) return { kind: 'formula', text: q };

  const problem = detectProblem(q);
  if (problem) return { kind: 'problem', problem };
  return { kind: 'ask', prompt: q };
}

/** Two or more lines, each a formula, a value, a condition or a "find": a procedure written out. */
function looksLikeFormulas(q: string): boolean {
  const pieces = q
    .split(/\r?\n|;/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (pieces.length < 2) return false;
  if (!pieces.every((p) => /=|[<>]|^(?:find|solve for|\?)\s/i.test(p))) return false;
  try {
    const { procedure } = procedureFromText(q);
    return procedure.equations.length > 0;
  } catch {
    return false;
  }
}
