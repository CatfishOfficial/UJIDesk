import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, fail, has, int, khan, many, n, np, num, pick, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Bars, MathGrid, Row, Stack } from '../figures';
import { Liquid, Wave } from '../toys';
import { eqx, num1 } from '../calculus/calc';
import { plain } from './geo';
import { TWO } from './twoNumbers';

/** Word problems by type: put the numbers in a table, turn the table into an equation, solve it. */

type Choice = Extract<KitField, { kind: 'choice' }>;
const m1 = (v: number) => num1(v).m;
const B = (key: string, label: string, optional = false, placeholder?: string, suffix?: string): KitField => ({ kind: 'num', key, label, optional, placeholder, suffix });
const pos = (i: Inputs, key: string, what: string) => num(i, key, what, { above: 0 });
/** 2.5 h → "2 hours 30 minutes". */
const clock = (h: number) => { const m = Math.round(h * 60); const [a, b] = [Math.floor(m / 60), m % 60]; return Math.abs(h * 60 - m) > 0.02 ? `about ${np(Number(h.toPrecision(3)))} hours` : [a ? `${a} hour${a === 1 ? '' : 's'}` : '', b ? `${b} minute${b === 1 ? '' : 's'}` : ''].filter(Boolean).join(' ') || 'no time'; };
const done = (answer: Markup, o: Omit<KitOk, 'ok' | 'answer' | 'answerPlain'>): KitOk => ({ ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', ...o });

// ─── Travel ────────────────────────────────────────────────────────────

const TRIP: Choice = { kind: 'choice', key: 'c_trip', label: 'What’s happening', options: [{ id: 'toward', label: 'Heading toward each other' }, { id: 'apart', label: 'Going opposite ways' }, { id: 'catch', label: 'One catches up' }, { id: 'round', label: 'There and back' }, { id: 'wind', label: 'With and against a current' }] };

/** Two dots on a road, moved by a time slider. */
function Road({ a, b, T, D, kind, head = 0 }: { a: number; b: number; T: number; D: number; kind: string; head?: number }) {
  const total = kind === 'catch' ? T + head : T;
  const [t, setT] = useState(total * (kind === 'catch' ? 0.7 : 0.45));
  const one = kind === 'round' ? (t <= D / a ? a * t : D - b * (t - D / a)) : kind === 'catch' ? a * t : kind === 'apart' ? -a * t : a * t;
  const two = kind === 'round' ? null : kind === 'catch' ? Math.max(0, b * (t - head)) : kind === 'apart' ? b * t : D - b * t;
  const [lo, hi] = kind === 'apart' ? [-a * total, b * total] : [0, D];
  const X = (v: number) => 22 + ((v - lo) / (hi - lo || 1)) * 276;
  const car = (v: number, y: number, tone: string) => <g transform={`translate(${X(v)},${y})`}><rect x={-12} y={-9} width={24} height={9} rx={3} className="sci-fill-solid" data-tone={tone} /><rect x={-7} y={-14} width={13} height={6} rx={2.5} className="sci-fill-solid" data-tone={tone} /><circle cx={-6} cy={0} r={2.8} className="kit-dot" data-tone="ink" /><circle cx={6} cy={0} r={2.8} className="kit-dot" data-tone="ink" /></g>;
  return (
    <Stack>
      <svg className="fig" viewBox="0 0 320 92" role="img" aria-label="Where they are on the road" style={{ maxWidth: 440 }}>
        <line x1={14} x2={306} y1={36} y2={36} className="fig-axis" />
        {two !== null && kind === 'catch' && <line x1={14} x2={306} y1={70} y2={70} className="fig-axis" />}
        {car(one, 33, 'accent')}
        {two !== null && car(two, kind === 'catch' ? 67 : 33, 'coral')}
        <text x={160} y={kind === 'catch' ? 89 : 62} textAnchor="middle" className="fig-label">{kind === 'round' ? `${np(Number(one.toPrecision(3)))} away` : `${np(Number(Math.abs(one - two!).toPrecision(3)) || 0)} apart`}</text>
      </svg>
      <Wave label={kind === 'catch' ? 'Time since the first left' : 'Time'} value={t} min={0} max={total} step={total / 120} onChange={setT} format={(v) => np(Number(v.toPrecision(3)))} />
    </Stack>
  );
}
function travel(i: Inputs): KitOk {
  const kind = choiceOf(TRIP, i);
  const { steps, add } = stepList();
  const table = (rows: [string, Markup, Markup, Markup][]) => <MathGrid label="Speed, time and distance" top={['"speed"', '"time"', '"distance"']} side={rows.map((r) => `"${r[0]}"`)} cells={rows.map((r) => r.slice(1))} />;
  const guide = (idea: string, plan: string[], watch: string[]): KitOk['guide'] => ({ goal: 'Turn the trip into one equation.', idea, plan, watch, check: 'Work out both distances with your answer. They should fit the story.' });
  if (kind === 'wind') {
    const [d1, t1, d2, t2] = [pos(i, 'd1', 'the distance with the current'), pos(i, 't1', 'the time with it'), pos(i, 'd2', 'the distance against it'), pos(i, 't2', 'the time against it')];
    const [f, s] = [d1 / t1, d2 / t2];
    if (s > f) fail('It should be faster with the current than against it. Check which is which.', 't2');
    const [r, c] = [(f + s) / 2, (f - s) / 2];
    add('Speed each way: distance ÷ time', `{${n(d1)}/${n(t1)}} ${eqx(f)},   {${n(d2)}/${n(t2)}} ${eqx(s)}`, undefined, 'f');
    add('Name the two speeds', `r + c = ${m1(f)},  r - c = ${m1(s)}`, 'r is its own speed, c is the current. The current helps one way and hurts the other.', 'set');
    add('Add the equations', `2r = ${m1(f + s)}  →  r ${eqx(r)}`, 'The c’s cancel.', 'r');
    add('Then the current', `c = ${m1(f)} - ${m1(r)} ${eqx(c)}`, undefined, 'c');
    return done(`r ${eqx(r)},  c ${eqx(c)}`, {
      steps, label: `${np(d1)} in ${np(t1)} with it, ${np(d2)} in ${np(t2)} against`, caption: `It goes ${np(r)} on its own, and the current is ${np(c)}.`, figure: table([['with', `r + c`, n(t1), n(d1)], ['against', 'r - c', n(t2), n(d2)]]),
      quantities: [{ key: 'r', label: 'Own speed', symbol: 'r', value: r }, { key: 'c', label: 'Current', symbol: 'c', value: c }],
      asks: [askNum({ id: 'f', teach: 'Speed is distance ÷ time. Do each way separately.', prompt: 'How fast does it go with the current?', answer: f, why: `${np(d1)} ÷ ${np(t1)}.`, after: `${m1(f)} "with",  ${m1(s)} "against"` }), askPick({ id: 'set', teach: 'The current **adds** to its speed one way and **takes away** the other.', prompt: 'Going against the current, its speed is…', options: ['r − c', 'r + c', 'c − r'], why: 'It’s slowed down by the current.', after: `r + c = ${m1(f)},  r - c = ${m1(s)}` }), askNum({ id: 'r', teach: 'Add the two equations and c disappears.', prompt: 'What’s its own speed?', answer: r, slip: [[f + s, 'That’s 2r. Halve it.']], why: 'The average of the two speeds.', after: `r ${eqx(r)}` }), askNum({ id: 'c', teach: 'Put that back into either one.', prompt: 'What’s the speed of the current?', answer: c, why: `${np(f)} − ${np(r)}.`, after: `c ${eqx(c)}` })],
      guide: guide('With the current you go **r + c**, against it **r − c**. Two trips give two equations.', ['Find the speed each way.', 'r + c = fast one, r − c = slow one.', 'Add them to find r.'], ['Wind works the same way as a current.']),
    });
  }
  const [a, b] = [pos(i, 'a', kind === 'round' ? 'the speed going' : 'the first speed'), pos(i, 'b', kind === 'round' ? 'the speed coming back' : 'the second speed')];
  if (kind === 'round') {
    const T = pos(i, 'T', 'the total time');
    const D = (T * a * b) / (a + b);
    add('Same distance both ways: call it d', `"there" {d/${n(a)}},  "back" {d/${n(b)}}`, 'Time is distance ÷ speed.', 'set');
    add('The two times add to the total', `{d/${n(a)}} + {d/${n(b)}} = ${n(T)}`, undefined, 'eq');
    add('Multiply everything by both speeds', `${n(b)}d + ${n(a)}d = ${n(T * a * b)}`);
    add('Solve', `d = {${n(T * a * b)}/${n(a + b)}} ${eqx(D)}`, undefined, 'd');
    const avg = (2 * D) / T;
    return done(`d ${eqx(D)}`, {
      steps, label: `${np(a)} there, ${np(b)} back, ${np(T)} in all`, caption: `Each way is ${np(D)}. The way there takes ${np(D / a)} and the way back ${np(D / b)}.`, details: [{ label: 'Average speed', value: `${m1(avg)}  "(not ${np((a + b) / 2)})"` }],
      figure: <Stack>{table([['there', n(a), `{d/${n(a)}}`, 'd'], ['back', n(b), `{d/${n(b)}}`, 'd']])}<Road key={JSON.stringify(i)} a={a} b={b} T={T} D={D} kind="round" /></Stack>, quantities: [{ key: 'd', label: 'Distance each way', symbol: 'd', value: D }],
      asks: [askPick({ id: 'set', teach: 'Fill in a table: speed, time, distance. The distance is the **same** both ways, so call it d.', prompt: 'How do you write the time going there?', options: [`d ÷ ${np(a)}`, `${np(a)} ÷ d`, `${np(a)} × d`], why: 'Time is distance ÷ speed.', after: `{d/${n(a)}},  {d/${n(b)}}` }), askNum({ id: 'eq', teach: 'The two times **add up** to the whole trip.', prompt: 'What do the two times add to?', answer: T, why: 'That’s the total time.', after: `{d/${n(a)}} + {d/${n(b)}} = ${n(T)}` }), askNum({ id: 'd', teach: 'Multiply by both speeds to clear the fractions, then solve.', prompt: 'How far is it each way?', answer: D, why: `${np(T * a * b)} ÷ ${np(a + b)}.`, after: `d ${eqx(D)}` })],
      guide: guide('The distance is the same both ways. The **times** are what add up.', ['time = distance ÷ speed.', 'Add the two times.', 'Clear the fractions and solve for d.'], ['The average speed isn’t halfway between the two: you spend longer going slow.']),
    });
  }
  if (kind === 'catch') {
    const h = pos(i, 'h', 'the head start');
    if (b <= a) fail('The second one has to be faster, or it never catches up.', 'b');
    const t = (a * h) / (b - a);
    const D = b * t;
    add('Let t be the time the second one travels', `"first:" t + ${n(h)},  "second:" t`, 'The first one has been going longer.', 'set');
    add('They’ve gone the same distance', `${n(a)}(t + ${n(h)}) = ${n(b)}t`, 'That’s what catching up means.', 'eq');
    add('Solve', `${n(a * h)} = ${n(b - a)}t  →  t ${eqx(t)}`, `The gap is ${np(a * h)}, and it closes by ${np(b - a)} every hour.`, 't');
    add('Where?', `${n(b)} · ${m1(t)} ${eqx(D)}`);
    return done(`t ${eqx(t)}`, {
      steps, label: `${np(b)} catches ${np(a)} after a head start of ${np(h)}`, caption: `If that’s hours: ${clock(t)} after the second one leaves, ${np(Number(D.toPrecision(5)))} down the road.`, details: [{ label: 'Distance when they meet', value: m1(D) }, { label: 'Since the first one left', value: m1(t + h) }],
      figure: <Stack>{table([['first', n(a), `t + ${n(h)}`, `${n(a)}(t + ${n(h)})`], ['second', n(b), 't', `${n(b)}t`]])}<Road key={JSON.stringify(i)} a={a} b={b} T={t} D={D} kind="catch" head={h} /></Stack>, quantities: [{ key: 't', label: 'Time to catch up', symbol: 't', value: t }, { key: 'D', label: 'Distance', symbol: 'd', value: D }],
      asks: [askPick({ id: 'set', teach: 'Pick one person’s time to be **t**. The other’s is t plus or minus the head start.', prompt: 'If the second one travels for t, how long has the first been going?', options: [`t + ${np(h)}`, `t − ${np(h)}`, 't'], why: 'They left earlier, so it’s longer.', after: `t + ${n(h)}` }), askPick({ id: 'eq', teach: 'When one catches the other, they’ve gone the **same distance**.', prompt: 'So which equation is it?', options: [`${np(a)}(t + ${np(h)}) = ${np(b)}t`, `${np(a)}(t + ${np(h)}) + ${np(b)}t = 0`, `${np(a)}t = ${np(b)}(t + ${np(h)})`], why: 'Set the two distances equal.', after: `${n(a)}(t + ${n(h)}) = ${n(b)}t` }), askNum({ id: 't', teach: 'Multiply out and get the t’s together.', prompt: 'What’s t?', answer: t, slip: [[t + h, 'That’s how long the first one has been going.']], why: `${np(a * h)} ÷ ${np(b - a)}.`, after: `t ${eqx(t)}` })],
      guide: guide('Catching up means **same distance**, different times.', ['Call the second one’s time t.', 'Write both distances: speed × time.', 'Set them equal.'], ['Whoever left first has been going **longer**.', 'Keep the units matching: a 30 minute head start is 0.5 hours.']),
    });
  }
  const D = pos(i, 'D', kind === 'toward' ? 'how far apart they start' : 'how far apart they end up');
  const t = D / (a + b);
  add('Let t be the time', `"distances:" ${n(a)}t "and" ${n(b)}t`, 'They leave together, so it’s the same t for both.', 'set');
  add(kind === 'toward' ? 'Together they cover the whole gap' : 'The two distances add up', `${n(a)}t + ${n(b)}t = ${n(D)}`, undefined, 'eq');
  add('Solve', `${n(a + b)}t = ${n(D)}  →  t ${eqx(t)}`, `The gap ${kind === 'toward' ? 'closes' : 'grows'} by ${np(a + b)} every hour.`, 't');
  add('How far each one went', `${n(a)} · ${m1(t)} ${eqx(a * t)},   ${n(b)} · ${m1(t)} ${eqx(b * t)}`);
  return done(`t ${eqx(t)}`, {
    steps, label: `${np(a)} and ${np(b)}, ${kind === 'toward' ? 'meeting across' : 'until they’re apart by'} ${np(D)}`, caption: `If that’s hours: ${clock(t)}.`, details: [{ label: 'First one goes', value: m1(a * t) }, { label: 'Second one goes', value: m1(b * t) }],
    figure: <Stack>{table([['first', n(a), 't', `${n(a)}t`], ['second', n(b), 't', `${n(b)}t`]])}<Road key={JSON.stringify(i)} a={a} b={b} T={t} D={D} kind={kind} /></Stack>, quantities: [{ key: 't', label: 'Time', symbol: 't', value: t }],
    asks: [askPick({ id: 'set', teach: 'Fill in a table: **speed × time = distance**. Leave the thing you’re after as a letter.', prompt: 'How far does the first one go in t hours?', options: [`${np(a)}t`, `${np(a)} + t`, `t ÷ ${np(a)}`], why: 'Speed times time.', after: `${n(a)}t,  ${n(b)}t` }), askPick({ id: 'eq', teach: kind === 'toward' ? 'When they meet, the two distances together make up the whole gap.' : 'Going opposite ways, the distances between them add up.', prompt: 'Which equation fits?', options: [`${np(a)}t + ${np(b)}t = ${np(D)}`, `${np(a)}t = ${np(b)}t`, `${np(a)}t − ${np(b)}t = ${np(D)}`], why: 'Add the two distances.', after: `${n(a)}t + ${n(b)}t = ${n(D)}` }), askNum({ id: 't', teach: 'Add the t’s, then divide.', prompt: 'What’s t?', answer: t, why: `${np(D)} ÷ ${np(a + b)}.`, after: `t ${eqx(t)}` })],
    guide: guide(kind === 'toward' ? 'Heading toward each other, their distances **add up** to the gap.' : 'Going opposite ways, their distances **add up**.', ['Call the time t.', 'Distance = speed × time for each.', `Add them and set equal to ${np(D)}.`], ['If one leaves later, their times aren’t the same.']),
  });
}

// ─── Mixtures ──────────────────────────────────────────────────────────

const MIX: Choice = { kind: 'choice', key: 'c_mix', label: 'You know', options: [{ id: 'total', label: 'the total you want' }, { id: 'add', label: 'how much you start with' }] };
const OF: Choice = { kind: 'choice', key: 'c_of', label: 'Mixing by', options: [{ id: 'pct', label: 'percent' }, { id: 'cost', label: 'price' }] };
function mixture(i: Inputs): KitOk {
  const [total, pct] = [choiceOf(MIX, i) === 'total', choiceOf(OF, i) === 'pct'];
  const lim = pct ? { min: 0, max: 100 } : { min: 0 };
  const [p, q, w, V] = [num(i, 'p', 'the first one', lim), num(i, 'q', 'the second one', lim), num(i, 'w', 'the mix you want', lim), pos(i, 'V', total ? 'how much you want in the end' : 'how much of the first you have')];
  if (p === q) fail('Those are the same, so mixing them changes nothing.', 'q');
  if ((w - p) * (w - q) >= 0) fail(w === p || w === q ? 'That’s the same as one of them, so you don’t need to mix.' : `A mix always lands between the two: ${np(Math.min(p, q))} and ${np(Math.max(p, q))}.`, 'w');
  const D = (v: number) => (pct ? n(v / 100) : n(v));
  const { steps, add } = stepList();
  // x of the first (or of what's added).
  const x = total ? (V * (w - q)) / (p - q) : (V * (w - p)) / (q - w);
  const [A, Bq] = total ? [x, V - x] : [V, x];
  const sum = A + Bq;
  const u = (v: number) => `${np(v)}${pct ? '%' : ''}`;
  const cells: Markup[][] = total ? [['x', D(p), `${D(p)}x`], [`${n(V)} - x`, D(q), `${D(q)}(${n(V)} - x)`], [n(V), D(w), n((V * w) / (pct ? 100 : 1))]] : [[n(V), D(p), n((V * p) / (pct ? 100 : 1))], ['x', D(q), `${D(q)}x`], [`${n(V)} + x`, D(w), `${D(w)}(${n(V)} + x)`]];
  add('Set up a table: amount × strength', total ? `x "and" ${n(V)} - x` : `${n(V)} "plus" x`, total ? `If x is the ${u(p)} one, the rest of the ${np(V)} is the ${u(q)} one.` : `Call what you add x. Then there’s ${np(V)} + x altogether.`, 'set');
  const k = pct ? 100 : 1;
  const eq = total ? `${D(p)}x + ${D(q)}(${n(V)} - x) = ${D(w)} · ${n(V)}` : `${D(p)} · ${n(V)} + ${D(q)}x = ${D(w)}(${n(V)} + x)`;
  add(pct ? 'The pure stuff adds up' : 'The cost adds up', eq, pct ? 'What’s in the first plus what’s in the second is what’s in the mix.' : 'The two costs together are the cost of the mix.', 'eq');
  if (total) add('Multiply out and collect', `${n((p - q) / k)}x = ${n((V * (w - q)) / k)}`); else add('Multiply out and collect', `${n((q - w) / k)}x = ${n((V * (w - p)) / k)}`);
  add('Solve', `x ${eqx(x)}`, undefined, 'x');
  if (total) add('The rest is the other one', `${n(V)} - ${m1(x)} ${eqx(V - x)}`);
  const answer = total ? `${m1(A)} "${pct ? 'of' : 'at'} ${u(p)}, " ${m1(Bq)} "${pct ? 'of' : 'at'} ${u(q)}"` : `"add" ${m1(x)} "${pct ? 'of' : 'at'} ${u(q)}"`;
  return done(answer, {
    answerSize: 'lg', steps, label: `${u(p)} and ${u(q)} to make ${u(w)}`, caption: `Together that’s ${np(sum)} at ${u(w)}.`,
    details: [{ label: pct ? 'Pure stuff in the mix' : 'Total cost', value: m1((sum * w) / k) }],
    figure: <Stack><MathGrid label="Amount, strength, and the two multiplied" top={['"amount"', pct ? '"strength"' : '"price"', pct ? '"pure stuff"' : '"cost"']} side={[`"${u(p)}"`, `"${u(q)}"`, '"mix"']} cells={cells} tones={[[], [], ['accent', 'accent', 'accent']]} />{pct && <Row>{[[p, A], [q, Bq], [w, sum]].map(([s, amt], j) => <div key={j} className="kit-mix"><Liquid value={s} label={['First', 'Second', 'Mix'][j]} width={56} height={104} color={j === 2 ? 'var(--accent)' : 'var(--coral)'} /><span>{np(Number(amt.toPrecision(4)))}</span></div>)}</Row>}</Stack>,
    quantities: [{ key: 'A', label: 'First amount', symbol: 'a', value: A }, { key: 'B', label: 'Second amount', symbol: 'b', value: Bq }],
    asks: [
      askPick({ id: 'set', teach: total ? `You need ${np(V)} in all. If **x** of it is the first kind, the rest is the second kind.` : 'Whatever you pour in also makes the whole thing **bigger**.', prompt: total ? 'How much of the second kind is there?' : 'How much is there after adding x?', options: total ? [`${np(V)} − x`, `${np(V)} + x`, `x − ${np(V)}`] : [`${np(V)} + x`, `${np(V)}`, `${np(V)} − x`], why: total ? 'The two add up to the total.' : 'What you had plus what you added.', after: total ? `${n(V)} - x` : `${n(V)} + x` }),
      askPick({ id: 'eq', teach: pct ? 'Follow the **pure stuff**. Amount × percent says how much is in each, and none of it disappears.' : 'Follow the **money**. Amount × price is the cost of each part.', prompt: 'Which equation keeps track of it?', options: [plain(eq), total ? `${np(p)}x = ${np(q)}(${np(V)} − x)` : `${np(p)} + ${np(q)}x = ${np(w)}`, total ? `x + ${np(q)} = ${np(w)}` : `${np(V)} + x = ${np(w)}`], why: 'First plus second equals mix.', after: eq }),
      askNum({ id: 'x', teach: 'Multiply out, collect the x’s, and divide.', prompt: 'What’s x?', context: eq, answer: x, why: 'Get x alone.', after: `x ${eqx(x)}` }),
    ],
    guide: { goal: pct ? 'Mix two strengths to get the one you want.' : 'Mix two prices to get the one you want.', idea: pct ? 'Don’t add the percents. Add the **pure stuff** inside: amount × percent.' : 'Don’t average the prices. Add the **costs**: amount × price.', plan: ['Make a table: amount, strength, amount × strength.', 'Fill in x.', 'First + second = mix.', 'Solve.'], watch: ['Water is 0%. Pure is 100%.', 'The answer’s strength has to be between the two.'], check: 'The mix is closer to whichever you used more of.' },
  });
}

// ─── Working together ──────────────────────────────────────────────────

const HELP: Choice = { kind: 'choice', key: 'c_help', label: 'The second one', options: [{ id: 'yes', label: 'helps' }, { id: 'no', label: 'undoes it (a drain)' }] };
function Job({ a, b, T, s }: { a: number; b: number; T: number; s: 1 | -1 }) {
  const [t, setT] = useState(T);
  const [x, y] = [t / a, t / b];
  return <Stack><Bars label="How much of the job each has done" items={[{ label: 'First', value: x, note: `${Math.round(x * 100)}%` }, { label: s > 0 ? 'Second' : 'Drained', value: y, note: `${s < 0 ? '−' : ''}${Math.round(y * 100)}%`, tone: 'coral' }, { label: 'Job done', value: Math.max(0, x + s * y), note: `${Math.round((x + s * y) * 100)}%`, tone: 'green', lit: true }]} /><Wave label="Time" value={t} min={0} max={T} step={T / 100} onChange={setT} format={(v) => np(Number(v.toPrecision(3)))} /></Stack>;
}
function work(i: Inputs): KitOk {
  const s = choiceOf(HELP, i) === 'yes' ? 1 : -1;
  const empty = ['a', 'b', 'T'].filter((k) => !has(i, k));
  if (empty.length !== 1) fail(empty.length ? 'Give two of the three times.' : 'Leave one of the three empty, and UJI will find it.', empty[0] ?? 'T');
  const w = empty[0];
  const v = (k: string, what: string) => (k === w ? NaN : pos(i, k, what));
  let [a, b, T] = [v('a', 'the first time'), v('b', 'the second time'), v('T', 'the time together')];
  const { steps, add } = stepList();
  const sg = s > 0 ? '+' : '-';
  const M = (k: string, val: number) => (k === w ? 'x' : n(val));
  const eq = `{1/${M('a', a)}} ${sg} {1/${M('b', b)}} = {1/${M('T', T)}}`;
  const rate = w === 'T' ? 1 / a + s / b : w === 'a' ? 1 / T - s / b : s * (1 / T - 1 / a);
  if (!(rate > 1e-12)) fail(w === 'T' ? 'The drain is as fast as the tap, so it never fills.' : s > 0 ? 'Together has to be faster than either one alone.' : 'With something undoing the work, it has to take longer than the first one alone.', w === 'T' ? 'b' : 'T');
  const x = 1 / rate;
  if (w === 'T') T = x; else if (w === 'a') a = x; else b = x;
  add('How much gets done in 1 hour?', [['a', a], ['b', b], ['T', T]].map(([k, val]) => `{1/${M(k as string, val as number)}}`).join(',  '), 'If a job takes 6 hours, 1/6 of it is done each hour.', 'rate');
  add(s > 0 ? 'The hourly shares add up' : 'One adds and the other takes away', eq, undefined, 'eq');
  const side = w === 'T' ? `{1/${n(a)}} ${sg} {1/${n(b)}} ${eqx(rate)}` : w === 'a' ? `{1/x} = {1/${n(T)}} ${s > 0 ? '-' : '+'} {1/${n(b)}} ${eqx(rate)}` : s > 0 ? `{1/x} = {1/${n(T)}} - {1/${n(a)}} ${eqx(rate)}` : `{1/x} = {1/${n(a)}} - {1/${n(T)}} ${eqx(rate)}`;
  add('Work out the unknown share', side, undefined, 'one');
  add('Flip it over', `x ${eqx(x)}`, undefined, 'x');
  const name = w === 'T' ? 'Together' : w === 'a' ? 'The first alone' : s > 0 ? 'The second alone' : 'The drain alone';
  return done(`x ${eqx(x)}`, {
    steps, label: `Working together: ${np(a)} and ${np(b)}`, caption: `${name} takes ${np(Number(x.toPrecision(5)))}. If that’s hours, it’s ${clock(x)}.`, figure: <Job key={JSON.stringify(i)} a={a} b={b} T={T} s={s} />,
    quantities: [{ key: 'x', label: name, symbol: 't', value: x }],
    asks: [
      askPick({ id: 'rate', teach: 'You can’t add the times: two people are **faster**, not slower. Add how much each does in **one hour**.', prompt: `Something that takes ${np(w === 'a' ? b : a)} hours: how much of it is done in 1 hour?`, options: [`1/${np(w === 'a' ? b : a)}`, np(w === 'a' ? b : a), `${np(w === 'a' ? b : a)}/2`], why: 'One job split over that many hours.', after: `{1/${n(w === 'a' ? b : a)}}` }),
      askNum({ id: 'one', teach: 'Put the shares into the equation and get the unknown one alone.', prompt: 'What’s the unknown hourly share? (A fraction is fine.)', context: eq, answer: rate, why: `${plain(side)}.`, after: `{1/x} ${eqx(rate)}` }),
      askNum({ id: 'x', teach: 'That’s how much of the job is done each hour. **Flip it** to get the hours for the whole job.', prompt: 'So how long does it take?', answer: x, why: '1 ÷ the share.', after: `x ${eqx(x)}` }),
    ],
    guide: { goal: 'Find how long the job takes.', idea: 'Add **rates**, not times. A 6-hour job gets 1/6 done each hour.', plan: ['Turn each time into 1/time.', 'First share + second share = share together.', 'Solve, then flip.'], watch: ['The answer together must be **less** than either one alone.', 'A drain subtracts.'], check: 'At your answer, the shares should add up to 1 whole job.' },
  });
}

// ─── Coins and tickets ─────────────────────────────────────────────────

const COIN: Choice = { kind: 'choice', key: 'c_coin', label: 'Which two', options: [{ id: '5,10', label: 'nickels & dimes' }, { id: '10,25', label: 'dimes & quarters' }, { id: '5,25', label: 'nickels & quarters' }, { id: '1,5', label: 'pennies & nickels' }, { id: 'own', label: 'tickets or prices' }] };
const COINS: Record<string, [string, string]> = { '5,10': ['nickels', 'dimes'], '10,25': ['dimes', 'quarters'], '5,25': ['nickels', 'quarters'], '1,5': ['pennies', 'nickels'], own: ['of the first', 'of the second'] };
function coins(i: Inputs): KitOk {
  const c = choiceOf(COIN, i);
  const own = c === 'own';
  const [p, q] = own ? [pos(i, 'p', 'the first price'), pos(i, 'q', 'the second price')] : c.split(',').map((v) => Number(v) / 100);
  const [N, V] = [num(i, 'N', 'how many there are', { above: 0, int: true }), pos(i, 'V', 'what they’re worth')];
  if (p === q) fail('With the same price there’s no way to tell them apart.', 'q');
  const x = (V - q * N) / (p - q);
  const y = N - x;
  const [one, two] = COINS[c];
  const round = (v: number) => Math.abs(v - Math.round(v)) < 1e-6;
  if (!round(x) || x < -1e-6 || y < -1e-6) fail(x < 0 || y < 0 ? `${np(N)} of them can only be worth between ${np(N * Math.min(p, q))} and ${np(N * Math.max(p, q))}.` : `No whole numbers of ${own ? 'each' : `${one} and ${two}`} fit that. Check the total and the value.`, 'V');
  const [X, Y] = [Math.round(x), Math.round(y)];
  const { steps, add } = stepList();
  add('Name them', `x "${one}",  y "${two}"`);
  add('One equation counts them', `x + y = ${n(N)}`, undefined, 'count');
  add('The other adds up the money', `${n(p)}x + ${n(q)}y = ${n(V)}`, own ? 'Price × how many.' : 'In dollars: a dime is 0.10.', 'money');
  add('Swap y for what’s left', `${n(p)}x + ${n(q)}(${n(N)} - x) = ${n(V)}`, 'From the first equation, y = total − x.', 'sub');
  add('Solve for x', `${n(p - q)}x = ${n(Number((V - q * N).toPrecision(10)))}  →  x = ${X}`, undefined, 'x');
  add('Then y', `y = ${n(N)} - ${X} = ${Y}`);
  const answer = own ? `x = ${X},  y = ${Y}` : `${X} "${one}, " ${Y} "${two}"`;
  const show = N <= 60;
  return done(answer, {
    steps, label: `${np(N)} worth ${np(V)}`, caption: own ? `${X} at ${np(p)} and ${Y} at ${np(q)}.` : `${X} × $${p.toFixed(2)} + ${Y} × $${q.toFixed(2)} = $${V.toFixed(2)}.`,
    figure: <Stack><MathGrid label="How many, and what they’re worth" top={['"how many"', '"each"', '"worth"']} side={own ? ['"first"', '"second"', '"total"'] : [`"${one}"`, `"${two}"`, '"total"']} cells={[['x', n(p), `${n(p)}x`], ['y', n(q), `${n(q)}y`], [n(N), '', n(V)]]} tones={[[], [], ['accent', undefined, 'accent']]} />{show && <div className="kit-coins" role="img" aria-label={`${X} and ${Y}`}>{Array.from({ length: N }, (_, k) => <i key={k} data-tone={k < X ? 'accent' : 'coral'} style={{ animationDelay: `${k * 12}ms` }} />)}</div>}</Stack>,
    quantities: [{ key: 'x', label: own ? 'First' : one, symbol: 'x', value: X }, { key: 'y', label: own ? 'Second' : two, symbol: 'y', value: Y }],
    asks: [
      askPick({ id: 'count', teach: 'Two unknowns need **two equations**: one for how many, one for how much.', prompt: 'Which equation counts them?', options: [`x + y = ${np(N)}`, `x + y = ${np(V)}`, `${np(p)}x + ${np(q)}y = ${np(N)}`], why: 'The number of things.', after: `x + y = ${n(N)}` }),
      askPick({ id: 'money', teach: 'Each one is worth its price, so multiply **price × how many**.', prompt: 'Which one adds up the money?', options: [`${np(p)}x + ${np(q)}y = ${np(V)}`, `x + y = ${np(V)}`, `${np(q)}x + ${np(p)}y = ${np(V)}`], why: 'x goes with the first price.', after: `${n(p)}x + ${n(q)}y = ${n(V)}` }),
      askNum({ id: 'x', teach: 'Swap y for the total minus x, then solve.', prompt: 'What’s x?', context: `${n(p)}x + ${n(q)}(${n(N)} - x) = ${n(V)}`, answer: X, slip: [[Y, 'That’s y.']], why: 'Multiply out and collect.', after: `x = ${X},  y = ${Y}` }),
    ],
    guide: { goal: 'Find how many of each.', idea: 'Write one equation for **how many** and one for **how much money**.', plan: ['x + y = how many.', 'price·x + price·y = total money.', 'Substitute and solve.'], watch: ['Use the same unit for all the money: all dollars or all cents.'], check: 'The counts should be whole numbers, and the money should add up.' },
  });
}

// ─── Mystery numbers and ages ──────────────────────────────────────────

const STEP: Choice = { kind: 'choice', key: 'c_step', label: 'Kind', options: [{ id: '1', label: 'any' }, { id: 'even', label: 'even' }, { id: 'odd', label: 'odd' }] };
const MANY: Choice = { kind: 'choice', key: 'c_many', label: 'How many in a row', options: ['2', '3', '4', '5'].map((id) => ({ id, label: id })) };
function consecutive(i: Inputs): KitOk {
  const kind = choiceOf(STEP, i);
  const k = Number(choiceOf(MANY, i));
  const S = num(i, 'S', 'what they add to', { int: true });
  const g = kind === '1' ? 1 : 2;
  const extra = (g * k * (k - 1)) / 2;
  const x = (S - extra) / k;
  const word = kind === '1' ? '' : `${kind} `;
  if (!Number.isInteger(x) || (kind === 'even' && x % 2 !== 0) || (kind === 'odd' && Math.abs(x % 2) !== 1)) {
    const near = (d: number) => { for (let j = 1, s = S + d; j < 40; j++, s = S + j * d) { const v = (s - extra) / k; if (Number.isInteger(v) && (kind === '1' || Math.abs(v % 2) === (kind === 'odd' ? 1 : 0))) return s; } return null; };
    fail(`No ${k} ${word}numbers in a row add to ${np(S)}. The nearest that work are ${np(near(-1) ?? 0)} and ${np(near(1) ?? 0)}.`, 'S');
  }
  const list = Array.from({ length: k }, (_, j) => x + j * g);
  const names = list.map((_, j) => (j === 0 ? 'x' : `(x + ${j * g})`));
  const { steps, add } = stepList();
  add('Name them all with one letter', names.join(',  '), g === 1 ? 'Each is 1 more than the one before.' : `${kind === 'even' ? 'Even' : 'Odd'} numbers go up by 2.`, 'name');
  add('Add them up', `${names.join(' + ')} = ${n(S)}`);
  add('Collect', `${k}x + ${extra} = ${n(S)}`, undefined, 'eq');
  add('Solve', `x = {${n(S)} - ${extra}/${k}} = ${n(x)}`, undefined, 'x');
  const answer = list.map((v) => n(v)).join(',  ');
  return done(answer, {
    steps, label: `${k} ${word}numbers in a row adding to ${np(S)}`, caption: `They’re all close to ${np(Number((S / k).toPrecision(5)))}, which is the total ÷ ${k}.`,
    quantities: list.map((v, j) => ({ key: j ? `x${j + 1}` : 'x', label: `${['First', 'Second', 'Third', 'Fourth', 'Fifth'][j]} number`, symbol: j ? undefined : 'x', value: v })),
    asks: [
      askPick({ id: 'name', teach: g === 1 ? 'Numbers in a row go up by **1**, so you only need one letter.' : `${kind === 'even' ? 'Even' : 'Odd'} numbers go up by **2** each time.`, prompt: 'If the first is x, what’s the second?', options: [`x + ${g}`, g === 1 ? 'x + 2' : 'x + 1', '2x'], why: g === 1 ? 'One more.' : 'Two more: 1 more would change even to odd.', after: names.join(',  ') }),
      askNum({ id: 'eq', teach: 'Add them all and collect the plain numbers.', prompt: `Together that’s ${k}x plus what?`, answer: extra, why: `${list.slice(1).map((_, j) => (j + 1) * g).join(' + ')}.`, after: `${k}x + ${extra} = ${n(S)}` }),
      askNum({ id: 'x', teach: 'Now it’s a two-step equation.', prompt: 'What’s the first number?', answer: x, why: `(${np(S)} − ${extra}) ÷ ${k}.`, after: answer }),
    ],
    guide: { goal: 'Find the numbers.', idea: 'They’re all tied together, so one letter is enough: x, then x + 1, x + 2…', plan: ['Call the first one x.', 'Write the others from it.', 'Add them, set equal to the total, solve.'], watch: ['Even **and** odd numbers both go up by 2.', 'The question may want the biggest, not x.'], check: 'Add your numbers.' },
  });
}
function ages(i: Inputs): KitOk {
  const d = pos(i, 'd', 'how many years older');
  const t = num(i, 't', 'how many years from now');
  const k = pos(i, 'k', 'how many times as old');
  if (k <= 1) fail('The older one has to be more than 1 times as old.', 'k');
  const x = d / (k - 1) - t;
  if (x < 0) fail('That makes the younger one not born yet. Check the numbers.', 't');
  if (x + t < 0) fail('That’s before the younger one was born.', 't');
  const { steps, add } = stepList();
  const w = t === 0 ? '' : ` ${t < 0 ? '-' : '+'} ${n(Math.abs(t))}`;
  const when = t === 0 ? 'now' : t > 0 ? `in ${many(t, 'year')}` : `${many(-t, 'year')} ago`;
  add('Ages now', `"younger" x,  "older" x + ${n(d)}`, undefined, 'now');
  if (t !== 0) add(`Ages ${when}`, `x${w},  x + ${n(d)}${w}`, 'Everyone gets older by the same amount.', 'then');
  const eq = `x + ${n(d)}${w} = ${n(k)}${t === 0 ? 'x' : `(x${w})`}`;
  add('Turn the sentence into an equation', eq, `The older one is ${np(k)} times the younger one.`, 'eq');
  add('Solve', `x ${eqx(x)}`, undefined, 'x');
  const answer = `${m1(x)} "and" ${m1(x + d)}`;
  return done(answer, {
    steps, label: `${many(d, 'year')} older, ${np(k)} times as old ${when}`, caption: `${cap(when)}: ${np(x + t)} and ${np(x + t + d)}, and ${np(k)} × ${np(x + t)} = ${np(k * (x + t))}.`, figure: <MathGrid label="Ages now and then" top={t === 0 ? ['"now"'] : ['"now"', `"${when}"`]} side={['"younger"', '"older"']} cells={t === 0 ? [['x'], [`x + ${n(d)}`]] : [['x', `x${w}`], [`x + ${n(d)}`, `x + ${n(d)}${w}`]]} />,
    quantities: [{ key: 'x', label: 'Younger', symbol: 'x', value: x }, { key: 'y', label: 'Older', symbol: 'y', value: x + d }],
    asks: [
      askPick({ id: 'now', teach: 'Make a table with **now** and **then**. Call the younger one x.', prompt: 'How old is the older one now?', options: [`x + ${np(d)}`, `${np(d)}x`, `x − ${np(d)}`], why: `${np(d)} years older.`, after: `x,  x + ${n(d)}` }),
      askPick({ id: 'eq', teach: `Now use the other sentence, about ${when}.`, prompt: 'Which equation says it?', options: [plain(eq), `x + ${np(d)} = ${np(k)} + x`, `${np(k)}(x + ${np(d)}) = x`], why: 'Older = times × younger, at the same moment.', after: eq }),
      askNum({ id: 'x', teach: 'Multiply out and solve.', prompt: 'How old is the younger one now?', answer: x, slip: [[x + d, 'That’s the older one.']], why: 'Collect the x’s.', after: answer }),
    ],
    guide: { goal: 'Find both ages now.', idea: 'Everyone ages at the same speed. So the **gap** never changes, but “times as old” does.', plan: ['Table: now and then.', 'Younger = x, older = x + gap.', 'Write the “times” sentence for the right moment.'], watch: ['Add the years to **both** people.', 'The “times” goes with the younger one.'], check: 'Put both ages into the story.' },
  });
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const S = String;
const TF: Record<string, KitField[]> = {
  toward: [B('a', 'First speed'), B('b', 'Second speed'), B('D', 'They start this far apart')],
  apart: [B('a', 'First speed'), B('b', 'Second speed'), B('D', 'Until they’re this far apart')],
  catch: [B('a', 'First speed (slower)'), B('b', 'Second speed (faster)'), B('h', 'Head start, in time')],
  round: [B('a', 'Speed there'), B('b', 'Speed back'), B('T', 'Total time')],
  wind: [B('d1', 'Distance with it'), B('t1', 'Time with it'), B('d2', 'Distance against it'), B('t2', 'Time against it')],
};
const kit: KitDef = {
  modes: [
    { id: 'travel', label: 'Travel', title: 'Meeting, catching up, there and back', solve: travel, fields: (i) => [TRIP, ...TF[choiceOf(TRIP, i)]], examples: [{ a: '60', b: '45', D: '315' }, { c_trip: 'catch', a: '40', b: '60', h: '2' }, { c_trip: 'round', a: '30', b: '60', T: '3' }, { c_trip: 'wind', d1: '48', t1: '3', d2: '48', t2: '4' }, { c_trip: 'apart', a: '55', b: '65', D: '300' }],
      make: (r, c): Inputs => { const k = choiceOf(TRIP, c); const [a, b, t] = [5 * int(r, 6, 12), 5 * int(r, 6, 13), int(r, 2, 5)]; if (k === 'catch') { const g = 5 * int(r, 2, 5); return { a: S(g * t), b: S(g * t + g), h: S(int(r, 1, 3)) }; } if (k === 'round') return { a: S(pick(r, [20, 30, 40])), b: S(pick(r, [60, 120])), T: S(int(r, 2, 6)) }; if (k === 'wind') { const [v, w] = [int(r, 8, 20), int(r, 1, 5)]; const [p, q] = [int(r, 2, 4), int(r, 2, 5)]; return { d1: S((v + w) * p), t1: S(p), d2: S((v - w) * q), t2: S(q) }; } return { a: S(a), b: S(b), D: S((a + b) * t) }; } },
    { id: 'mix', label: 'Mixtures', title: 'Two strengths or prices into one', solve: mixture, fields: (i) => { const s = choiceOf(OF, i) === 'pct' ? '%' : undefined; return [OF, MIX, B('p', 'First one', false, undefined, s), B('q', 'Second one', false, undefined, s), B('w', 'The mix you want', false, undefined, s), B('V', choiceOf(MIX, i) === 'total' ? 'Total amount you want' : 'You start with this much of the first')]; }, examples: [{ p: '10', q: '40', w: '20', V: '60' }, { c_mix: 'add', p: '20', q: '0', w: '15', V: '30' }, { c_of: 'cost', p: '4', q: '9', w: '6', V: '20' }], make: (r) => { const [p, d] = [5 * int(r, 1, 5), 5 * int(r, 2, 8)]; const k = int(r, 1, 4); return { p: S(p), q: S(p + 5 * d), w: S(p + k * d), V: S(10 * int(r, 1, 9)) }; } },
    { id: 'work', label: 'Work together', title: 'Two at once: how long?', solve: work, fields: [HELP, B('a', 'First alone takes', true), B('b', 'Second alone takes', true), B('T', 'Together takes', true)], examples: [{ a: '6', b: '3' }, { a: '6', T: '4' }, { c_help: 'no', a: '4', b: '12' }], make: (r) => { const [a, b] = pick(r, [[3, 6], [4, 12], [10, 15], [6, 12], [20, 30], [5, 20], [12, 6]]); return { a: S(a), b: S(b) }; } },
    { id: 'coins', label: 'Coins & tickets', title: 'How many of each?', solve: coins, fields: (i) => [COIN, ...(choiceOf(COIN, i) === 'own' ? [B('p', 'First price'), B('q', 'Second price')] : []), B('N', 'How many in all'), B('V', 'Total value', false, '2.55')], examples: [{ c_coin: '10,25', N: '15', V: '2.55' }, { c_coin: 'own', p: '8', q: '5', N: '200', V: '1300' }, { N: '20', V: '1.45' }], make: (r, c): Inputs => { const k = choiceOf(COIN, c); const [x, y] = [int(r, 3, 20), int(r, 3, 20)]; if (k === 'own') { const [p, q] = [int(r, 7, 15), int(r, 2, 6)]; return { p: S(p), q: S(q), N: S(x + y), V: S(p * x + q * y) }; } const [p, q] = k.split(',').map(Number); return { N: S(x + y), V: ((p * x + q * y) / 100).toFixed(2) }; } },
    TWO,
    { id: 'row', label: 'Numbers in a row', title: 'Consecutive integers', solve: consecutive, fields: [STEP, MANY, B('S', 'They add to')], examples: [{ c_many: '3', S: '72' }, { c_step: 'odd', c_many: '3', S: '99' }, { c_step: 'even', c_many: '4', S: '100' }], make: (r, c) => { const [k, g] = [Number(c.c_many || 2), (c.c_step ?? '1') === '1' ? 1 : 2]; const x = g === 1 ? int(r, 3, 60) : 2 * int(r, 2, 30) + (c.c_step === 'odd' ? 1 : 0); return { S: S(k * x + (g * k * (k - 1)) / 2) }; } },
    { id: 'ages', label: 'Ages', title: 'How old is everyone?', solve: ages, fields: [B('d', 'Older by (years)'), B('t', 'Years from now', false, '−5 for 5 years ago'), B('k', 'Then it’s this many times as old')], examples: [{ d: '24', t: '6', k: '3' }, { d: '30', t: '0', k: '4' }, { d: '12', t: '−4', k: '2' }], make: (r) => { const [k, y, t] = [int(r, 2, 4), int(r, 6, 15), int(r, 1, 5)]; return { d: S((k - 1) * y), t: S(t), k: S(k) }; } },
  ],
  khan: [khan('unit', 'Algebra 1', 'https://www.khanacademy.org/math/algebra')],
};
export default kit;
