import type { Markup } from '../../math/markup';
import { askNum, askPick, eqn, fail, has, khan, many, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { shareReaction } from './chem';
import { Bars, MathGrid } from '../figures';
import { balance, readEquation, readFormula, show, write, type Equation, type Species } from './reaction';

/** Equilibrium: K and Q, ICE tables, and which way a push shifts it. */

const q = (s: string): Markup => `"${s}"`;
interface Rx { e: Equation; all: Species[]; c: number[]; line: string; counts: boolean[] }
/** The reaction, balanced, with solids and liquids marked as not counting. */
function reaction(i: Inputs): Rx {
  const e = readEquation(i.eq ?? '');
  const all = [...e.left, ...e.right];
  // Numbers the student typed are kept when they balance: K depends on them.
  const c = balance(e);
  const typed = all.map((x) => x.coef ?? 1);
  const k = typed[0] / c[0];
  const mine = typed.every((v, j) => Math.abs(v - c[j] * k) < 1e-9) ? typed : c;
  return { e, all, c: mine, line: write(e, mine, true).replace('→', '⇌'), counts: all.map((x) => x.state !== 's' && x.state !== 'l') };
}
/** "N2 0.1, H2 0.2 M" → numbers in the reaction's order (null where there's none). */
function readAmounts(rx: Rx, src: string, key: string): (number | null)[] {
  const out: (number | null)[] = rx.all.map(() => null);
  for (const part of src.split(/[,;]|\band\b/).map((s) => s.trim()).filter(Boolean)) {
    const m = /^\[?([A-Z(][A-Za-z0-9()^+-]*?)\]?\s*(?:[:=]|\s)\s*(\d*\.?\d+(?:\s*[x×*]\s*10\s*\^?\s*-?\d+|e-?\d+)?)\s*(?:M|atm|mol\/L)?$/.exec(part) ?? fail(`UJI can’t read “${part}”. Write each one with its number, like N2 0.10, H2 0.20.`, key);
    const f = readFormula(m[1].replace(/\^?\d*[+-]$/, ''), key);
    const j = rx.all.findIndex((x) => x.text === f.text);
    if (j < 0) fail(`${m[1]} isn’t in the reaction.`, key);
    out[j] = Number(m[2].replace(/\s*[x×*]\s*10\s*\^?\s*/, 'e'));
  }
  return out;
}
const pw = (base: Markup, c: number): Markup => (c === 1 ? base : `${base}^{${c}}`);
/** K as a fraction, with whatever goes in each bracket. */
function fraction(rx: Rx, put: (j: number) => Markup): Markup {
  const side = (from: number, to: number) => rx.all.map((_, j) => j).filter((j) => j >= from && j < to && rx.counts[j]).map((j) => pw(put(j), rx.c[j])).join(' ') || '1';
  const top = side(rx.e.left.length, rx.all.length);
  const bottom = side(0, rx.e.left.length);
  return bottom === '1' ? top : `{${top}/${bottom}}`;
}
const value = (rx: Rx, xs: number[]) => rx.all.reduce((t, _, j) => (rx.counts[j] ? t * xs[j] ** (rx.c[j] * (j < rx.e.left.length ? -1 : 1)) : t), 1);
const names = (rx: Rx): Markup => fraction(rx, (j) => q(`[${show(rx.all[j])}]`));
const left = (rx: Rx) => rx.all.filter((_, j) => !rx.counts[j]).map((x) => show(x));

function constant(i: Inputs): KitOk {
  const rx = reaction(i);
  const skip = left(rx);
  const { steps, add } = stepList();
  add('Products over reactants', `K = ${names(rx)}`, `Each one to the power of its number in front.${skip.length ? ` ${skip.join(' and ')} ${skip.length > 1 ? 'are' : 'is'} left out: solids and pure liquids don’t count.` : ''}`, 'rule');
  const ask0 = askPick({ id: 'rule', teach: '**K** compares what’s made to what’s left once things settle. Products go on top.', prompt: 'What do the numbers in front of the reaction do?', context: q(rx.line), options: ['They become powers', 'They multiply each bracket', 'Nothing'], why: 'Two of something in the reaction means it’s multiplied in twice.', after: `K = ${names(rx)}` });
  const guide = { goal: 'Write K, and use it.', idea: 'Some reactions run **both ways**. They settle when each way is just as fast. K says where: big means mostly products, small means mostly reactants.', plan: ['Products on top, reactants underneath.', 'Numbers in front become powers.', 'Leave out solids and liquids.'], watch: ['Use amounts at equilibrium for K. At any other time the same fraction is called Q.'], check: 'K is never negative, and only changes with temperature.' };
  if (!has(i, 'x')) return { ok: true, answer: `K = ${names(rx)}`, answerPlain: `K = ${rx.all.slice(rx.e.left.length).map((x) => `[${show(x)}]`).join('')} / ${rx.e.left.map((x) => `[${show(x)}]`).join('')}`, steps, label: `K for ${rx.line}`, things: [shareReaction(rx.e, rx.c)], caption: skip.length ? `${skip.join(' and ')} ${skip.length > 1 ? 'don’t' : 'doesn’t'} count.` : 'Add the concentrations to get a number.', details: [{ label: 'Balanced', value: q(rx.line) }], asks: [ask0], guide };
  const xs = readAmounts(rx, i.x, 'x');
  const gap = rx.all.findIndex((_, j) => rx.counts[j] && xs[j] === null);
  if (gap >= 0) fail(`Give a number for ${show(rx.all[gap])} too.`, 'x');
  const v = value(rx, xs.map((x) => x ?? 1));
  const isQ = has(i, 'K');
  const K = isQ ? num(i, 'K', 'K', { above: 0 }) : null;
  if (!Number.isFinite(v) && K === null) fail('A reactant is 0, so there’s nothing to divide by. At equilibrium there’s always a little left.', 'x');
  const s = isQ ? 'Q' : 'K';
  add('Put in the numbers', `${s} = ${fraction(rx, (j) => `(${n(xs[j]!)})`)} ${eqn(v)}`, undefined, 'out');
  const askV = askNum({ id: 'out', teach: `Put the concentrations in.${isQ ? ' With amounts from **right now**, it’s called **Q**.' : ''}`, prompt: `What’s ${s}?`, context: fraction(rx, (j) => `(${n(xs[j]!)})`), answer: v, why: 'Powers first, then divide.', after: `${s} ${eqn(v)}` });
  if (K === null) return { ok: true, answer: `K ${eqn(v)}`, answerPlain: `K ≈ ${np(v)}`, steps, label: `K = ${np(v)} for ${rx.line}`, things: [shareReaction(rx.e, rx.c)], caption: v > 1000 ? 'Big: it goes almost all the way to products.' : v < 0.001 ? 'Tiny: hardly any product forms.' : 'In the middle: plenty of both.', details: [{ label: 'Balanced', value: q(rx.line) }, { label: 'K', value: names(rx) }], figure: <Bars label="Concentrations" unit=" M" items={rx.all.map((x, j) => ({ x, j })).filter(({ j }) => rx.counts[j]).map(({ x, j }) => ({ label: show(x), value: xs[j]!, tone: j < rx.e.left.length ? 'accent' as const : 'coral' as const }))} />, quantities: [{ key: 'K', label: 'Equilibrium constant', symbol: 'K', value: v }], asks: Number.isFinite(v) ? [ask0, askV] : [ask0], guide };
  const even = Math.abs(v - K) <= 0.01 * K;
  const way = even ? 'It’s already at equilibrium' : v < K ? 'It goes forward, making more products' : 'It goes backward, making more reactants';
  add('Compare Q with K', Number.isFinite(v) ? `${n(v)} ${even ? '≈' : v < K ? '<' : '>'} ${n(K)}` : `Q > ${n(K)}`, `${even ? 'They match.' : v < K ? 'There isn’t enough product yet.' : 'There’s too much product.'} ${way}.`, 'way');
  return {
    ok: true, answer: `${q(even ? 'at equilibrium' : v < K ? 'forward →' : '← backward')}`, answerPlain: `${way}.`, steps, label: `Q and K for ${rx.line}`, things: [shareReaction(rx.e, rx.c)], caption: `Q ${Number.isFinite(v) ? `is about ${np(v)}` : 'is huge'} and K is ${np(K)}. ${way}.`, details: [{ label: 'Q', value: Number.isFinite(v) ? n(v) : '∞' }, { label: 'K', value: n(K) }],
    figure: <Bars label="Q next to K" items={[{ label: 'Q', value: barLen(v, K), note: Number.isFinite(v) ? np(v) : '∞', tone: 'coral' }, { label: 'K', value: barLen(K, v), note: np(K) }]} />, quantities: [{ key: 'Q', label: 'Reaction quotient', symbol: 'Q', value: v }],
    asks: [ask0, ...(Number.isFinite(v) ? [askV] : []), askPick({ id: 'way', teach: 'Q is where you **are**, K is where you’re **going**. It moves whichever way brings Q to K.', prompt: 'Which way does it go?', context: `Q = ${Number.isFinite(v) ? n(v) : '∞'},   K = ${n(K)}`, options: even ? ['Neither: it’s there', 'Forward', 'Backward'] : v < K ? ['Forward', 'Backward', 'Neither: it’s there'] : ['Backward', 'Forward', 'Neither: it’s there'], why: `${way}.`, after: q(way) })],
    guide: { ...guide, goal: 'See which way it will go.', check: 'Q < K goes forward. Q > K goes backward.' },
  };
}
/** Bars for numbers that can be a million apart: lengths by powers of ten, so both can be seen. */
const barLen = (a: number, b: number) => { const [x, y] = [a, b].map((v) => Math.log10(Math.min(1e12, Math.max(1e-12, Number.isFinite(v) ? v : 1e12)))); const lo = Math.min(x, y) - 1; return x - lo; };

function ice(i: Inputs): KitOk {
  const rx = reaction(i);
  const K = num(i, 'K', 'K', { above: 0 });
  const start = readAmounts(rx, text(i, 'x0', 'Give what you start with, like N2O4 0.50.'), 'x0').map((v) => v ?? 0);
  const sgn = rx.all.map((_, j) => (j < rx.e.left.length ? -1 : 1) * rx.c[j]);
  // How far it can go each way before something runs out.
  const lo = Math.max(...rx.all.map((_, j) => (sgn[j] > 0 && rx.counts[j] ? -start[j] / sgn[j] : -Infinity)));
  const hi = Math.min(...rx.all.map((_, j) => (sgn[j] < 0 && rx.counts[j] ? start[j] / -sgn[j] : Infinity)));
  if (!(hi > lo)) fail('With those amounts nothing can happen. There has to be enough of one whole side.', 'x0');
  // ln Q only ever rises as it moves forward, so halving finds the one place Q = K.
  const lnQ = (x: number) => rx.all.reduce((t, _, j) => (rx.counts[j] ? t + sgn[j] * Math.log(Math.max(1e-300, start[j] + sgn[j] * x)) : t), 0);
  let [a, b] = [Number.isFinite(lo) ? lo : hi - 1e4, Number.isFinite(hi) ? hi : lo + 1e4];
  for (let k = 0; k < 200; k++) { const m = (a + b) / 2; if (lnQ(m) < Math.log(K)) a = m; else b = m; }
  const x = (a + b) / 2;
  const end = start.map((s, j) => (rx.counts[j] ? s + sgn[j] * x : s));
  const back = x < 0;
  const { steps, add } = stepList();
  const ch = (j: number): Markup => { const s = sgn[j] * (back ? -1 : 1); return `${s > 0 ? '+' : '-'}${Math.abs(s) === 1 ? '' : Math.abs(s)}x`; };
  const cell = (j: number): Markup => (start[j] === 0 ? ch(j).replace(/^\+/, '') : `${n(start[j])} ${ch(j)[0]} ${ch(j).slice(1)}`);
  const on = rx.all.map((_, j) => j).filter((j) => rx.counts[j]);
  add('Write K', `K = ${names(rx)} = ${n(K)}`, left(rx).length ? `${left(rx).join(' and ')} left out: solids and pure liquids don’t count.` : undefined, 'k');
  if (back) add('Which way?', q('there’s too much product, so it goes backward'), 'So the reactants go up and the products go down.');
  add('Let x be how far it goes', on.map((j) => `${q(`${show(rx.all[j])}:`)} ${cell(j)}`).join(',   '), 'The numbers in front go in front of x.', 'change');
  add('Put them in', `${n(K)} = ${fraction(rx, (j) => (start[j] === 0 && ch(j) === '+x' ? 'x' : `(${cell(j)})`))}`, undefined, 'solve');
  add('Solve for x', `x ≈ ${n(Math.abs(x))}`, x === 0 ? undefined : 'With one square it’s a quadratic. Anything bigger is a job for a graph or a calculator, which is what UJI did.', 'solve');
  add('Put x back', on.map((j) => `${q(`[${show(rx.all[j])}] ≈`)} ${n(end[j])}`).join(',   '), undefined, 'end');
  add('Check', `K ≈ ${n(value(rx, end))}`, 'It should come back to what you started with.');
  const least = on.find((j) => sgn[j] * x < 0 && start[j] > 0);
  const answer = on.map((j) => `${q(`[${show(rx.all[j])}] =`)} ${n(end[j])}`).join(',  ') + ' "M"';
  const main = on.find((j) => sgn[j] > 0) ?? on[0];
  const wrongs = [`${ch(main)}`, ch(main).startsWith('+') ? ch(main).replace('+', '-') : ch(main).replace('-', '+'), Math.abs(sgn[main]) === 1 ? '+2x' : `${ch(main)[0]}x`].map((s) => s.replace('-', '−'));
  return {
    ok: true, answer, answerPlain: on.map((j) => `[${show(rx.all[j])}] = ${np(end[j])}`).join(', ') + ' M', answerSize: 'lg', steps, label: `ICE table for ${rx.line}`, things: [shareReaction(rx.e, rx.c)], caption: `${least !== undefined ? `${np(Number((((Math.abs(sgn[least] * x)) / start[least]) * 100).toPrecision(2)))}% of the ${show(rx.all[least])} reacted.` : ''}`,
    details: [{ label: 'Balanced', value: q(rx.line) }, { label: 'x', value: n(Math.abs(x)) }],
    figure: <MathGrid label="ICE table" top={on.map((j) => q(show(rx.all[j])))} side={['"start"', '"change"', '"end"', '"≈"']} cells={[on.map((j) => n(start[j])), on.map(ch), on.map(cell), on.map((j) => n(end[j], 3))]} tones={[[], on.map((j) => (ch(j).startsWith('+') ? 'green' : 'coral')), [], on.map(() => 'accent')]} />,
    quantities: on.map((j) => ({ key: rx.all[j].text, label: `${show(rx.all[j])} at equilibrium`, symbol: `[${show(rx.all[j])}]`, value: end[j], unit: 'M' })),
    asks: [
      askPick({ id: 'change', teach: 'In the **change** row, everything moves in step with the numbers in front.', prompt: `How does ${show(rx.all[main])} change?`, context: q(rx.line), options: wrongs, why: `Its number in front is ${Math.abs(sgn[main])}, and it’s being ${ch(main).startsWith('+') ? 'made' : 'used up'}.`, after: q(`${show(rx.all[main])} changes by ${ch(main).replace('-', '−')}`) }),
      askNum({ id: 'solve', teach: 'The bottom row goes into K, and then it’s just algebra. Solve it, or graph both sides and see where they cross.', prompt: 'What’s x?', context: `${n(K)} = ${fraction(rx, (j) => (start[j] === 0 && ch(j) === '+x' ? 'x' : `(${cell(j)})`))}`, answer: Math.abs(x), why: 'The only x that leaves every amount above 0.', after: `x ≈ ${n(Math.abs(x))}` }),
      askNum({ id: 'end', teach: 'x isn’t the answer yet. Put it back in the bottom row.', prompt: `So what’s [${show(rx.all[main])}] at equilibrium?`, context: cell(main), answer: end[main], why: 'Start plus change.', after: `${q(`[${show(rx.all[main])}] ≈`)} ${n(end[main])}` }),
    ],
    guide: { goal: 'Find what’s there once it settles.', idea: '**ICE** stands for initial, change, equilibrium. You don’t know how far the reaction goes, so call it x and let K tell you.', plan: ['Start with what you have.', 'Change by ±x, times the numbers in front.', 'Put the bottom row into K.', 'Solve, then put x back.'], watch: ['x can’t be more than you started with.', 'If K is tiny, you can often ignore −x.'], check: 'Put the amounts back into K. It should match.' },
  };
}

type Push = 'add' | 'take' | 'hot' | 'cold' | 'squeeze' | 'expand' | 'cat' | 'inert';
const PUSH: { id: Push; label: string }[] = [{ id: 'add', label: 'add some of one' }, { id: 'take', label: 'take some of one away' }, { id: 'hot', label: 'heat it' }, { id: 'cold', label: 'cool it' }, { id: 'squeeze', label: 'squeeze it smaller' }, { id: 'expand', label: 'give it more room' }, { id: 'cat', label: 'add a catalyst' }];
function shift(i: Inputs): KitOk {
  const rx = reaction(i);
  const push = (i.c_push || 'add') as Push;
  const heat = i.c_dH || 'exo';
  const gas = (from: number, to: number) => rx.all.reduce((t, x, j) => (j >= from && j < to && (x.state === 'g' || (x.state === '' && rx.counts[j])) ? t + rx.c[j] : t), 0);
  const [gl, gr] = [gas(0, rx.e.left.length), gas(rx.e.left.length, rx.all.length)];
  const what = rx.all.find((x) => x.text === i.c_one) ?? rx.all[0];
  const isLeft = rx.e.left.includes(what);
  const solid = what.state === 's' || what.state === 'l';
  let dir: -1 | 0 | 1 = 0;
  let why = '';
  if (push === 'add' || push === 'take') {
    dir = solid ? 0 : (isLeft ? 1 : -1) * (push === 'add' ? 1 : -1) as -1 | 1;
    why = solid ? `${show(what)} is ${what.state === 's' ? 'a solid' : 'a pure liquid'}, so how much there is doesn’t matter.` : push === 'add' ? `There’s extra ${show(what)}, so it uses some up.` : `Some ${show(what)} is missing, so it makes more.`;
  } else if (push === 'hot' || push === 'cold') {
    dir = ((heat === 'exo' ? -1 : 1) * (push === 'hot' ? 1 : -1)) as -1 | 1;
    why = `Heat acts like a ${heat === 'exo' ? 'product' : 'reactant'} here. ${push === 'hot' ? 'Adding heat pushes it away from that side.' : 'Taking heat away pulls it toward that side.'}`;
  } else if (push === 'squeeze' || push === 'expand') {
    dir = (gl === gr ? 0 : (gl > gr ? 1 : -1) * (push === 'squeeze' ? 1 : -1)) as -1 | 0 | 1;
    why = gl === gr ? `There ${gl === 1 ? 'is' : 'are'} ${many(gl, 'mole')} of gas on each side, so neither side has the edge.` : `There ${gl === 1 ? 'is' : 'are'} ${many(gl, 'mole')} of gas on the left and ${gr} on the right. ${push === 'squeeze' ? 'Squeezing favors the side with fewer.' : 'More room favors the side with more.'}`;
  } else why = 'It speeds up both directions the same, so it gets there sooner but ends up in the same place.';
  const words = dir > 0 ? 'shifts right, toward products' : dir < 0 ? 'shifts left, toward reactants' : 'doesn’t shift';
  const K = push === 'hot' || push === 'cold' ? (dir > 0 ? 'K goes up.' : 'K goes down.') : 'K stays the same.';
  const { steps, add } = stepList();
  add('The reaction', q(`${rx.line}${push === 'hot' || push === 'cold' ? (heat === 'exo' ? ' + heat' : '') : ''}`), push === 'hot' || push === 'cold' ? (heat === 'exo' ? 'It gives out heat, so write heat with the products.' : 'It takes in heat, so think of heat as a reactant.') : push === 'squeeze' || push === 'expand' ? 'Count the moles of gas on each side.' : undefined, 'why');
  add('What the push does', q(`${PUSH.find((p) => p.id === push)!.label}${push === 'add' || push === 'take' ? ` (${show(what)})` : ''}`), why, 'why');
  add('So it', q(words), K, 'dir');
  const good = (j: number) => dir !== 0 && (j < rx.e.left.length ? dir < 0 : dir > 0);
  return {
    ok: true, answer: q(dir > 0 ? 'shifts right →' : dir < 0 ? '← shifts left' : 'no shift'), answerPlain: `It ${words}.`, steps, label: `Le Chatelier: ${rx.line}`, things: [shareReaction(rx.e, rx.c)], caption: `${why} ${K}`,
    details: [{ label: 'More of', value: q(dir === 0 ? 'nothing' : rx.all.filter((_, j) => good(j)).map((x) => show(x)).join(', ')) }, ...(push === 'squeeze' || push === 'expand' ? [{ label: 'Moles of gas', value: `${gl} "left," ${gr} "right"` }] : [])],
    figure: <Tilt rx={rx} dir={dir} />,
    asks: [askPick({ id: 'dir', teach: '**Le Chatelier’s principle**: push on something at equilibrium, and it shifts to **undo** part of the push.', prompt: `If you ${PUSH.find((p) => p.id === push)!.label}${push === 'add' || push === 'take' ? ` (${show(what)})` : ''}, what happens?`, context: q(rx.line), options: dir > 0 ? ['It shifts right', 'It shifts left', 'No shift'] : dir < 0 ? ['It shifts left', 'It shifts right', 'No shift'] : ['No shift', 'It shifts right', 'It shifts left'], why, after: q(words) }), askPick({ id: 'why', teach: 'Only one thing can change K itself.', prompt: 'What happens to K?', options: push === 'hot' || push === 'cold' ? [dir > 0 ? 'It goes up' : 'It goes down', dir > 0 ? 'It goes down' : 'It goes up', 'It stays the same'] : ['It stays the same', 'It goes up', 'It goes down'], why: 'Only temperature changes K.', after: q(K) })],
    guide: { goal: 'Predict which way it moves.', idea: 'Think of a crowded elevator. Add people at one side and everyone shuffles **away** from the crowd.', plan: ['Added something? It moves away from it.', 'Took something? It moves toward it.', 'Heat counts as a reactant or a product.', 'Squeezing favors fewer gas moles.'], watch: ['Solids, liquids and catalysts don’t shift anything.', 'Only temperature changes K.'], check: 'The shift should undo some of what you did.' },
  };
}
function Tilt({ rx, dir }: { rx: Rx; dir: -1 | 0 | 1 }) {
  const side = (from: number, to: number) => rx.all.slice(from, to).map((x, j) => `${rx.c[from + j] > 1 ? `${rx.c[from + j]} ` : ''}${show(x)}`).join(' + ');
  return (
    <div className="sci-tilt" role="img" aria-label={dir ? `Tips toward the ${dir > 0 ? 'products' : 'reactants'}` : 'Stays level'}>
      <div className="sci-tilt-beam" style={{ transform: `rotate(${dir * 6}deg)` }}>
        <span className={dir < 0 ? 'is-more' : ''}>{side(0, rx.e.left.length)}</span>
        <span className={dir > 0 ? 'is-more' : ''}>{side(rx.e.left.length, rx.all.length)}</span>
      </div>
      <i />
    </div>
  );
}

const eqBox = (placeholder = 'N2 + 3H2 -> 2NH3'): KitField => ({ kind: 'expr', key: 'eq', label: 'The reaction', placeholder, hint: 'Add (s), (l), (g) or (aq) if you know them.', wants: 'reaction', reads: (v) => { try { return q(reaction({ eq: v }).line); } catch { return null; } } });
const ones = (i: Inputs) => { try { return reaction({ eq: i.eq || 'N2 + 3H2 -> 2NH3' }).all.map((x) => ({ id: x.text, label: show(x) })); } catch { return ones({}); } };
const SAMPLES: [string, string, 'exo' | 'endo'][] = [['N2(g) + 3H2(g) -> 2NH3(g)', 'N2 0.40, H2 0.30, NH3 0.12', 'exo'], ['H2(g) + I2(g) -> 2HI(g)', 'H2 0.11, I2 0.11, HI 0.78', 'endo'], ['N2O4(g) -> 2NO2(g)', 'N2O4 0.040, NO2 0.014', 'endo'], ['2SO2(g) + O2(g) -> 2SO3(g)', 'SO2 0.10, O2 0.20, SO3 0.60', 'exo'], ['CO(g) + H2O(g) -> CO2(g) + H2(g)', 'CO 0.10, H2O 0.20, CO2 0.35, H2 0.30', 'exo'], ['CaCO3(s) -> CaO(s) + CO2(g)', 'CO2 0.0108', 'endo'], ['PCl5(g) -> PCl3(g) + Cl2(g)', 'PCl5 0.21, PCl3 0.15, Cl2 0.15', 'endo']];
const kit: KitDef = {
  modes: [
    { id: 'k', label: 'K and Q', title: 'The equilibrium constant, and which way it goes', solve: constant, fields: [eqBox(), { kind: 'expr', key: 'x', label: 'Concentrations', placeholder: 'N2 0.40, H2 0.30, NH3 0.12', optional: true }, { kind: 'num', key: 'K', label: 'K, to compare', optional: true }], examples: [{ eq: 'N2(g) + 3H2(g) -> 2NH3(g)', x: 'N2 0.40, H2 0.30, NH3 0.12' }, { eq: 'CaCO3(s) -> CaO(s) + CO2(g)' }, { eq: 'H2 + I2 -> 2HI', x: 'H2 0.2, I2 0.2, HI 0.4', K: '50' }], make: (r) => { const [eq, x] = pick(r, SAMPLES); return { eq, x: x.replace(/(\d\.\d+)/g, (d) => (Number(d) * (0.6 + r() * 0.9)).toPrecision(2)) }; } },
    { id: 'ice', label: 'ICE tables', title: 'From the start to equilibrium', solve: ice, fields: [eqBox('N2O4 -> 2NO2'), { kind: 'expr', key: 'x0', label: 'What you start with', placeholder: 'N2O4 0.50', hint: 'Anything you leave out starts at 0.' }, { kind: 'num', key: 'K', label: 'K', placeholder: '0.0059' }], examples: [{ eq: 'N2O4(g) -> 2NO2(g)', x0: 'N2O4 0.50', K: '0.0059' }, { eq: 'H2 + I2 -> 2HI', x0: 'H2 1.0, I2 1.0', K: '50.5' }, { eq: 'H2 + I2 -> 2HI', x0: 'HI 0.50', K: '50.5' }], make: (r) => pick(r, [() => ({ eq: 'N2O4(g) -> 2NO2(g)', x0: `N2O4 ${(0.1 + r()).toFixed(2)}`, K: '0.0059' }), () => ({ eq: 'H2 + I2 -> 2HI', x0: `H2 ${(0.2 + r()).toFixed(2)}, I2 ${(0.2 + r()).toFixed(2)}`, K: '50.5' }), () => ({ eq: 'PCl5(g) -> PCl3(g) + Cl2(g)', x0: `PCl5 ${(0.2 + r()).toFixed(2)}`, K: '0.042' }), () => ({ eq: 'CO + H2O -> CO2 + H2', x0: `CO ${(0.2 + r()).toFixed(2)}, H2O ${(0.2 + r()).toFixed(2)}`, K: '5.1' })])() },
    { id: 'shift', label: 'Le Chatelier', title: 'Push it, and see which way it shifts', solve: shift, fields: (i) => [eqBox('N2(g) + 3H2(g) -> 2NH3(g)'), { kind: 'choice', key: 'c_push', label: 'What you do', options: PUSH, below: true }, ...(!i.c_push || i.c_push === 'add' || i.c_push === 'take' ? [{ kind: 'choice', key: 'c_one', label: 'Of', options: ones(i), below: true } as KitField] : []), ...(i.c_push === 'hot' || i.c_push === 'cold' ? [{ kind: 'choice', key: 'c_dH', label: 'The reaction', options: [{ id: 'exo', label: 'gives out heat' }, { id: 'endo', label: 'takes in heat' }], below: true } as KitField] : [])], examples: [{ eq: 'N2(g) + 3H2(g) -> 2NH3(g)', c_push: 'squeeze' }, { eq: 'N2O4(g) -> 2NO2(g)', c_push: 'hot', c_dH: 'endo' }, { eq: 'CaCO3(s) -> CaO(s) + CO2(g)', c_push: 'add', c_one: 'CaCO3' }], make: (r) => { const [eq, , dH] = pick(r, SAMPLES); return { eq, c_push: pick(r, PUSH).id, c_dH: dH, c_one: '' }; } },
  ],
  khan: [khan('unit', 'High school chemistry', 'https://www.khanacademy.org/science/hs-chemistry')],
};
export default kit;
