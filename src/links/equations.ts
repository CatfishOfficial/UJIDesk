import type { Feed } from './types';
import type { EquationThing, Thing } from './things';
import { linkUnit } from './units';

/** 2·x² − 1 and 2x^2 - 1 are the same line of math. */
const same = (t: string) =>
  t
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/[−–]/g, '-')
    .replace(/[·*]/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();

const letter = (l: string) => new RegExp(`(?<![A-Za-z])${l}(?![A-Za-z])`, 'g');
/** What's left of the letters once the functions and constants are out: "2 sin(x) + π" has x. */
const lettersIn = (t: string): string[] => t.replace(/sqrt|cbrt|arc|sinh?|cosh?|tanh?|sec|csc|cot|abs|log|exp|ln|pi/g, ' ').match(/[A-Za-zα-ορ-ωΔ]/g)?.filter((l) => l !== 'e') ?? [];
const balanced = (t: string) => [...t].reduce((d, c) => (d < 0 ? d : d + (c === '(' ? 1 : c === ')' ? -1 : 0)), 0) === 0;

/** A line of math with a letter in it: "x² − 4", "y = 2x + 1", "A = ½h(a + b)". Not words, lists, numbers, units or chemistry. */
function isMath(t: string): boolean {
  if (t.length > 120 || !balanced(t) || /[,;:<>≤≥≠≈→°∠"{}[\]?]|->|\d[spdf]\d|\bor\b|\band\b|\bat\b|\bto\b|(?<![A-Za-z])d[a-zA-Z]\/d[a-z]/.test(t)) return false;
  const letters = lettersIn(t);
  // Three letters in a row is a word.
  if (!letters.length || /[A-Za-z]{3,}/.test(t.replace(/sqrt|cbrt|arc|sinh?|cosh?|tanh?|sec|csc|cot|abs|log|exp|ln|pi/g, ' '))) return false;
  const sides = t.split('=').map((s) => s.trim());
  if (sides.length > 2 || sides.some((s) => !s)) return false;
  // AB = 3x + 1 is a side of a figure.
  if (sides.length === 2 && /^[A-Z]{2}$/.test(sides[0])) return false;
  if (sides.length === 2) {
    // "x = 3" and "F = 3.4 N" are numbers with names, and quantities already carry those.
    const [l, r] = [sides[0], sides[1].replace(/^[-−]?\s*[\d.]+(\s*×\s*10[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)?\s+(?=\S+$)/, (n) => (linkUnit(sides[1].slice(n.length)) ? '' : n))];
    if (r !== sides[1]) return false;
    return lettersIn(r).length > 0 || (l === 'xy' || /[-+−*/^²³(|√]/.test(l.slice(1)) && !/^[a-zA-Z]′*\([^()]*\)$/.test(l));
  }
  // A plain expression. 3 + 2i is a number, Ca(OH)2 a substance, m/s a unit, and 3e8 is just big.
  if (letters.every((l) => l === 'i') || /[A-Z][a-z]?\(?[A-Z]|[A-Z][a-z]?[₂-₉\d]/.test(t) || linkUnit(t) || /^[-−]?[\d.]+(\s*×\s*10[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)?\s+[A-Za-z]+(\/[A-Za-z]+[²³]?)?$/.test(t)) return false;
  return /[-+−*/^²³⁴-⁹(·√|]|\d[a-z]/.test(t);
}

/**
 * Everything a solved problem shares that isn't one number: what the solver
 * lists itself, plus its lines of math, for boxes that take an equation or a
 * function. Those are what it found, what was typed in, and the curve it
 * draws. A solver that lists its own lines (Derivatives: f and f′) has those
 * in place of its answer and curve, and one with an empty list has none: the
 * pieces of a piecewise function mean nothing on their own.
 */
export function thingsOf(view: { answerPlain: string; graph?: Feed['graph']; things?: Feed['things'] }, inputs: Record<string, string> = {}): Thing[] {
  const out: Thing[] = (view.things ?? []).map((t) => ({ ...t }));
  if (view.things && !out.length) return [];
  const own = out.some((t) => t.kind === 'equation');
  // The same rule written in t and in x is one rule.
  const bare = (t: string) => { const f = same(t.replace(/^y\s*=/, '')); return /x/.test(f) ? f : f.replace(letter('t'), 'x'); };
  const add = (key: string, label: string, raw: string, typed?: boolean) => {
    const text = raw.trim();
    if (!isMath(text)) return false;
    const had = out.find((t): t is EquationThing => t.kind === 'equation' && bare(t.text) === bare(text));
    if (!had) out.push({ kind: 'equation', key, label, text, ...(typed ? { typed } : {}) });
    else if (typed) had.typed = true;
    return true;
  };
  // "Ellipse: x²/9 + y²/4 = 1", and "f′(x) = 2x, f′(3) = 6" where the first part is the function. + C isn't part of a curve.
  const found = !own && add('answer', 'The answer', view.answerPlain.replace(/^[A-Z][a-z]+: /, '').split(/,\s/)[0].replace(/\s*\+ C$/, ''));
  for (const [k, v] of Object.entries(inputs)) {
    if (/^(c_|mode$|find$|for$)/.test(k) || k.endsWith('U') || !v) continue;
    // An expression in a problem about something else ("∠1 = 3x + 10") is no use alone.
    if (own || found || view.graph || v.includes('=')) add(`in:${k}`, 'What you typed there', v, true);
  }
  // y − 2 = 3(x − 1) is no rule in x, but its curve y = 3x − 1 is.
  const answer = own || !found ? undefined : out.find((t): t is EquationThing => t.key === 'answer' && t.kind === 'equation');
  const solved = !!answer && (!answer.text.includes('=') || /^[a-zA-Z]′*(\([a-z]\))?\s*=/.test(answer.text));
  if (!own && !solved && view.graph && !view.graph.domain && (!found || /^y\s*=/.test(view.graph.text))) add('curve', 'Its curve', view.graph.text);
  return out;
}

/** The ways a line of math could be typed into a box, best first. "x² − 4" can go in as x² − 4 = 0, or as y = x² − 4. */
export function waysToType(text: string, wants: 'function' | 'equation' | 'curve'): string[] {
  const sides = text.split('=').map((s) => s.trim());
  const named = sides.length === 2 && /^(y|[a-zA-Z]′{0,2}\([a-z]\))$/.test(sides[0].replace(/'/g, '′'));
  const f = sides.length === 1 ? sides[0] : named ? sides[1] : sides[1] === '0' ? sides[0] : null;
  if (wants === 'function') return f === null ? [] : [f, ...swapped(f)];
  if (wants === 'curve') return f !== null && !/\by\b/.test(f) ? [`y = ${f}`] : [text];
  if (f === null || (sides.length === 2 && !named)) return [text];
  // y = mx + b is a formula to rearrange; y = x² − 4 is asking where it's 0.
  if (named) return new Set(lettersIn(f)).size > 1 ? [text, `${f} = 0`] : [`${f} = 0`, text];
  // One term set to 0 (50x³ = 0) isn't worth asking.
  return /\S\s*[-+−]/.test(f) ? [`${f} = 0`] : [];
}
/** A function of x for a box about time, and back. */
function swapped(f: string): string[] {
  const [x, t] = [f.search(letter('x')) >= 0, f.search(letter('t')) >= 0];
  return x === t ? [] : [f.replace(letter(x ? 'x' : 't'), x ? 't' : 'x')];
}

/** Lines of math a graph or a Formula window has in it. The ones a linked window put there stay out. */
export function linesOf(rows: { id: string; text: string; link?: unknown; name?: string }[], label: string, max = 6): Thing[] {
  const out: EquationThing[] = [];
  for (const r of rows) {
    const text = r.text.trim();
    if (r.link || out.length >= max || !isMath(text) || out.some((t) => same(t.text) === same(text))) continue;
    out.push({ kind: 'equation', key: `row:${r.id}`, label, text, ...(r.name ? { name: r.name } : {}) });
  }
  return out;
}
