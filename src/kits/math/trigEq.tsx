import type { Markup } from '../../math/markup';
import { fmtR } from '../../math/markup';
import { degree, scalePoly, trimPoly, type Poly } from '../../math/poly';
import { Rational } from '../../math/rational';
import { fmtSurd, sqrtRational, surdValue, type Surd } from '../../math/surd';
import { askNum, askPick, choiceOf, fail, int, khan, n, np, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot } from '../figures';
import { at, bin, graphText, num as numE, PI, polyOf, read, show, sub, uses, x as X, type Node } from './expr';
import { num1, zeros } from '../calculus/calc';
import { divSurd, mulSurd, plain, readSurd, surd } from './geo';
import { realRoots } from './roots';
import { addSC, argsOf, baseOf, divPoly, fmtSC, gcdPoly, inCos, inSin, isZeroSC, mulSC, polyIn, toFrac, zeroPoly, type SC } from './trigPoly';

/** Trig equations and identities, and the sum, double and half angle formulas. */

type Choice = Extract<KitField, { kind: 'choice' }>;
type T = 'sin' | 'cos' | 'tan';
const R = Rational.of;
const UNIT: Choice = { kind: 'choice', key: 'c_unit', label: 'Answers', options: [{ id: 'rad', label: '0 to 2π' }, { id: 'deg', label: '0° to 360°' }] };

const map = (e: Node, f: (n: Node) => Node): Node => {
  const g = e.t === 'neg' || e.t === 'fn' ? { ...e, a: map(e.a, f) } : e.t === 'bin' ? { ...e, a: map(e.a, f), b: map(e.b, f) } : e;
  return f(g);
};
const isTrig = (e: Node): e is Extract<Node, { t: 'fn' }> => e.t === 'fn' && (e.name === 'sin' || e.name === 'cos' || e.name === 'tan');
/** The same thing for x in degrees. */
const inDegrees = (e: Node) => map(e, (m) => (isTrig(m) ? { ...m, a: bin('*', m.a, bin('/', PI, numE(180))) } : m));
/** "sin 2x" and "2 sin x cos x" without brackets. */
const tidy = (s: string) => s.replace(/θ/g, 'x').replace(/\b(sin|cos|tan|sec|csc|cot)(²|³|\^\d)?\s+(\d*\s*[a-z])(?![a-z])/gi, (_, f: string, p: string, a: string) => `${f}${p ?? ''}(${a.replace(/\s/g, '')})`).replace(/\b(sin|cos|tan|sec|csc|cot)(²|³|\^\d)?(\d+x)\b/gi, '$1$2($3)');

/** One thing a trig function has to equal. */
interface Hit { f: T; v: number; m: Markup }
interface Plan { hits: Hit[]; numeric?: boolean }

function solve(i: Inputs): KitOk {
  const deg = choiceOf(UNIT, i) === 'deg';
  const src = tidy(text(i, 'eq', 'Type an equation, like 2 sin²x − sin x − 1 = 0.'));
  const sides = src.split('=');
  if (sides.length !== 2 || !sides[0].trim() || !sides[1].trim()) fail('Type an equation with one equals sign.', 'eq');
  const [l, r] = sides.map((s) => read(s, 'eq'));
  const all = sub(l, r);
  if (!uses(all)) fail('There’s no x in there to find.', 'eq');
  const args = argsOf(all);
  if (!args || !args.length) return fail('UJI solves equations where every x is inside a sin, cos or tan.', 'eq');
  const u = baseOf(args);
  if (!u) return fail('Those angles are too different to combine, like sin(2x) with sin(x + 1). Try the graph window for that one.', 'eq');
  const turn = deg ? 360 : 2 * Math.PI;
  const F = (v: number) => at(deg ? inDegrees(all) : all, v);
  const ang = (v: number): Markup => (deg ? `${n(Number(v.toPrecision(10)))}°` : num1(v).m);
  const U: Markup = `${Math.abs(u.k - 1) < 1e-12 ? '' : num1(u.k).m}x${Math.abs(u.p) < 1e-12 ? '' : ` ${u.p < 0 ? '-' : '+'} ${ang(Math.abs(u.p))}`}`.replace(/^\{1\/(\d+)\}x/, '{x/$1}').replace(/^\{(\d+)\/(\d+)\}x/, '{$1x/$2}');
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const whole = `${show(l)} = ${show(r)}`;
  let identity: Markup | null = null;
  let start: Markup = '';

  /** Solves a polynomial in sin u (or cos u, tan u). */
  const fromPoly = (p: Poly, f: T): Hit[] => {
    if (degree(p) === 0) return [];
    return realRoots(p).map((q) => ({ f, v: q.v, m: q.m }));
  };
  const plan = (): Plan => {
    // Only one kind of trig function, all at the same angle: it's a normal equation in that.
    const kinds = [...new Set(args.map((a) => a.name))] as T[];
    if (kinds.length === 1 && args.every((a) => Math.abs(a.k - u.k) < 1e-9)) {
      const f = kinds[0];
      const e = map(all, (m) => (isTrig(m) ? X : m));
      const p = polyOf(e);
      if (p) {
        const q = trimPoly(p[degree(p)].isNegative() ? scalePoly(p, R(-1)) : p);
        if (degree(q) > 1) { start = `${polyIn(q, f, U)} = 0`; add('Everything on one side', start, `It’s a normal equation in ${f}: think of ${f}(${plain(U)}) as one letter.`, 'side'); }
        return { hits: fromPoly(q, f) };
      }
      // √3 and friends in front: fine as long as it's a straight line in sin.
      const L = (v: number) => at(e, v);
      const [c0, c1] = [L(0), L(1) - L(0)];
      if (Number.isFinite(c0) && Number.isFinite(c1) && Math.abs(c1) > 1e-12 && Math.abs(L(3) - c0 - 3 * c1) < 1e-9) return { hits: [{ f, v: -c0 / c1, m: num1(-c0 / c1).m }] };
    }
    const q = toFrac(all, u);
    if (!q) return { hits: [], numeric: true };
    if (isZeroSC(addSC(q.n, new Map()))) { identity = '"True for every x"'; return { hits: [] }; }
    const [s, c] = [inSin(q.n), inCos(q.n)];
    if (zeroPoly(s.a) && zeroPoly(s.b)) { identity = '"True for every x"'; return { hits: [] }; }
    if (args.some((a) => Math.abs(a.k - u.k) > 1e-9)) add('Use the double angle formulas', `${fmtSC(q.n, U)} = 0`, 'So every angle is the same.', 'side');
    else if (q.d.size > 1 || !q.d.has('0,0')) add('Write it with sin and cos, and clear the bottom', `${fmtSC(q.n, U)} = 0`, 'tan is sin over cos. Any answer that makes the bottom 0 gets thrown out at the end.', 'side');
    else { const t = `${fmtSC(q.n, U)} = 0`; if (t !== whole) add('Everything on one side', t, undefined, 'side'); }
    const lead = (p: Poly) => (p[degree(p)].isNegative() ? scalePoly(p, R(-1)) : p);
    if (zeroPoly(s.b)) { start = `${polyIn(lead(s.a), 'sin', U)} = 0`; if ([...q.n.keys()].some((k) => !k.endsWith(',0'))) add('Swap cos² for 1 − sin²', start, 'Now there’s only sine.', 'swap'); return { hits: fromPoly(lead(s.a), 'sin') }; }
    if (zeroPoly(c.b)) { start = `${polyIn(lead(c.a), 'cos', U)} = 0`; if ([...q.n.keys()].some((k) => !k.startsWith('0,'))) add('Swap sin² for 1 − cos²', start, 'Now there’s only cosine.', 'swap'); return { hits: fromPoly(lead(c.a), 'cos') }; }
    if (zeroPoly(c.a)) { start = degree(c.b) ? `sin(${U}) (${polyIn(c.b, 'cos', U)}) = 0` : `sin(${U}) = 0`; add('Take out sin', start, 'One of the two pieces has to be 0. Don’t divide by sin: you’d lose answers.', 'swap'); return { hits: [{ f: 'sin', v: 0, m: '0' }, ...fromPoly(c.b, 'cos')] }; }
    if (zeroPoly(s.a)) { start = degree(s.b) ? `cos(${U}) (${polyIn(s.b, 'sin', U)}) = 0` : `cos(${U}) = 0`; add('Take out cos', start, 'One of the two pieces has to be 0. Don’t divide by cos: you’d lose answers.', 'swap'); return { hits: [{ f: 'cos', v: 0, m: '0' }, ...fromPoly(s.b, 'sin')] }; }
    // A shared factor: (sin − 1)(2cos − 1).
    for (const [w, f, g] of [[s, 'sin', 'cos'], [c, 'cos', 'sin']] as const) {
      const d = gcdPoly(w.a, w.b);
      if (degree(d) > 0) {
        const [a, b] = [divPoly(w.a, d)[0], divPoly(w.b, d)[0]];
        if (degree(a) === 0 && degree(b) === 0) { const rest: Poly = [a[0], b[0]]; start = `(${polyIn(d, f, U)})(${polyIn(rest, g, U)}) = 0`; add('Factor by grouping', start, 'One of the two pieces has to be 0.', 'swap'); return { hits: [...fromPoly(d, f), ...fromPoly(rest, g)] }; }
      }
    }
    // α sin² + β sin cos + δ: divide by cos² and it's a quadratic in tan.
    if (degree(s.b) === 1 && s.b[0].isZero() && degree(s.a) <= 2 && (s.a[1] ?? R(0)).isZero()) {
      const [al, be, de] = [s.a[2] ?? R(0), s.b[1], s.a[0]];
      const p = trimPoly([de, be, al.add(de)]);
      if (!al.add(de).isZero()) { start = `${polyIn(lead(p), 'tan', U)} = 0`; add('Divide by cos²', start, 'sin over cos is tan, so it’s a normal equation in tan.', 'swap'); return { hits: fromPoly(lead(p), 'tan') }; }
    }
    if (degree(s.a) <= 1 && degree(s.b) === 0) {
      const [a, b, d] = [s.a[1] ?? R(0), s.b[0], s.a[0]];
      if (d.isZero()) { const t = b.neg().div(a); start = `tan(${U}) = ${fmtR(t)}`; add('Divide by cos', start, 'sin over cos is tan. (cos can’t be 0 here: then sin would have to be 0 too, and they never both are.)', 'swap'); return { hits: [{ f: 'tan', v: t.toNumber(), m: fmtR(t) }] }; }
      const big = sqrtRational(a.mul(a).add(b.mul(b)));
      const phi = Math.atan2(b.toNumber(), a.toNumber());
      add('Join them into one wave', `${fmtSurd(big)} sin(${U} ${phi < 0 ? '-' : '+'} ${ang(Math.abs(deg ? (phi * 180) / Math.PI : phi))}) = ${fmtR(d.neg())}`, 'a sin + b cos is one sine, √(a² + b²) tall and slid along.', 'swap');
      return { hits: [], numeric: true };
    }
    return { hits: [], numeric: true };
  };
  const p = plan();
  if (identity) {
    const answer = '"True for every x"';
    return { ok: true, answer, answerPlain: 'True for every x', answerSize: 'xl', steps, label: plain(whole), caption: 'It’s an identity: both sides are always the same.', figure: <Plot label="Both sides, one on top of the other" x={[0, 2 * Math.PI]} curves={[{ f: (v) => at(l, v) }]} />, asks: [askPick({ id: 'id', teach: 'Sometimes both sides turn out to be the same thing written two ways.', prompt: 'If the two sides are always equal, how many answers are there?', options: ['Every x works', 'None', 'Just one'], why: 'It’s an identity.', after: answer })], guide: GUIDE };
  }
  const D = deg ? Math.PI / 180 : 1;
  let found: { v: number; m: Markup }[] = [];
  let general: { v: number; m: string }[] = [];
  const isNice = (v: number) => (deg ? Math.abs(v * 4 - Math.round(v * 4)) < 1e-7 : num1(v).exact);
  if (p.numeric) {
    const G = (v: number) => { const t = F(v); return Number.isFinite(t) ? t : NaN; };
    found = zeros(G, -turn * 1e-7, turn * (1 - 1e-7), 3600).filter((v) => v > -turn * 1e-6 && v < turn * (1 - 1e-6)).map((v) => { const w = Math.abs(v) < turn * 1e-6 ? 0 : v; return { v: w, m: ang(w) }; });
    add('Find where it crosses 0', found.length ? found.map((q) => `x ${isNice(q.v) ? '=' : '≈'} ${q.m}`).join(',  ') : '"never"', 'Read off the graph, then zoomed in.', 'x');
  } else {
    const uniq = p.hits.filter((h, k) => p.hits.findIndex((o) => o.f === h.f && Math.abs(o.v - h.v) < 1e-9) === k);
    const dead = uniq.filter((h) => h.f !== 'tan' && Math.abs(h.v) > 1 + 1e-9);
    const live = uniq.filter((h) => !dead.includes(h));
    if (!uniq.length) add('Solve it', '"no real answer"', 'No real number makes that true.');
    else add('So', uniq.map((h) => `${h.f}(${U}) = ${h.m}`).join('  "or"  '), dead.length ? `${dead.map((h) => `${h.f} = ${plain(h.m)}`).join(' and ')} can’t happen: sine and cosine stay between −1 and 1.` : undefined, 'u');
    if (uniq.length) {
      const h = [...uniq].sort((a, b) => b.v - a.v)[0];
      asks.push(askNum({ id: 'u', teach: start ? `Think of the trig part as one letter and solve it like any other equation: factor, or use the quadratic formula.` : 'Get the trig part by itself first, like any other equation.', prompt: uniq.length > 1 ? `What’s the biggest value you get for ${[...new Set(uniq.map((q) => q.f))].join(' or ')}?` : `What does ${h.f}(${plain(U)}) equal?`, context: start || whole, answer: h.v, why: `You get ${uniq.map((q) => plain(q.m)).join(' and ')}.`, after: uniq.map((q) => `${q.f}(${U}) = ${q.m}`).join('  "or"  ') }));
    }
    for (const h of live) {
      const base = (h.f === 'sin' ? Math.asin(Math.max(-1, Math.min(1, h.v))) : h.f === 'cos' ? Math.acos(Math.max(-1, Math.min(1, h.v))) : Math.atan(h.v)) / D;
      const half = turn / 2;
      const set = h.f === 'sin' ? [base, half - base] : h.f === 'cos' ? [base, -base] : [base];
      const every = h.f === 'tan' ? half : turn;
      const w = (v: number) => ((v % every) + every) % every;
      const same = (a: number, b: number) => { const d = Math.abs(w(a) - w(b)); return d < 1e-7 * turn || every - d < 1e-7 * turn; };
      const th = set.map((v) => { const k = w(v); return every - k < 1e-9 * turn ? 0 : k; }).filter((v, k, a) => a.findIndex((o) => same(o, v)) === k).sort((a, b) => a - b);
      const eq = th.every(isNice) ? '=' : '≈';
      const one = Math.abs(u.k - 1) < 1e-12 && Math.abs(u.p) < 1e-12;
      const listed = h.f === 'tan' ? [th[0], th[0] + half] : th;
      add(`When does ${h.f} equal ${plain(h.m)}?`, `${U} ${eq} ${listed.map(ang).join(',  ')}`, `${h.f === 'tan' ? 'Tangent repeats every half turn.' : Math.abs(h.v) > 1 - 1e-9 || (h.f === 'sin' && h.v === 0) ? 'Read it off the unit circle.' : h.f === 'sin' ? 'Sine is the height, so there are two spots: one on the right and one straight across.' : 'Cosine is how far across, so there are two spots: one on top and its reflection below.'}`, h === live[0] ? 'th' : undefined);
      if (h === live[0]) asks.push(askNum({ id: 'th', teach: `Now go from the value back to the angle, using the **unit circle** or the inverse button. There are usually two spots per turn.`, prompt: `What’s the smallest angle from 0 up where ${h.f} is ${plain(h.m)}?${deg ? ' (In degrees.)' : ' (In radians: π is fine.)'}`, answer: listed[0], places: 2, slip: [[deg ? (listed[0] * Math.PI) / 180 : (listed[0] * 180) / Math.PI, deg ? 'That’s in radians. Give degrees.' : 'That’s in degrees. Give radians.']], why: `The angles are ${listed.map((v) => plain(ang(v))).join(' and ')}.`, after: `${U} ${eq} ${listed.map(ang).join(',  ')}` }));
      for (const v of th) {
        const first = (v - u.p) / u.k;
        const gap = every / u.k;
        const p0 = ((first % gap) + gap) % gap;
        const nice = gap - p0 < 1e-9 * turn ? 0 : p0;
        general.push({ v: nice, m: `${ang(nice)} + ${ang(gap)}${deg ? '·n' : 'n'}` });
        for (let q = nice; q < turn - 1e-7 * turn; q += gap) if (!found.some((o) => Math.abs(o.v - q) < 1e-7 * turn)) found.push({ v: q, m: ang(q) });
      }
      if (!one && h === live[live.length - 1]) {
        add('Undo what’s inside', `${U} "goes up to" ${ang(u.k * turn + u.p)}`, Math.abs(u.k - 1) > 1e-12 ? `x goes around once, so ${plain(U)} goes around ${np(u.k)} times. Keep adding full turns, then get x alone.` : 'Get x alone, then add or take away a turn if it falls outside.', 'inside');
      }
    }
    found.sort((a, b) => a.v - b.v);
    const ok = found.filter((q) => { const y = F(q.v); return Number.isFinite(y) && Math.abs(y) < 1e-6; });
    if (ok.length < found.length) add('Throw out the ones that don’t work', found.filter((q) => !ok.includes(q)).map((q) => `x = ${q.m}`).join(',  '), 'They make the bottom of a fraction 0 in the first equation.');
    if (ok.length < found.length) general = [];
    found = ok;
  }
  const eq = found.every((q) => isNice(q.v)) ? '=' : '≈';
  const answer: Markup = found.length ? `x ${eq} ${found.map((q) => q.m).join(',  ')}` : '"No solution"';
  add(deg ? 'Answers from 0° to 360°' : 'Answers from 0 to 2π', answer, undefined, 'all');
  if (found.length) asks.push(askNum({ id: 'all', teach: Math.abs(u.k - 1) < 1e-12 ? 'Put all the angles together, and leave out repeats.' : `The inside goes around ${np(u.k)} times while x goes around once. So keep adding full turns, then undo the inside.`, prompt: `How many answers are there from 0 to ${deg ? '360°' : '2π'}? (Not counting ${deg ? '360°' : '2π'} itself.)`, answer: found.length, why: `${found.map((q) => plain(q.m)).join(', ')}.`, after: answer }));
  if (!asks.length) asks.push(askPick({ id: 'none', teach: 'Sine and cosine never go past 1 or below −1.', prompt: 'How many answers are there?', options: ['None', 'One', 'Two'], why: 'Nothing works.', after: answer }));
  const [LF, RF] = [(v: number) => at(deg ? inDegrees(l) : l, v), (v: number) => at(deg ? inDegrees(r) : r, v)];
  const every = [...new Set(general.sort((a, b) => a.v - b.v).map((g) => g.m))];
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: found.length > 3 ? 'lg' : 'xl', steps, label: `${plain(whole)}, ${deg ? '0° to 360°' : '0 to 2π'}`,
    details: found.length ? [...(every.length ? [{ label: 'Every answer', value: every.map((g) => `x = ${g}`).join(',  ') }] : []), ...(found.length && !deg ? [{ label: 'As decimals', value: found.map((q) => n(q.v)).join(',  ') }] : [])] : undefined,
    caption: found.length && every.length ? 'n is any whole number: add as many turns as you like.' : undefined,
    figure: <Plot label="Both sides as graphs. They meet at the answers." x={[-turn * 0.04, turn * 1.04]} y={range([LF, RF], turn)} curves={[{ f: LF }, { f: RF, tone: 'green' }]} points={found.map((q) => ({ x: q.v, y: RF(q.v), tone: 'coral' as const }))} />,
    graph: deg ? undefined : { text: `y = ${graphText(l)}`, more: [`y = ${graphText(r)}`], points: found.filter((q) => Number.isFinite(RF(q.v))).map((q): [number, number] => [q.v, RF(q.v)]) },
    quantities: found.slice(0, 6).map((q, k) => ({ key: `x${k}`, label: found.length > 1 ? `Answer ${k + 1}` : 'x', symbol: 'x', value: q.v, ...(deg ? { unit: '°', dim: 'angle' } : {}) })),
    asks, guide: GUIDE,
  };
}
/** Tall enough for both curves, without letting a tangent take over. */
function range(fs: ((v: number) => number)[], turn: number): [number, number] {
  const ys = fs.flatMap((f) => Array.from({ length: 200 }, (_, k) => f((turn * k) / 200))).filter((v) => Number.isFinite(v) && Math.abs(v) < 6);
  const [a, b] = [Math.min(...ys, -0.5), Math.max(...ys, 0.5)];
  return [a - (b - a) * 0.15, b + (b - a) * 0.15];
}
const GUIDE: KitOk['guide'] = { goal: 'Find every angle that makes it true.', idea: 'Two jobs. First solve for **sin, cos or tan** as if it were a letter. Then ask which **angles** have that value.', plan: ['Get everything in one trig function, using identities if you need to.', 'Solve for that function.', 'Find the angles on the unit circle.', 'If the inside isn’t just x, undo it last.'], watch: ['Never divide by sin x or cos x: you lose answers. Factor instead.', 'With 2x inside there are twice as many answers.', 'sin and cos can’t be more than 1.'], check: 'Put each angle back into the first equation.' };

// ─── Identities ────────────────────────────────────────────────────────

function identity(i: Inputs): KitOk {
  const src = tidy(text(i, 'eq', 'Type an identity to test, like tan x + cot x = sec x csc x.'));
  const sides = src.split('=');
  if (sides.length !== 2 || !sides[0].trim() || !sides[1].trim()) fail('Type both sides with an equals sign between them.', 'eq');
  const [l, r] = sides.map((s) => read(s, 'eq'));
  const args = argsOf(sub(l, r));
  if (!args || !args.length) return fail('Every x should be inside a trig function.', 'eq');
  const u = baseOf(args);
  const [a, b] = u ? [toFrac(l, u), toFrac(r, u)] : [null, null];
  if (!u || !a || !b) return fail('UJI proves identities made of sin, cos, tan and their flips, with whole-number powers.', 'eq');
  const U: Markup = `${Math.abs(u.k - 1) < 1e-12 ? '' : num1(u.k).m}x${Math.abs(u.p) < 1e-12 ? '' : ` ${u.p < 0 ? '-' : '+'} ${num1(Math.abs(u.p)).m}`}`.replace(/^\{1\/(\d+)\}x/, '{x/$1}');
  const { steps, add } = stepList();
  const frac = (f: { n: SC; d: SC }): Markup => { const d = fmtSC(f.d, U); return d === '1' ? fmtSC(f.n, U) : `{${fmtSC(f.n, U)}/${d}}`; };
  const whole = `${show(l)} = ${show(r)}`;
  const doubled = args.some((q) => Math.abs(Math.abs(q.k) - u.k) > 1e-9);
  add('Left side, in sin and cos', frac(a), doubled ? 'With the double angle formulas, so every angle is the same.' : 'tan is sin over cos; sec, csc and cot are flips.', 'l');
  add('Right side, in sin and cos', frac(b), undefined, 'r');
  const [p, q] = [mulSC(a.n, b.d), mulSC(b.n, a.d)];
  const flat = fmtSC(a.d, U) === fmtSC(b.d, U);
  if (!flat) add('Clear the bottoms: cross-multiply', `${fmtSC(p, U)}  "and"  ${fmtSC(q, U)}`, 'If these two match, so do the sides.', 'x');
  const norm = (m: SC) => { const s = inSin(m); const out: SC = new Map(); s.a.forEach((v, k) => !v.isZero() && out.set(`${k},0`, v)); s.b.forEach((v, k) => !v.isZero() && out.set(`${k},1`, v)); return out; };
  const [N, M] = [norm(flat ? a.n : p), norm(flat ? b.n : q)];
  const yes = isZeroSC(addSC(N, M, R(-1)));
  const [nm, mm] = [fmtSC(N, U), fmtSC(M, U)];
  add('Swap every cos² for 1 − sin²', yes ? `"both are"  ${nm}` : `${nm}  "against"  ${mm}`, yes ? 'The same thing, so the sides are always equal.' : 'Not the same, so it isn’t an identity.', 'same');
  let bad: { v: number; a: number; b: number } | null = null;
  if (!yes) for (const v of [Math.PI / 6, Math.PI / 4, Math.PI / 3, 1, 2, 0.5]) { const [y, z] = [at(l, v), at(r, v)]; if (Number.isFinite(y) && Number.isFinite(z) && Math.abs(y - z) > 1e-9) { bad = { v, a: y, b: z }; break; } }
  if (bad) add(`Try x = ${plain(num1(bad.v).m)}`, `${num1(bad.a).m} ≠ ${num1(bad.b).m}`, 'One miss is enough to sink an identity.');
  const answer: Markup = yes ? '"Yes, it’s an identity"' : '"Not an identity"';
  return {
    ok: true, answer, answerPlain: yes ? 'Yes, it’s an identity' : 'Not an identity', answerSize: 'xl', steps, label: `Is ${plain(whole)}?`,
    graph: { text: `y = ${graphText(l)}`, more: [`y = ${graphText(r)}`] },
    caption: yes ? 'The two sides are always equal (wherever both exist).' : bad ? `At x = ${plain(num1(bad.v).m)} the sides are ${np(bad.a)} and ${np(bad.b)}.` : undefined,
    figure: <Plot label={yes ? 'Both sides draw the same curve' : 'The two sides draw different curves'} x={[0, 2 * Math.PI]} y={range([(v) => at(l, v), (v) => at(r, v)], 2 * Math.PI)} curves={[{ f: (v) => at(l, v) }, { f: (v) => at(r, v), tone: 'coral', dash: true }]} />,
    asks: [
      askPick({ id: 'l', teach: 'When you’re stuck, turn everything into **sin and cos**. tan is sin/cos, sec is 1/cos, csc is 1/sin, cot is cos/sin.', prompt: 'Which side should you change?', options: ['Work on them separately, and see if they meet', 'Move things across the equals sign', 'Square both sides'], why: 'You’re trying to show they’re equal, so you can’t assume it yet.', after: `${frac(a)}  "and"  ${frac(b)}` }),
      askPick({ id: 'same', teach: 'The most useful identity of all: **sin² + cos² = 1**. It lets you swap cos² for 1 − sin².', prompt: 'After the swap, do the two sides match?', context: `${nm}  "and"  ${mm}`, options: yes ? ['Yes', 'No'] : ['No', 'Yes'], why: yes ? 'They’re the same.' : 'They’re different.', after: answer }),
    ],
    guide: { goal: 'Show the two sides are always equal, or find where they aren’t.', idea: 'An identity is true for **every** angle. Rewrite both sides in sin and cos, and use sin² + cos² = 1 until they match.', plan: ['Change everything to sin and cos.', 'Put each side over one bottom.', 'Use sin² + cos² = 1.'], watch: ['On paper, start from the messier side and turn it into the other one.', 'Don’t move things across the equals sign: that’s assuming what you want to prove.'], check: 'Try one angle, like 30°. If the sides differ, you’re done: it’s false.' },
  };
}

// ─── Sums, doubles and halves ──────────────────────────────────────────

const quadOf = (key: `c_${string}`, label: string): Choice => ({ kind: 'choice', key, label, options: [1, 2, 3, 4].map((q) => ({ id: String(q), label: ['I', 'II', 'III', 'IV'][q - 1] })) });
const fnOf = (key: `c_${string}`, label: string): Choice => ({ kind: 'choice', key, label, options: (['sin', 'cos', 'tan'] as T[]).map((id) => ({ id, label: id })) });
interface Tri { s: Surd; c: Surd; t: Surd | null; m: { first: Markup; note: string; other: Markup } }
/** All three values from one of them and the quadrant. */
function triOf(f: T, v: Surd, q: number, key: string, name: string): Tri {
  const [ss, cs] = [q <= 2 ? 1 : -1, q === 1 || q === 4 ? 1 : -1];
  const val = surdValue(v);
  const want = f === 'sin' ? ss : f === 'cos' ? cs : ss * cs;
  if (f !== 'tan' && Math.abs(val) > 1) fail(`${f} stays between −1 and 1.`, key);
  if (val !== 0 && Math.sign(val) !== want) fail(`In quadrant ${['I', 'II', 'III', 'IV'][q - 1]}, ${f} is ${want > 0 ? 'positive' : 'negative'}.`, key);
  const sq = v.c.mul(v.c).mul(R(v.r));
  const sign = (s: Surd, k: number): Surd => ({ c: k < 0 ? s.c.abs().neg() : s.c.abs(), r: s.r });
  if (f === 'tan') {
    const c = sign(sqrtRational(R(1).div(sq.add(R(1)))), cs);
    return { s: mulSurd(v, c), c, t: v, m: { first: `sec^2(${name}) = 1 + tan^2(${name}) = ${fmtR(sq.add(R(1)))}`, note: 'Then cos is 1 over sec, with the quadrant’s sign.', other: `cos ${name} = ${fmtSurd(c)},  sin ${name} = ${fmtSurd(mulSurd(v, c))}` } };
  }
  const o = sign(sqrtRational(R(1).sub(sq)), f === 'sin' ? cs : ss);
  const [s, c] = f === 'sin' ? [v, o] : [o, v];
  const g = f === 'sin' ? 'cos' : 'sin';
  return { s, c, t: c.c.isZero() ? null : divSurd(s, c), m: { first: `${g}^2(${name}) = 1 - ${f}^2(${name}) = ${fmtR(R(1).sub(sq))}`, note: `In quadrant ${['I', 'II', 'III', 'IV'][q - 1]}, ${g} is ${(f === 'sin' ? cs : ss) > 0 ? 'positive' : 'negative'}.`, other: `${g} ${name} = ${fmtSurd(o)}` } };
}
/** a√r + b√q over one bottom. */
function sumSurds(a: Surd, b: Surd): { m: Markup; v: number } {
  const v = surdValue(a) + surdValue(b);
  if (a.c.isZero()) return { m: fmtSurd(b), v };
  if (b.c.isZero()) return { m: fmtSurd(a), v };
  if (a.r === b.r) return { m: fmtSurd({ c: a.c.add(b.c), r: a.c.add(b.c).isZero() ? 1n : a.r }), v };
  const g = (x: bigint, y: bigint): bigint => (y === 0n ? x : g(y, x % y));
  const d = (a.c.d * b.c.d) / g(a.c.d, b.c.d);
  const [p, q] = [{ c: a.c.mul(R(d)), r: a.r }, { c: b.c.mul(R(d)), r: b.r }];
  const top = `${fmtSurd(p)} ${q.c.isNegative() ? '-' : '+'} ${fmtSurd({ c: q.c.abs(), r: q.r })}`;
  return { m: d === 1n ? top : `{${top}/${d}}`, v };
}
const B = (s: Surd): Markup => (s.c.isNegative() || !s.c.isInteger() ? `(${fmtSurd(s)})` : fmtSurd(s));

const [FA, QA, FB, QB] = [fnOf('c_f', 'You know'), quadOf('c_q', 'Quadrant'), fnOf('c_fb', 'and for B'), quadOf('c_qb', 'B’s quadrant')];
const GOAL: Choice = { kind: 'choice', key: 'c_goal', label: 'Find', options: [{ id: 'sin+', label: 'sin(A + B)' }, { id: 'sin-', label: 'sin(A − B)' }, { id: 'cos+', label: 'cos(A + B)' }, { id: 'cos-', label: 'cos(A − B)' }, { id: 'tan+', label: 'tan(A + B)' }, { id: 'tan-', label: 'tan(A − B)' }] };

function doubles(i: Inputs): KitOk {
  const f = choiceOf(FA, i) as T;
  const q = Number(choiceOf(QA, i));
  const v = readSurd(text(i, 'v', 'Type its value, like 3/5.'), 'v', 'The value');
  const t = triOf(f, v, q, 'v', 'θ');
  const { steps, add } = stepList();
  add('Get the other one', t.m.first, t.m.note, 'o');
  add('So', t.m.other);
  const s2 = mulSurd(mulSurd(surd(2), t.s), t.c);
  const c2 = R(1).sub(t.s.c.mul(t.s.c).mul(R(t.s.r)).mul(R(2)));
  add('Double angle: sin', `sin(2θ) = 2 sin θ cos θ = 2 · ${B(t.s)} · ${B(t.c)} = ${fmtSurd(s2)}`, undefined, 's2');
  add('Double angle: cos', `cos(2θ) = 1 - 2 sin^2 θ = ${fmtR(c2)}`, undefined, 'c2');
  const t2 = c2.isZero() ? null : divSurd(s2, surd(c2));
  add('Double angle: tan', t2 ? `tan(2θ) = {sin(2θ)/cos(2θ)} = ${fmtSurd(t2)}` : 'tan(2θ) = "undefined"');
  // θ/2 lies in quadrant I or II (or II or I…): half of quadrant q.
  const cv = surdValue(t.c);
  const half = (sign: 1 | -1): { m: Markup; v: number } => {
    const inside = t.c.r === 1n ? sqrtRational((sign < 0 ? R(1).sub(t.c.c) : R(1).add(t.c.c)).div(R(2))) : null;
    const val = Math.sqrt((1 + sign * cv) / 2);
    const neg = sign > 0 && q >= 3;
    return { m: inside ? `${neg ? '-' : ''}${fmtSurd(inside)}` : `${neg ? '-' : ''}√{{1 ${sign < 0 === t.c.c.isNegative() ? '+' : '-'} ${fmtSurd({ c: t.c.c.abs(), r: t.c.r })}/2}}`, v: neg ? -val : val };
  };
  const [hs, hc] = [half(-1), half(1)];
  add('Half angle', `sin({θ/2}) = √{{1 - cos θ/2}} = ${hs.m},   cos({θ/2}) = ${q >= 3 ? '-' : ''}√{{1 + cos θ/2}} = ${hc.m}`, `θ is in quadrant ${['I', 'II', 'III', 'IV'][q - 1]} (from 0° to 360°), so half of it is in quadrant ${q <= 2 ? 'I' : 'II'}.`, 'h');
  const answer = `sin(2θ) = ${fmtSurd(s2)},  cos(2θ) = ${fmtR(c2)}`;
  const th = (() => { const a = Math.atan2(surdValue(t.s), cv); return ((a * 180) / Math.PI + 360) % 360; })();
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `${f} θ = ${plain(fmtSurd(v))}, quadrant ${['I', 'II', 'III', 'IV'][q - 1]}`,
    caption: `θ is about ${np(Number(th.toFixed(1)))}°, so 2θ is about ${np(Number((2 * th).toFixed(1)))}°.`,
    details: [{ label: 'tan(2θ)', value: t2 ? fmtSurd(t2) : '"undefined"' }, { label: 'sin θ, cos θ, tan θ', value: `${fmtSurd(t.s)},  ${fmtSurd(t.c)},  ${t.t ? fmtSurd(t.t) : '"undefined"'}` }, { label: 'Half angle', value: `sin = ${hs.m},  cos = ${hc.m}` }],
    quantities: [{ key: 's2', label: 'sin 2θ', symbol: 'sin 2θ', value: surdValue(s2) }, { key: 'c2', label: 'cos 2θ', symbol: 'cos 2θ', value: c2.toNumber() }],
    asks: [
      askNum({ id: 'o', teach: f === 'tan' ? 'tan gives you the shape of the triangle. Use 1 + tan² = sec² to get cos.' : '**sin² + cos² = 1** gives you the other one. The quadrant decides its sign.', prompt: `What’s ${f === 'cos' ? 'sin' : 'cos'} θ?`, answer: surdValue(f === 'cos' ? t.s : t.c), why: t.m.note, after: t.m.other }),
      askNum({ id: 's2', teach: 'Doubling the angle doesn’t double the sine. The formula is **sin 2θ = 2 sin θ cos θ**.', prompt: 'What’s sin 2θ?', context: `2 · ${B(t.s)} · ${B(t.c)}`, answer: surdValue(s2), slip: [[2 * surdValue(t.s), 'That’s twice sin θ. Multiply by cos θ too.']], why: 'Multiply all three.', after: `sin(2θ) = ${fmtSurd(s2)}` }),
      askNum({ id: 'c2', teach: '**cos 2θ = 1 − 2 sin² θ** (or 2 cos² θ − 1, or cos² θ − sin² θ: all the same).', prompt: 'What’s cos 2θ?', answer: c2.toNumber(), why: '1 minus twice sin squared.', after: `cos(2θ) = ${fmtR(c2)}` }),
      askNum({ id: 'h', teach: 'Half angles come from the same formula, turned around: **sin(θ/2) = √((1 − cos θ)/2)**.', prompt: 'What’s sin(θ/2)?', answer: hs.v, why: 'Put cos θ in, halve, then the root.', after: `sin({θ/2}) = ${hs.m}` }),
    ],
    guide: { goal: 'Find sin, cos and tan of 2θ and θ/2.', idea: 'You don’t need the angle itself. One trig value and the **quadrant** give the rest.', plan: ['Get the missing one from sin² + cos² = 1.', 'Fix its sign with the quadrant.', 'Use the formulas.'], watch: ['sin 2θ isn’t 2 sin θ.', 'Get the sign right first: everything else depends on it.'], check: 'sin² 2θ + cos² 2θ should come to 1.' },
  };
}

function sums(i: Inputs): KitOk {
  const goal = choiceOf(GOAL, i);
  const [g, op] = [goal.slice(0, 3) as T, goal[3] as '+' | '-'];
  const [fa, fb] = [choiceOf(FA, i) as T, choiceOf(FB, i) as T];
  const [qa, qb] = [Number(choiceOf(QA, i)), Number(choiceOf(QB, i))];
  const [va, vb] = [readSurd(text(i, 'v', 'Type A’s value, like 3/5.'), 'v', 'A’s value'), readSurd(text(i, 'w', 'Type B’s value, like 5/13.'), 'w', 'B’s value')];
  const [A, Bt] = [triOf(fa, va, qa, 'v', 'A'), triOf(fb, vb, qb, 'w', 'B')];
  const { steps, add } = stepList();
  add('The rest of A', A.m.first, A.m.note, 'a');
  add('So', A.m.other);
  add('The rest of B', Bt.m.first, Bt.m.note);
  add('So', Bt.m.other);
  const neg = (s: Surd): Surd => ({ c: s.c.neg(), r: s.r });
  const flip = op === '-' ? '+' : '-';
  const [sin, cos] = [sumSurds(mulSurd(A.s, Bt.c), op === '+' ? mulSurd(A.c, Bt.s) : neg(mulSurd(A.c, Bt.s))), sumSurds(mulSurd(A.c, Bt.c), op === '+' ? neg(mulSurd(A.s, Bt.s)) : mulSurd(A.s, Bt.s))];
  const name = `(A ${op} B)`;
  let out = g === 'sin' ? sin : cos;
  if (g === 'sin') { add('The formula', `sin${name} = sin A cos B ${op} cos A sin B`, 'The sign in the middle matches.', 'f'); add('Put them in', `${B(A.s)} · ${B(Bt.c)} ${op} ${B(A.c)} · ${B(Bt.s)} = ${sin.m}`, undefined, 'v'); }
  else if (g === 'cos') { add('The formula', `cos${name} = cos A cos B ${flip} sin A sin B`, 'For cosine the sign in the middle flips.', 'f'); add('Put them in', `${B(A.c)} · ${B(Bt.c)} ${flip} ${B(A.s)} · ${B(Bt.s)} = ${cos.m}`, undefined, 'v'); }
  else {
    if (Math.abs(cos.v) < 1e-12) fail(`tan${plain(name)} is undefined there: cos${plain(name)} is 0.`, 'v');
    const tv = sin.v / cos.v;
    out = { m: num1(tv).m, v: tv };
    add('The formula', `tan${name} = {tan A ${op} tan B/1 ${flip} tan A tan B}`, 'Same sign on top, flipped on the bottom.', 'f');
    if (A.t && Bt.t) add('Put them in', `{${B(A.t)} ${op} ${B(Bt.t)}/1 ${flip} ${B(A.t)} · ${B(Bt.t)}} ${num1(tv).exact ? '=' : '≈'} ${out.m}`, undefined, 'v');
    else add('One of the tangents is undefined, so use sin over cos', `{${sin.m}/${cos.m}} ${num1(tv).exact ? '=' : '≈'} ${out.m}`, undefined, 'v');
  }
  const eq = g === 'tan' && !num1(out.v).exact ? '≈' : '=';
  const answer = `${g}${name} ${eq} ${out.m}`;
  const right = g === 'sin' ? `sin A cos B ${op === '+' ? '+' : '−'} cos A sin B` : g === 'cos' ? `cos A cos B ${op === '+' ? '−' : '+'} sin A sin B` : op === '+' ? '(tan A + tan B) / (1 − tan A tan B)' : '(tan A − tan B) / (1 + tan A tan B)';
  const wrong = g === 'sin' ? ['sin A + sin B', `cos A cos B ${op === '+' ? '−' : '+'} sin A sin B`] : g === 'cos' ? ['cos A + cos B', `sin A cos B ${op === '+' ? '+' : '−'} cos A sin B`] : ['tan A + tan B', op === '+' ? '(tan A − tan B) / (1 + tan A tan B)' : '(tan A + tan B) / (1 − tan A tan B)'];
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: `${g}(A ${op === '+' ? '+' : '−'} B) from ${fa} A = ${plain(fmtSurd(va))}, ${fb} B = ${plain(fmtSurd(vb))}`,
    details: [{ label: 'About', value: n(out.v) }, { label: 'A: sin, cos', value: `${fmtSurd(A.s)},  ${fmtSurd(A.c)}` }, { label: 'B: sin, cos', value: `${fmtSurd(Bt.s)},  ${fmtSurd(Bt.c)}` }],
    quantities: [{ key: 'v', label: `${g}(A ${op} B)`, symbol: g, value: out.v }],
    asks: [
      askNum({ id: 'a', teach: 'You need **both** sin and cos of each angle. Get the missing ones from sin² + cos² = 1, with the sign from the quadrant.', prompt: `What’s ${fa === 'cos' ? 'sin' : 'cos'} A?`, answer: surdValue(fa === 'cos' ? A.s : A.c), why: A.m.note, after: A.m.other }),
      askPick({ id: 'f', teach: 'You can’t just add the sines. Sine keeps the sign and **mixes** sin and cos. Cosine keeps them together and **flips** the sign.', prompt: `What’s ${g}(A ${op === '+' ? '+' : '−'} B)?`, options: [right, ...wrong], why: 'That’s the formula to remember.', after: `"${right}"` }),
      askNum({ id: 'v', teach: 'Now put the four numbers in.', prompt: 'What does it come to? (A decimal is fine.)', answer: out.v, why: 'Multiply each pair, then combine.', after: answer }),
    ],
    guide: { goal: `Find ${g} of a ${op === '+' ? 'sum' : 'difference'} without knowing the angles.`, idea: 'Each formula mixes the sines and cosines of the two angles. So get all four first.', plan: ['Find the missing sin or cos of A.', 'Same for B.', 'Put them in the formula.'], watch: ['sin(A + B) isn’t sin A + sin B.', 'In the cos formula, the sign flips.'], check: 'The answer has to be between −1 and 1 for sin and cos.' },
  };
}

const EQ = (placeholder: string): KitField => ({ kind: 'expr', key: 'eq', label: 'Equation', wants: 'equation', placeholder, reads: (v) => { try { const [a, b] = tidy(v).split('='); return b?.trim() ? `${show(read(a, 'eq'))} = ${show(read(b, 'eq'))}` : null; } catch { return null; } } });
const TRIPLES = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]];
const IDS = ['tan x + cot x = sec x csc x', '(1 − cos x)(1 + cos x) = sin^2 x', 'sin 2x = 2 sin x cos x', '1 + tan^2 x = sec^2 x', 'cos 2x = 1 − 2 sin^2 x', 'sin x/(1 + cos x) = (1 − cos x)/sin x', '(sin x + cos x)^2 = 1 + sin 2x', '(sin x + cos x)^2 = 1', 'cos^4 x − sin^4 x = cos 2x', 'sec x − cos x = sin x tan x'];
const EQS = ['2 sin x − 1 = 0', '2 sin^2 x − sin x − 1 = 0', '2 cos^2 x + 3 cos x + 1 = 0', 'tan^2 x − 3 = 0', 'sin 2x = cos x', '2 cos^2 x + sin x = 1', 'sin x = cos x', '2 sin 3x = 1', 'cos 2x = cos x', '4 sin^2 x − 3 = 0', '2 sin x cos x − sin x = 0', 'tan x + 1 = 0', '2 cos 2x + 1 = 0'];
const kit: KitDef = {
  modes: [
    { id: 'solve', label: 'Solve', title: 'Every angle that makes it true', solve, fields: [UNIT, EQ('2 sin²x − sin x − 1 = 0')], examples: [{ eq: '2 sin^2 x − sin x − 1 = 0' }, { eq: 'sin 2x = cos x' }, { eq: '2 cos 3x = √3' }, { eq: '2 cos^2 x + sin x = 1' }, { c_unit: 'deg', eq: '3 sin x − 1 = 0' }], make: (r) => ({ eq: pick(r, EQS) }) },
    { id: 'id', label: 'Identity?', title: 'Prove it, or find where it fails', solve: identity, fields: [EQ('tan x + cot x = sec x csc x')], examples: IDS.slice(0, 3).map((eq) => ({ eq })), make: (r) => ({ eq: pick(r, IDS) }) },
    { id: 'double', label: 'Double & half', title: 'sin 2θ, cos 2θ, sin θ/2 from one value', solve: doubles, fields: [FA, QA, { kind: 'expr', key: 'v', label: 'It equals', placeholder: '3/5' }], examples: [{ v: '3/5' }, { c_f: 'cos', c_q: '3', v: '−5/13' }, { c_f: 'tan', c_q: '2', v: '−3/4' }], make: (r) => { const [a, b, c] = pick(r, TRIPLES); const q = int(r, 1, 4); const f = pick(r, ['sin', 'cos', 'tan']); const s = (f === 'sin' ? q <= 2 : f === 'cos' ? q === 1 || q === 4 : q % 2 === 1) ? '' : '−'; return { c_f: f, c_q: String(q), v: f === 'tan' ? `${s}${a}/${b}` : `${s}${a}/${c}` }; } },
    { id: 'sum', label: 'Sum', title: 'sin(A + B) and the rest', solve: sums, fields: [GOAL, { ...FA, label: 'For A you know' }, { ...QA, label: 'A’s quadrant' }, { kind: 'expr', key: 'v', label: 'A’s value', placeholder: '3/5' }, FB, QB, { kind: 'expr', key: 'w', label: 'B’s value', placeholder: '5/13' }], examples: [{ v: '3/5', c_fb: 'cos', w: '5/13' }, { c_goal: 'cos-', v: '4/5', c_q: '2', c_fb: 'sin', w: '−5/13', c_qb: '3' }, { c_goal: 'tan+', c_f: 'tan', v: '1/2', c_fb: 'tan', w: '1/3' }], make: (r) => { const [p, q] = [pick(r, TRIPLES), pick(r, TRIPLES)]; return { c_goal: pick(r, GOAL.options).id, c_f: 'sin', c_q: '1', v: `${p[0]}/${p[2]}`, c_fb: 'cos', c_qb: '1', w: `${q[0]}/${q[2]}` }; } },
  ],
  khan: [khan('unit', 'Trigonometry', 'https://www.khanacademy.org/math/algebra2/x2ec2f6f830c9fb89:trig')],
};
export default kit;
