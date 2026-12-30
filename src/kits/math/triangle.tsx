import { triangle as triThing } from '../../links/sets';
import type { Markup } from '../../math/markup';
import { askNum, askPick, eqn, fail, has, int, khan, n, np, num, pick, stepList, type Inputs, type KitField, type KitOk, type Rng } from '../kit';
import { Row } from '../figures';
import { DEG, TriFig, plain } from './geo';
import { complete, hasLetter, solveX } from './triangleX';

/**
 * Any triangle from three of its parts: the law of sines, the law of cosines,
 * and the case that makes two triangles. Shared by the Any triangle, Law of
 * sines, Law of cosines and Triangle area tools.
 */

export type S = 'a' | 'b' | 'c';
type A = 'A' | 'B' | 'C';
export const SIDES: S[] = ['a', 'b', 'c'];
export const up = (s: S) => s.toUpperCase() as A;
export const others = (s: S) => SIDES.filter((q) => q !== s) as [S, S];
export type Tri = Record<S | A, number>;

export const cosD = (d: number) => Math.cos(d / DEG);
export const sinD = (d: number) => Math.sin(d / DEG);
export const ang = (v: number): Markup => `${n(v)}°`;
/** Rounded the way it's written, so later lines match what's on the page. */
export const r4 = (v: number) => Number(v.toPrecision(4));

export type Kind = 'SSS' | 'SAS' | 'SSA' | 'ASA' | 'AAS';

/** The three parts that were typed, checked. */
export function readParts(i: Inputs) {
  const t: Partial<Tri> = {};
  for (const s of SIDES) if (has(i, s)) t[s] = num(i, s, `side ${s}`, { above: 0 });
  for (const s of SIDES) if (has(i, `${s}A`)) t[up(s)] = num(i, `${s}A`, `angle ${up(s)}`, { above: 0, max: 179.99 });
  const sides = SIDES.filter((s) => t[s] !== undefined);
  const angles = SIDES.filter((s) => t[up(s)] !== undefined);
  const count = sides.length + angles.length;
  if (count < 3) fail(count ? `That’s ${count} of the 3 parts UJI needs. Fill in ${3 - count === 1 ? 'one more' : 'two more'}.` : 'Fill in any three parts, with at least one side.', SIDES.find((s) => t[s] === undefined));
  if (count > 3) fail('Three parts are enough. Leave the ones you want to find empty.', angles.length ? `${angles[angles.length - 1]}A` : sides[sides.length - 1]);
  if (!sides.length) fail('Three angles only set the shape, not the size. Give at least one side.', 'a');
  const label = `Triangle with ${[...sides.map((s) => `${s} = ${np(t[s]!)}`), ...angles.map((s) => `${up(s)} = ${np(t[up(s)]!)}°`)].join(', ')}`;
  return { t, sides, angles, label };
}

/** Finds every part. `law` is the tool it was asked in, which says so if the numbers need the other law. */
export function solveTriangle(i: Inputs, law?: 'sines' | 'cosines'): KitOk {
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  // Parts with x in them: find x first, and carry on with numbers.
  const X = hasLetter(i) ? solveX(i, add, asks) : null;
  const { t, sides, angles, label } = X ? { t: { ...X.found[0].parts } as Partial<Tri>, sides: SIDES.filter((s) => X.found[0].parts[s] !== undefined), angles: SIDES.filter((s) => X.found[0].parts[up(s)] !== undefined), label: X.label } : readParts(i);
  const given: Partial<Tri> = X ? Object.fromEntries(X.plain.map((k) => [k, t[k]])) : { ...t };
  let second: Tri | null = null;
  let kind: Kind | 'x';

  const lastAngle = (first = false) => {
    const miss = SIDES.find((s) => t[up(s)] === undefined)!;
    const [p, q] = others(miss);
    const v = 180 - t[up(p)]! - t[up(q)]!;
    if (v <= 0) fail('Those two angles already make 180° or more, so the triangle never closes.', `${angles[angles.length - 1] ?? q}A`);
    t[up(miss)] = v;
    add(`Angle ${up(miss)}: the angles add to 180°`, `${up(miss)} = 180° - ${ang(t[up(p)]!)} - ${ang(t[up(q)]!)} = ${ang(v)}`, undefined, 'sum');
    asks.push(askNum({ id: 'sum', teach: first ? 'You know two angles, so the third is free: they always add to **180°**.' : 'The last angle is whatever’s left of **180°**.', prompt: `What’s angle ${up(miss)}, in degrees?`, answer: v, places: 1, why: `180 − ${np(t[up(p)]!)} − ${np(t[up(q)]!)} ${plain(eqn(v))}.`, after: `${up(miss)} ${eqn(v)}°` }));
  };
  const sineSide = (s: S, k: S) => {
    const v = (t[k]! * sinD(t[up(s)]!)) / sinD(t[up(k)]!);
    t[s] = v;
    add(`Side ${s}: law of sines`, `{${s}/sin ${ang(t[up(s)]!)}} = {${n(t[k]!)}/sin ${ang(t[up(k)]!)}},  ${s} = {${n(t[k]!)} · sin ${ang(t[up(s)]!)}/sin ${ang(t[up(k)]!)}} ${eqn(v)}`, 'Each side over the sine of the angle across from it is the same number.', `side${s}`);
    asks.push(askNum({ id: `side${s}`, teach: `**Law of sines**: every side divided by the sine of its opposite angle gives the same number. You know the pair ${k} and ${up(k)}.`, prompt: `What’s side ${s}?`, context: `${s} = {${n(t[k]!)} · sin ${ang(t[up(s)]!)}/sin ${ang(t[up(k)]!)}}`, answer: v, places: 1, calc: `${np(t[k]!)} × sin(${np(t[up(s)]!)}) ÷ sin(${np(t[up(k)]!)})`, why: `${s} ${plain(eqn(v))}.`, after: `${s} ${eqn(v)}` }));
  };
  const cosAngle = (s: S, first: boolean) => {
    const [p, q] = others(s);
    const c = (t[p]! ** 2 + t[q]! ** 2 - t[s]! ** 2) / (2 * t[p]! * t[q]!);
    const v = Math.acos(Math.max(-1, Math.min(1, c))) * DEG;
    t[up(s)] = v;
    add(`Angle ${up(s)}: law of cosines, turned around`, `cos ${up(s)} = {${p}^2 + ${q}^2 - ${s}^2/2${p}${q}} = {${n(t[p]!)}^2 + ${n(t[q]!)}^2 - ${n(t[s]!)}^2/2 · ${n(t[p]!)} · ${n(t[q]!)}} ${eqn(c)}`, first ? `Start with the angle across from the longest side, ${s}: it’s the only one that could be over 90°.` : undefined, `cos${s}`);
    add(`Undo the cosine`, `${up(s)} = cos^{-1}(${n(r4(c))}) ${eqn(v)}°`, undefined, `ang${s}`);
    asks.push(askNum({ id: `cos${s}`, teach: first ? `Three sides, no angles: only the **law of cosines** can start. It’s Pythagoras with a correction, turned around to give the angle. Use the longest side, ${s}, first.` : 'Same again for the next angle.', prompt: `What’s cos ${up(s)}?`, context: `cos ${up(s)} = {${p}^2 + ${q}^2 - ${s}^2/2${p}${q}}`, answer: c, places: 2, calc: `(${np(t[p]!)}² + ${np(t[q]!)}² − ${np(t[s]!)}²) ÷ (2 × ${np(t[p]!)} × ${np(t[q]!)})`, why: `The top is ${np(t[p]! ** 2 + t[q]! ** 2 - t[s]! ** 2)} and the bottom is ${np(2 * t[p]! * t[q]!)}.`, after: `cos ${up(s)} ${eqn(c)}` }));
    asks.push(askNum({ id: `ang${s}`, teach: 'Undo the cosine with cos⁻¹ to get the angle.', prompt: `What’s angle ${up(s)}, in degrees?`, answer: v, places: 1, calc: `cos⁻¹(${np(r4(c))})`, why: `${c < 0 ? 'The cosine is negative, so the angle is over 90°.' : 'The cosine is positive, so the angle is under 90°.'}`, after: `${up(s)} ${eqn(v)}°` }));
  };

  if (X) {
    kind = 'x';
    if (angles.length === 2) lastAngle();
    else if (angles.length < 2) {
      // Three sides and an angle: the shorter of the other two sides has an angle under 90°.
      const k = angles[0];
      const [p, q] = others(k);
      const small = t[p]! <= t[q]! ? p : q;
      const sin = (t[small]! * sinD(t[up(k)]!)) / t[k]!;
      t[up(small)] = Math.asin(Math.min(1, sin)) * DEG;
      add(`Angle ${up(small)}: law of sines`, `sin ${up(small)} = {${n(t[small]!)} · sin ${ang(t[up(k)]!)}/${n(t[k]!)}} ${eqn(sin)},  ${up(small)} ${eqn(t[up(small)]!)}°`, `${small} is the shorter of the two sides, so its angle has to be under 90°.`, 'small');
      asks.push(askNum({ id: 'small', teach: `${k} and ${up(k)} are a full pair, so the law of sines gets another angle. Go for the one across from the **shorter** side: it can’t be over 90°.`, prompt: `What’s angle ${up(small)}, in degrees?`, answer: t[up(small)]!, places: 1, calc: `sin⁻¹(${np(t[small]!)} × sin(${np(t[up(k)]!)}) ÷ ${np(t[k]!)})`, why: `sin ${up(small)} ${plain(eqn(sin))}.`, after: `${up(small)} ${eqn(t[up(small)]!)}°` }));
      lastAngle();
    }
    if (sides.length) for (const s of SIDES) if (t[s] === undefined) sineSide(s, sides[0]);
    if (X.found[1]) second = complete(X.found[1].parts);
    if (!sides.length) Object.assign(t, complete(t));
  } else if (sides.length === 3) {
    kind = 'SSS';
    const longest = [...SIDES].sort((p, q) => t[q]! - t[p]!)[0];
    const [p, q] = others(longest);
    if (t[longest]! >= t[p]! + t[q]!) fail(`Those sides can’t meet: ${p} + ${q} is only ${np(t[p]! + t[q]!)}, and ${longest} is ${np(t[longest]!)}.`, longest);
    cosAngle(longest, true);
    cosAngle(t[p]! >= t[q]! ? p : q, false);
    lastAngle();
  } else if (sides.length === 2 && others(angles[0]).every((s) => sides.includes(s))) {
    kind = 'SAS';
    const s = angles[0];
    const [p, q] = others(s);
    const sq = t[p]! ** 2 + t[q]! ** 2 - 2 * t[p]! * t[q]! * cosD(t[up(s)]!);
    t[s] = Math.sqrt(sq);
    add(`Side ${s}: law of cosines`, `${s}^2 = ${p}^2 + ${q}^2 - 2${p}${q} · cos ${up(s)} = ${n(t[p]!)}^2 + ${n(t[q]!)}^2 - 2 · ${n(t[p]!)} · ${n(t[q]!)} · cos ${ang(t[up(s)]!)} ${eqn(sq)}`, 'The angle sits between the two sides you know, which is just what this law needs.', 'sq');
    add('Take the square root', `${s} = √{${n(sq)}} ${eqn(t[s]!)}`, undefined, 'root');
    asks.push(askNum({ id: 'sq', teach: 'Two sides and the angle **between** them: use the **law of cosines**. It’s a² + b² like Pythagoras, minus a bit because the angle isn’t 90°.', prompt: `What’s ${s} squared?`, context: `${s}^2 = ${p}^2 + ${q}^2 - 2${p}${q} · cos ${up(s)}`, answer: sq, places: 1, calc: `${np(t[p]!)}² + ${np(t[q]!)}² − 2 × ${np(t[p]!)} × ${np(t[q]!)} × cos(${np(t[up(s)]!)})`, slip: [[t[p]! ** 2 + t[q]! ** 2, 'That’s just Pythagoras. Take off 2 × both sides × the cosine too.']], why: `${np(t[p]! ** 2 + t[q]! ** 2)} minus ${np(r4(2 * t[p]! * t[q]! * cosD(t[up(s)]!)))}.`, after: `${s}^2 ${eqn(sq)}` }));
    asks.push(askNum({ id: 'root', teach: 'That’s the square. Take the root.', prompt: `So what’s side ${s}?`, answer: t[s]!, places: 1, why: `√${np(sq)} ${plain(eqn(t[s]!))}.`, after: `${s} ${eqn(t[s]!)}` }));
    // The smaller of the two left has to be under 90°, so the inverse sine is safe.
    const small = t[p]! <= t[q]! ? p : q;
    const sin = (t[small]! * sinD(t[up(s)]!)) / t[s]!;
    t[up(small)] = Math.asin(Math.min(1, sin)) * DEG;
    add(`Angle ${up(small)}: law of sines`, `sin ${up(small)} = {${n(t[small]!)} · sin ${ang(t[up(s)]!)}/${n(t[s]!)}} ${eqn(sin)},  ${up(small)} ${eqn(t[up(small)]!)}°`, `${small} is the shorter of the two sides, so its angle has to be under 90°.`, 'small');
    asks.push(askNum({ id: 'small', teach: `Now there’s a full pair (${s} and ${up(s)}), so the law of sines works. Find the angle across from the **shorter** side: it can’t be over 90°, so sin⁻¹ won’t trick you.`, prompt: `What’s angle ${up(small)}, in degrees?`, answer: t[up(small)]!, places: 1, calc: `sin⁻¹(${np(t[small]!)} × sin(${np(t[up(s)]!)}) ÷ ${np(t[s]!)})`, why: `sin ${up(small)} ${plain(eqn(sin))}.`, after: `${up(small)} ${eqn(t[up(small)]!)}°` }));
    lastAngle();
  } else if (sides.length === 2) {
    kind = 'SSA';
    const k = angles[0]; // the full pair: side and its angle
    const s = sides.find((q) => q !== k)!;
    const raw = (t[s]! * sinD(t[up(k)]!)) / t[k]!;
    const sin = Math.abs(raw - 1) < 1e-9 ? 1 : raw; // just reaching is a right angle
    add(`Angle ${up(s)}: law of sines`, `sin ${up(s)} = {${n(t[s]!)} · sin ${ang(t[up(k)]!)}/${n(t[k]!)}} ${eqn(sin)}`, 'The angle isn’t between the sides, so there may be two triangles, one, or none.', 'sin');
    if (sin > 1 + 1e-9) fail(`Side ${k} is too short to reach: sin ${up(s)} would have to be ${np(r4(sin))}, and sine never goes past 1. No such triangle.`, k);
    const one = Math.asin(Math.min(1, sin)) * DEG;
    const two = 180 - one;
    const both = two + t[up(k)]! < 180 - 1e-7 && Math.abs(two - one) > 1e-7;
    if (one + t[up(k)]! >= 180) fail(`With angle ${up(k)} = ${np(t[up(k)]!)}°, side ${k} has to be the longest. No such triangle.`, k);
    t[up(s)] = one;
    add(both ? 'Two angles have that sine' : 'Undo the sine', both ? `${up(s)} ${eqn(one)}°  "or"  180° - ${n(one)}° = ${n(two)}°` : `${up(s)} = sin^{-1}(${n(r4(sin))}) ${eqn(one)}°`, both ? `Both leave room for a third angle, so there are two triangles.` : Math.abs(one - 90) < 1e-7 ? 'It just reaches: a right angle, and only one triangle.' : `180° − ${np(one)}° = ${np(two)}° is too big with ${np(t[up(k)]!)}° already there, so there’s only one triangle.`, 'amb');
    asks.push(askNum({ id: 'sin', teach: `You know a full pair, ${k} and ${up(k)}, so use the **law of sines**.`, prompt: `What’s sin ${up(s)}?`, context: `sin ${up(s)} = {${s} · sin ${up(k)}/${k}}`, answer: sin, places: 2, calc: `${np(t[s]!)} × sin(${np(t[up(k)]!)}) ÷ ${np(t[k]!)}`, why: `It’s ${sin <= 1 ? 'no more than 1, so there is a triangle' : ''}.`, after: `sin ${up(s)} ${eqn(sin)}` }));
    asks.push(askPick({ id: 'amb', teach: `sin⁻¹ gives ${np(one)}°. But ${np(two)}° has the **same sine**. It counts too, if there’s room left for a third angle.`, prompt: `Angle ${up(k)} is ${np(t[up(k)]!)}°. How many triangles are there?`, options: both ? ['Two', 'One', 'None'] : ['One', 'Two', 'None'], why: both ? `${np(two)}° + ${np(t[up(k)]!)}° is under 180°, so both work.` : `${np(two)}° + ${np(t[up(k)]!)}° leaves no room for a third angle.`, after: both ? `${up(s)} ${eqn(one)}°  "or"  ${n(two)}°` : `${up(s)} ${eqn(one)}°` }));
    lastAngle();
    const last = SIDES.find((q) => t[q] === undefined)!;
    sineSide(last, k);
    if (both) {
      const c2 = 180 - two - t[up(k)]!;
      const l2 = (t[k]! * sinD(c2)) / sinD(t[up(k)]!);
      second = { ...t, [up(s)]: two, [up(last)]: c2, [last]: l2 } as Tri;
      add('The second triangle', `${up(last)} = 180° - ${ang(two)} - ${ang(t[up(k)]!)} = ${ang(c2)},  ${last} = {${n(t[k]!)} · sin ${ang(c2)}/sin ${ang(t[up(k)]!)}} ${eqn(l2)}`, `The same steps with ${up(s)} = ${np(two)}°.`);
    }
  } else {
    kind = others(sides[0]).every((s) => angles.includes(s)) ? 'ASA' : 'AAS';
    lastAngle(true);
    const k = sides[0];
    for (const s of others(k)) sineSide(s, k);
  }

  const T = t as Tri;
  /** Three angles and no side: the shape is known, but not its size. */
  const shapeOnly = !!X && !sides.length;
  const first = kind === 'x' ? law : kind === 'SSS' || kind === 'SAS' ? 'cosines' : 'sines';
  const parts = { x: '', SSS: 'three sides', SAS: 'two sides and the angle between them', SSA: 'two sides and an angle that isn’t between them', ASA: 'two angles and a side', AAS: 'two angles and a side' }[kind];
  const switched = law && law !== first ? ` That starts with the law of ${first}, so UJI used it.` : '';
  const all = (shapeOnly ? ['A', 'B', 'C'] : [...SIDES, 'A', 'B', 'C']) as (S | A)[];
  const missing = all.filter((k) => given[k] === undefined);
  const list = (q: Tri) => (X ? `${X.v} ${eqn(X.found[q === second ? 1 : 0].x)},  ` : '') + missing.map((k) => `${k} ${eqn(q[k])}${k < 'a' ? '°' : ''}`).join(',  ');
  const area = (q: Tri) => 0.5 * q.a * q.b * sinD(q.C);
  const answer = list(T);
  const mark = (q: Tri) => Object.fromEntries(all.map((k) => [k, { text: `${np(r4(q[k]))}${k < 'a' ? '°' : ''}`, found: given[k] === undefined }]));
  const draw = (q: Tri, name: string, small = false) => <TriFig {...q} marks={mark(q)} label={name} span={second ? Math.max(T.a, T.b, T.c, second.a, second.b, second.c) : undefined} w={small ? 230 : 300} h={190} />;
  return {
    ok: true,
    answer: second ? `"Two triangles"` : answer,
    answerPlain: second ? `${plain(list(T)).replace(/\s+/g, ' ')}; or ${plain(list(second)).replace(/\s+/g, ' ')}` : plain(answer).replace(/\s+/g, ' '),
    answerSize: 'lg', steps, label,
    details: shapeOnly ? undefined : [...(second ? [{ label: 'First', value: list(T) }, { label: 'Second', value: list(second) }] : []), { label: second ? 'Areas' : 'Area', value: `${n(r4(area(T)))}${second ? `,  ${n(r4(area(second)))}` : ''}` }, ...(second ? [] : [{ label: 'Perimeter', value: n(r4(T.a + T.b + T.c)) }])],
    figure: second ? <Row>{draw(T, 'The first triangle', true)}{draw(second, 'The second triangle', true)}</Row> : draw(T, 'The triangle, drawn to scale'),
    caption: X ? (second ? `Two values of ${X.v} work, and each makes its own triangle.` : shapeOnly ? 'Three angles set the shape but not the size. Add a side to get the lengths.' : `Found ${X.v} first, then the rest of the triangle.`) : (second ? 'Both have the parts you gave. The short side can swing to two places.' : `${kind}: ${parts}.`) + switched,
    things: [triThing(shapeOnly ? { A: T.A, B: T.B, C: T.C } : { ...T }), ...(second ? [triThing({ ...second }, 'The other triangle', 'tri2')] : [])],
    quantities: [...(X ? [{ key: 'x', label: X.v, symbol: X.v, value: X.found[0].x }] : []), ...(shapeOnly ? [] : SIDES.map((s) => ({ key: s as string, label: `Side ${s}`, symbol: s as string, value: T[s] }))), ...SIDES.map((s) => ({ key: up(s), label: `Angle ${up(s)}`, symbol: up(s), value: T[up(s)], unit: '°', dim: 'angle' as const })), ...(shapeOnly ? [] : [{ key: 'area', label: 'Area', symbol: 'K', value: area(T) }])],
    asks,
    guide: X ? {
      goal: `Find ${X.v}, then every part of the triangle.`,
      idea: `${X.v} hides inside the parts, so you need **one equation with only ${X.v} in it**. All three angles: they add to 180°. Two sides and their angles: the law of sines. Three sides and an angle: the law of cosines.`,
      plan: [`Pick the rule that has every part with ${X.v} in it.`, `Solve for ${X.v}.`, 'Put it back into each expression.', 'Find whatever’s still missing.'],
      watch: [`${X.v} usually isn’t the answer: the question wants the angle or side it’s in.`, `Throw out any ${X.v} that makes a side or angle 0 or less.`],
      check: 'The three angles should add to 180°, and the longest side should be across from the biggest one.',
    } : {
      goal: 'Find every side and angle of the triangle.',
      idea: kind === 'SSS' || kind === 'SAS' ? 'The **law of cosines** is Pythagoras for any triangle: $c^2 = a^2 + b^2 - 2ab cos C$. If C is 90°, the extra piece disappears.' : 'The **law of sines**: $a / sin A = b / sin B = c / sin C$. Big sides face big angles, in just that proportion.',
      plan: kind === 'SSS' ? ['Use the law of cosines for the biggest angle.', 'Again for the next one.', 'The last angle finishes 180°.'] : kind === 'SAS' ? ['Law of cosines for the missing side.', 'Law of sines for the smaller angle.', 'The last angle finishes 180°.'] : kind === 'SSA' ? ['Law of sines for the angle.', 'Check if 180° − that angle fits too.', 'Finish the triangle (or both).'] : ['The third angle finishes 180°.', 'Law of sines for each missing side.'],
      watch: ['Lowercase sides are across from their capital angles.', 'The calculator has to be in degrees.', ...(kind === 'SSA' ? ['Two sides and an angle not between them can make two triangles.'] : [])],
      check: 'The longest side should be across from the biggest angle, and the shortest from the smallest.',
    },
  };
}

/** Angles in x that add to 180 (with a side), sides in x around a 60° or 120° angle, or sides in x with two angles. */
function makeX(r: Rng): Inputs {
  const way = int(r, 0, 2);
  const e = (m: number, c: number) => `${m === 1 ? '' : m}x${c ? ` ${c < 0 ? '-' : '+'} ${Math.abs(c)}` : ''}`;
  if (way === 0) {
    const x = int(r, 12, 34);
    const [A, B] = [int(r, 30, 80), int(r, 30, 75)];
    const [p, q, s] = [pick(r, [1, 2]), pick(r, [1, 2, 3]), pick(r, [1, 2])];
    return { aA: e(p, A - p * x), bA: e(q, B - q * x), cA: e(s, 180 - A - B - s * x), [pick(r, SIDES)]: String(int(r, 6, 24)) };
  }
  if (way === 1) {
    const [a, b, c, C] = pick(r, [[3, 5, 7, 120], [5, 8, 7, 60], [8, 3, 7, 60], [7, 8, 13, 120], [8, 15, 13, 60]] as const);
    const k = int(r, 1, 3);
    return { a: 'x', b: e(1, (b - a) * k), c: e(1, (c - a) * k), cA: String(C) };
  }
  const [A, B, x] = [int(r, 35, 80), int(r, 35, 80), int(r, 3, 12)];
  const a = int(r, 8, 20);
  return { aA: String(A), bA: String(B), a: e(1, a - x), b: e(2, Math.round((a * sinD(B)) / sinD(A)) - 2 * x) };
}

export function makeTriangle(r: Rng, kinds: readonly (Kind | 'SSA2')[], cur: Inputs = {}): Inputs {
  if (hasLetter(cur)) return makeX(r);
  const kind = pick(r, kinds);
  const s = () => String(int(r, 5, 20));
  if (kind === 'SSS') {
    const [a, b] = [int(r, 5, 15), int(r, 5, 15)];
    return { a: String(a), b: String(b), c: String(int(r, Math.abs(a - b) + 1, a + b - 1)) };
  }
  if (kind === 'SAS') {
    const at = pick(r, SIDES);
    const [p, q] = others(at);
    return { [p]: s(), [q]: s(), [`${at}A`]: String(int(r, 20, 140)) };
  }
  if (kind === 'ASA') return { aA: String(int(r, 25, 80)), bA: String(int(r, 25, 80)), c: s() };
  if (kind === 'AAS') return { aA: String(int(r, 25, 80)), bA: String(int(r, 25, 80)), a: s() };
  const b = int(r, 9, 20);
  const A = int(r, 25, 60);
  return { a: String(kind === 'SSA2' ? Math.min(b - 1, Math.ceil(b * sinD(A)) + 1) : b + int(r, 1, 5)), b: String(b), aA: String(A) };
}

export const TRI_FIELDS: KitField[] = SIDES.flatMap((k): KitField[] => [{ kind: 'num', key: k, label: `Side ${k}`, inPicture: true }, { kind: 'num', key: `${k}A`, label: `Angle ${up(k)}`, inPicture: true }]);
export const TRI_KHAN = [khan('unit', 'Law of sines and law of cosines', 'https://www.khanacademy.org/math/trigonometry/trig-with-general-triangles')];
