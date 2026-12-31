import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { parseNumberList } from '../../math/surd';
import { askNum, askPick, choiceOf, eqn, fail, has, khan, n, np, pick, stepList, text, type Inputs, type KitDef, type KitOk, num } from '../kit';
import { Plot, Stack } from '../figures';
import { Wave } from '../toys';
import { choice, rel, s4, say, wu } from './bits';
import { take, unitBox, unitIn, type Units } from './chem';
import { Scene, T } from './sci';

/** Plate tectonics: how fast, how far and how long, from islands, ridges and rocks. */

// Worked in km, millions of years (Myr) and cm a year. 1 km in a million years is 0.1 cm a year.
const SPEED: Units = { 'cm/yr': (v) => v, 'mm/yr': (v) => v / 10, 'in/yr': (v) => v * 2.54 };
const DIST: Units = { km: (v) => v, mi: (v) => v * 1.609344, m: (v) => v / 1000 };
const AGE: Units = { 'million years': (v) => v, 'thousand years': (v) => v / 1000, years: (v) => v / 1e6 };
const KIND = choice('c_kind', 'What’s moving', { plate: 'one plate', ridge: 'a spreading ridge' });
const back = (v: number, u: Units, key: string) => v / u[key](1);
const pace = (v: number) => (v < 1 ? 'Slower than your fingernails grow.' : v <= 5 ? 'About as fast as your fingernails grow.' : v <= 18 ? 'Faster than your fingernails grow, and fast for a plate.' : 'Faster than any plate today: the record is about 17 cm a year.');

/** A ridge pulling apart (or islands riding away from a hot spot), at any moment. */
function Moving({ ridge, d, t }: { ridge: boolean; d: number; t: number }) {
  const [at, setAt] = useState(t);
  const f = at / t;
  const bands = 7;
  const reach = 128;
  return (
    <Stack>
      <Scene label={`${say(d * f, 3)} km after ${say(at, 3)} million years`} w={300} h={150}>
        {ridge ? (
          <g>
            <rect x={0} y={20} width={300} height={46} className="plate-sea" />
            {[-1, 1].map((s) => (
              <g key={s}>
                {Array.from({ length: bands }, (_, j) => { const [a, b] = [(j / bands) * reach, ((j + 1) / bands) * reach]; const w = f * reach; const [x0, x1] = [Math.max(0, w - b), Math.max(0, w - a)]; return x1 > x0 ? <rect key={j} x={s > 0 ? 150 + x0 : 150 - x1} y={66} width={x1 - x0} height={26} className="plate-rock" data-alt={j % 2} /> : null; })}
                <rect x={s > 0 ? 150 + f * reach : 0} y={62} width={Math.max(0, 150 - f * reach)} height={30} className="plate-old" />
              </g>
            ))}
            <path d="M138,128 C142,108 144,98 147,66 H153 C156,98 158,108 162,128 Z" className="plate-magma" />
            <path className="sci-line" d={`M150,46 H${150 + f * reach} M150,41 V51 M${150 + f * reach},41 V51`} />
            <T x={150 + Math.max(24, (f * reach) / 2)} y={37}>{`${say(d * f, 3)} km`}</T>
          </g>
        ) : (
          <g>
            <rect x={0} y={42} width={300} height={34} className="plate-sea" />
            <rect x={0} y={76} width={300} height={20} className="plate-old" />
            <path d="M236,140 C240,120 241,110 243,96 H253 C255,110 256,120 260,140 Z" className="plate-magma" />
            {[1, 0.75, 0.5, 0.25, 0].map((k) => (f + 1e-9 >= 1 - k ? (() => { const gone = f - (1 - k); const x = 248 - gone * 200; const h = 44 * (1 - gone * 0.62); return <path key={k} d={`M${x - 20},76 L${x - 5},${76 - h} H${x + 5} L${x + 20},76 Z`} className="plate-isle" data-first={k === 1 || undefined} />; })() : null))}
            <path className="sci-line" d={`M248,22 H${248 - f * 200} M248,17 V27 M${248 - f * 200},17 V27`} />
            <T x={Math.min(224, 248 - f * 100)} y={14}>{`${say(d * f, 3)} km`}</T>
            <T x={248} y={149} small>hot spot</T>
          </g>
        )}
      </Scene>
      <Wave label="Time" value={at} min={0} max={t} step={t / 100} onChange={setAt} format={(v) => `${say(v, 2)} Myr`} />
    </Stack>
  );
}
function move(i: Inputs): KitOk {
  const ridge = choiceOf(KIND, i) === 'ridge';
  const gaps = ['v', 'd', 't'].filter((k) => !has(i, k));
  if (gaps.length !== 1) fail(gaps.length ? 'Fill in two of the three, and UJI finds the last one.' : 'Leave one box empty, and UJI will find it.', gaps[0] ?? 'v');
  const w = gaps[0];
  let v = take(i, 'v', SPEED, 'the speed', { above: 0 }); let d = take(i, 'd', DIST, 'the distance', { above: 0 }); let t = take(i, 't', AGE, 'the time', { above: 0 });
  const { steps, add } = stepList();
  const conv = ([['v', v, SPEED, 'cm/yr'], ['d', d, DIST, 'km'], ['t', t, AGE, 'million years']] as [string, number | null, Units, string][]).filter(([k, x, u, to]) => x !== null && unitIn(i, k, u) !== to);
  if (conv.length) add('Get the units right', conv.map(([k, x, u, to]) => `${n(num(i, k, ''))} "${unitIn(i, k, u)}" ${rel(x!)} ${wu(x!, to)}`).join(',   '));
  if (w === 'v') v = d! / t! / 10; else if (w === 'd') d = v! * 10 * t!; else t = d! / (v! * 10);
  const kmMyr = v! * 10;
  if (w === 'v') { add('Distance over time', `{${wu(d!, 'km')}/${n(t!)} "million years"} ${eqn(kmMyr)} "km per million years"`, undefined, 'x'); add('In centimeters a year', `${n(s4(kmMyr))} ÷ 10 ${eqn(v!)} "cm/yr"`, '1 km is 100,000 cm, and a million years is 1,000,000 years. So divide by 10.', 'cm'); }
  else { add('Speed in km per million years', `${n(s4(v!))} · 10 = ${n(s4(kmMyr))} "km per million years"`, '1 cm a year adds up to 10 km in a million years.', 'cm'); add(w === 'd' ? 'Times the time' : 'Distance over speed', w === 'd' ? `${n(s4(kmMyr))} · ${n(t!)} ${eqn(d!)} "km"` : `{${n(d!)}/${n(s4(kmMyr))}} ${eqn(t!)} "million years"`, undefined, 'x'); }
  if (ridge) add('Both sides together', `2 · ${n(s4(v!))} ${eqn(2 * v!)} "cm/yr"`, 'New sea floor moves away on both sides, so the plates part twice as fast.', 'two');
  const [val, unit] = w === 'v' ? [back(v!, SPEED, unitIn(i, 'v', SPEED)), unitIn(i, 'v', SPEED)] : w === 'd' ? [back(d!, DIST, unitIn(i, 'd', DIST)), unitIn(i, 'd', DIST)] : [back(t!, AGE, unitIn(i, 't', AGE)), unitIn(i, 't', AGE)];
  const answer: Markup = wu(val, unit);
  const x = w === 'v' ? kmMyr : w === 'd' ? d! : t!;
  return {
    ok: true, answer, answerPlain: `${np(s4(val))} ${unit}`, answerSize: 'lg', steps, label: ridge ? 'Sea floor spreading' : 'Plate motion', caption: w === 'v' ? pace(v!) : w === 'd' ? `That’s how far it gets in ${say(t!)} million years.` : `That’s how long it takes to go ${say(d!)} km.`,
    details: ridge ? [{ label: 'One side', value: wu(v!, 'cm/yr') }, { label: 'Both sides together', value: wu(2 * v!, 'cm/yr') }] : w === 'v' ? [{ label: 'In a lifetime (80 years)', value: wu((v! * 80) / 100, 'm') }] : [],
    figure: <Moving key={JSON.stringify(i)} ridge={ridge} d={d!} t={t!} />,
    quantities: [{ key: 'v', label: 'Plate speed', symbol: 'v', value: v!, unit: 'cm/yr' }, { key: 'd', label: 'Distance', symbol: 'd', value: d!, unit: 'km' }, { key: 't', label: 'Time in years', symbol: 't', value: t! * 1e6, unit: 'yr' }],
    asks: [
      askPick({ id: 'set', teach: 'Plates are just things moving at a steady speed. It’s the same **speed = distance ÷ time**, with very big and very slow numbers.', prompt: `So how do you get the ${w === 'v' ? 'speed' : w === 'd' ? 'distance' : 'time'}?`, options: w === 'v' ? ['Distance ÷ time', 'Time ÷ distance', 'Distance × time'] : w === 'd' ? ['Speed × time', 'Speed ÷ time', 'Time ÷ speed'] : ['Distance ÷ speed', 'Speed ÷ distance', 'Distance × speed'], why: 'Same as a car trip.', after: w === 'v' ? 'v = {d/t}' : w === 'd' ? 'd = v · t' : 't = {d/v}' }),
      ...(w !== 'v' ? [askNum({ id: 'cm', teach: '1 cm a year is **10 km** in a million years.', prompt: 'What’s the speed in km per million years?', answer: kmMyr, slip: [[v! / 10, 'Times 10, not divided by 10.']], why: `${np(s4(v!))} × 10.`, after: `${n(s4(kmMyr))} "km per million years"` })] : []),
      askNum({ id: 'x', teach: 'Put your numbers in.', prompt: w === 'v' ? 'How many km does it go in a million years?' : w === 'd' ? 'How far does it go, in km?' : 'How long does it take, in millions of years?', answer: x, why: w === 'v' ? `${say(d!)} ÷ ${np(t!)}.` : w === 'd' ? `${np(s4(kmMyr))} × ${np(t!)}.` : `${say(d!)} ÷ ${np(s4(kmMyr))}.`, after: n(s4(x)) }),
      ...(w === 'v' ? [askNum({ id: 'cm', teach: '10 km in a million years is **1 cm** in one year. So divide by 10.', prompt: 'What’s that in cm a year?', answer: v!, slip: [[kmMyr * 10, 'Divide by 10, don’t multiply.']], why: `${np(s4(kmMyr))} ÷ 10.`, after: wu(v!, 'cm/yr') })] : []),
      ...(ridge ? [askNum({ id: 'two', teach: 'At a ridge, new floor moves off **both ways**. The plates part at twice the speed of one side.', prompt: 'How fast are the two plates moving apart, in cm a year?', answer: 2 * v!, slip: [[v!, 'That’s one side. Count both.']], why: `2 × ${np(s4(v!))}.`, after: wu(2 * v!, 'cm/yr') })] : []),
    ],
    guide: { goal: `Find ${w === 'v' ? 'how fast a plate moves' : w === 'd' ? 'how far a plate goes' : 'how long a plate has been moving'}.`, idea: ridge ? 'At a ridge, melted rock comes up and makes new sea floor. **Older rock is farther away**, so its age tells you the speed.' : 'A hot spot stays put while the plate slides over it, leaving a trail of islands. The **oldest island is the farthest**.', plan: ['Speed = distance ÷ age.', '÷ 10 turns km per million years into cm a year.'], watch: ['Millions of years, not years.', ...(ridge ? ['One side or both? Both is **double**.'] : [])], check: 'Real plates go 1 to 17 cm a year.' },
  };
}

function chain(i: Inputs): KitOk {
  const list = (key: string, what: string) => { const r = parseNumberList(text(i, key, `Type the ${what}, separated by commas.`)); return r.ok ? r.values.map((v) => v.toNumber()) : fail(r.error, key); };
  const [ts, ds] = [list('ts', 'ages'), list('ds', 'distances')];
  if (ts.length !== ds.length) fail(`There are ${ts.length} ages and ${ds.length} distances. Each rock needs one of each.`, 'ds');
  if (ts.length < 2) fail('Type at least two rocks.', 'ts');
  const m = ts.length; const [mt, md] = [ts.reduce((a, b) => a + b, 0) / m, ds.reduce((a, b) => a + b, 0) / m];
  const sxx = ts.reduce((a, x) => a + (x - mt) ** 2, 0); if (!sxx) fail('The ages are all the same, so there’s no speed to find.', 'ts');
  const k = ts.reduce((a, x, j) => a + (x - mt) * (ds[j] - md), 0) / sxx; const b = md - k * mt;
  const hi = ts.indexOf(Math.max(...ts)); const lo = ts.indexOf(Math.min(...ts)); const ends = (ds[hi] - ds[lo]) / (ts[hi] - ts[lo]);
  if (k <= 0) fail('Older rocks should be farther away. Check that the ages and distances are in the same order.', 'ds');
  const { steps, add } = stepList();
  add('Quick way: oldest and youngest', `{${n(ds[hi])} - ${n(ds[lo])}/${n(ts[hi])} - ${n(ts[lo])}} ${eqn(ends)} "km per million years"`, 'Change in distance over change in age: the slope.', 'q');
  add('Best line through all of them', `d = ${n(s4(k))}t${s4(b) ? ` ${b < 0 ? '-' : '+'} ${n(s4(Math.abs(b)))}` : ''}`, 'Fitting every rock evens out the odd ones.', 'k');
  add('In centimeters a year', `${n(s4(k))} ÷ 10 ${eqn(k / 10)} "cm/yr"`, undefined, 'cm');
  const top = Math.max(...ts) * 1.12; const answer = wu(k / 10, 'cm/yr');
  return {
    ok: true, answer, answerPlain: `${np(s4(k / 10))} cm/yr`, answerSize: 'lg', steps, label: 'Speed from a chain of islands', caption: pace(k / 10), details: [{ label: 'From the oldest and youngest only', value: wu(ends / 10, 'cm/yr') }],
    figure: <Plot label="Distance against age, with the best line" x={[-top * 0.04, top]} y={[-Math.max(...ds) * 0.06, Math.max(...ds) * 1.15]} curves={[{ f: (x) => k * x + b, from: 0 }]} points={ts.map((t, j) => ({ x: t, y: ds[j], tone: 'coral' as const }))} xName="million years" yName="km" />,
    quantities: [{ key: 'v', label: 'Plate speed', symbol: 'v', value: k / 10, unit: 'cm/yr' }],
    asks: [askNum({ id: 'q', teach: 'Plot distance against age, and the **slope** is the speed. Try it with just the oldest and youngest first.', prompt: 'How many km per million years, from those two?', context: `${n(ds[hi])} "km," ${n(ts[hi])} "Myr  and " ${n(ds[lo])} "km," ${n(ts[lo])} "Myr"`, answer: ends, why: 'Change in distance ÷ change in age.', after: `${n(s4(ends))} "km per million years"` }), askNum({ id: 'cm', teach: `The best line through all of them has a slope of ${np(s4(k))}. Divide by **10** for cm a year.`, prompt: 'So how fast is the plate, in cm a year?', answer: k / 10, why: `${np(s4(k))} ÷ 10.`, after: answer })],
    guide: { goal: 'Find a plate’s speed from a whole chain of islands.', idea: 'Each island was made over the same hot spot, then carried off. Put **age across** and **distance up**, and the slope is the speed.', plan: ['Slope = change in distance ÷ change in age.', '÷ 10 for cm a year.'], watch: ['Keep the two lists in the same order.'], check: 'The dots should be close to a straight line. A bend means the plate changed speed.' },
  };
}
const kit: KitDef = {
  modes: [
    { id: 'move', label: 'Speed', title: 'How fast, how far, how long', solve: move, fields: [KIND, unitBox('d', 'Distance', DIST), unitBox('t', 'Age or time', AGE), unitBox('v', 'Speed', SPEED)], examples: [{ d: '500', t: '10', c_kind: 'ridge' }, { d: '2400', t: '28', c_kind: 'plate' }, { v: '7', t: '50', c_kind: 'plate' }, { v: '2.5', d: '5500', c_kind: 'plate' }], make: (r): Inputs => { const v = pick(r, [2, 2.5, 4, 5, 8]); const t = pick(r, [5, 10, 20, 40]); return r() < 0.5 ? { d: String(v * 10 * t), dU: 'km', t: String(t), tU: 'million years' } : { v: String(v), vU: 'cm/yr', t: String(t), tU: 'million years' }; } },
    { id: 'chain', label: 'Island chain', title: 'Speed from several rocks', solve: chain, fields: [{ kind: 'expr', key: 'ts', label: 'Ages, in millions of years', placeholder: '0.4, 1.3, 3.7, 5.1' }, { kind: 'expr', key: 'ds', label: 'Distances, in km', placeholder: '0, 180, 370, 520' }], examples: [{ ts: '0.4, 1.3, 1.8, 3.7, 5.1', ds: '0, 180, 220, 370, 520' }], make: (r) => { const v = pick(r, [40, 60, 75, 90, 110]); const ts = pick(r, [[0, 1, 2, 4, 5], [0, 2, 3, 6, 8], [0, 5, 10, 20]]); return { ts: ts.join(', '), ds: ts.map((t) => Math.max(0, Math.round((v * t + (r() - 0.5) * v * 0.4 * (t ? 1 : 0)) / 5) * 5)).join(', ') }; } },
  ],
  khan: [khan('article', 'Introduction to plate tectonics', 'https://www.khanacademy.org/science/middle-school-earth-and-space-science/x87d03b443efbea0a:the-geosphere/x87d03b443efbea0a:plate-tectonics/a/introduction-to-plate-tectonics')],
};
export default kit;
