import { isKitType } from '../kits/meta';
import { parseUnit } from './formula/units';
import { parsePoly } from './poly';
import { Rational, noCommas, normalizeMinus, plainMath } from './rational';
import { readNumber } from './surd';

/**
 * What someone typed in a box, said the way the solvers read it. People write
 * "1 1/2", "$20", "m = 5", "3 × 10^8" or "500 g" in a box measured in kg; each of
 * those has one meaning, so it's worked out here instead of being refused, or worse,
 * read as something else. Anything unclear is left as it is, for the solver to explain.
 */
type Inputs = Record<string, string>;

const NAME = /^[A-Za-zΑ-Ωα-ω][\w₀-₉′']{0,3}\s*=\s*(?=[-+.\d√(½⅓⅔¼¾⅕⅛$])/;
const PLAIN = /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i;
const AMOUNT = /^([-+]?(?:\(\d+\/\d+\)|(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+|\*10\^\([-+]?\d+\))?(?:\s*\/\s*\d+)?))\s*([A-Za-zµμΩ°%][^=]*)$/;

const unitOrNull = (u: string) => {
  try {
    return parseUnit(u);
  } catch {
    return null;
  }
};
/** 12 figures: enough for any homework, and 0.30000000000000004 becomes 0.3. */
const short = (v: number) => String(Number(v.toPrecision(12)));

/** Pulls "500 g" apart: the number, and its unit if UJI knows it. */
export function readAmount(raw: string): { number: string; unit: string } | null {
  const m = AMOUNT.exec(noCommas(plainMath(normalizeMinus(raw).trim().replace(NAME, ''))));
  return m && unitOrNull(m[2]) ? { number: m[1].replace(/\s/g, ''), unit: m[2].trim() } : null;
}

/** "500 g" in kg is 0.5. Null when the two don't measure the same thing. */
export function convertAmount(number: string, from: string, to: string): string | null {
  const [a, b] = [unitOrNull(from), unitOrNull(to)];
  if (!a || !b || !!a.angle !== !!b.angle || a.dim.some((x, i) => Math.abs(x - b.dim[i]) > 1e-9)) return null;
  if (a.factor === b.factor && (a.offset ?? 0) === (b.offset ?? 0)) return number;
  const v = readNumber(number)?.value;
  return v === undefined ? null : short((v * a.factor + (a.offset ?? 0) - (b.offset ?? 0)) / b.factor);
}

/** A box that holds one number, measured in `unit` when it has one. */
export function plainNumber(raw: string, unit?: string): string {
  const typed = raw.trim();
  if (!typed || PLAIN.test(typed)) return raw;
  const s = noCommas(plainMath(normalizeMinus(typed).replace(NAME, '').replace(/^([-+]?)\s*\$\s*/, '$1')));
  if (PLAIN.test(s)) return s;
  if (unit) {
    const a = readAmount(s);
    const v = a && convertAmount(a.number, a.unit, unit);
    if (v) return v;
  }
  // Arithmetic, worked out exactly: 5*2, (3 + 1)/2. A plain fraction stays one.
  if (/^[-+*/^().\d\s×·÷]+$/.test(s) && !/^[-+]?[\d.]+\s*\/\s*[\d.]+$/.test(s)) {
    try {
      const p = parsePoly(s);
      if (p.ok && !p.value.isEquation && p.value.poly.length === 1) return (p.value.poly[0] ?? Rational.ZERO).toString();
    } catch {
      /* 1/0: the solver says so */
    }
  }
  return s;
}

/** The same, for solvers that only take digits: fractions, roots and π come out as decimals. */
export function plainDecimal(raw: string, unit?: string): string {
  const s = plainNumber(raw, unit);
  if (!s.trim() || PLAIN.test(s)) return s;
  const v = readNumber(s)?.value;
  return v !== undefined && Number.isFinite(v) ? short(v) : s;
}

/** Tools whose boxes (besides their settings) each hold one plain number. */
const NUMBERS: Record<string, RegExp> = {
  slopeFromPoints: /^[xy]\d$/,
  pointSlope: /^(?:[xy]\d|m)$/,
  pythag: /^(?:[abc]2?|h\d|w|s)$/,
  area: /^(?:[lwsbhrd]|[sb]\d)$/,
  trig: /^(?:angle|opp|adj|hyp)$/,
  triangleAngles: /^(?:ang\d|ext)$/,
  isosceles: /^(?:ang|side)\d$/,
  midsegment: /^(?:ang|side|seg)\d$/,
  centroid: /^(?:p\d[xy]|g[xy]|vg|gm|vm)$/,
  sequences: /^n$/,
  nuclearDecay: /^[az]$/,
};
const LENGTHS = new Set(['pythag', 'area']);
/** Boxes where spaces separate things: a list of numbers, a sequence. */
const LISTS = /^(?:list|terms|data)$/;

/** Everything typed in one of the older tools (the kits and physics topics do this box by box). */
export function plainInputs(type: string, inputs: Inputs): Inputs {
  if (isKitType(type)) return inputs;
  const own = NUMBERS[type];
  const out: Inputs = {};
  // "5 cm" and "12 cm" in boxes with no unit menu: the unit is the same all round, so only the numbers matter.
  const amounts = LENGTHS.has(type) ? Object.entries(inputs).filter(([k]) => own.test(k)).map(([k, v]) => [k, readAmount(v ?? '')] as const).filter(([, a]) => a) : [];
  const units = new Set(amounts.map(([, a]) => a!.unit));
  const unit = units.size === 1 ? [...units][0] : null;
  for (const [k, v] of Object.entries(inputs)) {
    if (typeof v !== 'string' || !v.trim() || k === 'mode' || LISTS.test(k)) out[k] = v;
    else if (own?.test(k)) out[k] = plainNumber(unit ? (readAmount(v)?.number ?? v) : inputs.unit && LENGTHS.has(type) && readAmount(v) ? (convertAmount(readAmount(v)!.number, readAmount(v)!.unit, inputs.unit) ?? v) : v);
    else out[k] = plainMath(v);
  }
  if (type === 'area' && unit && unit !== inputs.unit) {
    // Everything typed in cm means the answer is in cm² too. Only some of it: into the unit that's picked.
    if (!inputs.unit || amounts.length === Object.entries(inputs).filter(([k, v]) => own.test(k) && v?.trim()).length) out.unit = unit;
    else for (const [k, a] of amounts) out[k] = convertAmount(a!.number, unit, inputs.unit) ?? inputs[k];
  }
  return out;
}
