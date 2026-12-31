import { toPlain, type Markup } from '../../math/markup';
import { coef, degree, evalPoly, evalPolyExact, fmtPoly, gcdBig, lcmDenominators, mulPoly, parsePoly, polyEquals, trimPoly, type Poly } from '../../math/poly';
import { Rational } from '../../math/rational';
import { askNum, askPick, fail, int, nz, pick, stepList, text, type Inputs, type KitMode, type KitOk, type Rng } from '../kit';
import { factorLetters } from './factorLetters';
import { line, readParts } from './like';
import { splitQuartic } from './roots';

/** Factoring anything past a quadratic: cubes, grouping, quadratics in disguise, and tidy roots to divide out. */

const R = Rational.of;
const plain = (m: Markup) => toPlain(m).replace(/-/g, '−');
const abs = (n: bigint) => (n < 0n ? -n : n);
/** The whole k-th root, if there is one. */
function wholeRoot(n: bigint, k: number): bigint | null {
  const r = BigInt(Math.round(Math.pow(Number(abs(n)), 1 / k)));
  return r ** BigInt(k) === abs(n) ? r : null;
}
const mono = (c: bigint, k: number): Poly => [...Array.from({ length: k }, () => R(0)), R(c)];
const divisors = (n: bigint) => { const m = Number(abs(n)); const out: number[] = []; for (let d = 1; d * d <= m && d < 40000; d++) if (m % d === 0) { out.push(d); if (d * d !== m) out.push(m / d); } return out.sort((a, b) => a - b); };
/** Whole-number coefficients with nothing left to take out, and a positive front. */
function primitive(p: Poly): { q: Poly; k: Rational } {
  const L = lcmDenominators(p);
  const whole = p.map((c) => c.mul(R(L)));
  let g = whole.reduce((a, c) => gcdBig(a, abs(c.n)), 0n) || 1n;
  if (coef(whole, degree(whole)).isNegative()) g = -g;
  return { q: whole.map((c) => c.div(R(g))), k: R(g, L) };
}
/** p ÷ (ax − b), when it goes in evenly. */
function without(p: Poly, a: bigint, b: bigint): Poly {
  const out: Poly = [];
  let carry = R(0);
  for (let k = degree(p); k >= 1; k--) { carry = coef(p, k).add(carry.mul(R(b))).div(R(a)); out[k - 1] = carry; }
  return out;
}

interface Way { name: string; parts: Poly[]; line?: Markup; why: string; hint: string }
const WAYS = ['Difference of squares', 'Difference of cubes', 'Sum of cubes', 'Group in pairs', 'Try the tidy roots'];

/** The first way that breaks p up, or null when nothing with whole numbers does. */
function breakUp(p: Poly, v: string): Way | null {
  const deg = degree(p);
  const show = (q: Poly) => fmtPoly(q, v);
  const used = p.map((c, k) => ({ c: c.n, k })).filter((t) => t.c !== 0n);
  if (deg < 2) return null;
  if (used.length === 2 && used[0].k === 0) {
    const [low, top] = used;
    const [a2, c2] = [wholeRoot(top.c, 2), wholeRoot(low.c, 2)];
    if (low.c < 0n && deg % 2 === 0 && a2 && c2) {
      const [A, B] = [mono(a2, deg / 2), mono(c2, 0)];
      return { name: 'Difference of squares', parts: [[R(-c2), ...A.slice(1)], [R(c2), ...A.slice(1)]], line: `(${show(A)})^2 - ${show(B)}^2`, why: 'a² − b² = (a − b)(a + b).', hint: 'Both parts are perfect squares, with a minus between them.' };
    }
    const [a3, c3] = [wholeRoot(top.c, 3), wholeRoot(low.c, 3)];
    if (deg % 3 === 0 && a3 && c3) {
      const minus = low.c < 0n;
      const A = mono(a3, deg / 3);
      const small: Poly = [R(minus ? -c3 : c3), ...A.slice(1)];
      const big: Poly = Array.from({ length: 2 * (deg / 3) + 1 }, (_, k) => (k === 0 ? R(c3 * c3) : k === deg / 3 ? R(minus ? a3 * c3 : -a3 * c3) : k === 2 * (deg / 3) ? R(a3 * a3) : R(0)));
      return { name: minus ? 'Difference of cubes' : 'Sum of cubes', parts: [small, big], line: `(${show(A)})^3 ${minus ? '-' : '+'} ${c3}^3`, why: minus ? 'a³ − b³ = (a − b)(a² + ab + b²). The first sign is the same, the next is opposite, the last is always plus.' : 'a³ + b³ = (a + b)(a² − ab + b²). The first sign is the same, the next is opposite, the last is always plus.', hint: 'Both parts are perfect cubes.' };
    }
  }
  if (deg === 2) {
    const [c, b, a] = [p[0].n, coef(p, 1).n, p[2].n];
    const s = b * b - 4n * a * c;
    const r = s >= 0n ? wholeRoot(s, 2) : null;
    if (r === null) return null;
    const one = primitive([R(b - r), R(2n * a)]).q;
    const two = primitive([R(b + r), R(2n * a)]).q;
    const same = polyEquals(one, two);
    return { name: same ? 'Perfect square' : 'Factor the quadratic', parts: [one, two], why: same ? `Half of ${b} squared gives the last number, so it’s the same bracket twice.`.replace('-', '−') : a === 1n ? `Two numbers that multiply to ${c} and add to ${b}.`.replace(/-/g, '−') : `Two numbers that multiply to ${a * c} and add to ${b} split the middle.`.replace(/-/g, '−'), hint: 'It’s an ordinary quadratic.' };
  }
  // ax²ᵏ + bxᵏ + c: a quadratic with xᵏ where x usually is.
  if (deg % 2 === 0 && used.length === 3 && used[0].k === 0 && used[1].k === deg / 2) {
    const inner = breakUp([p[0], p[deg / 2], p[deg]], v);
    const k = deg / 2;
    if (inner) return { name: 'A quadratic in disguise', parts: inner.parts.map((q) => Array.from({ length: k + 1 }, (_, j) => (j === 0 ? q[0] : j === k ? q[1] : R(0)))), why: `Treat ${plain(`${v}^${k}`)} as one letter and it factors like an ordinary quadratic.`, hint: `The powers are ${deg}, ${k} and 0.` };
  }
  if (deg === 3 && used.length === 4) {
    const [d, c, b, a] = p.map((x) => x.n);
    if (a * d === b * c) {
      const g = gcdBig(abs(a), abs(b));
      const pair: Poly = [R(b / g), R(a / g)];
      const h = c / (a / g);
      return { name: 'Group in pairs', parts: [pair, [R(h), R(0), R(g)]], line: `${show(mono(g, 2))}(${show(pair)}) ${h < 0n ? '-' : '+'} ${abs(h) === 1n ? '1' : abs(h)}(${show(pair)})`, why: 'Take what you can out of the first two terms, then out of the last two. The same bracket turns up twice.', hint: 'There are four terms, and the two pairs match.' };
    }
  }
  for (const b of divisors(p[0].n)) for (const a of divisors(p[deg].n)) for (const s of [1, -1]) {
    if (gcdBig(BigInt(a), BigInt(b)) !== 1n) continue;
    const r = R(BigInt(s * b), BigInt(a));
    if (evalPolyExact(p, r).isZero()) return { name: 'Try the tidy roots', parts: [[R(BigInt(-s * b)), R(BigInt(a))], without(p, BigInt(a), BigInt(s * b))], why: `${v} = ${plain(r.toString())} makes it 0, so (${plain(show([R(BigInt(-s * b)), R(BigInt(a))]))}) is a factor. Divide it out.`, hint: 'Try factors of the last number over factors of the first.' };
  }
  const halves = deg === 4 ? splitQuartic(p) : null;
  if (halves) { const parts = halves.map((h) => primitive(h).q); if (polyEquals(trimPoly(mulPoly(parts[0], parts[1])), p)) return { name: 'Split it into two quadratics', parts, why: 'It has no tidy roots, but two quadratics multiply to it.', hint: 'It has no tidy roots.' }; }
  return null;
}

export function factorInto(p: Poly, v = 'x'): { front: Rational; zeros: number; parts: { q: Poly; times: number }[]; ways: { from: Poly; way: Way }[] } {
  const zeros = p.findIndex((c) => !c.isZero());
  const { q, k } = primitive(p.slice(zeros));
  const ways: { from: Poly; way: Way }[] = [];
  const parts: { q: Poly; times: number }[] = [];
  const go = (f: Poly) => {
    if (degree(f) < 1) return;
    const way = breakUp(f, v);
    if (way) { ways.push({ from: f, way }); way.parts.forEach((x) => go(trimPoly(x))); return; }
    const was = parts.find((x) => polyEquals(x.q, f));
    if (was) was.times++; else parts.push({ q: f, times: 1 });
  };
  go(trimPoly(q));
  parts.sort((a, b) => degree(a.q) - degree(b.q));
  return { front: k, zeros, parts, ways };
}

const write = (front: Rational, zeros: number, parts: { q: Poly; times: number }[], v: string): Markup => {
  const f = front.isOne() ? '' : front.equals(R(-1)) ? '-' : front.isInteger() ? front.toString() : `${front.isNegative() ? '-' : ''}{${abs(front.n)}/${front.d}}`;
  const z = zeros ? (zeros === 1 ? v : `${v}^${zeros}`) : '';
  const alone = parts.length === 1 && parts[0].times === 1 && !f && !z;
  return `${f}${z}${parts.map((x) => `${alone ? fmtPoly(x.q, v) : `(${fmtPoly(x.q, v)})`}${x.times > 1 ? `^${x.times}` : ''}`).join('')}` || '1';
};

const manyLetters = (raw: string) => new Set(raw.match(/[a-z]/gi)).size > 1 && !/=/.test(raw);

function factor(i: Inputs): KitOk {
  const raw = text(i, 'f', 'Type the polynomial first.');
  if (manyLetters(raw)) return factorLetters(raw, factorInto);
  const got = parsePoly(raw);
  if (!got.ok) return fail(got.error, 'f');
  if (got.value.isEquation && got.value.right.some((c) => !c.isZero())) return fail('Get 0 on one side first, or leave out the = to just factor it.', 'f');
  const v = got.value.variable;
  const p = trimPoly(got.value.poly);
  const deg = degree(p);
  if (deg < 1) return fail('There’s no letter left in it, so there’s nothing to factor.', 'f');
  if (deg > 12) return fail('Up to a power of 12 here.', 'f');
  if (p.some((c) => abs(c.n) > 10n ** 12n)) return fail('Those numbers are too big to factor here.', 'f');
  const { front, zeros, parts, ways } = factorInto(p, v);
  const { steps, add } = stepList();
  const shared = !front.isOne() || zeros > 0;
  const rest = primitive(p.slice(zeros)).q;
  if (shared) add(front.isOne() || zeros ? 'Take out what every term shares' : front.equals(R(-1)) ? 'Take out the minus' : 'Take out what every term shares', `${fmtPoly(p, v)} = ${write(front, zeros, [{ q: rest, times: 1 }], v)}`, 'Always the first thing to look for.', 'gcf');
  for (const { from, way } of ways) {
    add(way.name, `${fmtPoly(from, v)} = ${way.line ? `${way.line} = ` : ''}${way.parts.map((q) => `(${fmtPoly(q, v)})`).join('')}`, way.why, 'way');
  }
  const answer = write(front, zeros, parts, v);
  const stuck = parts.find((x) => degree(x.q) > 1);
  const whole = !shared && parts.length === 1 && parts[0].times === 1;
  if (whole) add('It doesn’t break up', answer, 'No common factor, no pattern, and none of the tidy roots work.', 'way');
  else add('All together', `${fmtPoly(p, v)} = ${answer}`, stuck ? `${plain(fmtPoly(stuck.q, v))} doesn’t factor any further with whole numbers.` : undefined);

  const asks: KitOk['asks'] = [];
  if (shared) asks.push(askPick({ id: 'gcf', teach: 'Before any pattern, look for something **every** term shares: a number, a letter, or both.', prompt: 'What can you take out of every term?', context: fmtPoly(p, v), options: [plain(write(front, zeros, [], v)), ...[`${v}^${zeros + 2}`, `${Number(front.abs().toNumber()) + 1}${zeros ? '' : v}`, 'nothing'].map(plain)], why: 'Every term has it, so it comes out in front.', after: write(front, zeros, [{ q: rest, times: 1 }], v) }));
  const first = ways[0];
  if (first) {
    const name = first.way.name;
    asks.push(askPick({ id: 'way', teach: 'Count the terms. **Two**: look for squares or cubes. **Three**: a quadratic, maybe in disguise. **Four**: try grouping. If nothing fits, hunt for a root.', prompt: 'Which way in fits here?', context: fmtPoly(first.from, v), options: [name, ...WAYS.filter((w) => w !== name).slice(0, 3)], hint: first.way.hint, why: first.way.why, after: first.way.parts.map((q) => `(${fmtPoly(q, v)})`).join('') }));
    // One sign turned over is the mistake everyone makes, so that's the wrong answer on offer.
    const slips = parts.flatMap((x, j) => { const q = x.q.map((c, k) => (k === degree(x.q) ? c : degree(x.q) > 1 && k === 0 ? c : c.neg())); return polyEquals(q, x.q) ? [] : [write(front, zeros, parts.map((y, k) => (k === j ? { ...y, q } : y)), v)]; });
    const at = (s: Poly) => evalPoly(s, 1.7);
    const true1 = parts.reduce((s, x) => s * at(x.q) ** x.times, 1);
    if (slips.length && Number.isFinite(true1)) asks.push(askPick({ id: 'signs', teach: 'Check by multiplying the brackets back out. The signs have to come out right.', prompt: 'So which one is it, all the way?', options: [plain(answer), ...slips.slice(0, 3).map(plain)], why: 'It multiplies back to what you started with.', after: answer }));
  } else if (whole) asks.push(askPick({ id: 'way', teach: 'Some polynomials are like prime numbers: nothing smaller multiplies to them.', prompt: 'Can this one be broken up with whole numbers?', context: answer, options: ['No, it’s prime', 'Yes'], why: 'None of the ways in work.', after: answer }));
  if (!asks.length) asks.push(askNum({ id: 'deg', teach: 'The powers in the factors add up to the power you started with.', prompt: 'What’s the highest power here?', context: fmtPoly(p, v), answer: deg, why: 'It’s the biggest little number up top.', after: answer }));

  const zerosAt = [...(zeros ? ['0'] : []), ...parts.filter((x) => degree(x.q) === 1).map((x) => { const r = x.q[0].neg().div(x.q[1]); return r.isInteger() ? r.toString() : `${r.isNegative() ? '-' : ''}{${abs(r.n)}/${r.d}}`; })];
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: answer.length > 24 ? 'lg' : 'xl', steps, label: `Factor ${plain(fmtPoly(p, v))}`,
    caption: whole ? 'It doesn’t factor with whole numbers. It’s prime.' : undefined,
    details: zerosAt.length ? [{ label: 'It’s 0 when', value: zerosAt.map((r) => `${v} = ${r}`).join(',  ') }] : undefined,
    graph: v === 'x' ? { text: `y = ${fmtPoly(p, 'x').replace(/\{(\d+)\/(\d+)\}/g, '($1/$2)')}` } : undefined,
    asks,
    guide: { goal: `Break ${plain(fmtPoly(p, v))} into brackets that multiply to it.`, idea: 'Factoring is multiplying backwards. Each pattern is a shortcut, and dividing out a root always works when there’s a tidy one.', plan: ['Take out anything every term shares.', 'Count the terms and look for a pattern.', 'Do the same to each bracket until nothing breaks up.'], watch: ['a² + b² doesn’t factor. a³ + b³ does.', 'In a sum or difference of cubes, the middle term isn’t doubled.'], check: `Put ${v} = 1 into both. ${plain(evalPolyExact(p, R(1)).toString())} should come out each time.` },
  };
}

const s = (k: number, t = '') => (k === 0 ? '' : ` ${k < 0 ? '−' : '+'} ${Math.abs(k) === 1 && t ? '' : Math.abs(k)}${t}`);
const lead = (k: number, t: string) => `${k === 1 ? '' : k === -1 ? '−' : k}${t}`;
const MADE: ((r: Rng) => string)[] = [
  (r) => { const [a, b] = [int(r, 1, 3), int(r, 1, 5)]; return `${lead(a ** 3, 'x³')}${s((r() < 0.5 ? 1 : -1) * b ** 3)}`; },
  (r) => { const [a, b, c] = [int(r, 1, 3), nz(r, -5, 5), nz(r, -6, 6)]; return `${lead(a, 'x³')}${s(b, 'x²')}${s(a * c, 'x')}${s(b * c)}`; },
  (r) => { const [a, b] = [int(r, 1, 3), int(r, 1, 4)]; return a === b ? `x⁴${s(-(b ** 4))}` : `x⁴${s(-(a * a + b * b), 'x²')}${s(a * a * b * b)}`; },
  (r) => { const [a, b, c] = [nz(r, -3, 3), nz(r, -4, 4), nz(r, -5, 5)]; return `x³${s(-(a + b + c), 'x²')}${s(a * b + a * c + b * c, 'x')}${s(-a * b * c)}`; },
];
const TWO_LETTERS: ((r: Rng) => string)[] = [
  (r) => { const k = int(r, 2, 6); const [a, b] = [int(r, 1, 5), nz(r, -5, 5)]; return `${k * a}x²y${s(k * b, 'xy²')}`; },
  (r) => { const [a, b] = [int(r, 1, 6), int(r, 2, 7)]; return `${lead(a * a, 'x²')} − ${b * b}y²`; },
  (r) => { const [a, b] = [nz(r, -6, 6), nz(r, -6, 6)]; return a + b ? `x²${s(a + b, 'xy')}${s(a * b, 'y²')}` : `x² − ${a * a}y²`; },
  (r) => { const [a, b] = [int(r, 2, 6), nz(r, -7, 7)]; return `xy${s(a, 'x')}${s(b, 'y')}${s(a * b)}`; },
];
const ORDER = [/^\S*x³ [−+] \d+$/, /^\S*x³.*x².*x(?!²)/, /x⁴/];
export const FACTOR: KitMode = {
  id: 'factor', label: 'Factor', title: 'Cubes, four terms, higher powers and more letters', solve: factor,
  fields: [{ kind: 'expr', key: 'f', label: 'Polynomial', wants: 'function', placeholder: 'x³ − 8', hint: 'Any power up to 12, and more than one letter is fine.', reads: (raw) => { if (manyLetters(raw)) { try { return line(readParts(raw).flatMap((q) => q.list)); } catch { return null; } } const p = parsePoly(raw); return p.ok ? fmtPoly(p.value.poly, p.value.variable) : null; } }],
  examples: [{ f: 'x³ − 8' }, { f: '27x³ + 64' }, { f: 'x³ + 2x² − 9x − 18' }, { f: 'x⁴ − 5x² + 4' }, { f: '2x⁴ − 32' }, { f: 'x³ − 7x + 6' }, { f: '6x²y + 9xy²' }, { f: 'x² − 4y²' }],
  make: (r, cur) => { if (manyLetters(cur.f ?? '')) return { f: pick(r, TWO_LETTERS)(r) }; const k = ORDER.findIndex((re) => re.test(cur.f ?? '')); return { f: (k < 0 ? pick(r, MADE) : MADE[k])(r) }; },
};
