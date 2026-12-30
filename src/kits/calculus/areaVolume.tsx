import { useMemo, useState } from 'react';
import type { Markup } from '../../math/markup';
import { fmtR } from '../../math/markup';
import { Rational } from '../../math/rational';
import { askNum, askPick, choiceOf, fail, has, int, khan, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot } from '../figures';
import { Wave } from '../toys';
import { piM, plain } from '../math/geo';
import { Solid, type Mesh, type V3 } from '../math/Solid';
import { expand, graphText, mul, num as nn, pow, sub, x as X } from '../math/expr';
import { at, both, D, eqv, exact, fnBox, integral, nodeOf, num1, point, polyOf, read, show, simplify, str, uses, val, settles, zeros, type Node } from './calc';
import { area } from './integrate';

/** Areas between curves, solids of revolution, solids with known slices, and the length of a curve. */

type Val = { m: Markup; v: number; exact: boolean };
const wrap = (f: Node): Markup => { const m = show(f); return (f.t === 'bin' && (f.op === '+' || f.op === '-')) || f.t === 'neg' ? `(${m})` : m; };
/** Squared, with brackets when what’s squared is more than a letter or a number. */
const squared = (f: Node): Markup => { const m = show(f); return /^(\w|\d+)$/.test(m) ? `${m}^2` : `(${m})^2`; };
const tight = (f: Node): Node => { const e = expand(f); const s = simplify(f); return polyOf(f) ? e : show(e).length < show(s).length ? e : s; };
const isZero = (f: Node) => !!exact(f)?.isZero();
const minus = (a: Node, b: Node): Node => (isZero(b) ? a : sub(a, b));
/** r·π or a plain decimal. */
const piTimes = (i: { r: Rational | null; v: number }, k: Rational): Val => (i.r ? { m: piM(i.r.mul(k)), v: i.r.mul(k).toNumber() * Math.PI, exact: true } : val(i.v * k.toNumber() * Math.PI));

interface Region { f: Node; g: Node; F: (v: number) => number; G: (v: number) => number; a: Node; b: Node; A: number; B: number; auto: boolean }
const REGION: KitField[] = [fnBox('f', 'One curve, y =', 'x + 2'), fnBox('g', 'The other, y =', 'x^2', 'x', { optional: true }), { kind: 'num', key: 'a', label: 'From x =', optional: true }, { kind: 'num', key: 'b', label: 'To x =', optional: true }];
function region(i: Inputs): Region {
  const f = read(text(i, 'f', 'Type a curve first.'), 'f');
  const g = has(i, 'g') ? read(i.g, 'g') : nn(0);
  const [F, G] = [(v: number) => at(f, v), (v: number) => at(g, v)];
  const gap = (v: number) => F(v) - G(v);
  if (has(i, 'a') !== has(i, 'b')) fail('Give both ends, or leave both empty and UJI finds where the curves cross.', has(i, 'a') ? 'b' : 'a');
  if (has(i, 'a')) {
    const [a, b] = [point(i, 'a', 'where it starts'), point(i, 'b', 'where it ends')];
    const [A, B] = [at(a, 0), at(b, 0)];
    if (A >= B) fail('The second end has to be bigger than the first.', 'b');
    if (!settles(gap, A, B)) fail('A curve has a gap or shoots off to infinity in there.', 'a');
    return { f, g, F, G, a, b, A, B, auto: false };
  }
  const p = polyOf(simplify(sub(f, g)));
  const bound = p && p.length > 1 ? Math.ceil(1 + Math.max(...p.slice(0, -1).map((c) => Math.abs(c.toNumber() / p[p.length - 1].toNumber())), 0)) : 20;
  // A square root starts at its end, where the search only just misses 0.
  const cross = zeros(gap, -bound, bound, 6000);
  if (cross.length < 2) return fail(has(i, 'g') ? `These curves ${cross.length ? 'only cross once' : 'don’t cross'}, so give the x’s it starts and ends at.` : 'Give the x’s it starts and ends at, or another curve.', 'a');
  if (cross.length > 6) return fail('These cross over and over. Give the x’s it starts and ends at.', 'a');
  if (!settles(gap, cross[0], cross[cross.length - 1])) return fail('A curve shoots off to infinity between the places they cross, so they don’t close off an area. Give other ends if you meant a different part.', 'a');
  const [a, b] = [nodeOf(cross[0]), nodeOf(cross[cross.length - 1])];
  return { f, g, F, G, a, b, A: cross[0], B: cross[cross.length - 1], auto: true };
}
const crossings = (r: Region) => zeros((v) => r.F(v) - r.G(v), r.A, r.B, 1600).filter((v) => v > r.A + 1e-7 && v < r.B - 1e-7);
const endsStep = (r: Region, add: ReturnType<typeof stepList>['add']) => r.auto && add('Where do they cross?', `${show(r.f)} = ${show(r.g)}  →  x ${eqv(num1(r.A))},  x ${eqv(num1(r.B))}`, 'Set them equal. The region starts and ends there.', 'ends');
const endsAsk = (r: Region) => (r.auto ? [askNum({ id: 'ends', teach: 'The region is trapped between the curves, so it starts and stops where they **cross**.', prompt: 'What’s the first x where they cross?', context: `${show(r.f)} = ${show(r.g)}`, answer: r.A, slip: [[r.B, 'That’s where it ends. Which one is farther left?']], why: 'Set them equal and solve.', after: `x ${eqv(num1(r.A))},  x ${eqv(num1(r.B))}` })] : []);
const Int = (r: Region, inside: Markup, front = ''): Markup => `${front}∫_{${show(r.a)}}^{${show(r.b)}} ${inside} dx`;
const names = (r: Region) => (!isZero(r.g) ? `${str(r.f)} and ${str(r.g)}` : `${str(r.f)} and the x-axis`);
const graphs = (r: Region) => ({ text: `y = ${graphText(r.f)}`, more: isZero(r.g) ? [] : [`y = ${graphText(r.g)}`] });

// ─── Area ──────────────────────────────────────────────────────────────

/** The region with a thin strip you slide across it. */
function Strip({ r, cuts }: { r: Region; cuts: number[] }) {
  const [v, set] = useState((r.A + r.B) / 2);
  const pad = Math.max(0.4, (r.B - r.A) * 0.25);
  const step = Number(((r.B - r.A) / 100).toPrecision(1));
  const got = area((q) => Math.abs(r.F(q) - r.G(q)), r.A, v, 200);
  return (
    <div className="kit-live">
      <Plot label={`The region between ${names(r)}`} x={[r.A - pad, r.B + pad]} curves={[{ f: r.F }, ...(isZero(r.g) ? [] : [{ f: r.G, tone: 'coral' as const }])]} shade={cuts.slice(1).map((c, k) => ({ f: r.F, g: r.G, from: cuts[k], to: c, tone: k % 2 ? 'coral' as const : 'accent' as const }))} bars={[{ x0: Math.max(r.A, v - (r.B - r.A) * 0.012), x1: Math.min(r.B, v + (r.B - r.A) * 0.012), y: r.F(v), base: r.G(v), tone: 'green' }]} />
      <Wave label="Slide the strip" value={v} min={r.A} max={r.B} step={step} onChange={set} format={(q) => `x = ${np(Number(q.toPrecision(3)))}`} tone="green" />
      <p className="kit-note">{`This strip is ${np(Number(Math.abs(r.F(v) - r.G(v)).toPrecision(3)))} tall. Everything to its left adds up to ${np(Number(got.toPrecision(3)))}.`}</p>
    </div>
  );
}
function between(i: Inputs): KitOk {
  const r = region(i);
  const inside = crossings(r);
  const cuts = [r.A, ...inside, r.B];
  const nodes = [r.a, ...inside.map(nodeOf), r.b];
  const { steps, add } = stepList();
  endsStep(r, add);
  if (inside.length) add(r.auto ? 'They cross in the middle too' : 'They swap places', inside.map((v) => `x ${eqv(num1(v))}`).join(',  '), 'The one on top changes there, so do each part on its own.', 'swap');
  const parts = cuts.slice(1).map((c, k) => {
    const mid = (cuts[k] + c) / 2;
    const up = r.F(mid) >= r.G(mid);
    const [top, low] = up ? [r.f, r.g] : [r.g, r.f];
    const d = tight(minus(top, low));
    return { a: nodes[k], b: nodes[k + 1], top, low, d, I: integral(d, nodes[k], nodes[k + 1]) };
  });
  parts.forEach((p, k) => {
    const say = parts.length > 1 ? `Part ${k + 1}: ` : '';
    const int0 = `∫_{${show(p.a)}}^{${show(p.b)}}`;
    add(`${say}top minus bottom`, `${int0} [${wrap(p.top)} - ${wrap(p.low)}] dx = ${int0} ${wrap(p.d)} dx`, isZero(p.low) ? undefined : `${str(p.top)} is on top.`, 'top');
    if (p.I.F) add('Antiderivative', show(p.I.F), undefined, 'val');
    add('Top end minus bottom end', eqv(p.I), undefined, 'val');
  });
  const total = parts.length === 1 ? parts[0].I : parts.every((p) => p.I.r) ? (() => { const s = parts.reduce((q, p) => q.add(p.I.r!), Rational.ZERO); return { m: fmtR(s), v: s.toNumber(), exact: true }; })() : val(parts.reduce((s, p) => s + p.I.v, 0));
  if (parts.length > 1) add('Add the parts', `${parts.map((p) => p.I.m).join(' + ')} ${eqv(total)}`, undefined, 'val');
  const P = parts[0];
  return {
    ok: true, answer: `A ${eqv(total)}`, answerPlain: `A ${plain(eqv(total))}`, answerSize: 'xl', steps, label: `Area between ${names(r)}`, caption: parts.length > 1 ? 'The curves swap places, so it’s done in parts.' : undefined, details: r.auto ? [{ label: 'It runs from', value: `x = ${show(r.a)} "to" x = ${show(r.b)}` }] : [],
    figure: <Strip key={show(r.f) + show(r.g) + r.A + r.B} r={r} cuts={cuts} />, graph: graphs(r), quantities: [{ key: 'area', label: 'Area', symbol: 'A', value: total.v }],
    asks: [
      ...endsAsk(r),
      askPick({ id: 'top', teach: 'Each thin strip goes from the lower curve up to the higher one. So its height is **top minus bottom**.', prompt: `${parts.length > 1 ? 'In the first part, what' : 'What'}’s the height of a strip?`, options: [...new Set([`${plain(wrap(P.top))} − ${plain(wrap(P.low))}`, `${plain(wrap(P.low))} − ${plain(wrap(P.top))}`, `${plain(wrap(P.top))} + ${plain(wrap(P.low))}`])], why: 'Test an x in between: which curve is higher?', after: `"height" = ${show(P.d)}` }),
      ...(parts.length > 1 ? [askNum({ id: 'swap', teach: 'The curves cross in the middle, and the one on top changes. If you ignore that, one part cancels the other.', prompt: 'Where does the first part end?', answer: cuts[1], why: 'Where they cross.', after: `x ${eqv(num1(cuts[1]))}` })] : []),
      askNum({ id: 'val', teach: `Integrate that${parts.length > 1 ? ' for each part, and add them up' : ''}.`, prompt: 'What’s the area?', answer: total.v, why: 'The antiderivative at the top end, minus at the bottom end.', after: `A ${eqv(total)}` }),
    ],
    guide: { goal: 'Find the area trapped between two curves.', idea: 'Cut the region into thin upright strips. Each one is **top − bottom** tall. Integrating adds them all up.', plan: ['Find where they cross.', 'See which one is on top.', 'Integrate top − bottom.'], watch: ['If they cross in the middle, split it there.', 'An area is never negative. If it is, you took bottom minus top.'], check: 'Compare with a rectangle around the region.' },
  };
}

// ─── Spinning ──────────────────────────────────────────────────────────

/** The solid, swept out by turning the region. `spin` maps (x, y, angle) to a point. */
function Swept({ r, around, k }: { r: Region; around: 'x' | 'y'; k: number }) {
  const [deg, set] = useState(270);
  const mesh = useMemo<Mesh>(() => {
    const [NX, end] = [16, (deg * Math.PI) / 180];
    const M = Math.max(1, Math.round(deg / 15));
    const xs = Array.from({ length: NX + 1 }, (_, j) => r.A + ((r.B - r.A) * j) / NX);
    const safe = (f: (v: number) => number, v: number) => { const y = f(v); return Number.isFinite(y) ? y : f(v + (v < (r.A + r.B) / 2 ? 1 : -1) * (r.B - r.A) * 1e-6) || 0; };
    const put = (x: number, y: number, t: number): V3 => (around === 'x' ? [x, k + (y - k) * Math.cos(t), (y - k) * Math.sin(t)] : [k + (x - k) * Math.cos(t), y, (x - k) * Math.sin(t)]);
    const faces: Mesh['faces'] = [];
    const [up, lo] = [xs.map((x) => safe(r.F, x)), xs.map((x) => safe(r.G, x))];
    for (let m = 0; m < M; m++) {
      const [t0, t1] = [(end * m) / M, (end * (m + 1)) / M];
      for (let j = 0; j < NX; j++) for (const [ys, tone] of [[up, 'accent'], [lo, 'coral']] as const) {
        // A curve lying on the axis it spins around makes no surface.
        if (around === 'x' && Math.abs(ys[j] - k) < 1e-9 && Math.abs(ys[j + 1] - k) < 1e-9) continue;
        faces.push({ pts: [put(xs[j], ys[j], t0), put(xs[j + 1], ys[j + 1], t0), put(xs[j + 1], ys[j + 1], t1), put(xs[j], ys[j], t1)], tone });
      }
      for (const j of [0, NX]) if (Math.abs(up[j] - lo[j]) > 1e-6) faces.push({ pts: [put(xs[j], lo[j], t0), put(xs[j], up[j], t0), put(xs[j], up[j], t1), put(xs[j], lo[j], t1)], tone: 'accent' });
    }
    if (deg < 359.5) for (const t of [0, end]) for (let j = 0; j < NX; j++) faces.push({ pts: [put(xs[j], lo[j], t), put(xs[j + 1], lo[j + 1], t), put(xs[j + 1], up[j + 1], t), put(xs[j], up[j], t)], tone: 'coral' });
    const ys = [...up, ...lo];
    const reach = around === 'x' ? Math.max(...ys.map((y) => Math.abs(y - k))) : Math.max(Math.abs(r.A - k), Math.abs(r.B - k));
    const [y0, y1] = [Math.min(...ys), Math.max(...ys)];
    const frame: V3[] = around === 'x' ? [-1, 1].flatMap((s) => [[r.A, k + s * reach, s * reach * 0.6], [r.B, k + s * reach, -s * reach * 0.6]] as V3[]) : [-1, 1].flatMap((s) => [[k + s * reach, y0, s * reach * 0.6], [k + s * reach, y1, -s * reach * 0.6]] as V3[]);
    const over = (r.B - r.A) * 0.15;
    const lift = (y1 - y0) * 0.15;
    return { faces, frame, hollow: true, marks: [around === 'x' ? { from: [r.A - over, k, 0], to: [r.B + over, k, 0], text: '', dash: true } : { from: [k, y0 - lift, 0], to: [k, y1 + lift, 0], text: '', dash: true }] };
  }, [r, around, k, deg]);
  return (
    <div className="kit-live">
      <Solid mesh={mesh} label={`${names(r)}, spun ${deg}°`} />
      <Wave label="Spin it" value={deg} min={0} max={360} step={15} onChange={set} format={(v) => `${v}°`} tone="coral" />
      <p className="kit-note">Drag the solid to turn it.</p>
    </div>
  );
}
const lineName = (v: 'x' | 'y', k: number) => (k === 0 ? `the ${v === 'y' ? 'x' : 'y'}-axis` : `${v} = ${np(k)}`);

function spinX(i: Inputs): KitOk {
  const r = region(i);
  const k = has(i, 'k') ? num(i, 'k', 'the line it spins around') : 0;
  const K = has(i, 'k') ? point(i, 'k', 'the line') : nn(0);
  const mid = Array.from({ length: 199 }, (_, j) => r.A + ((r.B - r.A) * (j + 1)) / 200);
  const eps = 1e-9 * (1 + Math.abs(k));
  const over = mid.every((v) => r.F(v) - k > -eps && r.G(v) - k > -eps);
  if (!over && !mid.every((v) => r.F(v) - k < eps && r.G(v) - k < eps)) fail(`The region is on both sides of ${lineName('y', k)}, so parts of it would land on top of each other. Pick another line.`, 'k');
  if (crossings(r).length) fail('The curves swap places in between. Do each part on its own.', 'a');
  const m = (r.A + r.B) / 2;
  const far = Math.abs(r.F(m) - k) >= Math.abs(r.G(m) - k);
  const dist = (f: Node) => simplify(over ? minus(f, K) : sub(K, f));
  const [R, q] = far ? [dist(r.f), dist(r.g)] : [dist(r.g), dist(r.f)];
  const disk = isZero(q);
  const inside = tight(disk ? pow(R, nn(2)) : sub(pow(R, nn(2)), pow(q, nn(2))));
  const I = integral(inside, r.a, r.b);
  const V = piTimes(I, Rational.ONE);
  const { steps, add } = stepList();
  endsStep(r, add);
  add(disk ? 'Each slice is a disk' : 'Each slice is a washer', disk ? `R = ${show(R)}` : `R = ${show(R)},   r = ${show(q)}`, disk ? `R is how far the curve is from ${lineName('y', k)}.` : `Big circle to the far curve, hole to the near one, both measured from ${lineName('y', k)}.`, 'R');
  const raw: Markup = disk ? squared(R) : `[${squared(R)} - ${squared(q)}]`;
  add('Add up the slices', `V = ${Int(r, raw, 'π')}`, disk ? 'The area of a disk is πR².' : 'The area of a ring is πR² − πr².', 'set');
  if (raw !== show(inside)) add('Tidy up inside', Int(r, wrap(inside), 'π'));
  if (I.F) add('Antiderivative', `π[${show(I.F)}]`, undefined, 'val');
  add('Top end minus bottom end', `V ${eqv(V)}${V.exact && /π/.test(V.m) && !both(V).includes('≈') ? ` ≈ ${n(V.v)}` : ''}`, undefined, 'val');
  return {
    ok: true, answer: `V ${eqv(V)}`, answerPlain: `V ${plain(eqv(V))}`, answerSize: 'xl', steps, label: `Spinning ${names(r)} around ${lineName('y', k)}`, caption: disk ? 'By disks.' : 'By washers.', details: r.auto ? [{ label: 'It runs from', value: `x = ${show(r.a)} "to" x = ${show(r.b)}` }] : [],
    figure: <Swept key={show(r.f) + show(r.g) + r.A + r.B + k} r={r} around="x" k={k} />, graph: graphs(r), quantities: [{ key: 'V', label: 'Volume', symbol: 'V', value: V.v }],
    asks: [
      ...endsAsk(r),
      askPick({ id: 'R', teach: `Cut the solid straight across. Every slice is a circle${disk ? '' : ' with a hole in it'}.`, prompt: 'What’s the outside radius?', options: [...new Set([str(R), ...(disk ? [str(D(R)), `(${str(R)})²`] : [str(q), `${plain(wrap(R))} − ${plain(wrap(q))}`])])], why: `It’s how far the ${disk ? '' : 'far '}curve is from the line it spins around.`, after: disk ? `R = ${show(R)}` : `R = ${show(R)},   r = ${show(q)}` }),
      askPick({ id: 'set', teach: 'Each slice has an area. Integrating adds the slices up.', prompt: 'What’s the area of one slice?', options: disk ? ['πR²', '2πR', 'R²'] : ['π(R² − r²)', 'π(R − r)²', 'πR² + πr²'], why: disk ? 'It’s a circle.' : 'Big circle take away small circle. Square them **before** you subtract.', after: `V = ${Int(r, raw, 'π')}` }),
      askNum({ id: 'val', teach: 'Tidy up, integrate, and put the ends in. Don’t lose the π.', prompt: 'What’s the volume?', answer: V.v, slip: [[I.v, 'Almost: multiply by π.']], why: 'π times the integral.', after: `V ${eqv(V)}` }),
    ],
    guide: { goal: 'Find the volume of a shape made by spinning.', idea: 'Slice it like bread. Every slice is round, so its area is easy. **Add up all the slices** with an integral.', plan: ['Find the radius of a slice.', 'Its area: πR², or π(R² − r²).', 'Integrate along x.'], watch: ['R² − r² is not (R − r)².', 'Measure the radius from the line it spins around, not always from the x-axis.'], check: 'It should fit inside the cylinder around it.' },
  };
}

function spinY(i: Inputs): KitOk {
  const r = region(i);
  const k = has(i, 'k') ? num(i, 'k', 'the line it spins around') : 0;
  const K = has(i, 'k') ? point(i, 'k', 'the line') : nn(0);
  if (r.A < k - 1e-9 && r.B > k + 1e-9) fail(`The region is on both sides of ${lineName('x', k)}, so parts of it would land on top of each other.`, 'k');
  if (crossings(r).length) fail('The curves swap places in between. Do each part on its own.', 'a');
  const right = r.A >= k - 1e-9;
  const m = (r.A + r.B) / 2;
  const [top, low] = r.F(m) >= r.G(m) ? [r.f, r.g] : [r.g, r.f];
  const rad = simplify(right ? minus(X, K) : sub(K, X));
  const h = tight(minus(top, low));
  const inside = tight(mul(rad, h));
  const I = integral(inside, r.a, r.b);
  const V = piTimes(I, Rational.of(2));
  const { steps, add } = stepList();
  endsStep(r, add);
  add('Each strip makes a shell', `"radius" ${show(rad)},   "height" ${show(h)}`, `Spin one upright strip around ${lineName('x', k)}, and it makes a thin tube.`, 'R');
  add('Unroll the tube', `2π · "radius" · "height"`, 'Cut it and lay it flat: a rectangle, as long as the circle was round.', 'set');
  add('Add up the shells', `V = ${Int(r, `${wrap(rad)}${wrap(h).startsWith('(') ? wrap(h) : ` · ${wrap(h)}`}`, '2π')}`);
  add('Tidy up inside', Int(r, wrap(inside), '2π'));
  if (I.F) add('Antiderivative', `2π[${show(I.F)}]`, undefined, 'val');
  add('Top end minus bottom end', `V ${eqv(V)}`, undefined, 'val');
  return {
    ok: true, answer: `V ${eqv(V)}`, answerPlain: `V ${plain(eqv(V))}`, answerSize: 'xl', steps, label: `Spinning ${names(r)} around ${lineName('x', k)}`, caption: 'By shells.', details: r.auto ? [{ label: 'It runs from', value: `x = ${show(r.a)} "to" x = ${show(r.b)}` }] : [],
    figure: <Swept key={show(r.f) + show(r.g) + r.A + r.B + k} r={r} around="y" k={k} />, graph: graphs(r), quantities: [{ key: 'V', label: 'Volume', symbol: 'V', value: V.v }],
    asks: [
      ...endsAsk(r),
      askPick({ id: 'R', teach: 'Stand a thin strip up in the region, then spin it. It sweeps out a **tube**, like the label on a can.', prompt: 'What’s the tube’s radius?', options: [...new Set([str(rad), str(h), 'dx'])], why: `How far the strip is from ${lineName('x', k)}.`, after: `"radius" ${show(rad)},   "height" ${show(h)}` }),
      askPick({ id: 'set', teach: 'Cut the tube and unroll it. It’s a thin flat rectangle.', prompt: 'How long is that rectangle?', options: ['2πr', 'πr²', 'r'], why: 'Once around the circle.', after: `2π · "radius" · "height"` }),
      askNum({ id: 'val', teach: 'Multiply radius × height, integrate, and put 2π in front.', prompt: 'What’s the volume?', answer: V.v, slip: [[I.v, 'Almost: multiply by 2π.'], [V.v / 2, 'It’s 2π in front, not π.']], why: '2π times the integral.', after: `V ${eqv(V)}` }),
    ],
    guide: { goal: 'Find the volume when it spins around an upright line.', idea: 'Slicing across would mean solving for x. **Shells** skip that: stack tubes inside each other, like the rings of an onion.', plan: ['Radius of a shell: distance to the line.', 'Height: top − bottom.', 'Integrate 2π · radius · height.'], watch: ['It’s 2π, not π.', 'The x’s run over the region only, not both sides of the solid.'], check: 'It should fit inside the cylinder around it.' },
  };
}

// ─── Known slices ──────────────────────────────────────────────────────

const SLICES = {
  square: { name: 'squares', area: 's^2', k: Rational.ONE, pi: false, pts: [[0, 0], [1, 0], [1, 1], [0, 1]], wrong: ['4s', '½s²'] },
  semi: { name: 'half circles', area: '{π/8}s^2', k: Rational.of(1, 8), pi: true, pts: Array.from({ length: 13 }, (_, j) => [0.5 - 0.5 * Math.cos((j * Math.PI) / 12), 0.5 * Math.sin((j * Math.PI) / 12)]), wrong: ['½πs²', 'πs²'] },
  tri: { name: 'equilateral triangles', area: '{√{3}/4}s^2', k: Rational.of(1, 4), pi: false, root: true, pts: [[0, 0], [1, 0], [0.5, Math.sqrt(3) / 2]], wrong: ['½s²', '√3 s²'] },
  leg: { name: 'right triangles, leg on the base', area: '{1/2}s^2', k: Rational.of(1, 2), pi: false, pts: [[0, 0], [1, 0], [0, 1]], wrong: ['s²', '¼s²'] },
} as const;
type Slice = keyof typeof SLICES;
const CROSS: KitField = { kind: 'choice', key: 'c_cut', label: 'Slices are', options: [{ id: 'square', label: 'squares' }, { id: 'semi', label: 'half circles' }, { id: 'tri', label: 'equilateral triangles' }, { id: 'leg', label: 'right triangles' }] };
function Slabs({ r, id }: { r: Region; id: Slice }) {
  const [k, set] = useState(12);
  const mesh = useMemo<Mesh>(() => {
    const S = SLICES[id];
    const faces: Mesh['faces'] = [];
    const w = (r.B - r.A) / k;
    let tall = 0;
    for (let j = 0; j < k; j++) {
      const m = r.A + (j + 0.5) * w;
      const [y0, y1] = [Math.min(r.F(m), r.G(m)), Math.max(r.F(m), r.G(m))];
      const s = y1 - y0;
      tall = Math.max(tall, s);
      const loop = (x: number): V3[] => S.pts.map(([u, v]) => [x, v * s, -(y0 + u * s)]);
      const [p, q] = [loop(m - w * 0.44), loop(m + w * 0.44)];
      const tone = j % 2 ? 'coral' as const : 'accent' as const;
      faces.push({ pts: p, tone }, { pts: q, tone });
      p.forEach((_, u) => { const v = (u + 1) % p.length; faces.push({ pts: [p[u], p[v], q[v], q[u]], tone }); });
    }
    const ys = Array.from({ length: 41 }, (_, j) => r.A + ((r.B - r.A) * j) / 40).flatMap((x) => [r.F(x), r.G(x)]).filter(Number.isFinite);
    const [lo, hi] = [Math.min(...ys), Math.max(...ys)];
    return { faces, hollow: true, frame: [[r.A, 0, -lo], [r.B, 0, -hi], [r.A, tall, -hi], [r.B, tall, -lo]], marks: [] };
  }, [r, id, k]);
  return (
    <div className="kit-live">
      <Solid mesh={mesh} label={`${k} slices shaped like ${SLICES[id].name}`} />
      <Wave label="Slices" value={k} min={3} max={26} onChange={set} format={String} />
      <p className="kit-note">Drag the solid to turn it. The thinner the slices, the smoother it gets.</p>
    </div>
  );
}
function cross(i: Inputs): KitOk {
  const r = region(i);
  const id = choiceOf(CROSS as Extract<KitField, { kind: 'choice' }>, i) as Slice;
  const S = SLICES[id];
  const m = (r.A + r.B) / 2;
  const split = crossings(r).length > 0;
  const [top, low] = r.F(m) >= r.G(m) || split ? [r.f, r.g] : [r.g, r.f];
  const s = tight(minus(top, low));
  const sq = tight(pow(s, nn(2)));
  const I = integral(sq, r.a, r.b);
  const V: Val = S.pi ? piTimes(I, S.k) : 'root' in S ? (I.r ? { m: (() => { const q = I.r.mul(S.k); return q.d === 1n ? `${q.n === 1n ? '' : q.n}√{3}` : `{${q.n === 1n ? '' : q.n}√{3}/${q.d}}`; })(), v: I.v * (Math.sqrt(3) / 4), exact: true } : val(I.v * (Math.sqrt(3) / 4))) : I.r ? { m: fmtR(I.r.mul(S.k)), v: I.v * S.k.toNumber(), exact: true } : val(I.v * S.k.toNumber());
  const { steps, add } = stepList();
  endsStep(r, add);
  add('How wide is a slice?', `s = ${wrap(top)} - ${wrap(low)} = ${show(s)}`, 'The base of each slice runs from one curve to the other.', 's');
  add('The area of one slice', `A(x) = ${S.area}`, `They’re ${S.name}, with s along the bottom.`, 'A');
  const front = S.area.replace('s^2', '');
  add('Add up the slices', `V = ${Int(r, squared(s), front)}`, undefined, 'val');
  add('Tidy up inside', Int(r, wrap(sq), front));
  if (I.F) add('Antiderivative', `${front || ''}[${show(I.F)}]`);
  add('Top end minus bottom end', `V ${eqv(V)}`, undefined, 'val');
  return {
    ok: true, answer: `V ${eqv(V)}`, answerPlain: `V ${plain(eqv(V))}`, answerSize: 'xl', steps, label: `Slices shaped like ${S.name}, between ${names(r)}`, caption: `Every slice across is one of the ${S.name}.`, details: [],
    figure: <Slabs key={show(r.f) + show(r.g) + r.A + r.B + id} r={r} id={id} />, graph: graphs(r), quantities: [{ key: 'V', label: 'Volume', symbol: 'V', value: V.v }],
    asks: [
      ...endsAsk(r),
      askPick({ id: 's', teach: 'The region is the **floor**. A shape stands up on it at every x, reaching from one curve to the other.', prompt: 'How wide is the shape’s base, s?', options: [...new Set([str(s), str(top), `${plain(wrap(top))} + ${plain(wrap(low))}`, str(D(s))])].slice(0, 3), why: 'Top curve minus bottom curve.', after: `s = ${show(s)}` }),
      askPick({ id: 'A', teach: `Now the area of one of the ${S.name}, using s.`, prompt: 'What is it?', options: [plain(S.area), ...S.wrong], why: id === 'semi' ? 's is the whole width, so the radius is s/2. Half of π(s/2)² is πs²/8.' : id === 'tri' ? 'Half × base × height, and the height is (√3/2)s.' : id === 'leg' ? 'Half × leg × leg.' : 'Side times side.', after: `A(x) = ${S.area}` }),
      askNum({ id: 'val', teach: 'Integrate the areas along x.', prompt: 'What’s the volume?', answer: V.v, why: 'Square s, integrate, then multiply by the number in front.', after: `V ${eqv(V)}` }),
    ],
    guide: { goal: 'Find a volume when you know the shape of every slice.', idea: 'Volume is always the same idea: **the area of a slice, added up**. Here the slices aren’t round.', plan: ['s = top − bottom.', 'Area of one slice, from s.', 'Integrate it.'], watch: ['There’s no π unless the slices are round.', 'Square all of s, not each piece of it.'], check: 'It should fit in a box as long, wide and tall as it is.' },
  };
}

// ─── Length ────────────────────────────────────────────────────────────

function Chords({ F, A, B, L }: { F: (v: number) => number; A: number; B: number; L: number }) {
  const [k, set] = useState(4);
  const pts = Array.from({ length: k + 1 }, (_, j) => { const v = A + ((B - A) * j) / k; return [v, F(v)] as [number, number]; });
  const got = pts.slice(1).reduce((s, p, j) => s + Math.hypot(p[0] - pts[j][0], p[1] - pts[j][1]), 0);
  const pad = (B - A) * 0.15;
  return (
    <div className="kit-live">
      <Plot label="The curve and straight pieces along it" x={[A - pad, B + pad]} curves={[{ f: F, faint: true }]} paths={[{ pts, tone: 'coral' }]} points={k <= 16 ? pts.map(([x, y]) => ({ x, y, tone: 'coral' as const })) : []} />
      <Wave label="Straight pieces" value={k} min={1} max={40} onChange={set} format={String} tone="coral" />
      <p className="kit-note">{`${np(Number(got.toPrecision(5)))} with ${k} ${k === 1 ? 'piece' : 'pieces'}. The curve is ${np(Number(L.toPrecision(5)))}.`}</p>
    </div>
  );
}
function arc(i: Inputs): KitOk {
  const f = read(text(i, 'f', 'Type the curve first.'), 'f');
  const [a, b] = [point(i, 'a', 'where it starts'), point(i, 'b', 'where it ends')];
  const [A, B] = [at(a, 0), at(b, 0)];
  if (A >= B) fail('The second end has to be bigger than the first.', 'b');
  const d = D(f);
  const g = (v: number) => Math.hypot(1, at(d, v));
  for (let k = 0; k <= 300; k++) if (!Number.isFinite(at(f, A + ((B - A) * k) / 300))) fail('The curve isn’t there the whole way along.', 'a');
  if (!Number.isFinite(g(A)) || !Number.isFinite(g(B)) || !Number.isFinite(area(g, A, B))) fail('The curve goes straight up at an end, so this formula can’t be used there.', 'a');
  const one = tight({ t: 'bin', op: '+', a: nn(1), b: pow(d, nn(2)) });
  const root = perfect(one);
  const I = root ? integral(root, a, b) : exact(one) ? integral({ t: 'fn', name: 'sqrt', a: one }, a, b) : null;
  const v = area(g, A, B, 1600);
  const L: Val = I && Math.abs(Math.abs(I.v) - v) < 1e-5 * Math.max(1, v) ? { m: I.m, v: I.v, exact: I.exact } : val(v);
  const { steps, add } = stepList();
  const S = (inside: Markup): Markup => `∫_{${show(a)}}^{${show(b)}} ${inside} dx`;
  add('Slope', `f'(x) = ${show(d)}`, 'A steeper curve is longer over the same stretch.', 'd');
  add('Set it up', `L = ${S(`√{1 + (${show(d)})^2}`)}`, 'Pythagoras on a tiny piece: 1 across, f′ up.', 'set');
  add('Tidy up inside', S(root ? show(root) : `√{${show(one)}}`), root ? 'It’s a perfect square, so the root disappears.' : undefined);
  if (root && I?.F) add('Antiderivative', show(I.F), undefined, 'val');
  else if (uses(d)) add('Add it up with a calculator', `L ≈ ${n(v)}`, 'Most of these have no neat antiderivative. That’s normal.', 'val');
  add('So', `L ${eqv(L)}`, undefined, 'val');
  const straight = Math.hypot(B - A, at(f, B) - at(f, A));
  return {
    ok: true, answer: `L ${eqv(L)}`, answerPlain: `L ${plain(eqv(L))}`, answerSize: 'xl', steps, label: `Length of ${str(f)} from ${plain(show(a))} to ${plain(show(b))}`, details: [{ label: 'Straight from end to end', value: n(straight) }],
    figure: <Chords key={show(f) + A + B} F={(q) => at(f, q)} A={A} B={B} L={v} />, graph: { text: `y = ${graphText(f)}` },
    asks: [
      askPick({ id: 'd', teach: 'Start with the slope. It decides how much longer the curve is than a flat line.', prompt: 'What’s f′(x)?', context: `f(x) = ${show(f)}`, options: [...new Set([str(d), str(f), str(D(d)), `${str(d)} + 1`])].slice(0, 3), why: 'Differentiate.', after: `f'(x) = ${show(d)}` }),
      askPick({ id: 'set', teach: 'Zoom in until the curve looks straight. For every **1** across it goes **f′** up. The slanted bit is a hypotenuse.', prompt: 'So how long is the slanted bit?', options: ['√(1 + f′²)', '1 + f′', '√(1 + f′)'], why: 'Pythagoras.', after: `L = ${S(`√{1 + (${show(d)})^2}`)}` }),
      askNum({ id: 'val', teach: root ? 'Inside the root is a perfect square, so the root goes away. Then integrate.' : 'Use the calculator’s integral, or the Riemann sums window.', prompt: 'How long is the curve?', answer: L.v, slip: [[straight, 'That’s the straight line between the ends. The curve is longer.']], why: 'Add up all the tiny pieces.', after: `L ${eqv(L)}` }),
    ],
    guide: { goal: 'How long is the curve, if you laid a string along it?', idea: 'Up close, a curve is a chain of tiny straight pieces. Each one is the **hypotenuse** of a tiny triangle.', plan: ['Find f′.', 'Put it in √(1 + f′²).', 'Integrate.'], watch: ['Square f′, not f.', '√(1 + f′²) isn’t 1 + f′.'], check: `It has to be longer than the straight line, ${np(Number(straight.toPrecision(4)))}.` },
  };
}
/** √ of something like x²/4 + 1/2 + 1/(4x²), when it's a perfect square: found by guessing p·x^k + q/x^k. */
function perfect(one: Node): Node | null {
  if (!uses(one)) return null;
  const F = (v: number) => Math.sqrt(at(one, v));
  for (const k of [1, 2, 3, 4, 0.5, 1.5]) for (const j of [k, 0]) {
    // Two points give p and q; two more have to agree.
    const [u, w] = [1.3, 2.1];
    const [a1, b1, a2, b2] = [u ** k, u ** -j, w ** k, w ** -j];
    const det = a1 * b2 - a2 * b1;
    const [p, q] = [(F(u) * b2 - F(w) * b1) / det, (a1 * F(w) - a2 * F(u)) / det];
    if (![p, q].every((c) => Number.isFinite(c) && Math.abs(c * 48 - Math.round(c * 48)) < 1e-7 && c > 0)) continue;
    if (![0.7, 1.7, 2.9].every((v) => Math.abs(p * v ** k + q * v ** -j - F(v)) < 1e-9 * F(v))) continue;
    const pw = (e: number) => pow(X, nn(Rational.of(Math.round(e * 2), 2)));
    const term = (c: number, e: number) => mul(nn(Rational.of(Math.round(c * 48), 48)), e === 0 ? nn(1) : pw(e));
    return simplify({ t: 'bin', op: '+', a: term(p, k), b: term(q, -j) });
  }
  return null;
}

const both2 = (r: () => number) => { const [p, q] = [int(r, -2, 0), int(r, 1, 3)]; const [s, m] = [p + q, -p * q]; return { f: `${s ? `${s === 1 ? '' : s === -1 ? '-' : s}x` : ''}${m ? `${s ? ' + ' : ''}${m}` : s ? '' : '0'}`, g: 'x^2' }; };
const kit: KitDef = {
  modes: [
    { id: 'between', label: 'Area', title: 'Area between two curves', solve: between, fields: REGION, examples: [{ f: 'x + 2', g: 'x^2' }, { f: 'x^3', g: 'x' }, { f: 'sqrt(x)', g: 'x^2' }, { f: 'e^x', g: 'x', a: '0', b: '1' }], make: (r) => both2(r) },
    { id: 'spinX', label: 'Spin around x', title: 'Disks and washers', solve: spinX, fields: [...REGION, { kind: 'num', key: 'k', label: 'Around y =', placeholder: '0', optional: true }], examples: [{ f: 'sqrt(x)', a: '0', b: '4' }, { f: 'x', g: 'x^2' }, { f: 'x^2', a: '0', b: '2', k: '-1' }], make: (r) => pick(r, [() => ({ f: 'sqrt(x)', a: '0', b: String(int(r, 2, 9)) }), () => ({ f: `${int(r, 2, 4)}x`, g: 'x^2' }), () => ({ f: 'x^2', a: '0', b: String(int(r, 1, 3)) }), () => ({ f: `x + ${int(r, 1, 3)}`, a: '0', b: String(int(r, 2, 4)) })])() },
    { id: 'spinY', label: 'Spin around y', title: 'Cylindrical shells', solve: spinY, fields: [...REGION, { kind: 'num', key: 'k', label: 'Around x =', placeholder: '0', optional: true }], examples: [{ f: 'x^2', a: '0', b: '2' }, { f: '2x - x^2', g: '0' }, { f: 'x', g: 'x^2', k: '-1' }], make: (r) => pick(r, [() => ({ f: 'x^2', a: '0', b: String(int(r, 1, 4)) }), () => ({ f: `${int(r, 2, 5)}x - x^2`, g: '0' }), () => ({ f: `${int(r, 2, 4)}x`, g: 'x^2' })])() },
    { id: 'cross', label: 'Slices', title: 'Solids with slices of a known shape', solve: cross, fields: [CROSS, ...REGION], examples: [{ f: 'sqrt(x)', a: '0', b: '4' }, { f: 'x', g: 'x^2', c_cut: 'semi' }, { f: '4 - x^2', g: '0', c_cut: 'tri' }], make: (r, c) => ({ ...pick(r, [() => ({ f: 'sqrt(x)', a: '0', b: String(int(r, 2, 9)) }), () => ({ f: `${int(r, 2, 4)}x`, g: 'x^2' }), () => ({ f: `${int(r, 1, 3) ** 2} - x^2`, g: '0' })])(), c_cut: c.c_cut ?? 'square' }) },
    { id: 'arc', label: 'Curve length', title: 'How long a curve is', solve: arc, fields: [fnBox('f', 'f(x)', '2/3 x^(3/2)'), { kind: 'num', key: 'a', label: 'From x =' }, { kind: 'num', key: 'b', label: 'To x =' }], examples: [{ f: '2/3 x^(3/2)', a: '0', b: '3' }, { f: 'x^2', a: '0', b: '2' }, { f: 'x^3/6 + 1/(2x)', a: '1', b: '2' }], make: (r) => pick(r, [() => ({ f: 'x^2', a: '0', b: String(int(r, 1, 4)) }), () => ({ f: '2/3 x^(3/2)', a: '0', b: String(int(r, 2, 5) ** 2 - 1) }), () => ({ f: 'sin(x)', a: '0', b: 'π' })])() },
  ],
  khan: [khan('unit', 'AP Calculus AB', 'https://www.khanacademy.org/math/ap-calculus-ab')],
};
export default kit;
