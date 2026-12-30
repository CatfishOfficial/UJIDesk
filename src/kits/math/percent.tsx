import { fmtR, type Markup } from '../../math/markup';
import type { Rational } from '../../math/rational';
import { askNum, askPick, eqn, fail, has, int, khan, n, np, pick, rat, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Stack } from '../figures';
import { Wave } from '../toys';
import { R, neatR, plain } from './geo';

/** Percents, percent change, prices, proportions and unit rates. */

const H = R(100);
const num2 = (i: Inputs, k: string, what: string) => rat({ ...i, [k]: (i[k] ?? '').replace(/[$%,\s]/g, '') }, k, what);
/** For labels and answers. In lesson text a $ starts a formula, so prices there go without (cash). */
const money = (v: number) => `$${v.toFixed(2)}`;
const cash = (v: number) => v.toFixed(2);
/** Which of the boxes was left empty; complains unless it's exactly one. */
function blank(i: Inputs, keys: string[]): string {
  const empty = keys.filter((k) => !has(i, k));
  if (empty.length === 1) return empty[0];
  return fail(empty.length ? 'Fill in all but one box. UJI finds the empty one.' : 'Leave the one you want to find empty.', empty.length ? empty[0] : keys[keys.length - 1]);
}

/** Two number lines that match up: amounts above, percents (or the other amount) below. */
function Double({ top, bottom, at, end, names }: { top: string[]; bottom: string[]; at: number[]; end: number; names: [string, string] }) {
  const W = 320;
  const X = (v: number) => 66 + (v / end) * (W - 100);
  return (
    <svg className="fig kit-numline" viewBox={`0 0 ${W} 104`} role="img" aria-label="Two number lines that match up">
      {[34, 72].map((y, r) => (
        <g key={y}>
          <line x1={X(0)} x2={W - 14} y1={y} y2={y} className="fig-axis" />
          <text x={56} y={y + 4} textAnchor="end" className="fig-tick">{names[r]}</text>
          {[0, ...at].map((v, j) => (
            <g key={j}>
              <line x1={X(v)} x2={X(v)} y1={y - 5} y2={y + 5} className="fig-axis" />
              <text x={X(v)} y={r ? y + 21 : y - 11} textAnchor="middle" className={`fig-label kit-point-label ${j === 1 ? 'is-found' : ''}`}>{j === 0 ? '0' : (r ? bottom : top)[j - 1]}</text>
            </g>
          ))}
        </g>
      ))}
      {at.map((v, j) => <line key={j} x1={X(v)} x2={X(v)} y1={39} y2={67} className="fig-dash" />)}
      <rect x={X(0)} y={31} width={X(at[0]) - X(0)} height={6} rx={3} className="kit-bar" data-tone="accent" />
    </svg>
  );
}

// ─── Percent of ────────────────────────────────────────────────────────

function percentOf(i: Inputs): KitOk {
  const miss = blank(i, ['part', 'pct', 'whole']);
  const { steps, add } = stepList();
  let part: Rational, pct: Rational, whole: Rational, answer: Markup, label: string;
  const asks: KitOk['asks'] = [];
  if (miss === 'part') {
    pct = num2(i, 'pct', 'the percent');
    whole = num2(i, 'whole', 'the whole');
    const d = pct.div(H);
    part = d.mul(whole);
    add('Percent means out of 100', `${fmtR(pct)}% = {${plain(fmtR(pct))}/100} = ${n(d.toNumber())}`, undefined, 'dec');
    add('“Of” means times', `${n(d.toNumber())} · ${fmtR(whole)} = ${neatR(part)}`, undefined, 'out');
    answer = neatR(part);
    label = `${np(pct.toNumber())}% of ${np(whole.toNumber())}`;
    asks.push(askNum({ id: 'dec', teach: '**Percent** means “out of 100”. Divide by 100 to turn it into a plain number.', prompt: `What’s ${np(pct.toNumber())}% as a decimal?`, answer: d.toNumber(), places: 4, slip: [[pct.toNumber(), 'Divide by 100 first.'], [pct.toNumber() / 10, 'Two places to the left, not one.']], why: `${np(pct.toNumber())} ÷ 100.`, after: `${n(d.toNumber())}` }));
    asks.push(askNum({ id: 'out', teach: '“**Of**” means multiply.', prompt: `So what’s ${label}?`, answer: part.toNumber(), why: `${np(d.toNumber())} × ${np(whole.toNumber())}.`, after: `${n(d.toNumber())} · ${fmtR(whole)} = ${answer}` }));
  } else if (miss === 'pct') {
    part = num2(i, 'part', 'the part');
    whole = num2(i, 'whole', 'the whole');
    if (whole.isZero()) fail('The whole can’t be 0.', 'whole');
    const d = part.div(whole);
    pct = d.mul(H);
    add('Part over whole', `{${plain(fmtR(part))}/${plain(fmtR(whole))}} ${eqn(d.toNumber())}`, undefined, 'dec');
    add('Times 100 to make it a percent', `${n(d.toNumber())} · 100 ${eqn(pct.toNumber())}%`, undefined, 'out');
    answer = `${n(pct.toNumber())}%`;
    label = `${np(part.toNumber())} as a percent of ${np(whole.toNumber())}`;
    asks.push(askNum({ id: 'dec', teach: 'A percent compares a **part** with the **whole**. Divide the part by the whole.', prompt: `What’s ${np(part.toNumber())} ÷ ${np(whole.toNumber())}?`, answer: d.toNumber(), places: 3, slip: [[1 / d.toNumber(), 'The other way around: the part goes on top.']], why: 'Part over whole.', after: `{${plain(fmtR(part))}/${plain(fmtR(whole))}} ${eqn(d.toNumber())}` }));
    asks.push(askNum({ id: 'out', teach: 'Percent means out of 100, so multiply by 100.', prompt: 'As a percent?', answer: pct.toNumber(), places: 1, why: 'Move the point two places to the right.', after: answer }));
  } else {
    part = num2(i, 'part', 'the part');
    pct = num2(i, 'pct', 'the percent');
    if (pct.isZero()) fail('0% of anything is 0, so that can’t be worked back.', 'pct');
    const d = pct.div(H);
    whole = part.div(d);
    add('Write it as an equation', `${n(d.toNumber())} · x = ${fmtR(part)}`, `${np(pct.toNumber())}% of something is ${np(part.toNumber())}.`, 'eq');
    add('Divide by the decimal', `x = {${plain(fmtR(part))}/${n(d.toNumber())}} ${eqn(whole.toNumber())}`, undefined, 'out');
    answer = neatR(whole);
    label = `${np(part.toNumber())} is ${np(pct.toNumber())}% of what?`;
    asks.push(askNum({ id: 'eq', teach: '“Of” means times and “is” means equals, so it’s an equation with the whole missing.', prompt: `What’s ${np(pct.toNumber())}% as a decimal?`, answer: d.toNumber(), places: 4, why: `So ${np(d.toNumber())} × whole = ${np(part.toNumber())}.`, after: `${n(d.toNumber())} · x = ${fmtR(part)}` }));
    asks.push(askNum({ id: 'out', teach: 'Undo the times by dividing.', prompt: 'What’s the whole?', answer: whole.toNumber(), places: 1, slip: [[part.toNumber() * d.toNumber(), 'That’s a percent of the part. Divide instead.']], why: `${np(part.toNumber())} ÷ ${np(d.toNumber())}.`, after: `x ${eqn(whole.toNumber())}` }));
  }
  const [a, b, p] = [part.toNumber(), whole.toNumber(), pct.toNumber()];
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label,
    caption: `${np(a)} is ${np(p)}% of ${np(b)}.`,
    figure: a >= 0 && b > 0 ? <Double names={['amount', 'percent']} top={[np(Number(a.toPrecision(5))), np(Number(b.toPrecision(5)))]} bottom={[`${np(Number(p.toPrecision(4)))}%`, '100%']} at={[p, 100]} end={Math.max(100, p) * 1.05} /> : undefined,
    quantities: [{ key: 'part', label: 'Part', symbol: 'p', value: a }, { key: 'pct', label: 'Percent', symbol: '%', value: p }, { key: 'whole', label: 'Whole', symbol: 'w', value: b }],
    asks,
    guide: { goal: `Find ${miss === 'pct' ? 'the percent' : `the ${miss}`}.`, idea: 'Every one of these is the same sentence: **part = percent × whole**. Know two, get the third.', plan: miss === 'part' ? ['Percent to decimal: ÷ 100.', 'Multiply by the whole.'] : miss === 'pct' ? ['Part ÷ whole.', 'Times 100.'] : ['Percent to decimal.', 'Part ÷ decimal.'], watch: ['The number after “of” is usually the whole.'], check: '10% is easy to do in your head: use it to see if your answer is the right size.' },
  };
}

function LivePercent({ i, set }: { i: Inputs; set: (p: Inputs) => void }) {
  const v = Number((i.pct ?? '').replace('%', ''));
  // Only while the percent is one of the knowns: finding it, a slider would fill in the answer.
  if (has(i, 'part') && has(i, 'whole') && !has(i, 'pct')) return null;
  return <Wave label="Percent" value={Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 0} min={0} max={100} onChange={(p) => set({ pct: String(p) })} format={(p) => `${p}%`} />;
}

// ─── Percent change ────────────────────────────────────────────────────

function change(i: Inputs): KitOk {
  const miss = blank(i, ['old', 'new', 'chg']);
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  let [a, b, c] = [R(0), R(0), R(0)];
  if (miss === 'chg') {
    a = num2(i, 'old', 'the old amount');
    b = num2(i, 'new', 'the new amount');
    if (a.isZero()) fail('Starting from 0, there’s no percent: anything is infinitely more.', 'old');
    const d = b.sub(a);
    c = d.div(a.abs()).mul(H);
    add('How much did it change?', `${fmtR(b)} - ${plain(fmtR(a)).startsWith('−') ? `(${fmtR(a)})` : fmtR(a)} = ${fmtR(d)}`, d.isNegative() ? 'It went down.' : undefined, 'd');
    add('Compare that with where it started', `{${plain(fmtR(d))}/${plain(fmtR(a))}} ${eqn(d.div(a).toNumber())}`, 'Always the old amount on the bottom.', 'out');
    add('Times 100', `${eqn(c.toNumber()).slice(2)}%`);
    asks.push(askNum({ id: 'd', teach: 'First, how much did it change? New minus old.', prompt: 'What’s the change?', answer: d.toNumber(), why: `${np(b.toNumber())} − ${np(a.toNumber())}.`, after: `${fmtR(d)}` }));
    asks.push(askNum({ id: 'out', teach: 'Percent change compares the change with the **old** amount.', prompt: 'What’s the percent change? (Use a minus sign for a drop.)', answer: c.toNumber(), places: 1, slip: b.isZero() ? [] : [[d.div(b).mul(H).toNumber(), 'Divide by the old amount, not the new one.']], why: `${np(d.toNumber())} ÷ ${np(a.toNumber())} × 100.`, after: `${n(c.toNumber())}%` }));
  } else {
    c = num2(i, 'chg', 'the percent change');
    const k = R(1).add(c.div(H));
    if (k.isNegative() || (miss === 'old' && k.isZero())) fail('It can’t drop by more than 100%.', 'chg');
    add('Turn the change into a multiplier', `1 ${c.isNegative() ? '-' : '+'} ${n(c.abs().div(H).toNumber())} = ${n(k.toNumber())}`, c.isNegative() ? `Down ${np(c.abs().toNumber())}% leaves ${np(k.mul(H).toNumber())}%.` : `Up ${np(c.toNumber())}% makes ${np(k.mul(H).toNumber())}%.`, 'k');
    asks.push(askNum({ id: 'k', teach: `${c.isNegative() ? 'Taking off' : 'Adding'} a percent is one multiplication: start from **100%** and ${c.isNegative() ? 'take away' : 'add'} it.`, prompt: `What do you multiply by for ${c.isNegative() ? `${np(c.abs().toNumber())}% off` : `${np(c.toNumber())}% more`}?`, answer: k.toNumber(), places: 3, slip: [[c.abs().div(H).toNumber(), 'That’s only the change. Keep the original 100% too.']], why: `${np(k.mul(H).toNumber())}% of the old amount.`, after: `× ${n(k.toNumber())}` }));
    if (miss === 'new') {
      a = num2(i, 'old', 'the old amount');
      b = a.mul(k);
      add('Multiply', `${fmtR(a)} · ${n(k.toNumber())} = ${neatR(b)}`, undefined, 'out');
      asks.push(askNum({ id: 'out', teach: 'Multiply the old amount by it.', prompt: 'What’s the new amount?', answer: b.toNumber(), why: `${np(a.toNumber())} × ${np(k.toNumber())}.`, after: neatR(b) }));
    } else {
      b = num2(i, 'new', 'the new amount');
      a = b.div(k);
      add('The old amount was multiplied by that, so divide', `{${plain(fmtR(b))}/${n(k.toNumber())}} ${eqn(a.toNumber())}`, 'Taking the same percent back off doesn’t undo it.', 'out');
      asks.push(askNum({ id: 'out', teach: `Old × ${np(k.toNumber())} = new. To go back, **divide**.`, prompt: 'What was the old amount?', answer: a.toNumber(), places: 1, slip: [[b.toNumber() * (1 - c.toNumber() / 100), 'That takes the percent off the new amount. Divide by the multiplier instead.']], why: `${np(b.toNumber())} ÷ ${np(k.toNumber())}.`, after: `${eqn(a.toNumber()).slice(2)}` }));
    }
  }
  const answer = miss === 'chg' ? `${n(c.toNumber())}%` : neatR(miss === 'new' ? b : a);
  const [x, y] = [a.toNumber(), b.toNumber()];
  const top = Math.max(x, y, 1e-9);
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: miss === 'chg' ? `Percent change from ${np(x)} to ${np(y)}` : miss === 'new' ? `${np(x)} changed by ${np(c.toNumber())}%` : `${np(y)} after a ${np(c.toNumber())}% change`,
    caption: `From ${np(Number(x.toPrecision(6)))} to ${np(Number(y.toPrecision(6)))}: ${c.isZero() ? 'no change' : `${c.isNegative() ? 'down' : 'up'} ${np(Number(c.abs().toNumber().toPrecision(4)))}%`}.`,
    figure: x >= 0 && y >= 0 ? (
      <svg className="fig kit-numline" viewBox="0 0 320 84" role="img" aria-label="Before and after as bars">
        {([['before', x, 'ink'], ['after', y, c.isNegative() ? 'coral' : 'green']] as const).map(([name, v, tone], j) => (
          <g key={name}>
            <text x={52} y={28 + j * 34} textAnchor="end" className="fig-tick">{name}</text>
            <rect x={60} y={14 + j * 34} width={Math.max(1, (v / top) * 190)} height={20} rx={4} className="kit-bar" data-tone={tone} />
            <text x={66 + (v / top) * 190} y={29 + j * 34} className="fig-label">{np(Number(v.toPrecision(6)))}</text>
          </g>
        ))}
      </svg>
    ) : undefined,
    quantities: [{ key: 'old', label: 'Old amount', symbol: 'a', value: x }, { key: 'new', label: 'New amount', symbol: 'b', value: y }, { key: 'chg', label: 'Percent change', symbol: '%', value: c.toNumber() }],
    asks,
    guide: { goal: miss === 'chg' ? 'Find the percent change.' : `Find the ${miss} amount.`, idea: 'A percent change is always measured against the **old** amount. Going up 25% is × 1.25; going down 25% is × 0.75.', plan: miss === 'chg' ? ['New − old.', 'Divide by the old.', 'Times 100.'] : ['Turn the percent into a multiplier.', miss === 'new' ? 'Multiply the old amount.' : 'Divide the new amount.'], watch: ['Up 50% then down 50% doesn’t get you back: 100 → 150 → 75.'], check: 'Did it go the right way: up for a rise, down for a drop?' },
  };
}

// ─── Prices ────────────────────────────────────────────────────────────

function price(i: Inputs): KitOk {
  const p = num2(i, 'price', 'the price');
  if (p.toNumber() <= 0) fail('The price has to be more than 0.', 'price');
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  let at = p;
  const lines: { label: string; value: Markup }[] = [];
  const parts: [string, string, string, 1 | -1][] = [['up', 'Markup', 'the markup', 1], ['off', 'Discount', 'the discount', -1], ['tax', 'Tax', 'the tax', 1], ['tip', 'Tip', 'the tip', 1]];
  const used = parts.filter(([k]) => has(i, k));
  if (!used.length) fail('Fill in a discount, a tax, a tip or a markup.', 'off');
  const before = { tip: null as Rational | null };
  for (const [k, name, what, sign] of used) {
    const r = num2(i, k, what);
    if (r.isNegative()) fail(`${name} can’t be negative.`, k);
    if (sign < 0 && r.toNumber() > 100) fail('A discount can’t be more than 100%.', k);
    // A tip is usually worked out on the price before tax.
    const base = k === 'tip' && before.tip ? before.tip : at;
    const bit = base.mul(r).div(H);
    const next = sign > 0 ? at.add(bit) : at.sub(bit);
    add(`${name}: ${np(r.toNumber())}%${k === 'tip' && before.tip ? ' of the price before tax' : ''}`, `${n(r.toNumber() / 100)} · ${n(base.toNumber())} = ${cash(bit.toNumber())},   ${n(Number(at.toNumber().toFixed(4)))} ${sign > 0 ? '+' : '-'} ${cash(bit.toNumber())} = ${cash(next.toNumber())}`, undefined, k);
    asks.push(askNum({ id: k, teach: { up: 'A **markup** is added on top of what it cost.', off: 'A **discount** is taken off. 30% off means you pay 70%.', tax: `Tax is added at the end, on what you’re actually paying.`, tip: `A tip is a percent of the bill${before.tip ? ' before tax' : ''}, added on.` }[k]!, prompt: `What’s the price after ${{ up: 'the markup', off: 'the discount', tax: 'tax', tip: 'the tip' }[k]}?`, answer: Number(next.toNumber().toFixed(2)), places: 2, slip: [[Number(bit.toNumber().toFixed(2)), `That’s just the ${name.toLowerCase()}. ${sign > 0 ? 'Add it on' : 'Take it off'}.`]], why: `${cash(at.toNumber())} ${sign > 0 ? '+' : '−'} ${cash(bit.toNumber())}.`, after: `"${money(next.toNumber())}"` }));
    lines.push({ label: `${name} (${np(r.toNumber())}%)`, value: `"${sign > 0 ? '+' : '−'}${money(bit.toNumber())}"` });
    if (k === 'tax') before.tip = at;
    at = next;
  }
  const total = money(at.toNumber());
  return {
    ok: true, answer: `"${total}"`, answerPlain: total, steps, label: `${money(p.toNumber())} with ${used.map(([, name]) => name.toLowerCase()).join(', ')}`,
    details: [{ label: 'Price', value: `"${money(p.toNumber())}"` }, ...lines],
    caption: has(i, 'off') && !has(i, 'up') ? `You save ${money(p.mul(num2(i, 'off', 'the discount')).div(H).toNumber())}.` : undefined,
    quantities: [{ key: 'total', label: 'Total', symbol: 'T', value: Number(at.toNumber().toFixed(2)) }],
    asks,
    guide: { goal: 'Find what you actually pay.', idea: 'Do the changes one after another, each on the price so far: markup, then discount, then tax.', plan: ['Find each percent of the price.', 'Add it or take it off.', 'Carry the new price to the next step.'], watch: ['Discount first, then tax. Tax is on what you pay.', '20% off and then 10% off isn’t 30% off.'], check: `Round the price to something easy and do it in your head: it should be near ${cash(at.toNumber())}.` },
  };
}

// ─── Proportions ───────────────────────────────────────────────────────

function proportion(i: Inputs): KitOk {
  const miss = blank(i, ['a', 'b', 'c', 'd']);
  const v: Record<string, Rational> = {};
  for (const k of ['a', 'b', 'c', 'd']) if (k !== miss) {
    v[k] = num2(i, k, 'each number');
    if (v[k].isZero()) fail('A 0 here makes the proportion break down.', k);
  }
  const show = (k: string) => (k === miss ? 'x' : plain(fmtR(v[k])));
  const eq = `{${show('a')}/${show('b')}} = {${show('c')}/${show('d')}}`;
  // Cross-multiplying: a·d = b·c.
  const pair = miss === 'a' ? ['b', 'c', 'd'] : miss === 'd' ? ['b', 'c', 'a'] : miss === 'b' ? ['a', 'd', 'c'] : ['a', 'd', 'b'];
  const prod = v[pair[0]].mul(v[pair[1]]);
  const x = prod.div(v[pair[2]]);
  v[miss] = x;
  const { steps, add } = stepList();
  add('The proportion', eq);
  add('Cross-multiply', `${fmtR(v[pair[2]])} · x = ${fmtR(v[pair[0]])} · ${fmtR(v[pair[1]])} = ${fmtR(prod)}`, 'Top times the opposite bottom, both ways.', 'cross');
  add('Divide', `x = {${plain(fmtR(prod))}/${plain(fmtR(v[pair[2]]))}} ${x.d > 1000n ? eqn(x.toNumber()) : `= ${fmtR(x)}`}`, undefined, 'x');
  const answer = `x = ${neatR(x)}`;
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((k) => v[k].toNumber());
  const pos = [a, b, c, d].every((q) => q > 0);
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `Proportion ${plain(eq)}`,
    caption: x.isInteger() ? undefined : `As a decimal, ${np(x.toNumber())}.`,
    figure: pos && a !== c ? (() => { const f = (q: number) => np(Number(q.toPrecision(4))); const [[p, q], [r, s]] = a < c ? [[a, b], [c, d]] : [[c, d], [a, b]]; return <Double names={['top', 'bottom']} top={[f(p), f(r)]} bottom={[f(q), f(s)]} at={[p, r]} end={r * 1.05} />; })() : undefined,
    quantities: [{ key: 'x', label: 'x', symbol: 'x', value: x.toNumber() }],
    asks: [
      askNum({ id: 'cross', teach: 'Two equal fractions: multiply each top by the **other** bottom, and the two products match.', prompt: 'What do the two known numbers across from each other multiply to?', context: eq, answer: prod.toNumber(), why: `${np(v[pair[0]].toNumber())} × ${np(v[pair[1]].toNumber())}.`, after: `${fmtR(v[pair[2]])}x = ${fmtR(prod)}` }),
      askNum({ id: 'x', teach: 'Divide by the number that’s with x.', prompt: 'What’s x?', answer: x.toNumber(), places: 1, why: `${np(prod.toNumber())} ÷ ${np(v[pair[2]].toNumber())}.`, after: answer }),
    ],
    guide: { goal: 'Find the missing number.', idea: 'A **proportion** says two ratios are the same: recipes, maps, scale drawings, currency. Keep the same thing on top on both sides.', plan: ['Write both ratios the same way up.', 'Cross-multiply.', 'Divide.'], watch: ['If the first has cups over people, the second needs cups over people too.'], check: 'Divide top by bottom on each side: you should get the same number.' },
  };
}

// ─── Unit rates ────────────────────────────────────────────────────────

function rates(i: Inputs): KitOk {
  const read = (p: string, q: string): [Rational, Rational] => { const [a, b] = [num2(i, p, 'the price'), num2(i, q, 'the amount')]; if (a.toNumber() <= 0) fail('The price has to be more than 0.', p); if (b.toNumber() <= 0) fail('The amount has to be more than 0.', q); return [a, b]; };
  const [p1, a1] = read('p1', 'a1');
  const two = has(i, 'p2') || has(i, 'a2');
  const second = two ? read('p2', 'a2') : null;
  const u1 = p1.div(a1);
  const { steps, add } = stepList();
  add(two ? 'First: price for one' : 'Divide the total by how many', `{${plain(fmtR(p1))}/${plain(fmtR(a1))}} ${eqn(u1.toNumber())}`, 'That’s the unit rate: how much for a single one.', 'u1');
  const asks: KitOk['asks'] = [askNum({ id: 'u1', teach: 'A **unit rate** is “per one”. Divide the total by how many there are.', prompt: two ? 'How much is one, in the first deal?' : 'How much for one?', answer: u1.toNumber(), places: 3, slip: [[a1.div(p1).toNumber(), 'That’s how many you get for 1. Divide the other way.']], why: `${np(p1.toNumber())} ÷ ${np(a1.toNumber())}.`, after: `${eqn(u1.toNumber()).slice(2)} "each"` })];
  let answer = `${n(u1.toNumber())} "per one"`;
  let caption: string | undefined;
  let u2: Rational | null = null;
  if (second) {
    u2 = second[0].div(second[1]);
    add('Second: price for one', `{${plain(fmtR(second[0]))}/${plain(fmtR(second[1]))}} ${eqn(u2.toNumber())}`, undefined, 'u2');
    asks.push(askNum({ id: 'u2', teach: 'Same for the other one.', prompt: 'And in the second deal?', answer: u2.toNumber(), places: 3, why: `${np(second[0].toNumber())} ÷ ${np(second[1].toNumber())}.`, after: `${eqn(u2.toNumber()).slice(2)} "each"` }));
    const cmp = u1.sub(u2).sign();
    const word = cmp === 0 ? 'They’re the same' : cmp < 0 ? 'The first is the better buy' : 'The second is the better buy';
    add('Compare', cmp === 0 ? `${n(u1.toNumber())} = ${n(u2.toNumber())}` : `${n(Math.min(u1.toNumber(), u2.toNumber()))} < ${n(Math.max(u1.toNumber(), u2.toNumber()))}`, `${word}.`, 'best');
    asks.push(askPick({ id: 'best', teach: 'Now it’s fair: both are the price of one.', prompt: 'Which is the better buy?', options: [word, ...['The first is the better buy', 'The second is the better buy', 'They’re the same'].filter((o) => o !== word)], why: 'Less per one.', after: `"${word}"` }));
    answer = `"${word}"`;
    caption = cmp === 0 ? undefined : `${np(Number(Math.abs(1 - Math.min(u1.toNumber(), u2.toNumber()) / Math.max(u1.toNumber(), u2.toNumber())).toPrecision(3)) * 100).replace(/(\.\d)\d+/, '$1')}% cheaper for each one.`;
  }
  return {
    ok: true, answer, answerPlain: answer.replace(/"/g, ''), answerSize: 'lg', steps, label: two ? 'Which is the better buy?' : `Unit rate: ${np(p1.toNumber())} for ${np(a1.toNumber())}`, caption,
    details: second && u2 ? [{ label: 'First, each', value: n(u1.toNumber()) }, { label: 'Second, each', value: n(u2.toNumber()) }] : [{ label: 'For 10', value: n(u1.toNumber() * 10) }],
    quantities: [{ key: 'u1', label: 'Unit rate', symbol: 'r', value: u1.toNumber() }, ...(u2 ? [{ key: 'u2', label: 'Second unit rate', symbol: 's', value: u2.toNumber() }] : [])],
    asks,
    guide: { goal: two ? 'Find the better buy.' : 'Find the amount for one.', idea: 'Different sizes can’t be compared straight off. Bring both down to **one** and the smaller price wins.', plan: ['Divide the price by the amount.', ...(two ? ['Do it for both.', 'Compare.'] : [])], watch: ['Use the same unit for both amounts.'], check: 'Multiply back: price for one × how many = the total.' },
  };
}

const b = (key: string, label: string, placeholder = 'or empty', suffix?: string): KitField => ({ kind: 'num', key, label, placeholder, suffix });
const opt = (key: string, label: string): KitField => ({ kind: 'num', key, label, placeholder: '', suffix: '%', optional: true });
const kit: KitDef = {
  modes: [
    { id: 'of', label: 'Percent of', title: 'Part, percent and whole', fields: [b('pct', 'Percent', 'or empty', '%'), b('whole', 'Of (the whole)'), b('part', 'Is (the part)')], live: (i, set) => <Stack><LivePercent i={i} set={set} /></Stack>, solve: percentOf, examples: [{ pct: '35', whole: '80' }, { part: '18', whole: '24' }, { part: '45', pct: '60' }], make: (r): Inputs => { const p = int(r, 1, 19) * 5; const w = int(r, 2, 40) * 5; const t = String((p * w) / 100); return pick(r, [{ pct: String(p), whole: String(w) }, { part: t, whole: String(w) }, { part: t, pct: String(p) }] as Inputs[]); } },
    { id: 'chg', label: 'Change', title: 'Percent increase and decrease', fields: [b('old', 'Old amount'), b('new', 'New amount'), b('chg', 'Change (− for a drop)', 'or empty', '%')], solve: change, examples: [{ old: '80', new: '92' }, { old: '250', chg: '−30' }, { new: '69', chg: '15' }], make: (r): Inputs => { const o = int(r, 2, 30) * 10; const c = pick(r, [-60, -50, -40, -30, -25, -20, -10, 10, 20, 25, 30, 40, 50, 75, 100]); const w = String((o * (100 + c)) / 100); return pick(r, [{ old: String(o), new: w }, { old: String(o), chg: String(c) }, { new: w, chg: String(c) }] as Inputs[]); } },
    { id: 'price', label: 'Prices', title: 'Discount, tax, tip and markup', fields: [b('price', 'Price', '59.99', '$'), opt('off', 'Discount'), opt('tax', 'Tax'), opt('tip', 'Tip'), opt('up', 'Markup')], solve: price, examples: [{ price: '60', off: '25', tax: '8' }, { price: '42.50', tax: '7', tip: '18' }, { price: '30', up: '60', off: '20' }], make: (r) => ({ price: String(int(r, 4, 60) * 2.5), off: String(int(r, 1, 10) * 5), tax: String(int(r, 4, 10)) }) },
    { id: 'prop', label: 'Proportions', title: 'a/b = c/d', fields: [b('a', 'a'), b('c', 'c'), b('b', 'b (under a)'), b('d', 'd (under c)')], solve: proportion, examples: [{ a: '3', b: '4', d: '20' }, { a: '2.5', b: '6', c: '10' }, { b: '9', c: '14', d: '21' }], make: (r): Inputs => { const [x, y, k] = [int(r, 2, 12), int(r, 2, 12), int(r, 2, 9)]; const all: Inputs = { a: String(x), b: String(y), c: String(x * k), d: String(y * k) }; delete all[pick(r, ['a', 'b', 'c', 'd'])]; return all; } },
    { id: 'rate', label: 'Unit rates', title: 'Price for one, and the better buy', fields: [b('p1', 'Price', '4.80'), b('a1', 'For how many', '12'), { ...b('p2', 'Another price', '6.30'), optional: true } as KitField, { ...b('a2', 'For how many', '18'), optional: true } as KitField], solve: rates, examples: [{ p1: '4.80', a1: '12', p2: '6.30', a2: '18' }, { p1: '150', a1: '2.5' }], make: (r) => ({ p1: (int(r, 20, 90) / 10).toFixed(2), a1: String(int(r, 4, 16)), p2: (int(r, 60, 180) / 10).toFixed(2), a2: String(int(r, 17, 40)) }) },
  ],
  khan: [khan('unit', 'Rates and percentages', 'https://www.khanacademy.org/math/cc-sixth-grade-math/x0267d782:cc-6th-rates-and-percentages')],
};
export default kit;
