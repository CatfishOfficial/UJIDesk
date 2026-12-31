import { compute } from './calcCompute';
import { parseUnit } from './formula/units';
import { EMPTY_SHEET, runSheet, type FormulaSheet } from './formula/sheet';
import { namePlain } from './formula/format';

/** Interest and loan payments, which are worth writing to the cent. */
const MONEY = /^(?:I = P r t|A = P \+ P r t|M = P r \/ \(1 - )/;

/**
 * What the backpack's "Type a problem" box does when no tool recognises the text.
 * It runs after the graph and tool checks, so these only see what they passed on:
 * 0. Plain arithmetic ("2+2", "what is 3 × 7", "sqrt(2) * 3") goes to the
 *    calculator, with the answer in the hint. The Terminal's `ai` uses the same check.
 * 1. Formulas UJI can work out ("F = m a, m = 5 kg, a = 2 m/s^2", "2^x = 32") go
 *    to the Formula window.
 * 2. Word problems (sentences with numbers) go to the AI, which hands the math
 *    back to UJI's formula engine or a tool (terminal/commands/ai.ts).
 */

export interface TypedFormula {
  sheet: FormulaSheet;
  /** It worked out to answers as typed. Otherwise it reads fine but needs values for some letters. */
  solved: boolean;
  /** "F = 10 N", when solved. */
  answer: string | null;
}

/** A name, then "=": where a new piece starts after a comma or "and" ("F = m a, m = 5 kg and a = 2 m/s^2"). */
const NEXT_PIECE = /\s*(?:,|;)?\s*\b(?:and|with|where|if|when)\b\s*(?=[A-Za-zα-ωΑ-Ω][\w₀-₉]*\s*=)|\s*[,;]\s*(?=[A-Za-zα-ωΑ-Ω][\w₀-₉]*\s*=)|\s*;\s*|\s*,\s*(?=(?:(?:find|give|show)\s+)?[A-Za-zΑ-ω]\w{0,5}\s+in\s+\S+\s*$)/g;
const LEAD = /^(?:solve|work out|calculate|compute|find)\s*:?\s+(?=.*=)/i;

/** The one-line box's text as formula lines, one piece per line. */
export function formulaLines(text: string): string {
  return text.trim().replace(LEAD, '').replace(NEXT_PIECE, '\n').split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
}

/**
 * Formulas typed into the box, if they read as formulas: every line parses, at
 * least one is an equation, and there are only a few letters (so a sentence with
 * an "=" in it isn't read as a pile of one-letter variables).
 */
export function typedFormula(text: string): TypedFormula | null {
  const t = text.trim();
  if (!t.includes('=') || t.length > 400) return null;
  // "…, KE in kJ": the unit to answer in, not a line of its own.
  const values: FormulaSheet['values'] = {};
  const lines = formulaLines(t).split('\n').filter((l) => {
    const m = /^\s*(?:(?:find|give|show)\s+)?([A-Za-zΑ-ω]\w{0,5})\s+in\s+(\S+)\s*$/.exec(l);
    if (!m) return true;
    try { parseUnit(m[2]); } catch { return true; }
    values[m[1]] = { value: '', unit: m[2] };
    return false;
  });
  let sheet: FormulaSheet = { ...EMPTY_SHEET, lines: lines.join('\n'), values, find: Object.keys(values) };
  let run: ReturnType<typeof runSheet>;
  try {
    run = runSheet(sheet);
    // Money goes to the cent: a payment of 1663.26 isn't "1660".
    const paid = MONEY.test(lines[0] ?? '') && run.result?.ok ? Math.abs(Number(run.result.answers[0]?.text.replace(/,/g, ''))) : 0;
    if (paid >= 1) {
      sheet = { ...sheet, sigFigs: Math.min(12, Math.floor(Math.log10(paid)) + 3) };
      run = runSheet(sheet);
    }
  } catch {
    return null;
  }
  const { read, result, problems } = run;
  if (!read.procedure || read.procedure.equations.length === 0) return null;
  // Only "give more values" is fine: a typo, a unit clash or a math error means it isn't ready.
  if (problems.some((p) => p.kind !== 'missing')) return null;
  if (read.variables.length === 0) return null;
  const answers = result?.ok ? result.answers : [];
  if (answers.length > 0) {
    return { sheet, solved: true, answer: answers.map((a) => `${namePlain(a.name)} = ${a.text}`).join(', ') };
  }
  // Doesn't work out yet: still worth opening if it's a real formula waiting for values.
  const unknown = read.variables.filter((v) => !read.givenInLines.includes(v));
  if (unknown.length > 4) return null;
  return { sheet, solved: false, answer: null };
}

/**
 * A word problem: sentences with numbers in them ("A train leaves at 3 pm going
 * 60 mph…"). Several real words and at least one number.
 */
export function looksLikeWordProblem(text: string): boolean {
  const t = text.trim();
  if (t.length < 15 || !/\d/.test(t)) return false;
  const words = t.match(/[A-Za-z]{3,}/g) ?? [];
  return words.length >= 4;
}

/** Plain arithmetic: digits, operators and the calculator's own words, nothing else. */
const CALC_LEAD = /^(?:what\s+is|what['’]s|whats|calculate|compute|evaluate|simplify|work out|find)\s+/i;
/** Sums said out loud: "3 squared plus 4 squared", "half of 3/4", "17 times 23". */
const SAID: [RegExp, string][] = [
  [/\s*\b(?:multiplied by|times)\b\s*/gi, ' * '], [/\s*\bdivided by\b\s*/gi, ' / '], [/\s*\bplus\b\s*/gi, ' + '], [/\s*\bminus\b\s*/gi, ' - '],
  [/(?<=[\d)])\s+squared\b/gi, '^2'], [/(?<=[\d)])\s+cubed\b/gi, '^3'], [/(?<=[\d)])\s+(?:raised\s+)?to the (?:power of\s+)?(-?\d+)(?:st|nd|rd|th)?(?:\s+power)?\b/gi, '^($1)'],
  [/\bhalf of\s+(\d+(?:\.\d+)?(?:\s*\/\s*\d+)?)/gi, '1/2 * ($1)'], [/\b(?:a|one)[ -]third of\s+(\d+(?:\.\d+)?(?:\s*\/\s*\d+)?)/gi, '1/3 * ($1)'], [/\b(?:a|one)[ -](?:quarter|fourth) of\s+(\d+(?:\.\d+)?(?:\s*\/\s*\d+)?)/gi, '1/4 * ($1)'],
  // 3.2 x 10^5 is one number, so it keeps together when it's divided.
  [/(\d+(?:\.\d+)?)\s*[x×]\s*10\s*\^\s*\(?\s*(-?\d+)\s*\)?/gi, '($1*10^($2))'],
  [/(?<=[\d)])\s*x\s*(?=[\d(])/gi, ' * '],
];
const written = (t: string) => SAID.reduce((s, [re, to]) => s.replace(re, to), t);
const ARITHMETIC = /^(?:[\d\s.,+\-*/^()%×÷−√π!|²³₀-₉]|sqrt|cbrt|a?(?:sin|cos|tan)h?|arc(?:sin|cos|tan)|sec|csc|cot|log(?:_\d+)?|ln|abs|pi|e(?![a-z]))+$/i;
const HAS_OP = /[+\-*/^×÷−√!%|²³]|sqrt|cbrt|sin|cos|tan|sec|csc|cot|log|ln|abs/i;

export interface QuickCalc {
  /** As typed, without "what is" or a trailing "=" or "?". */
  expr: string;
  /** What the calculator shows. */
  value: string;
  /** An exact form when it differs (√2 for 1.414…), else null. */
  exact: string | null;
  /** Worked out in radians, because the angle has a π in it. */
  rad?: true;
}

/** Arithmetic the calculator can do, worked out. Null for anything else, or a sum with no real answer. */
export function quickCalc(text: string, angle: 'deg' | 'rad' = 'deg'): QuickCalc | null {
  // "Simplify √50" wants 5√2 with steps, which Exponents & radicals has.
  if (/^\s*simplify\b.*(?:√|sqrt|cbrt|root)/i.test(text)) return null;
  const typed = text.trim().replace(CALC_LEAD, '').replace(/\s*[?=]\s*$/, '').trim();
  // cos(60°): the ° says which kind of angle, so it's never read as radians.
  const plainly = /[a-z]/i.test(typed) ? written(typed) : typed;
  const bare = /°/.test(plainly) ? plainly.replace(/\s*°/g, '') : plainly;
  if (/°/.test(typed)) angle = 'deg';
  if (!bare || !ARITHMETIC.test(bare) || !/\d|π|(?<![a-z])(?:e|pi)(?![a-z])/i.test(bare) || !HAS_OP.test(bare)) return null;
  // 1,000 is a thousand; any other comma ("3, 7, 11") makes it a list, not a sum.
  const plain = bare.replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
  if (plain.includes(',')) return null;
  // sin(π/3) is in radians, whatever the calculator is set to. A line that mixes both kinds isn't guessed at.
  const pies = /°/.test(typed) ? [] : [...plain.matchAll(/(?<!a|arc)(?:sin|cos|tan|sec|csc|cot)(?!h)\s*(\((?:[^()]|\([^()]*\))*\)|[^\s+*,)-]+)/gi)].map((m) => /π|pi/i.test(m[1]) || /^\(?0\)?$/.test(m[1]));
  const rad = angle === 'deg' && pies.some(Boolean) && /π|pi/i.test(plain);
  if (rad && !pies.every(Boolean)) return null;
  if (rad) angle = 'rad';
  const r = compute(plain.replace(/−/g, '-').replace(/×/g, '*').replace(/÷/g, '/'), angle);
  if ('error' in r || r.value === 'Not a number' || r.value.includes('∞')) return null;
  return { expr: bare, value: r.value, exact: r.exact && r.exact !== r.value ? r.exact : null, ...(rad ? { rad } : {}) };
}
