import { useTidyLabels } from '../../components/tools/tidyLabels';
import { rightTriangle, vector } from '../../links/sets';
import { Fig, Tag, type Label } from '../../components/tools/figures';
import { figEdit } from '../../components/tools/problem/fields';
import type { Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, eqn, fail, has, int, khan, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk, type Picture } from '../kit';
import { Typed, typed } from '../triPicture';
import { DEG, plain } from './geo';
import { ang, cosD, r4, sinD } from './triangle';
import { wordTable } from '../../state/wordTable';

/** Trig out in the world: looking up at a tree, two sightings of the same tower, and bearings on a map. */

const tanD = (d: number) => Math.tan(d / DEG);
type Choice = Extract<KitField, { kind: 'choice' }>;
const LOOK: Choice = { kind: 'choice', key: 'c_look', label: 'Looking', options: [{ id: 'up', label: 'Up', title: 'Angle of elevation' }, { id: 'down', label: 'Down', title: 'Angle of depression' }] };
const SIDE: Choice = { kind: 'choice', key: 'c_side', label: 'Standing', options: [{ id: 'same', label: 'On the same side', title: 'Walk toward it and look again' }, { id: 'both', label: 'On both sides', title: 'One on each side of it' }] };
const on = (key: string, label: string, optional = false): KitField => ({ kind: 'num', key, label, optional, inPicture: true });
const flat = (m: Markup) => plain(m).replace(/\s+/g, ' ');

// ─── Looking up or down ────────────────────────────────────────────────

type Part = 'A' | 'h' | 'd' | 'l';
const SAY = (up: boolean): Record<Part, string> => ({ A: up ? 'angle of elevation' : 'angle of depression', h: up ? 'height' : 'drop', d: 'ground distance', l: 'line of sight' });

function look(i: Inputs): KitOk {
  const up = choiceOf(LOOK, i) === 'up';
  const say = SAY(up);
  const t: Partial<Record<Part, number>> = {};
  if (has(i, 'A')) t.A = num(i, 'A', `the ${say.A}`, { above: 0, max: 89.99 });
  for (const k of ['h', 'd', 'l'] as const) if (has(i, k)) t[k] = num(i, k, `the ${say[k]}`, { above: 0 });
  const eye = up && has(i, 'eye') ? num(i, 'eye', 'the eye height', { min: 0 }) : 0;
  const given = Object.keys(t) as Part[];
  if (given.length < 2) fail(given.length ? 'One more: UJI needs two of the angle, height, distance and line of sight.' : 'Type two things: an angle and a length, or two lengths.', (['A', 'd', 'h', 'l'] as const).find((k) => t[k] === undefined));
  if (given.length > 2) fail('Two are enough. Leave the ones you want to find empty.', given[given.length - 1]);
  if (t.l !== undefined && t.l <= (t.h ?? t.d ?? 0)) fail('The line of sight is the slanted side, so it has to be the longest.', 'l');
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const ask = (id: string, teach: string, prompt: string, answer: number, calc: string, why: string, after: Markup) => asks.push(askNum({ id, teach, prompt, answer, places: 1, calc, why, after }));
  if (t.A !== undefined) {
    const A = t.A;
    const [f, F] = [ang(A), np(A)];
    const k = given.find((g) => g !== 'A')!;
    const v = t[k]!;
    const how: Record<string, [Part, number, Markup, string, string][]> = {
      d: [['h', v * tanD(A), `h = d · tan A = ${n(v)} · tan ${f}`, `${np(v)} × tan(${F})`, `The ${say.h} is **opposite** the angle and the distance is **adjacent**: that’s tangent (TOA).`], ['l', v / cosD(A), `l = {d/cos A} = {${n(v)}/cos ${f}}`, `${np(v)} ÷ cos(${F})`, 'The line of sight is the hypotenuse, and you know the adjacent side: that’s cosine (CAH), turned around.']],
      h: [['d', v / tanD(A), `d = {h/tan A} = {${n(v)}/tan ${f}}`, `${np(v)} ÷ tan(${F})`, `You know the **opposite** side and want the **adjacent** one: tangent, turned around.`], ['l', v / sinD(A), `l = {h/sin A} = {${n(v)}/sin ${f}}`, `${np(v)} ÷ sin(${F})`, 'The line of sight is the hypotenuse, and you know the opposite side: that’s sine (SOH), turned around.']],
      l: [['h', v * sinD(A), `h = l · sin A = ${n(v)} · sin ${f}`, `${np(v)} × sin(${F})`, `The line of sight is the hypotenuse, and the ${say.h} is **opposite** the angle: that’s sine (SOH).`], ['d', v * cosD(A), `d = l · cos A = ${n(v)} · cos ${f}`, `${np(v)} × cos(${F})`, 'The ground distance is **adjacent** to the angle: that’s cosine (CAH).']],
    };
    for (const [part, val, eq, calc, teach] of how[k]) {
      t[part] = val;
      add(`The ${say[part]}`, `${eq} ${eqn(val)}`, undefined, part);
      ask(part, teach, `What’s the ${say[part]}?`, val, calc, `${part} ${plain(eqn(val))}.`, `${part} ${eqn(val)}`);
    }
  } else {
    const [v, f, eq, calc]: [number, string, Markup, string] = t.h !== undefined && t.d !== undefined ? [t.h / t.d, 'tan', `{h/d} = {${n(t.h)}/${n(t.d)}}`, `tan⁻¹(${np(t.h)} ÷ ${np(t.d)})`] : t.h !== undefined ? [t.h / t.l!, 'sin', `{h/l} = {${n(t.h)}/${n(t.l!)}}`, `sin⁻¹(${np(t.h)} ÷ ${np(t.l!)})`] : [t.d! / t.l!, 'cos', `{d/l} = {${n(t.d!)}/${n(t.l!)}}`, `cos⁻¹(${np(t.d!)} ÷ ${np(t.l!)})`];
    const A = (f === 'tan' ? Math.atan(v) : f === 'sin' ? Math.asin(v) : Math.acos(v)) * DEG;
    add(`The ${say.A}`, `${f} A = ${eq} ${eqn(v)},  A = ${f}^{-1}(${n(r4(v))}) ${eqn(A)}°`, { tan: 'Opposite over adjacent.', sin: 'Opposite over hypotenuse.', cos: 'Adjacent over hypotenuse.' }[f], 'A');
    ask('A', `You know two sides. ${{ tan: `The ${say.h} is opposite the angle and the ground is adjacent: **tangent**.`, sin: `The ${say.h} is opposite the angle and the line of sight is the hypotenuse: **sine**.`, cos: 'The ground is adjacent and the line of sight is the hypotenuse: **cosine**.' }[f]} Undo it to get the angle.`, `What’s the ${say.A}, in degrees?`, A, calc, `${f} A ${plain(eqn(v))}.`, `A ${eqn(A)}°`);
    t.A = A;
    const miss = (['h', 'd', 'l'] as const).find((k) => t[k] === undefined)!;
    const [p, q] = (['h', 'd', 'l'] as const).filter((k) => k !== miss).map((k) => t[k]!);
    const val = miss === 'l' ? Math.hypot(p, q) : Math.sqrt(q * q - p * p);
    t[miss] = val;
    add(`The ${say[miss]}: Pythagoras`, miss === 'l' ? `l = √{${n(p)}^2 + ${n(q)}^2} ${eqn(val)}` : `${miss} = √{${n(q)}^2 - ${n(p)}^2} ${eqn(val)}`, undefined, miss);
    ask(miss, 'It’s a right triangle, so Pythagoras gives the last side.', `What’s the ${say[miss]}?`, val, miss === 'l' ? `√(${np(p)}² + ${np(q)}²)` : `√(${np(q)}² − ${np(p)}²)`, `${miss} ${plain(eqn(val))}.`, `${miss} ${eqn(val)}`);
  }
  const T = t as Record<Part, number>;
  const total = T.h + eye;
  if (eye) {
    add('Add the eye height', `${n(T.h)} + ${n(eye)} ${eqn(total)}`, 'The triangle starts at the eyes, not the ground.', 'eye');
    ask('eye', `The triangle starts at **eye level**, so it leaves out the ${np(eye)} from the ground up to the eyes.`, 'How tall is it from the ground?', total, `${np(T.h)} + ${np(eye)}`, `${np(T.h)} + ${np(eye)}.`, `"height" ${eqn(total)}`);
  }
  const miss = (['A', 'h', 'd', 'l'] as const).filter((k) => !given.includes(k));
  const name: Record<Part, string> = { A: 'angle', h: say.h, d: 'distance', l: 'line of sight' };
  const answer = [...(eye ? [`"full height" ${eqn(total)}`] : []), ...miss.map((k) => `"${eye && k === 'h' ? 'above eye level' : name[k]}" ${eqn(T[k])}${k === 'A' ? '°' : ''}`)].join(',  ');
  const lab = (k: Part): Label => ({ text: `${np(r4(T[k]))}${k === 'A' ? '°' : ''}`, unknown: !given.includes(k) });
  return {
    ok: true, answer, answerPlain: flat(answer), answerSize: 'lg', steps,
    label: `Looking ${up ? 'up' : 'down'}, ${given.map((k) => `${name[k]} ${np(T[k])}${k === 'A' ? '°' : ''}`).join(' and ')}`,
    caption: 'Lengths come out in the same unit they went in.',
    figure: up ? <LookUp ratio={T.h / T.d} A={lab('A')} h={lab('h')} d={lab('d')} l={lab('l')} eye={eye ? { text: `eyes ${np(eye)}` } : undefined} /> : <LookDown ratio={T.h / T.d} A={lab('A')} h={lab('h')} d={lab('d')} l={lab('l')} />,
    things: [rightTriangle(T.h, T.d)],
    quantities: [{ key: 'h', label: up ? 'Height' : 'Drop', symbol: 'h', value: eye ? total : T.h }, { key: 'd', label: 'Ground distance', symbol: 'd', value: T.d }, { key: 'l', label: 'Line of sight', symbol: 'l', value: T.l }, { key: 'A', label: up ? 'Angle of elevation' : 'Angle of depression', symbol: 'A', value: T.A, unit: '°', dim: 'angle' }],
    asks,
    guide: {
      goal: `Find the ${miss.map((k) => say[k]).join(' and the ')}.`,
      idea: up ? 'Look up at something and you’ve made a **right triangle**: flat ground, straight up, and your line of sight. The **angle of elevation** is how far up you tip your head from level.' : 'The **angle of depression** is measured **down from level**, not from the cliff. It’s the same size as the angle looking back up from the bottom, so use it there.',
      plan: ['Mark what you know on the picture.', 'Name the sides from the angle: opposite, adjacent, hypotenuse.', 'Pick sine, cosine or tangent.', ...(eye ? ['Add the eye height at the end.'] : [])],
      watch: [up ? 'If it says how tall the person is, add it at the end.' : 'The angle isn’t the one between the cliff and the line of sight. That one is 90° minus it.', 'The calculator has to be in degrees.'],
      check: `At 45° the ${say.h} and the distance are equal. Steeper than that, the ${say.h} is bigger.`,
    },
  };
}

const clampR = (r: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Number.isFinite(r) && r > 0 ? r : 0.6));
/** Someone small, standing at x with their feet at y. */
const Person = ({ x, y }: { x: number; y: number }) => (
  <g className="sight-person">
    <circle cx={x} cy={y - 24} r={4} />
    <path d={`M${x},${y - 20} V${y - 8} M${x},${y - 8} L${x - 4},${y} M${x},${y - 8} L${x + 4},${y} M${x - 5},${y - 14} H${x + 5}`} />
  </g>
);
type Marks = { ratio: number; A: Label; h: Label; d: Label; l: Label };

function LookUp({ ratio, A, h, d, l, eye }: Marks & { eye?: Label }) {
  const [ground, ex, ox] = [164, 38, 212];
  const ey = ground - 24;
  const top = ey - (ox - ex) * clampR(ratio, 0.34, 0.7);
  const a = Math.atan2(ey - top, ox - ex);
  return (
    <Fig W={300} H={196} className="fig-any" label="Someone looking up at the top of a building">
      <path d={`M${ex},${ey} L${ox},${ey} L${ox},${top} Z`} className="fig-shape" />
      <rect x={ox} y={top} width={22} height={ground - top} className="sight-thing" />
      <line x1={8} y1={ground} x2={292} y2={ground} className="fig-axis" />
      <polyline points={`${ox - 10},${ey} ${ox - 10},${ey - 10} ${ox},${ey - 10}`} className="fig-mark" />
      <path d={`M${ex + 32},${ey} A32,32 0 0 0 ${ex + 32 * Math.cos(a)},${ey - 32 * Math.sin(a)}`} className={`fig-arc ${A.unknown ? 'is-unknown' : ''}`} />
      <Person x={ex} y={ground} />
      <Tag x={ex + 40} y={ey - 11} anchor="start" label={A} />
      <Tag x={ox + 28} y={(ey + top) / 2} anchor="start" label={h} />
      <Tag x={(ex + ox) / 2 + (eye ? 28 : 0)} y={ground + 16} label={d} />
      <Tag x={(ex + ox) / 2 - 8} y={(ey + top) / 2 - 10} anchor="end" label={l} />
      {eye && <Tag x={ex + 6} y={ground + 16} label={eye} />}
    </Fig>
  );
}

function LookDown({ ratio, A, h, d, l }: Marks) {
  const [ground, ex, ox] = [172, 66, 250];
  const ey = ground - (ox - ex) * clampR(ratio, 0.4, 0.72);
  const a = Math.atan2(ground - ey, ox - ex);
  return (
    <Fig W={300} H={204} className="fig-any" label="Someone on a cliff looking down at a boat">
      <path d={`M${ex},${ey} L${ox},${ground} L${ex},${ground} Z`} className="fig-shape" />
      <path d={`M6,${ground} V${ey + 24} H${ex - 8} L${ex},${ey + 32} V${ground} Z`} className="sight-thing" />
      <line x1={ex} y1={ey} x2={ox} y2={ey} className="fig-dash" />
      <line x1={6} y1={ground} x2={294} y2={ground} className="fig-axis" />
      <path d={`M${ox - 12},${ground - 6} h26 l-6,6 h-14 z M${ox},${ground - 7} v-15 l10,15 z`} className="sight-boat" />
      <path d={`M${ex + 32},${ey} A32,32 0 0 1 ${ex + 32 * Math.cos(a)},${ey + 32 * Math.sin(a)}`} className={`fig-arc ${A.unknown ? 'is-unknown' : ''}`} />
      <Person x={ex - 14} y={ey + 24} />
      <Tag x={ex + 44} y={ey + 12} anchor="start" label={A} />
      <Tag x={ex + 6} y={ground - (ground - ey) * 0.32} anchor="start" label={h} />
      <Tag x={(ex + ox) / 2} y={ground + 16} label={d} />
      <Tag x={(ex + ox) / 2 + 28} y={(ey + ground) / 2 - 6} anchor="start" label={l} />
    </Fig>
  );
}

function LookPicture({ p }: { p: Picture }) {
  const up = choiceOf(LOOK, p.inputs) === 'up';
  const say = SAY(up);
  const [A, h, d, l] = (['A', 'h', 'd', 'l'] as const).map((k) => typed(p.inputs, k));
  const ratio = A && A < 90 ? tanD(A) : h && d ? h / d : h && l && l > h ? h / Math.sqrt(l * l - h * h) : d && l && l > d ? Math.sqrt(l * l - d * d) / d : 0.55;
  const box = (k: Part): Label => ({ text: k, unknown: !p.inputs[k]?.trim(), edit: figEdit(p, k, say[k], { prefix: `${k} =`, suffix: k === 'A' ? '°' : undefined, inputRef: k === 'A' ? p.firstRef : undefined }) });
  const all = { ratio, A: box('A'), h: box('h'), d: box('d'), l: box('l') };
  return (
    <Typed hint={up ? 'Click the picture to type two things. Eye height is only for problems that give it. A shadow works too: d is the shadow, A is how high the sun is.' : 'Click the picture to type two things. A is measured down from level.'}>
      {up ? <LookUp {...all} eye={{ text: 'eyes', edit: figEdit(p, 'eye', 'Eye height', { prefix: 'eyes', placeholder: '0', optional: true }) }} /> : <LookDown {...all} />}
    </Typed>
  );
}

// ─── Two sightings of the same thing ───────────────────────────────────

function two(i: Inputs): KitOk {
  const same = choiceOf(SIDE, i) === 'same';
  const A = num(i, 'A', same ? 'the far angle' : 'the left angle', { above: 0, max: 89.99 });
  const B = num(i, 'B', same ? 'the near angle' : 'the right angle', { above: 0, max: 89.99 });
  const d = num(i, 'd', 'the distance between the two spots', { above: 0 });
  if (same && B <= A) fail('Closer in, you look up more steeply, so the near angle B has to be bigger than A.', 'B');
  const { steps, add } = stepList();
  const [tA, tB] = [tanD(A), tanD(B)];
  const x = same ? (d * tA) / (tB - tA) : (d * tB) / (tA + tB);
  const h = same ? x * tB : x * tA;
  const xs = same ? 'the near spot' : 'the left spot';
  add('Write the height twice', same ? `h = x · tan ${ang(B)},  h = (x + ${n(d)}) · tan ${ang(A)}` : `h = x · tan ${ang(A)},  h = (${n(d)} - x) · tan ${ang(B)}`, `x is how far ${xs} is from the bottom. Both are opposite over adjacent.`, 'set');
  add('They’re the same height', same ? `x · tan ${ang(B)} = (x + ${n(d)}) · tan ${ang(A)}` : `x · tan ${ang(A)} = (${n(d)} - x) · tan ${ang(B)}`);
  add('Get x alone', same ? `x = {${n(d)} · tan ${ang(A)}/tan ${ang(B)} - tan ${ang(A)}} ${eqn(x)}` : `x = {${n(d)} · tan ${ang(B)}/tan ${ang(A)} + tan ${ang(B)}} ${eqn(x)}`, 'Multiply out, then gather the x terms on one side.', 'x');
  add('Then the height', `h = ${n(r4(x))} · tan ${ang(same ? B : A)} ${eqn(h)}`, undefined, 'h');
  const answer = `"height" ${eqn(h)}`;
  const far = same ? x + d : d - x;
  return {
    ok: true, answer, answerPlain: flat(answer), steps, label: `Two sightings: ${np(A)}° and ${np(B)}°, ${np(d)} apart`,
    details: same ? [{ label: 'Near spot to the bottom', value: `x ${eqn(x)}` }, { label: 'Far spot to the bottom', value: `x + ${n(d)} ${eqn(far)}` }] : [{ label: 'Left spot to the bottom', value: `x ${eqn(x)}` }, { label: 'Right spot to the bottom', value: `${n(d)} - x ${eqn(far)}` }],
    figure: <TwoSpots same={same} angles={[A, B]} A={{ text: `${np(A)}°` }} B={{ text: `${np(B)}°` }} d={{ text: np(d) }} h={{ text: np(r4(h)), unknown: true }} x={{ text: `x ${plain(eqn(r4(x)))}` }} />,
    quantities: [{ key: 'h', label: 'Height', symbol: 'h', value: h }, { key: 'x', label: `Distance from ${xs}`, symbol: 'x', value: x }],
    asks: [
      askPick({ id: 'set', teach: 'Neither spot gives the height alone, because you don’t know how far away it is. Call that **x**, and write the height from both spots.', prompt: `Which one is the height seen from ${xs}?`, options: [`x · tan ${np(same ? B : A)}°`, `x · sin ${np(same ? B : A)}°`, `x ÷ tan ${np(same ? B : A)}°`], why: 'The height is opposite the angle and x is adjacent, so it’s tangent.', after: same ? `h = x · tan ${ang(B)},  h = (x + ${n(d)}) · tan ${ang(A)}` : `h = x · tan ${ang(A)},  h = (${n(d)} - x) · tan ${ang(B)}` }),
      askNum({ id: 'x', teach: `Both are the same height, so set them equal and solve for x. It works out to **${same ? 'd · tan A ÷ (tan B − tan A)' : 'd · tan B ÷ (tan A + tan B)'}**.`, prompt: 'What’s x?', answer: x, places: 1, calc: same ? `${np(d)} × tan(${np(A)}) ÷ (tan(${np(B)}) − tan(${np(A)}))` : `${np(d)} × tan(${np(B)}) ÷ (tan(${np(A)}) + tan(${np(B)}))`, why: `The tangents are ${np(r4(tA))} and ${np(r4(tB))}.`, after: `x ${eqn(x)}` }),
      askNum({ id: 'h', teach: 'Put x back into the height.', prompt: 'How tall is it?', answer: h, places: 1, calc: `${np(x)} × tan(${np(same ? B : A)})`, why: `h ${plain(eqn(h))}.`, after: `h ${eqn(h)}` }),
    ],
    guide: { goal: 'Find a height you can’t walk up to and measure.', idea: 'Two looks from two places give **two equations with the same height**. That’s enough to find both the height and the distance.', plan: ['Call the distance you don’t know x.', 'Write the height from each spot with tangent.', 'Set them equal and solve for x.', 'Use x to get the height.'], watch: [same ? 'From the far spot the distance is x **plus** the walk.' : 'The two distances add up to the whole gap.', 'Don’t round x too early.'], check: `Work out the height from the other spot too: ${np(r4(far))} × tan(${np(same ? A : B)}°) should match.` },
  };
}

function TwoSpots({ same, angles, A, B, d, h, x }: { same: boolean; angles: [number | undefined, number | undefined]; A: Label; B: Label; d: Label; h: Label; x?: Label }) {
  const [ground, P] = [136, 34];
  const base = same ? 236 : 150;
  const tall = 112;
  const Q = same ? base - clampR(tall / tanD(angles[1] ?? 58), 44, 104) : 266;
  // On both sides, the steeper look is from the nearer spot.
  const at = same ? base : Math.max(104, Math.min(196, P + ((Q - P) * tanD(angles[1] ?? 45)) / (tanD(angles[0] ?? 45) + tanD(angles[1] ?? 45))));
  const top = ground - tall;
  const dim = (x1: number, x2: number, y: number) => <path d={`M${x1},${y - 4} V${y + 4} M${x2},${y - 4} V${y + 4} M${x1},${y} H${x2}`} className="sight-dim" />;
  const arc = (px: number, m: Label, flip = false) => { const a = Math.atan2(tall, Math.abs(at - px)); const s = flip ? -1 : 1; return <path d={`M${px + s * 20},${ground} A20,20 0 0 ${flip ? 1 : 0} ${px + s * 20 * Math.cos(a)},${ground - 20 * Math.sin(a)}`} className={`fig-arc ${m.unknown ? 'is-unknown' : ''}`} />; };
  return (
    <Fig W={300} H={204} className="fig-any" label={same ? 'Two spots on the same side of a tower' : 'Two spots, one on each side of a tower'}>
      <path d={`M${P},${ground} L${at},${top} L${same ? at : Q},${ground} Z`} className="fig-shape" />
      <line x1={Q} y1={ground} x2={at} y2={top} className="sight-line" />
      <path d={`M${at - 5},${ground} L${at},${top} L${at + 5},${ground} Z`} className="sight-thing" />
      <line x1={8} y1={ground} x2={292} y2={ground} className="fig-axis" />
      {arc(P, A)}
      {arc(Q, B, !same)}
      <circle cx={P} cy={ground} r={3.4} className="fig-dot" />
      <circle cx={Q} cy={ground} r={3.4} className="fig-dot" />
      <Tag x={P + 2} y={ground + 17} label={A} />
      <Tag x={Q} y={ground + 17} label={B} />
      {dim(P, Q, ground + 38)}
      <Tag x={(P + Q) / 2} y={ground + 55} label={d} />
      {same && x && <>{dim(Q, at, ground + 38)}<Tag x={(Q + at) / 2} y={ground + 55} label={x} /></>}
      <Tag x={at + (same ? 12 : 11)} y={same ? (top + ground) / 2 : ground - 14} anchor="start" label={h} />
    </Fig>
  );
}

function TwoPicture({ p }: { p: Picture }) {
  const same = choiceOf(SIDE, p.inputs) === 'same';
  const angle = (k: string) => { const v = typed(p.inputs, k); return v && v < 90 ? v : undefined; };
  const box = (k: string, name: string): Label => ({ text: k, unknown: !p.inputs[k]?.trim(), edit: figEdit(p, k, name, { prefix: `${k} =`, suffix: k === 'd' ? undefined : '°', inputRef: k === 'A' ? p.firstRef : undefined }) });
  return (
    <Typed hint={same ? 'Click the picture to type the angle from far away, the angle from closer in, and how far you walked.' : 'Click the picture to type both angles and how far apart the two spots are.'}>
      <TwoSpots same={same} angles={[angle('A'), angle('B')]} A={box('A', same ? 'Far angle' : 'Left angle')} B={box('B', same ? 'Near angle' : 'Right angle')} d={box('d', 'Distance between')} h={{ text: 'h' }} x={{ text: 'x' }} />
    </Typed>
  );
}

// ─── Bearings ──────────────────────────────────────────────────────────

const POINTS = wordTable<number>({ N: 0, NNE: 22.5, NE: 45, ENE: 67.5, E: 90, ESE: 112.5, SE: 135, SSE: 157.5, S: 180, SSW: 202.5, SW: 225, WSW: 247.5, W: 270, WNW: 292.5, NW: 315, NNW: 337.5 });
/** N 40° E, 040°, 310, due west or SW, as degrees clockwise from north. Null if it isn't one. */
export function readBearing(raw: string): number | null {
  const s = raw.trim().toUpperCase().replace(/NORTH/g, 'N').replace(/SOUTH/g, 'S').replace(/EAST/g, 'E').replace(/WEST/g, 'W').replace(/DUE|DEGREES?|DEG|[°\s.,-]+(?!\d)|\s+/g, '');
  if (s in POINTS) return POINTS[s];
  const q = /^([NS])(\d+(?:\.\d+)?)([EW])$/.exec(s);
  if (q) {
    const v = Number(q[2]);
    if (v > 90) return null;
    return ((q[1] === 'N' ? (q[3] === 'E' ? v : 360 - v) : q[3] === 'E' ? 180 - v : 180 + v) + 360) % 360;
  }
  return /^\d+(\.\d+)?$/.test(s) && Number(s) <= 360 ? Number(s) % 360 : null;
}
/** 40 → 040°. */
export const three = (v: number) => { const r = Math.round(v * 10) / 10 % 360; const [w, f] = String(r).split('.'); return `${w.padStart(3, '0')}${f ? `.${f}` : ''}°`; };
/** 40 → N 40° E. */
export const quarter = (v: number) => {
  const r = Math.round(v * 10) / 10 % 360;
  const at = (d: number) => np(Number(d.toFixed(1)));
  if (r % 90 === 0) return ['due north', 'due east', 'due south', 'due west'][r / 90];
  return r < 90 ? `N ${at(r)}° E` : r < 180 ? `S ${at(180 - r)}° E` : r < 270 ? `S ${at(r - 180)}° W` : `N ${at(360 - r)}° W`;
};

function trip(i: Inputs): KitOk {
  const b = (k: string, which: string) => readBearing(text(i, k, `Which way is the ${which} leg? Like N 40° E, or 040.`)) ?? fail('Type a bearing like N 40° E, 040 or due west.', k);
  const b1 = b('b1', 'first');
  const d1 = num(i, 'd1', 'how far the first leg goes', { above: 0 });
  const b2 = b('b2', 'second');
  const d2 = num(i, 'd2', 'how far the second leg goes', { above: 0 });
  // How far the path bends, clockwise positive.
  const turn = ((((b2 - b1 + 180) % 360) + 360) % 360) - 180;
  const bend = Math.abs(turn);
  if (bend < 1e-9) fail(`Both legs go the same way, so there’s no triangle: it’s just ${np(d1)} + ${np(d2)} = ${np(d1 + d2)}, ${quarter(b1)}.`, 'b2');
  if (Math.abs(bend - 180) < 1e-9) fail(d1 === d2 ? 'That goes out and straight back, so it ends where it started.' : `The second leg comes straight back, so there’s no triangle: it’s just ${np(Math.max(d1, d2))} − ${np(Math.min(d1, d2))} = ${np(Math.abs(d1 - d2))}, ${quarter(d1 > d2 ? b1 : b2)}.`, 'b2');
  const inside = 180 - bend;
  const sq = d1 * d1 + d2 * d2 - 2 * d1 * d2 * cosD(inside);
  const R = Math.sqrt(sq);
  const c = (d1 * d1 + sq - d2 * d2) / (2 * d1 * R);
  const S = Math.acos(Math.max(-1, Math.min(1, c))) * DEG;
  const out = (b1 + Math.sign(turn) * S + 360) % 360;
  const home = (out + 180) % 360;
  const { steps, add } = stepList();
  add('The angle where the path turns', `180° - ${ang(bend)} = ${ang(inside)}`, `The heading changes by ${np(bend)}°, from ${three(b1)} to ${three(b2)}. Going straight on would be 180°.`, 'turn');
  add('Law of cosines for the distance', `R^2 = ${n(d1)}^2 + ${n(d2)}^2 - 2 · ${n(d1)} · ${n(d2)} · cos ${ang(inside)} ${eqn(sq)}`, 'Two sides and the angle between them.', 'sq');
  add('Take the square root', `R = √{${n(sq)}} ${eqn(R)}`, undefined, 'R');
  add('Law of cosines for the angle at the start', `cos S = {${n(d1)}^2 + ${n(r4(R))}^2 - ${n(d2)}^2/2 · ${n(d1)} · ${n(r4(R))}} ${eqn(c)},  S ${eqn(S)}°`, undefined, 'S');
  add(`Turn that far from the first leg`, `${three(b1).replace('°', '')}° ${turn > 0 ? '+' : '-'} ${n(S)}° ${Math.abs(b1 + Math.sign(turn) * S - out) > 1e-6 ? `= ${n(b1 + Math.sign(turn) * S)}°  "→"  ` : '≈ '}${three(out)}`, `The second leg bends ${turn > 0 ? 'right (clockwise), so add' : 'left, so subtract'}.${Math.abs(b1 + Math.sign(turn) * S - out) > 1e-6 ? ' Bearings stay between 0° and 360°.' : ''}`, 'out');
  const answer = `"distance" ${eqn(R)},  "bearing" ≈ "${quarter(out)}"`;
  return {
    ok: true, answer, answerPlain: `distance ${plain(eqn(R))}, bearing ≈ ${quarter(out)} (${three(out)})`, answerSize: 'lg', steps, label: `Trip: ${np(d1)} at ${three(b1)}, then ${np(d2)} at ${three(b2)}`,
    caption: 'From the start straight to the end.',
    details: [{ label: 'Bearing in three figures', value: `"${three(out)}"` }, { label: 'To get back', value: `"${quarter(home)}  (${three(home)})"` }],
    figure: <Trip b1={b1} b2={b2} d1={d1} d2={d2} labels={[np(d1), np(d2), np(r4(R))]} />,
    things: [vector('leg1', 'First leg', d1 * sinD(b1), d1 * cosD(b1), 'length', true), vector('leg2', 'Second leg', d2 * sinD(b2), d2 * cosD(b2), 'length', true), vector('R', 'Straight there', R * sinD(out), R * cosD(out), 'length')],
    quantities: [{ key: 'R', label: 'Distance from the start', symbol: 'R', value: R }, { key: 'bearing', label: 'Bearing from the start', value: out, unit: '°', dim: 'angle' }],
    asks: [
      askNum({ id: 'turn', teach: `The path and the straight line home make a **triangle**. You need its angle at the turn. The heading changes by ${np(bend)}°, and going straight on would be 180°.`, prompt: 'What’s the angle inside the triangle at the turn, in degrees?', answer: inside, places: 1, slip: [[bend, 'That’s how far the path bends. The inside angle is what’s left of 180°.']], why: `180 − ${np(bend)}.`, after: `180° - ${ang(bend)} = ${ang(inside)}` }),
      askNum({ id: 'sq', teach: 'Two sides and the angle between them: the **law of cosines**.', prompt: 'What’s the distance squared?', answer: sq, places: 1, calc: `${np(d1)}² + ${np(d2)}² − 2 × ${np(d1)} × ${np(d2)} × cos(${np(inside)})`, why: `${np(d1 * d1 + d2 * d2)} minus ${np(r4(2 * d1 * d2 * cosD(inside)))}.`, after: `R^2 ${eqn(sq)}` }),
      askNum({ id: 'R', teach: 'Take the root.', prompt: 'How far from the start?', answer: R, places: 1, why: `√${np(sq)}.`, after: `R ${eqn(R)}` }),
      askNum({ id: 'S', teach: 'For the direction, find the angle at the start. All three sides are known now, so it’s the law of cosines turned around.', prompt: 'What’s the angle at the start, in degrees?', answer: S, places: 1, calc: `cos⁻¹((${np(d1)}² + ${np(r4(R))}² − ${np(d2)}²) ÷ (2 × ${np(d1)} × ${np(r4(R))}))`, why: `Its cosine is ${np(r4(c))}.`, after: `S ${eqn(S)}°` }),
      askNum({ id: 'out', teach: `The first leg points at ${three(b1)}. The path bends ${turn > 0 ? '**right**, so the end is that many degrees further clockwise: add' : '**left**, so the end is that many degrees back: subtract'}.`, prompt: 'What’s the bearing of the end, in degrees clockwise from north?', answer: out, places: 1, why: `${np(b1)} ${turn > 0 ? '+' : '−'} ${np(S)}${Math.abs(b1 + Math.sign(turn) * S - out) > 1e-6 ? ', brought back between 0 and 360' : ''}.`, after: `"${three(out)}, or ${quarter(out)}"` }),
    ],
    guide: { goal: 'Find how far away you end up, and in which direction.', idea: 'Two legs and the straight line between start and end make a **triangle**. Bearings give its angle, and the law of cosines does the rest.', plan: ['Sketch it with north at the top.', 'Find the angle inside the turn.', 'Law of cosines for the distance.', 'Find the angle at the start, and turn it into a bearing.'], watch: ['Bearings go **clockwise from north**, not anticlockwise from the right like math angles.', 'N 40° E starts at north and leans 40° toward east.'], check: 'The answer should point somewhere between the two legs’ directions.' },
  };
}

/** The trip as a map, north up. */
function Trip({ b1, b2, d1, d2, labels }: { b1: number; b2: number; d1: number; d2: number; labels: [string, string, string] }) {
  const tidy = useTidyLabels();
  const [W, H] = [300, 210];
  const go = ([x, y]: [number, number], b: number, d: number): [number, number] => [x + d * sinD(b), y - d * cosD(b)];
  const raw = [[0, 0] as [number, number]];
  // Very lopsided legs are drawn a little closer in length, so the short one can be seen.
  const big = Math.max(d1, d2);
  raw.push(go(raw[0], b1, Math.max(d1, big * 0.22)));
  raw.push(go(raw[1], b2, Math.max(d2, big * 0.22)));
  const [xs, ys] = [raw.map((q) => q[0]), raw.map((q) => q[1])];
  const [w, h] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
  const k = Math.min((W - 110) / (w || 1e-9), (H - 84) / (h || 1e-9));
  const P = raw.map(([x, y]): [number, number] => [W / 2 + (x - (Math.max(...xs) + Math.min(...xs)) / 2) * k, H / 2 + 10 + (y - (Math.max(...ys) + Math.min(...ys)) / 2) * k]);
  const mid = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];
  const side = (a: number[], b: number[], t: string, cls = '') => {
    const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let [nx, ny] = [b[1] - a[1], a[0] - b[0]];
    if (nx * (x - mid[0]) + ny * (y - mid[1]) < 0) [nx, ny] = [-nx, -ny];
    const d = Math.hypot(nx, ny) || 1;
    return <text x={x + (nx / d) * 9} y={y + (ny / d) * 13 + 4} textAnchor={Math.abs(nx / d) < 0.35 ? 'middle' : nx > 0 ? 'start' : 'end'} className={`fig-label kit-point-label ${cls}`}>{t}</text>;
  };
  const north = ([x, y]: number[], b: number) => { const e = [x + 17 * sinD(b), y - 17 * cosD(b)]; return <g><path d={`M${x},${y} V${y - 34} M${x - 3},${y - 29} L${x},${y - 34} L${x + 3},${y - 29}`} className="sight-dim" /><path d={`M${x},${y - 17} A17,17 0 ${b > 180 ? 1 : 0} 1 ${e[0]},${e[1]}`} className="fig-arc" /><text x={x} y={y - 38} textAnchor="middle" className="fig-key">N</text></g>; };
  return (
    <svg ref={tidy} className="fig kit-tri" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="The trip on a map, north at the top">
      <path d={`M${P[0]} L${P[1]} L${P[2]} Z`} className="fig-shape sight-trip" />
      {north(P[0], b1)}
      {north(P[1], b2)}
      <path d={`M${P[0]} L${P[1]} L${P[2]}`} className="sight-line" fill="none" />
      <line x1={P[0][0]} y1={P[0][1]} x2={P[2][0]} y2={P[2][1]} className="sight-out" />
      <circle cx={P[0][0]} cy={P[0][1]} r={4} className="fig-dot" />
      <circle cx={P[2][0]} cy={P[2][1]} r={4.5} className="sight-end" />
      {side(P[0], P[1], labels[0])}
      {side(P[1], P[2], labels[1])}
      {side(P[0], P[2], labels[2], 'is-found')}
    </svg>
  );
}

function TripLive({ i }: { i: Inputs }) {
  const [b1, b2] = [readBearing(i.b1 ?? '') ?? 40, readBearing(i.b2 ?? '') ?? 110];
  const [d1, d2] = [typed(i, 'd1'), typed(i, 'd2')];
  const usual = d1 ?? d2 ?? 1;
  return (
    <div className="kit-live">
      <Trip b1={b1} b2={Math.abs(b1 - b2) % 180 < 1e-9 ? b2 + 4 : b2} d1={d1 ?? usual} d2={d2 ?? usual} labels={[d1 ? np(d1) : 'first leg', d2 ? np(d2) : 'second leg', '?']} />
    </div>
  );
}

const MODES: KitDef['modes'] = [
  {
    id: 'look', label: 'Look up or down', title: 'Angles of elevation and depression',
    fields: (i) => [LOOK, on('A', 'Angle'), on('h', 'Height'), on('d', 'Ground distance'), on('l', 'Line of sight'), ...(choiceOf(LOOK, i) === 'up' ? [on('eye', 'Eye height', true)] : [])],
    picture: (p) => <LookPicture p={p} />,
    solve: look,
    make: (r, cur): Inputs => { const c_look = choiceOf(LOOK, cur); const A = String(int(r, 15, 68)); const s = String(int(r, 8, 90)); return { c_look, ...pick<Inputs>(r, [{ A, d: s }, { A, h: s }, { A, l: s }, { h: String(int(r, 5, 40)), d: String(int(r, 8, 60)) }, ...(c_look === 'up' ? [{ A, d: s, eye: pick(r, ['1.5', '1.6', '1.7']) }] : [])]) }; },
    examples: [{ c_look: 'up', A: '35', d: '20' }, { c_look: 'up', A: '52', d: '30', eye: '1.6' }, { c_look: 'down', A: '25', h: '40' }, { c_look: 'up', h: '6', d: '9' }],
  },
  {
    id: 'two', label: 'Look twice', title: 'A height from two angles',
    fields: [SIDE, on('A', 'Angle A'), on('B', 'Angle B'), on('d', 'Distance between')],
    picture: (p) => <TwoPicture p={p} />,
    solve: two,
    make: (r, cur): Inputs => { const c_side = choiceOf(SIDE, cur); const A = int(r, 18, 42); return { c_side, A: String(A), B: String(c_side === 'same' ? A + int(r, 8, 30) : int(r, 25, 65)), d: String(int(r, 10, 100)) }; },
    examples: [{ c_side: 'same', A: '30', B: '50', d: '40' }, { c_side: 'both', A: '35', B: '55', d: '100' }, { c_side: 'same', A: '22', B: '38', d: '15' }],
  },
  {
    id: 'trip', label: 'Bearings', title: 'Two legs of a trip: how far, and which way?', pairs: true,
    fields: [{ kind: 'num', key: 'b1', label: 'First bearing', placeholder: 'N 40° E or 040' }, { kind: 'num', key: 'd1', label: 'First distance', placeholder: '12' }, { kind: 'num', key: 'b2', label: 'Second bearing', placeholder: 'S 70° E or 110' }, { kind: 'num', key: 'd2', label: 'Second distance', placeholder: '9' }],
    live: (i) => <TripLive i={i} />,
    solve: trip,
    make: (r): Inputs => { const b1 = int(r, 1, 35) * 10; const b2 = (b1 + pick(r, [-1, 1]) * int(r, 4, 14) * 10 + 360) % 360; const way = (b: number) => (r() < 0.5 && b % 90 ? quarter(b) : String(b).padStart(3, '0')); return { b1: way(b1), d1: String(int(r, 4, 30)), b2: way(b2), d2: String(int(r, 4, 30)) }; },
    examples: [{ b1: 'N 40° E', d1: '12', b2: 'S 70° E', d2: '9' }, { b1: '300', d1: '25', b2: '020', d2: '40' }, { b1: 'due east', d1: '8', b2: 'due north', d2: '6' }],
  },
];
const kit: KitDef = { modes: MODES, khan: [khan('unit', 'Right triangles & trigonometry', 'https://www.khanacademy.org/math/geometry/hs-geo-trig'), khan('unit', 'Law of sines and law of cosines', 'https://www.khanacademy.org/math/trigonometry/trig-with-general-triangles')] };
export default kit;
