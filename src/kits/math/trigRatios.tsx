import { rightTriangle } from '../../links/sets';
import type { ReactNode } from 'react';
import { RightTriangle } from '../../components/tools/figures';
import { figEdit } from '../../components/tools/problem/fields';
import type { Markup } from '../../math/markup';
import type { Surd } from '../../math/surd';
import { sqrtRational } from '../../math/surd';
import { askNum, askPick, choiceOf, fail, has, int, khan, n, np, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk, type Picture } from '../kit';
import { Typed, typed } from '../triPicture';
import { DEG, R, divSurd, fmtSurd, plain, readSurd, surd, surdValue } from './geo';

/** All six trig ratios, exactly: from two sides of a right triangle, or from one ratio and its quadrant. */

const FNS = ['sin', 'cos', 'tan', 'csc', 'sec', 'cot'] as const;
type Fn = (typeof FNS)[number];
type Side = 'opp' | 'adj' | 'hyp';
const OVER: Record<Fn, [Side, Side]> = { sin: ['opp', 'hyp'], cos: ['adj', 'hyp'], tan: ['opp', 'adj'], csc: ['hyp', 'opp'], sec: ['hyp', 'adj'], cot: ['adj', 'opp'] };
const FLIP: Record<Fn, Fn> = { sin: 'csc', cos: 'sec', tan: 'cot', csc: 'sin', sec: 'cos', cot: 'tan' };
const NAME: Record<Side, string> = { opp: 'opposite', adj: 'adjacent', hyp: 'hypotenuse' };
/** As a thing on its own: "the adjacent side". */
const THE: Record<Side, string> = { opp: 'opposite side', adj: 'adjacent side', hyp: 'hypotenuse' };

const sq = (s: Surd) => s.c.mul(s.c).mul(R(s.r));
const neg = (s: Surd): Surd => ({ c: s.c.neg(), r: s.r });
/** Exact while it's readable, otherwise rounded. */
const short = (s: Surd) => s.c.d <= 1000n && s.r <= 100000n && s.c.n < 10n ** 7n && s.c.n > -(10n ** 7n);
const m = (s: Surd): Markup => (short(s) ? fmtSurd(s) : n(surdValue(s)));
const is = (s: Surd) => (short(s) ? '=' : '≈');
const p = (s: Surd) => plain(m(s));
/** On top or under a fraction bar, where a negative or a fraction needs its own space. */
const over = (a: Surd, b: Surd): Markup => (a.c.d === 1n && b.c.d === 1n && short(a) && short(b) ? `{${m(a)}/${m(b)}}` : `${m(a)} ÷ ${b.c.isNegative() ? `(${m(b)})` : m(b)}`);

/** The third side, exactly. */
function third(have: Partial<Record<Side, Surd>>): { side: Side; v: Surd; eq: Markup } {
  if (!have.hyp) {
    const v = sqrtRational(sq(have.opp!).add(sq(have.adj!)));
    return { side: 'hyp', v, eq: `√{${brk(have.opp!)}^2 + ${brk(have.adj!)}^2} ${is(v)} ${m(v)}` };
  }
  const leg = have.opp ? 'opp' : 'adj';
  const v = sqrtRational(sq(have.hyp).sub(sq(have[leg]!)));
  return { side: leg === 'opp' ? 'adj' : 'opp', v, eq: `√{${brk(have.hyp)}^2 - ${brk(have[leg]!)}^2} ${is(v)} ${m(v)}` };
}
const brk = (s: Surd): Markup => (s.r === 1n && s.c.d === 1n && !s.c.isNegative() ? m(s) : `(${m(s)})`);

const six = (t: Record<Side, Surd>) => Object.fromEntries(FNS.map((f) => [f, divSurd(t[OVER[f][0]], t[OVER[f][1]])])) as Record<Fn, Surd>;
const says = (f: Fn, v: Surd): Markup => `${f} A ${is(v)} ${m(v)}`;
const list = (v: Record<Fn, Surd>, fs: readonly Fn[]) => fs.map((f) => says(f, v[f])).join(',  ');

function sides(i: Inputs): KitOk {
  const have: Partial<Record<Side, Surd>> = {};
  for (const k of ['opp', 'adj', 'hyp'] as const)
    if (has(i, k)) {
      have[k] = readSurd(i[k], k, `The ${NAME[k]}`);
      if (surdValue(have[k]!) <= 0) fail('A length has to be more than 0.', k);
    }
  const count = Object.keys(have).length;
  if (count !== 2) fail(count > 2 ? 'Two sides are enough. Leave the third one empty.' : `Type ${count ? 'one more side' : 'any two sides'}.`, count > 2 ? 'hyp' : (['opp', 'adj', 'hyp'] as const).find((k) => !have[k]));
  if (have.hyp && surdValue(have.hyp) <= surdValue(have.opp ?? have.adj!)) fail('The hypotenuse has to be the longest side.', 'hyp');
  const { steps, add } = stepList();
  const got = third(have);
  const t = { ...have, [got.side]: got.v } as Record<Side, Surd>;
  add(`The ${THE[got.side]}: Pythagoras`, `"${NAME[got.side]}" = ${got.eq}`, got.side === 'hyp' ? 'Square the legs, add, take the root.' : 'Hypotenuse squared minus the other leg squared, then the root.', 'third');
  const v = six(t);
  for (const f of ['sin', 'cos', 'tan'] as const) add(`${f} A = ${NAME[OVER[f][0]]} over ${NAME[OVER[f][1]]}`, `${f} A = ${over(t[OVER[f][0]], t[OVER[f][1]])}${redo(t, f, v[f])}`, f === 'sin' ? 'SOH' : f === 'cos' ? 'CAH' : 'TOA', f);
  add('Flip each one for the other three', list(v, ['csc', 'sec', 'cot']), 'csc flips sin, sec flips cos, cot flips tan.', 'flip');
  const A = Math.atan2(surdValue(t.opp), surdValue(t.adj)) * DEG;
  return {
    ...common(v), steps, label: `Six ratios, ${Object.entries(have).map(([k, s]) => `${k} ${p(s)}`).join(', ')}`,
    caption: `Angle A is about ${np(Number(A.toFixed(2)))}°.`,
    figure: <RightTriangle base={surdValue(t.adj)} height={surdValue(t.opp)} angleLabel={{ text: 'A' }} baseLabel={{ text: p(t.adj), unknown: got.side === 'adj' }} heightLabel={{ text: p(t.opp), unknown: got.side === 'opp' }} hypLabel={{ text: p(t.hyp), unknown: got.side === 'hyp' }} />,
    things: [rightTriangle(surdValue(t.opp), surdValue(t.adj))],
    quantities: [...quantities(v), { key: 'A', label: 'Angle A', symbol: 'A', value: A, unit: '°', dim: 'angle' }],
    asks: [
      askNum({ id: 'third', teach: `Every ratio uses two of the three sides, so get the missing one first: ${got.side === 'hyp' ? 'opposite² + adjacent² = hypotenuse²' : 'hypotenuse² minus the leg you know, squared'}.`, prompt: `How long is the ${THE[got.side]}? (A root or a decimal is fine.)`, answer: surdValue(got.v), places: 1, why: `It’s ${p(got.v)}.`, after: `"${NAME[got.side]}" ${is(got.v)} ${m(got.v)}` }),
      ...(['sin', 'cos', 'tan'] as const).map((f) => askNum({ id: f, teach: `**${f === 'sin' ? 'SOH' : f === 'cos' ? 'CAH' : 'TOA'}**: ${f} is ${NAME[OVER[f][0]]} over ${NAME[OVER[f][1]]}.`, prompt: `What’s ${f} A? (A fraction or a decimal is fine.)`, answer: surdValue(v[f]), places: 2, slip: [[1 / surdValue(v[f]), 'That’s upside down.']] as [number, string][], why: `${p(t[OVER[f][0]])} over ${p(t[OVER[f][1]])}.`, after: says(f, v[f]) })),
      askPick({ id: 'flip', teach: 'The other three are the first three **upside down**.', prompt: 'Which one is 1 ÷ cos A?', options: ['sec A', 'csc A', 'cot A'], why: 'The names cross over: secant goes with cosine, cosecant with sine.', after: list(v, ['csc', 'sec', 'cot']) }),
    ],
    guide: { goal: 'Write all six trig ratios of angle A.', idea: '**SOH CAH TOA** gives three. The other three are those flipped: csc, sec and cot.', plan: ['Find the third side with Pythagoras.', 'Write sin, cos and tan.', 'Flip them for csc, sec and cot.'], watch: ['Opposite and adjacent are named from angle A.', 'csc goes with **sin**, not cos.'], check: 'sin² A + cos² A should be exactly 1.' },
  };
}
/** " = 4/5" when the fraction as written isn't the finished one. */
const redo = (t: Record<Side, Surd>, f: Fn, v: Surd): Markup => (plain(over(t[OVER[f][0]], t[OVER[f][1]])) === p(v) ? '' : ` ${is(v)} ${m(v)}`);
const quantities = (v: Record<Fn, Surd>) => (['sin', 'cos', 'tan'] as const).map((f) => ({ key: f, label: `${f} A`, value: surdValue(v[f]) }));
const common = (v: Record<Fn, Surd>) => {
  const answer = list(v, ['sin', 'cos', 'tan']);
  return { ok: true as const, answer, answerPlain: `${plain(answer).replace(/\s+/g, ' ')}; ${plain(list(v, ['csc', 'sec', 'cot'])).replace(/\s+/g, ' ')}`, answerSize: 'lg' as const, details: (['csc', 'sec', 'cot'] as const).map((f) => ({ label: `${f} A`, value: m(v[f]) })) };
};

type Choice = Extract<KitField, { kind: 'choice' }>;
const FN: Choice = { kind: 'choice', key: 'c_fn', label: 'You know', options: FNS.map((f) => ({ id: f, label: f })) };
const QUAD: Choice = { kind: 'choice', key: 'c_quad', label: 'Quadrant', options: [{ id: '1', label: 'I', title: '0° to 90°' }, { id: '2', label: 'II', title: '90° to 180°' }, { id: '3', label: 'III', title: '180° to 270°' }, { id: '4', label: 'IV', title: '270° to 360°' }] };
const ROMAN = ['', 'I', 'II', 'III', 'IV'];
const SIGN: Record<string, { opp: 1 | -1; adj: 1 | -1 }> = { 1: { opp: 1, adj: 1 }, 2: { opp: 1, adj: -1 }, 3: { opp: -1, adj: -1 }, 4: { opp: -1, adj: 1 } };
const signOf = (f: Fn, q: string) => OVER[f].reduce((s, k) => s * (k === 'hyp' ? 1 : SIGN[q][k]), 1);

/** Sides of the reference triangle from one ratio's size: 3/5 is 3 over 5, √3/2 is √3 over 2. */
const fromRatio = (f: Fn, v: Surd): Partial<Record<Side, Surd>> => ({ [OVER[f][0]]: surd(R(v.c.abs().n), v.r), [OVER[f][1]]: surd(R(v.c.d)) });

function ratio(i: Inputs): KitOk {
  const f = choiceOf(FN, i) as Fn;
  const q = choiceOf(QUAD, i);
  const v = readSurd(text(i, 'v', `Type what ${f} A is, like 3/5.`), 'v', `${f} A`);
  const size = Math.abs(surdValue(v));
  if (size === 0) fail(`If ${f} A is 0 the angle sits on an axis, and there’s no triangle to draw.`, 'v');
  if ((f === 'sin' || f === 'cos') && size > 1) fail(`${f === 'sin' ? 'Sine' : 'Cosine'} never goes past 1, because the hypotenuse is the longest side.`, 'v');
  if ((f === 'csc' || f === 'sec') && size < 1) fail(`${f === 'csc' ? 'Cosecant' : 'Secant'} is never between −1 and 1, because the hypotenuse is the longest side.`, 'v');
  if (size === 1 && f !== 'tan' && f !== 'cot') fail(`If ${f} A is ${np(surdValue(v))} the angle sits on an axis, and there’s no triangle to draw.`, 'v');
  if (Math.sign(surdValue(v)) !== signOf(f, q)) {
    const fits = ['1', '2', '3', '4'].filter((k) => signOf(f, k) === Math.sign(surdValue(v))).map((k) => ROMAN[+k]);
    fail(`${f} is ${signOf(f, q) > 0 ? 'positive' : 'negative'} in quadrant ${ROMAN[+q]}. For ${p(v)}, pick quadrant ${fits.join(' or ')}.`, 'v');
  }
  const { steps, add } = stepList();
  const have = fromRatio(f, v);
  const got = third(have);
  const t = { ...have, [got.side]: got.v } as Record<Side, Surd>;
  const signed: Record<Side, Surd> = { hyp: t.hyp, opp: SIGN[q].opp < 0 ? neg(t.opp) : t.opp, adj: SIGN[q].adj < 0 ? neg(t.adj) : t.adj };
  const all = six(signed);
  const [top, foot] = OVER[f];
  add('Draw the triangle', `"${NAME[top]}" = ${m(t[top])},  "${NAME[foot]}" = ${m(t[foot])}`, `${f} is ${NAME[top]} over ${NAME[foot]}. Leave the signs for later.`, 'draw');
  add(`The ${THE[got.side]}: Pythagoras`, `"${NAME[got.side]}" = ${got.eq}`, undefined, 'third');
  if (q !== '1') add(`Signs for quadrant ${ROMAN[+q]}`, `x = ${m(signed.adj)},  y = ${m(signed.opp)}`, { 2: 'Left of the middle, so x is negative.', 3: 'Left and below, so both are negative.', 4: 'Below the middle, so y is negative.' }[q as '2' | '3' | '4'], 'sign');
  add('Read off the ratios', list(all, ['sin', 'cos', 'tan']), undefined, 'read');
  add('Flip each one for the other three', list(all, ['csc', 'sec', 'cot']), undefined, 'flip');
  const ref = Math.atan2(surdValue(t.opp), surdValue(t.adj)) * DEG;
  const A = { 1: ref, 2: 180 - ref, 3: 180 + ref, 4: 360 - ref }[q as '1' | '2' | '3' | '4']!;
  const ask = (f === 'cos' || f === 'sec' ? 'sin' : 'cos') as Fn;
  return {
    ...common(all), steps, label: `${f} A = ${p(v)}, quadrant ${ROMAN[+q]}`,
    caption: `Angle A is about ${np(Number(A.toFixed(2)))}°.`,
    figure: <Plane x={surdValue(signed.adj)} y={surdValue(signed.opp)} labels={{ x: p(signed.adj), y: p(signed.opp), r: p(t.hyp) }} found={got.side} />,
    quantities: [...quantities(all), { key: 'A', label: 'Angle A', symbol: 'A', value: A, unit: '°', dim: 'angle' }],
    asks: [
      askPick({ id: 'draw', teach: `One ratio is two sides of a right triangle. ${f} is **${NAME[top]} over ${NAME[foot]}**, so those can be ${p(t[top])} and ${p(t[foot])}.`, prompt: 'Which side is missing?', options: [`The ${THE[got.side]}`, `The ${THE[top]}`, `The ${THE[foot]}`], why: `${f} used the other two.`, after: `"${NAME[top]}" = ${m(t[top])},  "${NAME[foot]}" = ${m(t[foot])}` }),
      askNum({ id: 'third', teach: 'Pythagoras finds it.', prompt: `How long is the ${THE[got.side]}? (A root or a decimal is fine.)`, answer: surdValue(got.v), places: 1, why: `It’s ${p(got.v)}.`, after: `"${NAME[got.side]}" ${is(got.v)} ${m(got.v)}` }),
      ...(q === '1' ? [] : [askPick({ id: 'sign', teach: `Put the triangle in quadrant ${ROMAN[+q]}. Right is positive x, up is positive y, and the hypotenuse is always positive.`, prompt: `In quadrant ${ROMAN[+q]}, which are negative?`, options: q === '2' ? ['x only', 'y only', 'Both'] : q === '3' ? ['Both', 'x only', 'y only'] : ['y only', 'x only', 'Both'], why: 'Cosine follows x, sine follows y, and tangent is y over x.', after: `x = ${m(signed.adj)},  y = ${m(signed.opp)}` })]),
      askNum({ id: 'read', teach: `Now read off the others. ${ask} is **${NAME[OVER[ask][0]]} over ${NAME[OVER[ask][1]]}**.`, prompt: `What’s ${ask} A? (A fraction or a decimal is fine.)`, answer: surdValue(all[ask]), places: 2, why: `${p(signed[OVER[ask][0]])} over ${p(signed[OVER[ask][1]])}.`, after: list(all, ['sin', 'cos', 'tan']) }),
      askPick({ id: 'flip', teach: 'The other three are flips: csc of sin, sec of cos, cot of tan. A flip keeps its sign.', prompt: `Which one do you get by flipping ${ask} A?`, options: [`${FLIP[ask]} A`, ...(['csc', 'sec', 'cot'] as Fn[]).filter((g) => g !== FLIP[ask]).map((g) => `${g} A`)], why: `${FLIP[ask]} A = 1 ÷ ${ask} A.`, after: list(all, ['csc', 'sec', 'cot']) }),
    ],
    guide: { goal: `Get the other five ratios from ${f} A.`, idea: 'One ratio gives two sides of a right triangle, and Pythagoras gives the third. The **quadrant** decides the signs.', plan: ['Draw the triangle from the ratio you know.', 'Find the missing side.', 'Put the signs in for the quadrant, then read off the rest.'], watch: ['The hypotenuse is never negative.'], check: 'sin² A + cos² A should be exactly 1.' },
  };
}

/** The triangle standing in its quadrant, with the angle swept round from the right. */
function Plane({ x, y, labels, found }: { x: number; y: number; labels: Record<'x' | 'y' | 'r', string>; found?: Side }) {
  const [W, H, C, D] = [300, 190, 150, 95];
  const k = Math.min(100 / Math.abs(x), 68 / Math.abs(y));
  // Keep a very flat or very tall one readable.
  const px = C + Math.sign(x) * Math.max(46, Math.abs(x) * k);
  const py = D - Math.sign(y) * Math.max(24, Math.abs(y) * k);
  const a = Math.atan2(D - py, px - C);
  const end: [number, number] = [C + 20 * Math.cos(a), D - 20 * Math.sin(a)];
  const sx = Math.sign(x);
  const sy = Math.sign(y);
  return (
    <svg className="fig kit-tri" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="The triangle in its quadrant">
      <line x1={14} y1={D} x2={W - 14} y2={D} className="fig-axis" />
      <line x1={C} y1={8} x2={C} y2={H - 8} className="fig-axis" />
      <path d={`M${C},${D} L${px},${D} L${px},${py} Z`} className="fig-shape" />
      <path d={`M${px - sx * 10},${D} v${-sy * 10} h${sx * 10}`} className="fig-mark" fill="none" />
      <path d={`M${C + 20},${D} A20,20 0 ${y < 0 ? 1 : 0} 0 ${end[0]},${end[1]}`} className="fig-arc" />
      <text x={(C + px) / 2} y={D + (sy > 0 ? 16 : -8)} textAnchor="middle" className={`fig-label kit-point-label ${found === 'adj' ? 'is-found' : ''}`}>{labels.x}</text>
      <text x={px + sx * 8} y={(D + py) / 2 + 4} textAnchor={sx > 0 ? 'start' : 'end'} className={`fig-label kit-point-label ${found === 'opp' ? 'is-found' : ''}`}>{labels.y}</text>
      <text x={(C + px) / 2 - sx * 8} y={(D + py) / 2 + (sy > 0 ? -8 : 18)} textAnchor={sx > 0 ? 'end' : 'start'} className={`fig-label kit-point-label ${found === 'hyp' ? 'is-found' : ''}`}>{labels.r}</text>
    </svg>
  );
}

function RatioLive({ i }: { i: Inputs }): ReactNode {
  const f = choiceOf(FN, i) as Fn;
  const q = choiceOf(QUAD, i);
  let t: Partial<Record<Side, Surd>> | null = null;
  try {
    const v = readSurd(i.v ?? '', 'v', '');
    if (surdValue(v) !== 0) t = fromRatio(f, v);
    if (t?.hyp && surdValue(t.hyp) <= surdValue((t.opp ?? t.adj)!)) t = null;
  } catch {
    /* still typing */
  }
  const full = t && { ...t, [third(t).side]: third(t).v } as Record<Side, Surd> | null;
  const [x, y] = full ? [surdValue(full.adj), surdValue(full.opp)] : [4, 3];
  const show = (k: Side, name: string) => (t?.[k] ? `${k !== 'hyp' && SIGN[q][k] < 0 ? '−' : ''}${p(t[k]!)}` : name);
  return <Plane x={x * SIGN[q].adj} y={y * SIGN[q].opp} labels={{ x: show('adj', 'x'), y: show('opp', 'y'), r: show('hyp', 'r') }} />;
}

function SidesPicture({ f }: { f: Picture }) {
  const [o, a, h] = (['opp', 'adj', 'hyp'] as const).map((k) => { try { return has(f.inputs, k) ? surdValue(readSurd(f.inputs[k], k, '')) : typed(f.inputs, k); } catch { return undefined; } });
  const shape = o && a ? [a, o] : h && o && h > o ? [Math.sqrt(h * h - o * o), o] : h && a && h > a ? [a, Math.sqrt(h * h - a * a)] : [4, 3];
  const box = (k: Side) => ({ text: NAME[k], unknown: !f.inputs[k]?.trim(), edit: figEdit(f, k, NAME[k], { prefix: k, inputRef: k === 'opp' ? f.firstRef : undefined }) });
  return (
    <Typed hint="Click the figure to type any two sides. Roots like √5 are fine, and answers stay exact.">
      <RightTriangle base={shape[0]} height={shape[1]} angleLabel={{ text: 'A' }} baseLabel={box('adj')} heightLabel={box('opp')} hypLabel={box('hyp')} />
    </Typed>
  );
}

const TRIPLES = [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25], [20, 21, 29], [1, 2, 0], [2, 3, 0], [1, 3, 0], [2, 5, 0]] as const;
const on = (key: string, label: string): KitField => ({ kind: 'num', key, label, inPicture: true });
const kit: KitDef = {
  modes: [
    {
      id: 'sides', label: 'From two sides', title: 'All six ratios of a right triangle',
      fields: [on('opp', 'Opposite'), on('adj', 'Adjacent'), on('hyp', 'Hypotenuse')],
      picture: (f) => <SidesPicture f={f} />,
      solve: sides,
      make: (r): Inputs => { const t = pick(r, TRIPLES); const k = int(r, 1, 3); const [o, a] = r() < 0.5 ? [t[0], t[1]] : [t[1], t[0]]; return t[2] && r() < 0.6 ? (r() < 0.5 ? { opp: String(o * k), hyp: String(t[2] * k) } : { adj: String(a * k), hyp: String(t[2] * k) }) : { opp: String(o * k), adj: String(a * k) }; },
      examples: [{ opp: '3', adj: '4' }, { adj: '5', hyp: '13' }, { opp: '1', adj: '2' }, { opp: '4', hyp: '6' }],
    },
    {
      id: 'ratio', label: 'From one ratio', title: 'Like sin A = 3/5 in quadrant II',
      fields: [FN, QUAD, { kind: 'num', key: 'v', label: 'Its value', placeholder: '3/5' }],
      live: (i) => <RatioLive i={i} />,
      solve: ratio,
      make: (r, cur) => {
        const f = choiceOf(FN, cur) as Fn;
        const q = choiceOf(QUAD, cur);
        const t = pick(r, TRIPLES.slice(0, 5));
        const [o, a] = r() < 0.5 ? [t[0], t[1]] : [t[1], t[0]];
        const val: Record<Side, number> = { opp: o, adj: a, hyp: t[2] };
        return { c_fn: f, c_quad: q, v: `${signOf(f, q) < 0 ? '-' : ''}${val[OVER[f][0]]}/${val[OVER[f][1]]}` };
      },
      examples: [{ c_fn: 'sin', c_quad: '1', v: '3/5' }, { c_fn: 'cos', c_quad: '2', v: '-5/13' }, { c_fn: 'tan', c_quad: '3', v: '2' }, { c_fn: 'sec', c_quad: '4', v: '3/2' }],
    },
  ],
  khan: [khan('unit', 'Right triangles & trigonometry', 'https://www.khanacademy.org/math/geometry/hs-geo-trig')],
};
export default kit;
