import { triangle as triThing } from '../../links/sets';
import { askNum, askPick, eqn, fail, has, int, n, np, num, pick, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { AllSix, TriPicture, Typed, partBox, sketch, typed } from '../triPicture';
import { figEdit } from '../../components/tools/problem/fields';
import { DEG, TriFig, plain } from './geo';
import { SIDES, TRI_FIELDS, TRI_KHAN, ang, cosD, makeTriangle, others, readParts, sinD, solveTriangle, up, type S, type Tri } from './triangle';
import { hasLetter } from './triangleX';

/** The area of a triangle with no height given: half ab sin C, Heron's formula, and working back from an area. */

const marks = (q: Tri, given: (k: string) => boolean) => Object.fromEntries([...SIDES, 'A', 'B', 'C'].map((k) => [k, { text: `${np(q[k as keyof Tri])}${k < 'a' ? '°' : ''}`, found: !given(k) }]));

/** Parts with x in them: solve the triangle first, then half of two sides times the sine between them. */
function areaX(i: Inputs): KitOk {
  const r = solveTriangle(i);
  const q = Object.fromEntries((r.quantities ?? []).map((k) => [k.key, k.value])) as Record<string, number>;
  if (q.a === undefined) return fail('Three angles only set the shape. Give at least one side to get an area.', 'a');
  const steps = [...r.steps];
  // The first two sides that were typed, or a and b.
  const [p, s] = [...SIDES.filter((k) => has(i, k)), ...SIDES.filter((k) => !has(i, k))];
  const c = SIDES.find((k) => k !== p && k !== s)!;
  const K = q.area;
  const eq = `K = {1/2}${p}${s} · sin ${up(c)} = {1/2} · ${n(q[p])} · ${n(q[s])} · sin ${ang(q[up(c)])} ${eqn(K)}`;
  steps.push({ id: `s${steps.length + 1}`, title: `Half of ${p} times ${s} times sin ${up(c)}`, eq, lesson: 'area' });
  const two = r.answerPlain.includes('; or ');
  const x = (r.quantities ?? []).find((k) => k.key === 'x')!;
  const answer = `"area" ${eqn(K)},  ${x.symbol} ${eqn(q.x)}`;
  return {
    ...r, steps, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), answerSize: 'lg', label: `Area: ${r.label!.charAt(0).toLowerCase()}${r.label!.slice(1)}`,
    caption: two ? `Two values of ${x.symbol} work. This is the area for the first.` : `Found ${x.symbol} first, then the area. In square units.`,
    details: undefined, quantities: [{ key: 'area', label: 'Area', symbol: 'K', value: K }, x],
    asks: [...r.asks, askNum({ id: 'area', teach: `Now the area: **½ · ${p} · ${s} · sin ${up(c)}**, two sides and the angle between them.`, prompt: 'What’s the area?', context: eq.slice(0, eq.lastIndexOf(eqn(K))).trim(), answer: K, places: 1, calc: `0.5 × ${np(q[p])} × ${np(q[s])} × sin(${np(q[up(c)])})`, slip: [[2 * K, 'Don’t forget the half.']], why: `K ${plain(eqn(K))}.`, after: `K ${eqn(K)}` })],
  };
}

function area(i: Inputs): KitOk {
  if (hasLetter(i)) return areaX(i);
  const { t, sides, angles, label } = readParts(i);
  const given = { ...t };
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  let K: number;
  let second: number | undefined;
  let T: Tri;
  let how: 'heron' | 'sine';

  const half = (p: S, q: S, note?: string, id = 'area') => {
    const c = SIDES.find((s) => s !== p && s !== q)!;
    const v = 0.5 * t[p]! * t[q]! * sinD(t[up(c)]!);
    add(`Half of ${p} times ${q} times sin ${up(c)}`, `K = {1/2}${p}${q} · sin ${up(c)} = {1/2} · ${n(t[p]!)} · ${n(t[q]!)} · sin ${ang(t[up(c)]!)} ${eqn(v)}`, note, id);
    asks.push(askNum({ id, teach: `Area is half the base times the height. Lay ${p} flat and the height is **${q} · sin ${up(c)}**, so the area is **½ · ${p} · ${q} · sin ${up(c)}**: two sides and the angle between them.`, prompt: 'What’s the area?', context: `K = {1/2} · ${n(t[p]!)} · ${n(t[q]!)} · sin ${ang(t[up(c)]!)}`, answer: v, places: 1, calc: `0.5 × ${np(t[p]!)} × ${np(t[q]!)} × sin(${np(t[up(c)]!)})`, slip: [[2 * v, 'Don’t forget the half.']], why: `The height is ${np(t[q]! * sinD(t[up(c)]!))}, and half of ${np(t[p]!)} times that is ${np(v)}.`, after: `K ${eqn(v)}` }));
    return v;
  };
  const third = () => {
    const miss = SIDES.find((s) => t[up(s)] === undefined)!;
    const [p, q] = others(miss);
    const v = 180 - t[up(p)]! - t[up(q)]!;
    if (v <= 0) fail('Those two angles already make 180° or more, so the triangle never closes.', `${angles[angles.length - 1] ?? q}A`);
    t[up(miss)] = v;
    add(`Angle ${up(miss)}: the angles add to 180°`, `${up(miss)} = 180° - ${ang(t[up(p)]!)} - ${ang(t[up(q)]!)} = ${ang(v)}`, undefined, 'third');
    asks.push(askNum({ id: 'third', teach: 'The area needs the angle between two sides, so get the third angle first. They add to **180°**.', prompt: `What’s angle ${up(miss)}, in degrees?`, answer: v, places: 1, why: `180 − ${np(t[up(p)]!)} − ${np(t[up(q)]!)}.`, after: `${up(miss)} ${eqn(v)}°` }));
  };

  if (sides.length === 3) {
    how = 'heron';
    const [a, b, c] = SIDES.map((s) => t[s]!);
    const longest = [...SIDES].sort((p, q) => t[q]! - t[p]!)[0];
    const [p, q] = others(longest);
    if (t[longest]! >= t[p]! + t[q]!) fail(`Those sides can’t meet: ${p} + ${q} is only ${np(t[p]! + t[q]!)}, and ${longest} is ${np(t[longest]!)}.`, longest);
    const s = (a + b + c) / 2;
    const sq = s * (s - a) * (s - b) * (s - c);
    K = Math.sqrt(sq);
    add('Half the perimeter', `s = {a + b + c/2} = {${n(a)} + ${n(b)} + ${n(c)}/2} ${eqn(s)}`, 'Heron’s formula calls it s.', 's');
    add('Take each side away from s', `s - a ${eqn(s - a)},  s - b ${eqn(s - b)},  s - c ${eqn(s - c)}`, undefined, 'mul');
    add('Heron’s formula', `K = √{s(s - a)(s - b)(s - c)} = √{${n(s)} · ${n(s - a)} · ${n(s - b)} · ${n(s - c)}} = √{${n(sq)}} ${eqn(K)}`, undefined, 'area');
    asks.push(askNum({ id: 's', teach: 'Three sides and no angles: **Heron’s formula** gets the area straight from them. It starts with half the perimeter, called **s**.', prompt: 'What’s s?', answer: s, places: 2, slip: [[2 * s, 'That’s the whole perimeter. Halve it.']], why: `(${np(a)} + ${np(b)} + ${np(c)}) ÷ 2.`, after: `s ${eqn(s)}` }));
    asks.push(askNum({ id: 'mul', teach: 'Take each side away from s, then multiply all four numbers: s and the three differences.', prompt: 'What’s s(s − a)(s − b)(s − c)?', answer: sq, places: 1, calc: `${np(s)} × ${np(s - a)} × ${np(s - b)} × ${np(s - c)}`, why: `${np(s)} × ${np(s - a)} × ${np(s - b)} × ${np(s - c)}.`, after: `s(s - a)(s - b)(s - c) ${eqn(sq)}` }));
    asks.push(askNum({ id: 'area', teach: 'The square root of that is the area.', prompt: 'What’s the area?', answer: K, places: 1, why: `√${np(sq)}.`, after: `K ${eqn(K)}` }));
    T = { a, b, c, A: 0, B: 0, C: 0 };
  } else if (sides.length === 2 && others(angles[0]).every((s) => sides.includes(s))) {
    how = 'sine';
    const [p, q] = others(angles[0]);
    K = half(p, q, 'The angle is between the two sides, so this is all it takes.');
    t[angles[0]] = Math.sqrt(t[p]! ** 2 + t[q]! ** 2 - 2 * t[p]! * t[q]! * cosD(t[up(angles[0])]!));
    // The picture shows every part, so it needs the other two angles as well.
    t[up(p)] = Math.acos((t[q]! ** 2 + t[angles[0]]! ** 2 - t[p]! ** 2) / (2 * t[q]! * t[angles[0]]!)) * DEG;
    t[up(q)] = 180 - t[up(angles[0])]! - t[up(p)]!;
    T = t as Tri;
  } else if (sides.length === 2) {
    how = 'sine';
    const k = angles[0];
    const s = sides.find((q) => q !== k)!;
    const raw = (t[s]! * sinD(t[up(k)]!)) / t[k]!;
    const sin = Math.abs(raw - 1) < 1e-9 ? 1 : raw;
    if (sin > 1) fail(`Side ${k} is too short to reach the other side. No such triangle.`, k);
    const one = Math.asin(sin) * DEG;
    if (one + t[up(k)]! >= 180) fail(`With angle ${up(k)} = ${np(t[up(k)]!)}°, side ${k} has to be the longest. No such triangle.`, k);
    const two = 180 - one;
    add(`Angle ${up(s)}: law of sines`, `sin ${up(s)} = {${n(t[s]!)} · sin ${ang(t[up(k)]!)}/${n(t[k]!)}} ${eqn(sin)},  ${up(s)} ${eqn(one)}°`, `The angle you have isn’t between the two sides, so find another one.`, 'other');
    asks.push(askNum({ id: 'other', teach: `The angle you know isn’t between the two sides. The **law of sines** gets angle ${up(s)}, and then the one in between.`, prompt: `What’s angle ${up(s)}, in degrees? (The one under 90°.)`, answer: one, places: 1, calc: `sin⁻¹(${np(t[s]!)} × sin(${np(t[up(k)]!)}) ÷ ${np(t[k]!)})`, why: `Its sine is ${np(sin)}.`, after: `${up(s)} ${eqn(one)}°` }));
    t[up(s)] = one;
    third();
    K = half(k, s);
    const last = SIDES.find((q) => t[q] === undefined)!;
    if (two + t[up(k)]! < 180 - 1e-7 && two - one > 1e-7) {
      const c2 = 180 - two - t[up(k)]!;
      second = 0.5 * t[k]! * t[s]! * sinD(c2);
      add(`${up(s)} could also be over 90°`, `${up(s)} = 180° - ${ang(one)} = ${ang(two)},  ${up(last)} = ${ang(c2)},  K = {1/2} · ${n(t[k]!)} · ${n(t[s]!)} · sin ${ang(c2)} ${eqn(second)}`, 'Both angles have the same sine and both leave room for a third, so two triangles fit.');
    }
    t[last] = (t[k]! * sinD(t[up(last)]!)) / sinD(t[up(k)]!);
    T = t as Tri;
  } else {
    how = 'sine';
    const k = sides[0];
    third();
    const s = others(k).find((q) => given[up(q)] !== undefined) ?? others(k)[0];
    t[s] = (t[k]! * sinD(t[up(s)]!)) / sinD(t[up(k)]!);
    add(`Side ${s}: law of sines`, `${s} = {${n(t[k]!)} · sin ${ang(t[up(s)]!)}/sin ${ang(t[up(k)]!)}} ${eqn(t[s]!)}`, 'The area formula needs two sides.', 'side');
    asks.push(askNum({ id: 'side', teach: 'The area formula needs **two** sides, and you have one. The law of sines gets another.', prompt: `What’s side ${s}?`, answer: t[s]!, places: 1, calc: `${np(t[k]!)} × sin(${np(t[up(s)]!)}) ÷ sin(${np(t[up(k)]!)})`, why: `Each side over the sine of its opposite angle is the same number.`, after: `${s} ${eqn(t[s]!)}` }));
    K = half(k, s);
    const last = SIDES.find((q) => t[q] === undefined)!;
    t[last] = (t[k]! * sinD(t[up(last)]!)) / sinD(t[up(k)]!);
    T = t as Tri;
  }
  const m = how === 'heron' ? Object.fromEntries(SIDES.map((s) => [s, { text: np(T[s]) }])) : marks(T, (k) => given[k as keyof Tri] !== undefined);
  const answer = second === undefined ? `"area" ${eqn(K)}` : `"area" ${eqn(K)}  "or"  ${n(second)}`;
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), steps, label: `Area: ${label.charAt(0).toLowerCase()}${label.slice(1)}`,
    caption: how === 'heron' ? 'Heron’s formula, straight from the three sides. In square units.' : second !== undefined ? 'Two triangles have those parts. The picture shows the first.' : 'Half of two sides times the sine of the angle between them. In square units.',
    figure: <TriFig {...T} marks={m} label="The triangle, drawn to scale" w={300} h={190} />,
    things: [triThing({ ...T })],
    quantities: [{ key: 'area', label: 'Area', symbol: 'K', value: K }],
    asks,
    guide: how === 'heron'
      ? { goal: 'Find the area from three sides.', idea: '**Heron’s formula**: $K = √(s(s - a)(s - b)(s - c))$, where s is half the perimeter. No height and no angles needed.', plan: ['Add the sides and halve it: that’s s.', 'Take each side away from s.', 'Multiply all four, then take the square root.'], watch: ['s is **half** the perimeter.'], check: 'It should be less than half of the two longest sides multiplied together.' }
      : { goal: 'Find the area without being told the height.', idea: '**½ · a · b · sin C**: two sides and the angle between them. The sine turns the slanted side into a height.', plan: ['Get two sides and the angle between them.', 'Multiply the sides, times the sine, times a half.'], watch: ['The angle has to be the one **between** the two sides.', 'The calculator has to be in degrees.'], check: 'It can’t be more than half of the two sides multiplied: that’s the area with a right angle.' },
  };
}

function back(i: Inputs): KitOk {
  const K = num(i, 'K', 'the area', { above: 0 });
  const want = (['a', 'b', 'cA'] as const).filter((k) => !has(i, k));
  if (want.length !== 1) fail(want.length ? 'With the area, UJI needs two of these: side a, side b and angle C.' : 'Leave one empty: the part you want to find.', want[0] ?? 'cA');
  const { steps, add } = stepList();
  add('The area formula', 'K = {1/2}ab · sin C', 'Half of two sides times the sine of the angle between them.');
  if (want[0] === 'cA') {
    const [a, b] = [num(i, 'a', 'side a', { above: 0 }), num(i, 'b', 'side b', { above: 0 })];
    const most = (a * b) / 2;
    const raw = K / most;
    const sin = Math.abs(raw - 1) < 1e-9 ? 1 : raw;
    if (sin > 1) fail(`Two sides of ${np(a)} and ${np(b)} can’t hold that much. The most is ${np(most)}, with a right angle.`, 'K');
    const one = Math.asin(sin) * DEG;
    const two = 180 - one;
    const single = sin === 1;
    const answer = single ? 'C = 90°' : `C ${eqn(one)}°  "or"  ${n(two)}°`;
    add('Get sin C alone', `sin C = {2K/ab} = {2 · ${n(K)}/${n(a)} · ${n(b)}} ${eqn(sin)}`, undefined, 'sin');
    add('Undo the sine', answer, single ? 'Only a right angle has a sine of 1.' : `180° − ${np(one)}° has the same sine, so it gives the same area.`, 'ang');
    const third = (C: number) => Math.sqrt(a * a + b * b - 2 * a * b * cosD(C));
    return {
      ok: true, answer, answerPlain: plain(answer).replace(/\s+/g, ' '), steps, label: `Angle from area ${np(K)}, sides ${np(a)} and ${np(b)}`,
      caption: single ? undefined : 'One narrow triangle and one wide one, with the same area. The picture shows the narrow one.',
      figure: <TriFig a={a} b={b} c={third(one)} marks={{ a: { text: np(a) }, b: { text: np(b) }, C: { text: `${np(one)}°`, found: true } }} label="The triangle, drawn to scale" w={300} h={190} />,
      quantities: [{ key: 'C', label: 'Angle C', symbol: 'C', value: one, unit: '°', dim: 'angle' }],
      asks: [
        askNum({ id: 'sin', teach: 'Start from **K = ½ab sin C**. Double the area, then divide by both sides, and sin C is left.', prompt: 'What’s sin C?', answer: sin, places: 2, calc: `2 × ${np(K)} ÷ (${np(a)} × ${np(b)})`, why: `${np(2 * K)} ÷ ${np(a * b)}.`, slip: [[sin / 2, 'Double the area first.']], after: `sin C ${eqn(sin)}` }),
        askNum({ id: 'ang', teach: 'Undo the sine with sin⁻¹.', prompt: 'What’s the smaller possible angle C, in degrees?', answer: one, places: 1, calc: `sin⁻¹(${np(sin)})`, why: single ? 'sin 90° = 1.' : `And 180° minus that, ${np(two)}°, works too.`, after: answer }),
      ],
      guide: { goal: 'Find the angle between two sides from the area.', idea: 'Run **½ab sin C** backwards. Two different angles have the same sine, so there are usually two answers.', plan: ['Double the area and divide by both sides.', 'Take sin⁻¹.', '180° minus that is the other answer.'], watch: ['The calculator only gives you the one under 90°.'], check: 'Put both angles back in: they give the same area.' },
    };
  }
  const miss = want[0] as 'a' | 'b';
  const k = miss === 'a' ? 'b' : 'a';
  const side = num(i, k, `side ${k}`, { above: 0 });
  const C = num(i, 'cA', 'angle C', { above: 0, max: 179.99 });
  const v = (2 * K) / (side * sinD(C));
  const full = { [miss]: v, [k]: side } as Record<'a' | 'b', number>;
  add(`Get ${miss} alone`, `${miss} = {2K/${k} · sin C} = {2 · ${n(K)}/${n(side)} · sin ${ang(C)}} ${eqn(v)}`, 'Double the area, then divide by the side and the sine.', 'out');
  return {
    ok: true, answer: `${miss} ${eqn(v)}`, answerPlain: plain(`${miss} ${eqn(v)}`), steps, label: `Side from area ${np(K)}, ${k} = ${np(side)}, C = ${np(C)}°`,
    figure: <TriFig {...full} c={Math.sqrt(v * v + side * side - 2 * v * side * cosD(C))} marks={{ [miss]: { text: np(v), found: true }, [k]: { text: np(side) }, C: { text: `${np(C)}°` } }} label="The triangle, drawn to scale" w={300} h={190} />,
    quantities: [{ key: miss, label: `Side ${miss}`, symbol: miss, value: v }],
    asks: [
      askPick({ id: 'how', teach: `**K = ½ab sin C** has ${miss} multiplied by ½, by ${k} and by sin C. Undo each one.`, prompt: `How do you get ${miss} alone?`, options: [`Double the area, divide by ${k} and by sin C`, `Halve the area, divide by ${k} and by sin C`, `Double the area, multiply by ${k} and by sin C`], why: 'Every multiplication is undone by a division, and halving is undone by doubling.', after: `${miss} = {2K/${k} · sin C}` }),
      askNum({ id: 'out', teach: 'Put the numbers in.', prompt: `What’s side ${miss}?`, answer: v, places: 1, calc: `2 × ${np(K)} ÷ (${np(side)} × sin(${np(C)}))`, why: `${np(2 * K)} divided by ${np(side * sinD(C))}.`, after: `${miss} ${eqn(v)}` }),
    ],
    guide: { goal: `Find side ${miss} from the area.`, idea: 'Run **½ab sin C** backwards: whatever multiplies the missing side gets divided out.', plan: ['Double the area.', 'Divide by the side you know.', 'Divide by the sine of the angle.'], watch: ['The angle is the one between the two sides.'], check: 'Put it back into ½ab sin C and you should get the area.' },
  };
}

const on = (key: string, label: string): KitField => ({ kind: 'num', key, label, inPicture: true });
const kit: KitDef = {
  modes: [
    {
      id: 'area', label: 'Find the area', title: 'From two sides and an angle, or all three sides (Heron)',
      fields: TRI_FIELDS,
      picture: (p) => <AllSix p={p} hint="Click the figure to type two sides and the angle between them, or all three sides. Any three parts with a side will do." />,
      solve: area,
      make: (r, cur) => makeTriangle(r, ['SAS', 'SSS', 'SAS', 'ASA'], cur),
      examples: [{ a: '8', b: '11', cA: '37' }, { a: '13', b: '14', c: '15' }, { b: '9', c: '12', aA: '110' }, { aA: '50', bA: '60', c: '10' }, { a: 'x', b: 'x + 3', c: '7', cA: '60' }],
    },
    {
      id: 'back', label: 'Area is given', title: 'Find a side or an angle from the area',
      fields: [on('K', 'Area'), on('a', 'Side a'), on('b', 'Side b'), on('cA', 'Angle C')],
      picture: (p) => (
        <Typed hint="Click the figure to type the area and two of the others. Leave the one to find empty.">
          <TriPicture
            angles={sketch({ a: typed(p.inputs, 'a'), b: typed(p.inputs, 'b'), C: typed(p.inputs, 'cA') })}
            label="Triangle to type on"
            labels={{ a: partBox(p, 'a', 'a', false), b: partBox(p, 'b', 'b', false), C: partBox(p, 'cA', 'C', true) }}
            middle={{ text: 'area', edit: figEdit(p, 'K', 'Area', { prefix: 'area', inputRef: p.firstRef }) }}
          />
        </Typed>
      ),
      solve: back,
      make: (r) => { const [a, b, C] = [int(r, 5, 16), int(r, 5, 16), int(r, 25, 85)]; const K = String(Math.max(1, Math.round(0.5 * a * b * sinD(C) * 10) / 10)); return pick<Inputs>(r, [{ K, a: String(a), b: String(b) }, { K, b: String(b), cA: String(C) }, { K, a: String(a), cA: String(C) }]); },
      examples: [{ K: '20', a: '8', b: '10' }, { K: '45', b: '12', cA: '40' }, { K: '30', a: '7.5', cA: '100' }],
    },
  ],
  khan: TRI_KHAN,
};
export default kit;
