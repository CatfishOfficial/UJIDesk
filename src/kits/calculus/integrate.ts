import { toPlain } from '../../math/markup';
import { Rational } from '../../math/rational';
import { E, PI, add, at, bin, derive, div, exact, fn, mul, neg, num, polyOf, pow, put, shortest, show, simplify, size, sub, uses, x, type Node } from '../math/expr';

/**
 * Antiderivatives, with the steps written down: the power rule and the usual
 * table, u-substitution, integration by parts, long division and partial
 * fractions. Everything it finds is checked by differentiating it back, so a
 * wrong answer comes out as "couldn't find one" and never as a wrong one.
 */

export interface IStep {
  rule: string;
  of: Node;
  gives: Node;
  why: string;
  /** For a substitution: what u is, and the integral in u. */
  u?: { u: Node; du: Node; inner: Node; /** The answer while it's still in u. */ F: Node };
}

const R = Rational.of;
const ONE = num(1);
const say = (n: Node) => toPlain(show(n)).replace(/-/g, '−');
const key = (n: Node) => show(simplify(n));
const same = (a: Node, b: Node) => { try { return key(a) === key(b); } catch { return false; } };
const lnAbs = (u: Node): Node => fn('ln', u.t === 'const' || (u.t === 'num' && u.v > 0) || (u.t === 'bin' && u.op === '^' && u.a.t === 'const') || alwaysPlus(u) ? u : fn('abs', u));
/** x² + 1 and the like never need absolute value bars. */
function alwaysPlus(n: Node): boolean {
  const p = polyOf(n);
  return !!p && p.length === 3 && p[2].sign() > 0 && p[1].mul(p[1]).sub(p[0].mul(p[2]).mul(R(4))).sign() < 0;
}

/** a·x + b as [a, b], or null. */
function line(n: Node): [Rational, Rational] | null {
  const p = polyOf(n);
  return p && p.length <= 2 && !(p[1] ?? Rational.ZERO).isZero() ? [p[1], p[0]] : null;
}
/** Splits off everything without an x: 3x²/π → [3/π, x²]. */
function split(n: Node): [Node, Node] {
  if (!uses(n)) return [n, ONE];
  if (n.t === 'neg') { const [c, r] = split(n.a); return [neg(c), r]; }
  if (n.t === 'bin' && n.op === '*') { const [a, p] = split(n.a); const [b, q] = split(n.b); return [mul(a, b), one(p) ? q : one(q) ? p : mul(p, q)]; }
  if (n.t === 'bin' && n.op === '/') { const [a, p] = split(n.a); const [b, q] = split(n.b); return [div(a, b), one(q) ? p : div(p, q)]; }
  return [ONE, n];
}
const one = (n: Node) => n.t === 'num' && n.v === 1;
const letterU: Node = { t: 'var', name: 'x' };

/** The plain table: things with just x (or a line, ax + b) inside. */
function table(n: Node): { F: Node; rule: string; why: string } | null {
  if (n.t === 'var') return { F: div(pow(x, num(2)), num(2)), rule: 'Power rule', why: 'Add one to the power, then divide by the new power.' };
  if (n.t === 'bin' && n.op === '^' && n.a.t === 'var') {
    const e = exact(n.b);
    if (e && !e.equals(R(-1))) { const up = num(e.add(R(1))); return { F: div(pow(x, up), up), rule: 'Power rule', why: 'Add one to the power, then divide by the new power.' }; }
  }
  if (n.t === 'fn' && (n.name === 'sqrt' || n.name === 'cbrt') && n.a.t === 'var') { const up = num(n.name === 'sqrt' ? R(3, 2) : R(4, 3)); return { F: div(pow(x, up), up), rule: 'Power rule', why: `${n.name === 'sqrt' ? 'A square root is the power ½' : 'A cube root is the power ⅓'}. Add one, then divide by the new power.` }; }
  if (n.t === 'bin' && n.op === '/' && one(n.a)) {
    const d = n.b;
    if (d.t === 'var') return { F: lnAbs(x), rule: 'One over x', why: 'The power rule would divide by 0 here. The answer is the natural log instead.' };
    if (d.t === 'bin' && d.op === '^' && d.a.t === 'var') { const e = exact(d.b); if (e) { const up = num(R(1).sub(e)); return { F: div(pow(x, up), up), rule: 'Power rule', why: 'Write it as a negative power. Then add one and divide by the new power.' }; } }
    if (d.t === 'fn' && d.name === 'sqrt' && d.a.t === 'var') return { F: mul(num(2), fn('sqrt', x)), rule: 'Power rule', why: '1 over a square root is the power −½. Add one, then divide by ½.' };
    if (d.t === 'bin' && d.op === '^' && d.a.t === 'fn' && d.a.name === 'cos' && d.b.t === 'num' && d.b.v === 2 && d.a.a.t === 'var') return { F: fn('tan', x), rule: 'Secant squared', why: 'The derivative of tangent is 1 over cosine squared.' };
    if (d.t === 'bin' && d.op === '^' && d.a.t === 'fn' && d.a.name === 'sin' && d.b.t === 'num' && d.b.v === 2 && d.a.a.t === 'var') return { F: neg(div(ONE, fn('tan', x))), rule: 'Cosecant squared', why: 'The derivative of cotangent is minus 1 over sine squared.' };
    const p = polyOf(d);
    if (p && p.length === 3 && p[1].isZero() && p[2].isOne() && p[0].sign() > 0) { const a = fn('sqrt', num(p[0])); return { F: div(fn('atan', div(x, a)), a), rule: 'Inverse tangent', why: 'This is the shape 1 over (x² + a²), which gives inverse tangent.' }; }
    if (d.t === 'fn' && d.name === 'sqrt') { const q = polyOf(d.a); if (q && q.length === 3 && q[1].isZero() && q[2].equals(R(-1)) && q[0].sign() > 0) return { F: fn('asin', div(x, fn('sqrt', num(q[0])))), rule: 'Inverse sine', why: 'This is the shape 1 over √(a² − x²), which gives inverse sine.' }; }
  }
  if (n.t === 'fn' && n.a.t === 'var') {
    if (n.name === 'sin') return { F: neg(fn('cos', x)), rule: 'Sine', why: 'The derivative of cosine is minus sine, so there’s a minus sign here.' };
    if (n.name === 'cos') return { F: fn('sin', x), rule: 'Cosine', why: 'The derivative of sine is cosine.' };
    if (n.name === 'tan') return { F: neg(lnAbs(fn('cos', x))), rule: 'Tangent', why: 'Write it as sine over cosine, with u = cosine.' };
    if (n.name === 'ln') return { F: sub(mul(x, fn('ln', x)), x), rule: 'Natural log', why: 'This one comes from integration by parts: x ln x − x.' };
    if (n.name === 'exp') return { F: pow(E, x), rule: 'e to the x', why: 'It’s its own antiderivative.' };
  }
  if (n.t === 'bin' && n.op === '^' && !uses(n.a) && n.b.t === 'var') return n.a.t === 'const' && n.a.name === 'e' ? { F: n, rule: 'e to the x', why: 'It’s its own antiderivative.' } : { F: div(n, fn('ln', n.a)), rule: 'Exponential', why: 'The derivative brings out ln of the base, so divide by it.' };
  return null;
}

/** The insides worth trying as u, biggest first. */
function insides(n: Node): Node[] {
  const out: Node[] = [];
  const go = (m: Node) => {
    if (m.t === 'neg') return go(m.a);
    if (m.t === 'fn') { out.push(m.a, m); go(m.a); return; }
    if (m.t === 'bin') {
      if (m.op === '^') { if (uses(m.b)) out.push(m.b, m); else out.push(m.a); }
      if (m.op === '/') out.push(m.b);
      go(m.a);
      go(m.b);
    }
  };
  go(n);
  const seen = new Set<string>();
  return out.filter((m) => uses(m) && m.t !== 'var' && !seen.has(show(m)) && !!seen.add(show(m))).sort((a, b) => size(b) - size(a));
}
/** Writes u for every copy of an inside. Null when some x is left over. */
function swap(n: Node, u: Node): Node | null {
  const U: Node = { t: 'var', name: 'u' };
  const target = key(u);
  const go = (m: Node): Node => {
    if (uses(m) && key(m) === target) return U;
    if (m.t === 'neg' || m.t === 'fn') return { ...m, a: go(m.a) };
    if (m.t === 'bin') return { ...m, a: go(m.a), b: go(m.b) };
    return m;
  };
  let q = go(n);
  if (uses(q)) {
    // e^(2x) with u = e^x, and x left over when u is a line.
    const l = line(u);
    if (!l) return null;
    q = put(q, div(sub(U, num(l[1])), num(l[0])));
  }
  return put(q, letterU, 'u');
}
const tanless = (n: Node): Node => (n.t === 'fn' ? (n.name === 'tan' ? div(fn('sin', tanless(n.a)), fn('cos', tanless(n.a))) : { ...n, a: tanless(n.a) }) : n.t === 'neg' ? neg(tanless(n.a)) : n.t === 'bin' ? bin(n.op, tanless(n.a), tanless(n.b)) : n);

function go(n0: Node, log: IStep[], depth: number): Node | null {
  if (depth > 7) return null;
  let n = simplify(n0);
  if (!uses(n)) { log.push({ rule: 'Constant', of: n, gives: mul(n, x), why: 'A constant integrates to itself times x.' }); return mul(n, x); }
  if (n.t === 'neg') { const a = go(n.a, log, depth); return a && neg(a); }
  if (n.t === 'bin' && (n.op === '+' || n.op === '-')) { const a = go(n.a, log, depth); const b = a && go(n.b, log, depth); return b && bin(n.op, a!, b); }
  const [c, r] = split(n);
  if (exact(c)?.isOne()) n = r;
  else { const a = go(r, log, depth); return a && mul(c, a); }

  const hit = table(n);
  if (hit) { log.push({ rule: hit.rule, of: n, gives: hit.F, why: hit.why }); return hit.F; }

  // sin² and cos²: the half-angle trick.
  if (n.t === 'bin' && n.op === '^' && n.a.t === 'fn' && (n.a.name === 'sin' || n.a.name === 'cos') && n.b.t === 'num' && n.b.v === 2) {
    const l = line(n.a.a);
    if (l) {
      const two = simplify(mul(num(2), n.a.a));
      const F = bin(n.a.name === 'sin' ? '-' : '+', div(x, num(2)), div(fn('sin', two), mul(num(4), num(l[0]))));
      log.push({ rule: 'Half-angle identity', of: n, gives: F, why: `Write it as (1 ${n.a.name === 'sin' ? '−' : '+'} cos 2x) ÷ 2 first. Then each piece is easy.` });
      return F;
    }
  }

  const early = byParts(n, log);
  if (early) return early;
  // x(x² + 1)³ is quicker with a substitution than multiplied out.
  if (insides(n).some((u) => (polyOf(u)?.length ?? 0) > 2) && /\^\{?[3-9]/.test(show(n))) { const F = bySub(n, log, depth); if (F) return F; }

  // A product or power of plain sums: multiply it out when that makes a polynomial.
  const flat = polyOf(n);
  if (flat && flat.length < 9) {
    const open = simplify(n, true);
    if (show(open) !== show(n) && !(n.t === 'bin' && n.op === '^' && line(n.a))) { log.push({ rule: 'Multiply it out', of: n, gives: open, why: 'There’s no product rule for integrals, so expand first.' }); return go(open, log, depth + 1); }
  }

  const top = n.t === 'bin' && n.op === '/' ? [polyOf(n.a), polyOf(n.b)] : null;
  if (top && top[0] && top[1] && top[0].length >= top[1].length) { const F = fraction(n, log, depth); if (F) return F; }
  const sub1 = bySub(n, log, depth) ?? (show(tanless(n)) !== show(n) ? bySub(simplify(tanless(n)), log, depth) : null);
  if (sub1) return sub1;
  const frac = fraction(n, log, depth);
  if (frac) return frac;
  // Split a fraction over each piece of its top: (x² + 1)/x.
  const open = simplify(n, true);
  if (show(open) !== show(n) && open.t === 'bin' && (open.op === '+' || open.op === '-')) {
    const mine: IStep[] = [];
    const F = go(open, mine, depth + 1);
    if (F) { log.push({ rule: 'Split it up', of: n, gives: open, why: 'Give each piece of the top its own bottom.' }, ...mine); return F; }
  }
  return null;
}

function bySub(n: Node, log: IStep[], depth: number): Node | null {
  const tries = insides(n);
  for (const u of tries) {
    let inner: Node | null;
    let du: Node;
    try {
      du = simplify(derive(u));
      if (!uses(du) && exact(du)?.isZero()) continue;
      inner = swap(simplify(div(n, du)), u);
    } catch { continue; }
    if (!inner) continue;
    const g = simplify(inner);
    // A line inside a product just moves the trouble along, unless it makes a root or a fraction simple.
    if (size(g) > size(n) + 4) continue;
    const mine: IStep[] = [];
    const F = go(g, mine, depth + 1);
    if (!F) continue;
    const back = put(F, u);
    if (!checks(back, n)) continue;
    log.push({ rule: 'Substitute', of: n, gives: back, why: `The inside is ${say(u)}, and its derivative is ${line(u) ? 'just a number' : 'sitting right there'}.`, u: { u, du, inner: g, F: simplify(F) } });
    return back;
  }
  return null;
}

/** Polynomial × (e^ax, sin ax, cos ax), polynomial × ln x, and lone inverse trig: tabular integration by parts. */
function byParts(n: Node, log: IStep[]): Node | null {
  const pieces: Node[] = [];
  const flat = (m: Node) => { if (m.t === 'bin' && m.op === '*') { flat(m.a); flat(m.b); } else pieces.push(m); };
  if (n.t === 'bin' && n.op === '/' && polyOf(n.b)?.length === 2 && polyOf(n.b)![0].isZero()) return null;
  flat(n);
  const polys = pieces.filter((m) => polyOf(m));
  const rest = pieces.filter((m) => !polyOf(m));
  if (rest.length !== 1) return null;
  const g = rest[0];
  const p = polys.length ? polys.reduce((a, b) => mul(a, b)) : ONE;
  const why = 'The product rule run backwards: ∫u dv = uv − ∫v du. ';
  if (g.t === 'fn' && g.name === 'ln' && g.a.t === 'var') {
    const P = shortest(polyInt(p));
    const F = sub(mul(P, g), polyInt(simplify(div(P, x), true)));
    if (!checks(F, n)) return null;
    log.push({ rule: 'Integration by parts', of: n, gives: F, why: `${why}Let u = ln x, because it gets simpler when you differentiate it.` });
    return F;
  }
  if (g.t === 'fn' && (g.name === 'atan' || g.name === 'asin') && g.a.t === 'var' && !polys.length) {
    const F = g.name === 'atan' ? sub(mul(x, g), div(fn('ln', add(pow(x, num(2)), ONE)), num(2))) : add(mul(x, g), fn('sqrt', sub(ONE, pow(x, num(2)))));
    log.push({ rule: 'Integration by parts', of: n, gives: F, why: `${why}Let dv be just dx.` });
    return F;
  }
  const inside = g.t === 'bin' && g.op === '^' && !uses(g.a) ? g.b : g.t === 'fn' && (g.name === 'sin' || g.name === 'cos') ? g.a : null;
  const l = inside && line(inside);
  if (!l || !polys.length) return null;
  const up = (m: Node): Node => {
    if (m.t === 'neg') return neg(up(m.a));
    if (m.t === 'fn') return m.name === 'sin' ? neg(div(fn('cos', inside!), num(l[0]))) : div(fn('sin', inside!), num(l[0]));
    if (m.t === 'bin' && m.op === '/') return div(up(m.a), m.b);
    const b = m as Extract<Node, { t: 'bin' }>;
    const k = b.a.t === 'const' && b.a.name === 'e' ? num(l[0]) : mul(num(l[0]), fn('ln', b.a));
    return div(m, k);
  };
  let [d, i, F, plus]: [Node, Node, Node | null, boolean] = [simplify(p), g, null, true];
  let turns = 0;
  while (turns++ < 9) {
    // The constants pile up in front; keep going until the polynomial runs out.
    i = simplify(upAll(i, up));
    const t = mul(d, i);
    F = F ? (plus ? add(F, t) : sub(F, t)) : t;
    plus = !plus;
    d = simplify(derive(d));
    if (!uses(d) && exact(d)?.isZero()) break;
  }
  if (!F || !checks(F, n)) return null;
  log.push({ rule: 'Integration by parts', of: n, gives: F, why: `${why}Let u = ${say(simplify(p))}, because it shrinks each time you differentiate it.${turns > 2 ? ` It takes ${turns - 1} rounds.` : ''}` });
  return F;
}
/** Integrates c·g, where g is the wave or exponential and c is a number. */
function upAll(m: Node, up: (m: Node) => Node): Node { const [c, r] = split(m); return mul(c, up(r)); }
const polyInt = (n: Node): Node => { const p = polyOf(n)!; let out: Node = num(0); p.forEach((c, k) => { if (!c.isZero()) out = add(out, mul(num(c.div(R(k + 1))), pow(x, num(k + 1)))); }); return simplify(out); };

/** Polynomial over polynomial: divide first if the top is as big, then partial fractions. */
function fraction(n: Node, log: IStep[], depth: number): Node | null {
  if (n.t !== 'bin' || n.op !== '/') return null;
  const [p, q] = [polyOf(n.a), polyOf(n.b)];
  if (!p || !q || q.length < 2) return null;
  const build = (cs: Rational[]) => { let out: Node = num(0); for (let k = cs.length - 1; k >= 0; k--) if (!cs[k].isZero()) out = add(out, mul(num(cs[k]), k ? pow(x, num(k)) : ONE)); return simplify(out); };
  if (p.length >= q.length) {
    const top = [...p];
    const quo: Rational[] = [];
    for (let k = p.length - q.length; k >= 0; k--) { const f = top[k + q.length - 1].div(q[q.length - 1]); quo[k] = f; q.forEach((c, j) => { top[k + j] = top[k + j].sub(c.mul(f)); }); }
    while (top.length > 1 && top[top.length - 1].isZero()) top.pop();
    const gives = top.every((c) => c.isZero()) ? build(quo) : add(build(quo), div(build(top), n.b));
    log.push({ rule: 'Divide first', of: n, gives, why: 'The top is at least as big as the bottom, so do the long division.' });
    return go(gives.t === 'bin' && gives.op === '+' ? gives.a : gives, log, depth + 1) && (gives.t === 'bin' && gives.op === '+' && !top.every((c) => c.isZero()) ? sumOf(gives.a, gives.b, log, depth) : go(gives, [], depth + 1));
  }
  if (q.length === 3) {
    const disc = q[1].mul(q[1]).sub(q[0].mul(q[2]).mul(R(4)));
    const [m, k] = [p[1] ?? Rational.ZERO, p[0]];
    // The part of the top that's the bottom's derivative gives a log; what's left gives an inverse tangent.
    const c = m.div(q[2].mul(R(2)));
    const left = k.sub(c.mul(q[1]));
    const side = simplify(add(mul(num(q[2].mul(R(2))), x), num(q[1])));
    if (disc.sign() < 0) {
      const w = fn('sqrt', num(disc.neg()));
      const F = add(mul(num(c), fn('ln', n.b)), mul(num(left.mul(R(2))), div(fn('atan', simplify(div(side, w))), w)));
      if (!checks(F, n)) return null;
      log.push({ rule: q[1].isZero() && m.isZero() ? 'Inverse tangent' : 'Complete the square', of: n, gives: F, why: q[1].isZero() && m.isZero() ? 'This is the shape 1 over (u² + a²), which gives inverse tangent.' : `The bottom never reaches 0, so it turns into the shape u² + a². That gives an inverse tangent${m.isZero() ? '' : ', plus a log for the part that matches the bottom’s derivative'}.` });
      return F;
    }
    if (disc.isZero() && m.isZero()) {
      const F = neg(div(num(k.mul(R(2))), side));
      if (!checks(F, n)) return null;
      log.push({ rule: 'Perfect square', of: n, gives: F, why: 'The bottom is something squared, so it’s the power rule with the power −2.' });
      return F;
    }
  }
  // Distinct rational roots only: (x − 1)(x + 2)…
  const roots = rationalRoots(q);
  if (roots.length !== q.length - 1 || q.length < 3 || new Set(roots.map(String)).size !== roots.length) return null;
  const lead = q[q.length - 1];
  const val = (cs: Rational[], v: Rational) => cs.reduceRight((s, c) => s.mul(v).add(c), Rational.ZERO);
  let gives: Node | null = null;
  let F: Node | null = null;
  for (const r of roots) {
    const A = val(p, r).div(roots.filter((s) => s !== r).reduce((m, s) => m.mul(r.sub(s)), lead));
    if (A.isZero()) continue;
    const l = simplify(sub(x, num(r)));
    const t = div(num(A), l);
    gives = gives ? add(gives, t) : t;
    const G = mul(num(A), lnAbs(l));
    F = F ? add(F, G) : G;
  }
  if (!F || !gives || !checks(F, n)) return null;
  log.push({ rule: 'Partial fractions', of: n, gives, why: 'The bottom factors, so split it into one simple fraction for each factor.' }, { rule: 'One over a line', of: gives, gives: F, why: 'Each piece integrates to a natural log.' });
  return F;
}
const sumOf = (a: Node, b: Node, log: IStep[], depth: number): Node | null => { const p = go(a, [], depth + 1); const q = p && go(b, log, depth + 1); return q && add(p!, q); };
function rationalRoots(q: Rational[]): Rational[] {
  const l = q.reduce((m, c) => (m * c.d) / g(m, c.d), 1n);
  let cs = q.map((c) => c.mul(R(l)));
  const out: Rational[] = [];
  const val = (v: Rational) => cs.reduceRight((s, c) => s.mul(v).add(c), Rational.ZERO);
  const divs = (v: bigint) => { const a = v < 0n ? -v : v; const o: bigint[] = []; for (let d = 1n; d <= a && d < 2000n; d++) if (a % d === 0n) o.push(d); return o; };
  while (cs.length > 1) {
    let r: Rational | null = cs[0].isZero() ? Rational.ZERO : null;
    if (!r) outer: for (const a of divs(cs[0].n)) for (const b of divs(cs[cs.length - 1].n)) for (const s of [1n, -1n]) { const v = R(s * a, b); if (val(v).isZero()) { r = v; break outer; } }
    if (!r) break;
    out.push(r);
    const next: Rational[] = [];
    let carry = Rational.ZERO;
    for (let k = cs.length - 1; k >= 1; k--) { carry = cs[k].add(carry.mul(r)); next[k - 1] = carry; }
    const m = next.reduce((a, c) => (a * c.d) / g(a, c.d), 1n);
    cs = next.map((c) => c.mul(R(m)));
  }
  return out;
}
const g = (a: bigint, b: bigint): bigint => (b === 0n ? (a < 0n ? -a : a) : g(b, a % b));

/** Whether F′ really is f, tried at a spread of points. */
export function checks(F: Node, f: Node): boolean {
  let d: Node;
  try { d = derive(F); } catch { return false; }
  let seen = 0;
  for (const v of [0.31, 0.77, 1.43, 2.19, 3.61, -0.43, -1.27, -2.71, 5.3, 0.09]) {
    const [a, b] = [at(d, v), at(f, v)];
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (Math.abs(a - b) > 1e-6 * Math.max(1, Math.abs(b))) return false;
    seen++;
  }
  return seen >= 2;
}

/** ∫ f dx (without the C), or null when there's no way UJI knows. */
export function integrate(f: Node): { F: Node; log: IStep[] } | null {
  const log: IStep[] = [];
  let F: Node | null = null;
  try { F = go(f, log, 0); } catch { return null; }
  if (!F) return null;
  let best = F;
  try { best = tidy(F); } catch { /* keep it */ }
  if (!checks(best, f)) { if (!checks(F, f)) return null; best = F; }
  return { F: best, log };
}
/** Never negative, going by its shape: e^x + 1, x² + 4. */
const plus = (n: Node): boolean => (n.t === 'num' && n.v > 0) || n.t === 'const' || alwaysPlus(n) || (n.t === 'bin' && ((n.op === '^' && (plus(n.a) || (exact(n.b)?.isInteger() === true && exact(n.b)!.n % 2n === 0n))) || (n.op !== '-' && n.op !== '^' && plus(n.a) && plus(n.b)))) || (n.t === 'fn' && (n.name === 'sqrt' || n.name === 'exp'));
const unbar = (n: Node): Node => (n.t === 'fn' ? (n.name === 'abs' && plus(n.a) && !(n.a.t === 'bin' && n.a.op === '^' && !plus(n.a.a)) ? n.a : { ...n, a: unbar(n.a) }) : n.t === 'neg' ? neg(unbar(n.a)) : n.t === 'bin' ? bin(n.op, unbar(n.a), unbar(n.b)) : n);
/** Tidied, and without a stray constant (which belongs in C). */
function tidy(F: Node): Node {
  const s = unbar(shortest(F));
  const drop = (m: Node): Node => (m.t === 'bin' && (m.op === '+' || m.op === '-') ? (!uses(m.b) ? drop(m.a) : !uses(m.a) ? (m.op === '-' ? neg(m.b) : drop(m.b)) : { ...m, a: drop(m.a) }) : m);
  return drop(s);
}

/** ∫ from a to b, worked out by adding up very thin slices (Gauss–Legendre on many pieces). NaN when it blows up. */
export function area(f: (v: number) => number, a: number, b: number, pieces = 400): number {
  if (a === b) return 0; // even where f has a hole
  const [n1, n2, w1, w2] = [0.3399810435848563, 0.8611363115940526, 0.6521451548625461, 0.34785484513745385];
  const h = (b - a) / pieces / 2;
  let s = 0;
  for (let k = 0; k < pieces; k++) {
    const m = a + (2 * k + 1) * h;
    s += w1 * (f(m - n1 * h) + f(m + n1 * h)) + w2 * (f(m - n2 * h) + f(m + n2 * h));
  }
  return s * h;
}
export { PI, same };
