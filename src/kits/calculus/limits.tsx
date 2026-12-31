import type { Markup } from '../../math/markup';
import { fmtR, toPlain } from '../../math/markup';
import { Rational } from '../../math/rational';
import { degree, evalPolyExact, fmtPoly, trimPoly, type Poly } from '../../math/poly';
import { askNum, askPick, fail, int, khan, n, nz, pick, stepList, text, type Inputs, type KitDef, type KitOk } from '../kit';
import { add as plus, derive, div, graphText as graphOf, mul, num, size, simplify as tidy, sub } from '../math/expr';
import { plain } from '../math/geo';
import { Plot } from '../figures';
import { at, exact, eqv, fnBox, num1, point, polyOf, read, rule, show, valueAt, windowOf, type Node } from './calc';

/** Limits: put it in, factor, conjugates, L'Hôpital, and what happens far away, with the numbers close by to back it up. */

type End = { kind: 'num'; m: Markup; v: number; exact: boolean } | { kind: 'inf'; sign: 1 | -1 } | { kind: 'none' };
const E = 1e-12;
const inf = (s: number): Markup => (s < 0 ? '-∞' : '∞');
const endM = (e: End): Markup => (e.kind === 'num' ? e.m : e.kind === 'inf' ? inf(e.sign) : '"doesn’t exist"');

/** The value just by looking: numbers closer and closer in. */
function near(f: Node, a: number, side: 1 | -1): End {
  const far = !Number.isFinite(a);
  const xs = far ? [1e2, 1e3, 1e4, 1e5, 1e6].map((v) => (a > 0 ? v : -v)) : [1e-2, 1e-3, 1e-4, 1e-5, 1e-6].map((h) => a + side * h * Math.max(1, Math.abs(a)));
  const ys = xs.map((x) => at(f, x));
  if (ys.slice(0, 3).some(Number.isNaN)) return { kind: 'none' };
  const big = ys.filter((y) => !Number.isNaN(y));
  const last = big[big.length - 1];
  // Growing without stopping: bigger every time, one sign. Even ln x grows, just slowly.
  if (big.every((y, j) => !j || Math.abs(y) > Math.abs(big[j - 1]) * 1.02 || !Number.isFinite(y)) && Math.sign(big[0]) === Math.sign(last) && (Math.abs(last) > 1e3 || !Number.isFinite(last) || Math.abs(last - big[big.length - 2]) > 0.5 * Math.abs(big[1] - big[0]))) return { kind: 'inf', sign: last > 0 ? 1 : -1 };
  // The steadiest pair wins: too close in, rounding takes over.
  let best = { gap: Infinity, v: NaN };
  for (let j = 1; j < ys.length; j++) { const gap = Math.abs(ys[j] - ys[j - 1]); if (gap <= best.gap) best = { gap, v: ys[j] }; }
  if (!(best.gap < 2e-3 * Math.max(1, Math.abs(best.v)))) return { kind: 'none' };
  // One more check, away from tidy powers of ten: sin(1/x) can look settled by luck.
  const extra = far ? [3.7e4, 2.9e5].map((v) => (a > 0 ? v : -v)) : [3.7e-4, 2.9e-5].map((h) => a + side * h * Math.max(1, Math.abs(a)));
  if (extra.some((x) => !(Math.abs(at(f, x) - best.v) < 2e-2 * Math.max(1, Math.abs(best.v))))) return { kind: 'none' };
  const v = Math.abs(best.v) < 3 * best.gap + 1e-9 ? 0 : best.v;
  const snap = [v, Math.E, 1 / Math.E, Math.E ** 2].find((c, j) => j && Math.abs(c - v) < 1e-4);
  if (snap) return { kind: 'num', m: snap === Math.E ? 'e' : snap > 3 ? 'e^2' : '{1/e}', v: snap, exact: true };
  const round = Number(v.toPrecision(5));
  const q = num1(Math.abs(round - v) < 1e-4 * Math.max(1, Math.abs(v)) ? round : v);
  return { kind: 'num', ...q };
}
const same = (p: End, q: End) => p.kind === q.kind && (p.kind === 'num' && q.kind === 'num' ? Math.abs(p.v - q.v) < 2e-3 * Math.max(1, Math.abs(p.v)) : p.kind === 'inf' && q.kind === 'inf' ? p.sign === q.sign : true);

/** Divides out (x − a), with nothing left over. */
function outOf(p: Poly, a: Rational): Poly {
  const q: Rational[] = [];
  let carry = Rational.ZERO;
  for (let k = degree(p); k >= 1; k--) { carry = (p[k] ?? Rational.ZERO).add(carry.mul(a)); q[k - 1] = carry; }
  return trimPoly(q);
}
const minusA = (a: Rational): Markup => (a.isZero() ? 'x' : `(x ${a.isNegative() ? '+' : '-'} ${fmtR(a.abs())})`);
const inB = (p: Poly): Markup => { const m = fmtPoly(p); return degree(p) < 1 ? m : p.filter((c) => !c.isZero()).length > 1 ? `(${m})` : m; };
const times = (k: number, a: Rational, q: Poly): Markup => { const f = k > 1 ? `${minusA(a)}^{${k}}` : minusA(a); return q.length === 1 && q[0].isOne() ? f : degree(q) < 1 ? `${fmtR(q[0])}${f}` : `${f}${inB(q)}`; };
/** Pulls the square root out of A − √B or √A − √B: (A − B)(A + B). */
function conjugate(t: Node): { with: Node; top: Node } | null {
  if (t.t !== 'bin' || (t.op !== '-' && t.op !== '+')) return null;
  const root = (q: Node): boolean => (q.t === 'fn' && q.name === 'sqrt') || (q.t === 'bin' && q.op === '*' && (root(q.a) || root(q.b)));
  if (!root(t.a) && !root(t.b)) return null;
  const other = t.op === '-' ? plus(t.a, t.b) : sub(t.a, t.b);
  const sq = (q: Node): Node => (q.t === 'fn' && q.name === 'sqrt' ? q.a : q.t === 'bin' && q.op === '*' ? mul(sq(q.a), sq(q.b)) : mul(q, q));
  return { with: other, top: tidy(sub(sq(t.a), sq(t.b)), true) };
}

function limit(i: Inputs): KitOk {
  const f = read(text(i, 'f', 'Type the function first.'), 'f');
  const raw = text(i, 'a', 'What does x get close to?').replace(/[−–]/g, '-').replace(/\s/g, '').toLowerCase();
  const far = /^\+?(∞|inf(inity)?|oo)$/.test(raw) ? 1 : /^-(∞|inf(inity)?|oo)$/.test(raw) ? -1 : 0;
  const p = far ? null : point(i, 'a', 'the number x gets close to');
  const a = far ? far * Infinity : at(p!, 0);
  const aM = far ? inf(far) : show(p!);
  const side = far ? '' : i.c_side === 'left' ? '^-' : i.c_side === 'right' ? '^+' : '';
  const lim: Markup = `lim_{x→${aM}${side}}`;
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const title = `${lim} ${f.t === 'bin' && (f.op === '+' || f.op === '-') ? `(${show(f)})` : show(f)}`;

  const [left, right] = far ? [near(f, a, 1), near(f, a, 1)] : [near(f, a, -1), near(f, a, 1)];
  const oneSided = !far && i.c_side === 'left' ? left : !far && i.c_side === 'right' ? right : null;
  const seen: End = oneSided ?? (same(left, right) ? left : { kind: 'none' });
  // √x at 0: nothing on the left to come from, which is fine at the edge of where it lives.
  if (!far && !oneSided && left.kind === 'none' && right.kind !== 'none' && Number.isNaN(at(f, a - 1e-3))) return fail(`There’s nothing to the left of ${plain(aM)} here, so only the right side has a limit. Pick “From the right”.`, 'a');
  if (!far && !oneSided && right.kind === 'none' && left.kind !== 'none' && Number.isNaN(at(f, a + 1e-3))) return fail(`There’s nothing to the right of ${plain(aM)} here, so only the left side has a limit. Pick “From the left”.`, 'a');

  let end: End | null = null;
  let first = '';
  let how = '';
  const settle = (e: End) => { if (same(e, seen)) end = e; };
  const quotient = f.t === 'bin' && f.op === '/' ? f : null;
  const here = p ? at(f, a) : NaN;

  // 1. Just put it in.
  if (p && Number.isFinite(here) && (!quotient || Math.abs(at(quotient.b, a)) > E)) {
    const v = valueAt(f, p);
    if (seen.kind === 'num' && Math.abs(seen.v - here) < 2e-3 * Math.max(1, Math.abs(here))) {
      first = 'A number: that’s the answer';
      how = 'Nothing: just put it in';
      add(`Put x = ${plain(aM)} in`, `f(${aM}) ${eqv(v)}`, 'It gives a real number and the graph has no gap there, so that’s the limit.', 'first');
      settle({ kind: 'num', ...v });
    }
  }
  if (!end && quotient && seen.kind !== 'none') {
    let [t, b] = [quotient.a, quotient.b];
    const val = (q: Node): End => (p ? { kind: 'num', m: '', v: at(q, a), exact: true } : near(q, a, 1));
    const zero = (e: End) => e.kind === 'num' && Math.abs(e.v) < 1e-9;
    const [T, B] = [val(t), val(b)];
    const polys = [polyOf(t), polyOf(b)] as const;
    const A = p && exact(p);
    if (far && polys[0] && polys[1]) {
      const [P, Q] = [trimPoly(polys[0]), trimPoly(polys[1])];
      const [dp, dq] = [degree(P), degree(Q)];
      const lead = (q: Poly, k: number): Markup => fmtPoly(Array.from({ length: k + 1 }, (_, j) => (j === k ? q[k] : Rational.ZERO)));
      first = '∞/∞: that doesn’t say anything yet';
      how = 'Compare the biggest powers';
      add('Far away, only the biggest powers matter', `{${fmtPoly(P)}/${fmtPoly(Q)}} ≈ {${lead(P, dp)}/${lead(Q, dq)}}`, 'Everything smaller is tiny next to them.', 'how');
      const c = P[dp].div(Q[dq]);
      if (dp < dq) { add('The bottom grows faster', `{${lead(P, dp)}/${lead(Q, dq)}} → 0`, 'A bigger and bigger bottom squeezes it down to 0.', 'out'); settle({ kind: 'num', m: '0', v: 0, exact: true }); }
      else if (dp === dq) { add('Same power, so it cancels', `{${lead(P, dp)}/${lead(Q, dq)}} = ${fmtR(c)}`, 'What’s left is the numbers in front.', 'out'); settle({ kind: 'num', m: fmtR(c), v: c.toNumber(), exact: true }); }
      else { const s = c.sign() * (far < 0 && (dp - dq) % 2 ? -1 : 1); add('The top grows faster', `{${lead(P, dp)}/${lead(Q, dq)}} → ${inf(s)}`, 'It never settles down.', 'out'); settle({ kind: 'inf', sign: s as 1 | -1 }); }
    } else if (zero(T) && zero(B)) {
      first = '0/0: there’s more to do';
      if (p) add(`Put x = ${plain(aM)} in`, `{0/0}`, '0/0 isn’t an answer. It means something on the top and bottom cancels.', 'first');
      const factor = (P: Poly, Q: Poly, tail?: Node) => {
        let [k, j] = [0, 0];
        let [P1, Q1] = [P, Q];
        while (degree(P1) >= 1 && evalPolyExact(P1, A as Rational).isZero()) { P1 = outOf(P1, A as Rational); k++; }
        while (degree(Q1) >= 1 && evalPolyExact(Q1, A as Rational).isZero()) { Q1 = outOf(Q1, A as Rational); j++; }
        const cut = Math.min(k, j);
        if (!cut) return null;
        const rest = tail ? ` (${show(tail)})` : '';
        add(tail ? 'Factor what’s left' : 'Factor the top and the bottom', `{${times(k, A as Rational, P1)}/${times(j, A as Rational, Q1)}${rest}}`, `Both have ${plain(minusA(A as Rational))} in them. That’s where the 0s come from.`, tail ? undefined : 'how');
        const back = (q: Poly, m: number): Node => q.reduceRight<Node>((s, c, e) => (c.isZero() ? s : plus(s, mul(num(c), e ? (e === 1 ? { t: 'var', name: 'x' } : { t: 'bin', op: '^', a: { t: 'var', name: 'x' }, b: num(e) }) : num(1)))), num(0)) && (m ? mul(powOf(m), toNode(q)) : toNode(q));
        const powOf = (m: number): Node => { const s = sub({ t: 'var', name: 'x' }, num(A as Rational)); return m === 1 ? s : { t: 'bin', op: '^', a: s, b: num(m) }; };
        const toNode = (q: Poly): Node => tidy(q.reduce<Node>((s, c, e) => (c.isZero() ? s : plus(s, mul(num(c), e ? { t: 'bin', op: '^', a: { t: 'var', name: 'x' }, b: num(e) } : num(1)))), num(0)));
        const [top, bottom] = [back(P1, k - cut), back(Q1, j - cut)];
        const g = tidy(tail ? div(top, mul(bottom, tail)) : div(top, bottom));
        add('Cancel it', `= ${show(g)}`, `Fine to do: x gets close to ${plain(aM)} but never is ${plain(aM)}.`);
        return g;
      };
      let g: Node | null = null;
      const c = conjugate(t);
      if (A && polys[0] && polys[1]) { how = 'Factor and cancel'; g = factor(trimPoly(polys[0]), trimPoly(polys[1])); }
      else if (A && c && polyOf(c.top) && polys[1]) {
        how = 'Multiply by the conjugate';
        add('Multiply top and bottom by the conjugate', `{${show(t)}/${show(b)}} · {${show(c.with)}/${show(c.with)}} = {${show(c.top)}/${show(b)} (${show(c.with)})}`, 'Same thing with the sign flipped. It clears the square root off the top.', 'how');
        g = factor(trimPoly(polyOf(c.top)!), trimPoly(polys[1]), c.with);
      }
      if (g && p) {
        const v = valueAt(g, p);
        if (v.exact && Number.isFinite(v.v)) { add(`Now put x = ${plain(aM)} in`, eqv(v), undefined, 'out'); settle({ kind: 'num', ...v }); }
        else if (seen.kind === 'inf') { add('Now the bottom is still 0', `{${n(at(polyOf(g) ? g : (g as { a: Node }).a ?? g, a))}/0} → ${inf(seen.sign)}`, 'A number over something tiny is huge.', 'out'); end = seen; }
      }
    }
    // L'Hôpital, for whatever's left that's 0/0 or ∞/∞.
    if (!end && ((zero(T) && zero(B)) || (T.kind === 'inf' && B.kind === 'inf'))) {
      if (!first) { first = '∞/∞: that doesn’t say anything yet'; }
      how = 'L’Hôpital: take the derivative of the top and of the bottom';
      const kept = steps.length;
      for (let k = 0; k < 4 && !end; k++) {
        const [dt, db] = [tidy(derive(t)), tidy(derive(b))];
        const q = tidy(div(dt, db));
        const over = db.t === 'num' ? show(q) : `{${show(dt)}/${show(db)}}`;
        add(k ? 'Still no answer, so do it again' : 'L’Hôpital: derivative of the top over derivative of the bottom', `{${show(t)}/${show(b)}} → ${over}`, k ? undefined : 'Allowed only for 0/0 or ∞/∞. Do them separately: it isn’t the quotient rule.', k ? undefined : 'how');
        [t, b] = [dt, db];
        if (size(t) + size(b) > 60) break;
        const e: End = p ? (() => { const x = valueAt(q, p); return Number.isFinite(x.v) ? { kind: 'num', ...x } as End : { kind: 'none' }; })() : near(q, a, 1);
        const still = zero(val(t)) && zero(val(b)) || (val(t).kind === 'inf' && val(b).kind === 'inf');
        if (!still && e.kind !== 'none' && same(e, seen)) { add(p ? `Put x = ${plain(aM)} in` : 'Now it’s clear', e.kind === 'num' ? (e.exact ? eqv(e) : `≈ ${e.m}`) : `→ ${inf(e.sign)}`, undefined, 'out'); end = e; }
      }
      if (!end) steps.length = kept;
    }
    // A number over 0.
    if (!end && p && zero(B) && !zero(T) && T.kind === 'num' && seen.kind === 'inf') {
      first = 'A number over 0: it shoots off';
      how = 'Check the sign on each side';
      add(`Put x = ${plain(aM)} in`, `{${n(T.v)}/0}`, 'A number over 0 isn’t a value: the graph shoots up or down there.', 'first');
      add('Which way? Try a number very close by', `f(${n(a + (i.c_side === 'left' ? -0.001 : 0.001))}) ≈ ${n(at(f, a + (i.c_side === 'left' ? -0.001 : 0.001)))}`, oneSided ? undefined : 'The other side goes the same way.', 'how');
      end = seen;
    }
  }
  const both = !far && !oneSided;
  if (!end && both && !same(left, right) && left.kind !== 'none' && right.kind !== 'none') {
    first = quotient && Math.abs(at(quotient.b, a)) < 1e-9 ? 'A number over 0: it shoots off' : 'It depends on the side';
    how = 'Check the sign on each side';
    add('From the left', `f(${n(a - 0.001)}) ≈ ${n(at(f, a - 0.001))}   →   ${endM(left)}`, undefined, 'first');
    add('From the right', `f(${n(a + 0.001)}) ≈ ${n(at(f, a + 0.001))}   →   ${endM(right)}`, undefined, 'how');
    add('They don’t agree', '"no limit"', 'A limit from both sides needs both sides to head for the same place.', 'out');
    end = { kind: 'none' };
  }
  if (!end) {
    if (seen.kind === 'none') {
      first = 'It never settles';
      how = 'Look at numbers close by';
      const xs = far ? [100, 1000, 10000].map((v) => v * far) : [0.1, 0.01, 0.001].map((h) => a + h);
      add('Look at numbers closer and closer in', xs.map((x) => `f(${n(x)}) ≈ ${n(at(f, x))}`).join(',   '), 'They never settle on one number.', 'first');
    } else {
      first ||= far ? 'Not a number yet' : 'It doesn’t say anything yet';
      how ||= 'Look at numbers close by';
      const xs = far ? [10, 100, 10000].map((v) => v * far) : [0.1, 0.01, 0.0001].map((h) => a + (i.c_side === 'left' ? -h : h));
      add(far ? 'Try bigger and bigger numbers' : 'Try numbers closer and closer in', xs.map((x) => `f(${n(x)}) ≈ ${n(at(f, x))}`).join(',   '), undefined, 'how');
      add(seen.kind === 'num' ? 'They head for one number' : 'They never stop growing', seen.kind === 'num' ? `→ ${seen.m}` : `→ ${inf(seen.sign)}`, undefined, 'out');
    }
    end = seen;
  }
  const out = end as End;
  const answer = endM(out);
  const word = out.kind === 'num' ? null : out.kind === 'inf' ? inf(out.sign) : 'It doesn’t exist';

  // The lesson.
  asks.push(askPick({ id: 'first', teach: far ? 'A limit at infinity asks what f(x) heads for as x gets **huge**.' : `A limit asks what f(x) **heads for** as x gets close to ${plain(aM)}. First thing to try, always: just put ${plain(aM)} in.`, prompt: far ? 'What do you get from just looking?' : `What do you get from putting ${plain(aM)} in?`, context: title, options: [first, ...['A number: that’s the answer', '0/0: there’s more to do', 'A number over 0: it shoots off'].filter((o) => o !== first)].slice(0, 3), why: first.startsWith('0/0') ? 'Both the top and the bottom come out 0.' : first.startsWith('A number:') ? 'Nothing goes wrong there.' : 'Try it: it isn’t a plain number.', after: title }));
  if (!how.startsWith('Nothing')) asks.push(askPick({ id: 'how', teach: 'When plugging in doesn’t work, change how it looks without changing what it is.', prompt: 'What gets you unstuck?', options: [how, ...['Factor and cancel', 'Multiply by the conjugate', 'Compare the biggest powers', 'Check the sign on each side'].filter((o) => o !== how)].slice(0, 3), why: how.startsWith('Factor') ? 'The same factor makes both of them 0.' : how.startsWith('Multiply') ? 'That’s how you get a square root off the top.' : how.startsWith('Compare') ? 'Far away, the biggest power wins.' : how.startsWith('L') ? 'It’s 0/0 or ∞/∞, so the derivatives race each other instead.' : 'One side might go up and the other down.', after: steps.find((s) => s.lesson === 'how')?.eq ?? title }));
  asks.push(out.kind === 'num' ? askNum({ id: 'out', teach: 'Now it behaves, so finish it.', prompt: 'What’s the limit?', answer: out.v, places: 3, why: `It heads for ${plain(out.m)}.`, after: `${title} = ${out.m}` }) : askPick({ id: 'out', teach: 'Which way does it go?', prompt: 'So what’s the limit?', options: [word!, ...['∞', '-∞', 'It doesn’t exist', '0'].filter((o) => o !== word)].slice(0, 3).map((o) => o.replace('-', '−')), why: out.kind === 'inf' ? 'It keeps going and never settles.' : 'The two sides don’t agree, or it never settles.', after: `${title} = ${answer}` }));
  if (!steps.some((s) => s.lesson === 'out')) steps[steps.length - 1].lesson ??= 'out';

  const F = (x: number) => at(f, x);
  const hole = !far && !Number.isFinite(here);
  const view: [number, number] = far ? (far > 0 ? [0, 24] : [-24, 0]) : windowOf(F, [a]);
  const around = (h: number) => n(at(f, far ? far * h : a + h), 6);
  return {
    ok: true, answer: out.kind === 'none' ? '"The limit doesn’t exist"' : answer, answerPlain: out.kind === 'none' ? 'The limit doesn’t exist' : plain(answer), steps, label: toPlain(title).replace(/_\{?x→/, ' x→').replace(/-/g, '−'),
    caption: out.kind === 'num' && !out.exact ? 'Rounded: worked out from numbers close by.' : out.kind === 'num' && hole ? `f(${plain(aM)}) itself doesn’t exist: there’s a hole there. The limit doesn’t mind.` : undefined,
    figure: (
      <Plot label={`The curve near x = ${plain(aM)}`} x={view} curves={[{ f: F }]} yName="f(x)" xName="x"
        points={!far && out.kind === 'num' ? [{ x: a, y: out.v, open: hole, label: `(${plain(aM)}, ${plain(out.m)})`, tone: 'coral' }] : !far && both && left.kind === 'num' && right.kind === 'num' ? [{ x: a, y: left.v, open: true, tone: 'coral' }, { x: a, y: right.v, open: true, tone: 'green' }] : []}
        vlines={!far && (left.kind === 'inf' || right.kind === 'inf') ? [{ x: a, tone: 'coral' }] : []}
        hlines={far && out.kind === 'num' ? [{ y: out.v, label: `y = ${plain(out.m)}`, tone: 'coral' }] : []} />
    ),
    details: far ? [{ label: `f of ${[10, 100, 1000].map((v) => (far < 0 ? `−${v}` : v)).join(', ')}`, value: [10, 100, 1000].map(around).join(',   ') }] : [...(i.c_side === 'right' ? [] : [{ label: 'Closing in from the left', value: [-0.1, -0.01, -0.001].map(around).join(',   ') }]), ...(i.c_side === 'left' ? [] : [{ label: 'Closing in from the right', value: [0.1, 0.01, 0.001].map(around).join(',   ') }])],
    quantities: out.kind === 'num' ? [{ key: 'L', label: 'Limit', symbol: 'L', value: out.v }] : [],
    things: [rule('f', 'The function', f)],
    graph: { text: `y = ${graphOf(f)}` },
    asks,
    guide: { goal: far ? 'Find what f(x) settles toward as x runs off forever.' : `Find what f(x) heads for as x gets close to ${plain(aM)}.`, idea: 'A limit is about the **neighbourhood**, not the point. The function doesn’t even have to exist there.', plan: ['Put the number in.', '0/0? Factor and cancel, use a conjugate, or use L’Hôpital.', 'A number over 0? Check each side.', 'Going to infinity? The biggest powers win.'], watch: ['0/0 isn’t 0, and it isn’t 1. It means “keep going”.', 'Both sides have to agree.'], check: 'Try x-values very close by on a calculator.' },
  };
}

const kit: KitDef = {
  modes: [
    {
      id: 'limit', label: 'Limits', title: 'What a function heads for',
      fields: [fnBox('f', 'f(x)', '(x² − 4) / (x − 2)'), { kind: 'expr', key: 'a', label: 'x goes to', placeholder: '2, or ∞' }, { kind: 'choice', key: 'c_side', below: true, label: 'From', options: [{ id: 'both', label: 'Both sides' }, { id: 'left', label: 'The left' }, { id: 'right', label: 'The right' }] }],
      solve: limit,
      examples: [{ f: '(x² − 4)/(x − 2)', a: '2' }, { f: 'sin(x)/x', a: '0' }, { f: '(3x² + 1)/(5x² − 2x)', a: '∞' }, { f: '(√(x + 4) − 2)/x', a: '0' }, { f: '1/(x − 3)', a: '3' }],
      make: (r): Inputs => {
        const [a, b] = [nz(r, -5, 5), nz(r, -6, 6)];
        const s = (v: number) => (v < 0 ? `− ${-v}` : `+ ${v}`);
        const kind = int(r, 0, 3);
        if (kind === 0) { const [B, C] = [-(a + b), a * b]; return { f: `(x² ${B ? `${s(B)}x ` : ''}${s(C)})/(x ${s(-a)})`.replace(/ 1x/g, ' x'), a: String(a) }; }
        if (kind === 1) { const [p, q] = [int(r, 2, 9), int(r, 2, 9)]; return { f: `(${p}x² ${s(b)})/(${q}x² ${s(a)}x)`.replace(/ 1x/g, ' x'), a: '∞' }; }
        if (kind === 2) { const c = int(r, 1, 5); return { f: `(√(x + ${c * c}) − ${c})/x`, a: '0' }; }
        return { f: `x² ${s(b)}x ${s(a)}`.replace(/ 1x/g, ' x'), a: String(pick(r, [1, 2, 3, -1, -2])) };
      },
    },
  ],
  khan: [khan('unit', 'Limits and continuity', 'https://www.khanacademy.org/math/ap-calculus-ab/ab-limits-new')],
};
export default kit;
