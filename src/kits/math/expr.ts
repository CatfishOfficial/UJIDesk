import { parseExpr, FormulaSyntaxError, type Fn, type Node } from '../../math/formula/parse';
import { Rational } from '../../math/rational';
import { fmtR, toPlain, type Markup } from '../../math/markup';
import { squareFree } from '../../math/surd';
import { bracketFns } from '../../math/bareFns';
import { KitError } from '../kit';

/**
 * Expressions the kits can do algebra on: reading what's typed, working out a
 * value, tidying up, substituting and differentiating. Built on the formula
 * engine's parser, so it reads the same things (2x², √(x+1), e^x, sin 2x).
 *
 * `simplify` works by writing an expression as a sum of terms, each an exact
 * number times powers of simpler pieces, joining the ones that match, and
 * writing that back out the way a textbook would.
 */

export type { Node, Fn };
export const num = (v: number | Rational): Node => {
  const r = typeof v === 'number' ? Rational.of(v) : v;
  if (r.isNegative()) return neg(num(r.neg()));
  return r.isInteger() ? { t: 'num', v: r.toNumber(), raw: r.n.toString() } : { t: 'bin', op: '/', a: num(Rational.of(r.n)), b: num(Rational.of(r.d)) };
};
export const x: Node = { t: 'var', name: 'x' };
export const E: Node = { t: 'const', name: 'e' };
export const PI: Node = { t: 'const', name: 'π' };
export const neg = (a: Node): Node => ({ t: 'neg', a });
export const bin = (op: '+' | '-' | '*' | '/' | '^', a: Node, b: Node): Node => ({ t: 'bin', op, a, b });
export const add = (a: Node, b: Node) => bin('+', a, b);
export const sub = (a: Node, b: Node) => bin('-', a, b);
export const mul = (a: Node, b: Node) => bin('*', a, b);
export const div = (a: Node, b: Node) => bin('/', a, b);
export const pow = (a: Node, b: Node) => bin('^', a, b);
export const fn = (name: Fn, a: Node): Node => ({ t: 'fn', name, a });

/** Reads an expression in one letter. "f(x) =", "y =" and |…| are fine. Throws a KitError in plain words. */
export function read(src: string, field: string, letter = 'x'): Node {
  let s = src
    .trim()
    .replace(/^(?:[a-zA-Z]\s*(?:['′’]*)\s*\(\s*[a-z]\s*\)|y)\s*=\s*/, '')
    .replace(/[−–]/g, '-');
  // A phone starts with a capital by itself, and trig homework says θ where UJI says x.
  if (letter === 'x') s = s.replace(/X/g, 'x').replace(/θ|\btheta\b/gi, (t) => (/x(?!p)/.test(s) ? t : 'x'));
  s = bracketFns(s);
  for (let k = 0; k < 6 && /\|[^|]+\|/.test(s); k++) s = s.replace(/\|([^|]+)\|/, 'abs($1)');
  if (!s) throw new KitError('Type something first.', field);
  let node: Node;
  try {
    node = parseExpr(s, new Set([letter])).node;
  } catch (e) {
    if (e instanceof FormulaSyntaxError) throw new KitError(e.message, field);
    throw e;
  }
  return walk(node, (n) => {
    // Something with no letter in it has to be a number: not 1/0, √(−1) or 10^999.
    if (n.t !== 'var' && !uses(n, letter)) {
      const v = at(n, 0, letter);
      if (Number.isNaN(v) || Math.abs(v) > 1e75) throw new KitError(n.t === 'bin' && n.op === '/' ? 'That divides by 0 somewhere.' : Number.isNaN(v) ? 'Part of that isn’t a real number.' : 'A number in there is too big for UJI to work with.', field);
    }
    if (n.t !== 'var') return n;
    if (n.name === letter) return n;
    if (n.name === 'e') return E;
    throw new KitError(`I don’t know what “${n.name.replace('_', '')}” is here. Use ${letter} for the letter.`, field);
  });
}

function walk(n: Node, f: (n: Node) => Node): Node {
  if (n.t === 'neg') return f({ ...n, a: walk(n.a, f) });
  if (n.t === 'fn') return f({ ...n, a: walk(n.a, f) });
  if (n.t === 'bin') return f({ ...n, a: walk(n.a, f), b: walk(n.b, f) });
  return f(n);
}

/** Puts `by` in for the letter. */
export const put = (n: Node, by: Node, letter = 'x'): Node => walk(n, (m) => (m.t === 'var' && m.name === letter ? by : m));
export const uses = (n: Node, letter = 'x'): boolean => (n.t === 'var' ? n.name === letter : n.t === 'neg' || n.t === 'fn' ? uses(n.a, letter) : n.t === 'bin' ? uses(n.a, letter) || uses(n.b, letter) : false);

/** The value at a number. NaN where it isn't defined. */
export function at(n: Node, v: number, letter = 'x'): number {
  switch (n.t) {
    case 'num':
      return n.v;
    case 'var':
      return n.name === letter ? v : NaN;
    case 'const':
      return n.name === 'π' ? Math.PI : Math.E;
    case 'neg':
      return -at(n.a, v, letter);
    case 'fn': {
      const a = at(n.a, v, letter);
      switch (n.name) {
        case 'ln':
          return a > 0 ? Math.log(a) : NaN;
        case 'log':
          return a > 0 ? Math.log10(a) : NaN;
        case 'tan': {
          const t = Math.tan(a);
          return Math.abs(t) > 1e12 ? NaN : t;
        }
        default:
          return (Math[n.name] as (k: number) => number)(a);
      }
    }
    case 'bin': {
      const a = at(n.a, v, letter);
      const b = at(n.b, v, letter);
      switch (n.op) {
        case '+':
          return a + b;
        case '-':
          return a - b;
        case '*':
          return a * b;
        case '/':
          return b === 0 ? NaN : a / b;
        case '^': {
          // An odd root of a negative is real: (−8)^(1/3) = −2.
          if (a < 0 && !Number.isInteger(b)) {
            const e = exact(n.b);
            if (e && e.d % 2n === 1n) return (e.n % 2n === 0n ? 1 : -1) * Math.pow(-a, b);
            return NaN;
          }
          return a === 0 && b < 0 ? NaN : Math.pow(a, b);
        }
      }
    }
  }
}

/** The exact value when it's just rationals; null otherwise. */
export function exact(n: Node, v?: Rational, letter = 'x'): Rational | null {
  switch (n.t) {
    case 'num':
      return Rational.parse(n.raw) ?? null;
    case 'var':
      return n.name === letter && v ? v : null;
    case 'const':
      return null;
    case 'neg':
      return exact(n.a, v, letter)?.neg() ?? null;
    case 'fn': {
      const a = exact(n.a, v, letter);
      if (!a) return null;
      if (n.name === 'abs') return a.abs();
      if (n.name === 'sqrt' && !a.isNegative()) return root(a, 2);
      if (n.name === 'cbrt') return root(a, 3);
      if (n.name === 'ln' && a.isOne()) return Rational.ZERO;
      if (n.name === 'exp' && a.isZero()) return Rational.ONE;
      if (['sin', 'tan', 'asin', 'atan'].includes(n.name) && a.isZero()) return Rational.ZERO;
      if (n.name === 'cos' && a.isZero()) return Rational.ONE;
      if (n.name === 'log' && a.sign() > 0) {
        const k = Math.round(Math.log10(a.toNumber()));
        if (Math.abs(k) < 16 && powR(Rational.of(10), k)?.equals(a)) return Rational.of(k);
      }
      return null;
    }
    case 'bin': {
      const a = exact(n.a, v, letter);
      const b = exact(n.b, v, letter);
      if (!a || !b) return null;
      if (n.op === '+') return a.add(b);
      if (n.op === '-') return a.sub(b);
      if (n.op === '*') return a.mul(b);
      if (n.op === '/') return b.isZero() ? null : a.div(b);
      if (b.d > 6n || (a.isZero() && b.sign() <= 0)) return null;
      const r = b.isInteger() ? a : root(a, Number(b.d));
      return r && b.n < 60n && b.n > -60n ? powR(r, Number(b.n)) : null;
    }
  }
}
export function powR(a: Rational, k: number): Rational | null {
  if (Math.abs(k) > 200 || (a.isZero() && k < 0)) return null;
  let out = Rational.ONE;
  for (let j = 0; j < Math.abs(k); j++) out = out.mul(a);
  return k < 0 ? out.recip() : out;
}
/** The exact k-th root, when there is one. */
export function root(a: Rational, k: number): Rational | null {
  if (a.isNegative()) return k % 2 ? (root(a.neg(), k)?.neg() ?? null) : null;
  const one = (m: bigint): bigint | null => {
    const g = BigInt(Math.round(Math.pow(Number(m), 1 / k)));
    for (const c of [g - 1n, g, g + 1n]) if (c >= 0n && c ** BigInt(k) === m) return c;
    return null;
  };
  const p = one(a.n);
  const q = one(a.d);
  return p !== null && q !== null ? Rational.of(p, q) : null;
}

// ─── Tidying ───────────────────────────────────────────────────────────

interface Factor {
  b: Node;
  /** The power: an exact number, or an expression (a^x). */
  e: Rational | Node;
}
interface Term {
  c: Rational;
  f: Factor[];
}
type Sum = Term[];
const ONE = Rational.ONE;
const isR = (e: Rational | Node): e is Rational => e instanceof Rational;
const key = (n: Node): string => JSON.stringify(n, (k, v) => (k === 'raw' ? undefined : (v as unknown)));
const eKey = (e: Rational | Node) => (isR(e) ? e.toString() : key(e));
const constant = (c: Rational): Sum => (c.isZero() ? [] : [{ c, f: [] }]);

function timesTerm(p: Term, q: Term): Term {
  let c = p.c.mul(q.c);
  const f = [...p.f];
  for (const g of q.f) {
    const i = f.findIndex((h) => key(h.b) === key(g.b));
    if (i < 0) {
      f.push(g);
      continue;
    }
    const e = isR(f[i].e) && isR(g.e) ? (f[i].e as Rational).add(g.e) : simplify(add(toExp(f[i].e), toExp(g.e)));
    const flat = isR(e) ? e : exact(e);
    if (flat && flat.isZero()) f.splice(i, 1);
    else f[i] = { b: g.b, e: flat ?? e };
  }
  // √2·√2 and the like come out as plain numbers.
  for (let i = f.length - 1; i >= 0; i--) {
    const e = f[i].e;
    const b = exact(f[i].b);
    if (!b || !isR(e)) continue;
    const whole = e.d === 1n ? powR(b, Number(e.n)) : null;
    if (whole) {
      c = c.mul(whole);
      f.splice(i, 1);
    } else if (e.d === 2n && e.n > 1n) {
      const k = (e.n - 1n) / 2n;
      c = c.mul(powR(b, Number(k))!);
      f[i] = { b: f[i].b, e: Rational.of(1, 2) };
    }
  }
  return { c, f };
}
const toExp = (e: Rational | Node): Node => (isR(e) ? num(e) : e);
const termKey = (t: Term) => t.f.map((g) => `${key(g.b)}^${eKey(g.e)}`).sort().join('*');

/** 1/√2 as √2/2, so that 1/√2 + √2 adds up. */
function rational(t: Term): Term {
  let c = t.c;
  const f = t.f.map((g) => {
    const v = g.b.t === 'num' && isR(g.e) && g.e.d !== 1n ? Rational.parse(g.b.raw) : null;
    if (!v?.isInteger() || !isR(g.e) || v.n < 2n || v.n > 10_000n) return g;
    const whole = g.e.n >= 0n ? g.e.n / g.e.d : -((-g.e.n + g.e.d - 1n) / g.e.d);
    const by = whole ? powR(v, Number(whole)) : null;
    if (!by) return g;
    c = c.mul(by);
    return { b: g.b, e: g.e.sub(Rational.of(whole)) };
  });
  return c === t.c ? t : { c, f };
}

function collect(s: Sum): Sum {
  const out = new Map<string, Term>();
  for (const raw of s) {
    const t = rational(raw);
    const k = termKey(t);
    const was = out.get(k);
    out.set(k, was ? { c: was.c.add(t.c), f: was.f } : t);
  }
  return [...out.values()].filter((t) => !t.c.isZero());
}

const atom = (b: Node, e: Rational | Node = ONE): Sum => [{ c: ONE, f: [{ b, e }] }];

function toSum(n: Node, open: boolean): Sum {
  switch (n.t) {
    case 'num': {
      const r = Rational.parse(n.raw);
      return r ? constant(r) : atom(n);
    }
    case 'var':
    case 'const':
      return atom(n);
    case 'neg':
      return toSum(n.a, open).map((t) => ({ c: t.c.neg(), f: t.f }));
    case 'fn': {
      if (n.name === 'sqrt') return power(n.a, Rational.of(1, 2), open);
      if (n.name === 'cbrt') return power(n.a, Rational.of(1, 3), open);
      if (n.name === 'exp') return toSum(pow(E, n.a), open);
      const a = simplify(n.a, open);
      const flat = exact(fn(n.name, a));
      if (flat) return constant(flat);
      const known = special(n.name, a);
      if (known) return known;
      // ln e^u = u, |−u| = |u|, sin(−u) = −sin u, cos(−u) = cos u.
      if (n.name === 'ln' && a.t === 'const' && a.name === 'e') return constant(ONE);
      if (n.name === 'ln' && a.t === 'bin' && a.op === '^' && a.a.t === 'const' && a.a.name === 'e') return toSum(a.b, open);
      if (a.t === 'neg' && (n.name === 'cos' || n.name === 'abs')) return atom(fn(n.name, a.a));
      if (a.t === 'neg' && (n.name === 'sin' || n.name === 'tan')) return [{ c: Rational.of(-1), f: [{ b: fn(n.name, a.a), e: ONE }] }];
      return atom(fn(n.name, a));
    }
    case 'bin': {
      if (n.op === '+' || n.op === '-') {
        const b = toSum(n.b, open);
        return collect([...toSum(n.a, open), ...(n.op === '-' ? b.map((t) => ({ c: t.c.neg(), f: t.f })) : b)]);
      }
      if (n.op === '^') {
        const e = exact(n.b);
        if (e) return power(n.a, e, open);
        const b = simplify(n.a, open);
        const p = simplify(n.b, open);
        // (e^u)^v isn't folded: it's rare, and stays right as it is.
        return atom(b, p);
      }
      const p = toSum(n.a, open);
      if (n.op === '/') {
        const q = toSum(n.b, open);
        if (!q.length) throw new KitError('That divides by zero.');
        return product(p, q.length === 1 ? [invert(q[0])] : [{ c: ONE, f: [{ b: fromSum(q), e: Rational.of(-1) }] }], open);
      }
      return product(p, toSum(n.b, open), open);
    }
  }
}
/** √2/2, √3/2 and the rest: sin, cos and tan of the unit circle's own angles. */
function special(name: Fn, a: Node): Sum | null {
  if ((name !== 'sin' && name !== 'cos' && name !== 'tan') || uses(a) || !hasPi(a)) return null;
  const turn = exact(simplify(div(a, PI)));
  if (!turn || (turn.d !== 3n && turn.d !== 4n && turn.d !== 6n)) return null;
  const v = at(fn(name, a), 0);
  for (const [root, c] of [[2, Rational.of(1, 2)], [3, Rational.of(1, 2)], [3, ONE], [3, Rational.of(1, 3)]] as const)
    if (Math.abs(Math.abs(v) - c.toNumber() * Math.sqrt(root)) < 1e-9) return [{ c: v < 0 ? c.neg() : c, f: [{ b: num(root), e: Rational.of(1, 2) }] }];
  return null;
}
const hasPi = (n: Node): boolean => (n.t === 'const' ? n.name === 'π' : n.t === 'neg' || n.t === 'fn' ? hasPi(n.a) : n.t === 'bin' ? hasPi(n.a) || hasPi(n.b) : false);
const invert = (t: Term): Term => ({ c: t.c.recip(), f: t.f.map((g) => ({ b: g.b, e: isR(g.e) ? g.e.neg() : simplify(neg(g.e)) })) });

function product(p: Sum, q: Sum, open: boolean): Sum {
  if (!p.length || !q.length) return [];
  if (open || p.length === 1 || q.length === 1) {
    // A lone number spreads over a sum; anything else keeps the brackets unless we're expanding.
    if (open || (p.length === 1 && q.length === 1)) return collect(p.flatMap((s) => q.map((t) => timesTerm(s, t))));
    const [one, many] = p.length === 1 ? [p[0], q] : [q[0], p];
    const { c, body } = content(many);
    return [timesTerm({ c: one.c.mul(c), f: one.f }, { c: ONE, f: [{ b: body, e: ONE }] })];
  }
  const P = content(p);
  const Q = content(q);
  return [timesTerm({ c: P.c.mul(Q.c), f: [{ b: P.body, e: ONE }] }, { c: ONE, f: [{ b: Q.body, e: ONE }] })];
}

/** Takes the common number (and a leading minus) out of a sum, so 2x − 4 and x − 2 are seen as related. */
function content(s: Sum): { c: Rational; body: Node } {
  let g = 0n;
  let l = 1n;
  for (const t of s) {
    g = gcd(g, t.c.n);
    l = (l * t.c.d) / gcd(l, t.c.d);
  }
  let c = Rational.of(g === 0n ? 1n : g, l);
  if (order(s)[0].c.isNegative()) c = c.neg();
  return { c, body: fromSum(s.map((t) => ({ c: t.c.div(c), f: t.f }))) };
}
const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b));

function power(base: Node, e: Rational, open: boolean): Sum {
  if (e.isZero()) return constant(ONE);
  const s = toSum(base, open);
  if (!s.length) {
    if (e.isNegative()) throw new KitError('That divides by zero.');
    return [];
  }
  if (e.isOne()) return s;
  if (s.length === 1) {
    const [t] = s;
    if (!e.isInteger() && e.d % 2n === 0n) {
      // √(−x) and √(x(x − 1)) are real numbers where √x isn't, so parts that can be negative stay under one root.
      const even = (g: Factor) => positive(g.b) || (isR(g.e) && g.e.d % 2n === 1n && g.e.n % 2n === 0n);
      const loose = t.f.filter((g) => !even(g));
      if (loose.length > 1 || (loose.length === 1 && t.c.isNegative())) {
        const [front] = power(fromSum([{ c: t.c.abs(), f: t.f.filter(even) }]), e, open);
        // √(4 · …) is 2√…, but √2 goes back in with the rest: √(−2x), not √2 · √(−x).
        const sq = e.d === 2n && e.n === 1n ? squareFree(t.c.abs().n * t.c.d) : null;
        const [out, r] = sq ? [power(fromSum([{ c: ONE, f: t.f.filter(even) }]), e, open)[0], Rational.of(sq.r)] : [front, ONE];
        const inner = fromSum([{ c: t.c.isNegative() ? r.neg() : r, f: loose }]);
        return [timesTerm(sq ? { c: out.c.mul(Rational.of(sq.k, t.c.d)), f: out.f } : out, { c: ONE, f: [{ b: inner, e }] })];
      }
    }
    let c: Rational | null = null;
    const extra: Factor[] = [];
    if (e.isInteger()) c = powR(t.c, Number(e.n));
    else {
      c = exact(pow(num(t.c), num(e)));
      if (!c && e.d === 2n && !t.c.isNegative()) {
        // √72 → 6√2
        const { k, r } = squareFree(t.c.n * t.c.d);
        const inside = Rational.of(k, t.c.d);
        c = powR(inside, Number(e.n));
        extra.push({ b: num(Rational.of(r)), e: ONE });
      } else if (!c) {
        extra.push({ b: num(t.c), e: ONE });
        c = ONE;
      }
    }
    if (!c) return atom(fromSum(s), e);
    let out: Term = { c, f: [] };
    for (const g of [...extra, ...t.f]) {
      // √(x²) is |x|, not x.
      if (isR(g.e) && !e.isInteger() && e.d % 2n === 0n && g.e.d % 2n === 1n && g.e.n % 2n === 0n && !positive(g.b)) {
        const p = g.e.mul(e);
        out = timesTerm(out, p.isInteger() && p.n % 2n === 0n ? { c: ONE, f: [{ b: g.b, e: p }] } : { c: ONE, f: [{ b: fn('abs', g.b), e: p }] });
        continue;
      }
      out = timesTerm(out, { c: ONE, f: [{ b: g.b, e: isR(g.e) ? g.e.mul(e) : simplify(mul(num(e), g.e)) }] });
    }
    return [out];
  }
  if (open && e.isInteger() && e.n > 1n && e.n <= 8n) {
    let out = s;
    for (let k = 1n; k < e.n; k++) out = collect(out.flatMap((p) => s.map((q) => timesTerm(p, q))));
    return out;
  }
  if (e.isInteger()) {
    const { c, body } = content(s);
    return [{ c: powR(c, Number(e.n)) ?? ONE, f: [{ b: body, e }] }];
  }
  return atom(fromSum(s), e);
}
const positive = (n: Node): boolean => n.t === 'const' || (n.t === 'num' && n.v > 0) || (n.t === 'bin' && n.op === '^' && positive(n.a)) || (n.t === 'fn' && (n.name === 'abs' || n.name === 'exp' || n.name === 'sqrt'));

/** How far along a term goes: x³ before x² before 5; functions after plain powers. */
const degreeOf = (t: Term) => t.f.reduce((d, g) => d + (isR(g.e) && (g.b.t === 'var' || (g.b.t === 'bin' && (g.b.op === '+' || g.b.op === '-') && polyOf(g.b))) ? g.e.toNumber() : 0), 0);
const rank = ({ b, e }: Factor): number => (!isR(e) ? 4 : b.t === 'num' ? 0 : b.t === 'const' ? 1 : b.t === 'var' ? 2 : b.t === 'bin' && b.op !== '^' ? 3 : b.t === 'bin' ? 4 : 5);
const order = (s: Sum): Sum => [...s].sort((p, q) => degreeOf(q) - degreeOf(p) || termKey(p).localeCompare(termKey(q)));

function fromSum(s: Sum): Node {
  const terms = order(s);
  if (!terms.length) return num(0);
  let out = fromTerm(terms[0]);
  for (const t of terms.slice(1)) out = t.c.isNegative() ? sub(out, fromTerm({ c: t.c.neg(), f: t.f })) : add(out, fromTerm(t));
  return out;
}

function fromTerm(t: Term): Node {
  const top: Node[] = [];
  const bottom: Node[] = [];
  // Constant e to a constant power is still e^something: treat like the rest.
  const f = [...t.f].sort((p, q) => rank(p) - rank(q) || (rank(p) === 5 ? key(p.b).localeCompare(key(q.b)) : 0));
  for (const g of f) {
    const under = isR(g.e) && g.e.isNegative();
    const e = under ? (g.e as Rational).neg() : g.e;
    (under ? bottom : top).push(raise(g.b, e));
  }
  const c = t.c.abs();
  if (c.n !== 1n || !top.length) top.unshift(num(Rational.of(c.n)));
  if (c.d !== 1n) bottom.unshift(num(Rational.of(c.d)));
  let out = top.reduce((a, b) => mul(a, b));
  if (bottom.length) out = div(out, bottom.reduce((a, b) => mul(a, b)));
  return t.c.isNegative() ? neg(out) : out;
}
function raise(b: Node, e: Rational | Node): Node {
  if (!isR(e)) return pow(b, e);
  if (e.isOne()) return b;
  if (e.n === 1n && e.d === 2n) return fn('sqrt', b);
  if (e.n === 1n && e.d === 3n) return fn('cbrt', b);
  return pow(b, num(e));
}

/** Tidied up: like terms joined, numbers worked out. `open` also multiplies out brackets. */
export function simplify(n: Node, open = false): Node {
  return fromSum(collect(toSum(n, open)));
}
export const expand = (n: Node) => simplify(n, true);
/** Whichever of the tidy and expanded forms is shorter to read. */
export function shortest(n: Node): Node {
  const a = simplify(n);
  let b = a;
  try {
    b = expand(n);
  } catch {
    /* keep a */
  }
  return size(b) < size(a) ? b : a;
}
export const size = (n: Node): number => (n.t === 'neg' || n.t === 'fn' ? 1 + size(n.a) : n.t === 'bin' ? 1 + size(n.a) + size(n.b) : 1);

/** Coefficients [c0, c1, …] when it's a polynomial, or null. */
export function polyOf(n: Node, letter = 'x'): Rational[] | null {
  let s: Sum;
  try {
    s = collect(toSum(n, true));
  } catch {
    return null;
  }
  const out: Rational[] = [Rational.ZERO];
  for (const t of s) {
    if (t.f.length > 1) return null;
    const g = t.f[0];
    if (g && (g.b.t !== 'var' || g.b.name !== letter || !isR(g.e) || !g.e.isInteger() || g.e.isNegative() || g.e.n > 30n)) return null;
    const k = g ? Number((g.e as Rational).n) : 0;
    while (out.length <= k) out.push(Rational.ZERO);
    out[k] = out[k].add(t.c);
  }
  return out;
}

// ─── Writing ───────────────────────────────────────────────────────────

const P = { sum: 1, prod: 2, neg: 1.5, pow: 4, atom: 5 };
/** Expression → markup, the way a textbook sets it. */
export function show(n: Node): Markup {
  return w(n).m;
}
function w(n: Node): { m: Markup; p: number } {
  const wrap = (v: { m: Markup; p: number }, min: number) => (v.p < min ? `(${v.m})` : v.m);
  switch (n.t) {
    case 'num':
      // A place two curves cross is kept to 12 digits, but 2.30278 is plenty to read.
      return { m: /\.\d{9,}$/.test(n.raw) ? String(Number(n.v.toPrecision(6))) : n.raw, p: P.atom };
    case 'const':
      return { m: n.name, p: P.atom };
    case 'var':
      return { m: n.name, p: P.atom };
    case 'neg': {
      const a = w(n.a);
      return { m: `-${wrap(a, P.prod)}`, p: P.neg };
    }
    case 'fn': {
      const a = w(n.a);
      if (n.name === 'sqrt') return { m: `√{${a.m}}`, p: P.atom };
      if (n.name === 'cbrt') return { m: `""^3√{${a.m}}`, p: P.atom };
      if (n.name === 'abs') return { m: `|${a.m}|`, p: P.atom };
      if (n.name === 'exp') return { m: `e^{${a.m}}`, p: P.pow };
      const name = ({ asin: 'sin^{-1}', acos: 'cos^{-1}', atan: 'tan^{-1}' } as Record<string, string>)[n.name] ?? n.name;
      return { m: `${name}(${a.m})`, p: P.atom };
    }
    case 'bin': {
      if (n.op === '^') {
        // sin²(x)
        if (n.a.t === 'fn' && ['sin', 'cos', 'tan'].includes(n.a.name) && n.b.t === 'num') return { m: `${n.a.name}^${n.b.raw.length > 1 ? `{${n.b.raw}}` : n.b.raw}(${w(n.a.a).m})`, p: P.atom };
        const e = exact(n.b);
        return { m: `${wrap(w(n.a), P.atom)}^{${e && !e.isInteger() && n.b.t === 'bin' ? `${e.n}"/"${e.d}` : w(n.b).m}}`, p: P.pow };
      }
      if (n.op === '/') return { m: `{${w(n.a).m}/${w(n.b).m}}`, p: P.atom };
      if (n.op === '*') {
        const a = w(n.a);
        const b = w(n.b);
        const right = b.p < P.prod || (b.p === P.neg) ? `(${b.m})` : b.m;
        const left = wrap(a, P.prod);
        // 2x, 3(x + 1), x e^x side by side; two numbers (or a number after something) get a dot.
        const startsNum = /^[\d.{]/.test(right);
        const lastNum = /[\d}]$/.test(left);
        const glue = startsNum ? ' · ' : /[a-z)\d}]$/i.test(left) && /^[a-z]{2}/i.test(right) ? ' ' : lastNum && /^""/.test(right) ? ' ' : '';
        return { m: `${left}${glue}${right}`, p: P.prod };
      }
      const a = w(n.a);
      const b = w(n.b);
      return { m: `${a.m} ${n.op} ${n.op === '-' ? wrap(b, P.prod) : b.p === P.neg ? `(${b.m})` : b.m}`, p: P.sum };
    }
  }
}

/** Text the graph window reads, with no more brackets than it needs: x^2 - 3x + 2, sqrt(x)/(x + 1). */
export function graphText(n: Node): string {
  // How tightly the outside holds: 1 a sum, 2 a product, 3 a minus sign, 4 a power, 5 one solid piece.
  const go = (m: Node): [string, number] => {
    const over = (k: Node, least: number) => {
      const [t, p] = go(k);
      return p < least ? `(${t})` : t;
    };
    switch (m.t) {
      case 'num':
        return [m.raw, m.raw.startsWith('-') ? 1 : 5];
      case 'const':
        return [m.name === 'π' ? 'pi' : 'e', 5];
      case 'var':
        return [m.name, 5];
      case 'neg':
        return [`-${over(m.a, 2)}`, 1];
      case 'fn':
        return m.name === 'cbrt' ? [`(${go(m.a)[0]})^(1/3)`, 4] : m.name === 'exp' ? [`e^(${go(m.a)[0]})`, 4] : [`${m.name}(${go(m.a)[0]})`, 5];
      case 'bin': {
        if (m.op === '+') return [`${over(m.a, 1)} + ${over(m.b, 2)}`, 1];
        if (m.op === '-') return [`${over(m.a, 1)} - ${over(m.b, 2)}`, 1];
        if (m.op === '/') return [`${over(m.a, 2)}/${over(m.b, 4)}`, 2];
        if (m.op === '^') return [`${over(m.a, 5)}^${over(m.b, 5)}`, 4];
        const [l, r] = [over(m.a, 2), over(m.b, 4)];
        // 2x and 3(x + 1) side by side. Everything else keeps its star (2e^x would read as a power of ten).
        return [m.a.t === 'num' && /^[(a-df-z]/.test(r) ? `${l}${r}` : `${l}*${r}`, 2];
      }
    }
  };
  return go(n)[0];
}

/** An exact number as markup: 3/4, or a surd or π thing left as it is, or a rounded decimal. */
export const valueMarkup = (n: Node): Markup => {
  const r = exact(n);
  return r ? fmtR(r) : show(simplify(n));
};

// ─── Derivatives ───────────────────────────────────────────────────────

const say = (n: Node) => toPlain(show(n)).replace(/-/g, '−');

export interface DStep {
  rule: string;
  /** What it was used on, and what came out. */
  of: Node;
  gives: Node;
  why: string;
}

/**
 * d/dx, with each rule used written down (outermost first). The result isn't
 * tidied; callers simplify it.
 */
export function derive(n: Node, log: DStep[] = [], letter = 'x'): Node {
  const note = (rule: string, gives: Node, why: string) => log.push({ rule, of: n, gives, why });
  if (!uses(n, letter)) return num(0);
  switch (n.t) {
    case 'var':
      return num(1);
    case 'neg':
      return neg(derive(n.a, log, letter));
    case 'fn': {
      const u = n.a;
      const plain = u.t === 'var';
      const outer = outerOf(n.name, u);
      const slot = log.length;
      note(plain ? RULE[n.name] : `${RULE[n.name]} with the chain rule`, n, plain ? WHY[n.name] : `${WHY[n.name]} Then multiply by the derivative of the inside, ${say(u)}.`);
      const du = plain ? num(1) : derive(u, log, letter);
      const out = plain ? outer : mul(outer, du);
      log[slot].gives = out;
      return out;
    }
    case 'bin': {
      const [a, b] = [n.a, n.b];
      if (n.op === '+' || n.op === '-') return bin(n.op, derive(a, log, letter), derive(b, log, letter));
      if (n.op === '*') {
        if (!uses(a, letter)) return mul(a, derive(b, log, letter));
        if (!uses(b, letter)) return mul(b, derive(a, log, letter));
        const slot = log.length;
        note('Product rule', n, 'First times the derivative of the second, plus second times the derivative of the first.');
        const da = derive(a, log, letter);
        const db = derive(b, log, letter);
        const out = add(mul(da, b), mul(a, db));
        log[slot].gives = out;
        return out;
      }
      if (n.op === '/') {
        if (!uses(b, letter)) return div(derive(a, log, letter), b);
        if (!uses(a, letter)) return mul(a, derive(pow(b, num(-1)), log, letter));
        const slot = log.length;
        note('Quotient rule', n, 'Bottom times the derivative of the top, minus top times the derivative of the bottom, all over the bottom squared.');
        const da = derive(a, log, letter);
        const db = derive(b, log, letter);
        const out = div(sub(mul(da, b), mul(a, db)), pow(b, num(2)));
        log[slot].gives = out;
        return out;
      }
      // Powers.
      if (!uses(b, letter)) {
        const e = exact(b);
        const down = e ? num(e.sub(ONE)) : sub(b, num(1));
        const outer = e && e.equals(Rational.of(2)) ? mul(num(2), a) : mul(b, pow(a, down));
        if (a.t === 'var') {
          note('Power rule', outer, 'Bring the power down in front, then take one off it.');
          return outer;
        }
        const slot = log.length;
        note('Chain rule with a power', n, `Power rule on the outside, then multiply by the derivative of the inside, ${say(a)}.`);
        const out = mul(outer, derive(a, log, letter));
        log[slot].gives = out;
        return out;
      }
      if (!uses(a, letter)) {
        const isE = a.t === 'const' && a.name === 'e';
        const slot = log.length;
        note(isE ? (b.t === 'var' ? 'e^x is its own derivative' : 'Exponential rule with the chain rule') : 'Exponential rule', n, isE ? 'e to a power stays the same, times the derivative of the power.' : 'The same power again, times ln of the base, times the derivative of the power.');
        const db = b.t === 'var' ? num(1) : derive(b, log, letter);
        const out = isE ? mul(n, db) : mul(mul(n, fn('ln', a)), db);
        log[slot].gives = out;
        return out;
      }
      // x^x: write it as e^(b ln a).
      const slot = log.length;
      note('Logarithmic differentiation', n, 'The letter is in the base and the power, so write it as e to the power (power × ln base) first.');
      const out = mul(n, derive(mul(b, fn('ln', a)), log, letter));
      log[slot].gives = out;
      return out;
    }
    default:
      return num(0);
  }
}

const RULE: Record<Fn, string> = { sqrt: 'Square root', cbrt: 'Cube root', abs: 'Absolute value', sin: 'Sine', cos: 'Cosine', tan: 'Tangent', asin: 'Inverse sine', acos: 'Inverse cosine', atan: 'Inverse tangent', ln: 'Natural log', log: 'Log base 10', exp: 'Exponential' };
const WHY: Record<Fn, string> = {
  sqrt: 'A square root is a power of ½, so it becomes 1 over twice the root.',
  cbrt: 'A cube root is a power of ⅓.',
  abs: 'The slope is 1 where the inside is positive and −1 where it’s negative.',
  sin: 'The derivative of sine is cosine.',
  cos: 'The derivative of cosine is minus sine.',
  tan: 'The derivative of tangent is 1 over cosine squared.',
  asin: 'The derivative of inverse sine is 1 over √(1 − u²).',
  acos: 'The derivative of inverse cosine is −1 over √(1 − u²).',
  atan: 'The derivative of inverse tangent is 1 over (1 + u²).',
  ln: 'The derivative of ln is 1 over the inside.',
  log: 'The derivative of log is 1 over (the inside × ln 10).',
  exp: 'e to a power is its own derivative.',
};
function outerOf(f: Fn, u: Node): Node {
  const one = num(1);
  switch (f) {
    case 'sqrt':
      return div(one, mul(num(2), fn('sqrt', u)));
    case 'cbrt':
      return div(one, mul(num(3), pow(u, div(num(2), num(3)))));
    case 'abs':
      return div(u, fn('abs', u));
    case 'sin':
      return fn('cos', u);
    case 'cos':
      return neg(fn('sin', u));
    case 'tan':
      return div(one, pow(fn('cos', u), num(2)));
    case 'asin':
      return div(one, fn('sqrt', sub(one, pow(u, num(2)))));
    case 'acos':
      return neg(div(one, fn('sqrt', sub(one, pow(u, num(2))))));
    case 'atan':
      return div(one, add(one, pow(u, num(2))));
    case 'ln':
      return div(one, u);
    case 'log':
      return div(one, mul(u, fn('ln', num(10))));
    case 'exp':
      return pow(E, u);
  }
}
