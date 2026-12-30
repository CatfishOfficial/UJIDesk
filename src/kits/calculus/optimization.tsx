import { useState, type ReactNode } from 'react';
import type { Markup } from '../../math/markup';
import { askNum, askPick, fail, int, khan, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitOk } from '../kit';
import { MathGrid, Plot, Stack, type PlotProps } from '../figures';
import { Wave } from '../toys';
import { plain } from '../math/geo';
import { graphText } from '../math/expr';
import { at, both, D, eqv, fnBox, num1, point, polyOf, read, show, str, uses, val, valueAt, windowOf, zeros, type Node } from './calc';
import { Scene, T } from '../science/sci';

/** Optimization: the highest and lowest points of a function, and the usual word problems. */

const short = (v: number) => np(Number(v.toPrecision(4)));

/** Critical points: where f′ is 0, and where f has a corner or a cusp. */
export function critical(f: Node, d: Node, lo: number, hi: number): { x: number; kind: 'flat' | 'corner' }[] {
  const [F, G] = [(v: number) => at(f, v), (v: number) => at(d, v)];
  const out: { x: number; kind: 'flat' | 'corner' }[] = zeros(G, lo, hi).filter((x) => Number.isFinite(F(x))).map((x) => ({ x, kind: 'flat' }));
  const N = 2400;
  const h = (hi - lo) / N;
  for (let k = 0; k < N; k++) {
    let [a, b] = [lo + k * h, lo + (k + 1) * h];
    const [ga, gb] = [G(a), G(b)];
    // The slope jumps from one sign to the other (or to nothing) without passing 0.
    if (!(Number.isFinite(ga) && Number.isFinite(gb) ? ga * gb < 0 : Number.isFinite(F(a)) && Number.isFinite(F(b)))) continue;
    for (let j = 0; j < 70; j++) { const m = (a + b) / 2; const g = G(m); if (!Number.isFinite(g)) { a = b = m; break; } if (Number.isFinite(ga) ? ga * g <= 0 : gb * g > 0) b = m; else a = m; }
    const x = Math.abs((a + b) / 2 - Math.round(((a + b) / 2) * 5040) / 5040) < 1e-9 ? Math.round(((a + b) / 2) * 5040) / 5040 : (a + b) / 2;
    if (out.some((o) => Math.abs(o.x - x) < h)) continue;
    const y = F(x);
    // An asymptote also flips the slope, but f isn't there.
    if (Number.isFinite(y) && Math.abs(F(x - 1e-7) - y) < 1e-2 && Math.abs(F(x + 1e-7) - y) < 1e-2 && x > lo && x < hi) out.push({ x: x === 0 ? 0 : x, kind: 'corner' });
  }
  return out.sort((a, b) => a.x - b.x);
}
const near = (x: number): { m: Markup; v: number; exact: boolean } => num1(x);
/** f at a point that may only be known as a decimal. */
const height = (f: Node, x: number): { m: Markup; v: number; exact: boolean } => val(at(f, x));

/** The graph, with a point you slide along it. */
function Hunt({ f, start, x, extra, name, note }: { f: (v: number) => number; start: number; x: [number, number]; extra?: Partial<PlotProps>; name: string; note: (v: number) => string }) {
  const [v, set] = useState(start);
  const step = Number(((x[1] - x[0]) / 160).toPrecision(1));
  return (
    <div className="kit-live">
      <Plot label="The function, with a point to slide" x={x} curves={[{ f }]} {...extra} points={[...(extra?.points ?? []), { x: v, y: f(v), tone: 'coral' }]} />
      <Wave label="Slide the point" value={v} min={x[0]} max={x[1]} step={step} onChange={(q) => set(Number(q.toFixed(8)))} format={(q) => `${name} = ${short(q)}`} tone="coral" />
      <p className="kit-note">{note(v)}</p>
    </div>
  );
}

// ─── On an interval ────────────────────────────────────────────────────

function interval(i: Inputs): KitOk {
  const f = read(text(i, 'f', 'Type the function first.'), 'f');
  const [a, b] = [point(i, 'a', 'where it starts'), point(i, 'b', 'where it ends')];
  const [A, B] = [at(a, 0), at(b, 0)];
  if (A >= B) fail('The second end has to be bigger than the first.', 'b');
  const F = (v: number) => at(f, v);
  for (let k = 0; k <= 800; k++) if (!Number.isFinite(F(A + ((B - A) * k) / 800))) fail('The function has a gap or shoots off to infinity in there, so there may be no highest or lowest point.', 'a');
  const d = D(f);
  const crit = critical(f, d, A, B).filter((c) => c.x > A + 1e-9 && c.x < B - 1e-9);
  if (crit.length > 40) fail(uses(f) ? 'It’s flat in too many places. Try a shorter stretch.' : 'It’s the same height everywhere, so every point is the highest and the lowest.', 'f');
  const rows = [{ x: A, m: show(a), y: valueAt(f, a), end: true }, ...crit.map((c) => ({ x: c.x, m: near(c.x).m, y: height(f, c.x), end: false })), { x: B, m: show(b), y: valueAt(f, b), end: true }];
  const [hi, lo] = [Math.max(...rows.map((r) => r.y.v)), Math.min(...rows.map((r) => r.y.v))];
  const tol = 1e-9 * Math.max(1, Math.abs(hi), Math.abs(lo));
  const [tops, lows] = [rows.filter((r) => hi - r.y.v < tol), rows.filter((r) => r.y.v - lo < tol)];
  const where = (rs: typeof rows) => rs.map((r) => plain(r.m)).join(' and ');
  const { steps, add } = stepList();
  add('Differentiate', `f'(x) = ${show(d)}`, 'The top of a hill and the bottom of a valley are both flat: slope 0.', 'd');
  const corners = crit.filter((c) => c.kind === 'corner');
  const flats = crit.filter((c) => c.kind === 'flat');
  add('Find the critical points inside', crit.length ? `${crit.map((c) => `x ${near(c.x).exact ? '=' : '≈'} ${near(c.x).m}`).join(',  ')}` : '"none inside"', corners.length ? `${flats.length ? 'Some are where f′ is 0, and some' : 'Here'} ${corners.length === 1 && flats.length ? 'is' : 'are'} where f′ doesn’t exist, at a sharp corner. Those count too.` : crit.length ? 'Where f′ = 0. Ignore any outside the interval.' : 'It only goes one way, so the ends win.', 'crit');
  rows.forEach((r) => add(r.end ? `The end, x = ${plain(r.m)}` : `Critical point, x = ${plain(r.m)}`, `f(${r.m}) ${eqv(r.y)}`, undefined, 'table'));
  add('Compare', `"highest" ${eqv(tops[0].y)},   "lowest" ${eqv(lows[0].y)}`, 'The biggest and smallest of those heights are the answer.', 'best');
  const answer = `"max" ${both(tops[0].y)} "at" x = ${tops.map((r) => r.m).join(', ')};  "min" ${both(lows[0].y)} "at" x = ${lows.map((r) => r.m).join(', ')}`;
  const pad = (B - A) * 0.1;
  return {
    ok: true, answer, answerPlain: `max ${plain(tops[0].y.m)} at x = ${where(tops)}, min ${plain(lows[0].y.m)} at x = ${where(lows)}`, answerSize: 'lg', steps, label: `Highest and lowest of ${str(f)} from ${plain(show(a))} to ${plain(show(b))}`,
    caption: tops.every((r) => r.end) || lows.every((r) => r.end) ? 'An end can win, so always check the ends.' : undefined, details: [],
    quantities: [{ key: 'max', label: 'Highest value', symbol: 'M', value: tops[0].y.v }, { key: 'xmax', label: 'Where it’s highest', symbol: 'x', value: tops[0].x }, { key: 'min', label: 'Lowest value', symbol: 'm', value: lows[0].y.v }, { key: 'xmin', label: 'Where it’s lowest', symbol: 'x', value: lows[0].x },
      ...tops.slice(1).map((t, j) => ({ key: `xmax${j + 2}`, label: 'Also highest here', symbol: 'x', value: t.x })), ...lows.slice(1).map((t, j) => ({ key: `xmin${j + 2}`, label: 'Also lowest here', symbol: 'x', value: t.x }))],
    figure: (
      <Stack>
        <Hunt key={show(f) + A + B} f={F} start={A} x={[A, B]} name="x" extra={{ x: [A - pad, B + pad], curves: [{ f: F, faint: true }, { f: F, from: A, to: B }], vlines: [{ x: A }, { x: B }], points: [...tops.map((r) => ({ x: r.x, y: r.y.v, label: 'max', tone: 'green' as const })), ...lows.map((r) => ({ x: r.x, y: r.y.v, label: 'min' }))] }} note={(v) => `At x = ${short(v)} the height is ${short(F(v))} and the slope is ${Number.isFinite(at(d, v)) ? short(at(d, v)) : 'undefined'}.`} />
        <MathGrid label="Heights to compare" top={['x', 'f(x)']} cells={rows.map((r) => [r.m, both(r.y)])} tones={rows.map((r) => (tops.includes(r) ? ['green', 'green'] : lows.includes(r) ? ['accent', 'accent'] : [undefined, undefined]))} />
      </Stack>
    ),
    graph: { text: `y = ${graphText(f)}`, points: [...tops, ...lows].filter((r) => Number.isFinite(r.x)).slice(0, 6).map((r): [number, number] => [r.x, r.y.v]) },
    asks: [
      askPick({ id: 'd', teach: 'At the very top of a hill, the graph is **flat** for a moment. Same at the bottom of a valley. Flat means the derivative is 0.', prompt: `What’s f′(x)?`, context: `f(x) = ${show(f)}`, options: [...new Set([str(d), str(f), str(D(d))])], why: 'Take the derivative.', after: `f'(x) = ${show(d)}` }),
      ...(crit.length ? [askNum({ id: 'crit', teach: 'Set it to 0. Each answer is a **critical point**: somewhere that could be a high or a low.', prompt: crit.length > 1 ? 'What’s the smallest critical point in the interval?' : 'Where’s the critical point?', context: `f'(x) = ${show(d)}`, answer: crit[0].x, why: crit[0].kind === 'corner' ? 'f′ doesn’t exist there: it’s a sharp corner.' : 'f′ is 0 there.', after: `${crit.map((c) => `x ${near(c.x).exact ? '=' : '≈'} ${near(c.x).m}`).join(',  ')}` })] : []),
      askPick({ id: 'table', teach: 'The highest point is either flat, a corner, or **right at an end**. So there are only a few places to check.', prompt: 'Which x’s do you need to check?', options: [`${rows.map((r) => plain(r.m)).join(', ')}`, ...(crit.length ? [crit.map((c) => plain(near(c.x).m)).join(', '), `${plain(show(a))}, ${plain(show(b))}`] : [`${plain(show(a))} only`])], why: 'The critical points and both ends.', after: rows.map((r) => `f(${r.m}) ${eqv(r.y)}`).join(',   ') }),
      askNum({ id: 'best', teach: 'Work out the height at each one. The biggest wins.', prompt: 'What’s the highest value?', answer: hi, slip: Math.abs(tops[0].x - hi) > 1e-6 ? [[tops[0].x, 'That’s where it happens. The question asks how high it gets.']] : [], why: 'The biggest number in the list.', after: `"max" ${eqv(tops[0].y)}` }),
    ],
    guide: { goal: 'Find the highest and lowest points on a stretch of the graph.', idea: 'A smooth curve can only turn around where it’s **flat**. So the winner is at a flat spot, a corner, or one of the ends. Check those few and you’re done.', plan: ['Find f′.', 'Solve f′ = 0, and look for corners.', 'Put those and both ends into f.', 'Pick the biggest and smallest.'], watch: ['Put the x’s into **f**, not into f′.', 'Don’t forget the ends.'], check: 'The max and min should match the picture.' },
  };
}

// ─── The shape of a graph ──────────────────────────────────────────────

const iv = (a: number, b: number, lo: number, hi: number, poly: boolean): Markup => `(${a <= lo ? (poly ? '-∞' : near(lo).m) : near(a).m}, ${b >= hi ? (poly ? '∞' : near(hi).m) : near(b).m})`;
function shape(i: Inputs): KitOk {
  const f = read(text(i, 'f', 'Type the function first.'), 'f');
  if (!uses(f)) fail('That’s just a flat line. Put an x in it.', 'f');
  const [d, dd] = [D(f), D(D(f))];
  const p = polyOf(f);
  // A polynomial does all its turning inside this; anything else is looked at from −10 to 10.
  const bound = p ? Math.ceil(1 + Math.max(...p.slice(0, -1).map((c) => Math.abs((c.toNumber() * p.length) / p[p.length - 1].toNumber())), 1)) : 10;
  const [lo, hi] = [-bound, bound];
  const [F, G, H] = [(v: number) => at(f, v), (v: number) => at(d, v), (v: number) => at(dd, v)];
  const crit = critical(f, d, lo, hi);
  if (crit.length > 60) fail('It’s flat in too many places for this one.', 'f');
  const bends = [...new Set([...zeros(H, lo, hi)])].filter((x) => Number.isFinite(F(x)) && H(x - 1e-4) * H(x + 1e-4) < 0);
  // Gaps split the line up as well: 1/x doesn't fall "through" 0.
  const gaps: number[] = [];
  const N = 4000;
  for (let k = 1; k < N; k++) {
    let [a, b] = [lo + ((hi - lo) * (k - 1)) / N, lo + ((hi - lo) * k) / N];
    const [fa, fb] = [F(a), F(b)];
    if (Number.isFinite(fa) !== Number.isFinite(fb)) { for (let j = 0; j < 60; j++) { const m = (a + b) / 2; if (Number.isFinite(F(m)) === Number.isFinite(fa)) a = m; else b = m; } gaps.push(Math.abs(a) < 1e-9 ? 0 : a); }
    else if (Number.isFinite(fa) && fa * fb < 0 && Math.abs(fa - fb) > 1 && Math.abs(F((a + b) / 2)) > Math.max(Math.abs(fa), Math.abs(fb)) * 0.99) { for (let j = 0; j < 60; j++) { const m = (a + b) / 2; if (F(m) * fa > 0) a = m; else b = m; } gaps.push(Math.abs(a - Math.round(a * 5040) / 5040) < 1e-9 ? Math.round(a * 5040) / 5040 : a); }
  }
  const uniq = (xs: number[]) => [...xs].sort((a, b) => a - b).filter((x, k, all) => !k || x - all[k - 1] > 1e-6);
  const signs = (g: (v: number) => number, cuts: number[]) => { const c = [lo, ...uniq([...cuts, ...gaps]).filter((x) => x > lo && x < hi), hi]; return c.slice(1).map((b, k) => { const v = g((c[k] + b) / 2); return { a: c[k], b, s: Number.isFinite(v) ? Math.sign(Math.abs(v) < 1e-12 ? 0 : v) : NaN }; }).filter((q) => Number.isFinite(q.s)); };
  const join = (rs: { a: number; b: number; s: number }[], s: number) => rs.filter((r) => r.s === s).map((r) => iv(r.a, r.b, lo, hi, !!p)).join(' "and" ') || '"never"';
  const slopes = signs(G, crit.map((c) => c.x));
  const curves = signs(H, bends);
  const kinds = crit.map((c) => {
    const [l, r] = [slopes.find((q) => Math.abs(q.b - c.x) < 1e-6)?.s ?? 0, slopes.find((q) => Math.abs(q.a - c.x) < 1e-6)?.s ?? 0];
    return { x: c.x, y: F(c.x), what: l > 0 && r < 0 ? 'max' : l < 0 && r > 0 ? 'min' : 'flat' };
  });
  const pt = (x: number) => `(${near(x).m}, ${height(f, x).m})`;
  const { steps, add } = stepList();
  add('First derivative', `f'(x) = ${show(d)}`, 'It says which way the graph is heading.', 'd');
  add('Critical points', crit.length ? `${crit.map((c) => `x ${near(c.x).exact ? '=' : '≈'} ${near(c.x).m}`).join(',  ')}` : '"none"', crit.length ? 'Where f′ is 0 or doesn’t exist.' : 'f′ is never 0, so it never turns around.', 'crit');
  add('Test between them', slopes.map((s) => `${iv(s.a, s.b, lo, hi, !!p)} ${s.s > 0 ? '"up"' : s.s < 0 ? '"down"' : '"flat"'}`).join(',   '), 'Try any x in each gap: f′ positive means going up, negative means going down.', 'test');
  kinds.forEach((k) => add(k.what === 'max' ? 'Up then down: a local max' : k.what === 'min' ? 'Down then up: a local min' : 'No turn here', pt(k.x), k.what === 'flat' ? 'It goes flat, then carries on the same way.' : undefined, 'test'));
  add('Second derivative', `f''(x) = ${show(dd)}`, 'It says which way the graph bends.', 'dd');
  add('Where the bend changes', bends.length ? bends.map((x) => pt(x)).join(',   ') : '"never"', bends.length ? 'Inflection points: f″ changes sign there.' : 'It always bends the same way.', 'bend');
  const marks = [...crit.map((c) => c.x), ...bends];
  const window = windowOf(F, marks);
  const [mx, mn] = [kinds.filter((k) => k.what === 'max'), kinds.filter((k) => k.what === 'min')];
  const say = [...(mx.length ? [`"max" ${mx.slice(0, 4).map((k) => pt(k.x)).join(', ')}`] : []), ...(mn.length ? [`"min" ${mn.slice(0, 4).map((k) => pt(k.x)).join(', ')}`] : [])];
  const answer = say.join(';  ') || '"no turning points"';
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `The shape of ${str(f)}`, caption: p ? undefined : 'Looking from −10 to 10.',
    quantities: kinds.filter((k) => k.what !== 'flat').slice(0, 4).flatMap((k, j) => [{ key: `x${j}`, label: `x of the ${k.what === 'max' ? 'high' : 'low'} point`, symbol: 'x', value: k.x }, { key: `y${j}`, label: `y of the ${k.what === 'max' ? 'high' : 'low'} point`, symbol: 'y', value: k.y }]),
    details: [{ label: 'Going up', value: join(slopes, 1) }, { label: 'Going down', value: join(slopes, -1) }, { label: 'Bends up', value: join(curves, 1) }, { label: 'Bends down', value: join(curves, -1) }, { label: 'Inflection points', value: bends.length ? bends.slice(0, 5).map(pt).join(', ') : '"none"' }],
    figure: <Hunt key={show(f)} f={F} start={window[0] + (window[1] - window[0]) * 0.25} x={window} name="x" extra={{ points: [...mx.map((k) => ({ x: k.x, y: k.y, label: 'max', tone: 'green' as const })), ...mn.map((k) => ({ x: k.x, y: k.y, label: 'min' })), ...bends.map((x) => ({ x, y: F(x), open: true, tone: 'ink' as const }))] }} note={(v) => (Number.isFinite(G(v)) ? `Slope ${short(G(v))}: ${Math.abs(G(v)) < 0.02 ? 'flat' : G(v) > 0 ? 'going up' : 'going down'}${Number.isFinite(H(v)) && Math.abs(H(v)) > 1e-9 ? `, bending ${H(v) > 0 ? 'up like a cup' : 'down like a cap'}` : ''}.` : 'It isn’t there.')} />,
    graph: { text: `y = ${graphText(f)}`, more: [`y = ${graphText(d)}`], points: kinds.slice(0, 6).map((k): [number, number] => [k.x, k.y]) },
    asks: [
      askPick({ id: 'd', teach: 'The **first derivative** tells you up or down.', prompt: 'What’s f′(x)?', context: `f(x) = ${show(f)}`, options: [...new Set([str(d), str(dd), str(f)])], why: 'Differentiate once.', after: `f'(x) = ${show(d)}` }),
      ...(crit.length ? [askNum({ id: 'crit', teach: 'The graph can only turn around at a **critical point**, where f′ is 0 or missing.', prompt: crit.length > 1 ? 'What’s the smallest critical point?' : 'Where’s the critical point?', context: `f'(x) = ${show(d)}`, answer: crit[0].x, why: 'Set f′ to 0 and solve.', after: `${crit.map((c) => `x ${near(c.x).exact ? '=' : '≈'} ${near(c.x).m}`).join(',  ')}` }),
        askPick({ id: 'test', teach: 'Try one x on each side. Up then down is a **max**. Down then up is a **min**. Same way both sides is neither.', prompt: `What happens at x = ${plain(near(kinds[0].x).m)}?`, options: kinds[0].what === 'max' ? ['a local max', 'a local min', 'neither'] : kinds[0].what === 'min' ? ['a local min', 'a local max', 'neither'] : ['neither', 'a local max', 'a local min'], why: 'Check the sign of f′ just before and just after.', after: slopes.map((s) => `${iv(s.a, s.b, lo, hi, !!p)} ${s.s > 0 ? '"up"' : s.s < 0 ? '"down"' : '"flat"'}`).join(',   ') })] : []),
      askPick({ id: 'dd', teach: 'The **second derivative** tells you how it bends. Positive: like a cup. Negative: like a cap.', prompt: 'What’s f″(x)?', options: [...new Set([str(dd), str(d), str(D(dd))])], why: 'Differentiate f′.', after: `f''(x) = ${show(dd)}` }),
      ...(bends.length ? [askNum({ id: 'bend', teach: 'An **inflection point** is where a cup turns into a cap, or the other way around.', prompt: bends.length > 1 ? 'What’s the smallest x with an inflection point?' : 'What x is the inflection point at?', context: `f''(x) = ${show(dd)}`, answer: bends[0], why: 'f″ is 0 there and changes sign.', after: bends.map((x) => pt(x)).join(',   ') })] : []),
    ],
    guide: { goal: 'Work out the shape of a graph without plotting it.', idea: 'f′ is the **direction**, f″ is the **bend**. Where they change sign is where something interesting happens.', plan: ['f′, and where it’s 0.', 'Up or down in between.', 'f″, and where it’s 0.', 'Cup or cap in between.'], watch: ['f′ = 0 doesn’t always mean a turn: x³ is flat at 0 and keeps going up.', 'An inflection point needs f″ to **change sign**, not just be 0.'], check: 'Slide the point along the graph and watch the slope.' },
  };
}

// ─── Word problems ─────────────────────────────────────────────────────

interface Word { steps: KitOk['steps']; x: { m: Markup; v: number; exact: boolean }; best: { m: Markup; v: number; exact: boolean } }
const wordAsks = (w: Word, o: { join: string; joinWrong: string[]; joinWhy: string; f: Markup; fWrong: string[]; what: string; name: string; fd: Markup; big: string }): KitOk['asks'] => [
  askPick({ id: 'join', teach: 'Two sizes are unknown. The thing you have a **fixed amount** of joins them.', prompt: 'Which equation says that?', options: [o.join, ...o.joinWrong], why: o.joinWhy, after: o.f }),
  askPick({ id: 'one', teach: 'Use it to get rid of one letter, so what you’re after depends on just one.', prompt: `So what’s the ${o.what}?`, options: [plain(o.f), ...o.fWrong], why: 'Swap the other letter out.', after: o.f }),
  askNum({ id: 'zero', teach: 'At the best size, the graph is flat. Differentiate and set it to 0.', prompt: `What’s ${o.name}?`, context: `${o.fd} = 0`, answer: w.x.v, why: 'Solve it.', after: `${o.name} ${eqv(w.x)}` }),
  askNum({ id: 'best', teach: `Put that back in to get the ${o.what}.`, prompt: `What’s the ${o.big} ${o.what}?`, answer: w.best.v, slip: [[w.x.v, `That’s ${o.name}. Put it into the formula for the ${o.what}.`]], why: 'Put it in.', after: eqv(w.best) }),
];
function Shaper({ label, name, start, lo, hi, f, what, children }: { label: string; name: string; start: number; lo: number; hi: number; f: (v: number) => number; what: string; children: (v: number) => ReactNode }) {
  const [v, set] = useState(start);
  const step = Number(((hi - lo) / 160).toPrecision(1));
  return (
    <div className="kit-live">
      {children(v)}
      <Plot label={`The ${what} for every ${name}`} x={[lo, hi]} h={130} curves={[{ f }]} points={[{ x: v, y: f(v), tone: 'coral' }]} xName={name} yName={what} />
      <Wave label={label} value={v} min={lo + step} max={hi - step} step={step} onChange={(q) => set(Number(q.toFixed(8)))} format={(q) => `${name} = ${short(q)}`} tone="coral" />
      <p className="kit-note">{`${what[0].toUpperCase()}${what.slice(1)} ${short(f(v))}${Math.abs(f(v) - f(start)) < 1e-6 * Math.abs(f(start)) ? ': the best there is.' : `, against ${short(f(start))} at the best size.`}`}</p>
    </div>
  );
}

const PENS = { four: { k: 2, j: 2, name: 'a rectangle' }, wall: { k: 2, j: 1, name: 'three sides, against a wall' }, two: { k: 3, j: 2, name: 'two pens side by side' } } as const;
function fence(i: Inputs): KitOk {
  const P = num(i, 'P', 'how much fence there is', { above: 0 });
  const id = (i.c_pen in PENS ? i.c_pen : 'four') as keyof typeof PENS;
  const { k, j } = PENS[id];
  const [w, l] = [val(P / (2 * k)), val(P / (2 * j))];
  const best = val(w.v * l.v);
  const { steps, add } = stepList();
  const J = j === 1 ? 'y' : `${j}y`;
  add('The fence joins the two sides', `${k}x + ${J} = ${n(P)}`, id === 'four' ? 'Two of each side.' : id === 'wall' ? 'The wall is free, so only one long side needs fence.' : 'Three short sides, because of the one in the middle.', 'join');
  const Y: Markup = j === 1 ? `${n(P)} - ${k}x` : `{${n(P)} - ${k}x/${j}}`;
  add('Get y alone', `y = ${Y}`);
  const A: Markup = j === 1 ? `x(${n(P)} - ${k}x)` : `x · ${Y}`;
  add('The area, with only x in it', `A = xy = ${A}`, undefined, 'one');
  const dA: Markup = j === 1 ? `${n(P)} - ${2 * k}x` : `{${n(P)} - ${2 * k}x/${j}}`;
  add('Differentiate and set to 0', `A' = ${dA} = 0`, 'The biggest area is at the top of the curve, where it’s flat.', 'zero');
  add('So', `x ${eqv(w)},   y ${eqv(l)}`, `Exactly half the fence goes each way: ${np(P / 2)} and ${np(P / 2)}.`);
  add('The area', `A = xy ${eqv(best)}`, undefined, 'best');
  const f = (x: number) => (x * (P - k * x)) / j;
  const answer = `x ${eqv(w)},  y ${eqv(l)};  "area" ${eqv(best)}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Biggest area with ${np(P)} of fence, ${PENS[id].name}`, caption: id === 'four' ? 'The best rectangle is a square.' : id === 'wall' ? 'The side along the wall is twice as long.' : undefined, details: [],
    figure: (
      <Shaper key={`${P}${id}`} label="Side x" name="x" start={w.v} lo={0} hi={P / k} f={f} what="area">
        {(x) => {
          const y = (P - k * x) / j;
          const u = Math.min(210 / Math.max(P / (j * 1.05), 1e-9), 100 / (P / k));
          const [W, H] = [Math.max(2, y * u), Math.max(2, x * u)];
          const [X, Y0] = [150 - W / 2, 72 - H / 2];
          return (
            <Scene label={`A pen ${short(x)} by ${short(y)}`} w={300} h={148}>
              <rect className="sci-fill" x={X} y={Y0} width={W} height={H} />
              {id === 'wall' && <rect className="sci-body" x={X - 12} y={Y0 - 8} width={W + 24} height={8} />}
              <path className="kit-curve" d={`${id === 'wall' ? `M${X},${Y0} v${H} h${W} v${-H}` : `M${X},${Y0} v${H} h${W} v${-H} Z`}${id === 'two' ? ` M${X + W / 2},${Y0} v${H}` : ''}`} />
              <T x={X - 8} y={Y0 + H / 2 + 4} anchor="end">{`x = ${short(x)}`}</T>
              <T x={150} y={Y0 + H + 16}>{`y = ${short(y)}`}</T>
            </Scene>
          );
        }}
      </Shaper>
    ),
    graph: { text: `y = x(${P} - ${k}x)${j === 1 ? '' : `/${j}`} {0 < x < ${P / k}}`, points: [[w.v, best.v]] },
    asks: wordAsks({ steps, x: w, best }, { join: `${k}x + ${J} = ${np(P)}`, joinWrong: [`xy = ${np(P)}`, `x + y = ${np(P)}`], joinWhy: 'Count every piece of fence.', f: `A = ${A}`, fWrong: ['A = x²', `A = ${np(P)}x`], what: 'area', name: 'x', fd: dA, big: 'biggest' }),
    guide: { goal: 'Fence off the biggest area you can.', idea: 'Long and thin is a waste, and so is short and fat. Somewhere in between is the best. **Calculus finds exactly where.**', plan: ['Write the fence as an equation.', 'Get one letter alone.', 'Area with one letter.', 'Differentiate, set to 0, solve.'], watch: ['Count **every** piece of fence, including the ones in the middle.', 'The question might want the area, or the sides. Read it again at the end.'], check: 'Half of the fence always goes each way.' },
  };
}

function openBox(i: Inputs): KitOk {
  const [a, b] = [num(i, 'a', 'the sheet’s width', { above: 0 }), num(i, 'b', 'the sheet’s length', { above: 0 })];
  const q = Math.sqrt(a * a - a * b + b * b);
  const x = val((a + b - q) / 6);
  const V = (c: number) => c * (a - 2 * c) * (b - 2 * c);
  const best = val(V(x.v));
  const other = val((a + b + q) / 6);
  const { steps, add } = stepList();
  add('Fold up the sides', `"base" (${n(a)} - 2x) "by" (${n(b)} - 2x), "height" x`, 'Each corner takes an x off both ends.', 'join');
  add('The volume', `V = x(${n(a)} - 2x)(${n(b)} - 2x) = 4x^3 - ${n(2 * (a + b))}x^2 + ${n(a * b)}x`, undefined, 'one');
  add('Differentiate and set to 0', `V' = 12x^2 - ${n(4 * (a + b))}x + ${n(a * b)} = 0`, undefined, 'zero');
  add('Quadratic formula', `x ${eqv(x)}  "or"  x ${eqv(other)}`, `Only the first one fits: you can’t cut more than half the short side, ${np(Math.min(a, b) / 2)}.`);
  add('The volume', `V ${eqv(best)}`, undefined, 'best');
  const answer = `x ${eqv(x)},  V ${eqv(best)}`;
  const m = Math.min(a, b);
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Biggest open box from a ${np(a)} by ${np(b)} sheet`, caption: 'Cut a square this big out of each corner.', details: [{ label: 'The box', value: `${n(a - 2 * x.v)} × ${n(b - 2 * x.v)} × ${n(x.v)}` }],
    figure: (
      <Shaper key={`${a},${b}`} label="Cut" name="x" start={x.v} lo={0} hi={m / 2} f={V} what="volume">
        {(c) => {
          const [W, H] = [Math.max(a, b), m];
          const u = Math.min(118 / W, 118 / H);
          const cu = c * u;
          const [X, Y] = [10, 72 - (H * u) / 2];
          const [bw, bh] = [(W - 2 * c) * u, (H - 2 * c) * u];
          const [ox, oy] = [165, 112];
          const [sx, sy] = [bh * 0.45, bh * 0.32];
          return (
            <Scene label={`Cutting ${short(c)} from each corner`} w={300} h={148}>
              <path className="sci-fill" d={`M${X + cu},${Y} h${bw} v${cu} h${cu} v${bh} h${-cu} v${cu} h${-bw} v${-cu} h${-cu} v${-bh} h${cu} Z`} />
              <rect className="kit-guide" fill="none" x={X} y={Y} width={W * u} height={H * u} />
              <path className="kit-curve" d={`M${X + cu},${Y} h${bw} v${cu} h${cu} v${bh} h${-cu} v${cu} h${-bw} v${-cu} h${-cu} v${-bh} h${cu} Z`} />
              <rect className="kit-curve is-dash" x={X + cu} y={Y + cu} width={bw} height={bh} style={{ strokeWidth: 1.2 }} />
              <path className="sci-fill" d={`M${ox},${oy} h${bw} l${sx},${-sy} v${-cu} l${-sx},${sy} h${-bw} Z`} />
              <path className="kit-curve" data-tone="coral" d={`M${ox},${oy} h${bw} v${-cu} h${-bw} Z M${ox},${oy - cu} l${sx},${-sy} h${bw} l${-sx},${sy} M${ox + bw},${oy} l${sx},${-sy} v${-cu}`} />
              <T x={X + (W * u) / 2} y={Y - 5}>{np(W)}</T>
              <T x={ox + bw / 2 + 10} y={oy + 16}>{`${short(W - 2 * c)} × ${short(H - 2 * c)} × ${short(c)}`}</T>
            </Scene>
          );
        }}
      </Shaper>
    ),
    graph: { text: `y = x(${a} - 2x)(${b} - 2x) {0 < x < ${Math.min(a, b) / 2}}`, points: [[x.v, best.v]] },
    asks: wordAsks({ steps, x, best }, { join: `(${np(a)} − 2x) by (${np(b)} − 2x)`, joinWrong: [`(${np(a)} − x) by (${np(b)} − x)`, `${np(a)} by ${np(b)}`], joinWhy: 'A square comes off **both** ends, so it’s 2x.', f: `V = x(${n(a)} - 2x)(${n(b)} - 2x)`, fWrong: [`V = (${np(a)} − 2x)(${np(b)} − 2x)`, `V = x(${np(a)} − x)(${np(b)} − x)`], what: 'volume', name: 'x', fd: `12x^2 - ${n(4 * (a + b))}x + ${n(a * b)}`, big: 'biggest' }).map((k) => (k.id === 'join' ? { ...k, teach: 'Cut a square x by x out of each corner, then fold up the flaps.', prompt: 'What size is the bottom of the box?' } : k.id === 'one' ? { ...k, teach: 'Length × width × height. The height is the part you folded up.' } : k)),
    guide: { goal: 'Make the biggest box from a flat sheet.', idea: 'Tiny cuts make a wide, shallow tray. Big cuts make a tall, skinny one. The best is in between.', plan: ['Write each side with x.', 'Multiply for the volume.', 'Differentiate, set to 0.', 'Throw out the answer that doesn’t fit.'], watch: ['Take **2x** off each side, not x.', 'The quadratic gives two answers, but one would cut the sheet to nothing.'], check: 'For a square sheet, the cut is always a sixth of the side.' },
  };
}

function can(i: Inputs): KitOk {
  const top = i.c_can !== 'open';
  const V = num(i, 'V', 'how much it holds', { above: 0 });
  // Closed: S = 2πr² + 2V/r. Open: S = πr² + 2V/r.
  const c = top ? 2 : 1;
  const r3 = V / (c * Math.PI);
  const [r, h] = [Math.cbrt(r3), V / (Math.PI * Math.cbrt(r3) ** 2)];
  const [R, H] = [val(r), val(h)];
  const S = (q: number) => c * Math.PI * q * q + (2 * V) / q;
  const best = val(S(r));
  const { steps, add } = stepList();
  add('The volume joins r and h', `πr^2 h = ${n(V)}  →  h = {${n(V)}/πr^2}`, undefined, 'join');
  const base = top ? '2πr^2' : 'πr^2';
  add('The metal, with only r in it', `S = ${base} + 2πrh = ${base} + {${n(2 * V)}/r}`, top ? 'Top, bottom, and the side rolled out flat.' : 'Just the bottom, and the side rolled out flat.', 'one');
  const dS: Markup = `${2 * c}πr - {${n(2 * V)}/r^2}`;
  add('Differentiate and set to 0', `S' = ${dS} = 0`, undefined, 'zero');
  add('Solve for r', `r^3 = {${n(V)}/${top ? '2π' : 'π'}} ≈ ${n(r3)}  →  r ${eqv(R)}`);
  add('And the height', `h ${eqv(H)}`, top ? 'It’s exactly as tall as it is wide.' : 'It’s exactly as tall as its radius.');
  add('The metal it takes', `S ${eqv(best)}`, undefined, 'best');
  const answer = `r ${eqv(R)},  h ${eqv(H)};  S ${eqv(best)}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Least metal for a can holding ${np(V)}${top ? '' : ', open top'}`, caption: top ? 'The best can is as tall as it is wide.' : 'With no lid, the best can is as tall as its radius.', details: [],
    figure: (
      <Shaper key={`${V}${top}`} label="Radius" name="r" start={r} lo={r * 0.35} hi={r * 2.2} f={S} what="metal">
        {(q) => {
          const t = V / (Math.PI * q * q);
          const u = Math.min(108 / Math.max(h * 1.9, 1e-9), 100 / (r * 2.2));
          const [W, G] = [q * u, Math.min(118, t * u)];
          const e = Math.min(12, W * 0.22);
          const y = 132 - e;
          return (
            <Scene label={`A can with radius ${short(q)} and height ${short(t)}`} w={300} h={148}>
              <path className="sci-fill" d={`M${150 - W},${y - G} v${G} a${W},${e} 0 0 0 ${2 * W},0 v${-G} a${W},${e} 0 0 0 ${-2 * W},0`} />
              <path className="kit-curve" d={`M${150 - W},${y - G} v${G} a${W},${e} 0 0 0 ${2 * W},0 v${-G}`} />
              <ellipse className={top ? 'kit-curve is-filled' : 'kit-curve'} cx={150} cy={y - G} rx={W} ry={e} />
              <T x={150 + W + 8} y={y - G / 2 + 4} anchor="start">{`h = ${short(t)}`}</T>
              <T x={150 - W - 8} y={y - G + 4} anchor="end">{`r = ${short(q)}`}</T>
            </Scene>
          );
        }}
      </Shaper>
    ),
    graph: { text: `y = ${c === 1 ? '' : c}pi*x^2 + ${2 * V}/x {x > 0}`, points: [[R.v, best.v]] },
    asks: wordAsks({ steps, x: R, best }, { join: `πr²h = ${np(V)}`, joinWrong: [`2πrh = ${np(V)}`, `πr² + h = ${np(V)}`], joinWhy: 'It has to hold exactly that much.', f: `S = ${base} + {${n(2 * V)}/r}`, fWrong: [`S = ${plain(base)} + 2πr`, `S = ${np(V)}/r`], what: 'metal', name: 'r', fd: dS, big: 'least' }),
    guide: { goal: 'Hold this much, with as little metal as you can.', idea: 'A tall thin can wastes metal on its side. A short wide one wastes it on the ends. Somewhere between is the least.', plan: ['Volume joins r and h.', 'Metal with only r in it.', 'Differentiate, set to 0.', 'Solve for r, then h.'], watch: [top ? 'Two circles: the top **and** the bottom.' : 'Only **one** circle: there’s no lid.', 'This one is a lowest point, not a highest.'], check: top ? 'h should come out as 2r.' : 'h should come out equal to r.' },
  };
}

const kit: KitDef = {
  modes: [
    { id: 'interval', label: 'Max & min', title: 'The highest and lowest point on a stretch', solve: interval, fields: [fnBox('f', 'f(x)', 'x^3 - 3x^2 + 1'), { kind: 'num', key: 'a', label: 'From x =' }, { kind: 'num', key: 'b', label: 'To x =' }], examples: [{ f: 'x^3 - 3x^2 + 1', a: '-1', b: '4' }, { f: 'x + 4/x', a: '1', b: '5' }, { f: '|x - 1|', a: '-1', b: '2' }, { f: 'sin(x) + cos(x)', a: '0', b: 'π' }], make: (r) => { const [p, q] = [int(r, -2, 1), int(r, 2, 4)]; const [s, m] = [p + q, p * q]; return { f: `2x^3 ${s > 0 ? '-' : '+'} ${3 * Math.abs(s)}x^2 ${m < 0 ? '-' : '+'} ${6 * Math.abs(m)}x`.replace(/ [-+] 0x(\^2)?/g, ''), a: String(p - int(r, 0, 1)), b: String(q + int(r, 1, 2)) }; } },
    { id: 'shape', label: 'Shape', title: 'Where it rises, falls, turns and bends', solve: shape, fields: [fnBox('f', 'f(x)', 'x^3 - 6x^2 + 9x')], examples: [{ f: 'x^3 - 6x^2 + 9x' }, { f: 'x^4 - 4x^3' }, { f: 'x e^(-x)' }, { f: 'x/(x^2 + 1)' }], make: (r) => { const [p, q] = [int(r, -3, 0), int(r, 1, 4)]; const [s, m] = [p + q, p * q]; return { f: `2x^3 ${s > 0 ? '-' : '+'} ${3 * Math.abs(s)}x^2 ${m < 0 ? '-' : '+'} ${6 * Math.abs(m)}x + ${int(r, 1, 5)}`.replace(/ [-+] 0x(\^2)?/g, '') }; } },
    { id: 'fence', label: 'Fence', title: 'The biggest pen from this much fence', solve: fence, fields: [{ kind: 'choice', key: 'c_pen', label: 'Pen', options: [{ id: 'four', label: 'rectangle' }, { id: 'wall', label: 'against a wall' }, { id: 'two', label: 'two pens' }] }, { kind: 'num', key: 'P', label: 'Total fence' }], examples: [{ P: '200' }, { P: '800', c_pen: 'wall' }, { P: '600', c_pen: 'two' }], make: (r) => ({ P: String(20 * int(r, 3, 60)) }) },
    { id: 'box', label: 'Box', title: 'An open box folded from a sheet', solve: openBox, fields: [{ kind: 'num', key: 'a', label: 'Sheet width' }, { kind: 'num', key: 'b', label: 'Sheet length' }], examples: [{ a: '12', b: '12' }, { a: '8', b: '15' }, { a: '20', b: '30' }], make: (r) => { const s = pick(r, [[8, 15], [5, 8], [3, 8], [7, 15], [6, 6], [9, 9], [12, 12]] as const); const k = int(r, 1, 3); return { a: String(s[0] * k), b: String(s[1] * k) }; } },
    { id: 'can', label: 'Can', title: 'The can that takes the least metal', solve: can, fields: [{ kind: 'choice', key: 'c_can', label: 'Lid', options: [{ id: 'lid', label: 'with a lid' }, { id: 'open', label: 'open top' }] }, { kind: 'num', key: 'V', label: 'Volume' }], examples: [{ V: '355' }, { V: '1000' }, { V: '500', c_can: 'open' }], make: (r) => ({ V: String(50 * int(r, 2, 40)) }) },
  ],
  khan: [khan('unit', 'AP Calculus AB', 'https://www.khanacademy.org/math/ap-calculus-ab')],
};
export default kit;
