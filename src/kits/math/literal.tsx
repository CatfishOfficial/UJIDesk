import { Rational } from '../../math/rational';
import type { Markup } from '../../math/markup';
import { FormulaSyntaxError, parseExpr, type Node } from '../../math/formula/parse';
import { nameMarkup, namePlain } from '../../math/formula/format';
import { askPick, fail, has, khan, pick, stepList, text, type Inputs, type KitDef, type KitOk } from '../kit';
import { Chips, Flip } from '../toys';
import { Face } from '../Face';
import { E, add as plus, at, bin, div, exact, fn, graphText, mul, neg, num, pow, root, uses } from './expr';
import { plain, R } from './geo';

/**
 * Getting one letter of a formula on its own. The other side is kept the way
 * a person would write it ((P − 2l)/2, not −(2l − P)/2), so it has its own
 * small bookkeeping: a sum of terms, each a number times powers of pieces.
 */

interface Term { k: Rational; f: { b: Node; key: string; e: Rational }[] }
type Sum = Term[];
const one = R(1);
const key = (n: Node): string => JSON.stringify(n);
const T = (k: Rational, f: Term['f'] = []): Term => ({ k, f });
const same = (a: Term, b: Term) => a.f.length === b.f.length && a.f.every((p) => b.f.some((q) => q.key === p.key && q.e.equals(p.e)));

const letter = (n: Node) => (n.t === 'var' ? n.name.toLowerCase() : '');
/** `sort` slots a new letter in alphabetically (Prt, not rtP); reading a formula keeps the order it was typed in. */
const timesT = (a: Term, b: Term, sort = false): Term => {
  const f = a.f.map((p) => ({ ...p }));
  for (const q of b.f) {
    const was = f.find((p) => p.key === q.key);
    if (was) was.e = was.e.add(q.e);
    else {
      const j = sort && letter(q.b) ? f.findIndex((p) => letter(p.b) > letter(q.b) && p.e.sign() === q.e.sign()) : -1;
      if (j < 0) f.push({ ...q });
      else f.splice(j, 0, { ...q });
    }
  }
  return T(a.k.mul(b.k), f.filter((p) => !p.e.isZero()));
};
const flipT = (a: Term): Term => T(one.div(a.k), a.f.map((p) => ({ ...p, e: p.e.neg() })));
const addS = (a: Sum, b: Sum, s: 1 | -1 = 1): Sum => {
  const out = a.map((t) => ({ ...t }));
  for (const t of b) { const k = s < 0 ? t.k.neg() : t.k; const was = out.find((o) => same(o, t)); if (was) was.k = was.k.add(k); else out.push({ ...t, k }); }
  return out.filter((t) => !t.k.isZero());
};
const asTerm = (s: Sum): Term => (s.length === 1 ? s[0] : !s.length ? T(R(0)) : (() => { const n = nodeOf(s); return T(one, [{ b: n, key: key(n), e: one }]); })());
const mulS = (a: Sum, b: Sum, sort = false): Sum => (a.length && b.length ? [timesT(asTerm(a), asTerm(b), sort)] : []);
const divS = (a: Sum, b: Sum): Sum => (a.length ? [timesT(asTerm(a), flipT(asTerm(b)))] : []);
/** Multiplied out, for collecting a letter. */
const openS = (a: Sum, b: Sum): Sum => a.reduce((out, p) => b.reduce((o, q) => addS(o, [timesT(p, q, true)]), out), [] as Sum);
function powS(a: Sum, e: Rational): Sum {
  if (e.isOne()) return a;
  const t = asTerm(a);
  const whole = e.isInteger();
  const n = Math.abs(Number(e.n));
  const raised = whole ? [...Array(n)].reduce((k: Rational) => k.mul(e.isNegative() ? one.div(t.k) : t.k), one) : e.n === 1n && t.k.sign() > 0 ? root(t.k, Number(e.d)) : null;
  // A root that comes out even goes right through; otherwise it stays as one root sign.
  if (raised && (whole || t.f.every((p) => p.e.mul(e).isInteger()))) return [T(raised, t.f.map((p) => ({ ...p, e: p.e.mul(e) })))];
  // Whole squares come out in front: √(c²(1 − k)) is c√(1 − k).
  if (e.equals(R(1, 2)) && a.length === 1) {
    const front = t.f.filter((p) => p.e.isInteger() && p.e.n % 2n === 0n);
    const k = root(t.k.abs(), 2);
    const inner = T(k && !k.isOne() ? R(t.k.sign()) : t.k, t.f.filter((p) => !front.includes(p)));
    if (front.length || (k && !k.isOne())) {
      const b = nodeOfTerm(inner);
      const r = fn('sqrt', b);
      return [T(k && !k.isOne() ? k : one, [...front.map((p) => ({ ...p, e: p.e.div(R(2)) })), { b: r, key: key(r), e: one }])];
    }
  }
  const b = nodeOf(a);
  const r = e.equals(R(1, 2)) ? fn('sqrt', b) : e.equals(R(1, 3)) ? fn('cbrt', b) : null;
  return r ? [T(one, [{ b: r, key: key(r), e: one }])] : [T(one, [{ b, key: key(b), e }])];
}

/** Letters first, then brackets and roots. */
const rank = (n: Node) => (n.t === 'const' ? 0 : n.t === 'var' ? 1 : n.t === 'fn' ? 3 : 2);
function nodeOfTerm(t: Term): Node {
  const k = t.k.abs();
  const f = [...t.f].sort((a, b) => rank(a.b) - rank(b.b));
  const build = (fs: Term['f'], c: bigint): Node | null => {
    const parts = [...(c !== 1n ? [num(R(c))] : []), ...fs.map((p) => { const e = p.e.abs(); return e.isOne() ? p.b : pow(p.b, num(e)); })];
    return parts.length ? parts.reduce(mul) : null;
  };
  const [top, bot] = [build(f.filter((p) => p.e.sign() > 0), k.n), build(f.filter((p) => p.e.sign() < 0), k.d)];
  const body = bot ? div(top ?? num(1), bot) : top ?? num(1);
  return t.k.isNegative() ? neg(body) : body;
}
export function nodeOf(s: Sum): Node {
  if (!s.length) return num(0);
  // Lead with a plus when there is one.
  const list = s[0].k.isNegative() ? [...s].sort((a, b) => Number(a.k.isNegative()) - Number(b.k.isNegative())) : s;
  return list.map((t) => ({ minus: t.k.isNegative(), n: nodeOfTerm(T(t.k.abs(), t.f)) })).reduce((acc: Node | null, t) => (acc ? bin(t.minus ? '-' : '+', acc, t.n) : t.minus ? neg(t.n) : t.n), null)!;
}
/** An expression as a sum, keeping brackets shut. */
function sumOf(n: Node, open = false): Sum {
  const c = exact(n);
  if (c) return c.isZero() ? [] : [T(c)];
  switch (n.t) {
    case 'neg': return sumOf(n.a, open).map((t) => T(t.k.neg(), t.f));
    case 'bin': {
      if (n.op === '+' || n.op === '-') return addS(sumOf(n.a, open), sumOf(n.b, open), n.op === '-' ? -1 : 1);
      if (n.op === '*') return open ? openS(sumOf(n.a, open), sumOf(n.b, open)) : mulS(sumOf(n.a), sumOf(n.b));
      if (n.op === '/') { const b = sumOf(n.b, open); if (!b.length) return fail('That divides by 0.', 'eq'); return open ? sumOf(n.a, open).map((t) => timesT(t, flipT(asTerm(b)))) : divS(sumOf(n.a), b); }
      const e = exact(n.b);
      if (e) { const a = sumOf(n.a, open); if (open && e.isInteger() && e.sign() > 0 && a.length > 1 && e.n < 5n) return [...Array(Number(e.n))].reduce((o: Sum) => openS(o, a), [T(one)]); return powS(a, e); }
      const whole = pow(nodeOf(sumOf(n.a)), nodeOf(sumOf(n.b)));
      return [T(one, [{ b: whole, key: key(whole), e: one }])];
    }
    case 'fn': { if (n.name === 'sqrt' || n.name === 'cbrt') return powS(sumOf(n.a), n.name === 'sqrt' ? R(1, 2) : R(1, 3)); const f = fn(n.name, nodeOf(sumOf(n.a))); return [T(one, [{ b: f, key: key(f), e: one }])]; }
    default: return [T(one, [{ b: n, key: key(n), e: one }])];
  }
}

// ─── Writing ───────────────────────────────────────────────────────────

const P = { sum: 1, neg: 1.5, prod: 2, pow: 4, atom: 5 };
/** Like expr.ts's `show`, with subscripts, and dots only where two numbers would run together. */
function w(n: Node): { m: Markup; p: number } {
  const wrap = (v: { m: Markup; p: number }, min: number) => (v.p < min ? `(${v.m})` : v.m);
  if (n.t === 'num') return { m: n.raw, p: P.atom };
  if (n.t === 'const') return { m: n.name, p: P.atom };
  if (n.t === 'var') return { m: nameMarkup(n.name), p: P.atom };
  if (n.t === 'neg') return { m: `-${wrap(w(n.a), P.prod)}`, p: P.neg };
  if (n.t === 'fn') {
    const a = w(n.a).m;
    if (n.name === 'sqrt') return { m: `√{${a}}`, p: P.atom };
    if (n.name === 'cbrt') return { m: `""^3√{${a}}`, p: P.atom };
    if (n.name === 'abs') return { m: `|${a}|`, p: P.atom };
    if (n.name === 'exp') return { m: `e^{${a}}`, p: P.pow };
    return { m: `${({ asin: 'sin^{-1}', acos: 'cos^{-1}', atan: 'tan^{-1}' } as Record<string, string>)[n.name] ?? n.name}(${a})`, p: P.atom };
  }
  const [a, b] = [w(n.a), w(n.b)];
  if (n.op === '^') { const e = exact(n.b); return { m: `${wrap(a, P.atom)}^{${e && !e.isInteger() ? `${e.n}"/"${e.d}` : b.m}}`, p: P.pow }; }
  if (n.op === '/') return { m: `{${a.m}/${b.m}}`, p: P.atom };
  if (n.op === '*') { const r = b.p < P.prod ? `(${b.m})` : b.m; const l = wrap(a, P.prod); return { m: `${l}${/^[\d.{]/.test(r) ? ' · ' : /[a-zθ)}]$/i.test(l) && /^([a-z]{2}|"")/i.test(r) ? ' ' : /\d$/.test(l) && /^""/.test(r) ? ' ' : ''}${r}`, p: P.prod }; }
  return { m: `${a.m} ${n.op} ${n.op === '-' ? wrap(b, P.prod) : b.p === P.neg ? `(${b.m})` : b.m}`, p: P.sum };
}
export const showL = (n: Node): Markup => w(n).m;
const sayS = (s: Sum) => plain(showL(nodeOf(s))).replace(/√\{([^}]+)\}/g, '√$1');

// ─── Reading ───────────────────────────────────────────────────────────

const LETTERS = new Set([...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ']);
/** e to a power with a letter in it is the number e, not a quantity called e. */
const euler = (n: Node): Node => (n.t === 'neg' || n.t === 'fn' ? { ...n, a: euler(n.a) } : n.t === 'bin' ? { ...n, a: n.op === '^' && n.a.t === 'var' && n.a.name === 'e' && !exact(n.b) ? E : euler(n.a), b: euler(n.b) } : n);
interface Eq { l: Node; r: Node; letters: string[] }
export function readEq(src: string): Eq {
  const sides = src.replace(/[−–]/g, '-').replace(/\|([^|]+)\|/g, 'abs($1)').split('=');
  if (sides.length !== 2 || !sides[0].trim() || !sides[1].trim()) return fail('Type a formula with one equals sign, like A = ½h(a + b).', 'eq');
  // Each letter is its own quantity, except names with a subscript and Greek words.
  const [l, r] = sides.map((s) => {
    try {
      return euler(parseExpr(s, LETTERS).node);
    } catch (e) {
      if (e instanceof FormulaSyntaxError) return fail(e.message, 'eq');
      throw e;
    }
  });
  const seen: string[] = [];
  const walk = (n: Node): void => { if (n.t === 'var') { if (!seen.includes(n.name)) seen.push(n.name); } else if (n.t === 'neg' || n.t === 'fn') walk(n.a); else if (n.t === 'bin') { walk(n.a); walk(n.b); } };
  walk(l);
  walk(r);
  return { l, r, letters: seen };
}
const quiet = (src?: string): Eq | null => { try { return src?.includes('=') ? readEq(src) : null; } catch { return null; } };
const count = (n: Node, v: string): number => (n.t === 'var' ? Number(n.name === v) : n.t === 'neg' || n.t === 'fn' ? count(n.a, v) : n.t === 'bin' ? count(n.a, v) + count(n.b, v) : 0);

// ─── Solving ───────────────────────────────────────────────────────────

interface Move { did: string; eq: Markup; note?: string }
interface Found { moves: Move[]; value: Node; other?: Node; note?: string; /** Both answers in one, with ±. */ pm?: Markup }

/** The letter shows up once: undo what's done to it, outermost first. */
function peel(l0: Node, r0: Node, v: string): Found {
  let l: Sum = sumOf(l0);
  let r: Sum = sumOf(r0);
  const moves: Move[] = [];
  const out: Found = { moves, value: num(0) };
  let split = false;
  const say = (did: string, note?: string) => moves.push({ did, eq: `${showL(nodeOf(l))} = ${split ? '±' : ''}${showL(nodeOf(r))}`, note });
  for (let guard = 0; guard < 40; guard++) {
    if (l.length > 1) {
      const mine = l.filter((t) => uses(nodeOfTerm(t), v));
      const rest = l.filter((t) => !mine.includes(t));
      const pos = rest.filter((t) => !t.k.isNegative());
      const minus = rest.filter((t) => t.k.isNegative()).map((t) => T(t.k.neg(), t.f));
      if (split) r = [asTerm(r)];
      if (!split && mine.length === 1 && mine[0].k.isNegative()) {
        // b − c = a: take c over instead of ending up with −c.
        const back = r;
        l = [T(mine[0].k.neg(), mine[0].f)];
        r = addS(rest, back, -1);
        say(`Add ${sayS(l)} to both sides, and subtract ${sayS(back)}`, `So ${plain(nameMarkup(v))} isn’t left with a minus in front.`);
        continue;
      }
      l = mine;
      r = split ? r : addS(r, rest, -1);
      const did = [pos.length ? `Subtract ${sayS(pos)}` : '', minus.length ? `${pos.length ? 'add' : 'Add'} ${sayS(minus)}` : ''].filter(Boolean).join(' and ');
      if (split) {
        const [p, q] = [addS(r, rest, -1), addS(r.map((t) => T(t.k.neg(), t.f)), rest, -1)];
        out.other = nodeOf(q);
        r = p;
        split = false;
        moves.push({ did: `${did} on both sides`, eq: (out.pm = `${showL(nodeOf(l))} = ${showL(nodeOf(addS([], rest, -1)))} ± ${showL(nodeOf(addS(p, rest)))}`) });
        out.note = 'The + and the − each give an answer.';
      } else say(`${did} ${minus.length && !pos.length ? 'to' : pos.length && !minus.length ? 'from' : 'on'} both sides`);
      continue;
    }
    const t = l[0];
    const at0 = t.f.find((p) => uses(p.b, v))!;
    const down = at0.e.isNegative();
    // Only the piece with the letter left, with nothing around it?
    const [up, under]: [Term, Term] = [T(R(t.k.n), t.f.filter((p) => p !== at0 && !p.e.isNegative())), T(R(t.k.d), t.f.filter((p) => p !== at0 && p.e.isNegative()).map((p) => ({ ...p, e: p.e.neg() })))];
    const bare = (x: Term) => x.k.isOne() && !x.f.length;
    if (down) {
      if (r.length > 1 && r.some((q) => q.k.d !== 1n || q.f.some((p) => p.e.isNegative()))) {
        const joined = together(r);
        r = [joined];
        say('Make the other side one fraction', 'Give every term the same bottom.');
      }
      // Bring it up by multiplying, then divide by the other side.
      const piece: Sum = [T(one, [{ ...at0, e: at0.e.neg() }])];
      const top: Sum = [T(t.k, t.f.filter((p) => p !== at0))];
      if (r.length === 1 && bare(T(r[0].k.abs().n === 1n && r[0].k.abs().d === 1n ? one : r[0].k, r[0].f)) === false && up.k.abs().isOne() && !up.f.length && bare(under)) {
        r = [timesT(top[0], flipT(asTerm(r)))];
        l = piece;
        say('Flip both sides over', 'If two things are equal, so are 1 over each of them.');
      } else {
        const back = r;
        l = piece;
        r = divS(top, back);
        moves.push({ did: `Multiply both sides by ${sayS(piece)}`, eq: `${showL(nodeOf(top))} = ${showL(nodeOf(mulS(back, piece, true)))}`, note: 'That brings it up from the bottom.' });
        if (!(back.length === 1 && bare(back[0]))) say(`Divide both sides by ${sayS(back)}`);
      }
      continue;
    }
    if (!bare(under)) { l = [T(R(t.k.n), t.f.filter((p) => !p.e.isNegative()))]; r = mulS(r, [under], true); say(`Multiply both sides by ${sayS([under])}`); continue; }
    if (!bare(up)) {
      const flipSign = up.k.equals(R(-1)) && !up.f.length;
      l = [T(one, [at0])];
      r = flipSign ? r.map((q) => T(q.k.neg(), q.f)) : divS(r, [up]);
      say(flipSign ? 'Change every sign' : `Divide both sides by ${sayS([up])}`);
      continue;
    }
    if (!at0.e.isOne()) {
      const e = at0.e;
      const even = e.isInteger() && e.n % 2n === 0n;
      l = [T(one, [{ ...at0, e: one }])];
      if (r.length > 1 && r.some((q) => q.f.some((p) => p.e.isNegative()))) r = [together(r)];
      r = powS(r, one.div(e));
      if (even) { out.note = `The negative root works too, when ${plain(nameMarkup(v))} is allowed to be negative.`; split = at0.b.t !== 'var'; if (at0.b.t === 'var') out.other = nodeOf(r.map((q) => T(q.k.neg(), q.f))); }
      say(e.equals(R(2)) ? 'Take the square root of both sides' : e.equals(R(3)) ? 'Take the cube root of both sides' : e.equals(R(1, 2)) ? 'Square both sides' : e.isInteger() ? `Take the ${e.n}th root of both sides` : 'Raise both sides to the flipped power');
      continue;
    }
    const b = at0.b;
    if (b.t === 'var') { out.value = nodeOf(r); return out; }
    if (b.t === 'bin' && b.op === '^') {
      // The letter is up in the power.
      const e = b.a.t === 'const' && b.a.name === 'e' || (b.a.t === 'var' && b.a.name === 'e');
      const ln = (n: Node): Sum => sumOf(fn('ln', n));
      l = sumOf(b.b);
      const was = nodeOf(r);
      r = e ? ln(was) : divS(ln(was), ln(b.a));
      say(e ? 'Take ln of both sides' : 'Take ln of both sides and bring the power down', e ? 'ln undoes e.' : 'ln(bᵖ) = p · ln b, then divide by ln b.');
      continue;
    }
    if (b.t === 'fn') {
      const was = nodeOf(r);
      const names = { sin: 'asin', cos: 'acos', tan: 'atan', asin: 'sin', acos: 'cos', atan: 'tan' } as const;
      l = sumOf(b.a);
      if (b.name === 'sqrt' || b.name === 'cbrt') { r = powS(r, R(b.name === 'sqrt' ? 2 : 3)); say(b.name === 'sqrt' ? 'Square both sides' : 'Cube both sides'); }
      else if (b.name === 'ln' || b.name === 'log') { r = sumOf(b.name === 'ln' ? fn('exp', was) : pow(num(10), was)); say(`Raise ${b.name === 'ln' ? 'e' : '10'} to both sides`, `That undoes ${b.name}.`); }
      else if (b.name === 'exp') { r = sumOf(fn('ln', was)); say('Take ln of both sides', 'ln undoes e.'); }
      else if (b.name === 'abs') { split = l.length > 1; if (!split) { out.other = nodeOf(r.map((q) => T(q.k.neg(), q.f))); out.pm = `${showL(b.a)} = ±${r.length > 1 ? `(${showL(was)})` : showL(was)}`; } out.note = 'Bars hide a sign, so there are two answers.'; say('Inside the bars is that, or its negative'); if (out.pm) moves[moves.length - 1].eq = out.pm; }
      else { r = sumOf(fn(names[b.name], was)); say(`Use the inverse of ${b.name.replace(/^a(?=sin|cos|tan)/, 'arc')} on both sides`); }
      continue;
    }
    // A bracket on its own: open it.
    l = sumOf(b);
    if (split) moves[moves.length - 1].eq = `${showL(nodeOf(l))} = ±${showL(nodeOf(r))}`;
  }
  return fail('That one goes too deep for UJI. Try a simpler formula.', 'eq');
}
/** Every term over one bottom. */
function together(s: Sum): Term {
  let k = 1n;
  const bot: Term['f'] = [];
  for (const t of s) {
    k = lcm(k, t.k.d);
    for (const p of t.f) if (p.e.isNegative()) { const e = p.e.neg(); const was = bot.find((q) => q.key === p.key); if (!was) bot.push({ ...p, e }); else if (e.toNumber() > was.e.toNumber()) was.e = e; }
  }
  const D = T(R(k), bot);
  return timesT(asTerm(s.map((t) => timesT(t, D, true))), flipT(D), true);
}
const lcm = (a: bigint, b: bigint) => { let [x, y] = [a, b]; while (y) [x, y] = [y, x % y]; return (a / x) * b; };

/** The letter shows up more than once: clear bottoms, gather it on one side, factor it out. */
function gather(l0: Node, r0: Node, v: string): Found {
  const moves: Move[] = [];
  let [l, r] = [sumOf(l0), sumOf(r0)];
  const say = (did: string, note?: string) => moves.push({ did, eq: `${showL(nodeOf(l))} = ${showL(nodeOf(r))}`, note });
  const inBottom = (s: Sum) => s.flatMap((t) => t.f.filter((p) => p.e.isNegative() && uses(p.b, v)));
  for (let guard = 0; guard < 6; guard++) {
    const p = [...inBottom(l), ...inBottom(r)][0];
    if (!p) break;
    const by: Sum = [T(one, [{ ...p, e: p.e.neg() }])];
    const clear = (s: Sum) => s.reduce((o, t) => addS(o, [timesT(t, by[0], true)]), [] as Sum);
    [l, r] = [clear(l), clear(r)];
    say(`Multiply both sides by ${sayS(by)}`, 'That clears the bottom.');
  }
  const [lo, ro] = [sumOf(nodeOf(l), true), sumOf(nodeOf(r), true)];
  if (showL(nodeOf(lo)) !== showL(nodeOf(l)) || showL(nodeOf(ro)) !== showL(nodeOf(r))) { [l, r] = [lo, ro]; say('Multiply out the brackets'); }
  const kv = key({ t: 'var', name: v });
  const power = (t: Term) => { const p = t.f.find((q) => q.key === kv); if (t.f.some((q) => q.key !== kv && uses(q.b, v)) || (p && (!p.e.isInteger() || p.e.sign() < 0))) return fail(`UJI can’t untangle ${plain(nameMarkup(v))} here: it’s inside something and outside it too.`, 'eq'); return p ? Number(p.e.n) : 0; };
  const all = addS(l, r, -1);
  const deg = Math.max(...all.map(power), 0);
  if (!deg) return fail(`${plain(nameMarkup(v))} cancels out, so this doesn’t say anything about it.`, 'for');
  const part = (k: number): Sum => all.filter((t) => power(t) === k).map((t) => T(t.k, t.f.filter((q) => q.key !== kv)));
  if (deg === 1) {
    const [A, B] = [part(1), part(0)];
    const right = B.map((t) => T(t.k.neg(), t.f));
    // Keep the side with more plus signs positive.
    const flip = A.every((t) => t.k.isNegative()) || (A.some((t) => t.k.isNegative()) && right.every((t) => t.k.isNegative()));
    const s = (x: Sum) => (flip ? x.map((t) => T(t.k.neg(), t.f)) : x);
    const [a, b] = [s(A), s(right)];
    const times = (x: Sum): Sum => x.map((t) => timesT(t, T(one, [{ b: { t: 'var', name: v }, key: kv, e: one }]), true));
    l = times(a); r = b;
    say(`Every ${plain(nameMarkup(v))} on one side, everything else on the other`);
    if (a.length > 1) moves.push({ did: `Take ${plain(nameMarkup(v))} out as a factor`, eq: `${showL(mul({ t: 'var', name: v }, nodeOf(a)))} = ${showL(nodeOf(b))}`, note: 'Now it only shows up once.' });
    const value = nodeOf(divS(b, a));
    if (!(a.length === 1 && a[0].k.isOne() && !a[0].f.length)) moves.push({ did: `Divide both sides by ${sayS(a)}`, eq: `${nameMarkup(v)} = ${showL(value)}` });
    return { moves, value };
  }
  if (deg === 2) {
    let [a, b, c] = [part(2), part(1), part(0)];
    if (a.every((t) => t.k.isNegative())) [a, b, c] = [a, b, c].map((x) => x.map((t) => T(t.k.neg(), t.f)));
    let m = 1n; for (const t of [...a, ...b, ...c]) m = lcm(m, t.k.d);
    if (m > 1n) [a, b, c] = [a, b, c].map((x) => x.map((t) => T(t.k.mul(R(m)), t.f)));
    const X = (x: Sum, k: number) => (x.length ? sumOf(nodeOf(x)).length === 1 ? [timesT(x[0], T(one, [{ b: { t: 'var', name: v }, key: kv, e: R(k) }]))] : [timesT(asTerm(x), T(one, [{ b: { t: 'var', name: v }, key: kv, e: R(k) }]))] : []);
    l = [...X(a, 2), ...X(b, 1), ...c]; r = [];
    say('Everything on one side: it’s a quadratic', `a = ${sayS(a)}, b = ${b.length ? sayS(b) : '0'}, c = ${c.length ? sayS(c) : '0'}.`);
    if (!c.length) { const value = nodeOf(divS(b.map((t) => T(t.k.neg(), t.f)), a)); moves.push({ did: `Factor out ${plain(nameMarkup(v))}`, eq: `${nameMarkup(v)} = 0  "or"  ${nameMarkup(v)} = ${showL(value)}` }); return { moves, value, other: num(0), note: `${plain(nameMarkup(v))} = 0 works too.` }; }
    const disc = addS(powS(b, R(2)), [timesT(timesT(T(R(4)), asTerm(a)), asTerm(c))], -1);
    const rootD = nodeOf(powS(disc, R(1, 2)));
    const two = [timesT(T(R(2)), asTerm(a))];
    const mb = b.length ? nodeOf(b.map((t) => T(t.k.neg(), t.f))) : null;
    const plusMinus = (mb0: Node | null, rt: Node, bottom: Sum) => { const top = `${mb0 ? `${showL(mb0)} ` : ''}± ${showL(rt)}`.replace(/^± /, '±'); return `${nameMarkup(v)} = ${bottom[0].k.isOne() && !bottom[0].f.length ? top : `{${top}/${showL(nodeOf(bottom))}}`}`; };
    // An even b: the 2s cancel all the way through.
    if (b.length && b.every((t) => t.k.isInteger() && t.k.n % 2n === 0n)) {
      const h = b.map((t) => T(t.k.div(R(2)), t.f));
      const mh = nodeOf(h.map((t) => T(t.k.neg(), t.f)));
      const rt = nodeOf(powS(addS(powS(h, R(2)), [timesT(asTerm(a), asTerm(c))], -1), R(1, 2)));
      const lone = asTerm(a).k.isOne() && !asTerm(a).f.length;
      moves.push({ did: 'Use the quadratic formula', eq: plusMinus(mb, rootD, two), note: 'The letters go in where the numbers usually do.' });
      const pm = plusMinus(mh, rt, [asTerm(a)]);
      moves.push({ did: 'Take a 2 out of the root, and cancel the 2s', eq: pm });
      const one2 = (s: '+' | '-') => (lone ? bin(s, mh, rt) : div(bin(s, mh, rt), nodeOf([asTerm(a)])));
      return { moves, value: one2('+'), other: one2('-'), pm, note: 'The + and the − each give an answer. Often only one makes sense.' };
    }
    const both = (s: '+' | '-') => { const top = mb ? bin(s, mb, rootD) : s === '-' ? neg(rootD) : rootD; return two[0].k.isOne() && !two[0].f.length ? top : div(top, nodeOf(two)); };
    const pm = plusMinus(mb, rootD, two);
    moves.push({ did: 'Use the quadratic formula', eq: pm, note: 'The letters go in where the numbers usually do.' });
    return { moves, value: both('+'), other: both('-'), pm, note: 'The + and the − each give an answer. Often only one makes sense.' };
  }
  return fail(`${plain(nameMarkup(v))} is there to the power ${deg}, and there’s no neat way to get it on its own.`, 'eq');
}

/** Puts numbers in for the other letters, to be sure the answer really fits. */
export function fits(e: Eq, v: string, value: Node): boolean {
  let tried = 0;
  // |x| = y − b only holds when y − b isn't negative, so with bars or roots some made-up numbers won't fit.
  const loose = /"(abs|sqrt|asin|acos)"/.test(key(e.l) + key(e.r));
  for (let j = 0; j < 60 && tried < 4; j++) {
    const vals = Object.fromEntries(e.letters.map((q, i) => [q, 0.4 + ((j * 37 + i * 61 + 13) % 97) / (j % 3 === 0 ? 25 : 90)]));
    const fill = (n: Node): Node => (n.t === 'var' ? (n.name === v ? n : ({ t: 'num', v: vals[n.name], raw: String(vals[n.name]) } as Node)) : n.t === 'neg' || n.t === 'fn' ? { ...n, a: fill(n.a) } : n.t === 'bin' ? { ...n, a: fill(n.a), b: fill(n.b) } : n);
    const x = at(fill(value), 0);
    if (!Number.isFinite(x)) continue;
    const [a, b] = [at(fill(e.l), x, v), at(fill(e.r), x, v)];
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    const good = Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));
    if (good) tried++;
    else if (!loose) return false;
  }
  return tried > 0;
}

const nameOf = (raw: string) => { const s = raw.trim(); const m = /^([A-Za-zα-ωΑ-Ω]+?)_?([0-9]+|[₀-₉]+)?$/.exec(s); return m?.[2] ? `${m[1]}_${m[2].replace(/[₀-₉]/g, (c) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c)))}` : ({ theta: 'θ', lambda: 'λ', rho: 'ρ', mu: 'μ', omega: 'ω' } as Record<string, string>)[s] ?? s; };

function solve(i: Inputs): KitOk {
  const e = readEq(text(i, 'eq', 'Type a formula, like A = ½h(a + b).'));
  const v = nameOf(text(i, 'for', 'Which letter do you want on its own?'));
  const say = (n: string) => plain(nameMarkup(n)) && namePlain(n);
  if (!e.letters.length) fail('There are no letters in that.', 'eq');
  if (!e.letters.includes(v)) fail(`There’s no ${namePlain(v)} in that formula. Pick from ${e.letters.map(namePlain).join(', ')}.`, 'for');
  if (e.letters.length === 1) fail('There’s only one letter, so this is an ordinary equation: use Solve for x.', 'eq');
  const [cl, cr] = [count(e.l, v), count(e.r, v)];
  const start: Markup = `${showL(e.l)} = ${showL(e.r)}`;
  if ((e.l.t === 'var' && e.l.name === v && !cr) || (e.r.t === 'var' && e.r.name === v && !cl)) fail(`${namePlain(v)} is already on its own.`, 'for');
  let got = cl + cr === 1 ? peel(cl ? e.l : e.r, cl ? e.r : e.l, v) : gather(e.l, e.r, v);
  if (!fits(e, v, got.value)) {
    if (got.other && fits(e, v, got.other)) got = { ...got, value: got.other, other: got.value };
    else fail('UJI couldn’t rearrange that one reliably. Try writing it a different way.', 'eq');
  }
  const { steps, add } = stepList();
  add('Start with the formula', start, cl + cr > 1 ? `${say(v)} shows up ${cl + cr} times, so gather it first.` : cr ? `${say(v)} is on the right, so swap the sides.` : undefined);
  got.moves.forEach((m, j) => add(m.did, m.eq, m.note, j === 0 ? 'first' : j === got.moves.length - 1 ? 'last' : undefined));
  const name = nameMarkup(v);
  const answer = got.pm ?? `${name} = ${showL(got.value)}`;
  const firstMove = got.moves[0]?.did ?? 'Swap the sides';
  const lastMove = got.moves[got.moves.length - 1]?.did ?? firstMove;
  const opposite = (s: string) => (/^Subtract/.test(s) ? s.replace('Subtract', 'Add').replace('from', 'to') : /^Add/.test(s) ? s.replace('Add', 'Subtract').replace('to both', 'from both') : /^Divide/.test(s) ? s.replace('Divide', 'Multiply') : /^Multiply both/.test(s) ? s.replace('Multiply', 'Divide') : 'Subtract it from both sides');
  const others = ['Square both sides', 'Change every sign', 'Flip both sides over'].filter((o) => o !== firstMove && o !== lastMove);
  const wrong = (() => {
    const alt: Node[] = [neg(got.value), div(num(1), got.value), plus(got.value, num(1))];
    return alt.map((n) => plain(`${name} = ${showL(n)}`)).filter((m) => m !== plain(answer)).slice(0, 2);
  })();
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: answer.length > 30 ? 'lg' : 'xl', steps, label: `${plain(start.replace(/\{1\/2\}/g, '½'))}, for ${namePlain(v)}`,
    caption: got.note,
    // A linked Formula window gets it with the letter alone, ready for numbers.
    sheet: { lines: `${v} = ${graphText(got.value)}`, values: Object.fromEntries(e.letters.filter((q) => q !== v).map((q) => [q, { value: '', unit: '' }])), find: [v] },
    figure: <Flip label="The formula both ways round" width={230} height={104} front={<Face m={start} cap="as given" />} back={<Face m={answer} cap={`for ${namePlain(v)}`} />} />,
    asks: [
      askPick({ id: 'first', teach: cl + cr > 1 ? `${namePlain(v)} shows up more than once. Clear any bottoms and brackets first, then get every ${namePlain(v)} on one side.` : `Work from the outside in. What was done to ${namePlain(v)} **last**? Undo that first, on both sides.`, prompt: 'What’s the first move?', context: start, options: [firstMove, opposite(firstMove), others[0]].filter((o, j, a) => a.indexOf(o) === j), why: 'Whatever you do to one side, do to the other.', after: got.moves[0]?.eq ?? answer }),
      ...(got.moves.length > 1 ? [askPick({ id: 'last', teach: `Keep undoing until ${namePlain(v)} is by itself.`, prompt: 'And the last move?', context: got.moves[got.moves.length - 2].eq, options: [lastMove, opposite(lastMove), others[1] ?? others[0]].filter((o, j, a) => a.indexOf(o) === j), why: `That leaves ${namePlain(v)} on its own.`, after: answer })] : [askPick({ id: 'end', teach: 'Letters move just like numbers do.', prompt: `So what does ${namePlain(v)} equal?`, options: [plain(answer), ...wrong], why: 'Every move was made on both sides.', after: answer })]),
    ],
    guide: { goal: `Get ${namePlain(v)} on its own.`, idea: 'A formula is just an equation where the other letters are numbers you haven’t been told yet. Do exactly what you’d do with numbers: undo whatever is in the way, **on both sides**.', plan: cl + cr > 1 ? ['Clear bottoms and brackets.', `Get every ${namePlain(v)} on one side.`, `Take ${namePlain(v)} out as a factor.`, 'Divide.'] : ['Undo adding and subtracting.', 'Undo multiplying and dividing.', 'Undo powers and roots.'], watch: ['Divide the **whole** other side, not just one piece of it.', 'Different letters can’t be joined: a + b stays a + b.'], check: 'Make up easy numbers for the other letters, work out both versions, and see if they agree.' },
  };
}

const BANK: [string, string][] = [['A = ½h(a + b)', 'b'], ['P = 2l + 2w', 'w'], ['C = 5/9(F − 32)', 'F'], ['V = πr²h', 'r'], ['y = mx + b', 'x'], ['v = u + at', 't'], ['A = P + Prt', 'P'], ['y = (x + 1)/(x − 2)', 'x'], ['1/f = 1/a + 1/b', 'a'], ['E = ½mv²', 'v'], ['T = 2π√(L/g)', 'L'], ['s = ut + ½at²', 'a'], ['ax + b = cx + d', 'x'], ['a² + b² = c²', 'b'], ['F = GMm/r²', 'r'], ['V = 4/3 πr³', 'r'], ['I = V/(R + r)', 'R'], ['A = Pe^(kt)', 't'], ['S = 2πr² + 2πrh', 'h'], ['ax + by = c', 'y'], ['I = Prt', 'r']];
const kit: KitDef = {
  modes: [
    {
      id: 'solve', label: 'Rearrange', title: 'Get any letter on its own',
      fields: [{ kind: 'expr', key: 'eq', label: 'Formula', wants: 'equation', placeholder: 'A = ½h(a + b)', reads: (v) => { const e = quiet(v); return e && `${showL(e.l)} = ${showL(e.r)}`; } }, { kind: 'expr', key: 'for', label: 'Solve for', placeholder: 'b' }],
      live: (i, set) => { const e = quiet(i.eq); return e && e.letters.length > 1 && e.letters.length < 9 ? <Chips label="Solve for" value={has(i, 'for') ? nameOf(i.for) : ''} options={e.letters.map((q) => ({ id: q, label: namePlain(q) }))} onChange={(q) => set({ for: q })} /> : null; },
      solve, examples: BANK.slice(0, 4).map(([eq, f]) => ({ eq, for: f })), make: (r): Inputs => { const [eq, f] = pick(r, BANK); return { eq, for: f }; },
    },
  ],
  khan: [khan('unit', 'Solving equations & inequalities', 'https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:solve-equations-inequalities')],
};
export { BANK };
export default kit;
