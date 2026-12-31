import { parseUnit } from './formula/units';
import { normalizeMinus } from './rational';

/**
 * The number in a typed answer, without what people write around it: "A = 36 ft²", "= 36",
 * "≈ 36", "(36)" and "36 sq ft" are all 36. Only wrapping comes off. "2x = 36" is left as it is,
 * because that isn't an answer yet.
 */

/** A name and an equals sign: x =, x₁ =, m∠J =, mean =. Nothing that still needs working out, like 2x = or x − 1 =. */
const NAME = /^[^=\d+\-*/^(√π.,²≈~$][^=+\-*/^√]*=\s*/;
const UNIT = /^(.*?[\d.)π½⅓⅔¼¾⅕⅛](?:e[-+]?\d+)?)\s*((?:sq\.?|square|cubic)?\s*[a-zµμΩ°][a-z°µμΩ²³^\d/·*\s]*?)\.?$/i;

/** "sq ft", "ft squared", "ft²" and "ft2" without the square: ft. */
const base = (u: string) => u.trim().replace(/^(?:square|sq\.?|cubic)\s*/i, '').replace(/\s*(?:squared|cubed)$/i, '').replace(/([a-z])(?:\^?[23]|[²³])$/i, '$1');

function isUnit(u: string): boolean {
  const t = u.trim().toLowerCase();
  if (/^(pi|e|x|y|sqrt)\b/.test(t)) return false;
  if (/^(°|deg|degs|degrees?|units?|(sq\.?|square|cubic) units?|units? (squared|cubed)|units?[²³]|units?\^?[23])$/.test(t)) return true;
  if (/^(feet|foot|inch(es)?|yards?|miles?|(kilo|centi|milli|nano|micro)?(met(er|re)|gram|lit(er|re)|joule|second|watt|volt|amp|mole)s?|newtons?|pascals?|ohms?|hertz|coulombs?|kelvins?|minutes?|hours?|hrs?|days?|years?|dollars?|cents?)$/.test(base(t))) return true;
  try {
    return !!parseUnit(base(u));
  } catch {
    return false;
  }
}

/** The unit typed after an answer, without its power: "36 sq ft" and "36 ft²" are both ft. */
export function answerUnit(raw: string): string | undefined {
  const m = UNIT.exec(normalizeMinus(raw).trim());
  return m && isUnit(m[2]) ? base(m[2]) : undefined;
}

/** "30%" for a question that asks for a percent is 30. Anywhere else it stays a percent: 0.3. */
export const asPercent = (raw: string, question: string) => (/percent\?|(?:what|how many) percent|as a percent|\bin %|what %/i.test(question) ? raw.replace(/\s*(?:%|percent)\s*$/i, '') : raw);

/** A whole number, however it's written, or NaN. */
export const wholeAnswer = (raw: string) => {
  const s = answerText(raw);
  return /^[-+]?\d+(?:\.0*)?$/.test(s) ? Number(s) : NaN;
};

export function answerText(raw: string): string {
  let s = normalizeMinus(raw).trim().replace(NAME, '').replace(/^[=≈~]\s*/, '').replace(/^(-?)\s*\$\s*/, '$1');
  const m = UNIT.exec(s);
  if (m && isUnit(m[2])) s = m[1].trim();
  // "5 years", "12 people": a word after a space is what's being counted.
  else s = s.replace(/^(-?[\d.,/]+)\s+(?!(?:sqrt|sin|cos|tan|log|pi|times|over|and)\b)[a-z]{3,}$/i, '$1');
  const inside = /^\(([^()]+)\)$/.exec(s);
  return inside && !inside[1].includes(',') ? inside[1].trim() : s;
}
