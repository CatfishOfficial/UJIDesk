/**
 * Exact rational arithmetic on bigint so that decimals and fractions typed by
 * students never pick up floating-point noise.
 */
export class Rational {
  readonly n: bigint;
  readonly d: bigint;

  private constructor(n: bigint, d: bigint) {
    this.n = n;
    this.d = d;
  }

  static of(n: bigint | number, d: bigint | number = 1n): Rational {
    let nn = typeof n === 'bigint' ? n : BigInt(n);
    let dd = typeof d === 'bigint' ? d : BigInt(d);
    if (dd === 0n) throw new RangeError('Division by zero');
    if (dd < 0n) {
      nn = -nn;
      dd = -dd;
    }
    const g = gcd(abs(nn), dd);
    return new Rational(nn / g, dd / g);
  }

  static readonly ZERO = Rational.of(0);
  static readonly ONE = Rational.of(1);

  /** Parses "3", "-2.75", "4/6", "-1/2", ".5", "1e3"-free decimal strings. */
  static parse(raw: string): Rational | null {
    const said = plainMath(normalizeMinus(raw)).trim().replace(/^([+-]?)\((\d+\/\d+)\)$/, '$1$2');
    // "3 4" is two numbers, not 34. (10 000 is one.)
    if (/[\d.]\s+[\d.]/.test(said) && !/^[+-]?\s*\d{1,3}(?:\s\d{3})+(?:\.\d+)?$/.test(said)) return null;
    const s = said.replace(/\s+/g, '');
    if (!s) return null;
    const frac = /^([+-]?)(\d*\.?\d+)\/([+-]?)(\d*\.?\d+)$/.exec(s);
    if (frac) {
      const num = Rational.parse(frac[1] + frac[2]);
      const den = Rational.parse(frac[3] + frac[4]);
      if (!num || !den || den.isZero()) return null;
      return num.div(den);
    }
    // 1.5e6, the way a calculator writes it.
    const sci = /^([+-]?(?:\d+\.?\d*|\.\d+))(?:e|\*10\^\()([+-]?\d{1,2})\)?$/i.exec(s);
    if (sci) {
      const p = 10n ** BigInt(Math.abs(Number(sci[2])));
      return Rational.parse(sci[1])!.mul(Number(sci[2]) < 0 ? Rational.of(1n, p) : Rational.of(p));
    }
    const dec = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(s);
    if (!dec || (dec[2] === '' && (dec[3] ?? '') === '')) return null;
    const sign = dec[1] === '-' ? -1n : 1n;
    const whole = dec[2] || '0';
    const fracPart = dec[3] ?? '';
    const n = BigInt(whole + fracPart) * sign;
    const d = 10n ** BigInt(fracPart.length);
    return Rational.of(n, d);
  }

  add(o: Rational): Rational {
    return Rational.of(this.n * o.d + o.n * this.d, this.d * o.d);
  }
  sub(o: Rational): Rational {
    return Rational.of(this.n * o.d - o.n * this.d, this.d * o.d);
  }
  mul(o: Rational): Rational {
    return Rational.of(this.n * o.n, this.d * o.d);
  }
  div(o: Rational): Rational {
    if (o.isZero()) throw new RangeError('Division by zero');
    return Rational.of(this.n * o.d, this.d * o.n);
  }
  neg(): Rational {
    return Rational.of(-this.n, this.d);
  }
  recip(): Rational {
    return Rational.of(this.d, this.n);
  }
  abs(): Rational {
    return Rational.of(abs(this.n), this.d);
  }

  isZero(): boolean {
    return this.n === 0n;
  }
  isOne(): boolean {
    return this.n === 1n && this.d === 1n;
  }
  isNegative(): boolean {
    return this.n < 0n;
  }
  isInteger(): boolean {
    return this.d === 1n;
  }
  equals(o: Rational): boolean {
    return this.n === o.n && this.d === o.d;
  }
  sign(): -1 | 0 | 1 {
    return this.n === 0n ? 0 : this.n < 0n ? -1 : 1;
  }

  toNumber(): number {
    return Number(this.n) / Number(this.d);
  }

  /** Plain text: "-3/4", "5". */
  toString(): string {
    return this.d === 1n ? this.n.toString() : `${this.n}/${this.d}`;
  }

  /** Decimal approximation for display alongside exact values, or null if already an integer. */
  toDecimalString(maxDigits = 6): string | null {
    if (this.isInteger()) return null;
    const v = this.toNumber();
    const fixed = v.toFixed(maxDigits).replace(/0+$/, '').replace(/\.$/, '');
    return terminates(this.d) ? fixed : `≈ ${fixed}`;
  }
}

export function gcd(a: bigint, b: bigint): bigint {
  while (b !== 0n) [a, b] = [b, a % b];
  return a === 0n ? 1n : a;
}

function abs(a: bigint): bigint {
  return a < 0n ? -a : a;
}

function terminates(d: bigint): boolean {
  while (d % 2n === 0n) d /= 2n;
  while (d % 5n === 0n) d /= 5n;
  return d === 1n;
}

const VULGAR: Record<string, string> = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };
const RAISED = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/**
 * Numbers the way people write them, as something a parser reads the same way:
 * 1 1/2 and 1½ are 3/2 (not 11/2, and not 1 times a half), and in 6.02x10^23 the x
 * is a times sign. Safe on whole expressions.
 */
export const plainMath = (s: string) => timesTen(mixedNumbers(s));
/** Only the 1 1/2 and 1½ part, for the graph, where 2x10^3 may well have an x in it. */
export function mixedNumbers(s: string): string {
  return s
    .replace(/(\d)?\s*([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/g, (_, whole: string | undefined, c: string) => (whole ? `${whole} ${VULGAR[c]}` : `(${VULGAR[c]})`))
    .replace(/(?<![\d.^/_\p{L}])(\d+)\s+(\d+)\s*\/\s*(\d+)(?![\d.])/gu, (m, w: string, n: string, d: string) => (/^0+$/.test(d) ? m : `(${BigInt(w) * BigInt(d) + BigInt(n)}/${d})`));
}
function timesTen(s: string): string {
  return s
    .replace(/([\d.])\s*[xX×·*]\s*10\s*(?:\^|\*\*)\s*(?:\(\s*([-+−–]?\d+)\s*\)|\{\s*([-+−–]?\d+)\s*\}|([-+−–]?\d+))/g, (_, a: string, p?: string, q?: string, r?: string) => `${a}*10^(${(p ?? q ?? r)!.replace(/[−–]/, '-')})`)
    .replace(/([\d.])\s*[xX×·*]\s*10([⁻⁺]?)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g, (_, a: string, sign: string, up: string) => `${a}*10^(${sign === '⁻' ? '-' : ''}${[...up].map((c) => RAISED.indexOf(c)).join('')})`);
}

/**
 * No spaces and no times signs, for readers that work letter by letter. 5*2 becomes 10
 * (dropping the sign would make it 52), and "5 2" keeps its space, so it isn't read as 52 either.
 */
export const squash = (s: string) =>
  s
    .replace(/(?<![\d.^/])(\d+)(?:\s*[*·×]\s*(\d+)(?![\d.]))+/g, (m) => m.split(/[*·×]/).reduce((p, v) => p * BigInt(v.trim()), 1n).toString())
    .replace(/([\d.])\s+(?=[\d.])/g, '$1\u2423')
    .replace(/\s|\*|·/g, '');

/** 1,000,000 (or 10,00,000) without its commas. "3,5" could mean two things, so its comma stays and nothing reads it as 35. */
export const noCommas = (s: string) => s.replace(/(?<![\d.,])\d{1,3}(?:,\d{2,3})*,\d{3}(?![\d,])/g, (m) => m.replace(/,/g, ''));

export function normalizeMinus(s: string): string {
  return s.replace(/[−–—]/g, '-');
}
