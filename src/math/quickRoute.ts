import { EMPTY_SHEET, runSheet, type FormulaSheet } from './formula/sheet';
import { namePlain } from './formula/format';

/**
 * What the backpack's "Type a problem" box does when no tool recognises the text.
 * It runs after the graph and tool checks, so these only see what they passed on:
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
const NEXT_PIECE = /\s*(?:,|;)?\s*\b(?:and|with|where|if|when)\b\s*(?=[A-Za-zα-ωΑ-Ω][\w₀-₉]*\s*=)|\s*[,;]\s*(?=[A-Za-zα-ωΑ-Ω][\w₀-₉]*\s*=)|\s*;\s*/g;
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
  const sheet: FormulaSheet = { ...EMPTY_SHEET, lines: formulaLines(t) };
  let run: ReturnType<typeof runSheet>;
  try {
    run = runSheet(sheet);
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
