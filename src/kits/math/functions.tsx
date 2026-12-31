import { Rational } from '../../math/rational';
import { toPlain, type Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, eqn, fail, int, khan, n, nz, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk, type Rng, frac } from '../kit';
import { NumberLine, Plot, Stack } from '../figures';
import { Flaps } from '../toys';
import { asInequality, asIntervals, asNumberLine, both, contains, endR, type SolutionSet } from './intervals';
import { at, exact, expand, graphText, num, polyOf, put, read, shortest, show, simplify, uses, x, type Node } from './expr';
import { allBut, realRoots, whereSign } from './roots';
import { count, plainShow, undo } from './undo';
import { trimPoly } from '../../math/poly';

/** Functions: putting numbers in, one inside another, inverses, domains, and telling whether something is a function. */

const plain = (m: Markup) => toPlain(m).replace(/-/g, '−');
const reads = (v: string) => show(read(v, 'f'));
const y: Node = { t: 'var', name: 'y' };

/** A value as exact markup when there's one, else rounded with ≈. */
function value(f: Node, a: Node): { m: Markup; v: number; exactly: boolean } {
  const whole = put(f, a);
  const v = at(whole, 0);
  const r = exact(whole);
  if (r) return { m: r.isInteger() ? r.toString() : n(v) === String(v) ? n(v) : show(num(r)), v, exactly: true };
  if (!Number.isFinite(v)) return { m: '"undefined"', v, exactly: false };
  const s = show(simplify(whole));
  return { m: s, v, exactly: false };
}
/** A number box that may hold √2, π/2 or 3/4. */
function point(i: Inputs, key: string, what: string): Node {
  const a = read(text(i, key, `Give ${what} too.`), key);
  if (uses(a)) fail(`${what[0].toUpperCase()}${what.slice(1)} should be a number.`, key);
  return a;
}

/** A window around the interesting part of a curve. */
function windowOf(f: Node, near: number[] = [0]): [number, number] {
  const p = polyOf(f);
  const roots = p && trimPoly(p).length > 1 ? realRoots(p).map((r) => r.v) : [];
  const xs = [...near, ...roots].filter((v) => Math.abs(v) < 1e4);
  const lo = Math.min(...xs, 0);
  const hi = Math.max(...xs, 0);
  const pad = Math.max(3, (hi - lo) * 0.45);
  return [lo - pad, hi + pad];
}

// ─── Putting a number in ───────────────────────────────────────────────

function evaluate(i: Inputs): KitOk {
  const f = read(text(i, 'f', 'Type a rule, like f(x) = x² − 3x + 2.'), 'f');
  const a = point(i, 'a', 'the number to put in');
  const { steps, add } = stepList();
  const got = value(f, a);
  const label = `f(${plainShow(a)}) for f(x) = ${plain(show(f))}`;
  if (!uses(f)) add('There’s no x in the rule', `f(x) = ${show(f)}`, 'So the answer is the same whatever goes in.');
  add(`Put ${plainShow(a)} in for every x`, `f(${show(a)}) = ${show(put(f, a))}`, exact(a)?.isNegative() ? 'Brackets keep the minus sign safe.' : undefined, 'in');
  // 2 to the millionth has an answer. It's only too long to write, and so is everything near it.
  const near0 = at(a, 0);
  if ([1 - 1e-6, 1, 1 + 1e-6].every((k) => Math.abs(at(f, near0 * k)) === Infinity)) fail('That comes out too big for UJI to write down. Try a smaller number.', 'a');
  if (!Number.isFinite(got.v)) {
    add('That can’t be worked out', '"undefined"', 'It asks for a division by 0, or the root or log of a number that doesn’t have one.');
    return {
      ok: true, answer: `f(${show(a)}) "is undefined"`, answerPlain: `f(${plainShow(a)}) is undefined`, answerSize: 'lg', steps, label,
      caption: `${plainShow(a)} isn’t in this function’s domain. The Domain tab shows which numbers are.`,
      figure: <Plot label="The graph" x={windowOf(f, [at(a, 0)])} curves={[{ f: (v) => at(f, v) }]} vlines={[{ x: at(a, 0), tone: 'coral' }]} />,
      graph: { text: `y = ${graphText(f)}` },
      asks: [askPick({ id: 'in', teach: 'f(x) is a rule: whatever is in the brackets goes in for every x.', prompt: `What happens when ${plainShow(a)} goes in?`, options: ['It can’t be worked out', 'It’s 0', 'It’s 1'], why: 'You can’t divide by 0, or take the square root or log of a number that has none.', after: '"undefined"' })],
      guide: guideEval(label),
    };
  }
  const near = got.exactly || got.m === n(got.v) ? '' : ` ${eqn(got.v)}`;
  add('Work it out', `f(${show(a)}) = ${got.m}${near}`, 'Powers first, then multiplying and dividing, then adding and subtracting.', 'out');
  const av = at(a, 0);
  // A few inputs around this one, for the table.
  const table = [-2, -1, 0, 1, 2].map((k) => (Number.isInteger(av) ? av : Math.round(av)) + k);
  return {
    ok: true,
    answer: `f(${show(a)}) = ${got.m}`,
    answerPlain: `f(${plainShow(a)}) = ${plain(got.m)}`,
    details: [...(near ? [{ label: 'As a decimal', value: n(got.v) }] : []), ...(uses(f) ? [{ label: 'Nearby', value: table.map((t) => { const v = at(f, t); return `(${t}, ${Number.isFinite(v) ? n(v) : '"–"'})`; }).join(',  ') }] : [])],
    figure: <Plot label="The graph with this point marked" x={windowOf(f, [av])} curves={[{ f: (v) => at(f, v) }]} points={[{ x: av, y: got.v, label: `(${plain(n(av))}, ${plain(n(got.v))})` }]} />,
    graph: { text: `y = ${graphText(f)}`, points: [[av, got.v]] },
    quantities: [{ key: 'fa', label: 'Value', symbol: 'f(a)', value: got.v }],
    steps, label,
    asks: [
      askPick({ id: 'in', teach: 'f(x) isn’t f times x. It’s a **rule**: whatever is in the brackets goes in for every x.', prompt: `What does $f(${show(a)})$ ask you to do?`, options: [`Put ${plainShow(a)} in for x`, `Multiply f by ${plainShow(a)}`, `Find where the graph is ${plainShow(a)}`], why: 'The brackets say what goes in.', after: `f(${show(a)}) = ${show(put(f, a))}` }),
      askNum({ id: 'out', teach: 'Now just arithmetic: powers first, then × and ÷, then + and −.', prompt: `What is $${show(put(f, a))}$?`, answer: got.v, why: `It comes to ${plain(n(got.v))}.`, after: `f(${show(a)}) = ${got.m}` }),
    ],
    guide: guideEval(label),
  };
}
const guideEval = (label: string): KitOk['guide'] => ({
  goal: `Work out ${label}.`,
  idea: 'A **function** is a machine: a number goes in, the rule happens to it, one number comes out. f(3) means “put 3 in”.',
  plan: ['Swap every x for the number, in brackets.', 'Work it out in the usual order.'],
  watch: ['(−3)² is 9, but −3² is −9: brackets matter.', 'f(3) is not f × 3.'],
  check: 'The point (what went in, what came out) should be on the graph.',
});
// ─── One inside another ────────────────────────────────────────────────

const ORDER: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_order', label: '', options: [{ id: 'fg', label: 'f(g(x))' }, { id: 'gf', label: 'g(f(x))' }] };
function compose(i: Inputs): KitOk {
  const f = read(text(i, 'f', 'Type the first rule, like f(x) = x² + 1.'), 'f');
  const g = read(text(i, 'g', 'Type the second rule, like g(x) = 2x − 3.'), 'g');
  const fg = choiceOf(ORDER, i) === 'fg';
  const [out, inn] = fg ? [f, g] : [g, f];
  const [O, I] = fg ? ['f', 'g'] : ['g', 'f'];
  const h = put(out, inn);
  // Polynomials read best multiplied out.
  const nice = polyOf(h) ? expand(h) : shortest(h);
  const { steps, add } = stepList();
  add(`Start with the inside: ${I}(x)`, `${I}(x) = ${show(inn)}`, undefined, 'inner');
  add(`Put all of ${I}(x) in for x in ${O}`, `${O}(${I}(x)) = ${show(h)}`, 'Every x in the outside rule becomes the whole inside rule, in brackets.', 'sub');
  if (show(nice) !== show(h)) add('Tidy up', `${O}(${I}(x)) = ${show(nice)}`);
  const label = `${O}(${I}(x)) for f(x) = ${plain(show(f))}, g(x) = ${plain(show(g))}`;
  const name = `${O}(${I}(x))`;
  const hasA = !!(i.a ?? '').trim();
  let extra: Partial<KitOk> = {};
  let there: Markup = '';
  const asks: KitOk['asks'] = [
    askPick({ id: 'inner', teach: `${name} means: do ${I} first, then give what comes out to ${O}. Work from the **inside out**.`, prompt: 'Which rule happens first?', options: [`${I}, the inside one`, `${O}, the outside one`], why: `x goes into ${I}; the result goes into ${O}.`, after: `${I}(x) = ${show(inn)}` }),
  ];
  const other = shortest(put(inn, out));
  const wrong = [plain(`${show(nice)}`), plain(show(other)), plain(show(shortest({ t: 'bin', op: '*', a: f, b: g }))), plain(show(shortest({ t: 'bin', op: '+', a: f, b: g })))];
  asks.push(askPick({ id: 'sub', teach: `Put the whole of ${I}(x) in for every x in ${O}(x) = ${plain(show(out))}, then tidy up.`, prompt: `So what is $${O}(${I}(x))$?`, options: [...new Set(wrong)].slice(0, 4), why: `It’s ${plain(show(h))}, tidied up.`, wrong: `Check the order: it’s ${I} that goes inside ${O}. And it isn’t multiplying.`, after: `${name} = ${show(nice)}` }));
  let points: { x: number; y: number; label: string }[] = [];
  if (hasA) {
    const a = point(i, 'a', 'the number');
    const mid = value(inn, a);
    const end = value(nice, a);
    if (!Number.isFinite(mid.v) || !Number.isFinite(at(h, at(a, 0)))) fail(`${plainShow(a)} can’t go into ${name}: it’s outside the domain.`, 'a');
    add(`Put ${plainShow(a)} in: ${I} first`, `${I}(${show(a)}) = ${mid.m}`);
    add(`Then ${O}`, `${O}(${mid.m}) = ${end.m}`, undefined, 'num');
    there = `,  ${O}(${I}(${show(a)})) = ${end.m}`;
    extra = { details: end.exactly ? undefined : [{ label: `At x = ${plainShow(a)}`, value: `${O}(${I}(${show(a)})) ${eqn(end.v)}` }], quantities: [{ key: 'v', label: `${name} there`, symbol: 'h', value: end.v }] };
    asks.push(askNum({ id: 'num', teach: `Now with a number: ${I}(${plainShow(a)}) = ${plain(mid.m)}, and that goes into ${O}.`, prompt: `What’s $${O}(${I}(${show(a)}))$?`, answer: end.v, why: `${O}(${plain(mid.m)}) = ${plain(n(end.v))}.`, after: `${O}(${I}(${show(a)})) = ${end.m}` }));
    points = [{ x: at(a, 0), y: end.v, label: `(${plain(n(at(a, 0)))}, ${plain(n(end.v))})` }];
  }
  return {
    ok: true, answer: `${name} = ${show(nice)}${there}`, answerPlain: `${name} = ${plain(show(nice))}${plain(there)}`, answerSize: 'lg', steps, label, asks,
    figure: <Plot label="Both rules and the combined one" x={windowOf(nice, points.map((p) => p.x))} curves={[{ f: (v) => at(f, v), faint: true, tone: 'coral' }, { f: (v) => at(g, v), faint: true, tone: 'green' }, { f: (v) => at(h, v) }]} points={points} />,
    caption: `The bold curve is ${name}. f is orange, g is green.`,
    graph: { text: `y = ${graphText(nice)}`, more: [`y = ${graphText(f)}`, `y = ${graphText(g)}`] },
    guide: { goal: `Find ${name}: one rule inside the other.`, idea: `Think of two machines in a row. x goes into **${I}**, and whatever comes out goes straight into **${O}**.`, plan: [`Write down ${I}(x).`, `Put all of it in for every x in ${O}.`, 'Tidy up.'], watch: ['f(g(x)) and g(f(x)) are usually different.', 'It isn’t f times g.'], check: 'Try a number both ways: through the two rules one at a time, and straight into your answer.' },
    ...extra,
  };
}

// ─── Inverses ──────────────────────────────────────────────────────────

function inverse(i: Inputs): KitOk {
  const f = read(text(i, 'f', 'Type a rule, like f(x) = 2x − 5.'), 'f');
  if (!uses(f)) fail('That rule gives the same answer for every x, so it can’t be undone.', 'f');
  const { steps, add } = stepList();
  const label = `Inverse of f(x) = ${plain(show(f))}`;
  add('Write y for f(x)', `y = ${show(f)}`);
  add('Swap x and y', `x = ${show(put(f, y))}`, 'The inverse sends every output back to its input, so the two trade places.', 'swap');
  let inv: Node;
  let half = '';
  const rule = put(f, y);
  if (count(f, 'x') === 1) {
    const u = undo(rule, x, 'y');
    if (!u.values.length) fail(u.why ?? 'UJI can’t undo that one.', 'f');
    for (const s of u.steps) add(s.title, s.eq.replace(/^(.*) = (.*)$/, '$1 = $2'), s.note, 'solve');
    inv = shortest(u.values[0]);
    if (u.steps.some((s) => s.kind === 'root' && /^(Square root|Take the (\d*[02468])th)/.test(s.title))) half = 'even';
    if (/\|/.test(show(f))) half = 'even';
  } else {
    const m = mobius(f);
    if (m) {
      const [a, b, c, d] = m;
      const N = (p: Rational, q: Rational): Node => simplify({ t: 'bin', op: '+', a: { t: 'bin', op: '*', a: num(p), b: x }, b: num(q) });
      add('Multiply both sides by the bottom', `x(${show(put(N(c, d), y))}) = ${show(put(N(a, b), y))}`, undefined, 'solve');
      const coefY = N(c, a.neg());
      add('Gather the y’s on one side and take y out', `y(${show(coefY)}) = ${show(N(d.neg(), b))}`, undefined, 'solve');
      inv = { t: 'bin', op: '/', a: N(d.neg(), b), b: coefY };
      if (coefY.t === 'neg' || (exact(coefY) ?? Rational.ONE).isNegative()) inv = shortest(inv);
      add('Divide', `y = ${show(inv)}`);
    } else {
      const p = polyOf(f);
      if (p && trimPoly(p).length === 3) {
        const [c, b, a] = [p[0], p[1], p[2]];
        const h = b.neg().div(a.mul(Rational.of(2)));
        const k = c.sub(a.mul(h).mul(h));
        const sq: Node = simplify({ t: 'bin', op: '+', a: { t: 'bin', op: '*', a: num(a), b: { t: 'bin', op: '^', a: simplify({ t: 'bin', op: '-', a: y, b: num(h) }), b: num(2) } }, b: num(k) });
        add('Complete the square, so y shows up once', `x = ${show(sq)}`, undefined, 'solve');
        const u = undo(sq, x, 'y');
        for (const s of u.steps) add(s.title, s.eq, s.note, 'solve');
        inv = shortest(u.values[0]);
        half = `x ≥ ${plain(show(num(h)))}`;
      } else return fail('x shows up more than once there, and there’s no neat way to get it alone. Try a rule with one x.', 'f');
    }
  }
  const note = half ? `This rule sends two different numbers to the same place, so only half of it can be undone. This is the inverse for ${half === 'even' ? 'the right-hand half' : half}.` : '';
  add('Write it as the inverse', `f^{-1}(x) = ${show(inv)}`, note || undefined);
  // A number that works, for the check.
  const probe = [2, 3, 1, 5, 4, 0.5, 10].find((v) => Number.isFinite(at(f, v)) && Number.isFinite(at(inv, at(f, v))) && Math.abs(at(inv, at(f, v)) - v) < 1e-6);
  if (probe === undefined && !half) fail('UJI couldn’t find an inverse it trusts for that one.', 'f');
  if (probe !== undefined) add('Check with a number', `f(${probe}) ${eqn(at(f, probe))},   f^{-1}(${n(at(f, probe))}) ${eqn(probe)}`, 'Back where it started.');
  const w = 6;
  const answer = `f^{-1}(x) = ${show(inv)}`;
  const wrongs = [plain(show(inv)), plain(`{1/${show(f)}}`).replace(/^1\/(.*[ +−].*)$/, (s, r) => (r.startsWith('(') ? s : `1/(${r})`)), plain(show(simplify({ t: 'neg', a: f })))];
  return {
    ok: true, answer, answerPlain: `f⁻¹(x) = ${plain(show(inv))}`, answerSize: 'lg', steps, label, caption: note || 'The inverse is the mirror image across the dashed line y = x.',
    figure: <Plot label="The rule and its inverse, mirrored in y = x" square w={280} h={250} x={[-w, w]} y={[-w, w]} curves={[{ f: (v) => v, dash: true, tone: 'ink' }, { f: (v) => at(f, v), tone: 'coral' }, { f: (v) => at(inv, v) }]} />,
    graph: { text: `y = ${graphText(inv)}`, more: [`y = ${graphText(f)}`, 'y = x'] },
    asks: [
      askPick({ id: 'swap', teach: 'An inverse undoes the rule: it takes the output back to the input. So the first move is to **swap x and y**.', prompt: 'What does $f^{-1}$ mean?', options: ['The rule that undoes f', '1 divided by f', 'f with a minus sign'], why: 'The little −1 isn’t a power here. It means “the inverse”.', after: `x = ${show(rule)}` }),
      askPick({ id: 'solve', teach: 'Now get y alone: undo what’s done to it, last thing first.', prompt: 'Which one is the inverse?', options: [...new Set(wrongs)], why: probe !== undefined ? `Check: f(${probe}) = ${plain(n(at(f, probe)))}, and the inverse takes that back to ${probe}.` : 'It undoes every step of f, last one first.', after: answer }),
    ],
    guide: { goal: `Find the rule that undoes f(x) = ${plain(show(f))}.`, idea: 'If f turns 3 into 1, then **f⁻¹** turns 1 back into 3. Inputs and outputs trade places, so on a graph the two are mirror images across the line y = x.', plan: ['Write y for f(x).', 'Swap x and y.', 'Solve for y.'], watch: ['f⁻¹(x) is not 1/f(x).', 'A rule that hits the same height twice (like x²) only has an inverse on half of it.'], check: 'Put a number through f, then put the answer through f⁻¹. You should be back where you started.' },
  };
}
/** (ax + b)/(cx + d), if that's what it is. */
function mobius(f: Node): [Rational, Rational, Rational, Rational] | null {
  if (f.t !== 'bin' || f.op !== '/') return null;
  const [p, q] = [polyOf(f.a), polyOf(f.b)];
  if (!p || !q || p.length > 2 || q.length !== 2) return null;
  const Z = Rational.ZERO;
  return [p[1] ?? Z, p[0] ?? Z, q[1] ?? Z, q[0] ?? Z];
}

// ─── Domain ────────────────────────────────────────────────────────────

interface Rule { why: string; m: Markup; set: SolutionSet; kind: 'div' | 'root' | 'log' }
function rulesOf(f: Node, out: Rule[] = []): Rule[] {
  const need = (u: Node, op: '>' | '≥' | '≠', why: string, kind: Rule['kind']) => {
    const p = polyOf(u);
    let set: SolutionSet;
    if (p) set = op === '≠' ? allBut(realRoots(p)) : whereSign(p, op);
    else {
      // A quotient of polynomials, or a root of one, still works.
      if (u.t === 'fn' && u.name === 'sqrt' && polyOf(u.a)) set = whereSign(polyOf(u.a)!, op === '≠' ? '>' : op);
      else if (u.t === 'bin' && u.op === '/' && polyOf(u.a) && polyOf(u.b)) {
        const [a, b] = [polyOf(u.a)!, polyOf(u.b)!];
        const product: Rational[] = Array.from({ length: a.length + b.length - 1 }, () => Rational.ZERO);
        a.forEach((p1, k) => b.forEach((q, j) => (product[k + j] = product[k + j].add(p1.mul(q)))));
        set = op === '≠' ? both(allBut(realRoots(a)), allBut(realRoots(b))) : both(whereSign(product, op), allBut(realRoots(b)));
      } else if (u.t === 'fn' && u.name === 'abs' && op !== '≥') set = allBut(polyOf(u.a) ? realRoots(polyOf(u.a)!) : []);
      else if (u.t === 'bin' && u.op === '^' && !uses(u.b) && polyOf(u.a) && op === '≠') set = allBut(realRoots(polyOf(u.a)!));
      else if (u.t === 'bin' && u.op === '^' && !uses(u.a)) set = [{ a: null, b: null, ao: true, bo: true }];
      else return fail(`UJI can’t work out where ${plain(show(u))} is allowed. Try a simpler rule.`, 'f');
    }
    out.push({ why, m: `${show(u)} ${op} 0`, set, kind });
  };
  if (f.t === 'neg') return rulesOf(f.a, out);
  if (f.t === 'fn') {
    rulesOf(f.a, out);
    if (f.name === 'sqrt' && uses(f.a)) need(f.a, '≥', 'You can’t take the square root of a negative', 'root');
    if ((f.name === 'ln' || f.name === 'log') && uses(f.a)) need(f.a, '>', 'A log needs a positive number', 'log');
    if (['tan', 'asin', 'acos'].includes(f.name) && uses(f.a)) return fail(`Domains with ${f.name === 'tan' ? 'tan' : 'inverse trig'} aren’t here yet.`, 'f');
    return out;
  }
  if (f.t === 'bin') {
    rulesOf(f.a, out);
    if (f.op !== '^') rulesOf(f.b, out);
    if (f.op === '/' && uses(f.b)) need(f.b, '≠', 'You can’t divide by 0', 'div');
    if (f.op === '^' && uses(f.a)) {
      const e = exact(f.b);
      if (e && e.d % 2n === 0n) need(f.a, e.isNegative() ? '>' : '≥', 'That power is an even root: no negatives inside', 'root');
      else if (e?.isNegative()) need(f.a, '≠', 'A negative power divides, and you can’t divide by 0', 'div');
    }
  }
  return out;
}

function domain(i: Inputs): KitOk {
  const f = read(text(i, 'f', 'Type a rule, like √(x − 3) / (x − 5).'), 'f');
  const rules = rulesOf(f);
  const { steps, add } = stepList();
  let set: SolutionSet = [{ a: null, b: null, ao: true, bo: true }];
  for (const [k, r] of rules.entries()) {
    add(r.why, `${r.m}   →   ${asInequality(r.set, 'x')}`, undefined, `r${k}`);
    set = both(set, r.set);
  }
  if (!rules.length) add('Look for trouble', show(f), 'No division by x, no even roots, no logs: nothing can go wrong.', 'none');
  if (rules.length > 1) add('Keep the numbers that pass every test', asInequality(set, 'x'));
  const ys = rangeOf(f);
  if (ys) add('And what comes out?', asInequality(ys, 'y'), 'That’s the range: every y the graph reaches.', 'range');
  const label = `Domain of ${plain(show(f))}`;
  const answer = asInequality(set, 'x');
  const xs = set.flatMap((s) => [s.a?.v, s.b?.v]).filter((v): v is number => v !== undefined);
  const holes = rules.flatMap((r) => (r.kind === 'div' ? r.set.flatMap((s) => (s.a ? [s.a.v] : [])) : [])).filter((v, k, all) => all.indexOf(v) === k && !contains(set, v));
  const DANGER = ['Dividing by 0, even roots of negatives, logs of 0 or less', 'Any negative number at all', 'Any fraction at all'];
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), answerSize: 'lg', steps, label,
    details: [{ label: 'Interval notation', value: asIntervals(set) }, ...(ys ? [{ label: 'Range', value: asInequality(ys, 'y') }, { label: 'Range in intervals', value: asIntervals(ys) }] : [])],
    figure: (
      <Stack>
        <Plot label="The graph" h={170} x={windowOf(num(0), xs)} curves={[{ f: (v) => at(f, v) }]} vlines={holes.map((v) => ({ x: v, tone: 'coral' as const, label: `x ≠ ${plain(n(v))}` }))} />
        <NumberLine {...asNumberLine(set)} label={`Number line: ${plain(answer)}`} />
      </Stack>
    ),
    graph: { text: `y = ${graphText(f)}` },
    asks: [
      askPick({ id: 'none', teach: 'The **domain** is every x the rule can take. Most rules take anything. Only a few things cause trouble.', prompt: 'Which things can’t be done?', options: DANGER, why: 'So look for x on the bottom of a fraction, inside an even root, or inside a log.', after: rules.length ? rules.map((r) => r.m).join(',   ') : '"nothing to worry about"' }),
      ...rules.map((r, k) => askPick({ id: `r${k}`, teach: `${r.why}. So we need $${r.m}$.`, prompt: 'Which x are allowed by that?', options: [...new Set([plain(asInequality(r.set, 'x')).replace(/\s+/g, ' '), ...decoys(r.set)])].slice(0, 4), why: `Solving ${plain(r.m)} gives ${plain(asInequality(r.set, 'x')).replace(/\s+/g, ' ')}.`, after: asInequality(r.set, 'x') })),
    ],
    guide: { goal: `Find every x that can go into ${plain(show(f))}.`, idea: 'The **domain** is the list of allowed inputs. Start by assuming everything is fine, then rule out the numbers that break something: a 0 on the bottom, a negative in an even root, or 0 and below in a log.', plan: ['Find each danger spot.', 'Write what has to be true there, and solve it.', 'Keep the numbers that pass every test.'], watch: ['√0 is fine (it’s 0), but log 0 isn’t.', 'Cube roots take negatives happily.'], check: 'Try a number just inside your answer and one just outside: only the first should work.' },
  };
}
function decoys(set: SolutionSet): string[] {
  const e = set.flatMap((s) => [s.a, s.b]).find((k) => k);
  const m = e ? plain(e.m) : '0';
  return ['All real numbers', `x ≠ ${m}`, `x < ${m}`, `x > ${m}`, `x ≥ ${m}`].filter((d) => d !== plain(asInequality(set, 'x')).replace(/\s+/g, ' ')).slice(0, 3);
}

// ─── Range ─────────────────────────────────────────────────────────────

interface Piece { lo: Rational | null; hi: Rational | null; lo0: boolean; hi0: boolean }
const EVERY: Piece[] = [{ lo: null, hi: null, lo0: true, hi0: true }];
const upFrom = (r: Rational, open = false): Piece[] => [{ lo: r, hi: null, lo0: open, hi0: true }];
const isEvery = (p: Piece[] | null) => !!p && p.length === 1 && !p[0].lo && !p[0].hi;
/** Every value times k, plus c. */
const moved = (p: Piece[] | null, k: Rational, c = Rational.ZERO): Piece[] | null => {
  if (!p || k.isZero()) return null;
  const go = (r: Rational | null) => r && r.mul(k).add(c);
  return p.map((q) => (k.isNegative() ? { lo: go(q.hi), hi: go(q.lo), lo0: q.hi0, hi0: q.lo0 } : { ...q, lo: go(q.lo), hi: go(q.hi) })).sort((a, b) => (a.lo?.toNumber() ?? -Infinity) - (b.lo?.toNumber() ?? -Infinity));
};
const ZERO = Rational.ZERO;
const NOT_ZERO: Piece[] = [{ lo: null, hi: ZERO, lo0: true, hi0: true }, { lo: ZERO, hi: null, lo0: true, hi0: true }];
const root2 = (r: Rational) => exact({ t: 'fn', name: 'sqrt', a: num(r) });
/** Every value of 1 over these. */
function flipped(u: Piece[] | null): Piece[] | null {
  if (isEvery(u)) return NOT_ZERO;
  if (!u || u.length !== 1) return null;
  const { lo, hi, lo0 } = u[0];
  if (!lo && hi) { const up = flipped(moved(u, Rational.of(-1))); return up && moved(up, Rational.of(-1)); }
  if (hi || !lo || lo.isNegative()) return null;
  return lo.isZero() ? upFrom(ZERO, true) : [{ lo: ZERO, hi: lo.recip(), lo0: true, hi0: lo0 }];
}
/** Every y the rule gives, or null when it isn't one UJI is sure about. x may only show up once, or in a polynomial. */
function outputs(f: Node): Piece[] | null {
  if (!uses(f)) { const c = exact(f); return c && [{ lo: c, hi: c, lo0: false, hi0: false }]; }
  if (f.t === 'bin' && f.op === '^' && uses(f.a)) {
    const e = exact(f.b);
    const top = outputs(f.a);
    if (e && !e.isZero() && isEvery(top)) {
      const up = e.d % 2n === 0n || e.n % 2n === 0n ? upFrom(ZERO) : EVERY;
      return e.isNegative() ? flipped(up) : up;
    }
  }
  const p = polyOf(f);
  if (p) {
    const c = trimPoly(p);
    if (c.length % 2 === 0) return EVERY;
    if (c.length === 3) {
      const top = c[0].sub(c[1].mul(c[1]).div(c[2].mul(Rational.of(4))));
      return c[2].isNegative() ? [{ lo: null, hi: top, lo0: true, hi0: false }] : upFrom(top);
    }
  }
  if (f.t === 'neg') return moved(outputs(f.a), Rational.of(-1));
  if (f.t === 'fn') {
    const u = outputs(f.a);
    if (!u || u.length !== 1) return null;
    const { lo, hi } = u[0];
    if (f.name === 'sqrt') {
      if (hi) {
        // √(9 − x²): from 0 up to the root of the highest it gets.
        const r = !lo && !hi.isNegative() && !hi.isZero() ? root2(hi) : null;
        return r && [{ lo: ZERO, hi: r, lo0: false, hi0: u[0].hi0 }];
      }
      if (!lo || lo.isNegative() || lo.isZero()) return upFrom(Rational.ZERO, !!lo && lo.isZero() && u[0].lo0);
      const r = root2(lo);
      return r && upFrom(r, u[0].lo0);
    }
    if (f.name === 'abs') return isEvery(u) || (lo && !hi && (lo.isNegative() || lo.isZero())) || (hi && !lo && !hi.isNegative()) ? upFrom(Rational.ZERO) : lo && !hi ? u : hi && !lo ? moved(u, Rational.of(-1)) : null;
    if ((f.name === 'ln' || f.name === 'log') && lo?.isOne() && !hi) return upFrom(ZERO, u[0].lo0);
    if (f.name === 'ln' || f.name === 'log') return !hi && (!lo || lo.isNegative() || lo.isZero()) ? EVERY : null;
    if ((f.name === 'sin' || f.name === 'cos') && isEvery(u)) return [{ lo: Rational.of(-1), hi: Rational.of(1), lo0: false, hi0: false }];
    return null;
  }
  if (f.t !== 'bin') return null;
  const [a, b] = [uses(f.a), uses(f.b)];
  if (f.op === '^' && !a) {
    const base = at(f.a, 0);
    return base > 0 && base !== 1 && isEvery(outputs(f.b)) ? upFrom(Rational.ZERO, true) : null;
  }
  // A line over a line gets every height but one.
  const m = mobius(f);
  if (m && m[0].mul(m[3]).equals(m[1].mul(m[2])) === false) { const gap = m[0].div(m[2]); return [{ lo: null, hi: gap, lo0: true, hi0: true }, { lo: gap, hi: null, lo0: true, hi0: true }]; }
  if (a && b) return null;
  const c = exact(a ? f.b : f.a);
  if (!c) return null;
  const u = outputs(a ? f.a : f.b);
  if (f.op === '+') return moved(u, Rational.ONE, c);
  if (f.op === '-') return a ? moved(u, Rational.ONE, c.neg()) : moved(u, Rational.of(-1), c);
  if (f.op === '*') return moved(u, c);
  if (f.op === '/' && b) return moved(flipped(u), c);
  return f.op === '/' && a && !c.isZero() ? moved(u, c.recip()) : null;
}
/** The range as stretches, for writing out. */
export function rangeOf(f: Node): SolutionSet | null {
  try {
    return outputs(f)?.map((q) => ({ a: q.lo && endR(q.lo), b: q.hi && endR(q.hi), ao: q.lo0, bo: q.hi0 })) ?? null;
  } catch {
    return null;
  }
}

// ─── Is it a function? ─────────────────────────────────────────────────

function pairs(src: string): [string, string][] {
  const out = [...src.replace(/[−–]/g, '-').matchAll(/\(\s*([^(),]+?)\s*,\s*([^(),]+?)\s*\)/g)].map((m): [string, string] => [m[1], m[2]]);
  if (out.length < 2) fail('Type at least two points, like (1, 2), (2, 5), (3, 5).', 'pts');
  if (out.length > 12) fail('Up to 12 points at a time.', 'pts');
  return out;
}
const byValue = (a: string, b: string) => (Rational.parse(a)?.toNumber() ?? 0) - (Rational.parse(b)?.toNumber() ?? 0) || a.localeCompare(b);

function relation(i: Inputs): KitOk {
  const ps = pairs(text(i, 'pts', 'Type some points, like (1, 2), (2, 5), (3, 5).'));
  const xs = [...new Set(ps.map((p) => p[0]))].sort(byValue);
  const ys = [...new Set(ps.map((p) => p[1]))].sort(byValue);
  const bad = xs.find((a) => new Set(ps.filter((p) => p[0] === a).map((p) => p[1])).size > 1);
  const twice = !bad && ys.find((b) => new Set(ps.filter((p) => p[1] === b).map((p) => p[0])).size > 1);
  const m = (s: string) => s;
  const { steps, add } = stepList();
  add('List the inputs (the x’s)', `"{"${xs.map(m).join(', ')}"}"`, 'That’s the domain. Write each one once.', 'dom');
  add('List the outputs (the y’s)', `"{"${ys.map(m).join(', ')}"}"`, 'That’s the range.');
  add('Does any x go to two different y’s?', bad ? `${m(bad)} → ${ps.filter((p) => p[0] === bad).map((p) => m(p[1])).join(' "and" ')}` : '"No: each x has just one y"', bad ? 'One input with two outputs breaks the rule.' : undefined, 'test');
  const label = `Is ${ps.map((p) => `(${p[0]}, ${p[1]})`).join(', ').replace(/-/g, '−')} a function?`;
  const numbers = ps.every((p) => Rational.parse(p[0]) && Rational.parse(p[1]));
  const answer = bad ? '"Not a function"' : '"Yes, a function"';
  return {
    ok: true, answer, answerPlain: bad ? 'Not a function' : 'Yes, a function', answerSize: 'lg', steps, label,
    caption: bad ? `${bad.replace('-', '−')} goes to ${ps.filter((p) => p[0] === bad).map((p) => p[1].replace('-', '−')).join(' and ')}.` : twice ? 'Two x’s share a y, which is allowed. It just means the function isn’t one-to-one, so it has no inverse.' : 'No two x’s share a y either, so it’s one-to-one.',
    details: [{ label: 'Domain', value: `"{"${xs.map(m).join(', ')}"}"` }, { label: 'Range', value: `"{"${ys.map(m).join(', ')}"}"` }],
    figure: (
      <Stack>
        <Mapping ps={ps} xs={xs} ys={ys} bad={bad} />
        {numbers && <Plot label="The points" h={160} x={span(xs)} y={span(ys)} points={ps.map(([a, b]) => ({ x: frac(a).toNumber(), y: frac(b).toNumber(), tone: a === bad ? ('coral' as const) : ('accent' as const) }))} vlines={bad ? [{ x: frac(bad).toNumber(), tone: 'coral' }] : []} />}
      </Stack>
    ),
    asks: [
      askNum({ id: 'dom', teach: 'In (x, y), x is what goes in and y is what comes out. The **domain** is the set of x’s, each written once.', prompt: 'How many different x’s are there?', answer: xs.length, why: `They’re ${xs.join(', ').replace(/-/g, '−')}.`, after: `"domain" = "{"${xs.map(m).join(', ')}"}"` }),
      askPick({ id: 'test', teach: 'A function gives each input **exactly one** output. (Two inputs may share an output.) On a graph, no vertical line hits it twice.', prompt: 'Is this a function?', options: bad ? ['No', 'Yes'] : ['Yes', 'No'], why: bad ? `${bad.replace('-', '−')} has two different outputs.` : 'Every x has just one y.', after: answer }),
    ],
    guide: { goal: 'Decide whether these points are a function.', idea: 'A **function** never gives two answers to the same question: each x has exactly one y. Two x’s sharing a y is fine.', plan: ['Look at the x’s.', 'If one repeats, see whether its y’s are different.', 'Different y’s: not a function.'], vocab: [{ term: 'domain', meaning: 'all the inputs, the x’s' }, { term: 'range', meaning: 'all the outputs, the y’s' }], check: 'On the graph, a vertical line should never touch two points.' },
  };
}
const span = (vs: string[]): [number, number] => {
  const v = vs.map((s) => frac(s).toNumber());
  const [lo, hi] = [Math.min(...v, 0), Math.max(...v, 0)];
  const pad = Math.max(1, (hi - lo) * 0.15);
  return [lo - pad, hi + pad];
};

/** Two columns of letter tiles with an arrow for each point. */
function Mapping({ ps, xs, ys, bad }: { ps: [string, string][]; xs: string[]; ys: string[]; bad?: string }) {
  const rows = Math.max(xs.length, ys.length);
  const H = rows * 34;
  const Y = (k: number, of: number) => H / 2 + (k - (of - 1) / 2) * 34;
  const t = (s: string) => s.replace('-', '−');
  return (
    <div className="kit-map" style={{ height: H }} role="img" aria-label={`Arrows: ${ps.map((p) => `${p[0]} to ${p[1]}`).join(', ')}`}>
      {xs.map((v, k) => <span key={`x${v}`} style={{ left: 0, top: Y(k, xs.length) }} className={v === bad ? 'is-bad' : ''}><Flaps text={t(v)} size={17} /></span>)}
      {ys.map((v, k) => <span key={`y${v}`} style={{ right: 0, top: Y(k, ys.length) }}><Flaps text={t(v)} size={17} /></span>)}
      <svg viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden="true">
        {ps.map(([a, b], k) => <line key={k} x1={2} y1={Y(xs.indexOf(a), xs.length)} x2={98} y2={Y(ys.indexOf(b), ys.length)} className="kit-curve" data-tone={a === bad ? 'coral' : 'accent'} vectorEffect="non-scaling-stroke" />)}
      </svg>
    </div>
  );
}

// ─── The kit ───────────────────────────────────────────────────────────

const F: KitField = { kind: 'expr', key: 'f', label: 'f(x) =', wants: 'function', placeholder: 'x² − 3x + 2', reads };
const sg = (k: number, v = '') => (k === 0 ? '' : ` ${k < 0 ? '−' : '+'} ${Math.abs(k) === 1 && v ? '' : Math.abs(k)}${v}`);
const lead = (k: number, v: string) => `${k === 1 ? '' : k === -1 ? '−' : String(k).replace('-', '−')}${v}`;
const rule = (r: Rng): string =>
  pick(r, [
    () => `${lead(nz(r, -4, 4), 'x²')}${sg(nz(r, -6, 6), 'x')}${sg(nz(r, -9, 9))}`,
    () => `${lead(nz(r, -6, 6), 'x')}${sg(nz(r, -9, 9))}`,
    () => `x³${sg(nz(r, -5, 5), 'x')}${sg(nz(r, -5, 5))}`,
  ])();
const kit: KitDef = {
  modes: [
    { id: 'eval', label: 'Evaluate', title: 'Work out f(3)', fields: [F, { kind: 'expr', key: 'a', label: 'x =', placeholder: '3', reads: (v) => show(read(v, 'a')) }], solve: evaluate, examples: [{ f: 'x² − 3x + 2', a: '−4' }, { f: '√(x + 7) − 1', a: '9' }, { f: '(x + 1) / (x − 2)', a: '5' }, { f: '3·2^x', a: '4' }], make: (r) => ({ f: rule(r), a: String(nz(r, -5, 6)).replace('-', '−') }) },
    { id: 'compose', label: 'Compose', title: 'f(g(x)): one rule inside another', fields: [ORDER, { ...F, placeholder: 'x² + 1' } as KitField, { kind: 'expr', key: 'g', label: 'g(x) =', wants: 'function', placeholder: '2x − 3', reads: (v) => show(read(v, 'g')) }, { kind: 'expr', key: 'a', label: 'At x =', placeholder: '2', optional: true }], solve: compose, examples: [{ f: 'x² + 1', g: '2x − 3', a: '2', c_order: 'fg' }, { f: '√x', g: 'x + 5', a: '4', c_order: 'fg' }, { f: 'x² − 4', g: '3x', a: '', c_order: 'gf' }], make: (r, cur) => ({ c_order: cur.c_order ?? 'fg', f: `x²${sg(nz(r, -6, 6), pick(r, ['', 'x']))}`, g: `${lead(nz(r, 1, 5), 'x')}${sg(nz(r, -7, 7))}`, a: String(int(r, 1, 5)) }) },
    { id: 'inverse', label: 'Inverse', title: 'The rule that undoes f', fields: [{ ...F, placeholder: '2x − 5' } as KitField], solve: inverse, examples: [{ f: '2x − 5' }, { f: '(x + 3) / (x − 2)' }, { f: 'x³ + 4' }, { f: '√(x − 1) + 2' }, { f: 'e^(2x)' }], make: (r) => ({ f: pick(r, [() => `${lead(nz(r, 2, 7), 'x')}${sg(nz(r, -9, 9))}`, () => `(x${sg(nz(r, -9, 9))}) / ${int(r, 2, 7)}`, () => `x³${sg(nz(r, -9, 9))}`, () => `√(x${sg(nz(r, -6, 6))})${sg(int(r, 1, 5))}`, () => { const a = nz(r, -6, 6); let b = nz(r, -6, 6); if (a === b) b += 7; return `(x${sg(a)}) / (x${sg(b)})`; }])() }) },
    { id: 'domain', label: 'Domain & range', title: 'Which x can go in, and which y come out', fields: [{ ...F, placeholder: '√(x − 3) / (x − 5)' } as KitField], solve: domain, examples: [{ f: '√(x − 3) / (x − 5)' }, { f: '1 / (x² − 9)' }, { f: 'ln(2x + 6)' }, { f: '√(16 − x²)' }, { f: 'x² + 4x' }], make: (r) => ({ f: pick(r, [() => `√(${lead(nz(r, -3, 3), 'x')}${sg(nz(r, -9, 9))})`, () => `${int(r, 1, 7)} / (x² − ${int(r, 1, 6) ** 2})`, () => `ln(x${sg(nz(r, -8, 8))})`, () => `(x${sg(nz(r, -5, 5))}) / (x${sg(nz(r, -8, 8))})`, () => `√(x${sg(nz(r, -6, 6))}) / (x${sg(nz(r, -9, 9))})`])() }) },
    { id: 'test', label: 'Function?', title: 'Is this set of points a function?', fields: [{ kind: 'expr', key: 'pts', label: 'Points', placeholder: '(1, 2), (2, 5), (3, 5)' }], solve: relation, examples: [{ pts: '(1, 2), (2, 5), (3, 5), (4, 0)' }, { pts: '(−1, 3), (0, 4), (2, 1), (0, −2)' }], make: (r) => { const k = int(r, 3, 6); const xs = Array.from({ length: k }, () => int(r, -5, 6)); return { pts: xs.map((v) => `(${String(v).replace('-', '−')}, ${String(int(r, -5, 8)).replace('-', '−')})`).join(', ') }; } },
  ],
  khan: [khan('unit', 'Functions', 'https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:functions')],
};
export default kit;
