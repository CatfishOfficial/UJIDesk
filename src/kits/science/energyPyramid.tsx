import type { Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, eqn, fail, has, khan, n, np, num, pick, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { grouped } from '../../components/ui/MathView';
import { Bars } from '../figures';
import { plain } from '../math/geo';
import { Scene, T } from './sci';

/** Energy through a food chain: the 10% rule, how efficient a step is, and what plants keep. */

const s4 = (v: number) => Number(v.toPrecision(4));
const LEVELS = ['Producers', 'Primary consumers', 'Secondary consumers', 'Tertiary consumers', 'Quaternary consumers'];
const WHO = ['plants and algae', 'plant eaters', 'eat the plant eaters', 'eat those', 'the top'];
type Choice = Extract<KitField, { kind: 'choice' }>;
const AT: Choice = { kind: 'choice', key: 'c_at', label: 'You know it for', options: LEVELS.map((label, j) => ({ id: String(j), label: label.toLowerCase() })) };
const MANY: Choice = { kind: 'choice', key: 'c_n', label: 'Levels', options: ['3', '4', '5'].map((id) => ({ id, label: id })) };
const N = (key: string, label: string, optional = false, suffix?: string, placeholder?: string): KitField => ({ kind: 'num', key, label, optional, suffix, placeholder });
const comma = (v: number) => grouped(np(s4(v)));

function Pyramid({ v, lit }: { v: number[]; lit: number }) {
  const h = 30;
  const top = 8;
  const W = 300;
  return (
    <Scene label={`Energy at each level: ${v.map(comma).join(', ')}`} w={W} h={top + v.length * (h + 4) + 4}>
      {v.map((x, j) => {
        const row = v.length - 1 - j;
        const w = 86 + (190 * (v.length - j - 1)) / Math.max(1, v.length - 1);
        const y = top + row * (h + 4);
        const inset = 8;
        return <g key={j} className="kit-pop" style={{ animationDelay: `${j * 90}ms` }}><path d={`M${W / 2 - w / 2},${y + h} L${W / 2 - w / 2 + inset},${y} H${W / 2 + w / 2 - inset} L${W / 2 + w / 2},${y + h} Z`} className="sci-fill" data-tone={['green', 'accent', 'coral', 'coral', 'ink'][j]} stroke={j === lit ? 'var(--ink-2)' : 'none'} strokeWidth={1.6} strokeLinejoin="round" /><T x={W / 2} y={y + 20}>{comma(x)}</T></g>;
      })}
    </Scene>
  );
}
function levels(i: Inputs): KitOk {
  const at = Number(choiceOf(AT, i)); const k = Math.max(Number(choiceOf(MANY, i)), at + 1);
  const E = num(i, 'E', 'the energy', { above: 0 });
  const p = has(i, 'p') ? num(i, 'p', 'the percent passed on', { above: 0, max: 100 }) : 10;
  const f = p / 100;
  const v = Array.from({ length: k }, (_, j) => E * f ** (j - at));
  const { steps, add } = stepList();
  if (at > 0) add('Going down, divide', v.slice(0, at + 1).reverse().map((x) => n(s4(x))).join(' → '), `Each level below has ${np(1 / f)} times as much.`, 'x');
  if (at < k - 1) add('Going up, multiply', v.slice(at).map((x) => n(s4(x))).join(' → '), `Only ${np(p)}% gets passed on each time. The rest goes to moving, growing and heat.`, 'x');
  const far = at === 0 ? k - 1 : 0;
  const answer = `${n(s4(v[far]))} "at the ${far ? 'top' : 'bottom'}"`;
  return {
    ok: true, answer, answerPlain: `${np(s4(v[far]))} at the ${far ? 'top' : 'bottom'}`, answerSize: 'lg', steps, label: `Energy pyramid from ${comma(E)}`, caption: `${LEVELS[far]}, in whatever unit you typed.`, details: v.map((x, j) => ({ label: LEVELS[j], value: n(s4(x)) })),
    figure: <Pyramid v={v} lit={at} />, quantities: v.map((x, j) => ({ key: `E${j}`, label: LEVELS[j], symbol: `E_${j + 1}`, value: x })),
    asks: [
      askPick({ id: 'why', teach: `An animal uses most of what it eats just to **stay alive**. Only about ${np(p)}% ends up in its body for the next one to eat.`, prompt: 'Where does the rest go?', options: ['Heat, movement and waste', 'Into the soil as food for plants', 'It’s passed on later'], why: 'That’s why food chains are short.', after: `"pass on" ${n(p)}"%"` }),
      askNum({ id: 'x', teach: at === 0 ? `Going up a level, multiply by ${np(f)}.` : `Going down a level, divide by ${np(f)}.`, prompt: `How much is there for the ${LEVELS[at === 0 ? 1 : at - 1].toLowerCase()} (${WHO[at === 0 ? 1 : at - 1]})?`, answer: v[at === 0 ? 1 : at - 1], slip: [[at === 0 ? E / f : E * f, 'Wrong way: lower levels always have more.']], why: at === 0 ? `${np(E)} × ${np(f)}.` : `${np(E)} ÷ ${np(f)}.`, after: n(s4(v[at === 0 ? 1 : at - 1])) }),
      ...(Math.abs(far - at) > 1 ? [askNum({ id: 'y', teach: 'Keep going, one level at a time.', prompt: `And at the ${far ? 'top' : 'bottom'} level?`, answer: v[far], why: `${Math.abs(far - at)} steps of ${np(p)}%.`, after: answer })] : []),
    ],
    guide: { goal: 'Follow energy up a food chain.', idea: 'Each step up keeps only about a **tenth**. A thousand units of grass feeds a hundred of rabbit, which feeds ten of fox.', plan: ['Start from the level you know.', 'Up: × 0.1. Down: ÷ 0.1.'], watch: ['The bottom always has the **most** energy.', '10% is an average. Real ones run from 5 to 20%.'], check: 'Count the zeros: one drops off at every level.' },
  };
}
function efficiency(i: Inputs): KitOk {
  const [a, b] = [num(i, 'a', 'the lower level', { above: 0 }), num(i, 'b', 'the next level', { min: 0 })];
  if (b > a) fail('The level above can’t have more energy than the one below it.', 'b');
  const p = (100 * b) / a;
  const { steps, add } = stepList();
  add('What it got, over what there was', `{${n(b)}/${n(a)}} · 100 ${eqn(p)}"%"`, undefined, 'x');
  add('What was lost', `${n(a)} - ${n(b)} = ${n(a - b)}`, 'Heat, movement, waste, and parts nobody ate.');
  const answer = `${n(s4(p))}"%"`;
  return { ok: true, answer, answerPlain: `${np(s4(p))}%`, answerSize: 'xl', steps, label: 'Ecological efficiency', caption: p > 25 ? 'That’s unusually high: 5 to 20% is normal.' : p < 4 ? 'That’s low: 5 to 20% is normal.' : 'About normal: most are 5 to 20%.', details: [{ label: 'Lost on the way', value: n(a - b) }], figure: <Bars label="Energy at the two levels" items={[{ label: 'Lower level', value: a, tone: 'green' }, { label: 'Next level', value: b, lit: true }]} />, quantities: [{ key: 'p', label: 'Efficiency', symbol: 'p', value: p, unit: undefined }],
    asks: [askNum({ id: 'x', teach: 'Efficiency is the share that made it: **next level ÷ lower level**, as a percent.', prompt: 'What percent was passed on?', answer: p, slip: [[(100 * a) / b, 'Flip it: the smaller one goes on top.'], [b / a, 'Times 100 for a percent.']], why: `${np(b)} ÷ ${np(a)} × 100.`, after: answer })],
    guide: { goal: 'Find how much energy a level passes on.', idea: 'It’s a percent like any other: part over whole.', plan: ['Next level ÷ lower level.', '× 100.'], watch: ['Same units for both.'], check: 'It’s usually near 10%.' } };
}
function primary(i: Inputs): KitOk {
  const gaps = ['G', 'R', 'Np'].filter((k) => !has(i, k));
  if (gaps.length !== 1) fail(gaps.length ? 'Fill in two of the three, and UJI finds the last one.' : 'Leave one box empty, and UJI will find it.', gaps[0] ?? 'Np');
  const w = gaps[0]; const g = (k: string, what: string) => (k === w ? 0 : num(i, k, what, { min: 0 }));
  let [G, R, P] = [g('G', 'the gross productivity'), g('R', 'the respiration'), g('Np', 'the net productivity')];
  if (w === 'Np') P = G - R; else if (w === 'R') R = G - P; else G = P + R;
  if (P < 0 || R < 0) fail('What’s kept and what’s used can’t be more than the total.', w === 'Np' ? 'R' : 'Np');
  const v = w === 'Np' ? P : w === 'R' ? R : G; const name = w === 'Np' ? 'NPP' : w === 'R' ? 'R' : 'GPP';
  const eq: Markup = w === 'Np' ? `"NPP" = ${n(G)} - ${n(R)} = ${n(P)}` : w === 'R' ? `"R" = ${n(G)} - ${n(P)} = ${n(R)}` : `"GPP" = ${n(P)} + ${n(R)} = ${n(G)}`;
  const { steps, add } = stepList();
  add('What plants keep', '"NPP" = "GPP" - "R"', 'Net = everything they make, minus what they burn to live.', 'set');
  add('Put in the numbers', eq, undefined, 'x');
  return { ok: true, answer: `"${name}" = ${n(v)}`, answerPlain: `${name} = ${np(v)}`, answerSize: 'xl', steps, label: 'Primary productivity', caption: G ? `Plants keep ${np(Number(((100 * P) / G).toPrecision(3)))}% of what they make. That’s the food for everything else.` : 'Nothing made, nothing kept.', figure: <Bars label="Energy made, used and kept" items={[{ label: 'Made (GPP)', value: G, tone: 'green' }, { label: 'Used (R)', value: R, tone: 'coral' }, { label: 'Kept (NPP)', value: P }]} />, quantities: [{ key: 'x', label: name, symbol: name, value: v }],
    asks: [askPick({ id: 'set', teach: 'Plants make sugar from sunlight (**gross**), then burn some of it to stay alive (**respiration**).', prompt: 'What’s left over is…', options: ['Net primary productivity', 'Gross primary productivity', 'Respiration'], why: 'Net is what you take home.', after: '"NPP" = "GPP" - "R"' }), askNum({ id: 'x', teach: 'Put your two numbers in.', prompt: `What’s ${name}?`, answer: v, why: plain(eq), after: eq })],
    guide: { goal: 'Find what plants have left to pass on.', idea: 'Like a paycheck: **gross** is what you earn, respiration is the bills, and **net** is what you keep.', plan: ['NPP = GPP − R.'], watch: ['Animals can only eat the **net** part.'], check: 'Net is always less than gross.' } };
}
const kit: KitDef = {
  modes: [
    { id: 'levels', label: 'Pyramid', title: 'The 10% rule', solve: levels, fields: [N('E', 'Energy or biomass'), AT, N('p', 'Passed on', true, '%', '10'), MANY], examples: [{ E: '20000', c_n: '4' }, { E: '15', c_at: '3', c_n: '4' }, { E: '8500', c_at: '1', p: '12', c_n: '3' }], make: (r, c) => ({ E: String(choiceOf(AT, c) === '0' ? pick(r, [5000, 12000, 36000, 1e5]) : pick(r, [12, 45, 80, 250])), p: '10' }) },
    { id: 'eff', label: 'Efficiency', title: 'What percent was passed on?', solve: efficiency, fields: [N('a', 'Lower level'), N('b', 'Next level up')], examples: [{ a: '8000', b: '1000' }], make: (r) => { const a = pick(r, [4000, 8000, 12500, 20000]); return { a: String(a), b: String((a * pick(r, [5, 8, 10, 12, 16])) / 100) }; } },
    { id: 'npp', label: 'GPP & NPP', title: 'What plants keep', solve: primary, fields: [N('G', 'Gross (GPP)', true), N('R', 'Respiration (R)', true), N('Np', 'Net (NPP)', true)], examples: [{ G: '20810', R: '11977' }, { Np: '8000', R: '12000' }], make: (r): Inputs => { const [G, R] = [pick(r, [20000, 24000, 9000]), pick(r, [4000, 6500, 8000])]; return r() < 0.5 ? { G: String(G), R: String(R) } : { Np: String(G - R), R: String(R) }; } },
  ],
  khan: [khan('unit', 'AP Biology: Ecology', 'https://www.khanacademy.org/science/ap-biology/ecology-ap/community-ecology')],
};
export default kit;
