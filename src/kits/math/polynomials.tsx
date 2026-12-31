import { Rational } from '../../math/rational';
import { fmtR, fmtRParen, toPlain, type Markup } from '../../math/markup';
import { addPoly, coef, degree, evalPoly, evalPolyExact, fmtPoly, mulPoly, parsePoly, scalePoly, subPoly, trimPoly, lcmDenominators, type Poly } from '../../math/poly';
import { fmtSurd, plainR, sqrtRational, surdValue } from '../../math/surd';
import { askNum, askPick, choiceOf, fail, int, khan, nz, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { MathGrid, Plot } from '../figures';
import { FACTOR } from './factorHigh';
import { SIMPLIFY } from './likeTerms';
import { numericRoots, rounded, splitQuartic } from './roots';

/** Polynomials: open brackets and join like terms, add and subtract, multiply with a box, divide (long or synthetic), and find every root. */

const R = Rational.of;
const plain = (m: Markup) => toPlain(m).replace(/-/g, '−');
const show = (v: string) => (/[a-z]/i.exec(v.replace(/\bor\b/gi, ''))?.[0].toLowerCase() ?? 'x');
function poly(i: Inputs, key: string, what: string): Poly {
  const p = parsePoly(text(i, key, `Type ${what}.`));
  if (!p.ok) return fail(p.error, key);
  if (p.value.isEquation) return fail('Leave out the = here: just the polynomial.', key);
  return trimPoly(p.value.poly);
}
const reads = (v: string) => {
  const p = parsePoly(v);
  return p.ok && !p.value.isEquation ? fmtPoly(p.value.poly, p.value.variable) : null;
};
const term = (c: Rational, k: number, v: string): Markup => {
  const m = c.abs();
  const body = k === 0 ? fmtR(m) : `${m.isOne() ? '' : fmtR(m)}${v}${k === 1 ? '' : `^${k}`}`;
  return c.isNegative() ? `-${body}` : body;
};
const termsOf = (p: Poly) => p.map((c, k) => ({ c, k })).filter((t) => !t.c.isZero()).reverse();
const graphOf = (p: Poly) => `y = ${fmtPoly(p, 'x').replace(/\{(\d+)\/(\d+)\}/g, '($1/$2)')}`;
const NAME = ['a constant', 'linear', 'quadratic', 'cubic', 'quartic', 'quintic'];

// ─── Add and subtract ──────────────────────────────────────────────────

const OP: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_op', label: '', options: [{ id: '+', label: 'Add', title: 'First + second' }, { id: '-', label: 'Subtract', title: 'First − second' }] };
function combine(i: Inputs): KitOk {
  const [p, q] = [poly(i, 'p', 'the first polynomial'), poly(i, 'q', 'the second polynomial')];
  const v = show(`${i.p}${i.q}`);
  const minus = choiceOf(OP, i) === '-';
  const { steps, add } = stepList();
  const Q = minus ? scalePoly(q, R(-1)) : q;
  const label = `(${plain(fmtPoly(p, v))}) ${minus ? '−' : '+'} (${plain(fmtPoly(q, v))})`;
  if (minus) add('Subtracting flips every sign in the second one', `${fmtPoly(p, v)} + (${fmtPoly(Q, v)})`, 'The minus goes to every term in the brackets, not just the first.', 'flip');
  const top = Math.max(p.length, q.length) - 1;
  const shared: number[] = [];
  for (let k = top; k >= 0; k--) {
    const [a, b] = [coef(p, k), coef(Q, k)];
    if (a.isZero() && b.isZero()) continue;
    if (!a.isZero() && !b.isZero()) {
      shared.push(k);
      add(k === 0 ? 'The plain numbers' : `The ${plain(k === 1 ? v : `${v}^${k}`)} terms`, `${fmtR(a)} + ${fmtRParen(b)} = ${fmtR(a.add(b))}`, undefined, 'like');
    }
  }
  const out = addPoly(p, Q);
  const answer = fmtPoly(out, v);
  add('Write it from the highest power down', answer);
  const k0 = shared[0];
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: answer.length > 26 ? 'lg' : 'xl', steps, label,
    details: [{ label: 'Kind', value: `"${NAME[Math.max(0, degree(out))] ?? `degree ${degree(out)}`}"` }],
    graph: v === 'x' ? { text: graphOf(out) } : undefined,
    asks: [
      ...(minus ? [askPick({ id: 'flip', teach: 'The minus sign in front of the brackets belongs to **every** term inside.', prompt: `What does $-(${fmtPoly(q, v)})$ become?`, options: [plain(fmtPoly(Q, v)), plain(fmtPoly(subPoly(q, monomial(coef(q, degree(q)).mul(R(2)), degree(q))), v)), plain(fmtPoly(q, v))], why: 'Every sign flips.', after: fmtPoly(Q, v) })] : []),
      ...(k0 !== undefined ? [askNum({ id: 'like', teach: '**Like terms** have the same letter to the same power. Add the numbers in front; the power stays the same.', prompt: `How many ${k0 === 0 ? 'ones (the plain number)' : plain(k0 === 1 ? v : `${v}^${k0}`)} are there in all?`, context: `${fmtPoly(p, v)}  "and"  ${fmtPoly(Q, v)}`, answer: coef(out, k0).toNumber(), why: `${plainR(coef(p, k0))} + ${plainR(coef(Q, k0))} = ${plainR(coef(out, k0))}.`, after: answer })] : [askPick({ id: 'like', teach: 'Like terms have the same letter to the same power.', prompt: 'Are there any like terms here?', options: ['No, so just write them together', 'Yes'], why: 'Every power is different.', after: answer })]),
    ],
    guide: { goal: `Write ${label} as one polynomial.`, idea: 'Only **like terms** can be joined: the same letter to the same power. x² and x are different sizes of thing, like tens and ones.', plan: ['Subtracting? Flip every sign in the second one.', 'Line up terms with the same power.', 'Add the numbers in front.', 'Write the highest power first.'], watch: ['The power never changes when you add: 2x² + 3x² is 5x², not 5x⁴.'], check: `Put ${v} = 1 in: each polynomial becomes the sum of its numbers. ${plainR(evalPolyExact(p, R(1)))} ${minus ? '−' : '+'} ${plainR(evalPolyExact(q, R(1)))} should be ${plainR(evalPolyExact(out, R(1)))}.` },
  };
}
const monomial = (c: Rational, k: number): Poly => [...Array.from({ length: k }, () => R(0)), c];

// ─── Multiply ──────────────────────────────────────────────────────────

function multiply(i: Inputs): KitOk {
  const [p, q] = [poly(i, 'p', 'the first polynomial'), poly(i, 'q', 'the second polynomial')];
  if (degree(p) + degree(q) > 12) fail('That goes past degree 12, which is a lot of boxes.', 'q');
  const v = show(`${i.p}${i.q}`);
  const { steps, add } = stepList();
  const [ps, qs] = [termsOf(p), termsOf(q)];
  if (!ps.length || !qs.length) fail('Something times 0 is 0. Type two polynomials.', ps.length ? 'q' : 'p');
  const label = `(${plain(fmtPoly(p, v))})(${plain(fmtPoly(q, v))})`;
  const cells = ps.map((a) => qs.map((b) => term(a.c.mul(b.c), a.k + b.k, v)));
  ps.forEach((a, r) => add(`${plain(term(a.c, a.k, v))} times each term`, cells[r].join(',  '), r ? undefined : 'Multiply the numbers and add the powers.', 'cells'));
  const out = mulPoly(p, q);
  const answer = fmtPoly(out, v);
  add('Join the like terms', answer, 'In the box, like terms sit along the diagonals.', 'join');
  const mid = out.length > 2 ? out.length - 2 : 0;
  const square = ps.length === 2 && qs.length === 2 && p.length === q.length && p.every((c, k) => c.equals(q[k]));
  const diff = ps.length === 2 && qs.length === 2 && !square && coef(p, degree(p)).equals(coef(q, degree(q))) && ps[1].k === qs[1].k && ps[1].c.equals(qs[1].c.neg()) && degree(p) === degree(q);
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: answer.length > 26 ? 'lg' : 'xl', steps, label,
    caption: square ? 'A perfect square: the middle term is twice the product of the two parts.' : diff ? 'A difference of squares: the middle terms cancel.' : undefined,
    figure: <MathGrid label="The box method" top={qs.map((t) => term(t.c, t.k, v))} side={ps.map((t) => term(t.c, t.k, v))} cells={cells} tones={ps.map((a) => qs.map((b) => (['accent', 'coral', 'green', 'ink'] as const)[(a.k + b.k) % 4]))} />,
    graph: v === 'x' ? { text: graphOf(out) } : undefined,
    asks: [
      askPick({ id: 'cells', teach: 'Every term in the first bracket multiplies **every** term in the second. A box keeps track, one square each.', prompt: `What goes in the first box: $${term(ps[0].c, ps[0].k, v)}$ times $${term(qs[0].c, qs[0].k, v)}$?`, options: [plain(cells[0][0]), plain(term(ps[0].c.add(qs[0].c), ps[0].k + qs[0].k, v)), plain(term(ps[0].c.mul(qs[0].c), Math.max(ps[0].k, qs[0].k), v))], why: 'Multiply the numbers; add the powers.', after: cells[0][0] }),
      askNum({ id: 'join', teach: 'Now join the like terms. In the box they sit along a diagonal.', prompt: `Altogether, what number is in front of ${mid === 0 ? 'nothing (the plain number)' : plain(mid === 1 ? v : `${v}^${mid}`)}?`, answer: coef(out, mid).toNumber(), why: `So the answer is ${plain(answer)}.`, after: answer }),
    ],
    guide: { goal: `Multiply out ${label}.`, idea: 'Think of the area of a rectangle cut into pieces: the whole area is all the pieces added up. So **every** term on one side has to meet every term on the other. (With two and two, that’s FOIL.)', plan: ['Draw a box with one polynomial on each side.', 'Fill each square: numbers multiply, powers add.', 'Join the like terms along the diagonals.'], watch: ['(x + 3)² is not x² + 9: the middle 6x goes missing.', 'Keep each term’s minus sign with it.'], check: `Put ${v} = 1 in: ${plainR(evalPolyExact(p, R(1)))} × ${plainR(evalPolyExact(q, R(1)))} should be ${plainR(evalPolyExact(out, R(1)))}.` },
  };
}

/** Where the two ends of the graph go: only the first term decides. */
const ends = (minus: boolean, deg: number): string => (deg % 2 ? (minus ? 'left end up, right end down' : 'left end down, right end up') : minus ? 'both ends down' : 'both ends up');

// ─── Divide ────────────────────────────────────────────────────────────

const HOW: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_how', label: 'Method', options: [{ id: 'long', label: 'Long division' }, { id: 'syn', label: 'Synthetic', title: 'Quicker, when you divide by x − a' }] };

export function dividePoly(p: Poly, d: Poly): { q: Poly; r: Poly; rounds: { t: Rational; k: number; take: Poly; left: Poly }[] } {
  let left = trimPoly(p);
  const n = degree(d);
  const lead = coef(d, n);
  let q: Poly = [R(0)];
  const rounds: { t: Rational; k: number; take: Poly; left: Poly }[] = [];
  while (degree(left) >= n) {
    const k = degree(left) - n;
    const t = coef(left, degree(left)).div(lead);
    const take = mulPoly(d, monomial(t, k));
    left = subPoly(left, take);
    q = addPoly(q, monomial(t, k));
    rounds.push({ t, k, take, left });
  }
  return { q, r: left, rounds };
}

function divide(i: Inputs): KitOk {
  const [p, d] = [poly(i, 'p', 'the polynomial to divide'), poly(i, 'd', 'what to divide by')];
  const v = show(`${i.p}${i.d}`);
  if (degree(d) < 0) fail('Dividing by 0 doesn’t work.', 'd');
  if (degree(d) === 0) fail('That’s just a number: divide each term by it. Try something like x − 2.', 'd');
  if (degree(p) < degree(d)) fail('The top has a smaller power than the bottom, so there’s nothing to divide: it’s already a remainder.', 'p');
  const syn = choiceOf(HOW, i) === 'syn';
  const label = `(${plain(fmtPoly(p, v))}) ÷ (${plain(fmtPoly(d, v))})`;
  const { steps, add } = stepList();
  const { q, r, rounds } = dividePoly(p, d);
  let figure: KitOk['figure'];
  const missing = p.slice(0, degree(p)).some((c) => c.isZero());
  if (missing) add('Leave a 0 for each missing power', termsWithZeros(p, v), 'Every power needs its own column.');
  if (syn) {
    if (degree(d) !== 1) fail(`Synthetic division only works for ${v} plus or minus a number. Use long division for this one.`, 'd');
    const a = coef(d, 0).neg().div(coef(d, 1));
    const lead = coef(d, 1);
    const cs = [...p].slice(0, degree(p) + 1).reverse();
    const bottom: Rational[] = [];
    const mid: (Rational | null)[] = [];
    cs.forEach((c, k) => {
      const m = k ? bottom[k - 1].mul(a) : null;
      mid.push(m);
      bottom.push(m ? c.add(m) : c);
    });
    add('Write the number that makes the bottom 0', `${fmtPoly(d, v)} = 0  "when"  ${v} = ${fmtR(a)}`, 'That number goes in the corner.', 'corner');
    add('Bring down the first number', fmtR(bottom[0]));
    cs.slice(1).forEach((c, k) => add(`Times ${plainR(a)}, then add`, `${fmtR(bottom[k])} · ${fmtRParen(a)} = ${fmtR(mid[k + 1]!)},   ${fmtR(c)} + ${fmtRParen(mid[k + 1]!)} = ${fmtR(bottom[k + 1])}`, undefined, 'round'));
    if (!lead.isOne()) add(`Divide the quotient by ${plainR(lead)}`, fmtPoly(q, v), `Because the bottom was ${plain(fmtPoly(d, v))}, not ${v} ${a.isNegative() ? '+' : '−'} ${plainR(a.abs())}.`);
    figure = <MathGrid label="Synthetic division" corner={fmtR(a)} top={cs.map(fmtR)} side={['', '']} cells={[mid.map((m) => (m ? fmtR(m) : '')), bottom.map(fmtR)]} tones={[cs.map(() => undefined), bottom.map((_, k) => (k === bottom.length - 1 ? 'coral' : 'accent'))]} />;
  } else {
    rounds.forEach((s, k) => {
      const t = term(s.t, s.k, v);
      add(`${k ? 'Again: ' : ''}${plain(term(coef(k ? rounds[k - 1].left : p, s.k + degree(d)), s.k + degree(d), v))} ÷ ${plain(term(coef(d, degree(d)), degree(d), v))}`, t, k ? undefined : 'Only the first terms matter for this bit.', 'first');
      add('Multiply back and subtract', `${fmtPoly(k ? rounds[k - 1].left : p, v)} - (${fmtPoly(s.take, v)}) = ${fmtPoly(s.left, v)}`, undefined, 'round');
    });
  }
  const zero = degree(r) < 0;
  const answer = zero ? fmtPoly(q, v) : `${fmtPoly(q, v)} ${coef(r, degree(r)).isNegative() && degree(r) === 0 ? '-' : '+'} {${fmtPoly(degree(r) === 0 && r[0].isNegative() ? scalePoly(r, R(-1)) : r, v)}/${fmtPoly(d, v)}}`;
  add(zero ? 'Nothing is left over: it divides evenly' : 'Stop when what’s left is smaller than the bottom', answer, zero ? `So ${plain(fmtPoly(d, v))} is a factor.` : `The remainder ${plain(fmtPoly(r, v))} goes over ${plain(fmtPoly(d, v))}.`, 'rem');
  const a = coef(d, 0).neg().div(coef(d, 1).isZero() ? R(1) : coef(d, 1));
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: answer.length > 24 ? 'lg' : 'xl', steps, label, figure,
    details: [{ label: 'Quotient', value: fmtPoly(q, v) }, { label: 'Remainder', value: fmtPoly(r, v) }],
    asks: [
      askPick({ id: 'first', teach: 'Just like dividing numbers: look at the **first** terms only, then multiply back and subtract.', prompt: `What’s $${term(coef(p, degree(p)), degree(p), v)}$ divided by $${term(coef(d, degree(d)), degree(d), v)}$?`, options: [plain(term(rounds[0].t, rounds[0].k, v)), plain(term(rounds[0].t, rounds[0].k + degree(d) * 2, v)), plain(term(rounds[0].t.add(R(1)), rounds[0].k, v))], why: 'Divide the numbers, subtract the powers.', after: term(rounds[0].t, rounds[0].k, v) }),
      ...(rounds.length > 1 ? [askPick({ id: 'round', teach: 'Multiply that by the whole bottom and subtract. Then do it all again with what’s left.', prompt: 'What’s left after the first round?', options: [plain(fmtPoly(rounds[0].left, v)), plain(fmtPoly(addPoly(p, rounds[0].take), v)), plain(fmtPoly(rounds[0].take, v))], why: 'Subtracting always wipes out the first term.', after: fmtPoly(rounds[0].left, v) })] : []),
      ...(degree(d) === 1 ? [askNum({ id: 'rem', teach: `A shortcut, the **remainder theorem**: dividing by ${plain(fmtPoly(d, v))} leaves whatever you get by putting ${v} = ${plainR(a)} in.`, prompt: 'What’s the remainder?', answer: coef(r, 0).toNumber(), why: zero ? 'Nothing left over, so it’s a factor.' : `Putting ${v} = ${plainR(a)} into the polynomial gives ${plainR(coef(r, 0))}.`, after: answer })] : []),
    ],
    guide: { goal: `Divide ${plain(fmtPoly(p, v))} by ${plain(fmtPoly(d, v))}.`, idea: syn ? 'Synthetic division is long division with the letters left out: bring down, multiply, add, repeat. It only works for dividing by **x minus a number**.' : 'It’s the long division you know, with powers of x in place of hundreds, tens and ones. Divide the first terms, multiply back, subtract, bring down, repeat.', plan: syn ? ['Put the number that makes the bottom 0 in the corner.', 'Bring down the first number.', 'Multiply by the corner, add to the next column, repeat.', 'The last number is the remainder.'] : ['Divide the first term by the first term.', 'Multiply that by the whole bottom.', 'Subtract, and bring down.', 'Repeat until what’s left is smaller than the bottom.'], watch: ['Put a 0 in for any missing power.', syn ? 'For x + 3, the corner number is −3.' : 'Subtracting flips every sign.'], check: 'Multiply the quotient by the bottom and add the remainder: you should get the original back.' },
  };
}
const termsWithZeros = (p: Poly, v: string): Markup => {
  let out = '';
  for (let k = degree(p); k >= 0; k--) {
    const c = coef(p, k);
    const m = k === 0 ? fmtR(c.abs()) : `${fmtR(c.abs()) === '1' ? '' : fmtR(c.abs())}${v}${k > 1 ? `^${k}` : ''}`;
    out += out ? ` ${c.isNegative() ? '-' : '+'} ${m}` : c.isNegative() ? `-${m}` : m;
  }
  return out;
};

// ─── All the roots ─────────────────────────────────────────────────────

const divisors = (n: bigint): bigint[] => {
  const a = n < 0n ? -n : n;
  const out: bigint[] = [];
  for (let d = 1n; d * d <= a && d < 20000n; d++) if (a % d === 0n) out.push(d, ...(d * d === a ? [] : [a / d]));
  return out.sort((x, y) => Number(x - y));
};

function roots(i: Inputs): KitOk {
  const src = text(i, 'f', 'Type a polynomial, like x³ − 4x² + x + 6.');
  const read = parsePoly(src);
  if (!read.ok) return fail(read.error, 'f');
  const p0 = trimPoly(read.value.poly);
  const v = read.value.variable;
  const deg = degree(p0);
  if (deg < 1) fail('There’s no letter there to find roots of.', 'f');
  const { steps, add } = stepList();
  const label = `Roots of ${plain(fmtPoly(p0, v))}`;
  const L = lcmDenominators(p0);
  let p = scalePoly(p0, R(L));
  if (read.value.isEquation && degree(read.value.right) >= 0) add('Move everything to one side', `${fmtPoly(p0, v)} = 0`);
  if (L !== 1n) add(`Multiply by ${L} to clear the fractions`, `${fmtPoly(p, v)} = 0`);
  const found: { m: Markup; v: number; times: number; r?: Rational }[] = [];
  const got = (r: Rational) => {
    const was = found.find((f) => f.r?.equals(r));
    if (was) was.times++;
    else found.push({ m: fmtR(r), v: r.toNumber(), times: 1, r });
  };
  let zeros = 0;
  while (coef(p, 0).isZero() && degree(p) > 0) {
    p = trimPoly(p.slice(1));
    got(R(0));
    zeros++;
  }
  if (zeros) add(`Take out ${zeros > 1 ? plain(`${v}^${zeros}`) : v}`, `${zeros > 1 ? `${v}^${zeros}` : v}(${fmtPoly(p, v)}) = 0`, `So ${v} = 0 is a root${zeros > 1 ? ` ${zeros} times` : ''}.`);
  let firstTest: Rational | null = null;
  let list = '';
  if (degree(p) > 2) {
    const [c0, cn] = [coef(p, 0).n, coef(p, degree(p)).n];
    const cands: Rational[] = [];
    for (const a of divisors(c0)) for (const b of divisors(cn)) for (const s of [1, -1]) {
      const c = R(BigInt(s) * a, b);
      if (!cands.some((d) => d.equals(c))) cands.push(c);
    }
    cands.sort((a, b) => Math.abs(a.toNumber()) - Math.abs(b.toNumber()) || b.toNumber() - a.toNumber());
    list = `±${[...new Set(cands.map((c) => plainR(c.abs())))].slice(0, 14).join(', ±')}${cands.length > 28 ? '…' : ''}`;
    add('List the numbers worth trying', `"${list}"`, `Rational root theorem: a factor of ${plainR(coef(p, 0))} over a factor of ${plainR(coef(p, degree(p)))}.`, 'list');
    for (const c of cands) {
      while (degree(p) > 2 && evalPolyExact(p, c).isZero()) {
        firstTest ??= c;
        got(c);
        const q = dividePoly(p, [c.neg(), R(1)]).q;
        add(`${v} = ${plainR(c)} works, so divide by ${plain(fmtPoly([c.neg(), R(1)], v))}`, `${fmtPoly(p, v)} = (${fmtPoly([c.neg(), R(1)], v)})(${fmtPoly(q, v)})`, 'Dividing it out leaves a smaller polynomial to finish.', 'divide');
        p = q;
      }
      if (degree(p) <= 2) break;
    }
  }
  const complex: Markup[] = [];
  let approx = false;
  const quad = (q: Poly, title: string) => {
    const [c, b, a] = [coef(q, 0), coef(q, 1), coef(q, 2)];
    const disc = b.mul(b).sub(a.mul(c).mul(R(4)));
    const two = a.mul(R(2));
    const mid = b.neg().div(two);
    add(title, `b^2 - 4ac = ${fmtR(disc)}`, disc.isNegative() ? 'Negative, so its two roots are complex.' : 'Use the quadratic formula (or factor it).', 'quad');
    const s = sqrtRational(disc.abs());
    const w = { c: s.c.div(two).abs(), r: s.r };
    if (disc.isNegative()) {
      const im = w.r === 1n ? (w.c.isOne() ? 'i' : `${fmtR(w.c)}i`) : `${fmtSurd(w)} i`;
      complex.push(mid.isZero() ? im : `${fmtR(mid)} + ${im}`, mid.isZero() ? `-${im}` : `${fmtR(mid)} - ${im}`);
    } else if (s.r === 1n) {
      got(mid.sub(w.c));
      got(mid.add(w.c));
    } else for (const sign of [-1, 1] as const) {
      const at = mid.toNumber() + sign * surdValue(w);
      const was = found.find((f) => Math.abs(f.v - at) < 1e-12);
      if (was) was.times++;
      else found.push({ m: mid.isZero() ? `${sign < 0 ? '-' : ''}${fmtSurd(w)}` : `${fmtR(mid)} ${sign < 0 ? '-' : '+'} ${fmtSurd(w)}`, v: at, times: 1 });
    }
  };
  const halves = degree(p) === 4 ? splitQuartic(p) : null;
  if (degree(p) === 2) quad(p, 'The rest is a quadratic');
  else if (halves) {
    const even = coef(p, 1).isZero() && coef(p, 3).isZero() && halves.every((h) => coef(h, 1).isZero());
    add(even ? `Only even powers, so treat ${plain(`${v}^2`)} as one letter` : 'It splits into two quadratics', `${fmtPoly(p, v)} = (${fmtPoly(halves[0], v)})(${fmtPoly(halves[1], v)})`, even ? 'It factors like an ordinary quadratic.' : 'Multiply them back out to check.', 'divide');
    halves.forEach((h, j) => quad(h, j ? 'And the second one' : 'Solve the first one'));
  } else if (degree(p) === 1) got(coef(p, 0).neg().div(coef(p, 1)));
  else if (degree(p) > 2) {
    const rs = numericRoots(p);
    approx = true;
    rs.forEach((x) => found.push({ m: rounded(x.v), v: x.v, times: x.times }));
    const left = degree(p) - rs.reduce((s, x) => s + x.times, 0);
    add('No tidy roots are left, so find the crossings by zooming in', rs.length ? rs.map((x) => `${v} ≈ ${rounded(x.v)}`).join(',  ') : '"no more real roots"', left ? `The other ${left} are complex.` : 'That’s all of them.');
  }
  found.sort((a, b) => a.v - b.v);
  const parts = [...found.map((f) => `${v} ${approx && !f.r ? '≈' : '='} ${f.m}${f.times > 1 ? ` "(${f.times} times)"` : ''}`), ...complex.map((m) => `${v} = ${m}`)];
  const answer = parts.length ? parts.join(',  ') : '"No real roots"';
  const lead = coef(p0, deg);
  const tidy = !approx && !complex.length && found.every((f) => f.r);
  const factored = tidy ? `${lead.isOne() ? '' : lead.equals(R(-1)) ? '-' : fmtR(lead)}${found.map((f) => `${f.r!.isZero() ? v : `(${fmtPoly([f.r!.neg(), R(1)], v)})`}${f.times > 1 ? `^${f.times}` : ''}`).join('')}` : null;
  if (factored && found.length > 1) add('Factored', factored);
  const span = Math.max(2, (found[found.length - 1]?.v ?? 1) - (found[0]?.v ?? -1));
  const mid = found.length ? (found[0].v + found[found.length - 1].v) / 2 : 0;
  const bounce = found.find((f) => f.times % 2 === 0);
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label,
    caption: `Degree ${deg}, so ${deg} root${deg > 1 ? 's' : ''} counting repeats and complex ones.${bounce ? ` At ${v} = ${plain(bounce.m)} the curve touches the axis and turns back, because that root repeats an even number of times.` : ''}`,
    details: [...(factored ? [{ label: 'Factored form', value: factored }] : []), { label: 'End behavior', value: `"${ends(lead.isNegative(), deg)}"` }],
    graph: { text: graphOf(p0), points: found.map((f) => [f.v, 0] as [number, number]) },
    figure: <Plot label="The polynomial and its roots" x={[mid - span * 0.85, mid + span * 0.85]} curves={[{ f: (x) => evalPoly(p0, x) }]} points={found.map((f) => ({ x: f.v, y: 0, label: plain(f.m) }))} h={180} />,
    asks: [
      ...(firstTest ? [askPick({ id: 'list', teach: 'You don’t have to guess wildly. The **rational root theorem** says any tidy root is a factor of the last number over a factor of the first.', prompt: 'Which of these could be a root?', options: [plainR(firstTest), String((coef(p0, 0).isZero() ? 7 : Number(coef(scalePoly(p0, R(L)), 0).n < 0n ? -coef(scalePoly(p0, R(L)), 0).n : coef(scalePoly(p0, R(L)), 0).n)) * 2 + 1)], why: `Put ${v} = ${plainR(firstTest)} in and it comes out 0.`, after: `"try ${list}"` })] : []),
      askNum({ id: 'count', teach: 'A polynomial of degree n always has n roots, once you count repeats and complex ones.', prompt: 'How many roots is that here?', answer: deg, why: `The highest power is ${deg}.`, after: `"degree " ${deg}` }),
      ...(found.length ? [askNum({ id: 'big', teach: firstTest ? 'Divide out each root you find, and finish with the quadratic formula.' : 'Factor it or use the quadratic formula.', prompt: 'What’s the largest real root?', label: v, answer: found[found.length - 1].v, why: `The real roots are ${found.map((f) => plain(f.m)).join(', ')}.`, after: answer })] : [askPick({ id: 'quad', teach: 'Check b² − 4ac of the quadratic part.', prompt: 'It’s negative. What does that mean?', options: ['No real roots, two complex ones', 'One repeated root'], why: 'A negative can’t have a real square root.', after: answer })]),
    ],
    guide: { goal: `Find every ${v} where ${plain(fmtPoly(p0, v))} is 0.`, idea: 'Find one tidy root, **divide it out**, and the problem gets a size smaller. Keep going until only a quadratic is left, which the quadratic formula always finishes.', plan: ['List factors of the last number over factors of the first.', 'Try them until one gives 0.', 'Divide by (x − that root).', 'Repeat, then solve the quadratic that’s left.'], vocab: [{ term: 'root (or zero)', meaning: 'a number that makes the polynomial 0: where the graph meets the x-axis' }, { term: 'multiplicity', meaning: 'how many times a root repeats' }], watch: ['A root of 2 means the factor is (x − 2), not (x + 2).', 'Complex roots come in pairs: a + bi and a − bi.'], check: 'Put a root back in: it should come out exactly 0. Or look where the graph crosses.' },
  };
}

const s = (k: number, t = '') => (k === 0 ? '' : k < 0 ? ` − ${k === -1 && t ? '' : -k}${t}` : ` + ${k === 1 && t ? '' : k}${t}`);
const first = (k: number, t: string) => `${k === 1 ? '' : k === -1 ? '−' : String(k).replace('-', '−')}${t}`;
const P1: KitField = { kind: 'expr', key: 'p', label: 'First', wants: 'function', placeholder: '3x² − 2x + 5', reads };
const kit: KitDef = {
  modes: [
    { id: 'combine', label: 'Add', title: 'Join like terms', fields: [OP, P1, { kind: 'expr', key: 'q', label: 'Second', wants: 'function', placeholder: 'x² + 4x − 7', reads }], solve: combine, examples: [{ c_op: '+', p: '3x² − 2x + 5', q: 'x² + 4x − 7' }, { c_op: '-', p: '5x³ + 2x − 1', q: '2x³ − x² + 6x − 4' }], make: (r, cur) => ({ c_op: cur.c_op ?? '+', p: `${first(nz(r, -6, 6), 'x²')}${s(nz(r, -8, 8), 'x')}${s(nz(r, -9, 9))}`, q: `${first(nz(r, -6, 6), 'x²')}${s(nz(r, -8, 8), 'x')}${s(nz(r, -9, 9))}` }) },
    { id: 'multiply', label: 'Multiply', title: 'The box method (and FOIL)', fields: [P1, { kind: 'expr', key: 'q', label: 'Second', wants: 'function', placeholder: '2x + 1', reads }], solve: multiply, examples: [{ p: 'x + 3', q: 'x − 5' }, { p: '2x − 1', q: 'x² + 4x − 3' }, { p: 'x + 4', q: 'x + 4' }], make: (r, cur) => ({ p: `${first(nz(r, -3, 4), 'x')}${s(nz(r, -9, 9))}`, q: /²|\^2/.test(cur.q ?? '') ? `x²${s(nz(r, -5, 5), 'x')}${s(nz(r, -6, 6))}` : `${first(nz(r, -3, 4), 'x')}${s(nz(r, -9, 9))}` }) },
    { id: 'divide', label: 'Divide', title: 'Long or synthetic division', fields: [HOW, { kind: 'expr', key: 'p', label: 'Divide this', wants: 'function', placeholder: 'x³ − 4x² + x + 6', reads }, { kind: 'expr', key: 'd', label: 'By this', wants: 'function', placeholder: 'x − 2', reads }], solve: divide, examples: [{ c_how: 'long', p: 'x³ − 4x² + x + 6', d: 'x − 2' }, { c_how: 'syn', p: '2x³ + 3x² − 8', d: 'x + 3' }, { c_how: 'long', p: '6x³ + x² − 7x + 4', d: '2x² − x + 1' }], make: (r, cur) => { const a = nz(r, -5, 5); const [b, c, d] = [nz(r, -6, 6), nz(r, -6, 6), int(r, 0, 9)]; return { c_how: cur.c_how ?? 'long', p: `x³${s(b - a, 'x²')}${s(c - a * b, 'x')}${s(d - a * c)}`, d: `x${s(-a)}` }; } },
    SIMPLIFY,
    FACTOR,
    { id: 'roots', label: 'Roots', title: 'Every root, by the rational root theorem', fields: [{ kind: 'expr', key: 'f', label: 'Polynomial (or equation)', wants: 'function', placeholder: 'x³ − 4x² + x + 6', hint: 'Finds every x that makes it 0.', reads: (v) => { const p = parsePoly(v); return p.ok ? (p.value.isEquation ? `${fmtPoly(p.value.left, p.value.variable)} = ${fmtPoly(p.value.right, p.value.variable)}` : `${fmtPoly(p.value.poly, p.value.variable)} = 0`) : null; } }], solve: roots, examples: [{ f: 'x³ − 4x² + x + 6' }, { f: '2x³ + 3x² − 8x + 3 = 0' }, { f: 'x⁴ − 5x² + 4' }, { f: 'x³ − 2x² + 4x − 8' }], make: (r) => { const [a, b, c] = [nz(r, -5, 5), nz(r, -5, 5), nz(r, -4, 4)]; return { f: `x³${s(-(a + b + c), 'x²')}${s(a * b + b * c + a * c, 'x')}${s(-a * b * c)}` }; } },
  ],
  khan: [khan('unit', 'Polynomial arithmetic', 'https://www.khanacademy.org/math/algebra2/x2ec2f6f830c9fb89:poly-arithmetic'), khan('unit', 'Polynomial division', 'https://www.khanacademy.org/math/algebra2/x2ec2f6f830c9fb89:poly-div')],
};
export default kit;
