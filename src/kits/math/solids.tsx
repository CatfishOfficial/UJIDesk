import { fmtR, type Markup } from '../../math/markup';
import type { Rational } from '../../math/rational';
import { askNum, askPick, cap, choiceOf, eqn, fail, int, khan, n, np, num, pick, rat, stepList, type Inputs, type KitDef, type KitField, type KitOk, type Rng } from '../kit';
import { R, neatR, piM, plain } from './geo';
import { Solid, ball, box, cone, cylinder, pyramid, wedge, type Mesh } from './Solid';

/** Volume and surface area, a missing size from the volume, and two solids stuck together. */

type Kind = 'box' | 'cyl' | 'cone' | 'pyr' | 'sph' | 'tri';
const SHAPES: { id: Kind; label: string }[] = [{ id: 'box', label: 'Box' }, { id: 'cyl', label: 'Cylinder' }, { id: 'cone', label: 'Cone' }, { id: 'pyr', label: 'Pyramid' }, { id: 'sph', label: 'Sphere' }, { id: 'tri', label: 'Triangular prism' }];
const SHAPE: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_shape', label: 'Shape', options: SHAPES };
const DIMS: Record<Kind, [key: string, label: string, letter: string][]> = {
  box: [['l', 'Length', 'l'], ['w', 'Width', 'w'], ['h', 'Height', 'h']],
  cyl: [['r', 'Radius', 'r'], ['h', 'Height', 'h']],
  cone: [['r', 'Radius', 'r'], ['h', 'Height', 'h']],
  pyr: [['l', 'Base length', 'l'], ['w', 'Base width', 'w'], ['h', 'Height', 'h']],
  sph: [['r', 'Radius', 'r']],
  tri: [['w', 'Base of the triangle', 'b'], ['h', 'Height of the triangle', 'h'], ['l', 'Length', 'l']],
};
const FORMULA: Record<Kind, { v: Markup; s: Markup; idea: string }> = {
  box: { v: 'V = l · w · h', s: 'S = 2(l w + l h + w h)', idea: 'A box is its floor, l × w, stacked up h high. Its outside is three pairs of rectangles.' },
  cyl: { v: 'V = π r^2 h', s: 'S = 2π r^2 + 2π r h', idea: 'A cylinder is a circle stacked up h high. Unroll the side and it’s a rectangle: as wide as the way around, 2πr.' },
  cone: { v: 'V = {1/3} π r^2 h', s: 'S = π r^2 + π r l', idea: 'A cone holds exactly **a third** of the cylinder around it.' },
  pyr: { v: 'V = {1/3} l w h', s: 'S = "base" + "four triangles"', idea: 'A pyramid holds exactly **a third** of the box around it.' },
  sph: { v: 'V = {4/3} π r^3', s: 'S = 4π r^2', idea: 'A ball’s skin is exactly **four** circles of the same radius.' },
  tri: { v: 'V = {1/2} b h · l', s: 'S = 2 · "triangle" + "three rectangles"', idea: 'Any prism is its end shape, stretched along its length.' },
};
type D = Record<string, Rational>;
const br = (r: Rational) => (r.isInteger() ? fmtR(r) : `(${fmtR(r)})`);

/** The volume as (exact number) × π or plain. */
function volume(k: Kind, d: D): { r: Rational; pi: boolean; eq: Markup } {
  const { l, w, h, r } = d;
  switch (k) {
    case 'box': return { r: l.mul(w).mul(h), pi: false, eq: `${fmtR(l)} · ${fmtR(w)} · ${fmtR(h)}` };
    case 'cyl': return { r: r.mul(r).mul(h), pi: true, eq: `π · ${br(r)}^2 · ${fmtR(h)}` };
    case 'cone': return { r: r.mul(r).mul(h).div(R(3)), pi: true, eq: `{1/3} · π · ${br(r)}^2 · ${fmtR(h)}` };
    case 'pyr': return { r: l.mul(w).mul(h).div(R(3)), pi: false, eq: `{1/3} · ${fmtR(l)} · ${fmtR(w)} · ${fmtR(h)}` };
    case 'sph': return { r: r.mul(r).mul(r).mul(R(4, 3)), pi: true, eq: `{4/3} · π · ${br(r)}^3` };
    case 'tri': return { r: w.mul(h).mul(l).div(R(2)), pi: false, eq: `{1/2} · ${fmtR(w)} · ${fmtR(h)} · ${fmtR(l)}` };
  }
}
const amount = (r: Rational, pi: boolean): Markup => (pi ? piM(r) : neatR(r));
const value = (r: Rational, pi: boolean) => r.toNumber() * (pi ? Math.PI : 1);
/** "= 12π ≈ 37.7", or just "= 60". */
const both = (r: Rational, pi: boolean): Markup => `= ${amount(r, pi)}${pi ? ` ≈ ${n(value(r, pi))}` : ''}`;

function meshOf(k: Kind, d: Record<string, number>, text: Record<string, string>, found?: string): Mesh {
  const { l, w, h, r } = d;
  const t = (key: string) => ({ text: text[key], found: key === found });
  switch (k) {
    case 'box': return { faces: box(l, w, h), marks: [{ from: [-l / 2, 0, w / 2], to: [l / 2, 0, w / 2], ...t('l') }, { from: [l / 2, 0, w / 2], to: [l / 2, 0, -w / 2], ...t('w') }, { from: [l / 2, 0, w / 2], to: [l / 2, h, w / 2], ...t('h') }] };
    case 'cyl': return { faces: cylinder(r, h), marks: [{ from: [0, h, 0], to: [r, h, 0], ...t('r') }, { from: [0, 0, 0], to: [0, h, 0], dash: true, ...t('h') }] };
    case 'cone': return { faces: cone(r, h), marks: [{ from: [0, 0, 0], to: [r, 0, 0], dash: true, ...t('r') }, { from: [0, 0, 0], to: [0, h, 0], dash: true, ...t('h') }] };
    case 'pyr': return { faces: pyramid(l, w, h), marks: [{ from: [-l / 2, 0, w / 2], to: [l / 2, 0, w / 2], ...t('l') }, { from: [l / 2, 0, w / 2], to: [l / 2, 0, -w / 2], ...t('w') }, { from: [0, 0, 0], to: [0, h, 0], dash: true, ...t('h') }] };
    case 'sph': return { faces: ball(r), marks: [{ from: [0, 0, 0], to: [r, 0, 0], dash: true, ...t('r') }] };
    case 'tri': return { faces: wedge(w, h, l), marks: [{ from: [0, 0, l / 2], to: [w, 0, l / 2], ...t('w') }, { from: [0, 0, l / 2], to: [0, h, l / 2], ...t('h') }, { from: [w, 0, l / 2], to: [w, 0, -l / 2], ...t('l') }] };
  }
}
/** Very thin or very tall solids are drawn a bit less so, or there'd be nothing to see. */
function drawn(d: Record<string, number>): Record<string, number> {
  const big = Math.max(...Object.values(d));
  return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Math.max(v, big * 0.12)]));
}
const numsOf = (d: D) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.toNumber()]));
const textsOf = (d: Record<string, number>) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, np(Number(v.toPrecision(4)))]));

const readDims = (i: Inputs, k: Kind, skip?: string): D => {
  const d: D = {};
  for (const [key, label] of DIMS[k]) {
    if (key === skip) continue;
    d[key] = rat(i, key, `the ${label.toLowerCase()}`);
    if (d[key].toNumber() <= 0) fail(`${cap(`the ${label.toLowerCase()}`)} has to be more than 0.`, key);
  }
  return d;
};

function measure(i: Inputs): KitOk {
  const k = choiceOf(SHAPE, i) as Kind;
  const name = SHAPES.find((s) => s.id === k)!.label;
  const d = readDims(i, k);
  const { l, w, h, r } = d;
  const { steps, add } = stepList();
  const V = volume(k, d);
  add('Volume', `${FORMULA[k].v} = ${V.eq} ${both(V.r, V.pi)}`, k === 'cone' || k === 'pyr' ? 'A third of the straight-sided solid around it.' : undefined, 'v');
  let S = 0;
  let SM: Markup;
  let slant = 0;
  const asks: KitOk['asks'] = [];
  asks.push(askPick({ id: 'f', teach: FORMULA[k].idea, prompt: `Which one is the volume of a ${name.toLowerCase()}?`, options: [plain(FORMULA[k].v), ...(Object.keys(FORMULA) as Kind[]).filter((q) => q !== k).map((q) => plain(FORMULA[q].v))].slice(0, 4), why: k === 'cone' || k === 'pyr' ? 'It comes to a point, so there’s a third.' : k === 'sph' ? 'It’s the only one with a radius cubed.' : 'The end shape, times how far it goes.', after: FORMULA[k].v }));
  asks.push(askNum({ id: 'v', teach: 'Put the numbers in.', prompt: `What’s the volume?${V.pi ? ' (With π or as a decimal.)' : ''}`, answer: value(V.r, V.pi), places: 1, calc: plain(V.eq).replace(/·/g, '×'), slip: k === 'cone' || k === 'pyr' ? [[value(V.r, V.pi) * 3, 'That’s the solid around it. Take a third.']] : [], why: `${plain(V.eq)}.`, after: `V ${both(V.r, V.pi)}` }));
  const surface = (r2: Rational, pi: boolean, title: string, eq: Markup, note?: string) => {
    S = value(r2, pi);
    SM = amount(r2, pi);
    add(title, `${eq} ${both(r2, pi)}`, note, 's');
  };
  SM = '';
  switch (k) {
    case 'box': surface(l.mul(w).add(l.mul(h)).add(w.mul(h)).mul(R(2)), false, 'Surface: three pairs of faces', `S = 2(${fmtR(l.mul(w))} + ${fmtR(l.mul(h))} + ${fmtR(w.mul(h))})`); break;
    case 'cyl': surface(r.mul(r).add(r.mul(h)).mul(R(2)), true, 'Surface: two circles and the side, unrolled', `S = 2π · ${br(r)}^2 + 2π · ${fmtR(r)} · ${fmtR(h)}`); break;
    case 'sph': surface(r.mul(r).mul(R(4)), true, 'Surface: four circles', `S = 4π · ${br(r)}^2`); break;
    case 'cone': {
      const s2 = r.mul(r).add(h.mul(h));
      slant = Math.sqrt(s2.toNumber());
      add('Slant height, by Pythagoras', `l = √{${br(r)}^2 + ${br(h)}^2} = √{${fmtR(s2)}} ${eqn(slant)}`, 'The side’s length from the point down to the edge, not the height.', 'sl');
      S = Math.PI * r.toNumber() * (r.toNumber() + slant);
      const whole = Number.isInteger(Number(slant.toFixed(9))) ? r.mul(r).add(r.mul(R(Math.round(slant)))) : null;
      SM = whole ? piM(whole) : n(S);
      add('Surface: the base and the side', `S = π · ${br(r)}^2 + π · ${fmtR(r)} · ${n(slant)} ${whole ? both(whole, true) : eqn(S)}`, undefined, 's');
      break;
    }
    case 'pyr': {
      const [ln, wn, hn] = [l, w, h].map((q) => q.toNumber());
      const [s1, s2] = [Math.hypot(hn, wn / 2), Math.hypot(hn, ln / 2)];
      const same = l.equals(w);
      slant = s1;
      add(same ? 'Slant height, by Pythagoras' : 'Two slant heights, by Pythagoras', same ? `√{${br(h)}^2 + ${n(wn / 2)}^2} ${eqn(s1)}` : `√{${br(h)}^2 + ${n(wn / 2)}^2} ${eqn(s1)},   √{${br(h)}^2 + ${n(ln / 2)}^2} ${eqn(s2)}`, 'How tall each triangle is, measured up the slope.', 'sl');
      S = ln * wn + ln * s1 + wn * s2;
      SM = n(S);
      add('Surface: the base and four triangles', same ? `S = ${n(ln)}^2 + 4 · {1/2} · ${n(ln)} · ${n(s1)} ${eqn(S)}` : `S = ${n(ln)} · ${n(wn)} + ${n(ln)} · ${n(s1)} + ${n(wn)} · ${n(s2)} ${eqn(S)}`, same ? undefined : 'The triangles come in two matching pairs.', 's');
      break;
    }
    case 'tri': {
      const [wn, hn, ln] = [w, h, l].map((q) => q.toNumber());
      slant = Math.hypot(wn, hn);
      add('The sloping side, by Pythagoras', `√{${br(w)}^2 + ${br(h)}^2} ${eqn(slant)}`, 'Taking the end to be a right triangle.', 'sl');
      S = wn * hn + (wn + hn + slant) * ln;
      SM = n(S);
      add('Surface: two triangles and three rectangles', `S = 2 · {1/2} · ${fmtR(w)} · ${fmtR(h)} + (${fmtR(w)} + ${fmtR(h)} + ${n(slant)}) · ${fmtR(l)} ${eqn(S)}`, undefined, 's');
    }
  }
  if (slant) asks.push(askNum({ id: 'sl', teach: k === 'tri' ? 'For the outside you need the sloping side too. The end is a right triangle, so use Pythagoras.' : 'The side is measured **up the slope**, not straight up. The height and half the base make a right triangle with it.', prompt: k === 'tri' ? 'How long is the sloping side?' : 'What’s the slant height?', answer: slant, places: 1, why: 'By Pythagoras.', after: `"slant" ${eqn(slant)}` }));
  asks.push(askNum({ id: 's', teach: `Now the outside: ${{ box: 'three pairs of matching faces', cyl: 'two circles, and a side that unrolls into a rectangle', cone: 'the circle underneath, plus the side, πrl', pyr: 'the base plus four triangles', sph: 'exactly four circles', tri: 'two triangles and three rectangles' }[k]}.`, prompt: 'What’s the surface area?', answer: S, places: 1, why: `${plain(SM)}.`, after: `S ${/≈/.test(steps[steps.length - 1].eq) && !/π/.test(SM) ? '≈' : '='} ${SM}` }));
  const nd = numsOf(d);
  const exactS = /π/.test(SM) || !/≈/.test(steps[steps.length - 1].eq);
  const answer = `V = ${amount(V.r, V.pi)},  S ${exactS ? '=' : '≈'} ${SM}`;
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), answerSize: 'lg', steps, label: `${name}: ${DIMS[k].map(([key, , letter]) => `${letter} = ${np(nd[key])}`).join(', ')}`,
    caption: V.pi ? `About ${np(value(V.r, V.pi))} cubic units inside, and ${np(S)} square units outside.` : 'Volume in cubic units, surface in square units.',
    figure: <Solid mesh={meshOf(k, drawn(nd), textsOf(nd))} label={name} />,
    quantities: [{ key: 'V', label: 'Volume', symbol: 'V', value: value(V.r, V.pi) }, { key: 'S', label: 'Surface area', symbol: 'S', value: S }],
    asks,
    guide: { goal: `Find how much the ${name.toLowerCase()} holds, and how much would cover it.`, idea: FORMULA[k].idea, plan: ['Volume: put the sizes in the formula.', 'Surface: add up every face.'], watch: [...(k === 'sph' || k === 'cyl' || k === 'cone' ? ['Radius, not diameter: halve it if you were given the whole width.'] : []), 'Volume is in cubic units, surface in square units.'], check: k === 'sph' ? 'It should take up a bit over half of the box around it.' : k === 'cone' || k === 'pyr' ? 'It should be a third of the box or cylinder around it.' : 'Picture filling it with 1 × 1 × 1 cubes.' },
  };
}

const missOf = (k: Kind, i: Inputs) => (DIMS[k].some(([key]) => key === i.c_miss) ? i.c_miss : DIMS[k][DIMS[k].length - 1][0]);
const missField = (k: Kind): KitField => ({ kind: 'choice', key: 'c_miss', label: 'Find', options: [...DIMS[k]].reverse().map(([id, label]) => ({ id, label })) });

function missing(i: Inputs): KitOk {
  const k = choiceOf(SHAPE, i) as Kind;
  const name = SHAPES.find((s) => s.id === k)!.label;
  const m = missOf(k, i);
  const [, label, letter] = DIMS[k].find(([key]) => key === m)!;
  const V = num(i, 'V', 'the volume', { above: 0 });
  const d = numsOf(readDims(i, k, m));
  const pi = k === 'cyl' || k === 'cone' || k === 'sph';
  const third = k === 'cone' || k === 'pyr' ? 1 / 3 : k === 'sph' ? 4 / 3 : k === 'tri' ? 1 / 2 : 1;
  const power = m !== 'r' ? 1 : k === 'sph' ? 3 : 2;
  let known = third * (pi ? Math.PI : 1);
  const bits: Markup[] = [...(third !== 1 ? [k === 'sph' ? '{4/3}' : k === 'tri' ? '{1/2}' : '{1/3}'] : []), ...(pi ? ['π'] : [])];
  for (const [key] of DIMS[k]) {
    if (key === m) continue;
    known *= key === 'r' ? d[key] ** 2 : d[key];
    bits.push(key === 'r' ? `${n(d[key])}^2` : n(d[key]));
  }
  const p = V / known;
  const out = p ** (1 / power);
  const { steps, add } = stepList();
  const L = `${letter}${power > 1 ? `^${power}` : ''}`;
  add('Put in what you know', `${n(V)} = ${bits.join(' · ')} · ${L}`, `From ${plain(FORMULA[k].v)}.`, 'known');
  add('Multiply the known parts', `${n(V)} = ${n(known)} · ${L}`, undefined, 'known');
  add('Divide', `${L} = {${n(V)}/${n(known)}} ${eqn(p)}`, undefined, power > 1 ? 'pow' : 'out');
  if (power > 1) add(power === 2 ? 'Take the square root' : 'Take the cube root', `${letter} = ${power === 2 ? '√' : '""^3√'}{${n(p)}} ${eqn(out)}`, undefined, 'out');
  const answer = `${letter} ${eqn(out)}`;
  const all = { ...d, [m]: out };
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `${name} with volume ${np(V)}: find the ${label.toLowerCase()}`,
    caption: `The ${label.toLowerCase()} is ${out === Math.round(out) ? '' : 'about '}${np(out)}.`,
    figure: <Solid mesh={meshOf(k, drawn(all), textsOf(all), m)} label={name} />,
    quantities: [{ key: m, label, symbol: letter, value: out }],
    asks: [
      askNum({ id: 'known', teach: `Write the volume formula, then put in everything you know: ${plain(FORMULA[k].v)}.`, prompt: 'What do the known numbers multiply to?', context: `${n(V)} = ${bits.join(' · ')} · ${L}`, answer: known, places: 2, calc: plain(bits.join(' × ')), why: `So ${np(V)} = ${np(known)} × ${plain(L)}.`, after: `${n(V)} = ${n(known)} · ${L}` }),
      ...(power > 1 ? [askNum({ id: 'pow', teach: 'Divide both sides by that.', prompt: `What’s ${plain(L)}?`, answer: p, places: 1, why: `${np(V)} ÷ ${np(known)}.`, after: `${L} ${eqn(p)}` })] : []),
      askNum({ id: 'out', teach: power > 1 ? `That’s the radius ${power === 2 ? 'squared' : 'cubed'}, so take the ${power === 2 ? 'square' : 'cube'} root.` : 'Divide both sides by that.', prompt: `What’s the ${label.toLowerCase()}?`, answer: out, places: 1, why: `${plain(answer)}.`, after: answer }),
    ],
    guide: { goal: `Work back from the volume to the ${label.toLowerCase()}.`, idea: 'Write the volume formula with every number you know in it. One letter is left: solve for it.', plan: ['Write the formula.', 'Multiply the known parts together.', 'Divide.', ...(power > 1 ? ['Take the root.'] : [])], watch: power > 1 ? ['Don’t stop at r squared or cubed.'] : [], check: 'Put your answer into the volume formula: you should get the volume back.' },
  };
}

// ─── Two solids joined ─────────────────────────────────────────────────

const COMBOS = [
  { id: 'silo', label: 'Silo', title: 'A cylinder with half a ball on top', parts: [['cyl', 1], ['sph', 0.5]] },
  { id: 'cream', label: 'Ice cream', title: 'A cone with half a ball on top', parts: [['cone', 1], ['sph', 0.5]] },
  { id: 'pill', label: 'Capsule', title: 'A cylinder with half a ball at each end', parts: [['cyl', 1], ['sph', 1]] },
  { id: 'pencil', label: 'Rocket', title: 'A cylinder with a cone on top', parts: [['cyl', 1], ['cone', 1]] },
  { id: 'house', label: 'House', title: 'A box with a pyramid on top', parts: [['box', 1], ['pyr', 1]] },
] as const;
const COMBO: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_combo', label: '', options: COMBOS.map(({ id, label, title }) => ({ id, label, title })) };
const comboFields = (id: string): KitField[] =>
  id === 'house'
    ? [{ kind: 'num', key: 'l', label: 'Length', placeholder: '8' }, { kind: 'num', key: 'w', label: 'Width', placeholder: '6' }, { kind: 'num', key: 'h', label: 'Wall height', placeholder: '5' }, { kind: 'num', key: 'h2', label: 'Roof height', placeholder: '3' }]
    : [{ kind: 'num', key: 'r', label: 'Radius', placeholder: '3' }, { kind: 'num', key: 'h', label: id === 'cream' ? 'Cone height' : id === 'pencil' ? 'Body height' : 'Straight part', placeholder: '10' }, ...(id === 'pencil' ? [{ kind: 'num', key: 'h2', label: 'Cone height', placeholder: '4' } as KitField] : [])];
function combo(i: Inputs): KitOk {
  const c = COMBOS.find((q) => q.id === choiceOf(COMBO, i))!;
  const d: D = {};
  for (const f of comboFields(c.id)) {
    d[f.key] = rat(i, f.key, `the ${f.label.toLowerCase()}`);
    if (d[f.key].toNumber() <= 0) fail(`${cap(`the ${f.label.toLowerCase()}`)} has to be more than 0.`, f.key);
  }
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const pi = c.id !== 'house';
  let total = R(0);
  c.parts.forEach(([k, times], j) => {
    const dims = j === 1 && d.h2 ? { ...d, h: d.h2 } : d;
    const v = volume(k, dims);
    const vr = times === 0.5 ? v.r.div(R(2)) : v.r;
    total = total.add(vr);
    const name = k === 'sph' ? (times === 1 ? 'two half balls: one whole ball' : 'half a ball') : `the ${SHAPES.find((s) => s.id === k)!.label.toLowerCase()}`;
    add(cap(name), `${times === 0.5 ? '{1/2} · ' : ''}${v.eq} ${both(vr, pi)}`, k === 'sph' && times === 1 ? 'The two round ends fit together into a whole ball.' : undefined, `p${j}`);
    asks.push(askNum({ id: `p${j}`, teach: j === 0 ? 'Break it into solids you know, and do them one at a time.' : `Now ${name}. ${plain(FORMULA[k].v)}${times === 0.5 ? ', then halve it' : ''}.`, prompt: `What’s the volume of ${name.replace(/^two half balls: /, '')}?${pi ? ' (With π or as a decimal.)' : ''}`, answer: value(vr, pi), places: 1, calc: `${times === 0.5 ? '0.5 × ' : ''}${plain(v.eq).replace(/·/g, '×')}`, why: `${plain(amount(vr, pi))}.`, after: `V${j ? '₂' : '₁'} ${both(vr, pi)}` }));
  });
  add('Add them', `V ${both(total, pi)}`, undefined, 'sum');
  asks.push(askNum({ id: 'sum', teach: 'Add the pieces.', prompt: 'What’s the volume altogether?', answer: value(total, pi), places: 1, why: `${plain(amount(total, pi))}.`, after: `V ${both(total, pi)}` }));
  const v = drawn(numsOf(d));
  const t = textsOf(numsOf(d));
  const mesh: Mesh = c.id === 'silo' ? { faces: [...cylinder(v.r, v.h, 0, undefined, [true, false]), ...ball(v.r, v.h, 'top', 'coral')], marks: [{ from: [0, 0, 0], to: [0, v.h, 0], text: t.h, dash: true }, { from: [0, v.h, 0], to: [v.r, v.h, 0], text: t.r, dash: true }] }
    : c.id === 'cream' ? { faces: [...cone(v.r, v.h, 0, undefined, false, true), ...ball(v.r, 0, 'top', 'coral')], marks: [{ from: [0, -v.h, 0], to: [0, 0, 0], text: t.h, dash: true }, { from: [0, 0, 0], to: [v.r, 0, 0], text: t.r, dash: true }] }
    : c.id === 'pill' ? { faces: [...ball(v.r, 0, 'bottom', 'coral'), ...cylinder(v.r, v.h, 0, undefined, [false, false]), ...ball(v.r, v.h, 'top', 'coral')], marks: [{ from: [0, 0, 0], to: [0, v.h, 0], text: t.h, dash: true }, { from: [0, v.h, 0], to: [v.r, v.h, 0], text: t.r, dash: true }] }
    : c.id === 'pencil' ? { faces: [...cylinder(v.r, v.h, 0, undefined, [true, false]), ...cone(v.r, v.h2, v.h, 'coral', false)], marks: [{ from: [0, 0, 0], to: [0, v.h, 0], text: t.h, dash: true }, { from: [0, v.h, 0], to: [0, v.h + v.h2, 0], text: t.h2, dash: true }, { from: [0, 0, 0], to: [v.r, 0, 0], text: t.r, dash: true }] }
    : { faces: [...box(v.l, v.w, v.h, 0, undefined, false), ...pyramid(v.l, v.w, v.h2, v.h, 'coral', false)], marks: [{ from: [-v.l / 2, 0, v.w / 2], to: [v.l / 2, 0, v.w / 2], text: t.l }, { from: [v.l / 2, 0, v.w / 2], to: [v.l / 2, 0, -v.w / 2], text: t.w }, { from: [v.l / 2, 0, v.w / 2], to: [v.l / 2, v.h, v.w / 2], text: t.h }, { from: [0, v.h, 0], to: [0, v.h + v.h2, 0], text: t.h2, dash: true }] };
  const answer = `V = ${amount(total, pi)}`;
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `${c.label}: ${c.title.toLowerCase()}`,
    caption: pi ? `About ${np(value(total, pi))} cubic units.` : undefined,
    figure: <Solid mesh={mesh} label={c.title} />,
    quantities: [{ key: 'V', label: 'Volume', symbol: 'V', value: value(total, pi) }],
    asks,
    guide: { goal: 'Find the volume of two solids joined together.', idea: 'Volumes just add. Split the shape where the solids meet, do each one, and add.', plan: ['Split it into solids you know.', 'Find each volume.', 'Add.'], watch: ['Half a ball is half of 4/3 πr³.', 'For **surface** area it’s different: the faces that touch don’t count.'], check: 'The total should be less than the smallest box it fits in.' },
  };
}

const field = ([key, label]: [string, string, string]): KitField => ({ kind: 'num', key, label, placeholder: { r: '3', h: '8', l: '6', w: '4' }[key] });
const dims = (r: Rng) => ({ l: String(int(r, 2, 12)), w: String(int(r, 2, 12)), h: String(int(r, 2, 14)), r: String(int(r, 2, 9)) });
const kit: KitDef = {
  modes: [
    { id: 'vol', label: 'Volume & surface', title: 'How much it holds, how much covers it', fields: (i) => [SHAPE, ...DIMS[choiceOf(SHAPE, i) as Kind].map(field)], solve: measure, examples: [{ c_shape: 'cyl', r: '3', h: '8' }, { c_shape: 'box', l: '6', w: '4', h: '5' }, { c_shape: 'cone', r: '3', h: '4' }, { c_shape: 'sph', r: '6' }, { c_shape: 'pyr', l: '6', w: '6', h: '4' }, { c_shape: 'tri', w: '3', h: '4', l: '10' }], make: (r, cur): Inputs => { const k = (cur.c_shape as Kind) || 'box'; const d = dims(r); if (k === 'cone' && r() < 0.6) { const [a, b] = pick(r, [[3, 4], [6, 8], [5, 12], [8, 15]]); d.r = String(a); d.h = String(b); } if (k === 'pyr' && r() < 0.6) d.w = d.l; return { c_shape: k, ...Object.fromEntries(DIMS[k].map(([key]) => [key, d[key as keyof typeof d]])) }; } },
    { id: 'miss', label: 'Missing size', title: 'From the volume back to a size', fields: (i) => { const k = choiceOf(SHAPE, i) as Kind; return [SHAPE, ...(DIMS[k].length > 1 ? [missField(k)] : []), { kind: 'num', key: 'V', label: 'Volume', placeholder: '300' }, ...DIMS[k].filter(([key]) => key !== missOf(k, i)).map(field)]; }, solve: missing, examples: [{ c_shape: 'cyl', c_miss: 'h', V: '300', r: '4' }, { c_shape: 'sph', V: '500' }, { c_shape: 'cone', c_miss: 'r', V: '150', h: '9' }, { c_shape: 'box', c_miss: 'h', V: '240', l: '8', w: '6' }], make: (r, cur): Inputs => { const k = (cur.c_shape as Kind) || 'box'; const m = missOf(k, cur); const d = dims(r); return { c_shape: k, c_miss: m, V: String(int(r, 6, 90) * 10), ...Object.fromEntries(DIMS[k].filter(([key]) => key !== m).map(([key]) => [key, d[key as keyof typeof d]])) }; } },
    { id: 'two', label: 'Two together', title: 'Silos, capsules, ice cream cones…', fields: (i) => [COMBO, ...comboFields(choiceOf(COMBO, i))], solve: combo, examples: [{ c_combo: 'silo', r: '3', h: '10' }, { c_combo: 'cream', r: '3', h: '9' }, { c_combo: 'pill', r: '2', h: '6' }, { c_combo: 'house', l: '8', w: '6', h: '5', h2: '3' }], make: (r, cur): Inputs => { const id = cur.c_combo || 'silo'; const d: Record<string, string> = { ...dims(r), h2: String(int(r, 2, 6)) }; return { c_combo: id, ...Object.fromEntries(comboFields(id).map((f) => [f.key, d[f.key]])) }; } },
  ],
  khan: [khan('unit', 'Solid geometry', 'https://www.khanacademy.org/math/geometry/hs-geo-solids')],
};
export default kit;
