import type { Markup } from '../../math/markup';
import { fmtR } from '../../math/markup';
import { Rational } from '../../math/rational';
import { askNum, askPick, choiceOf, has, int, khan, n, np, nz, pick, fail, stepList, text, type Inputs, type KitDef, type KitField, type KitOk, type Rng } from '../kit';
import { add as plus, bin, derive, expand, fn, graphText as graphOf, mul, neg, num, pow, shortest, size, sub, x as X, type DStep } from '../math/expr';
import { plain } from '../math/geo';
import { at, both, D, eqv, exact, fnBox, Glide, niceX, point, polyOf, put, read, show, simplify, str, uses, valueAt, windowOf, type Node, rule } from './calc';

/** Derivatives: every rule with steps, tangent and normal lines, the limit definition, and implicit differentiation. */

const DX = '{d/dx}';
const bracket = (f: Node): Markup => { const m = show(f); return f.t === 'bin' && (f.op === '+' || f.op === '-') ? `(${m})` : m; };

/** The rules used, one step each, with simple powers taken together. */
function ruleSteps(f: Node, add: ReturnType<typeof stepList>['add']): DStep[] {
  const log: DStep[] = [];
  derive(f, log);
  const easy = log.filter((s) => s.rule === 'Power rule');
  const rest = log.filter((s) => s.rule !== 'Power rule');
  if (polyOf(f) && easy.length === log.length) {
    if (easy.length) add('Power rule on each piece', easy.map((s) => `${show(s.of)} → ${show(simplify(s.gives))}`).join(',   '), 'Bring the power down in front, then take one off it. Numbers in front just come along.', 'rule');
    return log;
  }
  rest.slice(0, 7).forEach((s, j) => add(s.rule, `${DX}${bracket(s.of).startsWith('(') ? '' : ' '}${bracket(s.of)} = ${show(trim(s.gives))}`, s.why, j === 0 ? 'rule' : undefined));
  if (easy.length) add('Power rule on the rest', easy.map((s) => `${show(s.of)} → ${show(simplify(s.gives))}`).join(',   '), 'Bring the power down in front, then take one off it.', rest.length ? undefined : 'rule');
  return log;
}
/** Drops "1 ·" and "+ 0", without tidying anything else, so the rule's shape stays readable. */
function trim(m: Node): Node {
  if (m.t === 'neg') return neg(trim(m.a));
  if (m.t === 'fn') return m;
  if (m.t !== 'bin') return m;
  const [a, b] = [trim(m.a), trim(m.b)];
  const is = (q: Node, v: number) => q.t === 'num' && q.v === v;
  if (m.op === '*') { if (is(a, 1)) return b; if (is(b, 1)) return a; if (is(a, 0) || is(b, 0)) return num(0); if (b.t === 'num' && a.t !== 'num') return mul(b, a); }
  if (m.op === '+') { if (is(a, 0)) return b; if (is(b, 0)) return a; }
  if (m.op === '-') { if (is(b, 0)) return a; if (is(a, 0)) return neg(b); }
  if (m.op === '^' && is(b, 1)) return a;
  return bin(m.op, a, b);
}

const RULES = ['Product rule', 'Quotient rule', 'Chain rule', 'Power rule on each piece'] as const;
function firstRule(f: Node): (typeof RULES)[number] | null {
  if (polyOf(f) && !(f.t === 'bin' && (f.op === '^' || f.op === '*') && size(f) > 6)) return 'Power rule on each piece';
  if (f.t === 'neg') return firstRule(f.a);
  if (f.t === 'fn') return f.a.t === 'var' ? null : 'Chain rule';
  if (f.t === 'bin') {
    if (f.op === '*') return uses(f.a) && uses(f.b) ? 'Product rule' : firstRule(uses(f.a) ? f.a : f.b);
    if (f.op === '/') return uses(f.b) && uses(f.a) ? 'Quotient rule' : uses(f.a) ? firstRule(f.a) : null;
    if (f.op === '^') return uses(f.b) ? (f.b.t === 'var' ? null : 'Chain rule') : f.a.t === 'var' ? 'Power rule on each piece' : 'Chain rule';
  }
  return null;
}
/** Mistakes people really make on this one, as answers that aren't it. */
function slips(f: Node, d: Node): string[] {
  const out: Node[] = [];
  const g = f.t === 'neg' ? f.a : f;
  if (g.t === 'bin' && g.op === '*' && uses(g.a) && uses(g.b)) out.push(mul(derive(g.a), derive(g.b)));
  if (g.t === 'bin' && g.op === '/' && uses(g.a) && uses(g.b)) out.push(bin('/', derive(g.a), derive(g.b)));
  if (g.t === 'fn' && g.a.t !== 'var') out.push(put(derive(fn(g.name, X)), g.a));
  if (g.t === 'bin' && g.op === '^' && !uses(g.b) && g.a.t !== 'var') out.push(mul(g.b, pow(g.a, sub(g.b, num(1)))));
  if (g.t === 'bin' && g.op === '^' && uses(g.b)) out.push(g, mul(g.b, pow(g.a, sub(g.b, num(1)))));
  const p = polyOf(f);
  if (p && p.length > 1) out.push(plus(d, num(p[0].isZero() ? 1 : p[0])), p.reduceRight<Node>((s, c, k) => (c.isZero() || !k ? s : plus(s, mul(num(c), k > 1 ? pow(X, num(k - 1)) : num(1)))), num(0)));
  out.push(neg(d), mul(num(2), d), plus(d, num(1)));
  const same = (a: Node) => [0.37, 1.61, 2.83].every((v) => { const [p, q] = [at(a, v), at(d, v)]; return Math.abs(p - q) < 1e-9 * Math.max(1, Math.abs(q)) || (!Number.isFinite(p) && !Number.isFinite(q)); });
  const seen = new Set([str(d)]);
  return out.flatMap((a) => { try { const t = simplify(a); const s = str(t); if (same(t) || seen.has(s)) return []; seen.add(s); return [s]; } catch { return []; } }).slice(0, 3);
}

const NTH: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_nth', label: 'Which one', options: [{ id: '1', label: 'first', title: 'f′(x)' }, { id: '2', label: 'second', title: 'f″(x), the derivative of the derivative' }, { id: '3', label: 'third', title: 'f‴(x)' }] };
/** The derivative again, two or three times. */
function higher(i: Inputs, times: 2 | 3): KitOk {
  const f = read(text(i, 'f', 'Type the function first.'), 'f');
  const name = (k: number) => `f${"'".repeat(k)}`;
  const chain: Node[] = [f];
  for (let k = 1; k <= times; k++) chain.push(uses(chain[k - 1]) ? D(chain[k - 1]) : num(0));
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  for (let k = 1; k <= times; k++) {
    const from = chain[k - 1];
    if (uses(from)) ruleSteps(from, (title, eq, note) => add(title, eq, note));
    add(k === 1 ? 'That’s the first derivative' : k === times ? `And that’s the ${k === 2 ? 'second' : 'third'}` : 'Now the second', `${name(k)}(x) = ${show(chain[k])}`, !uses(from) ? 'A plain number never changes, so its derivative is 0.' : k > 1 ? 'The derivative of the line above it.' : undefined, `d${k}`);
    asks.push(uses(from)
      ? askPick({ id: `d${k}`, teach: k === 1 ? 'Start with the first derivative, using the usual rules.' : 'Now do it again. Take the derivative of what you just got, not of the function you started with.', prompt: k === 1 ? 'What’s the first derivative?' : `What’s the derivative of ${str(from)}?`, context: `${k === 1 ? 'f' : name(k - 1)}(x) = ${show(from)}`, options: [str(chain[k]), ...slips(from, chain[k])], why: 'The same rules, one more time.', after: `${name(k)}(x) = ${show(chain[k])}` })
      : askNum({ id: `d${k}`, teach: 'A plain number never changes, so its graph is a flat line.', prompt: 'What’s the derivative of a plain number?', answer: 0, why: 'Flat means a slope of 0.', after: `${name(k)}(x) = 0` }));
  }
  const last = chain[times];
  let answer: Markup = `${name(times)}(x) = ${show(last)}`;
  const at0 = has(i, 'a') ? point(i, 'a', 'the x') : null;
  if (at0) {
    const spot = valueAt(last, at0);
    if (!Number.isFinite(spot.v)) fail(`The ${times === 2 ? 'second' : 'third'} derivative has no value at that x.`, 'a');
    add(`At x = ${plain(show(at0))}`, `${name(times)}(${show(at0)}) ${eqv(spot)}`, times === 2 ? (Math.abs(spot.v) < 1e-12 ? 'Zero, so it isn’t bending either way right there.' : spot.v > 0 ? 'Positive, so the graph bends like a cup there.' : 'Negative, so the graph bends like a cap there.') : undefined, 'at');
    answer += `,  ${name(times)}(${show(at0)}) ${spot.exact ? '=' : '≈'} ${spot.m}`;
    asks.push(askNum({ id: 'at', teach: 'Now put the number in for x.', prompt: `What’s the ${times === 2 ? 'second' : 'third'} derivative at x = ${plain(show(at0))}?`, context: `${name(times)}(x) = ${show(last)}`, answer: spot.v, why: 'Put it in for x.', after: `${name(times)}(${show(at0)}) ${eqv(spot)}` }));
  }
  const g = chain[times - 1];
  const G = (v: number) => at(g, v);
  const x0 = at0 ? at(at0, 0) : [1, 0.5, 2, 0, -1].find((v) => Number.isFinite(G(v)) && Number.isFinite(at(last, v))) ?? 1;
  const mark = '′'.repeat(times - 1);
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `${times === 2 ? 'Second' : 'Third'} derivative of ${str(f)}`,
    caption: `This is the graph of f${mark}. Its slope is f${mark}′.`,
    details: chain.slice(1, times).map((d, k) => ({ label: k ? 'Second derivative' : 'First derivative', value: `${name(k + 1)}(x) = ${show(d)}` })),
    figure: <Glide key={show(g)} f={g} d={last} start={x0} x={windowOf(G, [x0 - 2, x0 + 2])} label={`The graph of ${str(g)} with a tangent line`} />,
    graph: { text: `y = ${graphOf(f)}`, more: [`y = ${graphOf(last)}`] },
    things: [rule('f', 'The function', f), rule(`f${'′'.repeat(times)}`, times === 2 ? 'Its second derivative' : 'Its third derivative', last)],
    asks,
    guide: { goal: `Take the derivative of $${show(f)}$ ${times === 2 ? 'twice' : 'three times'}.`, idea: 'The first derivative is how **steep** the graph is. The second is how fast that steepness is changing, which is how much the graph **bends**. If f is a position, f′ is the speed and f″ is the acceleration.', plan: ['Find f′ and tidy it up. A tidy f′ makes the next one easier.', 'Take the derivative of that.', ...(times === 3 ? ['And once more.'] : [])], watch: ['Start each round from the newest derivative, not from f.'], check: 'For a polynomial, the highest power drops by one each time.' },
  };
}

function rules(i: Inputs): KitOk {
  const nth = choiceOf(NTH, i);
  if (nth !== '1') return higher(i, nth === '2' ? 2 : 3);
  const f = read(text(i, 'f', 'Type the function first.'), 'f');
  if (!uses(f)) return constant(f);
  const d = D(f);
  const d2 = D(d);
  const { steps, add } = stepList();
  ruleSteps(f, add);
  add('Tidy up', `f'(x) = ${show(d)}`, undefined, 'd');
  const asks: KitOk['asks'] = [];
  const first = firstRule(f);
  if (first) asks.push(askPick({ id: 'rule', teach: 'Look at the **last** thing you’d do if you put in a number. Multiplying two pieces means the product rule, dividing means the quotient rule, and a function inside a function means the chain rule.', prompt: 'Which rule comes first?', context: `f(x) = ${show(f)}`, options: [first, ...RULES.filter((r) => r !== first)], why: { 'Product rule': 'Two pieces with x, multiplied.', 'Quotient rule': 'x on the top and the bottom.', 'Chain rule': 'There’s something inside something.', 'Power rule on each piece': 'It’s just powers of x added up.' }[first], after: `f(x) = ${show(f)}` }));
  asks.push(askPick({ id: 'd', teach: { 'Product rule': 'First′ × second, **plus** first × second′.', 'Quotient rule': 'Bottom × top′ **minus** top × bottom′, all over the bottom squared.', 'Chain rule': 'Differentiate the outside and leave the inside alone. Then **multiply by the inside’s derivative**.', 'Power rule on each piece': 'For each piece, bring the power down in front and take one off it. A plain number disappears.' }[first ?? 'Chain rule'], prompt: 'What’s the derivative?', options: [str(d), ...slips(f, d)], why: 'That’s the rule, tidied up.', after: `f'(x) = ${show(d)}` }));
  const at0 = has(i, 'a') ? point(i, 'a', 'the x') : null;
  const spot = at0 ? valueAt(d, at0) : null;
  let answer: Markup = `f'(x) = ${show(d)}`;
  if (at0 && spot) {
    if (!Number.isFinite(spot.v)) fail('There’s no slope at that x. The graph has a corner, a gap or a vertical tangent there.', 'a');
    add(`At x = ${plain(show(at0))}`, `f'(${show(at0)}) ${eqv(spot)}`, 'That’s how steep the graph is right there.', 'at');
    answer += `,  f'(${show(at0)}) ${spot.exact ? '=' : '≈'} ${spot.m}`;
    asks.push(askNum({ id: 'at', teach: 'The derivative is a **slope machine**. Put in an x and it tells you how steep the graph is there.', prompt: `How steep is it at x = ${plain(show(at0))}?`, context: `f'(x) = ${show(d)}`, answer: spot.v, why: 'Put it in for x.', after: `f'(${show(at0)}) ${eqv(spot)}` }));
  } else {
    const v = niceX(d);
    if (v !== null) { const s = exact(d, Rational.of(v))!; asks.push(askNum({ id: 'at', teach: 'The derivative is a **slope machine**. Put in an x and it tells you how steep the graph is there.', prompt: `So how steep is the graph at x = ${np(v)}?`, context: `f'(x) = ${show(d)}`, answer: s.toNumber(), why: 'Put it in for x.', after: `f'(${v}) = ${fmtR(s)}` })); }
  }
  const F = (v: number) => at(f, v);
  const x0 = at0 ? at(at0, 0) : [1, 0.5, 2, 0, -1].find((v) => Number.isFinite(F(v)) && Number.isFinite(at(d, v))) ?? 1;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Derivative of ${str(f)}`, caption: first === 'Chain rule' ? 'Outside first, then times the derivative of the inside.' : undefined,
    details: [...(size(d2) < 40 ? [{ label: 'Second derivative', value: `f''(x) = ${show(d2)}` }] : [])],
    figure: <Glide key={show(f)} f={f} d={d} start={x0} x={windowOf(F, [x0 - 2, x0 + 2])} label={`The graph of ${str(f)} with a tangent line`} />,
    graph: { text: `y = ${graphOf(f)}`, more: [`y = ${graphOf(d)}`] },
    things: [rule('f', 'The function', f), rule('f′', 'Its derivative', d)],
    asks,
    guide: { goal: `Find the derivative of $${show(f)}$.`, idea: 'The derivative is the **slope** of the graph at every point. A few rules cover everything: powers, products, quotients, and one thing inside another.', plan: ['Pick the rule from the outside in.', 'Do each piece.', 'Tidy up.'], watch: [first === 'Product rule' ? 'The derivative of a product is **not** the product of the derivatives.' : first === 'Quotient rule' ? 'The order matters: top′ × bottom comes first.' : first === 'Chain rule' ? 'Don’t forget to multiply by the derivative of the inside.' : 'A number on its own has slope 0, so it disappears.'], check: 'Slide the point along the graph. Uphill should be positive, and flat should be 0.' },
  };
}
function constant(f: Node): KitOk {
  const { steps, add } = stepList();
  add('There’s no x in it', `f(x) = ${show(f)}`, 'The graph is a flat line.', 'd');
  return { ok: true, answer: `f'(x) = 0`, answerPlain: 'f′(x) = 0', answerSize: 'lg', steps, label: `Derivative of ${str(f)}`, details: [], figure: <Glide f={f} d={num(0)} start={0} x={[-4, 4]} label="A flat line" />, asks: [askNum({ id: 'd', teach: 'A plain number never changes, so its graph is a flat line.', prompt: 'How steep is a flat line?', answer: 0, why: 'It doesn’t go up or down.', after: `f'(x) = 0` })], guide: { goal: 'Find the derivative of a plain number.', idea: 'The derivative says how fast something changes. A plain number **doesn’t change**.', plan: ['Its slope is 0 everywhere.'], check: 'A flat line has slope 0.' } };
}
// ─── Tangent and normal lines ──────────────────────────────────────────

/** y = mx + b from a slope and a point. */
function lineOf(m: { v: number; r: Rational | null }, x0: { v: number; r: Rational | null }, y0: { v: number; r: Rational | null }): Markup {
  if (m.r && x0.r && y0.r) {
    const b = y0.r.sub(m.r.mul(x0.r));
    const mx = m.r.isZero() ? '' : `${m.r.isOne() ? '' : m.r.equals(Rational.of(-1)) ? '-' : fmtR(m.r)}x`;
    return `y = ${!mx ? fmtR(b) : b.isZero() ? mx : `${mx} ${b.isNegative() ? '-' : '+'} ${fmtR(b.abs())}`}`;
  }
  const b = y0.v - m.v * x0.v;
  const mx = n(m.v) === '0' ? '' : `${n(m.v) === '1' ? '' : n(m.v) === '-1' || n(m.v) === '−1' ? '-' : n(m.v)}x`;
  return `y ≈ ${!mx ? n(b) : n(Math.abs(b)) === '0' ? mx : `${mx} ${b < 0 ? '-' : '+'} ${n(Math.abs(b))}`}`;
}
/** The same line with its roots, logs and π left in it: y = x − 1 + ln(2). Null when that gets long. */
function exactLine(M: Node, x0: Node, y0: Node): Markup | null {
  const m = simplify(M);
  const b = shortest(sub(y0, { t: 'bin', op: '*', a: m, b: x0 }));
  // A leftover sin(1) or an awkward decimal reads better rounded.
  const odd = (e: Node): boolean => (e.t === 'num' ? Number(e.raw) > 99 : e.t === 'fn' ? /sin|cos|tan/.test(e.name) || odd(e.a) : e.t === 'neg' ? odd(e.a) : e.t === 'bin' ? odd(e.a) || odd(e.b) : false);
  if (odd(m) || odd(b) || size(m) > 9 || size(b) > 13 || !Number.isFinite(at(m, 0)) || !Number.isFinite(at(b, 0))) return null;
  const [mv, bv, ms, bs] = [at(m, 0), at(b, 0), show(m), show(b)];
  const mx = Math.abs(mv) < 1e-12 ? '' : Math.abs(mv - 1) < 1e-12 ? 'x' : Math.abs(mv + 1) < 1e-12 ? '-x' : `${/\s/.test(plain(ms).replace(/\([^()]*\)/g, '')) ? `(${ms})` : /[)}\w]$/.test(ms) && !/^-?\{?[\d/]+\}?$/.test(ms) ? `${ms} · ` : ms}x`;
  if (!mx) return `y = ${bs}`;
  return `y = ${mx}${Math.abs(bv) < 1e-12 ? '' : bs.startsWith('-') ? ` - ${bs.slice(1)}` : ` + ${bs}`}`;
}
function tangent(i: Inputs): KitOk {
  const f = read(text(i, 'f', 'Type the function first.'), 'f');
  const a = point(i, 'a', 'the x where it touches');
  const d = D(f);
  const [y, m] = [valueAt(f, a), valueAt(d, a)];
  const A = at(a, 0);
  if (!Number.isFinite(y.v)) fail('The graph isn’t there at that x. Pick another one.', 'a');
  if (!Number.isFinite(m.v)) fail('There’s no single slope at that x. It’s a corner or a vertical tangent.', 'a');
  const P = { a: { v: A, r: exact(a) }, y: { v: y.v, r: exact(f, exact(a) ?? undefined) }, m: { v: m.v, r: exact(d, exact(a) ?? undefined) } };
  const all = P.m.r && P.a.r && P.y.r;
  const [slope, high] = [put(d, a), put(f, a)];
  const rough = /\./.test(i.a ?? '');
  const T = (all || rough ? null : exactLine(slope, a, high)) ?? lineOf(P.m, P.a, P.y);
  const flat = Math.abs(m.v) < 1e-12;
  const N = flat ? `x = ${show(a)}` : (all || rough ? null : exactLine({ t: 'bin', op: '/', a: num(-1), b: slope }, a, high)) ?? lineOf({ v: -1 / m.v, r: P.m.r ? P.m.r.recip().neg() : null }, P.a, P.y);
  const normal = i.c_line === 'normal';
  const { steps, add } = stepList();
  add('Find the point', `f(${show(a)}) ${eqv(y)}`, `Put x = ${plain(show(a))} into the function.`, 'y');
  add('Find the derivative', `f'(x) = ${show(d)}`);
  add('That gives the slope', `f'(${show(a)}) ${eqv(m)}`, 'The tangent line is as steep as the curve where they touch.', 'm');
  if (normal) add('Turn it a quarter turn', flat ? '"straight up and down"' : `{-1/${P.m.r && P.m.r.isInteger() && !P.m.r.isNegative() ? fmtR(P.m.r) : `(${m.m})`}} ${P.m.r ? `= ${fmtR(P.m.r.recip().neg())}` : `≈ ${n(-1 / m.v)}`}`, flat ? 'The tangent is flat, so the normal is vertical.' : 'A line at a right angle has the slope flipped over, with the other sign.', 'n');
  const M = normal && !flat ? (P.m.r ? fmtR(P.m.r.recip().neg()) : n(-1 / m.v)) : m.m;
  if (!(normal && flat)) add('Point-slope form', `y - (${y.m}) = ${/^[-\d]/.test(M) && !M.startsWith('-') ? M : `(${M})`}(x - (${show(a)}))`.replace(/- \((\d+)\)/g, '- $1'), 'A slope and a point are all a line needs.');
  add('Solve for y', normal ? N : T, undefined, 'line');
  const answer = normal ? N : T;
  const [k, b] = normal && !flat ? [-1 / m.v, y.v + A / m.v] : [m.v, y.v - m.v * A];
  const F = (v: number) => at(f, v);
  const x = windowOf(F, [A - 2, A + 2]);
  const wrong = [lineOf(P.m, { v: 0, r: Rational.ZERO }, P.y), lineOf(P.m, { v: -A, r: P.a.r?.neg() ?? null }, P.y), lineOf({ v: y.v, r: P.y.r }, P.a, P.m)].map(plain);
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `${normal ? 'Normal' : 'Tangent'} line to ${str(f)} at x = ${plain(show(a))}`, caption: `It touches at (${plain(show(a))}, ${plain(y.m)}).`,
    quantities: [...(normal && flat ? [] : [{ key: 'm', label: `Slope of the ${normal ? 'normal' : 'tangent'} line`, symbol: 'm', value: k }, { key: 'b', label: 'Where that line crosses the y-axis', symbol: 'b', value: b }]), { key: 'x1', label: 'Touches at x', symbol: 'x₁', value: A }, { key: 'y1', label: 'Touches at y', symbol: 'y₁', value: y.v }],
    details: [{ label: 'Slope of the curve', value: both(m) }, { label: normal ? 'Tangent line' : 'Normal line', value: normal ? T : N }],
    figure: <Glide key={`${show(f)}${A}${normal}`} f={f} d={d} start={A} x={x} label={`${str(f)} and the line that touches it`} normal={normal} />,
    graph: { text: `y = ${graphOf(f)}`, more: normal && flat ? [] : [`y = ${k}x + (${b})`] },
    things: [rule('f', 'The function', f), rule('f′', 'Its derivative', d), ...(normal && flat ? [] : [{ kind: 'equation' as const, key: 'line', label: `The ${normal ? 'normal' : 'tangent'} line`, text: plain(answer) }])],
    asks: [
      askNum({ id: 'y', teach: 'The line touches the curve, so they share a point. Its height is just f of that x.', prompt: `What’s f(${plain(show(a))})?`, context: `f(x) = ${show(f)}`, answer: y.v, why: 'Put it in for x.', after: `f(${show(a)}) ${eqv(y)}` }),
      askNum({ id: 'm', teach: 'The derivative gives the slope at any x.', prompt: `What’s the slope there?`, context: `f'(x) = ${show(d)}`, answer: m.v, why: 'Put the x into the derivative, not into f.', after: `f'(${show(a)}) ${eqv(m)}`, slip: Math.abs(y.v - m.v) > 0.01 ? [[y.v, 'That’s the height. For the slope, use the derivative.']] : [] }),
      ...(normal && !flat ? [askNum({ id: 'n', teach: 'The **normal** line makes a right angle with the tangent. Flip the slope over and change its sign.', prompt: 'So what’s the normal line’s slope?', answer: -1 / m.v, why: 'Upside down, other sign.', after: `m ${P.m.r ? `= ${fmtR(P.m.r.recip().neg())}` : `≈ ${n(-1 / m.v)}`}` })] : []),
      askPick({ id: 'line', teach: 'Now you have a point and a slope: $y - y_1 = m(x - x_1)$.', prompt: 'Which line is it?', options: [plain(answer), ...[...wrong, plain(normal ? T : N)].filter((w) => w !== plain(answer))].slice(0, 4), why: 'It goes through the point, with that slope.', after: answer }),
    ],
    guide: { goal: `Find the ${normal ? 'normal' : 'tangent'} line.`, idea: normal ? 'The **normal** line sticks straight out of the curve, at a right angle to the tangent.' : 'Zoom in on a curve far enough and it looks straight. That straight line is the **tangent**.', plan: ['The point: put x into f.', 'The slope: put x into f′.', ...(normal ? ['Flip the slope and change its sign.'] : []), 'Point-slope form.'], watch: ['The height comes from f, the slope from f′. Don’t mix them up.'], check: 'On the picture, the line should just graze the curve there.' },
  };
}

// ─── From the definition ───────────────────────────────────────────────

function definition(i: Inputs): KitOk {
  const f = read(text(i, 'f', 'Type the function first.'), 'f');
  const p = polyOf(f);
  if (!p || p.length > 5) return fail('For the definition, use a polynomial like x² − 3x, up to x⁴. The Rules tab does everything else.', 'f');
  if (p.length === 1) return constant(f);
  const xh = put(f, plus(X, { t: 'var', name: 'h' }));
  // The parser's letters are one at a time, so h is worked out by binomials here.
  const rows = expandH(p);
  const d = D(f);
  const { steps, add } = stepList();
  const L = '"lim"_{h→0}';
  add('Start with the definition', `f'(x) = ${L} {f(x + h) - f(x)/h}`, 'The slope between two points, as they slide together.', 'def');
  add('Put x + h in', `f(x + h) = ${show(xh)}`, 'Every x becomes (x + h).');
  add('Multiply it out', `f(x + h) = ${rows.all}`);
  add('Take away f(x)', `f(x + h) - f(x) = ${rows.diff}`, 'Everything without an h cancels.', 'cancel');
  add('Divide by h', rows.over, 'Every piece had an h, so one h comes out of each.');
  add('Let h go to 0', `f'(x) = ${show(d)}`, 'Anything that still has an h disappears.', 'd');
  const v = niceX(d)!;
  return {
    ok: true, answer: `f'(x) = ${show(d)}`, answerPlain: plain(`f'(x) = ${show(d)}`), answerSize: 'lg', steps, label: `Derivative of ${str(f)}, from the definition`, caption: 'The long way around, straight from the limit.', details: [],
    things: [rule('f', 'The function', f), rule('f′', 'Its derivative', d)],
    figure: <Glide key={show(f)} f={f} d={d} start={1} x={windowOf((t) => at(f, t), [-1, 3])} label={`The graph of ${str(f)} with a tangent line`} />,
    asks: [
      askPick({ id: 'def', teach: 'Slope is rise over run. Take two points that are h apart: the rise is **f(x + h) − f(x)**, and the run is **h**.', prompt: 'What’s the slope between them?', options: ['(f(x + h) − f(x)) / h', '(f(x) − h) / f(x)', 'f(x + h) / h'], why: 'Rise over run.', after: `f'(x) = ${L} {f(x + h) - f(x)/h}` }),
      askPick({ id: 'cancel', teach: 'After you take f(x) away, look at what’s left.', prompt: 'What’s in every piece that’s left?', context: `f(x + h) - f(x) = ${rows.diff}`, options: ['an h', 'an x²', 'a plain number'], why: 'Everything else canceled. That’s why you can divide by h.', after: rows.over }),
      askPick({ id: 'd', teach: 'Now slide the two points together: let h become 0.', prompt: 'What’s left?', context: rows.over, options: [str(d), ...slips(f, d)], why: 'Drop everything that still has an h.', after: `f'(x) = ${show(d)}` }),
      askNum({ id: 'at', teach: 'Check it with a number.', prompt: `What’s the slope at x = ${np(v)}?`, answer: at(d, v), why: 'Put it in.', after: `f'(${v}) = ${n(at(d, v))}` }),
    ],
    guide: { goal: 'Find a derivative using only the limit.', idea: 'You need two points for a slope, but a curve has a different slope everywhere. So take two points **h** apart, and squeeze them together until they’re one.', plan: ['Work out f(x + h).', 'Take away f(x).', 'Divide by h.', 'Let h go to 0.'], watch: ['(x + h)² is x² + **2xh** + h². The middle one matters.', 'You can’t put h = 0 in first: that’s 0 ÷ 0.'], check: 'The power rule should give the same thing.' },
  };
}
/** f(x + h) multiplied out, then with f(x) taken away, then over h. */
function expandH(p: Rational[]): { all: Markup; diff: Markup; over: Markup } {
  const terms: { c: Rational; a: number; b: number }[] = [];
  const choose = (m: number, k: number): number => (k === 0 ? 1 : (choose(m, k - 1) * (m - k + 1)) / k);
  for (let k = p.length - 1; k >= 0; k--) for (let j = 0; j <= k; j++) if (!p[k].isZero()) terms.push({ c: p[k].mul(Rational.of(choose(k, j))), a: k - j, b: j });
  const say = (ts: typeof terms) => ts.map((t, j) => {
    const v = `${t.a ? `x${t.a > 1 ? `^{${t.a}}` : ''}` : ''}${t.b ? `h${t.b > 1 ? `^{${t.b}}` : ''}` : ''}`;
    const c = t.c.abs();
    const body = `${c.isOne() && v ? '' : fmtR(c)}${v}`;
    return j === 0 ? `${t.c.isNegative() ? '-' : ''}${body}` : ` ${t.c.isNegative() ? '-' : '+'} ${body}`;
  }).join('');
  const left = terms.filter((t) => t.b);
  return { all: say(terms), diff: say(left), over: say(left.map((t) => ({ ...t, b: t.b - 1 }))) };
}

// ─── Implicit ──────────────────────────────────────────────────────────

/** Swaps x and y for the parser's sake: reads an expression in both letters. */
function readXY(src: string, key: string): Node {
  // The reader takes one letter at a time, so y goes through as a stand-in it knows.
  const stand = src.replace(/y/gi, '(π^9)');
  const f = read(stand, key);
  const swapY = (m: Node): Node => (m.t === 'bin' && m.op === '^' && m.a.t === 'const' && m.a.name === 'π' && m.b.t === 'num' && m.b.v === 9 ? { t: 'var', name: 'y' } : m.t === 'bin' ? { ...m, a: swapY(m.a), b: swapY(m.b) } : m.t === 'neg' || m.t === 'fn' ? { ...m, a: swapY(m.a) } : m);
  return swapY(f);
}
/** The whole number that divides every term, so 3x² − 6y over 3y² − 6x can lose its 3s. */
function common(...fs: Node[]): number {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  let g = 0;
  const walk = (m: Node): void => {
    if (m.t === 'neg') return walk(m.a);
    if (m.t === 'bin' && (m.op === '+' || m.op === '-')) { walk(m.a); walk(m.b); return; }
    let k = 1;
    const factor = (q: Node): void => { if (q.t === 'num') k *= q.v; else if (q.t === 'neg') factor(q.a); else if (q.t === 'bin' && q.op === '*') { factor(q.a); factor(q.b); } };
    factor(m);
    g = Number.isInteger(k) ? gcd(g, Math.abs(k)) : 1;
  };
  fs.forEach(walk);
  return g || 1;
}
export const at2 = (f: Node, vx: number, vy: number): number => at(put(f, { t: 'num', v: vy, raw: String(vy) }, 'y'), vx);
function implicit(i: Inputs): KitOk {
  const raw = text(i, 'eq', 'Type an equation with x and y, like x² + y² = 25.');
  const [l, r, more] = raw.split('=');
  if (r === undefined || more !== undefined || !l.trim() || !r.trim()) fail('Write it as an equation, with one equals sign.', 'eq');
  const F = simplify(sub(readXY(l, 'eq'), readXY(r, 'eq')));
  if (!uses(F, 'y')) fail('There’s no y in it.', 'eq');
  if (!uses(F, 'x')) fail('There’s no x in it.', 'eq');
  const raws = [simplify(derive(F, [], 'x')), simplify(derive(F, [], 'y'))];
  const g = common(...raws);
  const [Fx, Fy] = g > 1 ? raws.map((m) => simplify(expand(bin('/', m, num(g))))) : raws;
  const dy = simplify(neg(bin('/', Fx, Fy)));
  const { steps, add } = stepList();
  add('Differentiate both sides', `${DX}(${show(readXY(l, 'eq'))}) = ${DX}(${show(readXY(r, 'eq'))})`, 'y depends on x, so every time you differentiate a y, multiply by y′.', 'chain');
  // Term by term, with y′ next to the y parts.
  const side = (f: Node): Markup => {
    const [a, b] = [simplify(derive(f, [], 'x')), simplify(derive(f, [], 'y'))];
    const zero = (m: Node) => exact(m)?.isZero();
    const yp = zero(b) ? '' : exact(b)?.isOne() ? "y'" : `${b.t === 'bin' && (b.op === '+' || b.op === '-') ? `(${show(b)})` : show(b)} y'`;
    return zero(a) ? yp || '0' : yp ? `${show(a)} + ${yp}`.replace('+ -', '- ') : show(a);
  };
  add('Do each piece', `${side(simplify(readXY(l, 'eq')))} = ${side(simplify(readXY(r, 'eq')))}`, 'Regular rules, with a y′ for each y.');
  add('Get y′ alone', `y' = ${show(dy)}`, 'Put the y′ pieces on one side, factor it out, and divide.', 'dy');
  let answer: Markup = `{dy/dx} = ${show(dy)}`;
  let figure: KitOk['figure'];
  const pt = has(i, 'px') || has(i, 'py');
  const asks: KitOk['asks'] = [
    askPick({ id: 'chain', teach: 'y is secretly a function of x. So by the chain rule, the derivative of y² is 2y **times y′**.', prompt: 'What’s the derivative of y³?', options: ['3y² · y′', '3y²', 'y′³'], why: 'Power rule, then times y′ for the inside.', after: `${DX} y^3 = 3 y^2 y'` }),
    askPick({ id: 'dy', teach: 'Now it’s just algebra. Collect everything with y′ on one side, factor it out, then divide.', prompt: 'What’s dy/dx?', options: [...new Set([str(dy), str(simplify(neg(dy))), str(simplify(bin('/', num(1), dy)))])], why: 'Minus the x part over the y part.', after: answer }),
  ];
  const details: KitOk['details'] = [];
  if (pt) {
    const [a, b] = [point(i, 'px', 'the point’s x'), point(i, 'py', 'the point’s y')];
    const [A, B] = [at(a, 0), at(b, 0)];
    if (Math.abs(at2(F, A, B)) > 1e-6 * Math.max(1, Math.abs(A), Math.abs(B)) ** 2) fail('That point isn’t on the curve. Put it into the equation to check.', 'px');
    const m = valueAt(put(dy, b, 'y'), a);
    const up = !Number.isFinite(m.v);
    add(`At (${plain(show(a))}, ${plain(show(b))})`, up ? '"vertical tangent"' : `y' ${eqv(m)}`, up ? 'The bottom is 0 there, so the tangent goes straight up.' : 'Put both x and y in.', 'at');
    const [ra, rb, rm] = [exact(a), exact(b), up ? null : exact(put(dy, b, 'y'), exact(a) ?? undefined)];
    const T = up ? `x = ${show(a)}` : lineOf({ v: m.v, r: rm }, { v: A, r: ra }, { v: B, r: rb });
    details.push({ label: 'Tangent line there', value: T });
    if (!up) { answer += `,  "slope" ${m.exact ? '=' : '≈'} ${m.m}`; asks.push(askNum({ id: 'at', teach: 'Implicit derivatives need both numbers, because a curve can have two heights at the same x.', prompt: `What’s the slope at (${plain(show(a))}, ${plain(show(b))})?`, context: `y' = ${show(dy)}`, answer: m.v, why: 'Put in x and y.', after: `y' ${eqv(m)}` })); }
    figure = <Curve2 F={F} at={[A, B]} m={up ? Infinity : m.v} />;
  } else figure = <Curve2 F={F} />;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `dy/dx for ${raw.trim()}`, caption: pt ? undefined : 'Add a point to get the slope there.', details, figure, graph: { text: raw.trim() }, things: [{ kind: 'equation', key: 'curve', label: 'The curve', text: raw.trim() }], asks,
    guide: { goal: 'Find the slope of a curve you can’t easily solve for y.', idea: 'You don’t have to get y alone. Just differentiate **both sides**, and remember that y is a function of x: each y brings a **y′** with it.', plan: ['Differentiate both sides.', 'Put a y′ next to every y piece.', 'Solve for y′.'], watch: ['xy needs the product rule: y + x·y′.', 'A plain number on the right becomes 0.'], check: 'On a circle, the tangent should be at right angles to the line from the middle.' },
  };
}
/** The curve F(x, y) = 0, traced out square by square. */
function Curve2({ F, at: p, m }: { F: Node; at?: [number, number]; m?: number }) {
  // Find how big the curve is, then draw that much of it.
  const val = (x: number, y: number) => at2(F, x, y);
  let r = p ? Math.max(3, Math.abs(p[0]) * 1.5, Math.abs(p[1]) * 1.5) : 6;
  const hits = (R: number) => { let out = 0; const N = 24; for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const [x, y] = [-R + (2 * R * a) / N, -R + (2 * R * b) / N]; const h = (2 * R) / N; if (val(x, y) * val(x + h, y) < 0 || val(x, y) * val(x, y + h) < 0) out++; } return out; };
  if (!p) for (const R of [2, 3.5, 6, 11, 20]) if (hits(R) >= 12) { r = R * 1.15; break; }
  const N = 64;
  const [W, H] = [1.5 * r, r];
  const segs: string[] = [];
  const [w, h] = [300, 200];
  const X = (x: number) => ((x + W) / (2 * W)) * w;
  const Y = (y: number) => ((H - y) / (2 * H)) * h;
  const M = Math.round(N * 1.5);
  const grid = Array.from({ length: M + 1 }, (_, a) => Array.from({ length: N + 1 }, (_, b) => val(-W + (2 * W * a) / M, -H + (2 * H * b) / N)));
  for (let a = 0; a < M; a++) for (let b = 0; b < N; b++) {
    const c = [[a, b], [a + 1, b], [a + 1, b + 1], [a, b + 1]] as const;
    const pts: [number, number][] = [];
    for (let k = 0; k < 4; k++) {
      const [q, s] = [c[k], c[(k + 1) % 4]];
      const [u, v] = [grid[q[0]][q[1]], grid[s[0]][s[1]]];
      if (!Number.isFinite(u) || !Number.isFinite(v) || u * v > 0 || (u === 0 && v === 0)) continue;
      const t = u / (u - v);
      pts.push([-W + (2 * W * (q[0] + t * (s[0] - q[0]))) / M, -H + (2 * H * (q[1] + t * (s[1] - q[1]))) / N]);
    }
    if (pts.length >= 2) segs.push(`M${X(pts[0][0]).toFixed(1)},${Y(pts[0][1]).toFixed(1)}L${X(pts[1][0]).toFixed(1)},${Y(pts[1][1]).toFixed(1)}`);
  }
  const L = W * 0.7;
  return (
    <svg className="fig kit-plot" viewBox={`0 0 ${w} ${h}`} role="img" aria-label="The curve and its tangent line" style={{ overflow: 'hidden' }}>
      <line className="fig-axis" x1={0} x2={w} y1={Y(0)} y2={Y(0)} /><line className="fig-axis" y1={0} y2={h} x1={X(0)} x2={X(0)} />
      <path className="kit-curve" d={segs.join('')} />
      {p && (m === Infinity ? <line className="kit-curve" data-tone="coral" x1={X(p[0])} x2={X(p[0])} y1={0} y2={h} /> : <line className="kit-curve" data-tone="coral" x1={X(p[0] - L)} x2={X(p[0] + L)} y1={Y(p[1] - m! * L)} y2={Y(p[1] + m! * L)} />)}
      {p && <circle className="kit-dot" data-tone="coral" cx={X(p[0])} cy={Y(p[1])} r={4.5} />}
    </svg>
  );
}

const poly = (r: Rng, deg: number) => { let s = ''; for (let k = deg; k >= 0; k--) { const c = k === deg ? int(r, 1, 4) : int(r, -6, 6); if (!c) continue; const v = k ? `${Math.abs(c) === 1 ? '' : Math.abs(c)}x${k > 1 ? `^${k}` : ''}` : String(Math.abs(c)); s += s ? ` ${c < 0 ? '-' : '+'} ${v}` : `${c < 0 ? '-' : ''}${v}`; } return s; };
const SHAPES: ((r: Rng) => string)[] = [(r) => poly(r, 3), (r) => `(${int(r, 2, 5)}x + ${int(r, 1, 9)})^${int(r, 3, 6)}`, (r) => `x^${int(r, 2, 4)} sin(x)`, (r) => `x e^(${int(r, 2, 5)}x)`, (r) => `(x + ${int(r, 1, 5)})/(x - ${int(r, 1, 5)})`, (r) => `sin(${int(r, 2, 6)}x)`, (r) => `ln(x^2 + ${int(r, 1, 9)})`, (r) => `sqrt(${int(r, 2, 5)}x + ${int(r, 1, 9)})`, (r) => `x^2 ln(x)`.replace('2', String(int(r, 2, 4)))];
const kit: KitDef = {
  modes: [
    { id: 'rules', label: 'Rules', title: 'Find f′(x), with every rule shown', solve: rules, fields: (i) => [NTH, fnBox('f', 'f(x)', 'x^2 sin(3x)'), { kind: 'num', key: 'a', label: choiceOf(NTH, i) === '1' ? 'Slope at x =' : 'At x =', optional: true }], examples: [{ f: 'x^3 - 4x^2 + 5x - 2' }, { f: 'x^2 sin(x)' }, { f: '(3x + 1)^5' }, { f: '(x^2 + 1)/(x - 3)', a: '2' }, { f: 'e^(2x) cos(x)' }, { c_nth: '2', f: 'x^4 - 6x^2 + 3x', a: '1' }], make: (r, c) => ({ ...(c.c_nth ? { c_nth: c.c_nth } : {}), f: pick(r, SHAPES)(r), a: has(c, 'a') ? String(int(r, 1, 4)) : '' }) },
    { id: 'tangent', label: 'Tangent line', title: 'The line that touches the curve', solve: tangent, fields: [{ kind: 'choice', key: 'c_line', label: 'Which line', options: [{ id: 'tangent', label: 'tangent' }, { id: 'normal', label: 'normal' }] }, fnBox('f', 'f(x)', 'x^2 - 3x'), { kind: 'num', key: 'a', label: 'At x =' }], examples: [{ f: 'x^2 - 3x + 1', a: '3' }, { f: 'x^3', a: '1', c_line: 'normal' }, { f: 'sin(x)', a: 'π/3' }], make: (r) => ({ f: pick(r, [poly(r, 2), poly(r, 3), `sqrt(x)`, `${int(r, 2, 12)}/x`]), a: String(pick(r, [1, 4, 1, 4, 9])) }) },
    { id: 'def', label: 'Definition', title: 'The long way, from the limit', solve: definition, fields: [fnBox('f', 'f(x)', 'x^2 + 3x')], examples: [{ f: 'x^2 + 3x' }, { f: 'x^3' }, { f: '5 - 2x^2' }], make: (r) => ({ f: pick(r, [poly(r, 2), poly(r, 2), `x^3 ${nz(r, -5, 5) < 0 ? '-' : '+'} ${int(r, 2, 6)}x`]) }) },
    { id: 'implicit', label: 'Implicit', title: 'dy/dx when y isn’t alone', solve: implicit, fields: [{ kind: 'expr', key: 'eq', label: 'The equation', wants: 'curve', placeholder: 'x^2 + y^2 = 25', reads: (v) => { try { const [l, q] = v.split('='); return `${show(readXY(l, 'eq'))} = ${show(readXY(q, 'eq'))}`; } catch { return null; } } }, { kind: 'num', key: 'px', label: 'Point x', optional: true }, { kind: 'num', key: 'py', label: 'Point y', optional: true }], examples: [{ eq: 'x^2 + y^2 = 25', px: '3', py: '4' }, { eq: 'x^2 + x y + y^2 = 7', px: '1', py: '2' }, { eq: 'x^3 + y^3 = 6x y', px: '3', py: '3' }, { eq: 'y^2 = x^3' }], make: (r) => { const [a, b, c] = pick(r, [[3, 4, 25], [4, 3, 25], [5, 12, 169], [6, 8, 100], [8, 15, 289]]); const [x, y] = [int(r, 1, 3), int(r, 1, 3)]; return pick(r, [{ eq: `x^2 + y^2 = ${c}`, px: String(a), py: String(b) }, { eq: `x^2 + ${int(r, 2, 4)}y^2 = 1`, px: '', py: '' }, { eq: `x^2 y + y^2 = ${x * x * y + y * y}`, px: String(x), py: String(y) }]); } },
  ],
  khan: [khan('unit', 'Differentiation', 'https://www.khanacademy.org/math/ap-calculus-ab/ab-differentiation-2-new')],
};
export default kit;
