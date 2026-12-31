import { Rational, squash } from '../../math/rational';
import { fmtR, toPlain, type Markup } from '../../math/markup';
import { fmtSurd, sqrtRational } from '../../math/surd';
import { circleText } from './geo';
import { askNum, askPick, choiceOf, eqn, fail, int, khan, n, num, nz, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk, frac } from '../kit';
import { Plot } from '../figures';

/** Complex numbers: arithmetic, powers, size and angle (polar form), and roots. */

const R = Rational.of;
const Z0 = Rational.ZERO;
interface C { a: Rational; b: Rational }
const plain = (m: Markup) => toPlain(m).replace(/-/g, '−');

/** a + bi as markup. */
export function cm({ a, b }: C): Markup {
  if (b.isZero()) return fmtR(a);
  const m = b.abs();
  const im = `${m.isOne() ? '' : fmtR(m)}i`;
  return a.isZero() ? `${b.isNegative() ? '-' : ''}${im}` : `${fmtR(a)} ${b.isNegative() ? '-' : '+'} ${im}`;
}
/** Reads "3 − 2i", "i", "-4i + 1", "2(1 + i)" and sums of those. */
export function readC(src: string, key: string): C {
  const s = squash(src.replace(/[−–]/g, '-')).replace(/^z\d?=/i, '');
  if (!s) return fail('Type a complex number, like 3 + 2i.', key);
  let [a, b] = [Z0, Z0];
  let rest = s;
  while (rest) {
    const m = /^([+-]?)(\d+(?:\.\d+)?(?:\/\d+)?|\.\d+)?(i)?(?:\/(\d+))?/.exec(rest);
    if (!m || !m[0] || (!m[2] && !m[3]) || (rest !== s && !m[1])) return fail(`I can’t read “${src}”. Use the form 3 + 2i.`, key);
    let v = m[2] ? frac(m[2]) : R(1);
    if (m[4]) v = v.div(R(BigInt(m[4])));
    if (m[1] === '-') v = v.neg();
    if (m[3]) b = b.add(v);
    else a = a.add(v);
    rest = rest.slice(m[0].length);
  }
  return { a, b };
}
const add2 = (p: C, q: C): C => ({ a: p.a.add(q.a), b: p.b.add(q.b) });
const neg = (p: C): C => ({ a: p.a.neg(), b: p.b.neg() });
const times = (p: C, q: C): C => ({ a: p.a.mul(q.a).sub(p.b.mul(q.b)), b: p.a.mul(q.b).add(p.b.mul(q.a)) });
const size2 = (p: C) => p.a.mul(p.a).add(p.b.mul(p.b));
const xy = (p: C): [number, number] => [p.a.toNumber(), p.b.toNumber()];
const cbr = (p: C) => `(${cm(p)})`;
const reads = (v: string) => cm(readC(v, 'z'));

/** Arrows from the origin on the complex plane. */
function Plane({ zs, circle, label }: { zs: { z: [number, number]; name: string; tone: 'accent' | 'coral' | 'green' }[]; circle?: number; label: string }) {
  const m = Math.max(1, ...zs.flatMap((q) => q.z.map(Math.abs)), circle ?? 0) * 1.3;
  return (
    <Plot label={label} square x={[-m, m]} y={[-m, m]} w={280} h={230} xName="real" yName="imaginary" paths={[...(circle ? [{ pts: Array.from({ length: 73 }, (_, k): [number, number] => [circle * Math.cos((k * Math.PI) / 36), circle * Math.sin((k * Math.PI) / 36)]), dash: true, faint: true, tone: 'ink' as const }] : []), ...zs.map((q) => ({ pts: [[0, 0], q.z] as [number, number][], tone: q.tone }))]} points={zs.map((q) => ({ x: q.z[0], y: q.z[1], label: q.name, tone: q.tone }))} />
  );
}

const OP: Extract<KitField, { kind: 'choice' }> = { kind: 'choice', key: 'c_op', label: '', options: [{ id: '+', label: 'Add' }, { id: '-', label: 'Subtract' }, { id: '*', label: 'Multiply' }, { id: '/', label: 'Divide' }] };

function arithmetic(i: Inputs): KitOk {
  const [z, w] = [readC(text(i, 'z', 'Type the first number, like 3 + 2i.'), 'z'), readC(text(i, 'w', 'Type the second number, like 1 − 4i.'), 'w')];
  const op = choiceOf(OP, i);
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  let out: C;
  const sign = { '+': '+', '-': '−', '*': '·', '/': '÷' }[op]!;
  const label = `(${plain(cm(z))}) ${sign} (${plain(cm(w))})`;
  if (op === '+' || op === '-') {
    const W = op === '-' ? neg(w) : w;
    out = add2(z, W);
    if (op === '-') add('Subtracting flips both signs', `${cm(z)} + ${cbr(W)}`);
    add('Add the real parts', `${fmtR(z.a)} + ${W.a.isNegative() ? `(${fmtR(W.a)})` : fmtR(W.a)} = ${fmtR(out.a)}`, undefined, 're');
    add('Add the i parts', `${fmtR(z.b)} + ${W.b.isNegative() ? `(${fmtR(W.b)})` : fmtR(W.b)} = ${fmtR(out.b)}`, undefined, 'im');
    asks.push(askNum({ id: 're', teach: 'Treat i like a letter: real parts go with real parts, i’s with i’s.', prompt: 'What’s the real part of the answer?', answer: out.a.toNumber(), why: `The numbers without i ${op === '-' ? 'subtract' : 'add'} to ${plain(fmtR(out.a))}.`, after: `${fmtR(out.a)} + …i` }));
    asks.push(askNum({ id: 'im', teach: 'Now the numbers in front of i.', prompt: 'How many i’s?', answer: out.b.toNumber(), why: `So it’s ${plain(cm(out))}.`, after: cm(out) }));
  } else if (op === '*') {
    out = times(z, w);
    const [ac, ad, bc, bd] = [z.a.mul(w.a), z.a.mul(w.b), z.b.mul(w.a), z.b.mul(w.b)];
    add('Multiply every part by every part', `${fmtR(ac)} ${ad.isNegative() ? '-' : '+'} ${fmtR(ad.abs())}i ${bc.isNegative() ? '-' : '+'} ${fmtR(bc.abs())}i ${bd.isNegative() ? '-' : '+'} ${fmtR(bd.abs())}i^2`, 'Just like (a + b)(c + d).', 'foil');
    add('i² is −1', `${fmtR(bd)}i^2 = ${fmtR(bd.neg())}`, 'That’s the one rule that makes i special.', 'i2');
    add('Join the real parts and the i parts', cm(out), undefined, 'join');
    asks.push(askNum({ id: 'i2', teach: 'Multiply out like any two brackets. Then use the rule that makes i special: **i² = −1**.', prompt: `The i² piece is $${fmtR(bd)}i^2$. What plain number is that?`, answer: bd.neg().toNumber(), why: `${plain(fmtR(bd))} × (−1).`, slip: [[bd.toNumber(), 'i² is −1, so the sign flips.']], after: `${fmtR(bd)}i^2 = ${fmtR(bd.neg())}` }));
    asks.push(askNum({ id: 'join', teach: 'Join it with the other plain number.', prompt: 'What’s the real part altogether?', answer: out.a.toNumber(), why: `${plain(fmtR(ac))} + ${plain(fmtR(bd.neg()))} = ${plain(fmtR(out.a))}. The i parts make ${plain(fmtR(out.b))}i.`, after: cm(out) }));
  } else {
    if (size2(w).isZero()) return fail('Dividing by 0 doesn’t work.', 'w');
    const conj = { a: w.a, b: w.b.neg() };
    const top = times(z, conj);
    const d = size2(w);
    out = { a: top.a.div(d), b: top.b.div(d) };
    add('Multiply top and bottom by the conjugate of the bottom', `{${cbr(z)}${cbr(conj)}/${cbr(w)}${cbr(conj)}}`, 'The conjugate has the sign of the i part flipped.', 'conj');
    add('The bottom turns into a plain number', `${cbr(w)}${cbr(conj)} = ${fmtR(w.a)}^2 + ${w.b.isNegative() ? `(${fmtR(w.b)})` : fmtR(w.b)}^2 = ${fmtR(d)}`.replace(/(-\d+)\^2/, '($1)^2'), undefined, 'bottom');
    add('Multiply out the top', cm(top), 'Remember i² = −1.');
    add('Divide both parts', cm(out));
    asks.push(askPick({ id: 'conj', teach: 'You can’t leave i on the bottom. Multiplying by the **conjugate** clears it, because the i’s cancel.', prompt: `What’s the conjugate of $${cm(w)}$?`, options: [plain(cm(conj)), plain(cm(neg(w))), plain(cm({ a: w.a.neg(), b: w.b }))], why: 'Only the sign of the i part flips.', after: cm(conj) }));
    asks.push(askNum({ id: 'bottom', teach: '(a + bi)(a − bi) is always a² + b².', prompt: 'What’s the new bottom?', answer: d.toNumber(), why: `${plain(fmtR(w.a.abs()))}² + ${plain(fmtR(w.b.abs()))}² = ${plain(fmtR(d))}.`, after: `{${cm(top)}/${fmtR(d)}}` }));
  }
  const answer = cm(out);
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label, asks,
    figure: <Plane label="The two numbers and the answer on the complex plane" zs={[{ z: xy(z), name: 'z', tone: 'accent' }, { z: xy(w), name: 'w', tone: 'coral' }, { z: xy(out), name: 'answer', tone: 'green' }]} />,
    things: [{ kind: 'shape', shape: 'arrow', key: 'z', label: 'z', at: [[0, 0], xy(z)], names: ['', 'z'], adds: true }, { kind: 'shape', shape: 'arrow', key: 'w', label: 'w', at: [[0, 0], xy(w)], names: ['', 'w'], adds: true }, { kind: 'shape', shape: 'arrow', key: 'out', label: 'The answer', at: [[0, 0], xy(out)], names: ['', 'answer'] }],
    caption: op === '*' ? 'On the plane, multiplying adds the two angles and multiplies the lengths.' : op === '+' ? 'On the plane, adding puts one arrow on the end of the other.' : undefined,
    quantities: [{ key: 're', label: 'Real part', symbol: 'a', value: out.a.toNumber() }, { key: 'im', label: 'Imaginary part', symbol: 'b', value: out.b.toNumber() }],
    guide: { goal: `Work out ${label} in the form a + bi.`, idea: '**i** is the number whose square is −1. Otherwise it behaves like any letter: collect like terms, multiply out brackets, and swap i² for −1 whenever it shows up.', plan: ['Add or subtract: real with real, i with i.', 'Multiply: every part by every part, then i² = −1.', 'Divide: multiply top and bottom by the conjugate.'], watch: ['i² is −1, not 1.', 'The conjugate flips only the i part’s sign.'], check: op === '/' ? `Multiply your answer by ${plain(cm(w))}: you should get ${plain(cm(z))} back.` : op === '-' ? `Add ${plain(cm(w))} to your answer: you should get ${plain(cm(z))}.` : 'Look at the picture: the green arrow is the answer.' },
  };
}

function power(i: Inputs): KitOk {
  const z = readC(text(i, 'z', 'Type a number, like 1 + 2i.'), 'z');
  const k = num(i, 'n', 'the power', { int: true, min: 2, max: 40 });
  const { steps, add } = stepList();
  let out = z;
  const isI = z.a.isZero() && z.b.isOne();
  const label = `${isI ? 'i' : `(${plain(cm(z))})`} to the power ${k}`;
  for (let j = 2; j <= k; j++) {
    const next = times(out, z);
    if (!isI && (k <= 6 || j <= 3 || j === k)) add(`Power ${j}`, `${cbr(out)}${cbr(z)} = ${cm(next)}`, j === 2 ? 'Multiply out, with i² = −1.' : undefined, 'step');
    out = next;
  }
  const rem = k % 4;
  if (isI) {
    add('Powers of i go around in fours', 'i^1 = i,  i^2 = -1,  i^3 = -i,  i^4 = 1', undefined, 'cycle');
    add(`Divide ${k} by 4 and keep the remainder`, `${k} = 4 · ${Math.floor(k / 4)} + ${rem}`, undefined, 'cycle');
    add('So', `i^{${k}} = ${rem ? `i^${rem}` : 'i^4'} = ${cm(out)}`);
  }
  const answer = cm(out);
  const sq = times(z, z);
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: answer.length > 20 ? 'lg' : 'xl', steps, label,
    quantities: [{ key: 're', label: 'Real part', symbol: 'a', value: out.a.toNumber() }, { key: 'im', label: 'Imaginary part', symbol: 'b', value: out.b.toNumber() }],
    figure: isI ? undefined : k <= 6 ? <Plane label="Each power on the complex plane" zs={Array.from({ length: Math.min(k, 4) }, (_, j) => { let p = z; for (let t = 0; t < j; t++) p = times(p, z); return { z: xy(p), name: `z${['', '²', '³', '⁴'][j]}`, tone: (['accent', 'coral', 'green', 'accent'] as const)[j] }; })} /> : undefined,
    asks: isI
      ? [askNum({ id: 'cycle', teach: 'i, −1, −i, 1, and round again: the powers of i repeat every **4**.', prompt: `What’s the remainder when ${k} is divided by 4?`, answer: rem, why: `${k} = 4 × ${Math.floor(k / 4)} + ${rem}.`, after: `i^{${k}} = ${rem ? `i^${rem}` : '1'}` }), askPick({ id: 'end', teach: 'Match the remainder: 1 → i, 2 → −1, 3 → −i, 0 → 1.', prompt: `So $i^{${k}}$ is…`, options: [plain(answer), ...['i', '−1', '−i', '1'].filter((o) => o !== plain(answer))], why: `Remainder ${rem}.`, after: answer })]
      : [askNum({ id: 'step', teach: 'Start with the square: multiply it by itself, and swap i² for −1.', prompt: `What’s the real part of $${cbr(z)}^2$?`, answer: sq.a.toNumber(), why: `The square is ${plain(cm(sq))}.`, after: `${cbr(z)}^2 = ${cm(sq)}` }), askNum({ id: 'im', teach: k > 2 ? 'Keep multiplying by z until you reach the power.' : 'Now the i part: twice the two parts multiplied.', prompt: `What’s the number in front of i in $${cbr(z)}^{${k}}$?`, answer: out.b.toNumber(), why: `The answer is ${plain(answer)}.`, after: answer })],
    guide: { goal: `Work out ${label}.`, idea: 'A power is repeated multiplying. For i by itself the answers go around in a loop of four, so only the remainder matters.', plan: isI ? ['Divide the power by 4.', 'Use the remainder: i, −1, −i, 1.'] : ['Square it.', 'Multiply by z again until you reach the power.', 'Swap i² for −1 every time.'], watch: ['(a + bi)² is not a² + (bi)²: there’s a middle part.'], check: isI ? 'Count round the loop on your fingers.' : 'For big powers, polar form is quicker: raise the size to the power and multiply the angle.' },
  };
}

function polar(i: Inputs): KitOk {
  const z = readC(text(i, 'z', 'Type a number, like 1 + 2i.'), 'z');
  if (size2(z).isZero()) return fail('0 is right at the center: its size is 0 and it has no angle.', 'z');
  const { steps, add } = stepList();
  const s2 = size2(z);
  const mod = fmtSurd(sqrtRational(s2));
  const [a, b] = xy(z);
  const r = Math.hypot(a, b);
  const deg = (Math.atan2(b, a) * 180) / Math.PI;
  const pos = deg < 0 ? deg + 360 : deg;
  const quad = a > 0 && b > 0 ? 1 : a < 0 && b > 0 ? 2 : a < 0 && b < 0 ? 3 : a > 0 && b < 0 ? 4 : 0;
  const sq = (x: Rational) => `${x.isNegative() || !x.isInteger() ? `(${fmtR(x)})` : fmtR(x)}^2`;
  add('Size: Pythagoras on the two parts', `|z| = √{${sq(z.a)} + ${sq(z.b)}} = √{${fmtR(s2)}} = ${mod}`, undefined, 'mod');
  if (quad) {
    add('Angle: tangent is up over across', `tan θ = {${fmtR(z.b)}/${fmtR(z.a)}}`, `The point is in quadrant ${quad}, so the angle has to land there.`, 'ang');
    if (quad === 1) add('Work it out', `θ ${eqn(pos)}°`);
    else add('Fix the quadrant', `θ = ${quad === 4 ? '360° - ' : '180° '}${quad === 4 ? '' : quad === 2 ? '- ' : '+ '}${n(Math.abs((Math.atan(b / a) * 180) / Math.PI))}° ≈ ${n(pos)}°`, 'A calculator’s tan⁻¹ only gives angles between −90° and 90°.', 'ang');
  } else add('It’s right on an axis', `θ = ${n(pos)}°`, undefined, 'ang');
  const answer = `${mod}("cos" ${n(pos)}° + i "sin" ${n(pos)}°)`;
  add('Put them together', answer);
  const label = `Polar form of ${plain(cm(z))}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label,
    details: [{ label: 'Size (modulus)', value: `|z| = ${mod}${sqrtRational(s2).r === 1n ? '' : ` ≈ ${n(r)}`}` }, { label: 'Angle', value: `θ ${eqn(pos)}° = ${n((pos * Math.PI) / 180)} "rad"` }, { label: 'Conjugate', value: cm({ a: z.a, b: z.b.neg() }) }],
    figure: <Plane label="The number on the complex plane" zs={[{ z: [a, b], name: plain(cm(z)), tone: 'accent' }]} circle={r} />,
    things: [{ kind: 'shape', shape: 'arrow', key: 'z', label: 'z', at: [[0, 0], [a, b]], names: ['', 'z'] }],
    quantities: [{ key: 'r', label: 'Size', symbol: '|z|', value: r }, { key: 'theta', label: 'Angle', symbol: 'θ', value: pos, unit: '°', dim: 'angle' }],
    asks: [askNum({ id: 'mod', teach: 'A complex number is a point: across by the real part, up by the i part. Its **size** is how far it is from 0, by Pythagoras.', prompt: `What’s $|${cm(z)}|$?`, answer: r, why: `√(${plain(fmtR(z.a))}² + ${plain(fmtR(z.b))}²) = ${plain(mod)}.`, slip: [[s2.toNumber(), 'Take the square root too.']], after: `|z| = ${mod}` }), askNum({ id: 'ang', teach: `The angle is measured from the positive real side, turning up. ${quad > 1 ? 'Check which quadrant the point is in: the calculator’s tan⁻¹ can be off by 180°.' : ''}`, prompt: 'What’s the angle in degrees, from 0 to 360?', answer: pos, places: 1, why: `About ${n(pos)}°.`, after: answer })],
    guide: { goal: `Write ${plain(cm(z))} as a size and an angle.`, idea: 'Think of a complex number as an **arrow** from 0. Its length is the size (modulus), and its direction is the angle (argument). Multiplying two numbers multiplies the lengths and adds the angles.', plan: ['Size: √(a² + b²).', 'Angle: tan⁻¹(b / a), fixed for the quadrant.', 'Write r(cos θ + i sin θ).'], watch: ['The calculator gives the wrong angle in quadrants 2 and 3: add 180°.'], check: `Multiply back: size × cos θ should be ${plain(fmtR(z.a))}, and size × sin θ should be ${plain(fmtR(z.b))}.` },
  };
}

function rootsOf(i: Inputs): KitOk {
  const z = readC(text(i, 'z', 'Type a number, like 8 or −4 + 4i.'), 'z');
  const k = num(i, 'k', 'which root', { int: true, min: 2, max: 12 });
  if (size2(z).isZero()) return fail('The only root of 0 is 0.', 'z');
  const [a, b] = xy(z);
  const r = Math.hypot(a, b);
  const deg0 = (Math.atan2(b, a) * 180) / Math.PI;
  const deg = deg0 < 0 ? deg0 + 360 : deg0;
  const s = Math.pow(r, 1 / k);
  const nth = k === 2 ? 'square' : k === 3 ? 'cube' : `${k}th`;
  const all = Array.from({ length: k }, (_, j) => (deg + 360 * j) / k);
  const f = (d: number): Markup => {
    const clean = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);
    const [x, y] = [clean(s * Math.cos((d * Math.PI) / 180)), clean(s * Math.sin((d * Math.PI) / 180))];
    const im = Math.abs(Math.abs(y) - 1) < 1e-9 ? 'i' : `${n(Math.abs(y))}i`;
    return y === 0 ? n(x) : x === 0 ? `${y < 0 ? '-' : ''}${im}` : `${n(x)} ${y < 0 ? '-' : '+'} ${im}`;
  };
  const { steps, add } = stepList();
  add('Write it in polar form', `|z| ${eqn(r)},   θ ${eqn(deg)}°`, undefined, 'polar');
  add(`Take the ${nth} root of the size`, `${k === 2 ? '√' : `""^${k}√`}{${n(r)}} ${eqn(s)}`, 'Every root has this size, so they all sit on one circle.', 'size');
  add(`Divide the angle by ${k}`, `{${n(deg)}°/${k}} ${eqn(deg / k)}°`, undefined, 'angle');
  add(`Go around the circle in steps of 360° ÷ ${k}`, all.map((d) => `${n(d)}°`).join(',  '), `There are always exactly ${k} of them, evenly spread.`, 'spread');
  add('Turn each one back into a + bi', all.map(f).join(',   '));
  const answer = all.map(f).join(',   ');
  const label = `${k === 2 ? 'Square' : k === 3 ? 'Cube' : `${k}th`} roots of ${plain(cm(z))}`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label,
    // √(−4) is one number, 2i. Both of them square to −4, but the sign only means the first.
    details: k === 2 && b === 0 && a < 0 ? [{ label: 'The √ sign means', value: `√{${cm(z)}} = ${f(all[0])}` }] : undefined,
    quantities: [{ key: 'size', label: 'Size of every root', symbol: 'r', value: s }, { key: 'deg', label: 'Angle of the first root', symbol: 'θ', value: all[0], unit: '°', dim: 'angle' }],
    graph: { text: circleText(0, 0, s * s), points: all.map((d): [number, number] => [s * Math.cos((d * Math.PI) / 180), s * Math.sin((d * Math.PI) / 180)]), around: [[-s, -s], [s, s]] },
    figure: <Plane label={`The ${k} roots, evenly spread round a circle`} circle={s} zs={all.map((d, j) => ({ z: [s * Math.cos((d * Math.PI) / 180), s * Math.sin((d * Math.PI) / 180)], name: j < 6 ? `${j + 1}` : '', tone: j ? 'accent' : 'coral' }))} />,
    asks: [askNum({ id: 'size', teach: 'Roots are easiest in polar form. The size of every root is the ordinary root of the size.', prompt: `The size of ${plain(cm(z))} is ${n(r)}. What’s its ${nth} root?`, answer: s, why: `${plain(n(s))} to the power ${k} is ${plain(n(r))}.`, after: `"size" ${eqn(s)}` }), askNum({ id: 'spread', teach: `There are always ${k} answers, spread evenly around a circle.`, prompt: 'How many degrees apart are they?', answer: 360 / k, why: `360° ÷ ${k}.`, after: all.map((d) => `${n(d)}°`).join(',  ') })],
    guide: { goal: `Find all ${k} ${nth} roots.`, idea: `Raising to a power multiplies the angle by ${k}, so taking a root **divides** it by ${k}. Going around an extra full turn first gives a different root each time, which is why there are ${k}.`, plan: ['Polar form: size and angle.', 'Root of the size, angle ÷ n.', 'Add 360° ÷ n for each of the others.'], check: `Raise any of them to the power ${k}: you should get ${plain(cm(z))} back.` },
  };
}

const Z: KitField = { kind: 'expr', key: 'z', label: 'Number', placeholder: '3 + 2i', reads };
const rc = (r: () => number) => `${String(nz(r, -7, 7)).replace('-', '−')} ${pick(r, ['+', '−'])} ${int(r, 2, 7)}i`;
const kit: KitDef = {
  modes: [
    { id: 'arith', label: 'Arithmetic', title: 'Add, subtract, multiply, divide', fields: [OP, { ...Z, label: 'First number z' } as KitField, { kind: 'expr', key: 'w', label: 'Second number w', placeholder: '1 − 4i', reads }], solve: arithmetic, examples: [{ c_op: '*', z: '3 + 2i', w: '1 − 4i' }, { c_op: '/', z: '5 + i', w: '2 − 3i' }, { c_op: '-', z: '4 − 3i', w: '−2 + 5i' }], make: (r, cur) => ({ c_op: cur.c_op ?? '*', z: rc(r), w: rc(r) }) },
    { id: 'power', label: 'Powers', title: 'Powers of i and of a + bi', fields: [Z, { kind: 'num', key: 'n', label: 'Power', placeholder: '2' }], solve: power, examples: [{ z: '1 + 2i', n: '3' }, { z: 'i', n: '27' }], make: (r, cur) => (cur.z?.trim() === 'i' ? { z: 'i', n: String(int(r, 5, 40)) } : { z: `${int(r, 1, 4)} ${pick(r, ['+', '−'])} ${int(r, 2, 4)}i`, n: String(int(r, 2, 3)) }) },
    { id: 'polar', label: 'Size & angle', title: 'Modulus, argument and polar form', fields: [Z], solve: polar, examples: [{ z: '3 + 4i' }, { z: '−1 + i' }, { z: '2 − 5i' }], make: (r) => ({ z: rc(r) }) },
    { id: 'roots', label: 'Roots', title: 'All the square, cube or nth roots', fields: [{ ...Z, placeholder: '8' } as KitField, { kind: 'num', key: 'k', label: 'Which root (2 = square)', placeholder: '3' }], solve: rootsOf, examples: [{ z: '8', k: '3' }, { z: '−16', k: '4' }, { z: '3 + 4i', k: '2' }], make: (r) => ({ z: pick(r, [String(int(r, 2, 40)), `−${int(r, 2, 81)}`, rc(r), `${int(r, 1, 20)}i`]), k: String(int(r, 2, 6)) }) },
  ],
  khan: [khan('unit', 'Complex numbers', 'https://www.khanacademy.org/math/algebra2/x2ec2f6f830c9fb89:complex')],
};
export default kit;
