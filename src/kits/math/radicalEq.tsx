import { fmtR, type Markup } from '../../math/markup';
import { Rational } from '../../math/rational';
import { addPoly, degree, evalPoly, fmtPoly, mulPoly, scalePoly, subPoly, trimPoly, type Poly } from '../../math/poly';
import { askNum, askPick, eqn, fail, int, khan, n, np, pick, stepList, text, type Inputs, type KitDef, type KitOk } from '../kit';
import { Plot } from '../figures';
import { at, exact, graphText, polyOf, read, show, uses, type Node } from './expr';
import { plain } from './geo';
import { realRoots, rootIs, type Root } from './roots';

/** Equations with x under a root, or to a fraction power: isolate, raise both sides, and check for answers that don't count. */

const R = Rational.of;
/** c · (inside)^(up/down) */
interface Rad { c: Rational; p: Poly; up: number; down: number }
interface Side { rads: Rad[]; rest: Poly }

const isRoot = (e: Node): Omit<Rad, 'c'> | null => {
  const inside = (a: Node) => polyOf(a);
  if (e.t === 'fn' && (e.name === 'sqrt' || e.name === 'cbrt') && uses(e.a)) { const p = inside(e.a); return p && { p: trimPoly(p), up: 1, down: e.name === 'sqrt' ? 2 : 3 }; }
  if (e.t === 'bin' && e.op === '^' && uses(e.a)) {
    const k = exact(e.b);
    if (!k || k.isInteger() || k.d > 9n || k.n > 9n || k.n < -9n) return null;
    const p = inside(e.a);
    return p && { p: trimPoly(p), up: Number(k.n), down: Number(k.d) };
  }
  return null;
};
function collect(e: Node, c: Rational, out: Side): boolean {
  const p = polyOf(e);
  if (p) { out.rest = addPoly(out.rest, scalePoly(p, c)); return true; }
  const r = isRoot(e);
  if (r) {
    const same = out.rads.find((o) => o.up === r.up && o.down === r.down && degree(subPoly(o.p, r.p)) === 0 && (subPoly(o.p, r.p)[0] ?? R(0)).isZero());
    if (same) same.c = same.c.add(c);
    else out.rads.push({ c, ...r });
    return true;
  }
  if (e.t === 'neg') return collect(e.a, c.neg(), out);
  if (e.t === 'bin') {
    if (e.op === '+') return collect(e.a, c, out) && collect(e.b, c, out);
    if (e.op === '-') return collect(e.a, c, out) && collect(e.b, c.neg(), out);
    const [ka, kb] = [uses(e.a) ? null : exact(e.a), uses(e.b) ? null : exact(e.b)];
    if (e.op === '*') return ka ? collect(e.b, c.mul(ka), out) : kb ? collect(e.a, c.mul(kb), out) : false;
    if (e.op === '/') return kb && !kb.isZero() ? collect(e.a, c.div(kb), out) : false;
  }
  return false;
}

const radM = (r: Omit<Rad, 'c'>): Markup => (r.up === 1 ? (r.down === 2 ? `√{${fmtPoly(r.p)}}` : `""^${r.down}√{${fmtPoly(r.p)}}`) : `${r.p.length === 2 && r.p[0].isZero() && r.p[1].isOne() ? 'x' : `(${fmtPoly(r.p)})`}^{${r.up}"/"${r.down}}`);
const lead = (c: Rational): Markup => (c.isOne() ? '' : c.neg().isOne() ? '-' : fmtR(c));
const paren = (p: Poly): Markup => (degree(p) === 0 ? ((p[0] ?? R(0)).isNegative() || !(p[0] ?? R(0)).isInteger() ? `(${fmtPoly(p)})` : fmtPoly(p)) : p.filter((c) => !c.isZero()).length > 1 || (p[degree(p)] ?? R(1)).isNegative() ? `(${fmtPoly(p)})` : fmtPoly(p));
const powP = (p: Poly, k: number) => Array.from({ length: k - 1 }).reduce<Poly>((m) => mulPoly(m, p), p);
const NTH = (k: number) => (k === 2 ? 'square' : k === 3 ? 'cube' : `${k}th`);
const UP = (k: number) => (k === 2 ? 'Square both sides' : k === 3 ? 'Cube both sides' : `Raise both sides to the ${k}th`);

function solve(i: Inputs): KitOk {
  const src = text(i, 'eq', 'Type an equation, like √(x + 7) = x − 5.');
  const sides = src.split('=');
  if (sides.length !== 2 || !sides[0].trim() || !sides[1].trim()) fail('Type an equation with one equals sign.', 'eq');
  const [l, r] = sides.map((s) => read(s, 'eq'));
  const all: Side = { rads: [], rest: [R(0)] };
  if (!collect(l, R(1), all) || !collect(r, R(-1), all)) fail('UJI can solve these with roots of plain expressions, like √(2x + 3) or (x − 1)^(2/3).', 'eq');
  let rads = all.rads.filter((q) => !q.c.isZero());
  if (!rads.length) fail('There’s no x under a root there. The Equations tool does this kind.', 'eq');
  if (rads.length > 2 || (rads.length === 2 && rads.some((q) => q.up !== 1 || q.down !== 2) && !(all.rest.every((c) => c.isZero()) && rads[0].down === rads[1].down && rads[0].up === rads[1].up)) ) fail('That’s more roots than UJI can untangle. It does one root, or two square roots.', 'eq');
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const whole = `${show(l)} = ${show(r)}`;
  let poly: Poly = [];
  let cand: Root[] = [];
  let bothSigns = false;
  let never = '';

  /** c·root + rest = 0, with the root alone: isolate, raise, solve. */
  const single = (q: Rad, rest: Poly, first: boolean) => {
    const S = trimPoly(scalePoly(rest, R(-1).div(q.c)));
    const alone = `${radM(q)} = ${fmtPoly(S)}`;
    if (alone.replace(/\s/g, '') !== whole.replace(/\s/g, '') || !first) add('Get the root by itself', alone, 'Move everything else to the other side first.', first ? 'alone' : undefined);
    if (first) asks.push(askPick({ id: 'alone', teach: 'You can only undo a root when it’s **alone** on its side. So move everything else over first.', prompt: 'What’s the root equal to, once it’s alone?', context: whole, options: [plain(fmtPoly(S)), plain(fmtPoly(scalePoly(S, R(-1)))), plain(fmtPoly(addPoly(S, [R(2)])))], why: 'Do the same thing to both sides until only the root is left.', after: alone }));
    const k = degree(S) <= 0 ? S[0] ?? R(0) : null;
    if (k && k.isNegative() && (q.down % 2 === 0 || q.up % 2 === 0)) { never = q.down % 2 === 0 ? 'An even root is never negative, so there’s nothing to find.' : 'An even power is never negative, so there’s nothing to find.'; return; }
    if (q.up === 1) {
      poly = subPoly(q.p, powP(S, q.down));
      add(UP(q.down), `${fmtPoly(q.p)} = ${`${paren(S)}^${q.down} = ${fmtPoly(powP(S, q.down))}`}`, degree(S) > 0 && S.filter((c) => !c.isZero()).length > 1 ? 'Multiply the whole side by itself, not each piece.' : `That undoes the ${NTH(q.down)} root.`, 'raise');
      if (first) asks.push(degree(S) === 0
        ? askNum({ id: 'raise', teach: `A ${NTH(q.down)} root is undone by ${q.down === 2 ? 'squaring' : q.down === 3 ? 'cubing' : `the ${q.down}th power`}. Do it to **both** sides.`, prompt: 'What does the right side become?', context: alone, answer: evalPoly(powP(S, q.down), 0), why: `${np(evalPoly(S, 0))} to the power ${q.down}.`, after: `${fmtPoly(q.p)} = ${fmtPoly(powP(S, q.down))}` })
        : askPick({ id: 'raise', teach: `A ${NTH(q.down)} root is undone by ${q.down === 2 ? 'squaring' : 'raising to the power'}. The **whole** other side gets ${q.down === 2 ? 'squared' : 'raised'} too.`, prompt: 'What does the right side become?', context: alone, options: [plain(fmtPoly(powP(S, q.down))), plain(fmtPoly(S.map((c) => { let m = c; for (let j = 1; j < q.down; j++) m = m.mul(c); return m; }).flatMap((c, j) => (j === 0 ? [c] : [...Array(j * q.down - (j - 1) * q.down - 1).fill(R(0)), c])))), plain(fmtPoly(scalePoly(S, R(q.down))))], why: 'Multiply it out: the middle term counts.', wrong: 'Multiply the whole thing by itself. Don’t just square each piece.', after: `${fmtPoly(q.p)} = ${fmtPoly(powP(S, q.down))}` }));
    } else {
      // (…)^(m/n) = k
      if (!k) return void fail('With a power like 2/3, UJI needs a plain number on the other side.', 'eq');
      const [m, d] = [Math.abs(q.up), q.down];
      const base = q.up < 0 ? (k.isZero() ? fail('That can’t be 0: a negative power is 1 over something.', 'eq') : R(1).div(k)) : k;
      if (q.up < 0) add('A negative power means 1 over', `${radM({ ...q, up: m })} = ${fmtR(base)}`);
      const v = Math.sign(base.toNumber()) * Math.abs(base.toNumber()) ** (d / m);
      bothSigns = m % 2 === 0 && !base.isZero();
      const near = Math.round(v * 5040) / 5040;
      const exactV = Math.abs(near - v) < 1e-9 ? R(Math.round(v * 5040), 5040) : null;
      add(`Raise both sides to ${d}/${m}`, `${fmtPoly(q.p)} = ${bothSigns ? '±' : ''}${base.isInteger() && !base.isNegative() ? fmtR(base) : `(${fmtR(base)})`}^{${d}"/"${m}} ${exactV ? `= ${bothSigns ? '±' : ''}${fmtR(exactV)}` : `≈ ${bothSigns ? '±' : ''}${n(v)}`}`, bothSigns ? `Flipping the fraction undoes the power. The top number, ${m}, is even, so there’s a plus and a minus.` : 'Flipping the fraction undoes the power: the two multiply to 1.', 'raise');
      asks.push(askNum({ id: 'raise', teach: `To undo a power of ${m}/${d}, raise both sides to the **flipped** fraction, ${d}/${m}. That’s the ${m === 2 ? 'square' : m === 1 ? 'first' : NTH(m)} root, then the power ${d}.`, prompt: `What’s ${np(base.toNumber())} to the ${d}/${m}?${bothSigns ? ' (The positive one.)' : ''}`, answer: v, why: m === 1 ? 'Just the power.' : `Take the root first: it keeps the numbers small.`, after: `${fmtPoly(q.p)} = ${bothSigns ? '±' : ''}${exactV ? fmtR(exactV) : n(v)}` }));
      for (const s of bothSigns ? [1, -1] : [1]) {
        if (exactV) cand.push(...realRoots(subPoly(q.p, [s < 0 ? exactV.neg() : exactV])));
        else if (degree(q.p) === 1) { const x = (s * v - (q.p[0] ?? R(0)).toNumber()) / q.p[1].toNumber(); cand.push({ v: x, m: n(x), times: 1, rough: true }); }
        else fail('The numbers there don’t come out clean enough for UJI to finish.', 'eq');
      }
    }
  };

  if (rads.length === 1) single(rads[0], all.rest, true);
  else {
    const rest = trimPoly(all.rest);
    if (degree(rest) > 0) fail('With two roots, UJI needs just a number beside them.', 'eq');
    const S0 = rest[0] ?? R(0);
    // Put the simpler side on its own.
    rads = [...rads].sort((a, b) => degree(b.p) - degree(a.p) || b.c.toNumber() - a.c.toNumber());
    const [a, b] = rads;
    const [bc, s] = [b.c.neg().div(a.c), S0.neg().div(a.c)];
    const right = `${s.isZero() ? '' : fmtR(s)}${s.isZero() ? lead(bc) : bc.isNegative() ? ` - ${lead(bc.neg())}` : ` + ${lead(bc)}`}${radM(b)}`;
    add('One root on each side', `${radM(a)} = ${right}`, undefined, 'alone');
    asks.push(askPick({ id: 'alone', teach: 'With two roots, start by getting **one** of them alone. The other can wait.', prompt: 'What do you do next?', options: [a.down === 2 ? 'Square both sides' : 'Raise both sides to a power', 'Add the insides of the roots', 'Take the root of both sides'], why: 'Raising both sides undoes the root that’s alone.', after: `${radM(a)} = ${right}` }));
    if (s.isZero()) {
      let k = bc; for (let j = 1; j < a.down; j++) k = k.mul(bc);
      if (bc.isNegative() && a.down % 2 === 0) add('Notice the signs', '"a root = minus a root"', 'That only works if both are 0.');
      let [p, q] = [a.p, scalePoly(b.p, k)];
      if (a.up !== 1) [p, q] = [powP(a.p, Math.abs(a.up)), scalePoly(powP(b.p, Math.abs(b.up)), k)];
      poly = subPoly(p, q);
      add(UP(a.down), `${fmtPoly(p)} = ${fmtPoly(q)}`, undefined, 'raise');
    } else {
      // √P = s + b√Q → P = s² + b²Q + 2sb√Q
      const two = s.mul(bc).mul(R(2));
      const sq = addPoly([s.mul(s)], scalePoly(b.p, bc.mul(bc)));
      add('Square both sides', `${fmtPoly(a.p)} = ${fmtPoly(sq)} ${two.isNegative() ? '-' : '+'} ${lead(two.abs())}${radM(b)}`, `The right side has two pieces, so squaring makes a middle term: 2 · ${plain(fmtR(s))} · the root.`, 'raise');
      single({ c: two, p: b.p, up: 1, down: 2 }, subPoly(sq, a.p), false);
      asks.push(askNum({ id: 'mid', teach: 'Squaring (a + b) gives a² + **2ab** + b². The middle part still has a root in it, so you’ll square a second time.', prompt: 'What number is in front of the root that’s left?', context: `${fmtPoly(a.p)} = ${fmtPoly(sq)} "+ ?" ${radM(b)}`, answer: two.toNumber(), why: `2 · ${np(s.toNumber())} · ${np(bc.toNumber())}.`, after: `${fmtPoly(a.p)} = ${fmtPoly(sq)} ${two.isNegative() ? '-' : '+'} ${lead(two.abs())}${radM(b)}` }));
    }
  }
  if (!never && !cand.length && poly.length) {
    poly = trimPoly(poly);
    if (degree(poly) === 0 && (poly[0] ?? R(0)).isZero()) {
      const answer = '"True wherever both sides exist"';
      return { ok: true, answer, answerPlain: 'True wherever both sides exist', steps, label: plain(whole), asks, guide: GUIDE };
    }
    if (degree(poly) > 0) {
      if ((poly[degree(poly)] ?? R(1)).isNegative()) poly = scalePoly(poly, R(-1));
      if (degree(poly) > 1) add('Everything on one side', `${fmtPoly(poly)} = 0`);
      cand = realRoots(poly);
    }
  }
  const good = (v: number) => { const [a, b] = [at(l, v), at(r, v)]; return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a)); };
  // A root sitting right on the edge of its domain can come out as √(−1e−16).
  const works = (c: Root) => good(c.v) || good(c.v + 1e-10) || good(c.v - 1e-10);
  cand = cand.filter((c, k) => cand.findIndex((o) => Math.abs(o.v - c.v) < 1e-9) === k).sort((p, q) => p.v - q.v);
  const [ok, out] = [cand.filter(works), cand.filter((c) => !works(c))];
  if (cand.length) {
    add('Solve', cand.map((c) => rootIs(c)).join(',  '), undefined, 'x');
    asks.push(askNum({ id: 'x', teach: degree(poly) > 1 ? 'Now it’s a normal equation. Move everything to one side and factor, or use the quadratic formula.' : 'Now it’s a normal equation.', prompt: cand.length > 1 ? 'What’s the bigger of the two answers you get?' : 'What do you get for x?', context: poly.length && degree(poly) > 0 ? `${fmtPoly(poly)} = 0` : undefined, answer: cand[cand.length - 1].v, why: `It gives ${cand.map((c) => plain(c.m)).join(' and ')}.`, after: cand.map((c) => `x = ${c.m}`).join(',  ') }));
    for (const c of cand) {
      const show2 = (v: number) => (Number.isFinite(v) ? n(Number(v.toPrecision(10))) : '"not real"');
      const [a, b] = [at(l, c.v), at(r, c.v)];
      const yes = works(c);
      add(`Check x = ${plain(c.m)}`, yes ? `${show2(Number.isFinite(a) ? a : at(l, c.v + 1e-10))} = ${show2(Number.isFinite(b) ? b : at(r, c.v + 1e-10))}` : `${show2(a)} ≠ ${show2(b)}`, yes ? 'It works.' : 'It doesn’t work, so throw it out. Raising both sides to an even power can let in answers like this.', c === (out[0] ?? cand[0]) ? 'check' : undefined);
    }
    const t = out[0] ?? cand[cand.length - 1];
    asks.push(askPick({ id: 'check', teach: 'Squaring can **add answers that aren’t real ones**, because −3 and 3 have the same square. So always check in the first equation.', prompt: `Does x = ${plain(t.m)} work in the first equation?`, context: whole, options: works(t) ? ['Yes', 'No'] : ['No', 'Yes'], why: works(t) ? 'Both sides match.' : 'The two sides come out different.', after: ok.length ? ok.map((c) => rootIs(c)).join(',  ') : '"No solution"' }));
  } else add(never ? 'Stop here' : 'Solve', '"No solution"', never || 'No real number makes that true.');
  const answer: Markup = ok.length === 0 ? '"No solution"' : ok.map((c) => `x = ${c.m}`).join(',  ');
  const marks = cand.map((c) => c.v);
  const edges = all.rads.filter((q) => q.down % 2 === 0 && degree(q.p) === 1).map((q) => -(q.p[0] ?? R(0)).toNumber() / q.p[1].toNumber());
  const ends = [...marks, ...edges];
  const [lo, hi] = [Math.min(...(ends.length ? ends : [-4])), Math.max(...(ends.length ? ends : [4]))];
  const pad = Math.max(2, (hi - lo) * 0.35);
  const caption = out.length ? `${out.map((c) => `x = ${plain(c.m)}`).join(' and ')} ${out.length > 1 ? 'look' : 'looks'} like ${out.length > 1 ? 'answers' : 'an answer'}, but ${out.length > 1 ? 'don’t' : 'doesn’t'} work in the first equation.` : never || undefined;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: plain(whole), caption,
    details: [...(ok.some((c) => !c.r) ? [{ label: 'As decimals', value: ok.map((c) => `x ${eqn(c.v)}`).join(',  ') }] : []), ...(out.length ? [{ label: 'Extraneous', value: out.map((c) => `x = ${c.m}`).join(',  ') }] : [])],
    figure: <Plot label="Both sides as graphs. They meet at the answers." x={[lo - pad, hi + pad]} curves={[{ f: (x) => at(l, x) }, { f: (x) => at(r, x), tone: 'green' }]} points={ok.map((c) => ({ x: c.v, y: Number.isFinite(at(r, c.v)) ? at(r, c.v) : at(l, c.v), label: `x = ${plain(c.r ? c.m : n(c.v, 3))}`, tone: 'coral' }))} vlines={out.map((c) => ({ x: c.v, label: 'doesn’t work', tone: 'ink' }))} />,
    quantities: ok.map((c, k) => ({ key: `x${k}`, label: ok.length > 1 ? `Answer ${k + 1}` : 'x', symbol: 'x', value: c.v })),
    graph: { text: `y = ${graphText(l)}`, more: [`y = ${graphText(r)}`], points: ok.filter((c) => Number.isFinite(at(r, c.v))).map((c): [number, number] => [c.v, at(r, c.v)]) },
    asks, guide: GUIDE,
  };
}
const GUIDE: KitOk['guide'] = { goal: 'Find x, and make sure it really works.', idea: 'Get the root alone, then raise both sides to **undo** it. Squaring can let in fake answers, so the check isn’t optional.', plan: ['Get the root by itself.', 'Raise both sides to the matching power.', 'Solve what’s left.', 'Check every answer in the **first** equation.'], watch: ['(x − 5)² is x² − 10x + 25, not x² + 25.', 'A square root is never negative.'], check: 'Put each answer back into the first equation, not the squared one.' };

const kit: KitDef = {
  modes: [
    { id: 'solve', label: 'Solve', title: 'x under a root, or to a fraction power', solve, fields: [{ kind: 'expr', key: 'eq', label: 'Equation', wants: 'equation', placeholder: '√(x + 7) = x − 5', hint: 'sqrt(x + 7) and (x − 1)^(2/3) work too', reads: (v) => { try { const [a, b] = v.split('='); return b?.trim() ? `${show(read(a, 'eq'))} = ${show(read(b, 'eq'))}` : null; } catch { return null; } } }],
      examples: [{ eq: '√(x + 7) = x − 5' }, { eq: '√(2x + 3) − 1 = 4' }, { eq: '√(x + 5) − √x = 1' }, { eq: 'cbrt(x − 1) = 2' }, { eq: 'x^(2/3) = 16' }, { eq: '√(3x + 1) = √(x + 9)' }],
      make: (r) => { const kind = int(r, 0, 3); if (kind === 0) { const [a, s] = [int(r, 2, 6), int(r, 1, 5)]; return { eq: `√(x + ${s * s + s - a > 0 ? 0 : a}) = ${int(r, 2, 9)}` }; } if (kind === 1) { const [s, k] = [int(r, 1, 6), int(r, 1, 5)]; const x = s + k; return { eq: `√(x ${s * s - x >= 0 ? '+' : '−'} ${Math.abs(s * s - x)}) = x − ${k}` }; } if (kind === 2) { const [c, k] = [int(r, 2, 5), int(r, 2, 6)]; return { eq: `√(${c}x + ${int(r, 1, 9)}) + ${k} = ${k + int(r, 2, 8)}` }; } return { eq: `x^(${pick(r, ['2/3', '3/2'])}) = ${pick(r, [4, 9, 16, 25])}`.replace('3/2) = 4', '3/2) = 8').replace('3/2) = 9', '3/2) = 27').replace('3/2) = 16', '3/2) = 64').replace('3/2) = 25', '3/2) = 125') }; } },
  ],
  khan: [khan('unit', 'Algebra 2: Equations', 'https://www.khanacademy.org/math/algebra2')],
};
export default kit;
