import { useMemo, useRef, useState } from 'react';
import type { Markup } from '../../math/markup';
import { fmtR } from '../../math/markup';
import { Rational } from '../../math/rational';
import { askNum, askPick, eqn, fail, has, int, khan, n, np, num, pick, pn, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { MathGrid, Plot, Stack } from '../figures';
import { Wave } from '../toys';
import { plain } from '../math/geo';
import { add as plus, div, E, expand, fn, graphText, mul, neg, num as nn, pow, sub, x as X } from '../math/expr';
import { at, eqv, exact, nodeOf, polyOf, put, read, show, simplify, uses, val, type Node } from './calc';
import { integrate } from './integrate';

/** Differential equations: separable ones, slope fields, Euler's method, cooling and logistic growth. */

const Y: Node = { t: 'var', name: 'y' };
const plainOf = (m: Markup) => plain(m);
const wrap = (f: Node): Markup => { const m = show(f); return (f.t === 'bin' && (f.op === '+' || f.op === '-')) || f.t === 'neg' ? `(${m})` : m; };
const short = (v: number) => np(Number(v.toPrecision(4)));

// ─── Reading f(x, y) ───────────────────────────────────────────────────

/** Reads an expression in x and y. */
function readXY(src: string, field: string): Node {
  const s = src.trim().replace(/^(?:dy\s*\/\s*dx|y\s*['′’])\s*=\s*/i, '');
  // The reader knows one letter; y goes through in disguise.
  const f = read(s.replace(/y/gi, '(π^9)'), field);
  const back = (m: Node): Node => (m.t === 'bin' && m.op === '^' && m.a.t === 'const' && m.a.name === 'π' && m.b.t === 'num' && m.b.v === 9 ? Y : m.t === 'bin' ? { ...m, a: back(m.a), b: back(m.b) } : m.t === 'neg' || m.t === 'fn' ? { ...m, a: back(m.a) } : m);
  return back(f);
}
const at2 = (f: Node, x: number, y: number): number => at(put(f, { t: 'num', v: y, raw: String(y) }, 'y'), x);
/** A fast f(x, y) for pictures. */
const quick = (f: Node) => { const go = (m: Node): ((x: number, y: number) => number) => { if (m.t === 'var') return m.name === 'y' ? (_x, y) => y : (x) => x; if (m.t === 'neg') { const a = go(m.a); return (x, y) => -a(x, y); } if (m.t === 'bin') { const [a, b, o] = [go(m.a), go(m.b), m.op]; return o === '+' ? (x, y) => a(x, y) + b(x, y) : o === '-' ? (x, y) => a(x, y) - b(x, y) : o === '*' ? (x, y) => a(x, y) * b(x, y) : o === '/' ? (x, y) => a(x, y) / b(x, y) : (x, y) => a(x, y) ** b(x, y); } if (m.t === 'fn') { const a = go(m.a); const shell = { ...m, a: X }; return (x, y) => at(shell, a(x, y)); } const v = at(m, 0); return () => v; }; return go(f); };

/** One solution, followed both ways from a point (Runge–Kutta, so it stays true). */
export function follow(f: (x: number, y: number) => number, x0: number, y0: number, to: number, steps = 240, stop = Infinity): [number, number][] {
  const h = (to - x0) / steps;
  const out: [number, number][] = [[x0, y0]];
  let [x, y] = [x0, y0];
  for (let k = 0; k < steps; k++) {
    const k1 = f(x, y);
    const k2 = f(x + h / 2, y + (h / 2) * k1);
    const k3 = f(x + h / 2, y + (h / 2) * k2);
    const k4 = f(x + h, y + h * k3);
    y += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    x += h;
    if (!Number.isFinite(y) || Math.abs(y) > stop) break;
    out.push([x, y]);
  }
  return out;
}

/** The slope field. Tap anywhere to drop a solution in. */
function Field({ f, x, y, start, extra }: { f: Node; x: [number, number]; y: [number, number]; start?: [number, number]; extra?: [number, number][] }) {
  const [at0, set] = useState<[number, number] | null>(start ?? null);
  const box = useRef<HTMLDivElement>(null);
  const g = useMemo(() => quick(f), [f]);
  const [W, H, P] = [320, 230, 10];
  const span = (y[1] - y[0]) * 4;
  const path = useMemo(() => (at0 ? [...follow(g, at0[0], at0[1], x[0], 260, Math.abs(at0[1]) + span).reverse(), ...follow(g, at0[0], at0[1], x[1], 260, Math.abs(at0[1]) + span)] : []), [g, at0, x, span]);
  const [NX, NY] = [17, 12];
  const place = (e: React.PointerEvent) => {
    const svg = box.current?.querySelector('svg');
    if (!svg || (e.type === 'pointermove' && e.buttons !== 1)) return;
    const b = svg.getBoundingClientRect();
    const [u, v] = [((e.clientX - b.left) / b.width) * W, ((e.clientY - b.top) / b.height) * H];
    const [px, py] = [x[0] + ((u - P) / (W - 2 * P)) * (x[1] - x[0]), y[1] - ((v - P) / (H - 2 * P)) * (y[1] - y[0])];
    if (px < x[0] || px > x[1] || py < y[0] || py > y[1]) return;
    set([Number(px.toPrecision(3)), Number(py.toPrecision(3))]);
  };
  const s0 = at0 ? g(at0[0], at0[1]) : NaN;
  return (
    <div className="kit-live kit-field" ref={box}>
      <div className="kit-field-tap" onPointerDown={place} onPointerMove={place}>
        <Plot label="A slope field. Tap it to follow a solution." w={W} h={H} x={x} y={y} paths={[...(extra ? [{ pts: extra, tone: 'coral' as const }] : []), ...(path.length > 1 ? [{ pts: path }] : [])]} points={at0 ? [{ x: at0[0], y: at0[1], tone: 'accent' }] : []}>
          {(XX, YY) => {
            const out: string[] = [];
            const len = 6.5;
            for (let a = 0; a < NX; a++) for (let b = 0; b < NY; b++) {
              const [u, v] = [x[0] + ((a + 0.5) * (x[1] - x[0])) / NX, y[0] + ((b + 0.5) * (y[1] - y[0])) / NY];
              const m = g(u, v);
              const [cx, cy] = [XX(u), YY(v)];
              if (Number.isNaN(m)) continue;
              // The slope on screen, with both scales counted.
              const ang = Number.isFinite(m) ? Math.atan2(m * (YY(0) - YY(1)), XX(1) - XX(0)) : Math.PI / 2;
              out.push(`M${(cx - len * Math.cos(ang)).toFixed(1)},${(cy + len * Math.sin(ang)).toFixed(1)}l${(2 * len * Math.cos(ang)).toFixed(1)},${(-2 * len * Math.sin(ang)).toFixed(1)}`);
            }
            return <path className="kit-field-marks" d={out.join('')} />;
          }}
        </Plot>
      </div>
      <p className="kit-note">{at0 ? `Through (${np(at0[0])}, ${np(at0[1])}), where the slope is ${Number.isFinite(s0) ? short(s0) : 'undefined'}. Tap anywhere to try another.` : 'Tap anywhere to follow a solution from there.'}</p>
    </div>
  );
}

// ─── Separable ─────────────────────────────────────────────────────────

/** f(x, y) as g(x)·h(y), or null when it can't be split. */
function separate(f: Node): { g: Node; h: Node } | null {
  const parts: { x: Node; y: Node } = { x: nn(1), y: nn(1) };
  let mixed: Node | null = null;
  const take = (m: Node, up: boolean): void => {
    if (m.t === 'neg') { parts.x = neg(parts.x); return take(m.a, up); }
    if (m.t === 'bin' && m.op === '*') { take(m.a, up); take(m.b, up); return; }
    if (m.t === 'bin' && m.op === '/') { take(m.a, up); take(m.b, !up); return; }
    // e^(x + y) and friends come apart as e^x · e^y.
    if (m.t === 'bin' && m.op === '^' && !uses(m.a) && !uses(m.a, 'y') && uses(m.b) && uses(m.b, 'y') && m.b.t === 'bin' && (m.b.op === '+' || m.b.op === '-')) { take(pow(m.a, m.b.a), up); take(pow(m.a, m.b.b), m.b.op === '+' ? up : !up); return; }
    const [ux, uy] = [uses(m), uses(m, 'y')];
    if (ux && uy) { mixed = mixed ? mul(mixed, up ? m : div(nn(1), m)) : up ? m : div(nn(1), m); return; }
    const k = uy ? 'y' : 'x';
    parts[k] = up ? (parts[k].t === 'num' && (parts[k] as { v: number }).v === 1 ? m : mul(parts[k], m)) : div(parts[k], m);
  };
  take(f, true);
  if (!mixed) return { g: simplify(parts.x), h: simplifyY(parts.y) };
  // x + xy: hold one letter still, and see whether the pieces multiply back.
  for (const [a, b] of [[1, 0], [1, 1], [2, 1], [0, 0], [2, 3]]) {
    const c = at2(mixed, a, b);
    if (!Number.isFinite(c) || Math.abs(c) < 1e-9) continue;
    const gx = simplify(put(mixed, nn(b), 'y'));
    const hy = simplifyY(div(put(mixed, nn(a)), nn(Rational.of(Math.round(c * 5040), 5040))));
    const ok = [[0.7, 1.3], [1.9, 0.4], [2.6, 2.2], [0.3, 1.9]].every(([p, q]) => { const [l, r] = [at2(mixed as Node, p, q), at(gx, p) * at(put(hy, X, 'y'), q)]; return Math.abs(l - r) < 1e-9 * Math.max(1, Math.abs(l)); });
    if (ok) return { g: simplify(mul(parts.x, gx)), h: simplifyY(mul(parts.y, hy)) };
  }
  return null;
}
/** Simplifies something in y by borrowing x for a moment. */
const simplifyY = (f: Node): Node => put(simplify(put(f, X, 'y')), Y);

type Val = { m: Markup; v: number; exact: boolean };
/** e^(k·ln|u|) is really just u^k: the bars (or a minus sign) can live inside the constant. */
const overLog = (g: Node): Node | null => {
  const [k, L]: [Rational, Node] = g.t === 'fn' ? [Rational.ONE, g] : g.t === 'neg' && g.a.t === 'fn' ? [Rational.of(-1), g.a] : g.t === 'bin' && g.op === '*' && !uses(g.a) && exact(g.a) ? [exact(g.a)!, g.b] : g.t === 'bin' && g.op === '/' && exact(g.b) && !uses(g.b) ? [exact(g.b)!.recip(), g.a] : [Rational.ZERO, g];
  if (k.isZero() || L.t !== 'fn' || L.name !== 'ln') return null;
  const u = L.a.t === 'fn' && L.a.name === 'abs' ? L.a.a : L.a;
  return simplify(pow(u, nn(k)));
};
/** Where |u| starts out positive (or negative) it stays that way, so the bars can go. */
const noBars = (g: Node, x0: number): Node => (g.t === 'fn' ? (g.name === 'abs' ? (at(g.a, x0) >= 0 ? g.a : simplify(neg(g.a))) : { ...g, a: noBars(g.a, x0) }) : g.t === 'neg' ? { ...g, a: noBars(g.a, x0) } : g.t === 'bin' ? { ...g, a: noBars(g.a, x0), b: noBars(g.b, x0) } : g);
const timesC = (g: Node): Markup => { const pw = overLog(g); if (pw) { const s = show(pw); return pw.t === 'bin' && pw.op === '/' && exact(pw.a)?.isOne() ? `{C/${show(pw.b)}}` : `C${pw.t === 'bin' && (pw.op === '+' || pw.op === '-') ? `(${s})` : ` ${s}`}`; } const m = show(g); return m === '0' ? 'C' : `C e^{${m}}`; };

/** Puts y alone, for the shapes that allow it. G is ∫g dx; h is in y. */
function alone(h: Node, G: Node, x0: number | null, y0: number | null, X0: Node | null, Y0: Node | null): { kind: string; general: Markup; steps: [string, Markup, string?][]; y?: Node; C?: Val } | null {
  const hx = put(h, X, 'y');
  const p = polyOf(hx);
  const G0 = x0 !== null ? simplify(put(G, X0!)) : null;
  // h = a·y + b: the exponential family.
  if (p && p.length === 2) {
    const [b, a] = p;
    const shift = b.div(a);
    const pre = shift.isZero() ? '' : ` ${shift.isNegative() ? '+' : '-'} ${fmtR(shift.abs())}`;
    const up = simplify(mul(nn(a), G));
    const steps: [string, Markup, string?][] = [['Undo the log', `${shift.isZero() ? 'y' : `y ${shift.isNegative() ? '-' : '+'} ${fmtR(shift.abs())}`} = ${timesC(up)}`, 'e^(something + C) is a new constant times e^(something). It’s still called C, and it soaks up any ± too.']];
    if (!shift.isZero()) steps.push(['Get y alone', `y = ${timesC(up)}${pre}`]);
    const general = `y = ${timesC(up)}${pre}`;
    if (x0 === null) return { kind: 'exp', general, steps };
    const top = simplify(plus(Y0!, nn(shift)));
    const flat = overLog(up);
    const grow = flat ?? pow(E, up);
    const c = flat ? simplify(div(top, put(flat, X0!))) : simplify(div(top, pow(E, simplify(mul(nn(a), G0!)))));
    const C = val(at(c, 0));
    const shown = C.exact ? C.m : show(c).length < 14 ? show(c) : n(C.v);
    const y = simplify(sub(mul(c, grow), nn(shift)));
    return { kind: 'exp', general, steps, y, C: { m: shown, v: C.v, exact: C.exact || shown === show(c) } };
  }
  // h = k·yⁿ (n ≠ 1), roots included.
  const pw = powerOf(hx);
  if (pw) {
    const { k, e } = pw;
    if (e.isZero()) {
      const all = simplify(mul(nn(k), G));
      const general = `y = ${show(all)} + C`;
      if (x0 === null) return { kind: 'plain', general, steps: [] };
      const c = simplify(sub(Y0!, put(all, X0!)));
      return { kind: 'plain', general, steps: [], y: simplify(plus(all, c)), C: { m: show(c), v: at(c, 0), exact: true } };
    }
    // y^(1−n) = (1−n)(kG + C)
    const q = Rational.ONE.sub(e);
    const body = simplify(expand(mul(nn(q.mul(k)), G)));
    const inside = `${show(body) === '0' ? '' : `${show(body)} + `}C`;
    const even = q.isInteger() && q.n % 2n === 0n;
    const isRoot = q.equals(Rational.of(2));
    const flip = q.equals(Rational.of(-1));
    const general: Markup = isRoot ? `y = ±√{${inside}}` : flip ? `y = {1/${inside}}` : `y = ${even ? '±' : ''}(${inside})^{${fmtR(q.recip())}}`;
    const steps: [string, Markup, string?][] = [['Clear the number in front', `${flip ? '{1/y}' : `y^{${fmtR(q)}}`} = ${inside}`, 'A number times C is still just some constant, so it stays C.'], ['Get y alone', general]];
    if (x0 === null) return { kind: 'power', general, steps };
    if (y0 === 0 && q.isNegative()) return null;
    const c = simplify(sub(pow(Y0!, nn(q)), put(body, X0!)));
    const C = val(at(c, 0));
    const all = simplify(expand(plus(body, C.exact ? nodeOf(C.v) : c)));
    const y = isRoot ? (y0! < 0 ? neg(fn('sqrt', all)) : fn('sqrt', all)) : flip ? div(nn(1), all) : even && y0! < 0 ? neg(pow(all, nn(q.recip()))) : pow(all, nn(q.recip()));
    return { kind: 'power', general, steps, y: simplify(y), C };
  }
  // h = k·e^(my)
  const ex = expOf(hx);
  if (ex) {
    const { k, m } = ex;
    const body = simplify(expand(mul(nn(k.mul(m).neg()), G)));
    const inside = `${show(body) === '0' ? '' : `${show(body)} + `}C`;
    const f = m.neg().recip();
    const lead = f.equals(Rational.ONE) ? '' : f.equals(Rational.of(-1)) ? '-' : fmtR(f);
    const general: Markup = `y = ${lead}ln(${inside})`;
    const steps: [string, Markup, string?][] = [['Clear the number in front', `e^{${show(simplify(mul(nn(m.neg()), X))).replace(/x/g, 'y')}} = ${inside}`], ['Undo the e', general, 'ln undoes e.']];
    if (x0 === null) return { kind: 'e', general, steps };
    const c = simplify(sub(pow(E, simplify(mul(nn(m.neg()), Y0!))), put(body, X0!)));
    const all = simplify(plus(body, c));
    return { kind: 'e', general, steps, y: simplify(mul(nn(f), fn('ln', all))), C: { m: show(c), v: at(c, 0), exact: true } };
  }
  return null;
}
function powerOf(h: Node): { k: Rational; e: Rational } | null {
  const F = (v: number) => at(h, v);
  const [a, b] = [F(1), F(2)];
  if (!(Number.isFinite(a) && Number.isFinite(b)) || a === 0 || b / a <= 0) return null;
  const e = Math.log2(b / a);
  const [er, kr] = [Math.round(e * 12) / 12, Math.round(a * 5040) / 5040];
  if (Math.abs(er - e) > 1e-9 || Math.abs(kr - a) > 1e-9) return null;
  return [0.3, 1.7, 3.1].every((v) => Math.abs(F(v) - kr * v ** er) < 1e-9 * Math.max(1, Math.abs(F(v)))) ? { k: Rational.of(Math.round(a * 5040), 5040), e: Rational.of(Math.round(e * 12), 12) } : null;
}
function expOf(h: Node): { k: Rational; m: Rational } | null {
  const F = (v: number) => at(h, v);
  const [a, b] = [F(0), F(1)];
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === 0 || b / a <= 0) return null;
  const [m, k] = [Math.log(b / a), a];
  const [mr, kr] = [Math.round(m * 12) / 12, Math.round(k * 5040) / 5040];
  if (mr === 0 || Math.abs(mr - m) > 1e-9 || Math.abs(kr - k) > 1e-9) return null;
  return [0.4, -1.2, 1.7].every((v) => Math.abs(F(v) - kr * Math.exp(mr * v)) < 1e-9 * Math.max(1, Math.abs(F(v)))) ? { k: Rational.of(Math.round(k * 5040), 5040), m: Rational.of(Math.round(m * 12), 12) } : null;
}

function start(i: Inputs): { X0: Node; Y0: Node; x0: number; y0: number } | null {
  if (!has(i, 'x0') && !has(i, 'y0')) return null;
  const one = (key: string, what: string): Node => { const s = text(i, key, `Give ${what} too, or leave both empty.`); const v = read(s, key); if (uses(v) || !Number.isFinite(at(v, 0))) fail('This should be a number.', key); return simplify(v); };
  const [X0, Y0] = [one('x0', 'the x'), one('y0', 'the y')];
  return { X0, Y0, x0: at(X0, 0), y0: at(Y0, 0) };
}
const frame = (g: (x: number, y: number) => number, x0: number, y0: number): { x: [number, number]; y: [number, number] } => {
  const x: [number, number] = [x0 - 3, x0 + 3];
  const near = [...follow(g, x0, y0, x0 - 1.2, 60, Math.abs(y0) + 40), ...follow(g, x0, y0, x0 + 1.2, 60, Math.abs(y0) + 40)].map((p) => p[1]);
  const reach = Math.min(30, Math.max(3, 1.25 * Math.max(...near.map(Math.abs))));
  return { x, y: [-reach, reach] };
};

function separable(i: Inputs): KitOk {
  const f = readXY(text(i, 'f', 'Type the right side first, like 2xy.'), 'f');
  const s = separate(f);
  if (!s) return fail('The x’s and y’s don’t come apart by multiplying, so this one isn’t separable. The slope field tab can still draw it.', 'f');
  const { g, h } = s;
  const st = start(i);
  const { steps, add } = stepList();
  const hx = put(h, X, 'y');
  if (st) { const slope = at(hx, st.y0); if (!Number.isFinite(slope)) fail('The equation isn’t defined at that y.', 'y0'); if (Math.abs(slope) < 1e-12 && uses(h, 'y')) {
    // Starting exactly on a level where the slope is always 0.
    add('Look at the starting height', `y = ${show(st.Y0)}  →  {dy/dx} = 0`, 'The slope is 0 there no matter what x is, so it never leaves.', 'a');
    return { ok: true, answer: `y = ${show(st.Y0)}`, answerPlain: `y = ${plainOf(show(st.Y0))}`, answerSize: 'lg', steps, label: `dy/dx = ${plainOf(show(f))}`, caption: 'It starts at a height where the slope is always 0, so it stays there.', details: [], figure: <Field key={show(f)} f={f} {...frame(quick(f), st.x0, st.y0)} start={[st.x0, st.y0]} />, asks: [askNum({ id: 'a', teach: 'Before doing anything clever, put the starting y into the equation.', prompt: 'What’s dy/dx there?', answer: 0, why: 'That factor is 0.', after: '{dy/dx} = 0' })], guide: GUIDE };
  } }
  const flipped = simplify(div(nn(1), hx));
  const [L, G] = [integrate(flipped), integrate(g)];
  if (!G) return fail('It’s separable, but UJI can’t find the antiderivative of the x side.', 'f');
  if (!L) return fail('It’s separable, but UJI can’t find the antiderivative of the y side.', 'f');
  const left = put(L.F, Y);
  const mk = (m: Node) => show(put(m, Y));
  const inv = mk(flipped);
  add('Separate them', `${inv === '1' ? '' : `${inv.startsWith('{') || !/[+ -]/.test(inv) ? inv : `(${inv})`} `}dy = ${wrap(g) === '1' ? '' : `${wrap(g)} `}dx`, 'All the y’s on one side with dy, all the x’s on the other with dx.', 'sep');
  add('Integrate both sides', `${show(left)} = ${show(G.F)} + C`, 'One + C is enough. Put it on the x side.', 'int');
  const a = alone(h, st ? noBars(G.F, st.x0) : G.F, st?.x0 ?? null, st?.y0 ?? null, st?.X0 ?? null, st?.Y0 ?? null);
  let answer: Markup;
  let C: Val | undefined;
  let yOf: Node | undefined;
  const asks: KitOk['asks'] = [
    askPick({ id: 'sep', teach: 'Get every y (and dy) on one side, and every x (and dx) on the other. You can only do it by **multiplying or dividing**.', prompt: 'What goes with dy?', context: `{dy/dx} = ${show(f)}`, options: [...new Set([plainOf(inv), plainOf(show(h)), plainOf(show(g))])], why: 'Divide both sides by the y part.', after: `${inv === '1' ? '' : `${inv} `}dy = ${wrap(g)} dx` }),
    askPick({ id: 'int', teach: 'Now integrate each side with its own letter.', prompt: 'What does the y side become?', options: [...new Set([plainOf(show(left)), plainOf(inv), 'y'])], why: 'That’s the antiderivative.', after: `${show(left)} = ${show(G.F)} + C` }),
  ];
  const slip = 'Put the starting point in as soon as you can.';
  if (a) {
    a.steps.forEach(([t, m, w]) => add(t, m, w, 'alone'));
    answer = a.general;
    if (st && a.C && a.y) {
      C = a.C;
      yOf = a.y;
      add('Use the starting point', `x = ${show(st.X0)},  y = ${show(st.Y0)}  →  C ${C.exact ? '=' : '≈'} ${C.m}`, slip, 'C');
      answer = `y = ${show(a.y)}`;
      add('So', answer);
      asks.push(askNum({ id: 'C', teach: 'The starting point picks out one curve from the whole family.', prompt: 'What’s C?', context: a.general, answer: C.v, why: 'Put x and y in, then solve for C.', after: `C ${C.exact ? '=' : '≈'} ${C.m}` }));
    } else if (st) return fail('No solution of this kind goes through that point.', 'y0');
  } else {
    answer = `${show(left)} = ${show(G.F)} + C`;
    if (st) {
      const c = at(L.F, st.y0) - at(G.F, st.x0);
      if (!Number.isFinite(c)) fail('The solution isn’t defined at that point.', 'y0');
      C = val(c);
      add('Use the starting point', `C ${eqv(C)}`, slip, 'C');
      answer = `${show(left)} = ${show(G.F)}${C.v === 0 ? '' : ` ${C.v < 0 ? '-' : '+'} ${val(Math.abs(C.v)).m}`}`;
      add('So', answer, 'y doesn’t come out neatly on its own here, and that’s fine.');
    } else add('Leave it like that', answer, 'y doesn’t come out neatly on its own here, and that’s fine.');
  }
  const q = quick(f);
  const v = st ? frame(q, st.x0, st.y0) : { x: [-3, 3] as [number, number], y: [-3, 3] as [number, number] };
  const sample = st ?? { x0: 0.5, y0: 1 };
  return {
    ok: true, answer, answerPlain: plainOf(answer), answerSize: 'lg', steps, label: `dy/dx = ${plainOf(show(f))}`, caption: st ? undefined : 'That’s the whole family. Add a starting point to pick one.', details: [],
    figure: <Field key={show(f) + sample.x0 + sample.y0} f={f} {...v} start={[sample.x0, sample.y0]} />, graph: yOf ? { text: `y = ${graphText(yOf)}` } : undefined, asks, guide: GUIDE,
  };
}
const GUIDE: KitOk['guide'] = { goal: 'Find y when all you know is its slope.', idea: 'The equation tells you the slope at every point. If the x’s and y’s come apart by multiplying, you can put each on its own side and **integrate both**.', plan: ['y’s with dy, x’s with dx.', 'Integrate both sides, with one + C.', 'Get y alone.', 'Use the starting point to find C.'], watch: ['The + C goes on **before** you get y alone. It ends up inside.', 'You can’t separate by adding or subtracting.'], check: 'Differentiate your answer. It should match the equation.' };

// ─── Slope field ───────────────────────────────────────────────────────

function slopes(i: Inputs): KitOk {
  const f = readXY(text(i, 'f', 'Type the right side first, like x − y.'), 'f');
  const x0 = has(i, 'x0') ? num(i, 'x0', 'the x') : 0;
  const y0 = has(i, 'y0') ? num(i, 'y0', 'the y') : 1;
  const m = val(at2(f, x0, y0));
  if (!Number.isFinite(m.v)) fail('The slope isn’t defined at that point. Pick another one.', 'x0');
  const { steps, add } = stepList();
  const rows = [[x0, y0], [x0 + 1, y0], [x0, y0 + 1], [x0 + 1, y0 + 1], [x0 - 1, y0]].map(([a, b]) => ({ a, b, m: at2(f, a, b) }));
  add('The equation gives a slope at every point', `{dy/dx} = ${show(f)}`, 'Put in a point, get out how steep the solution is there.', 'one');
  add(`At (${np(x0)}, ${np(y0)})`, `{dy/dx} ${eqv(m)}`, m.v === 0 ? 'Flat, so draw a level mark.' : m.v > 0 ? 'Draw a short mark going up to the right.' : 'Draw a short mark going down to the right.', 'one');
  add('Do the same all over the grid', rows.slice(1).map((r) => `(${n(r.a)}, ${n(r.b)}) → ${n(r.m)}`).join(',   '), undefined, 'grid');
  const onlyX = !uses(f, 'y');
  const onlyY = !uses(f);
  add('Follow the marks', onlyX ? '"same slope all the way up each column"' : onlyY ? '"same slope all the way along each row"' : '"solutions run along the marks"', onlyX ? 'There’s no y in it, so height doesn’t matter.' : onlyY ? 'There’s no x in it, so moving sideways doesn’t matter.' : 'A solution is a curve that agrees with every mark it touches.', 'look');
  const v = frame(quick(f), x0, y0);
  return {
    ok: true, answer: `{dy/dx} ${eqv(m)} "at" (${n(x0)}, ${n(y0)})`, answerPlain: `slope ${plainOf(eqv(m))} at (${np(x0)}, ${np(y0)})`, answerSize: 'lg', steps, label: `Slope field of ${plainOf(show(f))}`, caption: onlyX ? 'The slope only depends on x.' : onlyY ? 'The slope only depends on y.' : undefined, details: [],
    figure: <Stack><Field key={show(f) + x0 + y0} f={f} {...v} start={[x0, y0]} /><MathGrid label="Some slopes" top={['x', 'y', '{dy/dx}']} cells={rows.map((r) => [n(r.a), n(r.b), n(r.m)])} /></Stack>,
    asks: [
      askNum({ id: 'one', teach: 'A slope field is a map of slopes. To draw one mark, put its x and y into the equation.', prompt: `What’s the slope at (${np(x0)}, ${np(y0)})?`, context: `{dy/dx} = ${show(f)}`, answer: m.v, why: 'Put in both numbers.', after: `{dy/dx} ${eqv(m)}` }),
      askNum({ id: 'grid', teach: 'One mark isn’t a picture yet. Do some neighbors.', prompt: `And at (${np(rows[3].a)}, ${np(rows[3].b)})?`, context: `{dy/dx} = ${show(f)}`, answer: Number.isFinite(rows[3].m) ? rows[3].m : m.v, why: 'Same thing, new numbers.', after: `{dy/dx} ${eqn(rows[3].m)}` }),
      askPick({ id: 'look', teach: 'You can often match a field to its equation just by looking. If there’s **no y** in it, every column looks the same. If there’s **no x**, every row does.', prompt: 'What do you expect here?', options: onlyX ? ['every column is all the same', 'every row is all the same', 'neither'] : onlyY ? ['every row is all the same', 'every column is all the same', 'neither'] : ['neither', 'every column is all the same', 'every row is all the same'], why: onlyX ? 'There’s no y in it.' : onlyY ? 'There’s no x in it.' : 'Both letters are in it.', after: `{dy/dx} = ${show(f)}` }),
    ],
    guide: { goal: 'See every solution at once, without solving anything.', idea: 'Think of the marks as little signs saying **“go this way”**. Drop in anywhere, follow the signs, and you’ve drawn a solution.', plan: ['Put a point into the equation.', 'Draw a short mark with that slope.', 'Repeat over the grid.', 'Follow the marks.'], watch: ['A solution never crosses the marks: it runs along them.'], check: 'Look for where the slope is 0. Those marks should be flat.' },
  };
}

// ─── Euler ─────────────────────────────────────────────────────────────

function euler(i: Inputs): KitOk {
  const f = readXY(text(i, 'f', 'Type the right side first, like x + y.'), 'f');
  const [x0, y0] = [num(i, 'x0', 'the starting x'), num(i, 'y0', 'the starting y')];
  const h = num(i, 'h', 'the step size');
  if (h === 0) fail('A step of 0 goes nowhere.', 'h');
  const end = num(i, 'X', 'the x to reach');
  const k = (end - x0) / h;
  if (k <= 0) fail('Those steps go the wrong way. Check the step size and the end.', 'h');
  if (Math.abs(k - Math.round(k)) > 1e-6) fail('A whole number of steps has to land exactly on that x.', 'h');
  const N = Math.round(k);
  if (N < 1) fail('That step goes right past the end. Use a smaller one.', 'h');
  if (N > 100) fail('That’s more than 100 steps. Use a bigger step.', 'h');
  const rows: { x: number; y: number; m: number }[] = [];
  let y = y0;
  for (let j = 0; j <= N; j++) { const x = x0 + j * h; const m = at2(f, x, y); rows.push({ x: Number(x.toFixed(10)), y, m }); if (!Number.isFinite(m) && j < N) fail('It runs into a place where the slope isn’t defined.', 'f'); y += h * m; }
  const got = rows[N].y;
  const q = quick(f);
  const true0 = follow(q, x0, y0, end, 2000);
  const real = true0.length === 2001 ? true0[2000][1] : NaN;
  const { steps, add } = stepList();
  add('One step', 'y_{new} = y + h · {dy/dx}', 'Walk along the tangent line for a little way, then look at the slope again.', 'rule');
  rows.slice(0, Math.min(N, 6)).forEach((r, j) => add(`Step ${j + 1}, from x = ${np(r.x)}`, `${n(r.y, 6)} + ${pn(h)}(${n(r.m, 6)}) ${eqn(rows[j + 1].y)}`, j === 0 ? `The slope at (${np(r.x)}, ${np(r.y)}) is ${np(r.m)}.` : undefined, j === 0 ? 'first' : 'last'));
  if (N > 6) add('Keep going', `"after" ${N} "steps":  y(${n(end)}) ≈ ${n(got)}`, undefined, 'last');
  const answer = `y(${n(end)}) ≈ ${n(got)}`;
  const [lo, hi] = [Math.min(x0, end), Math.max(x0, end)];
  const ys = [...rows.map((r) => r.y), ...(Number.isFinite(real) ? true0.map((p) => p[1]) : [])];
  const pad = (hi - lo) * 0.12;
  const yp = Math.max(0.5, (Math.max(...ys) - Math.min(...ys)) * 0.15);
  return {
    ok: true, answer, answerPlain: plainOf(answer), answerSize: 'xl', steps, label: `Euler’s method for dy/dx = ${plainOf(show(f))}`, caption: Number.isFinite(real) ? `The real value is about ${short(real)}. Smaller steps get closer.` : undefined,
    details: Number.isFinite(real) ? [{ label: 'Real value', value: n(real) }, { label: 'Off by', value: n(Math.abs(real - got), 3) }] : [],
    things: [
      { kind: 'shape', shape: 'segment', key: 'steps', label: 'Euler’s steps', stretch: true, at: rows.map((r) => [r.x, r.y]), names: rows.map((_, j) => (j === 0 ? 'Start' : j === N ? 'End' : '')) },
      ...(Number.isFinite(real) ? [{ kind: 'shape' as const, shape: 'segment' as const, key: 'real', label: 'The real curve', stretch: true, before: true, at: true0.filter((_, j) => j % 50 === 0) }] : []),
    ],
    figure: <Stack><Walk key={show(f) + x0 + y0 + h + end} f={f} x0={x0} y0={y0} end={end} n0={N} real={Number.isFinite(real) ? true0.filter((_, j) => j % 10 === 0) : []} x={[lo - pad, hi + pad]} y={[Math.min(...ys) - yp, Math.max(...ys) + yp]} /><MathGrid label="Every step" top={['x', 'y', '{dy/dx}']} cells={(N <= 10 ? rows : [...rows.slice(0, 5), ...rows.slice(-3)]).map((r) => [n(r.x), n(r.y), n(r.m)])} /></Stack>,
    asks: [
      askPick({ id: 'rule', teach: 'You know where you are, and which way is downhill or uphill from there. So take a small straight step that way, then **look again**.', prompt: 'If you step h to the right, how much does y change?', options: ['h × the slope', 'the slope', 'h ÷ the slope'], why: 'Slope is rise over run, so rise = slope × run.', after: 'y_{new} = y + h · {dy/dx}' }),
      askNum({ id: 'first', teach: 'First step: find the slope at the start.', prompt: `What’s y after one step?`, context: `{dy/dx} = ${show(f)} "at" (${n(x0)}, ${n(y0)}),   h = ${n(h)}`, answer: rows[1].y, slip: [[rows[0].m, 'That’s the slope. Multiply by h and add it to y.']], why: `${np(y0)} + ${np(h)} × ${np(rows[0].m)}`, after: `y(${n(rows[1].x)}) ≈ ${n(rows[1].y)}` }),
      ...(N > 1 ? [askNum({ id: 'last', teach: 'Now do it again from the new point, with a **new slope**, until you get to the end.', prompt: `What’s your estimate at x = ${np(end)}?`, answer: got, slip: [[y0 + (end - x0) * rows[0].m, 'That used the first slope the whole way. Work out a new slope at every step.']], why: 'Same step, over and over.', after: answer })] : []),
    ],
    guide: { goal: `Estimate y at x = ${np(end)} without solving the equation.`, idea: 'It’s like walking in fog: you can only see the slope under your feet. Take a step, check the slope again, take another.', plan: ['Slope where you are.', 'y + h × slope.', 'Move x along by h.', 'Repeat.'], watch: ['Use the **new** x and y for each slope.', 'It’s an estimate: a bend in the curve makes it drift off.'], check: 'If the curve bends up, Euler comes out too low. If it bends down, too high.' },
  };
}
function Walk({ f, x0, y0, end, n0, real, x, y }: { f: Node; x0: number; y0: number; end: number; n0: number; real: [number, number][]; x: [number, number]; y: [number, number] }) {
  const [k, set] = useState(n0);
  const g = useMemo(() => quick(f), [f]);
  const pts: [number, number][] = [[x0, y0]];
  const h = (end - x0) / k;
  for (let j = 0; j < k; j++) { const [a, b] = pts[j]; pts.push([a + h, b + h * g(a, b)]); }
  return (
    <div className="kit-live">
      <Plot label="Euler’s steps against the real curve" x={x} y={y} paths={[{ pts: real }, { pts, tone: 'coral' }]} points={k <= 14 ? pts.map(([a, b]) => ({ x: a, y: b, tone: 'coral' as const })) : []} />
      <Wave label="Steps" value={k} min={1} max={Math.max(40, n0)} onChange={set} format={String} tone="coral" />
      <p className="kit-note">{`${k} ${k === 1 ? 'step' : 'steps'} of ${short(Math.abs(h))} gets ${short(pts[k][1])}.`}</p>
    </div>
  );
}

// ─── Cooling ───────────────────────────────────────────────────────────

function cooling(i: Inputs): KitOk {
  const M = num(i, 'M', 'the room’s temperature');
  const T0 = num(i, 'T0', 'the starting temperature');
  const t1 = num(i, 't1', 'when it was measured', { above: 0 });
  const T1 = num(i, 'T1', 'the measured temperature');
  if (T0 === M) fail('It starts at room temperature, so nothing happens.', 'T0');
  const ratio = (T1 - M) / (T0 - M);
  if (ratio <= 0) fail('It can get close to the room’s temperature, but it can’t reach it or go past.', 'T1');
  if (ratio >= 1) fail('That’s farther from the room’s temperature than it started. Check the numbers.', 'T1');
  const k = Math.log(ratio) / t1;
  const byTime = has(i, 't');
  const byTemp = has(i, 'T');
  if (byTime && byTemp) fail('Fill in just one: a time, or a temperature.', 'T');
  if (!byTime && !byTemp) fail('Give a time to find the temperature, or a temperature to find the time.', 't');
  const f = (t: number) => M + (T0 - M) * Math.exp(k * t);
  let answer: Markup;
  let [at0, atV] = [0, 0];
  const D0 = T0 - M;
  const { steps, add } = stepList();
  add('The equation', `{dT/dt} = k(T - ${n(M)})`, 'The bigger the difference from the room, the faster it changes.', 'eq');
  add('Separate and integrate', `T = ${n(M)} + C e^{kt}`, 'The difference from the room shrinks like exponential decay.', 'eq');
  add('The start gives C', `C = ${n(T0)} - ${pn(M)} = ${n(D0)}`, undefined, 'C');
  add('The measurement gives k', `${n(T1)} = ${n(M)} + ${pn(D0)}e^{${n(t1)}k}  →  k = {ln(${n(ratio)})/${n(t1)}} ≈ ${n(k)}`, 'k is negative, because the difference is shrinking.', 'k');
  if (byTime) {
    at0 = num(i, 't', 'the time', { min: 0 });
    atV = f(at0);
    add(`At t = ${np(at0)}`, `T = ${n(M)} + ${pn(D0)}e^{${n(k * at0)}} ${eqn(atV)}`, undefined, 'ans');
    answer = `T ${eqn(atV)}`;
  } else {
    atV = num(i, 'T', 'the temperature to reach');
    const q = (atV - M) / D0;
    if (q <= 0) fail('It never gets there: it only creeps towards the room’s temperature.', 'T');
    if (q > 1) fail('It was never that far from the room’s temperature.', 'T');
    at0 = Math.log(q) / k;
    add(`When is it ${np(atV)}?`, `${n(atV)} = ${n(M)} + ${pn(D0)}e^{kt}  →  t = {ln(${n(q)})/${n(k)}} ${eqn(at0)}`, undefined, 'ans');
    answer = `t ${eqn(at0)}`;
  }
  return {
    ok: true, answer, answerPlain: plainOf(answer), answerSize: 'xl', steps, label: `${D0 > 0 ? 'Cooling' : 'Warming'} from ${np(T0)} in a room at ${np(M)}`, caption: `It ${D0 > 0 ? 'cools' : 'warms'} fast at first, then slower and slower.`, details: [{ label: 'k', value: n(k) }, { label: 'The formula', value: `T = ${n(M)} ${D0 < 0 ? '-' : '+'} ${n(Math.abs(D0))}e^{${n(k)}t}` }],
    figure: <Plot label="Temperature over time" x={[0, Math.max(at0, t1) * 1.5]} y={[Math.min(M, T0) - Math.abs(D0) * 0.1, Math.max(M, T0) + Math.abs(D0) * 0.1]} curves={[{ f, from: 0 }]} hlines={[{ y: M, label: 'room', tone: 'ink' }]} points={[{ x: t1, y: T1, label: np(T1) }, { x: at0, y: atV, tone: 'coral', label: byTime ? short(atV) : `t = ${short(at0)}` }]} xName="time" yName="T" />,
    graph: { text: `y = ${M} + ${D0}*e^(${k}x)` },
    asks: [
      askPick({ id: 'eq', teach: 'A hot drink cools **fast at first**, then slowly. What matters is how far it is from the room’s temperature.', prompt: 'So the rate of change goes with…', options: ['T − the room’s temperature', 'T', 'the time'], why: 'No difference, no change.', after: `T = ${n(M)} + C e^{kt}` }),
      askNum({ id: 'C', teach: 'At t = 0, e⁰ is 1.', prompt: 'What’s C?', context: `${n(T0)} = ${n(M)} + C`, answer: D0, why: 'Start minus room.', after: `C = ${n(D0)}` }),
      askNum({ id: 'k', teach: 'Now use the other measurement. Get e to the something alone, then take ln.', prompt: 'What’s k?', context: `e^{${n(t1)}k} = {${n(T1 - M)}/${n(D0)}}`, answer: k, why: 'ln of the right side, divided by the time.', after: `k ≈ ${n(k)}` }),
      askNum({ id: 'ans', teach: 'Now the formula has only one thing missing.', prompt: byTime ? `What’s the temperature at t = ${np(at0)}?` : `When does it reach ${np(atV)}?`, answer: byTime ? atV : at0, why: byTime ? 'Put the time in.' : 'Take ln again, and divide by k.', after: answer }),
    ],
    guide: { goal: byTime ? 'Find how hot it is later.' : 'Find when it gets to that temperature.', idea: 'It isn’t the temperature that decays. It’s the **difference** from the room.', plan: ['C from the start.', 'k from the measurement.', 'Then answer the question.'], watch: ['Take the room’s temperature away **first**.', 'Keep all the decimals of k until the end.'], check: 'It should never go past the room’s temperature.' },
  };
}

// ─── Logistic ──────────────────────────────────────────────────────────

function logistic(i: Inputs): KitOk {
  const k = num(i, 'k', 'k', { above: 0 });
  const L = num(i, 'L', 'the limit', { above: 0 });
  const P0 = num(i, 'P0', 'the starting amount', { above: 0 });
  if (P0 === L) fail('It starts right at the limit, so it stays there.', 'P0');
  const A = (L - P0) / P0;
  const f = (t: number) => L / (1 + A * Math.exp(-k * t));
  const byTime = has(i, 't');
  const mid = P0 < L / 2 ? Math.log(A) / k : null;
  const { steps, add } = stepList();
  add('Read off k and L', `{dP/dt} = ${n(k)}P(1 - {P/${n(L)}})  →  k = ${n(k)},  L = ${n(L)}`, 'It’s 0 when P = L, so that’s where it levels off.', 'L');
  add('The solution', 'P = {L/1 + A e^{-kt}}', 'From separating it, with partial fractions.', 'A');
  const Av = val(A);
  add('The start gives A', `A = {L - P_0/P_0} = {${n(L)} - ${n(P0)}/${n(P0)}} ${eqv(Av)}`, undefined, 'A');
  const formula: Markup = `P = {${n(L)}/1 ${A < 0 ? '-' : '+'} ${n(Math.abs(A))}e^{-${n(k)}t}}`;
  add('So', formula);
  add('Fastest growth', `P = {L/2} = ${n(L / 2)}${mid !== null ? `  "at"  t = {ln A/k} ≈ ${n(mid)}` : ''}`, mid !== null ? 'Halfway to the limit is where it’s steepest.' : P0 > L ? 'It starts above the limit, so it only ever falls.' : 'It’s already past halfway, so it’s fastest at the very start.', 'mid');
  let answer = formula;
  let t = 0;
  if (byTime) { t = num(i, 't', 'the time', { min: 0 }); add(`At t = ${np(t)}`, `P ${eqn(f(t))}`, undefined, 'ans'); answer = `P(${n(t)}) ${eqn(f(t))}`; }
  const span = Math.max(t * 1.2, (mid ?? 0) * 2.1, 6 / k);
  return {
    ok: true, answer, answerPlain: plainOf(answer), answerSize: 'lg', steps, label: `Logistic growth up to ${np(L)}`, caption: `It levels off at ${np(L)}.`, details: [...(byTime ? [{ label: 'The formula', value: formula }] : []), { label: 'Fastest when', value: mid !== null ? `P = ${n(L / 2)}, t ≈ ${n(mid)}` : '"right at the start"' }, { label: 'Fastest rate', value: n(mid !== null ? (k * L) / 4 : k * P0 * (1 - P0 / L)) }],
    figure: <Plot label="Growth that levels off" x={[0, span]} y={[0, Math.max(L, P0) * 1.15]} curves={[{ f, from: 0 }]} hlines={[{ y: L, label: 'limit', tone: 'coral' }]} points={[...(mid !== null ? [{ x: mid, y: L / 2, label: 'fastest', tone: 'green' as const }] : []), ...(byTime ? [{ x: t, y: f(t), label: short(f(t)), tone: 'coral' as const }] : [])]} xName="t" yName="P" />,
    graph: { text: `y = ${L}/(1 + ${A}*e^(-${k}x))` },
    asks: [
      askNum({ id: 'L', teach: 'Growth stops when dP/dt is 0. That happens when the bracket is 0.', prompt: 'What does P level off at?', context: `{dP/dt} = ${n(k)}P(1 - {P/${n(L)}})`, answer: L, why: '1 − P/L is 0 when P = L.', after: `L = ${n(L)}` }),
      askNum({ id: 'A', teach: 'The solution is L over 1 + A e^(−kt). At t = 0 that’s L ÷ (1 + A).', prompt: `P starts at ${np(P0)}. What’s A?`, answer: A, why: '(L − P₀) ÷ P₀', after: `A ${eqv(Av)}` }),
      askNum({ id: 'mid', teach: 'Few of them: slow. Nearly full: slow again. It’s fastest exactly **halfway to the limit**.', prompt: 'At what P could it grow the fastest?', answer: L / 2, why: 'Half the limit.', after: `P = ${n(L / 2)}` }),
      ...(byTime ? [askNum({ id: 'ans', teach: 'Put the time in.', prompt: `What’s P at t = ${np(t)}?`, context: formula, answer: f(t), why: 'Work out the bottom first.', after: answer })] : []),
    ],
    guide: { goal: 'Describe growth that runs into a limit.', idea: 'At first there’s plenty of room, so it grows like an exponential. As it nears **L**, it runs out of room and slows down.', plan: ['Read off k and L.', 'A = (L − P₀) ÷ P₀.', 'Fastest at L ÷ 2.'], watch: ['If it’s written as kP(L − P), take the L out first: the k here is that k times L.'], check: 'For big t it should be close to L.' },
  };
}

const F: KitField = { kind: 'expr', key: 'f', label: 'dy/dx =', placeholder: '2x y', reads: (v) => { try { return show(readXY(v, 'f')); } catch { return null; } } };
const at0 = (optional: boolean): KitField[] => [{ kind: 'num', key: 'x0', label: optional ? 'Starts at x =' : 'Start x', optional }, { kind: 'num', key: 'y0', label: optional ? 'where y =' : 'Start y', optional }];
const kit: KitDef = {
  modes: [
    { id: 'sep', label: 'Separable', title: 'Solve it by separating', solve: separable, fields: [F, ...at0(true)], examples: [{ f: '2x y', x0: '0', y0: '3' }, { f: 'x/y', x0: '0', y0: '2' }, { f: 'y^2', x0: '0', y0: '1' }, { f: '0.5(y - 4)', x0: '0', y0: '10' }, { f: 'x + x y' }], make: (r) => pick(r, [() => ({ f: `${int(r, 2, 6)}x y`, x0: '0', y0: String(int(r, 1, 6)) }), () => ({ f: `${int(r, 1, 4)}x/y`, x0: '0', y0: String(int(r, 1, 5)) }), () => ({ f: `${int(r, 2, 5)}y`, x0: '0', y0: String(int(r, 1, 9)) }), () => ({ f: 'x y^2', x0: '0', y0: String(int(r, 1, 4)) }), () => ({ f: `y - ${int(r, 1, 6)}`, x0: '0', y0: String(int(r, 7, 12)) })])() },
    { id: 'field', label: 'Slope field', title: 'Every solution at once', solve: slopes, fields: [F, ...at0(true)], examples: [{ f: 'x - y', x0: '0', y0: '1' }, { f: 'x', x0: '1', y0: '0' }, { f: 'y(2 - y)', x0: '0', y0: '0.5' }, { f: '-x/y', x0: '0', y0: '2' }], make: (r) => ({ f: pick(r, ['x - y', 'x + y', 'x y', 'y - 1', 'x^2 - y', 'x/2', '1 - y^2']), x0: String(int(r, -2, 2)), y0: String(int(r, 1, 2)) }) },
    { id: 'euler', label: 'Euler', title: 'Euler’s method, step by step', solve: euler, fields: [F, ...at0(false), { kind: 'num', key: 'h', label: 'Step size h' }, { kind: 'num', key: 'X', label: 'Find y at x =' }], examples: [{ f: 'x + y', x0: '0', y0: '1', h: '0.5', X: '2' }, { f: 'y', x0: '0', y0: '1', h: '0.25', X: '1' }, { f: 'x - 2y', x0: '1', y0: '3', h: '0.1', X: '1.5' }], make: (r) => { const h = pick(r, [0.1, 0.2, 0.5]); const [x0, k] = [int(r, 0, 1), int(r, 2, 4)]; return { f: pick(r, ['x + y', '2x - y', 'x y', 'y - x', 'x + 2y']), x0: String(x0), y0: String(int(r, 1, 4)), h: String(h), X: String(Number((x0 + h * k).toFixed(4))) }; } },
    { id: 'cool', label: 'Cooling', title: 'Newton’s law of cooling', solve: cooling, fields: [{ kind: 'num', key: 'T0', label: 'Starts at' }, { kind: 'num', key: 'M', label: 'Room is' }, { kind: 'num', key: 't1', label: 'After a time of' }, { kind: 'num', key: 'T1', label: 'it’s at' }, { kind: 'num', key: 't', label: 'Find it at time', optional: true }, { kind: 'num', key: 'T', label: 'or when it reaches', optional: true }], examples: [{ T0: '90', M: '20', t1: '5', T1: '70', t: '15' }, { T0: '200', M: '70', t1: '10', T1: '150', T: '100' }, { T0: '4', M: '22', t1: '10', T1: '10', t: '30' }], make: (r) => { const M = int(r, 18, 24); const T0 = int(r, 75, 98); return { T0: String(T0), M: String(M), t1: String(int(r, 4, 10)), T1: String(T0 - int(r, 12, 30)), t: String(int(r, 12, 40)) }; } },
    { id: 'logistic', label: 'Logistic', title: 'Growth that levels off', solve: logistic, fields: [{ kind: 'num', key: 'k', label: 'k in kP(1 − P/L)' }, { kind: 'num', key: 'L', label: 'Limit L' }, { kind: 'num', key: 'P0', label: 'Starts at P =' }, { kind: 'num', key: 't', label: 'At time t', optional: true }], examples: [{ k: '0.4', L: '500', P0: '20', t: '10' }, { k: '0.06', L: '1200', P0: '100' }, { k: '1.2', L: '80', P0: '100', t: '1' }], make: (r) => ({ k: String(int(r, 2, 9) / 10), L: String(100 * int(r, 2, 20)), P0: String(10 * int(r, 1, 9)), t: String(int(r, 3, 15)) }) },
  ],
  khan: [khan('unit', 'AP Calculus AB', 'https://www.khanacademy.org/math/ap-calculus-ab')],
};
export default kit;
