import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { fmtR } from '../../math/markup';
import { askNum, askPick, choiceOf, has, int, khan, n, np, nz, pick, fail, stepList, text, type Inputs, type KitDef, type KitField, type KitOk, type Rng } from '../kit';
import { Plot } from '../figures';
import { Wave } from '../toys';
import { derive, graphText, mul, neg, num as numNode, sub, x as X } from '../math/expr';
import { plain } from '../math/geo';
import { at, both, D, eqv, exact, fnBox, val as tidy, point, polyOf, put, read, show, simplify, str, uses, valueAt, windowOf, settles, zeros, type Node, rule } from './calc';
import { area, integrate, type IStep } from './integrate';

/** Integrals: antiderivatives with steps, areas with the fundamental theorem, and derivatives of integrals. */

const wrap = (f: Node): Markup => { const m = show(f); return (f.t === 'bin' && (f.op === '+' || f.op === '-')) || f.t === 'neg' ? `(${m})` : m; };
const Int = (f: Node, d = 'x', a?: Markup, b?: Markup): Markup => `∫${a !== undefined ? `_{${a}}^{${b}}` : ''} ${wrap(f)} d${d}`;
const inU = (f: Node) => show(put(f, { t: 'var', name: 'u' }));
const FAIL = 'UJI can’t find an antiderivative for that one.';

/** What was done, one step each. Plain power-rule pieces are taken together. */
function howSteps(log: IStep[], add: ReturnType<typeof stepList>['add']) {
  const easy = log.filter((s) => s.rule === 'Power rule' || s.rule === 'Constant');
  for (const s of log.filter((q) => !easy.includes(q)).slice(0, 8)) {
    if (s.u) {
      add('Pick u', `u = ${show(s.u.u)},   du = ${wrap(s.u.du) === '1' ? '' : wrap(s.u.du)} dx`, s.why, 'u');
      add('Write it all in u', `${Int(s.of)} = ∫ ${wrap(put(s.u.inner, { t: 'var', name: 'u' }))} du`, 'Every x has to go, and dx turns into du.');
      add('Integrate', `${inU(s.u.F)}`, undefined);
      add('Put x back', show(simplify(s.gives)), `Swap u for ${str(s.u.u)}.`);
    } else add(s.rule, `${['Multiply it out', 'Divide first', 'Split it up', 'Partial fractions'].includes(s.rule) ? `${show(s.of)} = ${show(s.gives)}` : `${Int(s.of)} = ${show(simplify(s.gives))}`}`, s.why, 'rule');
  }
  if (easy.length) add(easy.length > 1 ? 'Power rule on each piece' : easy[0].rule, easy.map((s) => `${show(s.of)} → ${show(simplify(s.gives))}`).join(',   '), easy[0].rule === 'Constant' && easy.length === 1 ? easy[0].why : 'Add one to the power, then divide by the new power.', 'rule');
}
/** Wrong antiderivatives people really write. */
function slips(f: Node, F: Node): string[] {
  const p = polyOf(f);
  const out: Node[] = [];
  if (p && p.length > 1) out.push(D(f), simplify(mul(f, X)));
  if (f.t === 'bin' && f.op === '^' && !uses(f.a)) out.push(simplify(mul(f, D(f.b))), f);
  out.push(neg(F), simplify(mul(numNode(2), F)), D(f), f);
  const seen = new Set([str(F)]);
  return out.map((m) => { try { return str(simplify(m)); } catch { return ''; } }).filter((s) => s && s !== '0' && !seen.has(s) && !!seen.add(s)).slice(0, 3).map((s) => `${s} + C`);
}
const KIND: [RegExp, string][] = [[/Substitute/, 'u-substitution'], [/parts/, 'integration by parts'], [/Partial/, 'partial fractions']];
const methodOf = (log: IStep[]) => KIND.find(([re]) => log.some((s) => re.test(s.rule)))?.[1] ?? 'the basic rules';
function methodAsk(f: Node, log: IStep[]): KitOk['asks'] {
  const m = methodOf(log);
  if (m === 'the basic rules' && !polyOf(f)) return [];
  const u = log.find((s) => s.u)?.u;
  return [
    askPick({ id: 'rule', teach: 'First, look at the shape. An inside whose derivative is also there means **substitution**. Two unrelated things multiplied, like x·eˣ, means **parts**. A sum of powers just needs the basic rules.', prompt: 'Which way in?', context: Int(f), options: [m, ...['the basic rules', 'u-substitution', 'integration by parts'].filter((x) => x !== m)], why: log.find((s) => s.u)?.why ?? log[0].why, after: Int(f) }),
    ...(u ? [askPick({ id: 'u', teach: 'Pick the **inside** as u: the thing under the root, in the power, or in the brackets.', prompt: 'What should u be?', options: [...new Set([str(u.u), 'x', str(u.du), str(f)])].slice(0, 3), why: `Its derivative, ${str(u.du)}, takes care of the rest.`, after: `u = ${show(u.u)},   du = ${wrap(u.du)} dx` })] : []),
  ];
}

/** The whole family: same shape, slid up and down by C. */
function Family({ F, f, c0 }: { F: Node; f: Node; c0: number }) {
  const [c, setC] = useState(c0);
  const G = (v: number) => at(F, v);
  const x = windowOf(G, [-1.5, 1.5]);
  const span = [0.1, 0.3, 0.5, 0.7, 0.9].map((k) => G(x[0] + k * (x[1] - x[0]))).filter(Number.isFinite);
  const step = Math.max(1, Math.round((Math.max(...span, 1) - Math.min(...span, 0)) / 6));
  return (
    <div className="kit-live">
      <Plot label={`Antiderivatives of ${str(f)}`} x={x} curves={[...[-3, -2, -1, 1, 2, 3].map((k) => ({ f: (v: number) => G(v) + k * step, faint: true, tone: 'ink' as const })), { f: (v) => G(v) + c }]} points={Number.isFinite(G(0)) ? [{ x: 0, y: G(0) + c }] : []} />
      <Wave label="Slide C" value={c} min={-3 * step} max={3 * step} step={step >= 4 ? 1 : 0.5} onChange={setC} format={(v) => `C = ${np(v)}`} />
    </div>
  );
}

function anti(i: Inputs): KitOk {
  const f = read(text(i, 'f', 'Type the function first.'), 'f');
  const r = integrate(f);
  if (!r) return fail(`${FAIL} Some functions, like e^(x²), don’t have one you can write down. The area tab can still find the number.`, 'f');
  const { F, log } = r;
  const { steps, add } = stepList();
  howSteps(log, add);
  add('Don’t forget + C', `${Int(f)} = ${show(F)} + C`, 'A constant disappears when you differentiate, so there could be any number on the end.', 'c');
  const asks = methodAsk(f, log);
  asks.push(askPick({ id: 'F', teach: 'Undo the derivative. If you’re not sure, differentiate your answer and see if you get back to the start.', prompt: 'Which one is it?', options: [`${str(F)} + C`, ...slips(f, F)], why: `Its derivative is ${str(f)}.`, after: `${show(F)} + C` }));
  asks.push(askPick({ id: 'c', teach: 'x² and x² + 7 have the **same** derivative.', prompt: 'So why the + C?', options: ['the original could have had any constant', 'to make it longer', 'C is always 0'], why: 'Differentiating wipes constants out.', after: `${show(F)} + C` }));
  let answer: Markup = `${show(F)} + C`;
  let c0 = 0;
  if (has(i, 'x0') || has(i, 'y0')) {
    const [a, b] = [point(i, 'x0', 'the x'), point(i, 'y0', 'the value there')];
    const v = valueAt(F, a);
    if (!Number.isFinite(v.v)) fail('The antiderivative isn’t defined at that x.', 'x0');
    const C = simplify(sub(b, simplify(put(F, a))));
    const cv = valueAt(C, numNode(0));
    c0 = cv.v;
    add('Use the point to find C', `${both(v)} + C = ${show(b)}`, `F(${str(a)}) has to be ${str(b)}.`, 'C');
    const total = cv.exact && exact(C) ? `${show(F)}${cv.v === 0 ? '' : ` ${cv.v < 0 ? '-' : '+'} ${fmtR(exact(C)!.abs())}`}` : `${show(F)} ${cv.v < 0 ? '-' : '+'} ${n(Math.abs(cv.v))}`;
    add('So', `C ${eqv(cv)},   F(x) = ${total}`);
    answer = `F(x) = ${total}`;
    asks.push(askNum({ id: 'C', teach: 'Now there’s a point it has to go through. That picks out just one curve.', prompt: 'What’s C?', context: `${both(v)} + C = ${show(b)}`, answer: cv.v, why: 'Take away F at that x.', after: `C ${eqv(cv)}` }));
  }
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Integral of ${str(f)}`, caption: methodOf(log) === 'the basic rules' ? undefined : `By ${methodOf(log)}.`,
    details: [{ label: 'Check: its derivative', value: show(f) }],
    figure: <Family key={show(f) + c0} F={F} f={f} c0={c0} />, graph: { text: `y = ${graphText(F)}`, more: [`y = ${graphText(f)}`] },
    things: [rule('f', 'The function', f), rule('F', 'Its antiderivative', F)], asks,
    guide: { goal: `Find the antiderivative of $${show(f)}$.`, idea: 'This is the derivative **backwards**: what function has this as its slope?', plan: ['See which method fits.', 'Work it out.', 'Add C.', 'Check by differentiating.'], watch: ['There’s no product rule for integrals. ∫fg isn’t ∫f × ∫g.', 'The power rule doesn’t work on 1/x: that’s ln|x|.'], check: 'Differentiate your answer. You should land back on the question.' },
  };
}

const ASK: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_ask', label: 'Find', options: [{ id: 'area', label: 'the area' }, { id: 'mean', label: 'the average height', title: 'The average value of the function' }] };
function definite(i: Inputs): KitOk {
  const mean = choiceOf(ASK, i) === 'mean';
  const f = read(text(i, 'f', 'Type the function first.'), 'f');
  const [a, b] = [point(i, 'a', 'where it starts'), point(i, 'b', 'where it ends')];
  const [A, B] = [at(a, 0), at(b, 0)];
  const g = (v: number) => at(f, v);
  const [lo, hi] = [Math.min(A, B), Math.max(A, B)];
  if (A === B && !Number.isFinite(g(A))) fail('The function isn’t there at that x.', 'a');
  if (!settles(g, A, B)) fail('The function has a gap or shoots off to infinity somewhere in there, so this area doesn’t come out to a number UJI can trust.', 'a');
  const n2 = area(g, A, B, 1111);
  const r = integrate(f);
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const [ma, mb] = [show(a), show(b)];
  let val: { m: Markup; v: number; exact: boolean } = { m: n(n2), v: n2, exact: false };
  if (r) {
    const [Fa, Fb] = [valueAt(r.F, a), valueAt(r.F, b)];
    if (Number.isFinite(Fa.v) && Number.isFinite(Fb.v) && Math.abs(Fb.v - Fa.v - n2) < 1e-4 * Math.max(1, Math.abs(n2))) {
      howSteps(r.log, add);
      add('Antiderivative', `F(x) = ${show(r.F)}`, 'No + C needed: it would cancel.', 'F');
      add('Top end minus bottom end', `F(${mb}) - F(${ma})`, 'The fundamental theorem: the area is how much F changes.', 'ftc');
      let ex: Node | null = null;
      try { ex = simplify(sub(simplify(put(r.F, b)), simplify(put(r.F, a)))); } catch { /* decimals then */ }
      const v = Fb.v - Fa.v;
      val = ex && Math.abs(at(ex, 0) - v) < 1e-9 * Math.max(1, Math.abs(v)) ? valueAt(ex, numNode(0)) : { m: n(v), v, exact: false };
      add('Work it out', `${/^-/.test(Fb.m) ? `(${Fb.m})` : Fb.m} - ${/^-|[+ -]/.test(Fa.m) ? `(${Fa.m})` : Fa.m} ${eqv(val)}`, undefined, 'val');
      asks.push(askPick({ id: 'F', teach: 'Start with an antiderivative. You can leave the C off here.', prompt: `Which one has ${str(f)} as its derivative?`, options: [str(r.F), ...slips(f, r.F).map((s) => s.replace(' + C', ''))], why: 'Differentiate it to check.', after: `F(x) = ${show(r.F)}` }));
      asks.push(askNum({ id: 'ftc', teach: 'The **fundamental theorem of calculus**: the area from a to b is just F(b) − F(a).', prompt: `What’s F(${plain(mb)})?`, context: `F(x) = ${show(r.F)}`, answer: Fb.v, why: 'Put the top number in.', after: `F(${mb}) ${eqv(Fb)}` }));
    }
  }
  if (!steps.length) { add('No antiderivative you can write down', Int(f), 'So UJI adds up thousands of thin slices instead.', 'val'); add('Add up the slices', `${Int(f, 'x', ma, mb)} ≈ ${n(n2)}`, undefined, 'val'); }
  asks.push(askNum({ id: 'val', teach: 'Take away the value at the bottom end.', prompt: 'So what’s the integral?', answer: val.v, why: 'F at the top minus F at the bottom.', after: `${Int(f, 'x', ma, mb)} ${eqv(val)}` }));
  // Parts under the axis count as negative.
  const cross = lo < hi ? zeros(g, lo, hi, 800).filter((v) => v > lo + 1e-9 && v < hi - 1e-9) : [];
  // Hundreds of little waves are one shape to look at, not hundreds.
  const cuts = [lo, ...cross, hi];
  const shown = cuts.length > 60 ? [lo, hi] : cuts;
  const total = cuts.slice(1).reduce((s, c, k) => s + Math.abs(area(g, cuts[k], c)), 0);
  const mixed = Math.abs(total - Math.abs(val.v)) > 1e-6 * Math.max(1, total);
  const pad = Math.max(0.5, (hi - lo) * 0.3);
  // The average height is the area, spread evenly over the width.
  if (mean && A === B) fail('An average needs some width: give two different x’s.', 'b');
  const tall = mean ? tidy(val.v / (B - A)) : null;
  if (tall) {
    add('Spread it over the width', `{1/${/^-/.test(ma) ? `${mb} - (${ma})` : `${mb} - ${ma}`}} · ${/^-|[+ -]/.test(val.m) ? `(${val.m})` : val.m} ${eqv(tall)}`, 'The average height is the area ÷ how wide it is.', 'mean');
    asks.push(askNum({ id: 'mean', teach: 'A rectangle this wide with the **same area** would be as tall as the average value. So divide the area by the width.', prompt: 'So what’s the average value?', context: `${Int(f, 'x', ma, mb)} ${eqv(val)}`, answer: tall.v, slip: [[val.v, 'That’s the area. Divide it by the width.']], why: `${np(Number(val.v.toPrecision(5)))} ÷ ${np(Number((B - A).toPrecision(5)))}.`, after: `"average" ${eqv(tall)}` }));
  }
  const answer = tall ? `"average" ${eqv(tall)}` : `${Int(f, 'x', ma, mb)} ${eqv(val)}`;
  return {
    ok: true, answer, answerPlain: tall ? `average ${tall.exact ? '=' : '≈'} ${plain(tall.m)}` : `∫ from ${plain(ma)} to ${plain(mb)} ${val.exact ? '=' : '≈'} ${plain(val.m)}`, answerSize: 'lg', steps, label: `∫ ${str(f)} from ${plain(ma)} to ${plain(mb)}`, caption: mixed ? 'Below the axis counts as negative, so some of it cancels.' : A > B ? 'It runs backwards, from right to left, so the sign flips.' : val.v < 0 ? 'It’s all below the axis, so it’s negative.' : undefined,
    details: [...(mixed ? [{ label: 'Actual area, all positive', value: n(total) }] : []), ...(tall ? [{ label: 'Area', value: `${Int(f, 'x', ma, mb)} ${eqv(val)}` }] : A !== B ? [{ label: 'Average height', value: n(val.v / (B - A)) }] : [])],
    figure: <Plot label={`The area under ${str(f)}`} x={[lo - pad, hi + pad]} curves={[{ f: g }]} shade={shown.slice(1).map((c, k) => ({ f: g, from: shown[k], to: c, tone: g((shown[k] + c) / 2) < 0 ? 'coral' : 'accent' }))} hlines={tall ? [{ y: tall.v, label: 'average', tone: 'green' }] : []} />,
    graph: { text: `y = ${graphText(f)}` }, quantities: [...(tall ? [{ key: 'mean', label: 'Average value', value: tall.v }] : []), { key: 'area', label: 'Integral', symbol: 'A', value: val.v }], asks,
    guide: { goal: 'Find the area under the curve.', idea: 'Adding up infinitely many thin slices sounds awful. The **fundamental theorem** says you don’t have to: find F, and see how much it changes.', plan: ['Find an antiderivative F.', 'Work out F at the top number.', 'Take away F at the bottom number.'], watch: ['Top minus bottom, in that order.', 'Area under the axis comes out negative.'], check: `The average height, ${np(Number((val.v / (B - A || 1)).toPrecision(3)))}, should look about right on the picture.` },
  };
}

/** d/dx of ∫ from a to g(x): the other half of the fundamental theorem. */
function accum(i: Inputs): KitOk {
  const f = read(text(i, 'f', 'Type what’s inside the integral.'), 'f', 't');
  const [lo, hi] = [read(text(i, 'a', 'Give the bottom number.'), 'a'), read(text(i, 'g', 'Give the top: x, or something with x.'), 'g')];
  if (!uses(lo) && !uses(hi)) fail('One end needs an x in it. With two plain numbers the derivative is just 0.', 'g');
  const sub1 = (q: Node) => simplify(put(f, q, 't'));
  const part = (q: Node) => simplify(mul(put(f, q, 't'), derive(q)));
  const [dh, dl] = [simplify(derive(hi)), simplify(derive(lo))];
  const d = simplify(uses(lo) ? (uses(hi) ? sub(part(hi), part(lo)) : neg(part(lo))) : part(hi));
  const ft = show(f);
  const { steps, add } = stepList();
  add('The integral and the derivative undo each other', `{d/dx} ∫_{a}^{x} f(t) dt = f(x)`, 'That’s the fundamental theorem, the other way around.', 'one');
  if (uses(hi)) add('Put the top in for t', `f(${show(hi)}) = ${show(sub1(hi))}`, undefined, 'one');
  if (uses(hi) && hi.t !== 'var') add('Times its derivative', `${wrap(sub1(hi))} · ${wrap(dh)}`, 'The top is a function of x, so the chain rule applies.', 'chain');
  if (uses(lo)) add('The bottom counts as minus', `-(${show(sub1(lo))}) · ${wrap(dl)}`, 'Swapping the ends flips the sign.');
  const answer = `{d/dx} ∫_{${show(lo)}}^{${show(hi)}} ${wrap(f)} dt = ${show(d)}`;
  add('So', answer);
  const chain = uses(hi) && hi.t !== 'var';
  return {
    ok: true, answer, answerPlain: `d/dx = ${str(d)}`, answerSize: 'lg', steps, label: `Derivative of an integral of ${plain(ft)}`, caption: uses(lo) || uses(hi) ? 'The number at the other end doesn’t matter.' : undefined, details: [],
    figure: <Plot label="The function inside the integral" x={windowOf((v) => at(f, v, 't'), [0, 3])} curves={[{ f: (v) => at(f, v, 't') }]} shade={[{ f: (v) => at(f, v, 't'), from: 0, to: 2 }]} points={[{ x: 2, y: at(f, 2, 't'), label: 'grows by this much' }]} />,
    asks: [
      askPick({ id: 'one', teach: 'The integral adds up area as x moves right. How fast does the area grow? By the **height** of the curve right there.', prompt: 'So what’s d/dx of ∫ f(t) dt from a to x?', options: ['f(x)', 'f(x) − f(a)', 'f′(x)'], why: 'The height is how fast the area grows.', after: `{d/dx} ∫_{a}^{x} f(t) dt = f(x)` }),
      ...(chain ? [askPick({ id: 'chain', teach: 'The top isn’t just x, so use the **chain rule**.', prompt: `What do you multiply by?`, options: [str(dh), str(hi), '1'].filter((v, j, all) => all.indexOf(v) === j), why: `That’s the derivative of ${str(hi)}.`, after: answer })] : []),
    ],
    guide: { goal: 'Differentiate an integral without working it out.', idea: 'Picture painting under a curve, left to right. The paint you’re using **right now** depends only on how tall the curve is right now.', plan: ['Put the top end in for t.', 'Multiply by the top end’s derivative.'], watch: ['If x is at the bottom, there’s a minus sign.'], check: 'The answer has x in it, never t.' },
  };
}

const term = (r: Rng, k: number) => { const c = int(r, 1, 6); return `${c === 1 ? '' : c}${k ? `x${k > 1 ? `^${k}` : ''}` : c === 1 ? '1' : ''}`; };
const EASY: ((r: Rng) => string)[] = [(r) => `${3 * int(r, 1, 3)}x^2 ${nz(r, -1, 1) < 0 ? '-' : '+'} ${2 * int(r, 1, 5)}x + ${int(r, 1, 9)}`, (r) => `${term(r, 3)} - ${term(r, 1)}`];
const HARD: ((r: Rng) => string)[] = [...EASY, (r) => `(${int(r, 2, 5)}x + ${int(r, 1, 7)})^${int(r, 2, 6)}`, (r) => `x (x^2 + ${int(r, 1, 9)})^${int(r, 2, 5)}`, (r) => `e^(${int(r, 2, 6)}x)`, (r) => `cos(${int(r, 2, 6)}x)`, (r) => `x e^(${int(r, 2, 5)}x)`, (r) => `${int(r, 2, 9)}/x`, (r) => `x sin(${int(r, 2, 5)}x)`, (r) => `x/(x^2 + ${int(r, 1, 9)})`];
const kit: KitDef = {
  modes: [
    { id: 'anti', label: 'Antiderivative', title: '∫ f(x) dx, with steps', solve: anti, fields: [fnBox('f', 'f(x)', '3x^2 + 2x'), { kind: 'num', key: 'x0', label: 'Goes through x', optional: true }, { kind: 'num', key: 'y0', label: 'and y', optional: true }], examples: [{ f: '3x^2 - 4x + 5' }, { f: 'x (x^2 + 1)^4' }, { f: 'x e^(2x)' }, { f: '6x^2 - 2', x0: '1', y0: '5' }, { f: '(3x + 1)/(x^2 + x - 2)' }], make: (r, c) => (has(c, 'x0') ? { f: pick(r, EASY)(r), x0: String(int(r, 0, 2)), y0: String(int(r, -5, 9)) } : { f: pick(r, HARD)(r), x0: '', y0: '' }) },
    { id: 'definite', label: 'Area', title: 'From one x to another', solve: definite, fields: [ASK, fnBox('f', 'f(x)', 'x^2'), { kind: 'num', key: 'a', label: 'From' }, { kind: 'num', key: 'b', label: 'To' }], examples: [{ f: 'x^2 + 1', a: '0', b: '3' }, { f: 'sin(x)', a: '0', b: 'π' }, { f: 'x^2 - 4', a: '0', b: '3' }, { f: 'e^(-x^2)', a: '0', b: '1' }, { c_ask: 'mean', f: 'x^2', a: '0', b: '3' }], make: (r) => { const a = int(r, -2, 2); return { f: pick(r, [...EASY, (q: Rng) => `${int(q, 5, 9)} - x^2`, () => 'sqrt(x + 3)'])(r), a: String(a), b: String(a + int(r, 1, 4)) }; } },
    { id: 'accum', label: 'd/dx of an integral', title: 'The fundamental theorem, the other way', solve: accum, fields: [fnBox('f', 'Inside, f(t)', 'cos(t^2)', 't'), fnBox('a', 'Bottom', '0', 'x', { wants: undefined }), fnBox('g', 'Top', 'x^2', 'x', { wants: undefined })], examples: [{ f: 'sqrt(1 + t^3)', a: '1', g: 'x' }, { f: 'cos(t)', a: '0', g: 'x^2' }, { f: 'e^(t^2)', a: 'x', g: '3' }], make: (r) => ({ f: pick(r, ['cos(t^2)', 'sqrt(1 + t^2)', '1/(1 + t^4)', 'e^(-t^2)', 't^3 + 1']), a: String(int(r, 0, 4)), g: pick(r, ['x', 'x^2', '3x', 'x^3', 'sin(x)']) }) },
  ],
  khan: [khan('unit', 'AP Calculus AB', 'https://www.khanacademy.org/math/ap-calculus-ab')],
};
export default kit;
