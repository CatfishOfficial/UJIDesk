import { fmtR, type Markup } from '../../math/markup';
import { Rational } from '../../math/rational';
import { fmtSurd, sqrtRational, surdValue } from '../../math/surd';
import { askNum, askPick, choiceOf, eqn, fail, has, int, khan, n, np, num, pick, rat, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot } from '../figures';
import { DEG, R, circleText, neatR, nums, piM, plain, ptM, readPt, type Pt } from './geo';
import { polyOfTwo } from './twoVar';

/** Circles: arcs and sectors, angles, chords, and the equation of a circle. */

type Choice = Extract<KitField, { kind: 'choice' }>;
const on = (deg: number, r = 1): [number, number] => [r * Math.cos(deg / DEG), r * Math.sin(deg / DEG)];

/** A circle in a 240×200 box; everything is given in circle units (radius 1, y up). */
function Pic({ label, children, r = 78, cx = 120 }: { label: string; r?: number; cx?: number; children: (p: (x: number, y: number) => string, T: (x: number, y: number, t: string, o?: { found?: boolean; anchor?: 'start' | 'middle' | 'end' }) => JSX.Element) => React.ReactNode }) {
  const p = (x: number, y: number) => `${(cx + x * r).toFixed(1)},${(100 - y * r).toFixed(1)}`;
  const T = (x: number, y: number, t: string, o: { found?: boolean; anchor?: 'start' | 'middle' | 'end' } = {}) => {
    const [a, b] = p(x, y).split(',').map(Number);
    return <text key={`${t}${x}${y}`} x={a} y={b + 4} textAnchor={o.anchor ?? 'middle'} className={`fig-label kit-point-label ${o.found ? 'is-found' : ''}`}>{t}</text>;
  };
  return (
    <svg className="fig kit-circle" viewBox="0 0 240 200" role="img" aria-label={label}>
      <circle cx={cx} cy={100} r={r} className="kit-ring" />
      {children(p, T)}
    </svg>
  );
}
const arcPath = (p: (x: number, y: number) => string, r: number, from: number, to: number, px: number) => `M${p(...on(from, r))} A${px * r},${px * r} 0 ${to - from > 180 ? 1 : 0} 0 ${p(...on(to, r))}`;

// ─── Arcs and sectors ──────────────────────────────────────────────────

const FIND: Choice = { kind: 'choice', key: 'c_find', label: 'Find', options: [{ id: 'arc', label: 'Arc & sector', title: 'From the radius and angle' }, { id: 'angle', label: 'Angle', title: 'From the radius and arc length' }, { id: 'radius', label: 'Radius', title: 'From the angle and arc length' }, { id: 'area', label: 'Whole circle', title: 'Circumference and area' }] };
function Sector({ deg, r, arc, found }: { deg: number; r: string; arc: string; found: string }) {
  const t = Math.min(deg, 359.9);
  return (
    <Pic label={`A sector of ${np(deg)}°`}>
      {(p, T) => (
        <>
          <path d={`M${p(0, 0)} L${p(1, 0)} A78,78 0 ${t > 180 ? 1 : 0} 0 ${p(...on(t))} Z`} className="kit-area" data-tone="accent" />
          <path d={arcPath(p, 1, 0, t, 78)} className="kit-curve" data-tone="accent" style={{ strokeWidth: 4 }} />
          <path d={`M${p(1, 0)} L${p(0, 0)} L${p(...on(t))}`} className="fig-line" fill="none" />
          {deg < 360 && <path d={arcPath(p, 0.22, 0, t, 78)} className="fig-arc" />}
          {deg < 360 && T(...on(t / 2, deg < 40 ? 0.6 : 0.42), `${np(deg)}°`, { found: found === 'angle' })}
          {T(0.55, -0.12, r, { found: found === 'radius' })}
          {T(...on(t / 2, 1.2), arc, { found: found === 'arc' || found === 'area', anchor: Math.cos(t / 2 / DEG) > 0.3 ? 'start' : Math.cos(t / 2 / DEG) < -0.3 ? 'end' : 'middle' })}
        </>
      )}
    </Pic>
  );
}

/** "2 rad" as 2. Anything with a π in it, or no "rad", is null: those turn into degrees exactly. */
const radOf = (t: string | undefined): Rational | null => { const m = /^\s*([\d./]+)\s*rad(?:ian)?s?\.?\s*$/i.exec(t ?? ''); if (!m) return null; try { return Rational.parse(m[1]); } catch { return null; } };
/** π/3 → 60, and 60° → 60. */
function toDegrees(t: string): string {
  const m = /^\s*(\d*(?:\.\d+)?)\s*\*?\s*(?:π|pi)\s*(?:\/\s*(\d+(?:\.\d+)?))?\s*(?:rad(?:ian)?s?)?\s*$/i.exec(t);
  try { if (m) return Rational.parse(m[1] || '1')!.mul(R(180)).div(Rational.parse(m[2] ?? '1')!).toString(); } catch { /* π/0 */ }
  return t.replace(/\s*(?:°|deg(?:ree)?s?)\s*$/i, '');
}

/** An angle in plain radians, where both formulas are one step. */
function radianArc(i: Inputs, th: Rational, find: string): KitOk {
  const { steps, add } = stepList();
  const pos = (key: string, what: string) => { const v = rat(i, key, what); if (v.toNumber() <= 0) fail(`${what[0].toUpperCase()}${what.slice(1)} has to be more than 0.`, key); return v; };
  const t = th.toNumber();
  if (t <= 0) fail('The angle has to be more than 0.', 't');
  if (t > 2 * Math.PI) fail('Once around is only 2π, about 6.28 radians.', 't');
  const back = find === 'radius';
  const s0 = back ? pos('s', 'the arc length') : null;
  const r = s0 ? s0.div(th) : pos('r', 'the radius');
  const s = r.mul(th);
  const A = r.mul(r).mul(th).div(R(2));
  const sq = (v: Rational) => (v.isInteger() ? `${fmtR(v)}^2` : `(${fmtR(v)})^2`);
  if (back) add('In radians, s = rθ. Divide by the angle', `r = {${fmtR(s)}/${fmtR(th)}} ${eqn(r.toNumber())}`, 'A radian is the angle where the arc is exactly as long as the radius.', 'arc');
  else add('Arc: s = rθ', `s = ${fmtR(r)} · ${fmtR(th)} = ${fmtR(s)}`, 'A radian is the angle where the arc is exactly as long as the radius.', 'arc');
  add('Sector: A = ½r²θ', `A = {1/2} · ${sq(r)} · ${fmtR(th)} = ${fmtR(A)}`, undefined, 'area');
  const answer = back ? `r = ${fmtR(r)}` : `"arc" = ${fmtR(s)},  "sector" = ${fmtR(A)}`;
  const deg = t * DEG;
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), answerSize: 'lg', steps, label: back ? `Radius for an arc of ${np(s.toNumber())} at ${np(t)} radians` : `Arc and sector: radius ${np(r.toNumber())}, ${np(t)} radians`,
    details: [{ label: 'Angle in degrees', value: `≈ ${n(deg)}°` }, ...(back ? [{ label: 'Sector area', value: fmtR(A) }] : [{ label: 'Chord', value: `≈ ${n(2 * r.toNumber() * Math.sin(t / 2))}` }])],
    figure: <Sector deg={Number(deg.toPrecision(4))} r={np(Number(r.toNumber().toPrecision(4)))} arc={np(Number(s.toNumber().toPrecision(4)))} found={back ? 'radius' : 'arc'} />,
    quantities: [back ? { key: 'r', label: 'Radius', symbol: 'r', value: r.toNumber() } : { key: 's', label: 'Arc length', symbol: 's', value: s.toNumber() }, { key: 'A', label: 'Sector area', symbol: 'A', value: A.toNumber() }],
    asks: [
      back
        ? askNum({ id: 'arc', teach: 'With radians the arc is just **r times θ**. So the radius is the arc divided by the angle.', prompt: 'What’s the radius?', answer: r.toNumber(), calc: `${np(s.toNumber())} ÷ ${np(t)}`, why: 's = rθ, turned around.', after: `r = ${fmtR(r)}` })
        : askNum({ id: 'arc', teach: 'One radian is the angle where the arc is as long as the radius. So with radians, the arc is just **r times θ**.', prompt: 'How long is the arc?', answer: s.toNumber(), calc: `${np(r.toNumber())} × ${np(t)}`, why: 's = rθ. No π needed.', after: `s = ${fmtR(s)}` }),
      askNum({ id: 'area', teach: 'The slice is half of **r² times θ**.', prompt: 'What’s the area of the sector?', answer: A.toNumber(), calc: `${np(r.toNumber())}² × ${np(t)} ÷ 2`, slip: [[A.toNumber() * 2, 'Don’t forget the half.']], why: 'A = ½r²θ.', after: `A = ${fmtR(A)}` }),
    ],
    guide: { goal: back ? 'Work back to the radius.' : 'Find the length of the arc and the area of the slice.', idea: 'Radians are made for circles. The angle in radians **is** the arc divided by the radius, so $s = rθ$.', plan: ['Arc: r × θ.', 'Sector: ½ × r² × θ.'], watch: ['These only work in radians. In degrees, take θ/360 of the circle.'], check: 'Once around is 2π, about 6.28 radians. Yours should be the same part of the circle.' },
  };
}

function arcs(i0: Inputs): KitOk {
  const rad = ['arc', 'radius'].includes(choiceOf(FIND, i0)) ? radOf(i0.t) : null;
  if (rad) return radianArc(i0, rad, choiceOf(FIND, i0));
  const i: Inputs = { ...i0, t: toDegrees(i0.t ?? '') };
  const find = choiceOf(FIND, i);
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const positive = (key: string, what: string) => { const v = rat(i, key, what); if (v.toNumber() <= 0) fail(`${what[0].toUpperCase()}${what.slice(1)} has to be more than 0.`, key); return v; };
  if (find === 'area') {
    const r = positive('r', 'the radius');
    const C = r.mul(R(2));
    const A = r.mul(r);
    add('Distance round: 2πr', `C = 2π · ${fmtR(r)} = ${piM(C)} ≈ ${n(C.toNumber() * Math.PI)}`, undefined, 'c');
    add('Area: πr²', `A = π · ${fmtR(r)}^2 = ${piM(A)} ≈ ${n(A.toNumber() * Math.PI)}`.replace(/(\{[^{}]+\})\^2/, '($1)^2'), undefined, 'a');
    const answer = `C = ${piM(C)},  A = ${piM(A)}`;
    return {
      ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), steps, label: `Circle with radius ${np(r.toNumber())}`, answerSize: 'lg',
      caption: `About ${np(C.toNumber() * Math.PI)} round and ${np(A.toNumber() * Math.PI)} square units inside.`,
      figure: <Sector deg={360} r={np(r.toNumber())} arc={plain(piM(C))} found="area" />,
      quantities: [{ key: 'C', label: 'Circumference', symbol: 'C', value: C.toNumber() * Math.PI }, { key: 'A', label: 'Area', symbol: 'A', value: A.toNumber() * Math.PI }],
      asks: [
        askNum({ id: 'c', teach: '**π** is how many diameters fit around a circle: a bit over 3. The diameter is 2r, so the way around is 2πr.', prompt: 'What’s the circumference? (With π or as a decimal.)', answer: C.toNumber() * Math.PI, places: 1, calc: `2 × π × ${np(r.toNumber())}`, why: `Exactly ${plain(piM(C))}.`, after: `C = ${piM(C)}` }),
        askNum({ id: 'a', teach: 'The area is πr²: a bit over 3 squares as wide as the radius.', prompt: 'And the area?', answer: A.toNumber() * Math.PI, places: 1, calc: `π × ${np(r.toNumber())}²`, slip: [[C.toNumber() * Math.PI, 'That’s the distance round. The area squares the radius.']], why: `Exactly ${plain(piM(A))}.`, after: `A = ${piM(A)}` }),
      ],
      guide: { goal: 'Find the distance round and the area.', idea: 'Round is $C = 2πr$ (a length). Inside is $A = πr^2$ (square units).', plan: ['Halve the diameter if that’s what you’re given.', 'Put r in both formulas.'], watch: ['Square the radius before multiplying by π.'], check: 'Use 3 for π: you should be close, and a bit low.' },
    };
  }
  let r: Rational, deg: number, degR: Rational | null = null, arcV: number, arcM: Markup;
  if (find === 'arc') {
    r = positive('r', 'the radius');
    degR = positive('t', 'the angle');
    if (degR.toNumber() > 360) fail('A circle only has 360°.', 't');
    deg = degR.toNumber();
    const frac = degR.div(R(360));
    const s = r.mul(R(2)).mul(frac);
    const A = r.mul(r).mul(frac);
    arcV = s.toNumber() * Math.PI;
    arcM = piM(s);
    const areaV = A.toNumber() * Math.PI;
    add('What part of the circle is it?', `{${fmtR(degR).replace(/[{}]/g, '')}°/360°} = ${neatR(frac)}`, undefined, 'part');
    add('Arc: that part of the way around', `s = ${neatR(frac)} · 2π · ${fmtR(r)} = ${piM(s)} ≈ ${n(arcV)}`, undefined, 'arc');
    add('Sector: that part of the area', `A = ${neatR(frac)} · π · ${fmtR(r).startsWith('{') ? `(${fmtR(r)})` : fmtR(r)}^2 = ${piM(A)} ≈ ${n(areaV)}`, undefined, 'area');
    asks.push(askNum({ id: 'part', teach: 'A slice is just a **part of a circle**. The whole way around is 360°.', prompt: `What part of the circle is ${np(deg)}°? (A fraction is fine.)`, answer: frac.toNumber(), why: `${np(deg)}/360 = ${plain(neatR(frac))}.`, after: `{${np(deg)}/360} = ${neatR(frac)}` }));
    asks.push(askNum({ id: 'arc', teach: 'Take that part of the circumference, 2πr.', prompt: 'How long is the arc? (With π or as a decimal.)', answer: arcV, places: 1, calc: `${np(deg)} ÷ 360 × 2 × π × ${np(r.toNumber())}`, why: `Exactly ${plain(piM(s))}.`, after: `s = ${piM(s)}` }));
    asks.push(askNum({ id: 'area', teach: 'And the same part of the whole area, πr².', prompt: 'What’s the area of the sector?', answer: areaV, places: 1, calc: `${np(deg)} ÷ 360 × π × ${np(r.toNumber())}²`, why: `Exactly ${plain(piM(A))}.`, after: `A = ${piM(A)}` }));
    const answer = `"arc" = ${piM(s)},  "sector" = ${piM(A)}`;
    return {
      ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), answerSize: 'lg', steps, label: `Arc and sector: radius ${np(r.toNumber())}, ${np(deg)}°`,
      caption: `About ${np(arcV)} long, with ${np(areaV)} square units inside.`,
      details: [{ label: 'Angle in radians', value: `${piM(degR.div(R(180)))} ≈ ${n(deg / DEG)}` }, { label: 'Chord', value: `≈ ${n(2 * r.toNumber() * Math.sin(deg / 2 / DEG))}` }, { label: 'Segment (sector minus triangle)', value: `≈ ${n(areaV - 0.5 * r.toNumber() ** 2 * Math.sin(deg / DEG))}` }],
      figure: <Sector deg={deg} r={np(r.toNumber())} arc={plain(arcM)} found="arc" />,
      quantities: [{ key: 's', label: 'Arc length', symbol: 's', value: arcV }, { key: 'A', label: 'Sector area', symbol: 'A', value: areaV }],
      asks,
      guide: { goal: 'Find the length of the arc and the area of the slice.', idea: 'A slice is a fraction of the whole circle, **θ/360**. Take that fraction of the circumference for the arc, and of the area for the sector.', plan: ['Fraction: θ ÷ 360.', 'Arc: fraction × 2πr.', 'Sector: fraction × πr².'], watch: ['Arc is a length; sector is an area.', 'With radians it’s shorter: s = rθ and A = ½r²θ.'], check: `A quarter circle is 90°. ${deg < 90 ? 'Yours is less than that.' : deg > 90 ? 'Yours is more than that.' : 'That’s yours.'}` },
    };
  }
  arcV = num(i, 's', 'the arc length', { above: 0 });
  if (find === 'angle') {
    r = positive('r', 'the radius');
    const C = 2 * Math.PI * r.toNumber();
    if (arcV > C * (1 + 1e-9)) fail(`The whole way around is only ${np(C)}.`, 's');
    deg = (arcV / C) * 360;
    add('The whole way around', `C = 2π · ${fmtR(r)} ≈ ${n(C)}`, undefined, 'c');
    add('What part is the arc? Take that part of 360°', `θ = {${n(arcV)}/${n(C)}} · 360° ${eqn(deg)}°`, undefined, 'out');
    asks.push(askNum({ id: 'c', teach: 'Find the whole way around first.', prompt: 'What’s the circumference?', answer: C, places: 1, calc: `2 × π × ${np(r.toNumber())}`, why: '2πr.', after: `C ≈ ${n(C)}` }));
    asks.push(askNum({ id: 'out', teach: 'The arc is some part of that. The angle is the same part of 360°.', prompt: 'So what’s the angle, in degrees?', answer: deg, places: 1, calc: `${np(arcV)} ÷ ${np(C)} × 360`, why: `It’s ${np(Number((deg / 3.6).toPrecision(3)))}% of the circle.`, after: `θ ${eqn(deg)}°` }));
  } else {
    degR = positive('t', 'the angle');
    if (degR.toNumber() > 360) fail('A circle only has 360°.', 't');
    deg = degR.toNumber();
    const C = arcV / (deg / 360);
    const rv = C / (2 * Math.PI);
    r = R(Math.round(rv * 1e6), 1000000);
    add('Go back up to the whole circle', `C = ${n(arcV)} ÷ {${fmtR(degR).replace(/[{}]/g, '')}/360} ${eqn(C)}`, undefined, 'c');
    add('Divide by 2π', `r = {${n(C)}/2π} ${eqn(rv)}`, undefined, 'out');
    asks.push(askNum({ id: 'c', teach: 'The arc is only part of the way around. Divide by that part to get the whole circumference.', prompt: 'What’s the circumference?', answer: C, places: 1, calc: `${np(arcV)} ÷ (${np(deg)} ÷ 360)`, why: `The arc is ${np(Number((deg / 3.6).toPrecision(3)))}% of it.`, after: `C ${eqn(C)}` }));
    asks.push(askNum({ id: 'out', teach: 'C = 2πr, so divide by 2π.', prompt: 'What’s the radius?', answer: rv, places: 1, calc: `${np(C)} ÷ (2 × π)`, why: `${np(C)} ÷ 6.283.`, after: `r ${eqn(rv)}` }));
  }
  const answer = find === 'angle' ? `θ ${eqn(deg)}°` : `r ${eqn(r.toNumber())}`;
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: find === 'angle' ? `Angle for an arc of ${np(arcV)}, radius ${np(r.toNumber())}` : `Radius for an arc of ${np(arcV)} at ${np(deg)}°`,
    details: [{ label: 'Angle in radians', value: n(deg / DEG) }, { label: 'Sector area', value: n(0.5 * r.toNumber() * arcV) }],
    figure: <Sector deg={deg} r={np(Number(r.toNumber().toPrecision(4)))} arc={np(arcV)} found={find} />,
    quantities: [find === 'angle' ? { key: 't', label: 'Angle', symbol: 'θ', value: deg, unit: '°', dim: 'angle' } : { key: 'r', label: 'Radius', symbol: 'r', value: r.toNumber() }],
    asks,
    guide: { goal: `Work back to the ${find}.`, idea: 'The arc is the same fraction of the circumference as the angle is of 360°: $s / 2πr = θ / 360$.', plan: find === 'angle' ? ['Find the circumference.', 'Divide the arc by it.', 'Take that part of 360°.'] : ['Divide the arc by θ/360 to get the circumference.', 'Divide by 2π.'], check: 'In radians it’s one line: s = rθ.' },
  };
}

// ─── Angles ────────────────────────────────────────────────────────────

const WHERE: Choice = { kind: 'choice', key: 'c_at', label: 'Where the corner is', options: [{ id: 'centre', label: 'At the center' }, { id: 'on', label: 'On the circle', title: 'An inscribed angle' }, { id: 'in', label: 'Inside', title: 'Two chords crossing' }, { id: 'out', label: 'Outside', title: 'Two secants or tangents' }] };
function angles(i: Inputs): KitOk {
  const at = choiceOf(WHERE, i) as 'centre' | 'on' | 'in' | 'out';
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const two = at === 'in' || at === 'out';
  const got = { g: has(i, 'g'), p: has(i, 'p'), q: two && has(i, 'q') };
  const filled = Object.values(got).filter(Boolean).length;
  const need = two ? 2 : 1;
  if (filled < need) fail(two ? 'Fill in two of the three. UJI finds the other.' : 'Fill in the angle or the arc. UJI finds the other.', got.g ? 'p' : 'g');
  if (filled > need) fail('Leave the one you want to find empty.', two ? 'q' : 'p');
  const val = (k: string, what: string, max: number) => num(i, k, what, { above: 0, max });
  let g = got.g ? val('g', 'the angle', at === 'centre' ? 360 : 180) : NaN;
  let p = got.p ? val('p', two ? 'the first arc' : 'the arc', 359.99) : NaN;
  let q = got.q ? val('q', 'the second arc', 359.99) : NaN;
  const rule: Record<typeof at, [Markup, string]> = {
    centre: ['"angle" = "arc"', 'A central angle is the same number of degrees as its arc.'],
    on: ['"angle" = {1/2} "arc"', 'From the edge, the arc looks half as wide as from the center.'],
    in: ['"angle" = {1/2}("arc" + "arc")', 'Crossing chords make half the sum of the two arcs they cut.'],
    out: ['"angle" = {1/2}("far arc" - "near arc")', 'From outside, it’s half the difference of the two arcs.'],
  };
  add('The rule', rule[at][0], rule[at][1], 'rule');
  let answer: Markup;
  let out: number;
  if (!two) {
    const half = at === 'on';
    if (got.g) {
      out = p = half ? 2 * g : g;
      if (p >= 360) fail('An angle on the circle has to be under 180°.', 'g');
      add(half ? 'Double the angle' : 'They’re equal', half ? `"arc" = 2 · ${n(g)}° = ${n(p)}°` : `"arc" = ${n(p)}°`, undefined, 'out');
      answer = `"arc" = ${n(p)}°`;
    } else {
      out = g = half ? p / 2 : p;
      add(half ? 'Halve the arc' : 'They’re equal', half ? `"angle" = {${n(p)}°/2} = ${n(g)}°` : `"angle" = ${n(g)}°`, undefined, 'out');
      answer = `"angle" = ${n(g)}°`;
    }
  } else {
    const s = at === 'in' ? 1 : -1;
    if (!got.g) {
      if (at === 'out' && p < q) [p, q] = [q, p];
      if (at === 'out' && p === q) fail('Equal arcs would make parallel lines, which never meet outside.', 'q');
      if (p + q > 360 + 1e-9) fail('Two arcs of one circle can’t add to more than 360°.', 'q');
      out = g = (p + s * q) / 2;
      add(at === 'in' ? 'Add the arcs, then halve' : 'Subtract the arcs, then halve', `"angle" = {${n(p)}° ${s > 0 ? '+' : '-'} ${n(q)}°/2} = {${n(p + s * q)}°/2} = ${n(g)}°`, undefined, 'out');
      answer = `"angle" = ${n(g)}°`;
    } else {
      const known = got.p ? p : q;
      const missingFar = !got.p;
      const v = at === 'in' ? 2 * g - known : missingFar ? 2 * g + known : known - 2 * g;
      if (v <= 0 || v + known > 360 + 1e-9) fail('Those don’t fit on one circle. Check the angle and the arc.', got.p ? 'p' : 'q');
      out = v;
      if (missingFar) p = v;
      else q = v;
      add('Double the angle', `2 · ${n(g)}° = ${n(2 * g)}°`, `That’s the ${at === 'in' ? 'sum' : 'difference'} of the arcs.`, 'dbl');
      add(at === 'in' ? 'Take off the arc you know' : missingFar ? 'Add the near arc back' : 'Take that off the far arc', at === 'in' ? `${n(2 * g)}° - ${n(known)}° = ${n(v)}°` : missingFar ? `${n(2 * g)}° + ${n(known)}° = ${n(v)}°` : `${n(known)}° - ${n(2 * g)}° = ${n(v)}°`, undefined, 'out');
      answer = `"${at === 'in' ? 'other' : missingFar ? 'far' : 'near'} arc" = ${n(v)}°`;
      asks.push(askNum({ id: 'dbl', teach: 'Undo the half first.', prompt: `What do the two arcs ${at === 'in' ? 'add to' : 'differ by'}?`, answer: 2 * g, why: `Twice ${np(g)}°.`, after: `2 · ${n(g)}° = ${n(2 * g)}°` }));
    }
  }
  const pics: Record<typeof at, JSX.Element> = {
    centre: <Pic label="A central angle and its arc">{(P, T) => { const h = Math.min(p, 359) / 2; return <><path d={arcPath(P, 1, -h, h, 78)} className="kit-curve" style={{ strokeWidth: 4 }} data-tone="accent" /><path d={`M${P(...on(h))} L${P(0, 0)} L${P(...on(-h))}`} className="fig-line" fill="none" />{T(0.45, 0, `${np(g)}°`, { found: !got.g })}{T(1.1, 0, `${np(p)}°`, { found: !got.p, anchor: 'start' })}</>; }}</Pic>,
    on: <Pic label="An inscribed angle and its arc">{(P, T) => { const h = Math.min(p, 350) / 2; return <><path d={arcPath(P, 1, -h, h, 78)} className="kit-curve" style={{ strokeWidth: 4 }} data-tone="accent" /><path d={`M${P(...on(h))} L${P(-1, 0)} L${P(...on(-h))}`} className="fig-line" fill="none" /><path d={`M${P(...on(h))} L${P(0, 0)} L${P(...on(-h))}`} className="fig-dash" fill="none" />{T(-0.62, 0, `${np(g)}°`, { found: !got.g, anchor: 'start' })}{T(1.1, 0, `${np(p)}°`, { found: !got.p, anchor: 'start' })}</>; }}</Pic>,
    in: <Pic label="Two chords crossing, with their arcs">{(P, T) => { const [h1, h2] = [Math.min(p, 340) / 2, Math.min(q, 340) / 2]; return <><path d={arcPath(P, 1, -h1, h1, 78)} className="kit-curve" style={{ strokeWidth: 4 }} data-tone="accent" /><path d={arcPath(P, 1, 180 - h2, 180 + h2, 78)} className="kit-curve" style={{ strokeWidth: 4 }} data-tone="coral" /><path d={`M${P(...on(h1))} L${P(...on(180 + h2))} M${P(...on(-h1))} L${P(...on(180 - h2))}`} className="fig-line" />{T((Math.cos(h1 / DEG) - Math.cos(h2 / DEG)) / 2 + 0.3, 0, `${np(g)}°`, { found: !got.g, anchor: 'start' })}{T(1.1, 0, `${np(p)}°`, { found: !got.p, anchor: 'start' })}{T(-1.1, 0, `${np(q)}°`, { found: !got.q, anchor: 'end' })}</>; }}</Pic>,
    out: (() => {
      const [h1, h2] = [p / 2, q / 2];
      // Where the two lines meet, left of the circle: far arc on the right, near arc on the left.
      const [x1, y1, x2, y2] = [Math.cos(h1 / DEG), Math.sin(h1 / DEG), -Math.cos(h2 / DEG), Math.sin(h2 / DEG)];
      const meet = Math.abs(y1 - y2) < 1e-6 ? -3 : x2 - (y2 * (x1 - x2)) / (y1 - y2);
      const far = Math.max(meet, -2.3);
      const cut = meet < far; // too far away to draw: stop short
      const yAt = (x: number) => y2 + ((y1 - y2) * (x - x2)) / (x1 - x2 || 1e-9);
      return <Pic label="Two lines meeting outside the circle" r={56} cx={164}>{(P, T) => <><path d={arcPath(P, 1, -h1, h1, 56)} className="kit-curve" style={{ strokeWidth: 4 }} data-tone="accent" /><path d={arcPath(P, 1, 180 - h2, 180 + h2, 56)} className="kit-curve" style={{ strokeWidth: 4 }} data-tone="coral" /><path d={`M${P(x1, y1)} L${P(far, cut ? yAt(far) : 0)} ${cut ? 'M' : 'L'}${P(cut ? far : x1, cut ? -yAt(far) : -y1)} ${cut ? `L${P(x1, -y1)}` : ''}`} className="fig-line" fill="none" />{T(Math.max(far + 0.1, -2.6), cut ? 0 : 0.32, `${np(g)}°`, { found: !got.g, anchor: 'start' })}{T(1.1, 0, `${np(p)}°`, { found: !got.p, anchor: 'start' })}{T(-0.55, 0, `${np(q)}°`, { found: !got.q })}</>}</Pic>;
    })(),
  };
  asks.unshift(askPick({ id: 'rule', teach: at === 'centre' ? 'With its corner at the center, an angle and its arc are the same share of the circle.' : at === 'on' ? 'Slide the corner from the center back to the edge and the angle looks smaller.' : at === 'in' ? 'The corner is inside but not at the center: average the two arcs it opens onto.' : 'Go outside and the angle gets smaller still: the near arc counts against it.', prompt: 'Which rule fits this corner?', options: [plain(rule[at][0]), ...(['on', 'in', 'out', 'centre'] as const).filter((k) => k !== at).map((k) => plain(rule[k][0]))], why: rule[at][1], after: rule[at][0] }));
  asks.push(askNum({ id: 'out', teach: 'Put the numbers in.', prompt: `What’s the ${plain(answer).split(' = ')[0]}, in degrees?`, answer: out, places: 1, why: `${plain(answer)}.`, after: answer }));
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `Circle angle ${WHERE.options.find((o) => o.id === at)!.label.toLowerCase()}`,
    caption: at === 'on' && Math.abs(g - 90) < 1e-9 ? 'Half a circle, so it’s a right angle. That always happens over a diameter.' : rule[at][1],
    figure: pics[at],
    quantities: [{ key: 'out', label: plain(answer).split(' = ')[0], symbol: 'θ', value: out, unit: '°', dim: 'angle' }],
    asks,
    guide: { goal: 'Connect an angle with the arcs it opens onto.', idea: 'It all depends where the corner is. **Center**: equal to the arc. **On the circle**: half. **Inside**: half the sum. **Outside**: half the difference.', plan: ['Find where the corner is.', 'Use that rule.'], vocab: [{ term: 'inscribed angle', meaning: 'an angle with its corner on the circle' }, { term: 'secant', meaning: 'a line that cuts through a circle' }], watch: ['A tangent and a chord at the edge: half the arc too.'], check: 'The further the corner is from the arc, the smaller the angle.' },
  };
}

// ─── Lengths ───────────────────────────────────────────────────────────

const LEN: Choice = { kind: 'choice', key: 'c_len', label: '', options: [{ id: 'cross', label: 'Crossing chords' }, { id: 'sec', label: 'Two secants' }, { id: 'tan', label: 'Tangent & secant' }, { id: 'chord', label: 'Chord & radius' }] };
const PIECES: Record<string, { keys: [string, string][]; note: string }> = {
  cross: { keys: [['w', 'Chord 1, one piece'], ['x', 'Chord 1, other piece'], ['y', 'Chord 2, one piece'], ['z', 'Chord 2, other piece']], note: 'Where two chords cross, the pieces of one multiply to the same as the pieces of the other.' },
  sec: { keys: [['w', 'Line 1, outside'], ['x', 'Line 1, inside'], ['y', 'Line 2, outside'], ['z', 'Line 2, inside']], note: 'For each line, outside × whole length is the same.' },
  tan: { keys: [['w', 'Tangent'], ['y', 'Secant, outside'], ['z', 'Secant, inside']], note: 'The tangent squared equals outside × whole for the secant.' },
  chord: { keys: [['w', 'Radius'], ['y', 'Center to chord'], ['z', 'Whole chord']], note: 'The line from the center that’s square to a chord cuts it in half.' },
};
function lengths(i: Inputs): KitOk {
  const kind = choiceOf(LEN, i);
  const { keys, note } = PIECES[kind];
  const v: Record<string, number> = {};
  for (const [k, label] of keys) if (has(i, k)) v[k] = num(i, k, label.toLowerCase(), { above: kind === 'chord' && k === 'y' ? undefined : 0, min: 0 });
  const missing = keys.filter(([k]) => v[k] === undefined);
  if (missing.length !== 1) fail(missing.length ? `Fill in ${missing.length === keys.length ? `${keys.length - 1} of the boxes` : 'the rest'}, and leave just the one you want to find empty.` : 'Leave the one you want to find empty.', missing.length ? missing[0][0] : keys[keys.length - 1][0]);
  const [miss, missName] = missing[0];
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const bad = (m = 'Those lengths don’t fit on a circle. Check them.') => fail(m, keys.find(([k]) => k !== miss)![0]);
  let out = 0;
  const root = (sq: number, title = 'Take the square root') => { if (sq < 0) bad(); out = Math.sqrt(sq); add(title, `√{${n(sq)}} ${eqn(out)}`, undefined, 'out'); };
  if (kind === 'cross') {
    add('The rule', 'a · b = c · d', note, 'rule');
    const [full, half] = miss === 'w' || miss === 'x' ? [[v.y, v.z], miss === 'w' ? v.x : v.w] : [[v.w, v.x], miss === 'y' ? v.z : v.y];
    const prod = full[0] * full[1];
    out = prod / half;
    add('Multiply the chord you know both pieces of', `${n(full[0])} · ${n(full[1])} = ${n(prod)}`, undefined, 'prod');
    add('Divide by the piece you know', `x = {${n(prod)}/${n(half)}} ${eqn(out)}`, undefined, 'out');
    asks.push(askNum({ id: 'prod', teach: note, prompt: 'What do the two known pieces of one chord multiply to?', answer: prod, why: `${np(full[0])} × ${np(full[1])}.`, after: `${n(full[0])} · ${n(full[1])} = ${n(prod)}` }));
    asks.push(askNum({ id: 'out', teach: 'The other chord’s pieces make the same product.', prompt: 'So how long is the missing piece?', answer: out, places: 1, why: `${np(prod)} ÷ ${np(half)}.`, after: `x ${eqn(out)}` }));
  } else if (kind === 'sec' || kind === 'tan') {
    add('The rule', kind === 'sec' ? '"outside" · "whole" = "outside" · "whole"' : '"tangent"^2 = "outside" · "whole"', note, 'rule');
    const line1 = kind === 'tan' ? (miss === 'w' ? null : v.w ** 2) : miss === 'w' || miss === 'x' ? null : v.w * (v.w + v.x);
    const line2 = miss === 'y' || miss === 'z' ? null : v.y * (v.y + v.z);
    const P = line1 ?? line2!;
    const src = line1 !== null ? (kind === 'tan' ? `${n(v.w)}^2` : `${n(v.w)}(${n(v.w)} + ${n(v.x)})`) : `${n(v.y)}(${n(v.y)} + ${n(v.z)})`;
    add(kind === 'tan' && line1 !== null ? 'Square the tangent' : 'The line you know all of: outside × whole', `${src} = ${n(P)}`, undefined, 'prod');
    asks.push(askNum({ id: 'prod', teach: `${note} **Whole** means outside + inside.`, prompt: line1 !== null && kind === 'tan' ? 'What’s the tangent squared?' : 'For the line you know completely, what’s outside × whole?', answer: P, slip: line1 !== null && kind === 'tan' ? [] : [[line1 !== null ? v.w * v.x : v.y * v.z, 'Use the whole line (outside + inside), not just the inside part.']], why: `${plain(src)} = ${np(P)}.`, after: `${src} = ${n(P)}` }));
    if (kind === 'tan' && miss === 'w') root(P, 'Take the square root for the tangent');
    else if (miss === 'x' || miss === 'z') {
      const o = miss === 'x' ? v.w : v.y;
      const whole = P / o;
      out = whole - o;
      if (out <= 0) bad('The other line is too short for that. Check the lengths.');
      add('Divide by the outside part to get the whole line', `{${n(P)}/${n(o)}} ${eqn(whole)}`, undefined, 'whole');
      add('Take the outside part off', `x = ${n(whole)} - ${n(o)} ${eqn(out)}`, undefined, 'out');
      asks.push(askNum({ id: 'whole', teach: 'The other line has the same product. Divide by its outside part.', prompt: 'How long is that whole line?', answer: whole, places: 1, why: `${np(P)} ÷ ${np(o)}.`, after: `"whole" ${eqn(whole)}` }));
    } else {
      const ins = miss === 'w' ? v.x : v.z;
      const disc = ins * ins + 4 * P;
      out = (-ins + Math.sqrt(disc)) / 2;
      add('The outside part is x, so the whole line is x + the inside', `x(x + ${n(ins)}) = ${n(P)}  →  x^2 + ${n(ins)}x - ${n(P)} = 0`, undefined, 'quad');
      add('Solve the quadratic, and keep the positive answer', `x = {-${n(ins)} + √{${n(disc)}}/2} ${eqn(out)}`, undefined, 'out');
    }
    if (steps[steps.length - 1].lesson === 'out') asks.push(askNum({ id: 'out', teach: kind === 'tan' && miss === 'w' ? 'That’s the tangent squared, so take the root.' : miss === 'w' || miss === 'y' ? `Call the outside part x. Then x(x + ${np(miss === 'w' ? v.x : v.z)}) = ${np(P)}: a quadratic.` : 'Now take off the outside part.', prompt: `How long is it?`, answer: out, places: 1, why: `${missName}: ${plain(eqn(out)).slice(2)}.`, after: `x ${eqn(out)}` }));
  } else {
    add('The rule', '"radius"^2 = "distance"^2 + ("half the chord")^2', `${note} That makes a right triangle.`, 'rule');
    if (miss === 'z') {
      if (v.y >= v.w) bad('The chord is outside the circle: its distance has to be less than the radius.');
      const half = Math.sqrt(v.w ** 2 - v.y ** 2);
      add('Half the chord, by Pythagoras', `√{${n(v.w)}^2 - ${n(v.y)}^2} = √{${n(v.w ** 2 - v.y ** 2)}} ${eqn(half)}`, undefined, 'half');
      out = 2 * half;
      add('Double it', `2 · ${n(half)} ${eqn(out)}`, undefined, 'out');
      asks.push(askNum({ id: 'half', teach: `${note} So the radius is the hypotenuse of a right triangle.`, prompt: 'How long is half the chord?', answer: half, places: 1, calc: `√(${np(v.w)}² − ${np(v.y)}²)`, why: `√${np(v.w ** 2 - v.y ** 2)}.`, after: `"half" ${eqn(half)}` }));
    } else {
      const half = v.z / 2;
      add('Half the chord', `{${n(v.z)}/2} = ${n(half)}`, undefined, 'half');
      if (miss === 'y' && half > v.w) bad('A chord can’t be longer than the diameter.');
      const sq = miss === 'w' ? v.y ** 2 + half ** 2 : v.w ** 2 - half ** 2;
      out = Math.sqrt(sq);
      add('Pythagoras', miss === 'w' ? `√{${n(v.y)}^2 + ${n(half)}^2} = √{${n(sq)}} ${eqn(out)}` : `√{${n(v.w)}^2 - ${n(half)}^2} = √{${n(sq)}} ${eqn(out)}`, undefined, 'out');
      asks.push(askNum({ id: 'half', teach: note, prompt: 'How long is half the chord?', answer: half, why: `${np(v.z)} ÷ 2.`, after: `"half" = ${n(half)}` }));
    }
    asks.push(askNum({ id: 'out', teach: miss === 'z' ? 'That was only half of it.' : 'Now Pythagoras: the radius is the longest side.', prompt: `What’s the ${miss === 'z' ? 'whole chord' : miss === 'w' ? 'radius' : 'distance from the center'}?`, answer: out, places: 1, why: `${plain(eqn(out)).slice(2)}.`, after: `x ${eqn(out)}` }));
  }
  v[miss] = out;
  const lab = (k: string) => np(Number(v[k].toPrecision(4)));
  const f = (k: string) => ({ found: k === miss });
  const pic = kind === 'cross' ? (
    <Pic label="Two chords crossing inside a circle">{(P, T) => { const e = [on(150), on(-20), on(70), on(-125)]; const X = cross(e[0], e[1], e[2], e[3]); const between = (a: number[], b: number[]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return <><path d={`M${P(...e[0])} L${P(...e[1])}`} className="kit-curve" data-tone="accent" /><path d={`M${P(...e[2])} L${P(...e[3])}`} className="kit-curve" data-tone="coral" />{T(between(e[0], X)[0], between(e[0], X)[1] + 0.14, lab('w'), f('w'))}{T(between(e[1], X)[0], between(e[1], X)[1] + 0.14, lab('x'), f('x'))}{T(between(e[2], X)[0] + 0.1, between(e[2], X)[1], lab('y'), { ...f('y'), anchor: 'start' })}{T(between(e[3], X)[0] + 0.1, between(e[3], X)[1] - 0.05, lab('z'), { ...f('z'), anchor: 'start' })}</>; }}</Pic>
  ) : kind === 'chord' ? (
    <Pic label="A chord, the radius to its end, and the distance from the center">{(P, T) => { const d = Math.max(0.12, Math.min(0.92, v.y / v.w)); const h = Math.sqrt(1 - d * d); return <><path d={`M${P(-h, -d)} L${P(h, -d)}`} className="kit-curve" data-tone="accent" /><path d={`M${P(0, 0)} L${P(h, -d)}`} className="fig-line" /><path d={`M${P(0, 0)} L${P(0, -d)}`} className="fig-dash" /><circle cx={120} cy={100} r={2.5} className="fig-dot" />{T(h / 2 + 0.08, -d / 2 + 0.1, lab('w'), { ...f('w'), anchor: 'start' })}{T(-0.08, -d / 2, lab('y'), { ...f('y'), anchor: 'end' })}{T(-h / 2, -d - 0.13, `${lab('z')} in all`, f('z'))}</>; }}</Pic>
  ) : (
    <Pic label={kind === 'sec' ? 'Two secants from a point outside' : 'A tangent and a secant from a point outside'} r={54} cx={166}>{(P, T) => { const O: [number, number] = [-2.6, -0.55]; const hit = (deg: number) => { const d = on(deg); const b = O[0] * d[0] + O[1] * d[1]; const c = O[0] ** 2 + O[1] ** 2 - 1; const s = Math.sqrt(Math.max(0, b * b - c)); return [[O[0] + (-b - s) * d[0], O[1] + (-b - s) * d[1]], [O[0] + (-b + s) * d[0], O[1] + (-b + s) * d[1]]] as [number, number][]; }; const base = Math.atan2(0.55, 2.6) * DEG; const tanAng = base + Math.asin(1 / Math.hypot(2.6, 0.55)) * DEG; const one = hit(base + 11); const two = hit(base - 12); const L = Math.sqrt(2.6 ** 2 + 0.55 ** 2 - 1); const tp: [number, number] = [O[0] + L * Math.cos(tanAng / DEG), O[1] + L * Math.sin(tanAng / DEG)]; const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; const up = (p: [number, number], d: number): [number, number] => [p[0], p[1] + d]; return <>{kind === 'sec' ? <><path d={`M${P(...O)} L${P(...one[1])}`} className="kit-curve" data-tone="accent" />{T(...up(mid(O, one[0]), 0.2), lab('w'), f('w'))}{T(...up(mid(one[0], one[1]), 0.2), lab('x'), f('x'))}</> : <><path d={`M${P(...O)} L${P(...tp)}`} className="kit-curve" data-tone="accent" />{T(...up(mid(O, tp), 0.24), lab('w'), { ...f('w'), anchor: 'end' })}</>}<path d={`M${P(...O)} L${P(...two[1])}`} className="kit-curve" data-tone="coral" />{T(...up(mid(O, two[0]), -0.24), lab('y'), f('y'))}{T(...up(mid(two[0], two[1]), -0.24), lab('z'), f('z'))}</>; }}</Pic>
  );
  const name = missName.toLowerCase();
  const answer = `"${name}" ${eqn(out)}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `${LEN.options.find((o) => o.id === kind)!.label}: find the ${name}`,
    figure: pic, caption: kind === 'chord' ? note : 'The picture shows which piece is which. It isn’t to scale.',
    quantities: [{ key: 'x', label: missName, symbol: 'x', value: out }],
    asks,
    guide: { goal: `Find the ${name}.`, idea: kind === 'chord' ? note : `${note} It comes from similar triangles hiding in the picture.`, plan: kind === 'chord' ? ['Halve the chord.', 'Use Pythagoras with the radius as the longest side.'] : ['Multiply for the line you know completely.', 'The other line makes the same product.'], watch: kind === 'sec' || kind === 'tan' ? ['Use outside × **whole**, not outside × inside.'] : kind === 'cross' ? ['Multiply the pieces of the same chord.'] : ['Use half the chord, not all of it.'], check: kind === 'chord' ? 'The radius should be longer than the other two sides of the triangle.' : 'Multiply out both sides with your answer: they should match.' },
  };
}
const cross = (a: number[], b: number[], c: number[], d: number[]): [number, number] => {
  const k = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / ((b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]));
  return [a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])];
};

// ─── The equation ──────────────────────────────────────────────────────

const FROM: Choice = { kind: 'choice', key: 'c_from', label: 'You know', options: [{ id: 'cr', label: 'Center & radius' }, { id: 'pt', label: 'Center & a point' }, { id: 'dia', label: 'Ends of a diameter' }, { id: 'eq', label: 'An equation' }] };
const sq = (v: string, k: Rational): Markup => (k.isZero() ? `${v}^2` : `(${v} ${k.isNegative() ? '+' : '-'} ${fmtR(k.abs())})^2`);
export const circleM = ([h, k]: Pt, r2: Rational): Markup => `${sq('x', h)} + ${sq('y', k)} = ${neatR(r2)}`;

function equation(i: Inputs): KitOk {
  const from = choiceOf(FROM, i);
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  let c: Pt;
  let r2: Rational;
  const pts: { p: Pt; name: string }[] = [];
  const between = (p: Pt, q: Pt) => { const [dx, dy] = [q[0].sub(p[0]), q[1].sub(p[1])]; return { dx, dy, d2: dx.mul(dx).add(dy.mul(dy)) }; };
  const br = (r: Rational) => (r.isNegative() || !r.isInteger() ? `(${fmtR(r)})` : fmtR(r));
  if (from === 'eq') {
    const src = text(i, 'eq', 'Type the equation, like x² + y² − 6x + 4y − 12 = 0.');
    const p = polyOfTwo(src, 'eq');
    const [A, B, D, E, F, xy] = [p.get(2, 0), p.get(0, 2), p.get(1, 0), p.get(0, 1), p.get(0, 0), p.get(1, 1)];
    if (p.degree > 2 || !xy.isZero()) fail('That isn’t a circle’s equation: it needs x² and y², and no other powers.', 'eq');
    if (A.isZero() || !A.equals(B)) fail(A.isZero() || B.isZero() ? 'A circle has both x² and y² in it.' : 'x² and y² need the same number in front to be a circle. That one is a different shape: try Conics.', 'eq');
    const [d, e, f] = [D.div(A), E.div(A), F.div(A)];
    if (!A.isOne()) add('Divide everything by the number in front of x²', `x^2 + y^2 ${term(d, 'x')} ${term(e, 'y')} ${term(f)} = 0`.replace(/\s+/g, ' '));
    c = [d.div(R(-2)), e.div(R(-2))];
    const [h2, k2] = [c[0].mul(c[0]), c[1].mul(c[1])];
    r2 = h2.add(k2).sub(f);
    if (!(d.isZero() && e.isZero())) {
      add('x’s together, y’s together, the number across', `(x^2 ${term(d, 'x')}) + (y^2 ${term(e, 'y')}) = ${fmtR(f.neg())}`.replace(/\s+\)/g, ')'), undefined, 'group');
      add('Complete each square: add (half the middle number)²', `(x^2 ${term(d, 'x')} + ${fmtR(h2)}) + (y^2 ${term(e, 'y')} + ${fmtR(k2)}) = ${fmtR(f.neg())} + ${fmtR(h2)} + ${fmtR(k2)}`.replace(/ \+ 0(?=\)| |$)/g, '').replace(/\((\S+)\s*\)/g, '$1'), 'Whatever you add on the left goes on the right too.', 'sq');
      asks.push(askNum({ id: 'sq', teach: `**Complete the square**: take half the number with ${d.isZero() ? 'y' : 'x'}, square it, and add it to both sides.`, prompt: `What gets added for the ${d.isZero() ? 'y' : 'x'} part?`, answer: (d.isZero() ? k2 : h2).toNumber(), why: `Half of ${np((d.isZero() ? e : d).toNumber())}, squared.`, after: `x^2 ${term(d, 'x')} + ${fmtR(h2)} = ${sq('x', c[0])}`.replace(/ \+ 0(?= )/g, '') }));
    }
    if (r2.isZero() || r2.isNegative()) fail(r2.isZero() ? `That’s only one point, ${plain(ptM(c))}: the radius comes out as 0.` : 'No circle: the radius squared comes out negative.', 'eq');
    add('Write each as a square', circleM(c, r2), undefined, 'form');
    asks.push(askNum({ id: 'h', teach: 'In (x − h)² the center’s x is **h**, so the sign flips.', prompt: 'What’s the x of the center?', context: circleM(c, r2), answer: c[0].toNumber(), why: `The center is ${plain(ptM(c))}.`, after: `"center" = ${ptM(c)}` }));
    asks.push(askNum({ id: 'r', teach: 'The number on the right is the radius **squared**.', prompt: 'What’s the radius?', answer: Math.sqrt(r2.toNumber()), places: 1, slip: [[r2.toNumber(), 'That’s r². Take the square root.']], why: `√${np(r2.toNumber())}.`, after: `r = ${fmtSurd(sqrtRational(r2))}` }));
  } else {
    if (from === 'dia') {
      const [p, q] = [readPt(text(i, 'p', 'Type one end, like (−2, 1).'), 'p'), readPt(text(i, 'q', 'Type the other end, like (6, 7).'), 'q')];
      const { d2 } = between(p, q);
      if (d2.isZero()) fail('Those are the same point.', 'q');
      c = [p[0].add(q[0]).div(R(2)), p[1].add(q[1]).div(R(2))];
      add('The center is the middle of the diameter', `({${fmtR(p[0])} + ${br(q[0])}/2}, {${fmtR(p[1])} + ${br(q[1])}/2}) = ${ptM(c)}`, undefined, 'mid');
      const o = between(c, q);
      r2 = o.d2;
      add('Radius: center to an end', `r^2 = ${br(o.dx)}^2 + ${br(o.dy)}^2 = ${fmtR(r2)}`, undefined, 'r2');
      pts.push({ p, name: '' }, { p: q, name: '' });
      asks.push(askNum({ id: 'mid', teach: 'The center is halfway along any diameter: average the x’s and average the y’s.', prompt: 'What’s the x of the center?', answer: c[0].toNumber(), why: `The center is ${plain(ptM(c))}.`, after: `"center" = ${ptM(c)}` }));
      asks.push(askNum({ id: 'r2', teach: 'The radius goes from the center to an end. The equation needs it squared, so there’s no root to take.', prompt: 'What’s the radius squared?', answer: r2.toNumber(), why: `Across ${np(o.dx.toNumber())} and up ${np(o.dy.toNumber())}.`, after: `r^2 = ${fmtR(r2)}` }));
    } else {
      c = readPt(text(i, 'c', 'Type the center, like (3, −2).'), 'c');
      if (from === 'cr') {
        const r = rat(i, 'r', 'the radius');
        if (r.toNumber() <= 0) fail('The radius has to be more than 0.', 'r');
        r2 = r.mul(r);
        add('Square the radius', `r^2 = ${br(r)}^2 = ${fmtR(r2)}`, undefined, 'r2');
        asks.push(askNum({ id: 'r2', teach: 'A circle is every point the same distance from the center. Pythagoras turns that into $(x - h)^2 + (y - k)^2 = r^2$.', prompt: 'What goes on the right side, r²?', answer: r2.toNumber(), why: `${np(r.toNumber())} squared.`, after: `r^2 = ${fmtR(r2)}` }));
      } else {
        const q = readPt(text(i, 'q', 'Type a point on the circle, like (6, 7).'), 'q');
        const o = between(c, q);
        r2 = o.d2;
        if (r2.isZero()) fail('The point has to be different from the center.', 'q');
        add('Radius squared: the distance from the center to the point', `r^2 = ${br(o.dx)}^2 + ${br(o.dy)}^2 = ${fmtR(r2)}`, undefined, 'r2');
        pts.push({ p: q, name: plain(ptM(q)) });
        asks.push(askNum({ id: 'r2', teach: 'The radius is the distance from the center to any point on the circle. Leave it squared: that’s what the equation wants.', prompt: 'What’s the radius squared?', answer: r2.toNumber(), why: `Across ${np(o.dx.toNumber())} and up ${np(o.dy.toNumber())}.`, after: `r^2 = ${fmtR(r2)}` }));
      }
    }
    add('Put it in (x − h)² + (y − k)² = r²', circleM(c, r2), 'The signs inside flip: a center at x = 3 gives (x − 3).', 'form');
    const wrong = (a: Pt) => plain(circleM(a, r2));
    asks.push(askPick({ id: 'form', teach: 'Put the center in with its signs flipped, since it’s x **minus** h.', prompt: 'Which one is the equation?', options: [wrong(c), wrong([c[0].neg(), c[1].neg()]), wrong([c[1], c[0]]), wrong([c[0], c[1].neg()]), wrong([c[0].add(R(1)), c[1]])].filter((o, j, a) => a.indexOf(o) === j).slice(0, 4), why: `Center ${plain(ptM(c))}, radius squared ${np(r2.toNumber())}.`, after: circleM(c, r2) }));
  }
  const r = sqrtRational(r2);
  const rv = surdValue(r);
  const [h, k] = nums(c);
  const std = circleM(c, r2);
  const F = c[0].mul(c[0]).add(c[1].mul(c[1])).sub(r2);
  const general = `x^2 + y^2 ${term(c[0].mul(R(-2)), 'x')} ${term(c[1].mul(R(-2)), 'y')} ${term(F)} = 0`.replace(/\s+/g, ' ');
  const answer = from === 'eq' ? `"center" ${ptM(c)},  r = ${fmtSurd(r)}` : std;
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), answerSize: 'lg', steps,
    label: from === 'eq' ? `Circle ${plain(general)}` : `Circle with center ${plain(ptM(c))}, radius ${plain(fmtSurd(r))}`,
    caption: r.r !== 1n ? `The radius is about ${np(rv)}.` : undefined,
    details: [...(from === 'eq' ? [{ label: 'Standard form', value: std }] : [{ label: 'Center', value: ptM(c) }, { label: 'Radius', value: fmtSurd(r) }, { label: 'Multiplied out', value: general }]), { label: 'Area', value: piM(r2) }],
    figure: <Plot label="The circle on a grid" square w={300} h={240} x={[h - rv * 1.35, h + rv * 1.35]} y={[k - rv * 1.35, k + rv * 1.35]} paths={[{ pts: Array.from({ length: 91 }, (_, j): [number, number] => { const [a, b] = on(j * 4, rv); return [h + a, k + b]; }) }, { pts: [[h, k], [h + rv, k]], dash: true, tone: 'ink' }]} points={[{ x: h, y: k, label: plain(ptM(c)) }, ...pts.map((q) => ({ x: nums(q.p)[0], y: nums(q.p)[1], label: q.name || undefined, tone: 'coral' as const }))]} />,
    graph: { text: circleText(h, k, r2.toNumber()), around: [[h - rv, k - rv], [h + rv, k + rv]] },
    things: [{ kind: 'points', key: 'c', label: 'The center', at: [[h, k]], names: ['Center'] }],
    quantities: [{ key: 'h', label: 'Center x', symbol: 'h', value: h }, { key: 'k', label: 'Center y', symbol: 'k', value: k }, { key: 'r', label: 'Radius', symbol: 'r', value: rv }],
    asks,
    guide: { goal: from === 'eq' ? 'Find the center and radius.' : 'Write the circle’s equation.', idea: 'A circle is every point at the same distance r from the center (h, k). By Pythagoras: $(x - h)^2 + (y - k)^2 = r^2$.', plan: from === 'eq' ? ['Group the x’s and the y’s.', 'Complete the square for each.', 'Read off the center and √ of the right side.'] : ['Find the center.', 'Find r².', 'Put them in, flipping the signs.'], watch: ['The signs inside the brackets flip.', 'The right side is r², not r.'], check: 'Put a point you know is on the circle into the equation: both sides should match.' },
  };
}
const term = (v: Rational, letter = ''): string => (v.isZero() ? '' : `${v.isNegative() ? '-' : '+'} ${letter && v.abs().isOne() ? '' : fmtR(v.abs())}${letter}`);

const kit: KitDef = {
  modes: [
    { id: 'arc', label: 'Arcs', title: 'Arcs, sectors and whole circles', fields: (i) => { const f = choiceOf(FIND, i); return [FIND, ...(f !== 'radius' ? [{ kind: 'num', key: 'r', label: 'Radius', placeholder: '6' } as KitField] : []), ...(f === 'arc' || f === 'radius' ? [{ kind: 'num', key: 't', label: 'Angle', placeholder: '60', suffix: /π|pi|rad/i.test(i.t ?? '') ? undefined : '°' } as KitField] : []), ...(f === 'angle' || f === 'radius' ? [{ kind: 'num', key: 's', label: 'Arc length', placeholder: '10' } as KitField] : [])]; }, solve: arcs, examples: [{ c_find: 'arc', r: '6', t: '60' }, { c_find: 'area', r: '5' }, { c_find: 'angle', r: '8', s: '10' }, { c_find: 'radius', t: '45', s: '12' }, { c_find: 'arc', r: '5', t: '2 rad' }], make: (r, cur) => ({ c_find: cur.c_find || 'arc', r: String(int(r, 3, 18)), t: String(int(r, 2, 22) * 15), s: String(int(r, 4, 16)) }) },
    { id: 'ang', label: 'Angles', title: 'Central, inscribed, inside and outside', fields: (i) => { const two = ['in', 'out'].includes(choiceOf(WHERE, i)); const far = choiceOf(WHERE, i) === 'out'; return [WHERE, { kind: 'num', key: 'g', label: 'Angle', suffix: '°', placeholder: 'or empty' }, { kind: 'num', key: 'p', label: far ? 'Far arc' : two ? 'One arc' : 'Arc', suffix: '°', placeholder: 'or empty' }, ...(two ? [{ kind: 'num', key: 'q', label: far ? 'Near arc' : 'Other arc', suffix: '°', placeholder: 'or empty' } as KitField] : [])]; }, solve: angles, examples: [{ c_at: 'on', p: '110' }, { c_at: 'in', p: '80', q: '46' }, { c_at: 'out', p: '140', q: '52' }, { c_at: 'in', g: '65', p: '90' }], make: (r, cur): Inputs => { const at = cur.c_at || 'on'; const p = int(r, 40, 80) * 2; const q = int(r, 10, 38) * 2; return at === 'in' || at === 'out' ? (r() < 0.6 ? { c_at: at, p: String(p), q: String(q) } : { c_at: at, p: String(p), g: String(at === 'in' ? (p + q) / 2 : (p - q) / 2) }) : r() < 0.5 ? { c_at: at, p: String(p) } : { c_at: at, g: String(p / 2) }; } },
    { id: 'len', label: 'Lengths', title: 'Chords, secants and tangents', fields: (i) => [LEN, ...PIECES[choiceOf(LEN, i)].keys.map(([key, label]): KitField => ({ kind: 'num', key, label, placeholder: 'or empty' }))], solve: lengths, examples: [{ c_len: 'cross', w: '6', x: '4', y: '3' }, { c_len: 'sec', w: '4', x: '8', y: '6' }, { c_len: 'tan', y: '4', z: '5' }, { c_len: 'chord', w: '13', y: '5' }], make: (r, cur): Inputs => { const k = cur.c_len || 'cross'; if (k === 'cross') return { c_len: k, w: String(int(r, 2, 12)), x: String(int(r, 2, 12)), y: String(int(r, 2, 12)) }; if (k === 'sec') { const w = int(r, 4, 9); return { c_len: k, w: String(w), x: String(int(r, 5, 12)), y: String(int(r, 3, w)) }; } if (k === 'tan') return { c_len: k, y: String(int(r, 2, 9)), z: String(int(r, 3, 15)) }; const [a, c] = pick(r, [[3, 5], [5, 13], [8, 17], [6, 10], [7, 25], [4, 9]]); return { c_len: k, w: String(c), y: String(a) }; } },
    { id: 'eq', label: 'Equation', title: '(x − h)² + (y − k)² = r²', fields: (i) => { const f = choiceOf(FROM, i); return [FROM, ...(f === 'eq' ? [{ kind: 'expr', key: 'eq', label: 'Equation', wants: 'curve', placeholder: 'x² + y² − 6x + 4y − 12 = 0' } as KitField] : f === 'dia' ? [{ kind: 'expr', key: 'p', label: 'One end', placeholder: '(−2, 1)' }, { kind: 'expr', key: 'q', label: 'Other end', placeholder: '(6, 7)' }] as KitField[] : [{ kind: 'expr', key: 'c', label: 'Center', placeholder: '(3, −2)' }, ...(f === 'cr' ? [{ kind: 'num', key: 'r', label: 'Radius', placeholder: '5' }] : [{ kind: 'expr', key: 'q', label: 'Point on it', placeholder: '(6, 2)' }])] as KitField[])]; }, solve: equation, examples: [{ c_from: 'cr', c: '(3, −2)', r: '5' }, { c_from: 'eq', eq: 'x^2 + y^2 - 6x + 4y - 12 = 0' }, { c_from: 'dia', p: '(−2, 1)', q: '(6, 7)' }, { c_from: 'pt', c: '(1, 2)', q: '(4, 4)' }], make: (r, cur): Inputs => { const f = cur.c_from || 'cr'; const [h, k, a, b] = [int(r, -6, 6), int(r, -6, 6), int(r, 1, 6), int(r, 1, 6)]; const P = (x: number, y: number) => `(${x}, ${y})`.replace(/-/g, '−'); return f === 'cr' ? { c_from: f, c: P(h, k), r: String(a) } : f === 'pt' ? { c_from: f, c: P(h, k), q: P(h + a, k + b) } : f === 'dia' ? { c_from: f, p: P(h - a, k - b), q: P(h + a, k + b) } : { c_from: f, eq: `x^2 + y^2 ${h ? `${h > 0 ? '-' : '+'} ${2 * Math.abs(h)}x` : ''} ${k ? `${k > 0 ? '-' : '+'} ${2 * Math.abs(k)}y` : ''} ${h * h + k * k - a * a ? `${h * h + k * k - a * a < 0 ? '-' : '+'} ${Math.abs(h * h + k * k - a * a)}` : ''} = 0`.replace(/\s+/g, ' ') }; } },
  ],
  khan: [khan('unit', 'Circles', 'https://www.khanacademy.org/math/geometry/hs-geo-circles')],
};
export default kit;
