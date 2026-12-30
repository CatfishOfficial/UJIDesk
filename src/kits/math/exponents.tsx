import { Rational } from '../../math/rational';
import { fmtR, toPlain, type Markup } from '../../math/markup';
import { squareFree } from '../../math/surd';
import { askNum, askPick, choiceOf, eqn, fail, has, int, khan, n, pick, rat, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { powR, root } from './expr';
import { Flip } from '../toys';
import { Face } from '../Face';

/** Exponents and radicals: simplify a root, add roots, clear a root from the bottom, exponent rules, fraction powers. */

const plain = (m: Markup) => toPlain(m).replace(/-/g, '−');
const rad = (inside: Markup, k: number): Markup => (k === 2 ? `√{${inside}}` : `""^${k}√{${inside}}`);
const KIND: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_root', label: 'Root', options: [{ id: '2', label: '√' }, { id: '3', label: '∛' }, { id: '4', label: '4th' }] };
const kOf = (i: Inputs) => Number(choiceOf(KIND, i));
const POWER_NAME: Record<number, string> = { 2: 'perfect square', 3: 'perfect cube', 4: 'perfect 4th power' };

interface Mono {
  c: Rational;
  v: Map<string, Rational>;
}
const monoText = (m: Mono): Markup => {
  const vars = [...m.v].filter(([, e]) => !e.isZero()).sort(([a], [b]) => a.localeCompare(b));
  const top = vars.filter(([, e]) => !e.isNegative()).map(([l, e]) => (e.isOne() ? l : `${l}^{${expText(e)}}`)).join('');
  const bottom = vars.filter(([, e]) => e.isNegative()).map(([l, e]) => (e.neg().isOne() ? l : `${l}^{${expText(e.neg())}}`)).join('');
  const c = m.c.abs();
  const num = `${c.n === 1n && top ? '' : c.n}${top}`;
  const den = `${c.d === 1n ? (bottom ? '' : '1') : c.d}${bottom}`;
  const body = den === '1' ? num : `{${num}/${den}}`;
  return m.c.isNegative() ? `-${body}` : body;
};
const expText = (e: Rational) => (e.isInteger() ? e.toString() : `${e.n}"/"${e.d}`);

/** The biggest k-th power inside n, and what's left. */
function pull(n0: bigint, k: number): { out: bigint; left: bigint } {
  if (k === 2) {
    const { k: out, r } = squareFree(n0);
    return { out, left: r };
  }
  let out = 1n;
  let left = n0;
  for (let p = 2n; p ** BigInt(k) <= left && p < 5000n; p++) {
    const q = p ** BigInt(k);
    while (left % q === 0n) {
      left /= q;
      out *= p;
    }
  }
  return { out, left };
}

/** Reads "72x^3y" (one term, whole powers). */
function readMono(src: string, field: string): Mono {
  const s = src
    .replace(/[−–]/g, '-')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (m) => `^${[...m].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).map((d) => (d < 0 ? '-' : d)).join('')}`)
    .replace(/\s|\*|·/g, '');
  const head = /^-?\d*(?:\.\d+)?(?:\/\d+)?/.exec(s)?.[0] ?? '';
  let c = Rational.ONE;
  if (head && head !== '-') c = Rational.parse(head) ?? fail(`I can’t read the number in “${src}”.`, field);
  if (head === '-') c = Rational.of(-1);
  const v = new Map<string, Rational>();
  let rest = s.slice(head.length);
  while (rest) {
    const m = /^([a-z])(?:\^(?:\(?(-?\d+(?:\/\d+)?)\)?))?/i.exec(rest);
    if (!m) return fail(`I can’t read “${rest}” there. Use one term, like 72x^3.`, field);
    const l = m[1].toLowerCase();
    v.set(l, (v.get(l) ?? Rational.ZERO).add(m[2] ? Rational.parse(m[2])! : Rational.ONE));
    rest = rest.slice(m[0].length);
  }
  return { c, v };
}

// ─── Simplify a root ───────────────────────────────────────────────────

function simplifyRoot(i: Inputs): KitOk {
  const k = kOf(i);
  const src = text(i, 'rad', 'Type what’s under the root, like 72 or 50x^3.').replace(/^[√∛]\s*\(?|\)$/g, '');
  const m = readMono(src, 'rad');
  if (!m.c.isInteger()) return fail('Use a whole number under the root here. The “Clear the bottom” kind does fractions.', 'rad');
  if ([...m.v.values()].some((e) => !e.isInteger() || e.isNegative())) return fail('Use whole-number powers under the root, like x^3.', 'rad');
  const N = m.c.n;
  if (N < 0n && k % 2 === 0) return fail(`An even root of a negative number isn’t real. (${k === 2 ? 'With i, it’s ' + plain(`i√{${-N}}`) + '; the Complex numbers tool does those.' : 'Try the cube root.'})`, 'rad');
  const neg = N < 0n;
  const abs = neg ? -N : N;
  const { steps, add } = stepList();
  const { out, left } = pull(abs, k);
  const vars = [...m.v].sort(([a], [b]) => a.localeCompare(b)).map(([l, e]) => ({ l, e: Number(e.n), o: Math.floor(Number(e.n) / k), r: Number(e.n) % k }));
  const inside = monoText(m);
  const label = `Simplify ${plain(rad(inside, k))}`;
  const sq = out ** BigInt(k);
  if (out > 1n && left > 1n) add(`Find the biggest ${POWER_NAME[k]} inside ${abs}`, `${abs} = ${sq} · ${left}`, `${sq} = ${out}${k === 2 ? '²' : k === 3 ? '³' : '⁴'}`, 'find');
  if (vars.some((v) => v.o)) add('Split each letter the same way', vars.filter((v) => v.o).map((v) => `${v.l}^${v.e} = ${v.l}^{${v.o * k}}${v.r ? ` · ${v.r === 1 ? v.l : `${v.l}^${v.r}`}` : ''}`).join(',  '), `Powers that divide by ${k} come out from under the root.`, 'letters');
  const insideLeft = `${left === 1n && vars.some((v) => v.r) ? '' : left}${vars.filter((v) => v.r).map((v) => (v.r === 1 ? v.l : `${v.l}^${v.r}`)).join('')}`;
  const outVars = vars.filter((v) => v.o).map((v) => (v.o === 1 ? v.l : `${v.l}^${v.o}`)).join('');
  const outside = `${neg ? '-' : ''}${out === 1n && (outVars || insideLeft !== '1') ? '' : out}${outVars}`;
  const done = insideLeft === '1';
  const answer = done ? outside || '1' : `${outside}${rad(insideLeft, k)}`;
  if (answer === rad(inside, k)) add('Already as simple as it gets', answer, `No ${POWER_NAME[k]} (besides 1) goes into ${abs}.`);
  else add('Take them out from under the root', answer, done ? 'Nothing is left inside.' : undefined, 'out');
  const value = vars.length ? null : (neg ? -1 : 1) * Math.pow(Number(abs), 1 / k);
  return {
    ok: true,
    answer,
    answerPlain: plain(answer),
    caption: vars.length ? 'Letters are taken to be positive (or 0), as in most textbooks.' : value !== null && !done ? `About ${n(value).replace('-', '−')} as a decimal.` : undefined,
    steps,
    label,
    figure: left > 1n && out > 1n && !vars.length ? <FlipPair a={answer} b={`≈ ${n(value!)}`} /> : undefined,
    quantities: value === null ? undefined : [{ key: 'value', label: 'Value', symbol: 'x', value }],
    asks: [
      ...(out > 1n
        ? [askNum({ id: 'find', teach: `To simplify a root, look for a **${POWER_NAME[k]}** hiding inside: ${k === 2 ? '4, 9, 16, 25, 36…' : k === 3 ? '8, 27, 64, 125…' : '16, 81, 256…'}. The biggest one saves work.`, prompt: `What’s the biggest ${POWER_NAME[k]} that divides ${abs}?`, answer: Number(sq), why: `${sq} × ${left} = ${abs}, and ${sq} is ${out}${k === 2 ? '²' : k === 3 ? '³' : '⁴'}.`, after: `${abs} = ${sq} · ${left}` }),
          askNum({ id: 'out', teach: `The root of a ${POWER_NAME[k]} is just a number, so it comes out in front.`, prompt: `What comes out in front of the root from ${sq}?`, answer: Number(out), why: `${plain(rad(String(sq), k))} = ${out}.`, slip: [[Number(sq), `That’s the ${POWER_NAME[k]} itself. Take its root.`]], after: answer })]
        : [askPick({ id: 'find', teach: `To simplify a root, look for a ${POWER_NAME[k]} that divides the number.`, prompt: `Does any ${POWER_NAME[k]} (bigger than 1) divide ${abs}?`, options: ['No', 'Yes'], why: `So the number part stays under the root.`, after: answer })]),
      ...vars.filter((v) => v.o).slice(0, 1).map((v) => askNum({ id: 'letters', teach: `For letters, split off the biggest power that divides by ${k}. Each group of ${k} brings one out.`, prompt: `Out of $${v.l}^${v.e}$, what power of ${v.l} comes out in front?`, answer: v.o, why: `${v.e} ÷ ${k} is ${v.o}${v.r ? ` with ${v.r} left inside` : ' exactly'}.`, after: answer })),
    ],
    guide: {
      goal: `Write ${plain(rad(inside, k))} as simply as possible.`,
      idea: `A root undoes a power, so any **${POWER_NAME[k]}** inside can come out. Split the number into the biggest one times whatever is left, and take its root.`,
      plan: [`Find the biggest ${POWER_NAME[k]} that divides the number.`, 'Write its root in front.', 'Leave the rest inside.', `For letters, every group of ${k} brings one out.`],
      watch: ['√(a + b) is not √a + √b: this only works for things multiplied together.', 'Check the number left inside for another square before you stop.'],
      check: `Square the outside number, times what’s inside: ${k === 2 ? `${out}² × ${left} should be ${abs}` : `${out} to the ${k}${k === 3 ? 'rd' : 'th'} × ${left} should be ${abs}`}.`,
    },
  };
}
function FlipPair({ a, b }: { a: Markup; b: Markup }) {
  return (
    <div className="kit-flips">
      <Flip label="Exact answer. Click for the decimal" front={<Face m={a} cap="exact" />} back={<Face m={b} cap="decimal" />} />
    </div>
  );
}

// ─── Add and subtract roots ────────────────────────────────────────────

function addRoots(i: Inputs): KitOk {
  const src = text(i, 'sum', 'Type roots to add, like 3√8 + 5√2 − √18.');
  const s = src.replace(/[−–]/g, '-').replace(/sqrt/gi, '√').replace(/\s|\*|·/g, '').replace(/√\((\d+)\)/g, '√$1');
  const terms: { c: Rational; r: bigint }[] = [];
  let rest = s;
  while (rest) {
    const m = /^([+-]?)(\d+(?:\/\d+)?)?(?:√(\d+))?/.exec(rest);
    if (!m || !m[0] || (!m[2] && !m[3])) return fail(`I can’t read “${rest}”. Use terms like 3√8, with + and − between.`, 'sum');
    const c = (m[2] ? Rational.parse(m[2])! : Rational.ONE).mul(Rational.of(m[1] === '-' ? -1 : 1));
    terms.push({ c, r: BigInt(m[3] ?? 1) });
    rest = rest.slice(m[0].length);
  }
  if (terms.length < 2) return fail('Type at least two terms to add, like 3√8 + 5√2.', 'sum');
  const one = (c: Rational, r: bigint): Markup => {
    const a = c.abs();
    return `${c.isNegative() ? '-' : ''}${r === 1n ? fmtR(a) : `${a.isOne() ? '' : fmtR(a)}√{${r}}`}`;
  };
  const line = (ts: { c: Rational; r: bigint }[]) => ts.map((t, k) => (k ? ` ${t.c.isNegative() ? '-' : '+'} ${one(t.c.abs(), t.r)}` : one(t.c, t.r))).join('');
  const { steps, add } = stepList();
  const label = `Simplify ${plain(line(terms))}`;
  const small = terms.map((t) => {
    const { k, r } = squareFree(t.r);
    return { c: t.c.mul(Rational.of(k)), r, was: t };
  });
  small.forEach((t) => {
    if (t.r !== t.was.r) add(`Simplify √${t.was.r}`, `${one(t.was.c, t.was.r)} = ${one(t.c, t.r)}`, `${t.was.r} = ${t.was.r / t.r} · ${t.r}, and √${t.was.r / t.r} = ${squareFree(t.was.r).k}.`, 'simplify');
  });
  add('Now it reads', line(small));
  const groups = new Map<bigint, Rational>();
  for (const t of small) groups.set(t.r, (groups.get(t.r) ?? Rational.ZERO).add(t.c));
  const left = [...groups].filter(([, c]) => !c.isZero()).map(([r, c]) => ({ c, r })).sort((a, b) => Number(a.r - b.r));
  const answer = left.length ? line(left) : '0';
  add('Add the ones with the same root', answer, groups.size > 1 ? 'Different roots can’t be joined, just like 2x and 3y.' : 'Like roots add like like terms: 2√3 + 5√3 = 7√3.', 'join');
  const value = left.reduce((a, t) => a + t.c.toNumber() * Math.sqrt(Number(t.r)), 0);
  const first = small.find((t) => t.r !== t.was.r);
  return {
    ok: true,
    answer,
    answerPlain: plain(answer),
    caption: left.some((t) => t.r !== 1n) ? `About ${n(value).replace('-', '−')} as a decimal.` : undefined,
    steps,
    label,
    asks: [
      ...(first ? [askNum({ id: 'simplify', teach: 'Roots only add when the number under them matches. **Simplify each one first**, and matches often appear.', prompt: `$${one(Rational.ONE, first.was.r)}$ simplifies to something times √${first.r}. What’s the number in front?`, answer: Number(squareFree(first.was.r).k), why: `${first.was.r} = ${first.was.r / first.r} × ${first.r}.`, after: line(small) })] : []),
      ...(left.length ? [askNum({ id: 'join', teach: 'Now add the numbers in front of matching roots, like adding x’s.', prompt: `How many √${left[left.length - 1].r}’s are there in all?`, context: line(small), answer: left[left.length - 1].c.toNumber(), why: `That gives ${plain(answer)}.`, after: answer })] : [askPick({ id: 'join', teach: 'Add the numbers in front of matching roots.', prompt: 'What’s left after adding?', options: ['0', '1', 'It can’t be added'], why: 'They cancel completely.', after: '0' })]),
    ],
    guide: {
      goal: `Write ${plain(line(terms))} with as few roots as possible.`,
      idea: 'Roots behave like letters: 2√3 + 5√3 is 7√3, but √2 + √3 stays as it is. Simplify each root first, because different-looking ones often turn into the same root.',
      plan: ['Simplify every root.', 'Group the ones with the same number inside.', 'Add the numbers in front.'],
      watch: ['Never add the numbers under the roots: √2 + √2 is 2√2, not √4.'],
      check: 'Work out both sides as decimals: they should match.',
    },
  };
}

// ─── Clear the bottom ──────────────────────────────────────────────────

function rationalize(i: Inputs): KitOk {
  const a = rat(i, 'top', 'the top number');
  const p = has(i, 'p') ? rat(i, 'p', 'the plain number on the bottom') : Rational.ZERO;
  const q = has(i, 'q') ? rat(i, 'q', 'the number in front of the root') : Rational.ONE;
  const r = rat(i, 'r', 'the number under the root');
  if (!r.isInteger() || r.sign() <= 0) return fail('Use a whole number bigger than 0 under the root.', 'r');
  if (q.isZero()) return fail('With 0 in front there’s no root to clear.', 'q');
  if (a.isZero()) return fail('0 on top makes the whole thing 0.', 'top');
  const root0 = `√{${r.n}}`;
  const times = (c: Rational, m: Markup): Markup => (c.isOne() ? m : c.equals(Rational.of(-1)) ? `-${m}` : `${fmtR(c)}${m}`);
  const bottom = p.isZero() ? times(q, root0) : `${fmtR(p)} ${q.isNegative() ? '-' : '+'} ${times(q.abs(), root0)}`;
  const conj = p.isZero() ? root0 : `${fmtR(p)} ${q.isNegative() ? '+' : '-'} ${times(q.abs(), root0)}`;
  const { steps, add } = stepList();
  const label = `Rationalize ${plain(`{${fmtR(a)}/${bottom}}`)}`;
  const den = p.isZero() ? q.mul(r) : p.mul(p).sub(q.mul(q).mul(r));
  if (den.isZero()) return fail('That bottom comes to 0, so the fraction isn’t defined.', 'r');
  add(p.isZero() ? 'Multiply top and bottom by the root' : 'Multiply top and bottom by the conjugate', `{${fmtR(a)}/${bottom}} · {${conj}/${conj}}`, p.isZero() ? 'It’s the same as multiplying by 1, so the value doesn’t change.' : 'The conjugate is the same two terms with the sign in the middle flipped.', 'times');
  add('Work out the bottom', p.isZero() ? `${times(q, root0)} · ${root0} = ${fmtR(den)}` : `(${fmtR(p)})^2 - (${times(q, root0)})^2 = ${fmtR(p.mul(p))} - ${fmtR(q.mul(q).mul(r))} = ${fmtR(den)}`, 'The root is gone from the bottom.', 'bottom');
  const { k, r: rr } = squareFree(r.n);
  // a·conj / den = A + B√rr
  let A = p.isZero() ? Rational.ZERO : a.mul(p).div(den);
  let B = p.isZero() ? a.div(den) : a.mul(q).neg().div(den);
  B = B.mul(Rational.of(k));
  if (rr === 1n) {
    A = A.add(B);
    B = Rational.ZERO;
  }
  const lcm = (A.d * B.d) / gcd(A.d, B.d);
  const An = A.mul(Rational.of(lcm));
  const Bn = B.mul(Rational.of(lcm));
  const rt = `√{${rr}}`;
  const top = B.isZero() ? fmtR(An) : An.isZero() ? times(Bn, rt) : `${fmtR(An)} ${Bn.isNegative() ? '-' : '+'} ${times(Bn.abs(), rt)}`;
  const negTop = An.isZero() && Bn.isNegative();
  const answer = lcm === 1n ? top : negTop ? `-{${times(Bn.abs(), rt)}/${lcm}}` : `{${top}/${lcm}}`;
  add('Multiply out the top and simplify', answer, undefined, 'top');
  const value = a.toNumber() / (p.toNumber() + q.toNumber() * Math.sqrt(r.toNumber()));
  return {
    ok: true,
    answer,
    answerPlain: plain(answer),
    caption: `Same value as before: about ${n(value).replace('-', '−')}.`,
    steps,
    label,
    asks: [
      askPick({ id: 'times', teach: p.isZero() ? 'A root times itself is a plain number: √3 · √3 = 3. That’s how to clear it.' : 'To clear a two-part bottom, use its **conjugate**: flip the sign in the middle. Then the middle terms cancel.', prompt: 'What should you multiply the top and bottom by?', options: p.isZero() ? [plain(root0), String(r.n), plain(bottom) + ' squared'] : [plain(conj), plain(bottom), plain(root0)], why: p.isZero() ? `${plain(root0)} · ${plain(root0)} = ${r.n}.` : '(a + b)(a − b) = a² − b², so the root gets squared away.', after: `{${fmtR(a)}/${bottom}} · {${conj}/${conj}}` }),
      askNum({ id: 'bottom', teach: p.isZero() ? 'Now multiply the bottom.' : 'Use a² − b² on the bottom.', prompt: 'What’s the bottom now?', answer: den.toNumber(), why: `It comes to ${plain(fmtR(den))}, with no root.`, after: `"bottom" = ${fmtR(den)}` }),
    ],
    guide: {
      goal: 'Get the root out of the bottom of the fraction without changing its value.',
      idea: 'Multiplying the top and bottom by the same thing is multiplying by 1. Pick the thing that turns the bottom into a plain number: the root itself, or the **conjugate** when there are two terms.',
      plan: ['Pick what to multiply by.', 'Multiply the bottom: the root disappears.', 'Multiply the top.', 'Simplify the fraction.'],
      watch: ['Multiply the top as well as the bottom.', 'The conjugate flips only the middle sign.'],
      check: 'Work out the first fraction and your answer as decimals. They should match.',
    },
  };
}
const gcd = (a: bigint, b: bigint): bigint => (b === 0n ? a : gcd(b, a % b));

// ─── Exponent rules ────────────────────────────────────────────────────

/** Reads products, quotients and powers of single terms: "(2x^3y)^2 · x^-1 / (4xy^2)". */
function rules(i: Inputs): KitOk {
  const src = text(i, 'mono', 'Type something to simplify, like (2x^3)^2 · x^4.');
  const s = src
    .replace(/[−–]/g, '-')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (m) => `^(${[...m].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).map((d) => (d < 0 ? '-' : d)).join('')})`)
    .replace(/[·×⋅]/g, '*')
    .replace(/÷/g, '/')
    .replace(/\s+/g, '');
  const { steps, add } = stepList();
  let at = 0;
  const used: { rule: string; eq: Markup; why: string }[] = [];
  const note = (rule: string, eq: Markup, why: string) => used.push({ rule, eq, why });
  const times = (p: Mono, q: Mono, sign: 1 | -1): Mono => {
    const c = sign > 0 ? p.c.mul(q.c) : q.c.isZero() ? fail('That divides by zero.', 'mono') : p.c.div(q.c);
    const v = new Map(p.v);
    for (const [l, e] of q.v) {
      const was = v.get(l);
      if (was && !was.isZero()) note(sign > 0 ? 'Same base, multiplied: add the powers' : 'Same base, divided: subtract the powers', sign > 0 ? `${l}^{${expText(was)}} · ${l}^{${expText(e)}} = ${l}^{${expText(was)} + ${e.isNegative() ? `(${expText(e)})` : expText(e)}} = ${l}^{${expText(was.add(e))}}` : `{${l}^{${expText(was)}}/${l}^{${expText(e)}}} = ${l}^{${expText(was)} - ${e.isNegative() ? `(${expText(e)})` : expText(e)}} = ${l}^{${expText(was.sub(e))}}`, sign > 0 ? 'Count the copies: they just join up.' : 'Copies on the bottom cancel copies on top.');
      v.set(l, sign > 0 ? (was ?? Rational.ZERO).add(e) : (was ?? Rational.ZERO).sub(e));
    }
    return { c, v };
  };
  const exponent = (): Rational => {
    const m = /^(?:\((-?\d+(?:\/\d+)?)\)|(-?\d+))/.exec(s.slice(at));
    if (!m) return fail('A power should be a number, like ^2, ^-3 or ^(1/2).', 'mono');
    at += m[0].length;
    return Rational.parse(m[1] ?? m[2])!;
  };
  const raise = (m: Mono, e: Rational): Mono => {
    const c = e.isInteger() ? powR(m.c, Number(e.n)) : (() => { const r = root(m.c, Number(e.d)); return r && powR(r, Number(e.n)); })();
    if (!c) return fail(m.c.isZero() ? '0 can’t have a negative power.' : `${plain(fmtR(m.c))} to the power ${plain(fmtR(e))} doesn’t come out evenly, so it can’t join the rest.`, 'mono');
    if (m.v.size) note('A power of a power: multiply the powers', `(${monoText(m)})^{${expText(e)}} = ${monoText({ c, v: new Map([...m.v].map(([l, x]) => [l, x.mul(e)])) })}`, `Everything inside gets the power, the number too${m.c.isOne() ? '' : `: ${plain(fmtR(m.c))} becomes ${plain(fmtR(c))}`}.`);
    return { c, v: new Map([...m.v].map(([l, x]) => [l, x.mul(e)])) };
  };
  const atomAt = (): Mono => {
    const rest = s.slice(at);
    let m: Mono;
    if (rest[0] === '-') {
      at++;
      const q = atomAt();
      return { c: q.c.neg(), v: q.v };
    }
    if (rest[0] === '(') {
      at++;
      m = chain();
      if (s[at] !== ')') return fail(/[+-]/.test(s[at] ?? '') ? 'This does one term at a time (no + or −). The Polynomials tool adds and multiplies longer ones.' : 'A bracket is never closed.', 'mono');
      at++;
    } else {
      const nm = /^\d+(?:\.\d+)?/.exec(rest);
      if (nm) {
        at += nm[0].length;
        m = { c: Rational.parse(nm[0])!, v: new Map() };
      } else if (/^[a-z]/i.test(rest)) {
        at++;
        m = { c: Rational.ONE, v: new Map([[rest[0].toLowerCase(), Rational.ONE]]) };
      } else return fail(rest ? `I didn’t expect “${rest[0]}” there.` : 'Something is missing at the end.', 'mono');
    }
    while (s[at] === '^') {
      at++;
      const e = exponent();
      if (m.v.size === 1 && m.c.isOne() && [...m.v.values()][0].isOne()) m = { c: m.c, v: new Map([[[...m.v.keys()][0], e]]) };
      else m = raise(m, e);
    }
    return m;
  };
  function chain(): Mono {
    let m = atomAt();
    while (at < s.length && s[at] !== ')') {
      if (s[at] === '*') {
        at++;
        m = times(m, atomAt(), 1);
      } else if (s[at] === '/') {
        at++;
        m = times(m, atomAt(), -1);
      } else if (/[+-]/.test(s[at])) return fail('This does one term at a time (no + or − between). The Polynomials tool adds and multiplies longer ones.', 'mono');
      else m = times(m, atomAt(), 1);
    }
    return m;
  }
  const out = chain();
  if (at < s.length) fail('There’s a “)” with no “(” before it.', 'mono');
  used.forEach((u) => add(u.rule, u.eq, u.why, u.rule.startsWith('A power') ? 'power' : 'join'));
  const zero = [...out.v].filter(([, e]) => e.isZero()).map(([l]) => l);
  if (zero.length) add('Anything to the power 0 is 1', `${zero[0]}^0 = 1`, `So ${zero.join(' and ')} disappear${zero.length > 1 ? '' : 's'} (as long as ${zero.length > 1 ? 'they aren’t' : 'it isn’t'} 0).`);
  const negs = [...out.v].filter(([, e]) => e.isNegative());
  if (negs.length) add('A negative power goes to the other side of the fraction', negs.map(([l, e]) => `${l}^{${expText(e)}} = {1/${e.neg().isOne() ? l : `${l}^{${expText(e.neg())}}`}}`).join(',  '), 'A negative power means “one over”.', 'neg');
  const answer = monoText(out);
  add('Put it together', answer);
  const label = `Simplify ${src.trim().replace(/-/g, '−')}`;
  const pw = used.find((u) => u.rule.startsWith('A power'));
  const jn = used.filter((u) => !u.rule.startsWith('A power')).pop();
  const mainLetter = [...out.v].find(([, e]) => !e.isZero());
  return {
    ok: true,
    answer,
    answerPlain: plain(answer),
    answerSize: 'xl',
    steps,
    label,
    figure: <RuleCards />,
    asks: [
      ...(pw ? [askPick({ id: 'power', teach: 'A power outside brackets goes on **everything** inside.', prompt: 'With a power of a power, like $(x^3)^2$, what do you do with the 3 and the 2?', options: ['Multiply them', 'Add them', 'Subtract them'], why: 'x³ twice is x·x·x · x·x·x: that’s 6, or 3 × 2.', after: pw.eq })] : []),
      ...(jn ? [askPick({ id: 'join', teach: 'With the **same base**, multiplying joins the copies and dividing cancels them.', prompt: jn.rule.includes('divided') ? 'Dividing two powers of the same letter: what happens to the powers?' : 'Multiplying two powers of the same letter: what happens to the powers?', options: jn.rule.includes('divided') ? ['Subtract', 'Add', 'Divide'] : ['Add', 'Multiply', 'Subtract'], why: 'Write the copies out and count what’s left.', after: jn.eq })] : []),
      ...(mainLetter ? [askNum({ id: 'final', teach: 'Now put the whole thing together, one letter at a time.', prompt: `What’s the final power of ${mainLetter[0]}? (Negative if it ends up on the bottom.)`, answer: mainLetter[1].toNumber(), why: `The answer is ${plain(answer)}.`, after: answer })] : []),
      ...(negs.length ? [askPick({ id: 'neg', teach: 'A negative power isn’t a negative number: it means “one over”.', prompt: `Where does $${negs[0][0]}^{${expText(negs[0][1])}}$ go?`, options: ['On the bottom, with a positive power', 'On top, with a minus in front'], why: 'x⁻² is 1/x².', after: answer })] : []),
    ],
    guide: {
      goal: 'Write it with each letter once and no negative powers.',
      idea: 'A power is just a count of copies: x³ is x·x·x. Every rule comes from counting: multiplying **joins** copies (add), dividing **cancels** them (subtract), and a power of a power **repeats** them (multiply).',
      plan: ['Deal with powers outside brackets.', 'Join the same letters on top, then on the bottom.', 'Subtract the bottom powers from the top ones.', 'Move negative powers across the fraction.'],
      watch: ['The rules need the same base: x² · y³ can’t be joined.', 'A power on brackets hits the number too: (2x)³ is 8x³.', 'x⁰ is 1, not 0.'],
      check: 'Put in 2 for every letter, before and after: both should give the same number.',
    },
  };
}
const RULES: { front: Markup; back: Markup; cap: string }[] = [
  { front: 'x^a · x^b', back: 'x^{a + b}', cap: 'add' },
  { front: '{x^a/x^b}', back: 'x^{a - b}', cap: 'subtract' },
  { front: '(x^a)^b', back: 'x^{ab}', cap: 'multiply' },
  { front: 'x^{-a}', back: '{1/x^a}', cap: 'one over' },
];
/** The rules as cards: click one to see what it becomes. */
function RuleCards() {
  return (
    <div className="kit-flips">
      {RULES.map((r) => (
        <Flip key={r.cap} label={`${plain(r.front)}. Click to turn over`} width={92} height={70} front={<Face m={r.front} cap="turn me over" />} back={<Face m={r.back} cap={r.cap} />} />
      ))}
    </div>
  );
}

// ─── Fraction and negative powers of a number ──────────────────────────

function powerOf(i: Inputs): KitOk {
  const b = rat(i, 'base', 'the base');
  const e = rat(i, 'exp', 'the power');
  const [m, k] = [Number(e.n), Number(e.d)];
  if (Math.abs(m) > 60 || k > 20) return fail('That power is too big to show the steps for. The calculator can do it.', 'exp');
  if (b.isZero() && m <= 0) return fail(m === 0 ? '0⁰ isn’t defined.' : '0 to a negative power would divide by 0.', 'base');
  if (b.isNegative() && k % 2 === 0) return fail(`An even root of a negative number isn’t real.`, 'base');
  const { steps, add } = stepList();
  const eText = k === 1 ? String(m) : `${m}"/"${k}`;
  const base = b.isNegative() || !b.isInteger() ? `(${fmtR(b)})` : fmtR(b);
  const label = `${plain(base)} to the power ${plain(fmtR(e))}`;
  const asks: KitOk['asks'] = [];
  let cur = b;
  const am = Math.abs(m);
  if (m === 0) {
    add('Anything to the power 0 is 1', `${base}^0 = 1`);
    asks.push(askNum({ id: 'zero', teach: 'Going down a power divides by the base each time: 2³ = 8, 2² = 4, 2¹ = 2, so 2⁰ = …', prompt: `What is ${plain(base)}⁰?`, answer: 1, why: 'Any number (except 0) to the power 0 is 1.', after: `${base}^0 = 1` }));
  }
  if (m < 0) {
    cur = b.recip();
    add('A negative power means one over', `${base}^{${eText}} = ${b.isInteger() ? `{1/${base}^{${k === 1 ? am : `${am}"/"${k}`}}}` : `(${fmtR(cur)})^{${k === 1 ? am : `${am}"/"${k}`}}`}`, 'Flip the base and the power turns positive.', 'neg');
    asks.push(askPick({ id: 'neg', teach: 'A negative power doesn’t make the answer negative. It means **one over**.', prompt: `$${base}^{${eText}}$ is the same as…`, options: [plain(`1 over ${base} to the ${k === 1 ? am : `${am}/${k}`}`), plain(`minus ${base} to the ${k === 1 ? am : `${am}/${k}`}`)], why: 'Flip it, and the power turns positive.', after: steps[0].eq }));
  }
  let value: Rational | null = cur;
  const show = cur.isInteger() && !cur.isNegative() ? fmtR(cur) : `(${fmtR(cur)})`;
  if (k > 1 && m !== 0) {
    const r = root(cur, k);
    add(`The bottom of the power is a root`, `${show}^{${am}"/"${k}} = ${am === 1 ? rad(fmtR(cur), k) : `(${rad(fmtR(cur), k)})^${am}`}`, `The ${k} means the ${k === 2 ? 'square' : k === 3 ? 'cube' : `${k}th`} root; the ${am} is an ordinary power.`, 'root');
    if (r) {
      add('Take the root first: smaller numbers', `${rad(fmtR(cur), k)} = ${fmtR(r)}`, undefined, 'root');
      asks.push(askNum({ id: 'root', teach: `In a fraction power, the **bottom** is the root and the **top** is the power. Doing the root first keeps numbers small.`, prompt: `What’s $${rad(fmtR(cur), k)}$?`, answer: r.toNumber(), why: `${plain(fmtR(r))} times itself ${k} times is ${plain(fmtR(cur))}.`, after: `${rad(fmtR(cur), k)} = ${fmtR(r)}` }));
    }
    value = r;
  }
  const done = m === 0 ? Rational.ONE : value ? powR(value, am) : null;
  const dec = m === 0 ? 1 : Math.sign(cur.toNumber()) ** am * Math.pow(Math.abs(cur.toNumber()), am / k);
  let answer: Markup;
  if (done) {
    answer = fmtR(done);
    if (am > 1 && value) {
      add('Then the power', `${value.isInteger() && !value.isNegative() ? fmtR(value) : `(${fmtR(value)})`}^${am < 10 ? am : `{${am}}`} = ${answer}`, undefined, 'power');
      asks.push(askNum({ id: 'power', teach: 'Now the ordinary power: multiply it by itself that many times.', prompt: `What’s $${value.isInteger() && !value.isNegative() ? fmtR(value) : `(${fmtR(value)})`}^{${am}}$?`, answer: done.toNumber(), why: `${plain(answer)}.`, slip: [[value.toNumber() * am, 'That multiplied by the power. A power means times itself.']], after: answer }));
    }
  } else {
    answer = n(dec);
    add('The root isn’t a whole number, so use a decimal', `${base}^{${eText}} ${eqn(dec)}`);
    asks.push(askNum({ id: 'dec', teach: 'The root doesn’t come out evenly here, so give a decimal.', prompt: `What’s $${base}^{${eText}}$ to 2 decimal places?`, answer: dec, why: `About ${plain(n(dec))}.`, after: `≈ ${n(dec)}` }));
  }
  return {
    ok: true,
    answer: done ? answer : `≈ ${answer}`,
    answerPlain: plain(done ? answer : `≈ ${answer}`),
    steps: steps.length ? steps : [{ id: 's1', title: 'A power of 1 changes nothing', eq: `${base}^1 = ${fmtR(b)}` }],
    label,
    details: done && !done.isInteger() ? [{ label: 'As a decimal', value: n(done.toNumber()) }] : undefined,
    asks: asks.length ? asks : [askNum({ id: 'one', teach: 'A power of 1 means one copy.', prompt: `What’s ${plain(base)}¹?`, answer: b.toNumber(), why: 'One copy of it is itself.', after: answer })],
    guide: {
      goal: `Work out ${label}.`,
      idea: 'Powers that aren’t whole numbers still follow the same rules. A **negative** power means one over, and a **fraction** power means a root: the bottom is which root, the top is the power.',
      plan: ['Negative? Flip the base.', 'Fraction? Take the root (the bottom number).', 'Then raise it to the top number.'],
      watch: ['8^(2/3) isn’t 8 × 2/3.', 'Taking the root first keeps the numbers small.'],
      check: 'Type it on the scientific calculator with brackets round the power.',
    },
  };
}

const roots = [2, 3, 5, 6, 7, 10] as const;
const kit: KitDef = {
  modes: [
    {
      id: 'root', label: 'Simplify √', title: '√72 = 6√2, with letters too',
      fields: [KIND, { kind: 'expr', key: 'rad', label: 'Under the root', placeholder: '72', hint: 'A number, with letters if you like: 50x^3', reads: (v) => { const m = readMono(v.replace(/^[√∛]\s*\(?|\)$/g, ''), 'rad'); return `"root of " ${monoText(m)}`; } }],
      solve: simplifyRoot,
      examples: [{ c_root: '2', rad: '72' }, { c_root: '3', rad: '54' }, { c_root: '2', rad: '50x^3' }],
      make: (r, cur) => {
        const k = Number(cur.c_root ?? 2) || 2;
        const out = int(r, 2, k === 2 ? 9 : 4);
        const v = /[a-z]/i.test(cur.rad ?? '') ? `x^${int(r, 2, 7)}` : '';
        return { c_root: String(k), rad: `${out ** k * pick(r, roots)}${v}` };
      },
    },
    {
      id: 'sum', label: 'Add √', title: '3√8 + 5√2 − √18',
      fields: [{ kind: 'expr', key: 'sum', label: 'Roots to add or subtract', placeholder: '3√8 + 5√2 − √18', hint: 'Type sqrt for √.' }],
      solve: addRoots,
      examples: [{ sum: '3√8 + 5√2 − √18' }, { sum: '√12 + √27' }, { sum: '2√5 + √45 − √2' }],
      make: (r) => {
        const b = pick(r, [2, 3, 5]);
        const t = () => `${int(r, 1, 6) === 1 ? '' : int(r, 2, 6)}√${b * int(r, 1, 6) ** 2}`;
        return { sum: `${t()} ${pick(r, ['+', '−'])} ${t()} ${pick(r, ['+', '−'])} ${t()}` };
      },
    },
    {
      id: 'clear', label: 'Rationalize', title: 'Rationalize the denominator',
      fields: [{ kind: 'num', key: 'top', label: 'Top', placeholder: '6' }, { kind: 'num', key: 'p', label: 'Bottom: number', placeholder: '0', optional: true }, { kind: 'num', key: 'q', label: 'In front of √', placeholder: '1', optional: true }, { kind: 'num', key: 'r', label: 'Under the √', placeholder: '3' }],
      solve: rationalize,
      examples: [{ top: '6', r: '3' }, { top: '5', p: '2', q: '1', r: '3' }, { top: '4', p: '3', q: '−1', r: '5' }],
      make: (r, cur) => (has(cur, 'p') ? { top: String(int(r, 1, 9)), p: String(int(r, 1, 7)), q: String(pick(r, [1, -1, 2])), r: String(pick(r, roots)) } : { top: String(int(r, 1, 15)), p: '', q: String(int(r, 1, 3)), r: String(pick(r, roots)) }),
    },
    {
      id: 'rules', label: 'Rules', title: 'Simplify products, quotients and powers',
      fields: [{ kind: 'expr', key: 'mono', label: 'Expression', placeholder: '(2x^3)^2 · x^4', hint: 'Use ^ for powers, * and / to multiply and divide.' }],
      solve: rules,
      examples: [{ mono: '(2x^3)^2 * x^4' }, { mono: '12x^5y^2 / (4x^2y^6)' }, { mono: '(3a^2b)^3 / (9a^4)' }, { mono: 'x^-3 * x^5' }],
      make: (r) => pick(r, [
        () => ({ mono: `(${int(r, 2, 4)}x^${int(r, 2, 5)})^${int(r, 2, 3)} * x^${int(r, 2, 6)}` }),
        () => { const k = int(r, 2, 5); return { mono: `${k * int(r, 2, 5)}x^${int(r, 2, 8)}y^${int(r, 1, 5)} / (${k}x^${int(r, 2, 8)}y^${int(r, 2, 6)})` }; },
        () => ({ mono: `x^${-int(r, 2, 6)} * x^${int(r, 2, 9)} * y^${int(r, 2, 4)}` }),
      ])(),
    },
    {
      id: 'power', label: 'Powers', title: 'Negative and fraction powers of a number',
      fields: [{ kind: 'num', key: 'base', label: 'Base', placeholder: '8' }, { kind: 'num', key: 'exp', label: 'Power', placeholder: '2/3' }],
      solve: powerOf,
      examples: [{ base: '8', exp: '2/3' }, { base: '16', exp: '−3/4' }, { base: '2/5', exp: '−2' }],
      make: (r) => {
        const k = int(r, 2, 4);
        const b = int(r, 2, k === 2 ? 7 : k === 3 ? 5 : 3);
        return { base: String(b ** k), exp: `${pick(r, ['', '−'])}${int(r, 1, 3)}/${k}` };
      },
    },
  ],
  khan: [
    khan('unit', 'Exponents & radicals', 'https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:rational-exponents-radicals'),
  ],
};
export default kit;
