import { answerText } from './answerText';
import { Rational, gcd } from './rational';

export type Answer = { kind: 'value'; v: Rational; unreduced: boolean } | { kind: 'undefined' } | null;

const UNDEFINED_WORDS = /^(undefined|undef|und|none|no slope|dne|infinite|infinity|∞|vertical)$/i;

/** Reads a student's typed answer: integers, decimals, fractions, "m = 3", or "undefined". */
export function parseAnswer(raw: string): Answer {
  const s = answerText(raw).toLowerCase();
  if (!s) return null;
  if (UNDEFINED_WORDS.test(s)) return { kind: 'undefined' };
  const v = Rational.parse(s);
  if (!v) return null;
  let unreduced = false;
  const frac = /^-?\s*(\d+)\s*\/\s*-?\s*(\d+)$/.exec(s);
  if (frac) {
    const n = BigInt(frac[1]);
    const d = BigInt(frac[2]);
    unreduced = d === 1n || gcd(n, d) !== 1n || (s.match(/-/g)?.length ?? 0) === 2 || /\/\s*-/.test(s);
  }
  return { kind: 'value', v, unreduced };
}

/** 0.3333 for 1/3: right idea, but a rounded decimal isn't the exact answer. */
export function roundedOff(raw: string, want: Rational): string | undefined {
  const places = /^-?\d*\.(\d+)$/.exec(answerText(raw))?.[1].length;
  const v = places ? parseAnswer(raw) : null;
  if (!places || v?.kind !== 'value' || v.v.equals(want)) return undefined;
  return Math.abs(v.v.toNumber() - want.toNumber()) <= 0.5 * 10 ** -places + 1e-12 ? 'Close, but rounding changes it a little. Write it as a fraction.' : undefined;
}

export function sameValue(a: Answer, r: Rational): boolean {
  return !!a && a.kind === 'value' && a.v.equals(r);
}
