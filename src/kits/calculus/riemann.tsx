import { dataList } from '../../links/sets';
import type { Thing } from '../../links/things';
import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { fmtR } from '../../math/markup';
import { Rational } from '../../math/rational';
import { askNum, askPick, eqn, fail, int, khan, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot } from '../figures';
import { Wave } from '../toys';
import { derive, graphText } from '../math/expr';
import { plain } from '../math/geo';
import { at, exact, fnBox, point, read, show, str, type Node } from './calc';
import { area } from './integrate';

/** Riemann sums: left, right, midpoint, trapezoid and Simpson, from a function or a table. */

type Way = 'left' | 'right' | 'mid' | 'trap' | 'simp';
const WAYS: { id: Way; label: string }[] = [{ id: 'left', label: 'left' }, { id: 'right', label: 'right' }, { id: 'mid', label: 'middle' }, { id: 'trap', label: 'trapezoids' }, { id: 'simp', label: 'Simpson' }];
const NAME: Record<Way, string> = { left: 'Left sum', right: 'Right sum', mid: 'Midpoint sum', trap: 'Trapezoid rule', simp: 'Simpson’s rule' };
const LETTER: Record<Way, string> = { left: 'L', right: 'R', mid: 'M', trap: 'T', simp: 'S' };

function sum(f: (x: number) => number, a: number, b: number, k: number, way: Way): number {
  const w = (b - a) / k;
  let s = 0;
  for (let j = 0; j < k; j++) {
    const x = a + j * w;
    if (way === 'left') s += f(x);
    else if (way === 'right') s += f(x + w);
    else if (way === 'mid') s += f(x + w / 2);
    else if (way === 'trap') s += (f(x) + f(x + w)) / 2;
    else s += j % 2 ? (f(x) * 4 + f(x + w)) / 3 : f(x) / 3;
  }
  return s * w;
}

/** The slices, with a slider for how many. */
function Slices({ f, a, b, n0, way, real }: { f: (x: number) => number; a: number; b: number; n0: number; way: Way; real: number }) {
  const [k, setK] = useState(n0);
  const w = (b - a) / k;
  const even = way === 'simp' ? 2 : 1;
  const pad = (b - a) * 0.12;
  const xs = Array.from({ length: k }, (_, j) => a + j * w);
  const flat = way === 'left' || way === 'right' || way === 'mid';
  const got = sum(f, a, b, k, way);
  // Simpson fits one parabola through each pair of slices, so its tops are curved.
  const top = (j: number): [number, number][] => {
    const x = xs[j];
    if (way !== 'simp') return [[x, f(x)], [x + w, f(x + w)]];
    const m = j % 2 ? x : x + w;
    const [l, c, r] = [f(m - w), f(m), f(m + w)];
    return Array.from({ length: 9 }, (_, q) => { const u = (x + (q * w) / 8 - m) / w; return [m + u * w, c + ((r - l) / 2) * u + ((r + l) / 2 - c) * u * u]; });
  };
  return (
    <div className="kit-live">
      <Plot
        key={flat ? 'bars' : 'traps'}
        label={`${k} slices under the curve`}
        x={[a - pad, b + pad]}
        curves={[{ f }]}
        bars={flat ? xs.map((x) => ({ x0: x, x1: x + w, y: f(way === 'left' ? x : way === 'right' ? x + w : x + w / 2) })) : []}
        paths={flat ? [] : xs.map((x, j) => ({ pts: [[x, 0], ...top(j), [x + w, 0]] as [number, number][], close: true, fill: true, tone: 'coral' as const }))}
        points={flat && k <= 14 ? xs.map((x) => { const p = way === 'left' ? x : way === 'right' ? x + w : x + w / 2; return { x: p, y: f(p) }; }) : []}
      />
      <Wave label="Slices" value={k} min={even} max={Math.max(60, n0)} step={even} onChange={setK} format={(v) => String(v)} />
      <p className="kit-note">{`${np(Number(got.toPrecision(6)))} with ${k} ${k === 1 ? 'slice' : 'slices'}. The real area is ${np(Number(real.toPrecision(6)))}.`}</p>
    </div>
  );
}

const T = (r: Rational | null, v: number): Markup => (r && r.d <= 1000n ? fmtR(r) : n(v));
/** The slices as one outline: up, across, down, along the axis to the next. Each is [left, right, height at left, height at right]. */
function slicesThing(list: number[][]): Thing[] {
  return [{ kind: 'shape', shape: 'polygon', key: 'slices', label: 'The slices', stretch: true, at: list.flatMap(([l, r, a, b]): [number, number][] => [[l, 0], [l, a], [r, b], [r, 0]]) }];
}

function fromFn(i: Inputs): KitOk {
  const f = read(text(i, 'f', 'Type the function first.'), 'f');
  const [a, b] = [point(i, 'a', 'where it starts'), point(i, 'b', 'where it ends')];
  const k = num(i, 'n', 'the number of slices', { min: 1, max: 200, int: true });
  const way = (WAYS.find((w) => w.id === i.c_way)?.id ?? 'left') as Way;
  const [A, B] = [at(a, 0), at(b, 0)];
  if (A >= B) fail('It should start to the left of where it ends.', 'b');
  if (way === 'simp' && k % 2) fail('Simpson’s rule needs an even number of slices.', 'n');
  const F = (v: number) => at(f, v);
  const [ra, rb] = [exact(a), exact(b)];
  const rw = ra && rb ? rb.sub(ra).div(Rational.of(k)) : null;
  const w = (B - A) / k;
  const at0 = (j: number): { m: Markup; v: number; r: Rational | null } => { const r = ra && rw ? ra.add(rw.mul(Rational.of(Math.round(j * 2), 2))) : null; return { m: T(r, A + j * w), v: A + j * w, r }; };
  const js = Array.from({ length: k + (way === 'trap' || way === 'simp' ? 1 : 0) }, (_, j) => (way === 'right' ? j + 1 : way === 'mid' ? j + 0.5 : j));
  const pts = js.map((j) => { const p = at0(j); const v = F(p.v); const ex = p.r ? exact(f, p.r) : null; return { ...p, y: v, ym: T(ex, v), ye: ex }; });
  if (pts.some((p) => !Number.isFinite(p.y))) fail('The function isn’t defined at one of those x’s. Pick another stretch.', 'a');
  const weight = (j: number) => (way === 'trap' ? (j === 0 || j === k ? 1 : 2) : way === 'simp' ? (j === 0 || j === k ? 1 : j % 2 ? 4 : 2) : 1);
  const div = way === 'trap' ? 2 : way === 'simp' ? 3 : 1;
  const total = sum(F, A, B, k, way);
  const allExact = rw && pts.every((p) => p.ye);
  const ex = allExact ? pts.reduce((s, p, j) => s.add(p.ye!.mul(Rational.of(weight(j)))), Rational.ZERO).mul(rw!).div(Rational.of(div)) : null;
  const res = ex && ex.d < 2000n ? { m: fmtR(ex), r: ex } : null;
  const say = `${res ? '=' : '≈'} ${res ? `${res.m}${res.r.isInteger() ? '' : ` ${eqn(total)}`}` : n(total)}`;
  const real = area(F, A, B);
  const { steps, add } = stepList();
  const W = T(rw, w);
  const front = div === 1 ? W : `{${W}/${div}}`;
  add('How wide is each slice?', `Δx = {${show(b)} - ${A < 0 ? `(${show(a)})` : show(a)}/${k}} = ${W}`, undefined, 'w');
  const shown = pts.length <= 9;
  const list = (sel: (p: (typeof pts)[number], j: number) => string) => (shown ? pts.map(sel) : [...pts.slice(0, 4).map(sel), '…', sel(pts[pts.length - 1], pts.length - 1)]);
  add('Where to measure', `x = ${list((p) => p.m).join(', ')}`, { left: 'The left edge of each slice.', right: 'The right edge of each slice.', mid: 'The middle of each slice.', trap: 'Every edge.', simp: 'Every edge.' }[way], 'pts');
  add('The heights', list((p) => p.ym).join(',  '), 'Put each x into the function.', 'h');
  const wrapNeg = (s: string) => (s.startsWith('-') ? `(${s})` : s);
  add(way === 'trap' ? 'Ends once, middles twice' : way === 'simp' ? '1, 4, 2, 4, … 4, 1' : 'Width times all the heights', `${LETTER[way]}_{${k}} = ${front}(${list((p, j) => `${weight(j) > 1 ? `${weight(j)}·` : ''}${wrapNeg(p.ym)}`).join(' + ')}) ${say}`, way === 'trap' ? 'A trapezoid’s area is the width times the average of its two heights.' : way === 'simp' ? 'Simpson fits little parabolas over pairs of slices.' : 'Each slice is a rectangle: width × height.', 'sum');
  const err = total - real;
  const d = safe(() => derive(f));
  const dd = d && safe(() => derive(d));
  const signs = (g: Node | null) => { if (!g) return 0; let s = 0; for (let j = 1; j < 80; j++) { const v = at(g, A + ((B - A) * j) / 80); if (!Number.isFinite(v)) return 0; if (Math.abs(v) < 1e-9) continue; if (s && Math.sign(v) !== s) return 0; s = Math.sign(v); } return s; };
  const why = Math.abs(err) < 1e-9 * Math.max(1, Math.abs(real)) ? 'Spot on this time.' : (way === 'left' || way === 'right') && signs(d) ? `The function is always ${signs(d) > 0 ? 'rising' : 'falling'}, so a ${way} sum comes out ${err > 0 ? 'too big' : 'too small'}.` : (way === 'trap' || way === 'mid') && signs(dd) ? `The curve bends ${signs(dd) > 0 ? 'up' : 'down'} the whole way, so ${way === 'trap' ? 'trapezoids come' : 'midpoints come'} out ${err > 0 ? 'too big' : 'too small'}.` : `It’s ${err > 0 ? 'a bit too big' : 'a bit too small'}.`;
  const answer = `${LETTER[way]}_{${k}} ${say}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `${NAME[way]} of ${str(f)}, ${k} slices`, caption: why,
    details: [{ label: 'The real area', value: n(real, 6) }, { label: 'Off by', value: n(Math.abs(err), 3) }],
    figure: <Slices key={`${show(f)}${A}${B}${k}${way}`} f={F} a={A} b={B} n0={Math.min(k, 60)} way={way} real={real} />, graph: { text: `y = ${graphText(f)}` }, things: k <= 24 && way !== 'simp' ? slicesThing(Array.from({ length: k }, (_, j) => { const [l, r] = [A + j * w, A + (j + 1) * w]; const h = F(way === 'left' ? l : way === 'right' ? r : (l + r) / 2); return way === 'trap' ? [l, r, F(l), F(r)] : [l, r, h, h]; })) : undefined, quantities: [{ key: 'S', label: NAME[way], symbol: LETTER[way], value: total }],
    asks: asksFor(way, k, W, w, pts, total, `${show(b)} - ${A < 0 ? `(${show(a)})` : show(a)}`),
    guide: guide(way),
  };
}
const safe = <X,>(f: () => X): X | null => { try { return f(); } catch { return null; } };
function asksFor(way: Way, k: number, W: Markup, w: number, pts: { m: Markup; ym: Markup; y: number }[], total: number, span: Markup): KitOk['asks'] {
  return [
    askNum({ id: 'w', teach: 'Cut the whole stretch into equal slices.', prompt: 'How wide is each one?', context: `{${span}/${k}}`, answer: w, why: 'The length, divided by the number of slices.', after: `Δx = ${W}` }),
    askPick({ id: 'pts', teach: { left: 'A **left** sum uses the height at the left edge of each slice.', right: 'A **right** sum uses the height at the right edge of each slice.', mid: 'A **midpoint** sum measures in the middle of each slice.', trap: 'A trapezoid needs the height at **both** edges.', simp: 'Simpson’s rule uses every edge.' }[way], prompt: 'Which x do you measure at first?', options: [plain(pts[0].m), plain(n(Number(pts[0].m.includes('{') ? 0 : pts[0].m) + w)), plain(n(Number(pts[0].m.includes('{') ? 0 : pts[0].m) + w / 2))].filter((s, j, all) => all.indexOf(s) === j), why: 'That’s the first one along.', after: `x = ${pts.slice(0, 4).map((p) => p.m).join(', ')}${pts.length > 4 ? ', …' : ''}` }),
    askNum({ id: 'h', teach: 'Now the heights. Put each x into the function.', prompt: `How tall is it at x = ${plain(pts[Math.min(1, pts.length - 1)].m)}?`, answer: pts[Math.min(1, pts.length - 1)].y, why: 'Put it in for x.', after: pts.slice(0, 5).map((p) => p.ym).join(',  ') }),
    askNum({ id: 'sum', teach: way === 'trap' ? 'The two ends count once, everything in between counts twice. Then × width ÷ 2.' : way === 'simp' ? 'The pattern is 1, 4, 2, 4, …, 4, 1. Then × width ÷ 3.' : 'Every rectangle has the same width, so add the heights first and multiply once.', prompt: 'So what’s the total?', answer: total, why: 'Width times the heights.', after: `${LETTER[way]}_{${k}} ${eqn(total)}` }),
  ];
}
const guide = (way: Way): KitOk['guide'] => ({ goal: `Estimate the area with ${{ left: 'a left sum', right: 'a right sum', mid: 'a midpoint sum', trap: 'trapezoids', simp: 'Simpson’s rule' }[way]}.`, idea: 'You can’t measure a curvy shape with a ruler. So cover it with **rectangles** you can measure, and add them up. Thinner slices get closer.', plan: ['Slice width: (b − a) ÷ n.', 'The height of each slice.', 'Width × heights, added up.'], watch: ['n slices have n + 1 edges. Left sums skip the last one, right sums skip the first.', ...(way === 'trap' ? ['Don’t double the two ends.'] : [])], check: 'Slide the number of slices up. It should close in on the real area.' });

// ─── From a table ──────────────────────────────────────────────────────

const list = (i: Inputs, key: string, what: string) => { const t = text(i, key, `Give ${what}, like 0, 2, 5, 8.`).replace(/[−–]/g, '-').split(/[,\s]+/).filter(Boolean); return t.map((v) => Rational.parse(v) ?? fail(`“${v}” isn’t a number.`, key)); };
function fromTable(i: Inputs): KitOk {
  const [xs, ys] = [list(i, 'xs', 'the x values'), list(i, 'ys', 'the heights')];
  if (xs.length < 2) fail('Give at least two points.', 'xs');
  if (xs.length !== ys.length) fail(`There are ${xs.length} x’s but ${ys.length} heights. They have to match up.`, 'ys');
  if (xs.some((x, j) => j > 0 && x.sub(xs[j - 1]).sign() <= 0)) fail('The x values should go up from left to right.', 'xs');
  const way = (['left', 'right', 'mid', 'trap'].includes(i.c_tw) ? i.c_tw : 'trap') as Way;
  const N = xs.length - 1;
  if (way === 'mid') {
    if (N % 2) fail('For midpoints, every other x is a middle, so there should be an odd number of points.', 'xs');
    for (let j = 1; j < N; j += 2) if (!xs[j].sub(xs[j - 1]).equals(xs[j + 1].sub(xs[j]))) fail(`${plain(fmtR(xs[j]))} isn’t in the middle of its slice, so midpoints don’t work on this table.`, 'xs');
  }
  const cuts = way === 'mid' ? xs.filter((_, j) => j % 2 === 0) : xs;
  const parts = cuts.slice(1).map((x, j) => { const w = x.sub(cuts[j]); const h = way === 'left' ? ys[j] : way === 'right' ? ys[j + 1] : way === 'mid' ? ys[2 * j + 1] : ys[j].add(ys[j + 1]).div(Rational.of(2)); return { x0: cuts[j], x1: x, w, h, y0: ys[j], y1: ys[j + 1], A: w.mul(h) }; });
  const total = parts.reduce((s, p) => s.add(p.A), Rational.ZERO);
  const same = parts.every((p) => p.w.equals(parts[0].w));
  const { steps, add } = stepList();
  add('The widths', parts.map((p) => fmtR(p.w)).join(',  '), same ? 'They’re all the same.' : 'They’re not all the same, so don’t use a shortcut formula.', 'w');
  add('The heights', parts.map((p) => (way === 'trap' ? `{${fmtR(p.y0)} + ${fmtR(p.y1)}/2} = ${fmtR(p.h)}` : fmtR(p.h))).join(',   '), { left: 'The value at the left of each slice.', right: 'The value at the right of each slice.', mid: 'The value in the middle of each slice.', trap: 'The average of the two sides.', simp: '' }[way], 'h');
  const val = `${fmtR(total)}${total.isInteger() ? '' : ` ${eqn(total.toNumber())}`}`;
  add('Width × height, added up', `${parts.map((p) => `${fmtR(p.w)} · ${p.h.isNegative() ? `(${fmtR(p.h)})` : fmtR(p.h)}`).join(' + ')} = ${val}`, undefined, 'sum');
  const [a, b] = [xs[0].toNumber(), xs[N].toNumber()];
  const pad = (b - a) * 0.1;
  return {
    ok: true, answer: total.isInteger() ? fmtR(total) : val, answerPlain: plain(total.isInteger() ? fmtR(total) : val), steps, label: `${NAME[way]} from a table`, caption: `${NAME[way]} with ${parts.length} slice${parts.length > 1 ? 's' : ''}. If the heights are a speed, this is about how far it went.`, details: [{ label: 'Average height', value: n(total.toNumber() / (b - a)) }],
    things: parts.length <= 24 ? [dataList('data', 'The table', [['x', xs.map((v) => v.toNumber())], ['f(x)', ys.map((v) => v.toNumber()), 'f']], { drawn: true }), ...slicesThing(parts.map((p) => { const [l, r, h] = [p.x0.toNumber(), p.x1.toNumber(), p.h.toNumber()]; return way === 'trap' ? [l, r, p.y0.toNumber(), p.y1.toNumber()] : [l, r, h, h]; })), { kind: 'points', key: 'table', label: 'The table', at: xs.map((x, j) => [x.toNumber(), ys[j].toNumber()]) }] : undefined,
    figure: <Plot label="The slices from the table" x={[a - pad, b + pad]} bars={way === 'trap' ? [] : parts.map((p) => ({ x0: p.x0.toNumber(), x1: p.x1.toNumber(), y: p.h.toNumber() }))} paths={way === 'trap' ? parts.map((p) => ({ pts: [[p.x0.toNumber(), 0], [p.x0.toNumber(), p.y0.toNumber()], [p.x1.toNumber(), p.y1.toNumber()], [p.x1.toNumber(), 0]] as [number, number][], close: true, fill: true })) : []} points={xs.map((x, j) => ({ x: x.toNumber(), y: ys[j].toNumber(), tone: 'coral' as const }))} />,
    asks: [
      askNum({ id: 'w', teach: 'Check the gaps between the x’s first. In a table they’re often **not** all the same.', prompt: 'How wide is the last slice?', answer: parts[parts.length - 1].w.toNumber(), why: 'The last x minus the one before.', after: parts.map((p) => fmtR(p.w)).join(',  ') }),
      askNum({ id: 'h', teach: { left: 'A left sum takes the height on the left side of each slice.', right: 'A right sum takes the height on the right side of each slice.', mid: 'A midpoint sum takes the height in the middle.', trap: 'A trapezoid uses the **average** of its two sides.', simp: '' }[way], prompt: 'What height do you use for the first slice?', answer: parts[0].h.toNumber(), why: way === 'trap' ? 'Add the two sides and halve it.' : 'Read it from the table.', after: parts.map((p) => fmtR(p.h)).join(',  ') }),
      askNum({ id: 'sum', teach: 'Multiply each width by its own height, and add them all.', prompt: 'What’s the total?', answer: total.toNumber(), why: 'One area for each slice.', after: val }),
    ],
    guide: guide(way),
  };
}

const WAY = (key: 'c_way' | 'c_tw', ids: Way[]): KitField => ({ kind: 'choice', key, label: 'Use', options: ids.map((id) => WAYS.find((w) => w.id === id)!) });
const kit: KitDef = {
  modes: [
    { id: 'fn', label: 'From a function', title: 'Add up slices under a curve', solve: fromFn, fields: [WAY('c_way', ['left', 'right', 'mid', 'trap', 'simp']), fnBox('f', 'f(x)', 'x^2'), { kind: 'num', key: 'a', label: 'From' }, { kind: 'num', key: 'b', label: 'To' }, { kind: 'num', key: 'n', label: 'Slices n' }], examples: [{ f: 'x^2', a: '0', b: '2', n: '4', c_way: 'left' }, { f: 'x^2 + 1', a: '0', b: '3', n: '6', c_way: 'trap' }, { f: 'sin(x)', a: '0', b: 'π', n: '4', c_way: 'simp' }, { f: '1/x', a: '1', b: '3', n: '4', c_way: 'mid' }], make: (r) => ({ f: pick(r, ['x^2', 'x^2 + 1', '9 - x^2', 'x^3', '2x + 1', '12/x']), a: '1', b: String(pick(r, [3, 5])), n: String(pick(r, [2, 4, 8])) }) },
    { id: 'table', label: 'From a table', title: 'When all you have is measurements', solve: fromTable, fields: [WAY('c_tw', ['trap', 'left', 'right', 'mid']), { kind: 'expr', key: 'xs', label: 'x values', placeholder: '0, 2, 5, 7', wants: 'list' }, { kind: 'expr', key: 'ys', label: 'Heights f(x)', placeholder: '3, 8, 10, 6', wants: 'list' }], examples: [{ xs: '0, 2, 5, 7, 10', ys: '3, 8, 10, 6, 4', c_tw: 'trap' }, { xs: '0, 3, 6, 9, 12', ys: '0, 14, 20, 22, 23', c_tw: 'left' }], make: (r, c): Inputs => { if (c.c_tw === 'mid') { const w = int(r, 1, 4); return { xs: [0, 1, 2, 3, 4].map((k) => k * w).join(', '), ys: [0, 1, 2, 3, 4].map(() => int(r, 2, 14)).join(', ') }; } const xs = [0]; const ys = [int(r, 1, 12)]; const k = pick(r, [3, 4]); for (let j = 0; j < k; j++) { xs.push(xs[j] + int(r, 1, 4)); ys.push(Math.max(0, ys[j] + int(r, -5, 7))); } return { xs: xs.join(', '), ys: ys.join(', ') }; } },
  ],
  khan: [khan('unit', 'AP Calculus AB', 'https://www.khanacademy.org/math/ap-calculus-ab')],
};
export default kit;
