import type { Node } from './parse.js';
import type { Value } from './evaluate.js';
import { formatDim, fromSI, isNone, type Unit } from './units.js';

/**
 * How the engine writes things down: formulas, values with units, and numbers
 * rounded for show. Everything comes out in UJI's step markup (math/markup.ts),
 * so the steps draw exactly like the solvers' steps. Rounding is only ever for
 * display: the engine keeps every digit until the end.
 */

export type Markup = string;

export interface Rounding {
  /** Significant figures; ignored when decimals is set. */
  sig: number;
  decimals?: number;
  /** No zeros on the end: 12 rather than 12.00. */
  trim?: boolean;
}

const SUB_CHARS: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉', a: 'ₐ', e: 'ₑ', h: 'ₕ', i: 'ᵢ', k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', o: 'ₒ', p: 'ₚ', r: 'ᵣ', s: 'ₛ', t: 'ₜ', x: 'ₓ' };

/** A variable's name as markup: v_0 stays v_0; v_max becomes v_{max}. */
export function nameMarkup(name: string): Markup {
  const m = /^(.+?)_(.+)$/.exec(name);
  if (!m) return name;
  return m[2].length === 1 ? `${m[1]}_${m[2]}` : `${m[1]}_{${m[2]}}`;
}

/** A variable's name as plain text: v₀, v_max. */
export function namePlain(name: string): string {
  const m = /^(.+?)_(.+)$/.exec(name);
  if (!m) return name;
  const subs = [...m[2]].map((c) => SUB_CHARS[c]);
  return subs.every(Boolean) ? `${m[1]}${subs.join('')}` : name;
}

const PREC = { '+': 1, '-': 1, '*': 2, '/': 2, neg: 3, '^': 4, atom: 5 } as const;

/**
 * A formula as markup. `leaf` can replace a part with something else (a value
 * with its unit, when substituting); `leafPrec` says how tightly that binds.
 */
export function toMarkup(n: Node, leaf?: (n: Node) => { m: Markup; prec: number } | null): Markup {
  return write(n, leaf).m;
}

function write(n: Node, leaf?: (n: Node) => { m: Markup; prec: number } | null): { m: Markup; prec: number } {
  const swapped = leaf?.(n);
  if (swapped) return swapped;
  const paren = (x: { m: Markup; prec: number }, min: number) => (x.prec < min ? `(${x.m})` : x.m);
  switch (n.t) {
    case 'num':
      return { m: n.raw.replace(/e([+-]?\d+)$/i, ' × 10^{$1}'), prec: /e/i.test(n.raw) ? PREC['*'] : PREC.atom };
    case 'const':
      return { m: n.name, prec: PREC.atom };
    case 'var':
      return { m: nameMarkup(n.name), prec: PREC.atom };
    case 'neg':
      return { m: `-${paren(write(n.a, leaf), PREC.neg + 1)}`, prec: PREC.neg };
    case 'fn': {
      const a = write(n.a, leaf);
      if (n.name === 'sqrt') return { m: `√{${a.m}}`, prec: PREC.atom };
      if (n.name === 'abs') return { m: `|${a.m}|`, prec: PREC.atom };
      if (n.name === 'cbrt') return { m: `∛(${a.m})`, prec: PREC.atom };
      if (n.name === 'exp') return { m: `e^{${a.m}}`, prec: PREC['^'] };
      const name = { asin: 'sin^{-1}', acos: 'cos^{-1}', atan: 'tan^{-1}' }[n.name as string] ?? n.name;
      // sin θ reads fine without brackets; anything longer gets them.
      return { m: a.prec === PREC.atom && n.a.t !== 'num' && n.a.t !== 'fn' && !leaf?.(n.a) ? `${name} ${a.m}` : `${name}(${a.m})`, prec: PREC['^'] };
    }
    case 'bin': {
      const a = write(n.a, leaf);
      const b = write(n.b, leaf);
      // 5 − (−3), never two signs in a row.
      const signed = (x: { m: Markup }) => /^[-−]/.test(x.m);
      switch (n.op) {
        case '+':
          return { m: `${a.m} + ${signed(b) ? `(${b.m})` : paren(b, PREC['+'])}`, prec: PREC['+'] };
        case '-':
          // A value with a unit (1.5) needs none here: 443 Hz − 440 Hz.
          return { m: `${a.m} - ${signed(b) ? `(${b.m})` : paren(b, PREC['-'] + 0.5)}`, prec: PREC['-'] };
        case '/':
          // A fraction: no brackets needed above or below the bar.
          return { m: `{${a.m}/${b.m}}`, prec: PREC.atom };
        case '^': {
          // A fraction gets brackets here: (1/2)³, not a 3 floating beside its bar.
          const base = a.m.startsWith('{') ? `(${a.m})` : paren(a, PREC['^'] + 1);
          return { m: `${base}^{${b.m}}`, prec: PREC['^'] };
        }
        case '*': {
          const left = paren(a, PREC['*']);
          const right = paren(b, PREC['*'] + 1);
          // 2a, 2(a + b) and ½mv² read better without a dot; two values or letters get one.
          const subbed = !!leaf && (leaf(n.a) !== null || leaf(n.b) !== null);
          const glue = juxtapose(n.a, n.b, subbed) ? '' : !subbed && n.b.t === 'fn' && (n.a.t === 'var' || n.a.t === 'const') ? ' ' : ' · ';
          return { m: `${left}${glue}${right}`, prec: PREC['*'] };
        }
      }
    }
  }
}

/** A one-letter name (v, v₀, θ), which can sit right next to another without a dot: mgh, v₀t. */
const oneLetter = (n: Node) => (n.t === 'var' && /^[^_]$|^[^_]_/u.test(n.name)) || n.t === 'const';

/**
 * Whether a product can be written side by side: a number before a letter,
 * bracket or function, or one-letter names together (mgh, ½at²). Longer names
 * like KE keep their dot, so KE · m never reads as one name.
 */
function juxtapose(a: Node, b: Node, substituted: boolean): boolean {
  if (substituted) return false;
  const leftOk = a.t === 'num' || oneLetter(a) || (a.t === 'bin' && a.op === '/') || (a.t === 'bin' && a.op === '*' && juxtapose(a.a, a.b, false));
  const rightOne = oneLetter(b) || (b.t === 'bin' && b.op === '^' && oneLetter(b.a));
  const rightOk = rightOne || (a.t !== 'var' && a.t !== 'const' && (b.t === 'var' || b.t === 'fn' || (b.t === 'bin' && b.op === '^' && b.a.t === 'var')));
  // After a letter, only another one-letter name joins on (m g → mg, but m KE → m · KE).
  if (oneLetter(a) || (a.t === 'bin' && a.op === '*' && lastFactor(a) !== null && oneLetter(lastFactor(a)!))) return rightOne;
  return leftOk && rightOk;
}

const lastFactor = (n: Node): Node | null => (n.t === 'bin' && n.op === '*' ? lastFactor(n.b) : n);

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };

/** A number rounded for show: 7.07, 1.23 × 10⁵, 0.000450. */
export function roundNumber(v: number, r: Rounding): { text: string; markup: Markup; exact: boolean } {
  if (Object.is(v, -0)) v = 0;
  // Past 10²¹ toFixed gives up and writes 1e+21.
  if (r.decimals !== undefined && Math.abs(v) < 1e15) {
    const text = v.toFixed(r.decimals);
    return { text: text.replace('-', '−'), markup: text, exact: Number(text) === v };
  }
  if (r.trim) {
    // Money and plain numbers: 12, not 12.00; 0.05, not 0.05000.
    const short = Number(v.toPrecision(r.sig));
    if (short === 0 || (Math.abs(short) < 1e9 && Math.abs(short) >= 1e-4)) return { text: String(short).replace('-', '−'), markup: String(short), exact: short === v };
  }
  const abs = Math.abs(v);
  if (abs !== 0 && (abs >= 1e6 || abs < 1e-3)) {
    const [mant, exp] = v.toExponential(r.sig - 1).split('e');
    const e = String(Number(exp));
    return { text: `${mant.replace('-', '−')} × 10${[...e].map((c) => SUP[c]).join('')}`, markup: `${mant} × 10^{${e}}`, exact: Number(v.toExponential(r.sig - 1)) === v };
  }
  const text = Number.isInteger(v) && String(Math.abs(v)).replace(/0+$/, '').length <= r.sig ? String(v) : v.toPrecision(r.sig);
  // toPrecision can still give exponent form for big whole numbers near the edge.
  const clean = /e/.test(text) ? String(Number(text)) : text;
  return { text: clean.replace('-', '−'), markup: clean, exact: Number(clean) === v };
}

/** How a quantity is shown: in its own unit if it has one, else in SI (angles in degrees or radians). */
export interface Shown {
  num: number;
  unit: string;
}

export function inUnit(q: Value, unit: Unit | null, angle: 'deg' | 'rad'): Shown {
  if (unit) return { num: undust(fromSI(q, unit)), unit: unit.label };
  if (q.angle && isNone(q.dim)) return angle === 'deg' ? { num: undust((q.v * 180) / Math.PI), unit: '°' } : { num: undust(q.v), unit: 'rad' };
  return { num: undust(q.v), unit: formatDim(q.dim) };
}

/**
 * Float dust off a result: 74.99999999999999 → 75, 2.0000000000000004 → 2, so a
 * whole answer prints as one. Only differences in the last couple of bits are
 * removed; real digits (8.062257748298549) are kept.
 */
export function undust(n: number): number {
  if (!Number.isFinite(n) || n === 0) return n;
  const snapped = Number(n.toPrecision(12));
  return Math.abs(snapped - n) <= Math.abs(n) * 1e-14 ? snapped : n;
}

/** A unit as upright markup text, or nothing. */
export const unitMarkup = (u: string): Markup => (!u ? '' : u === '°' || u === '%' ? u : ` "${u}"`);

/**
 * A value standing in for a letter when substituting: how tightly it binds,
 * so brackets go only where they're needed ("2 · (−3)", "(5 m/s)²", but
 * "√{65 m²/s²}").
 */
export function leafOf(m: Markup, negative: boolean, hasUnit: boolean): { m: Markup; prec: number } {
  // A value with a unit is bracketed in a product ("2 · (5 s)") but not in a sum.
  return { m, prec: hasUnit ? 1.5 : negative ? PREC.neg : PREC.atom };
}

/** A quantity as markup: 25 "m²/s²", 30°. */
export function valueMarkup(s: Shown, r: Rounding): { m: Markup; exact: boolean } {
  const n = roundNumber(s.num, r);
  return { m: `${n.markup}${unitMarkup(s.unit)}`, exact: n.exact };
}

/** The same, as plain text. */
export function valuePlain(s: Shown, r: Rounding): string {
  const n = roundNumber(s.num, r);
  return `${n.text}${s.unit ? (s.unit === '°' ? '°' : ` ${s.unit}`) : ''}`;
}

/** Significant figures in a typed number: "5" has 1, "10" has 1, "10." has 2, "0.050" has 2, "1.20e3" has 3. */
export function sigFigsOf(raw: string): number {
  const s = raw.trim().replace(/^[-+]/, '').replace(/[eE].*$/, '').replace(/\s*[×x]\s*10\^.*$/, '');
  if (!/^\d*\.?\d*$/.test(s) || !/\d/.test(s)) return Infinity;
  if (s.includes('.')) {
    const digits = s.replace('.', '').replace(/^0+/, '');
    return Math.max(1, digits.length);
  }
  const t = s.replace(/^0+/, '').replace(/0+$/, '');
  return Math.max(1, t.length);
}
