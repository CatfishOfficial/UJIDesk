import type { Markup } from '../../math/markup';
import { dimEq, dimPow, parseUnit, UnitError, type Unit } from '../../math/formula/units';
import { askNum, askPick, choiceOf, eqn, fail, has, int, khan, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { MathView } from '../../components/ui/MathView';
import { Chips } from '../toys';
import { linkUnit } from '../../links/units';
import { plain } from '../math/geo';

/** Units, significant figures and scientific notation. */

type Choice = Extract<KitField, { kind: 'choice' }>;

// ─── Convert ───────────────────────────────────────────────────────────

interface Piece { name: string; p: number; u: Unit }
const unit = (raw: string, key: string): Unit => { try { return parseUnit(raw); } catch (e) { return fail(e instanceof UnitError ? e.message : `I can’t read the unit “${raw}”.`, key); } };
/** "km/h" → km¹, h⁻¹. Null when it's more tangled than that. */
function piecesOf(raw: string): Piece[] | null {
  const s = raw.replace(/[²³]/g, (c) => (c === '²' ? '^2' : '^3')).replace(/[·*×]/g, ' ').replace(/\s*\/\s*/g, '/').trim();
  if (/[()]/.test(s)) return null;
  const out: Piece[] = [];
  let sign = 1;
  for (const t of s.split(/(?=\/)|\s+/)) {
    const m = /^(\/?)([^\d^/\s]+)(?:\^?(-?\d))?$/.exec(t);
    if (!m) return null;
    if (m[1]) sign = -1;
    try { out.push({ name: m[2], p: sign * Number(m[3] ?? 1), u: parseUnit(m[2]) }); } catch { return null; }
  }
  return out;
}
const um = (raw: string) => `"${raw.replace(/\^2/g, '²').replace(/\^3/g, '³').replace(/\s+/g, '·')}"`;
/** 1 mi = 1609.344 m, whichever way round has the friendlier number. */
function link(a: Piece, b: Piece): { top: string; bottom: string; k: number } {
  const r = a.u.factor / b.u.factor;
  return r >= 1 || Math.abs(1 / r - Math.round(1 / r)) > 1e-9 * (1 / r) ? { top: `${n(r, 7)} "${b.name}"`, bottom: `1 "${a.name}"`, k: r } : { top: `1 "${b.name}"`, bottom: `${n(1 / r, 7)} "${a.name}"`, k: r };
}
const TARGETS = ['m', 'cm', 'mm', 'km', 'in', 'ft', 'yd', 'mi', 'kg', 'g', 'mg', 'lb', 'oz', 's', 'min', 'h', 'day', 'week', 'yr', 'm/s', 'km/h', 'mph', 'ft/s', 'm^2', 'cm^2', 'ft^2', 'm^3', 'L', 'mL', 'cm^3', 'gal', 'qt', 'pint', 'cup', 'kg/m^3', 'g/cm^3', 'J', 'kJ', 'cal', 'kcal', 'eV', 'kWh', 'Pa', 'kPa', 'atm', 'mmHg', 'W', 'kW', 'hp', 'K', '°C', '°F', 'N', 'lbf'];
function convert(i: Inputs): KitOk {
  const v = num(i, 'v', 'the amount');
  const [a, b] = [text(i, 'from', 'What unit is it in? Like km/h.'), text(i, 'to', 'What unit do you want? Like m/s.')];
  const [A, B] = [unit(a, 'from'), unit(b, 'to')];
  if (!dimEq(A.dim, B.dim)) fail(`${A.label} and ${B.label} measure different things, so one can’t turn into the other.`, 'to');
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const out = (v * A.factor + (A.offset ?? 0) - (B.offset ?? 0)) / B.factor;
  let chain: Markup[] = [];
  if (A.offset !== undefined || B.offset !== undefined) {
    const [x, y] = [A.label, B.label];
    const rule = `${x}>${y}`;
    const F: Record<string, [Markup, string]> = { '°C>°F': [`{9/5} · ${np(v) === n(v) ? n(v) : `(${n(v)})`} + 32`, 'A Celsius degree is 9/5 of a Fahrenheit one, and water freezes at 32 °F.'], '°F>°C': [`{5/9}(${n(v)} - 32)`, 'Take off the 32 first, then multiply by 5/9.'], '°C>K': [`${n(v)} + 273.15`, 'Same size of degree, just a different zero.'], 'K>°C': [`${n(v)} - 273.15`, 'Same size of degree, just a different zero.'], '°F>K': [`{5/9}(${n(v)} - 32) + 273.15`, 'To Celsius first, then to kelvin.'], 'K>°F': [`{9/5}(${n(v)} - 273.15) + 32`, 'To Celsius first, then to Fahrenheit.'] };
    if ((A.label === 'K' ? v : v * A.factor + A.offset!) < -1e-9) fail('That’s colder than absolute zero, which is as cold as anything can get.', 'v');
    const [m, why] = F[rule] ?? [`${n(v)}`, 'Same unit.'];
    add('Temperatures need a shift as well as a scale', `${m} ${eqn(out)}`, why, 'f');
    asks.push(askNum({ id: 'f', teach: 'Temperature scales start from different zeros, so you add or subtract as well as multiply.', prompt: `What’s ${np(v)} ${x} in ${y}?`, context: m, answer: out, places: 1, why, after: `${n(out)} "${y}"` }));
    chain = [`${n(v)} "${x}"`, `${n(out)} "${y}"`];
  } else {
    const [ps, qs] = [piecesOf(a), piecesOf(b)];
    const left = qs ? [...qs] : [];
    const pairs = ps?.map((p) => { const j = left.findIndex((q) => dimEq(dimPow(p.u.dim, p.p), dimPow(q.u.dim, q.p))); return j < 0 ? null : { p, q: left.splice(j, 1)[0] }; });
    let line: Markup = `${n(v)} ${um(a)}`;
    if (pairs && pairs.every(Boolean) && !left.length) {
      const facts: string[] = [];
      for (const { p, q } of pairs as { p: Piece; q: Piece }[]) {
        if (p.name === q.name && p.p === q.p) continue;
        if (Math.abs(p.p) !== Math.abs(q.p)) { const r = p.u.factor ** p.p / q.u.factor ** q.p; line += ` · {${n(r, 7)} ${um(`${q.name}${Math.abs(q.p) > 1 ? `^${Math.abs(q.p)}` : ''}`)}/1 ${um(`${p.name}${Math.abs(p.p) > 1 ? `^${Math.abs(p.p)}` : ''}`)}}`; facts.push(`1 ${p.name} = ${np(r)} ${q.name}${Math.abs(q.p) > 1 ? (Math.abs(q.p) === 3 ? '³' : '²') : ''}`); continue; }
        const f = link(p, q);
        const [top, bottom] = p.p > 0 ? [f.top, f.bottom] : [f.bottom, f.top];
        for (let j = 0; j < Math.abs(p.p); j++) line += ` · {${top}/${bottom}}`;
        facts.push(plain(`${f.bottom} = ${f.top}`));
      }
      add('What you need to know', facts.length ? facts.map((f) => `"${f}"`).join(',   ') : '"the same unit"', 'Each of these can be written as a fraction that equals 1.', 'fact');
      add('Multiply by those fractions so the old units cancel', `${line} ${eqn(out)} ${um(b)}`, 'Put the unit you’re getting rid of on the opposite floor.', 'out');
      const p0 = (pairs as { p: Piece; q: Piece }[]).find(({ p, q }) => p.name !== q.name);
      if (p0 && Math.abs(p0.p.p) === Math.abs(p0.q.p)) { const f = link(p0.p, p0.q); const [good, bad] = p0.p.p > 0 ? [`${plain(f.top)} over ${plain(f.bottom)}`, `${plain(f.bottom)} over ${plain(f.top)}`] : [`${plain(f.bottom)} over ${plain(f.top)}`, `${plain(f.top)} over ${plain(f.bottom)}`]; asks.push(askPick({ id: 'fact', teach: 'A **conversion factor** is a fraction equal to 1, like 60 s over 1 min. Multiplying by it changes the unit but not the amount.', prompt: `To get rid of ${p0.p.name}, which fraction do you multiply by?`, context: `${n(v)} ${um(a)}`, options: [good, bad], why: `${p0.p.name} has to end up on the opposite floor, so it cancels.`, after: line })); }
      chain = [`${n(v)} ${um(a)}`, ...facts.map((f) => `"${f}"`), `${n(out)} ${um(b)}`];
    } else {
      const r = A.factor / B.factor;
      add(`How big is one ${A.label} in ${B.label}?`, `1 ${um(a)} ${eqn(r)} ${um(b)}`, undefined, 'out');
      add('Multiply', `${n(v)} · ${n(r)} ${eqn(out)} ${um(b)}`, undefined, 'out');
      chain = [`${n(v)} ${um(a)}`, `"× ${np(r)}"`, `${n(out)} ${um(b)}`];
    }
    asks.push(askNum({ id: 'out', teach: 'Multiply by everything on top, divide by everything underneath.', prompt: `So how many ${B.label} is it?`, context: line, answer: out, slip: [[v * v / (out || 1), 'Upside down: check which unit cancels.']], why: `${np(v)} ${A.label} is ${np(out)} ${B.label}.`, after: `${n(out)} ${um(b)}` }));
  }
  const answer = `${n(out)} ${um(b)}`;
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `${np(v)} ${A.label} to ${B.label}`,
    figure: <div className="sci-chain" role="img" aria-label="The chain of conversions">{chain.map((c, j) => <span key={j}><MathView m={c} /></span>)}</div>,
    quantities: [{ key: 'out', label: 'Converted', symbol: 'x', value: out, ...(linkUnit(B.label) ? { unit: B.label } : {}) }], asks,
    guide: { goal: `Turn ${A.label} into ${B.label}.`, idea: 'Multiplying by 1 never changes anything, and **60 s over 1 min** is just a fancy 1. Choose the version that makes the unit you don’t want cancel.', plan: ['Write what you have, with its unit.', 'Multiply by fractions that equal 1.', 'Cancel units until only the one you want is left.'], watch: ['Squared units need the factor **twice**: 1 m² is 10,000 cm², not 100.'], check: 'Is it bigger or smaller the way you’d expect? Smaller units mean a bigger number.' },
  };
}
function Suggest({ i, set }: { i: Inputs; set: (p: Inputs) => void }) {
  if (!has(i, 'from')) return null;
  let from: Unit;
  try { from = parseUnit(i.from); } catch { return null; }
  const opts = TARGETS.filter((t) => { const u = parseUnit(t); return dimEq(u.dim, from.dim) && u.label !== from.label; }).slice(0, 7);
  return opts.length ? <Chips label="Into" value={opts.find((o) => o === i.to) ?? ''} options={opts.map((o) => ({ id: o, label: parseUnit(o).label }))} onChange={(to) => set({ to })} /> : null;
}

// ─── Significant figures ───────────────────────────────────────────────

interface Num { raw: string; v: number; digits: { c: string; sig: boolean }[]; count: number; /** Trailing zeros with no point: 1500. */ vague: number; exp: number | null; places: number }
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export function readNum(src: string, key: string): Num {
  const s = src.trim().replace(/[−–]/g, '-').replace(/(\d),(?=\d{3})/g, '$1').replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (m) => `^${[...m].map((c) => (c === '⁻' ? '-' : String(SUP.indexOf(c)))).join('')}`);
  const m = /^(-?)(\d*\.?\d*)(?:\s*(?:[x×*·]\s*10\s*\^?\s*\(?(-?\d+)\)?|e([-+]?\d+)))?$/i.exec(s);
  if (!m || !/\d/.test(m[2])) return fail('Type one number, like 0.00450 or 3.20 × 10^5.', key);
  const exp = m[3] ?? m[4];
  if (Math.abs(Number(exp ?? 0)) > 75 || m[2].length > 40) return fail('That number is too big or too small for UJI to work with.', key);
  const chars = [...m[2]];
  const point = chars.includes('.');
  const first = chars.findIndex((c) => /[1-9]/.test(c));
  const lastNZ = chars.reduce((a, c, j) => (/[1-9]/.test(c) ? j : a), -1);
  const digits = chars.map((c, j) => ({ c, sig: c !== '.' && first >= 0 && j >= first && (j <= lastNZ || point) }));
  const vague = point || first < 0 ? 0 : chars.length - 1 - lastNZ;
  return { raw: `${m[1] ? '−' : ''}${m[2]}`, v: Number(`${m[1]}${m[2]}e${exp ?? 0}`), digits, count: Math.max(1, digits.filter((d) => d.sig).length), vague, exp: exp !== undefined ? Number(exp) : null, places: point ? chars.length - 1 - chars.indexOf('.') : 0 };
}
/** v to k significant figures, zeros and all: 1500 to 3 is 1.50 × 10³. */
export function toSig(v: number, k: number): Markup {
  if (v === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(Number(v.toPrecision(k)))));
  if (e < -4 || e >= 6 || (e >= k && k > 0)) { const [m, x] = v.toExponential(k - 1).split('e'); return e >= k && e < 6 && /[1-9]$/.test(m.replace('.', '')) ? String(Number(v.toPrecision(k))) : `${m} × 10^{${Number(x)}}`; }
  const s = Number(v.toPrecision(k)).toFixed(Math.max(0, k - 1 - e));
  return e === k - 1 && /0$/.test(s) && k > 1 ? `${s}.`.replace(/\.$/, '"."') : s;
}
const sciM = (v: number, k: number): Markup => { const [m, e] = v.toExponential(Math.max(0, k - 1)).split('e'); return `${m} × 10^{${Number(e)}}`; };
function Digits({ x }: { x: Num }) {
  return <div className="sci-digits" role="img" aria-label={`${x.raw}: ${x.count} significant figures`}>{x.digits.map((d, j) => <span key={j} className={d.c === '.' ? 'is-point' : d.sig ? 'is-sig' : ''}>{d.c}</span>)}</div>;
}
const ruleOf = (x: Num): string => {
  const lead = x.digits.some((d, j) => d.c === '0' && !d.sig && x.digits.slice(j).some((q) => q.sig));
  const tail = x.places > 0 && /0$/.test(x.raw);
  return [lead ? 'Zeros in front only hold the place, so they don’t count.' : '', tail ? 'Zeros at the end after a decimal point do count: someone measured them.' : '', x.vague ? 'Zeros at the end with no decimal point are unclear, so they’re not counted.' : ''].filter(Boolean).join(' ') || 'Every digit that isn’t a placeholder counts.';
};
function sigs(i: Inputs): KitOk {
  const x = readNum(text(i, 'x', 'Type a number, like 0.00450.'), 'x');
  if (x.v === 0) fail('0 on its own doesn’t have a clear number of significant figures. Try another.', 'x');
  const k = has(i, 'k') ? num(i, 'k', 'how many figures', { int: true, min: 1, max: 12 }) : null;
  const { steps, add } = stepList();
  add('Start at the first digit that isn’t 0', `"${x.digits.filter((d) => d.sig || d.c === '.').map((d) => d.c).join('').replace(/^\./, '')}"`, ruleOf(x), 'count');
  add('Count', `${x.count} "significant figure${x.count === 1 ? '' : 's'}"`, x.vague ? `If the ${x.vague > 1 ? 'zeros were' : 'zero was'} really measured, write ${plain(sciM(x.v, x.count + x.vague))} to show ${x.count + x.vague}.` : undefined, 'count');
  let answer: Markup = `${x.count} "significant figure${x.count === 1 ? '' : 's'}"`;
  if (k) {
    const s = x.v.toExponential(14).replace(/[-.]|e.*$/g, '');
    const next = Number(s[k]);
    add(`Look at the digit after the first ${k === 1 ? 'one' : k}`, `"${s.slice(0, k)}"  "|"  "${s[k]}…"`, next >= 5 ? '5 or more: round up.' : 'Less than 5: round down.', 'round');
    answer = toSig(x.v, k);
    add(`Rounded to ${k}`, answer, /×/.test(answer) ? 'Written this way so the zeros that count are clear.' : undefined, 'round');
  }
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/"/g, ''), steps, label: k ? `${x.raw} to ${k} significant figure${k === 1 ? '' : 's'}` : `Significant figures in ${x.raw}`, caption: ruleOf(x),
    details: [...(k ? [{ label: 'It started with', value: `${x.count} "figure${x.count === 1 ? '' : 's'}"` }] : []), { label: 'Scientific notation', value: sciM(x.v, k ?? x.count) }],
    figure: <Digits x={x} />, quantities: [{ key: 'n', label: 'Significant figures', symbol: 'n', value: x.count }],
    asks: [
      askNum({ id: 'count', teach: 'Significant figures are the digits that were really **measured**. Skip zeros in front. Count zeros between digits, and zeros at the end after a decimal point.', prompt: `How many significant figures does ${x.raw} have?`, answer: x.count, why: ruleOf(x), after: `${x.count} "figures"` }),
      ...(k ? [askPick({ id: 'round', teach: `Keep ${k} figure${k === 1 ? '' : 's'}, and let the next digit decide whether to round up.`, prompt: `What’s ${x.raw} to ${k} figure${k === 1 ? '' : 's'}?`, options: [plain(answer), plain(toSig(x.v * (1 + 1.01 * 10 ** -(k - 1)), k)), plain(toSig(x.v, k + 1))].filter((o, j, a) => a.indexOf(o) === j), why: 'Round once, at the end.', after: answer })] : []),
    ],
    guide: { goal: k ? `Round to ${k} significant figure${k === 1 ? '' : 's'}.` : 'Count the digits that mean something.', idea: 'A ruler marked in millimeters can’t tell you 12.3456 cm. **Significant figures** say how carefully something was measured, so nobody trusts digits that were never there.', plan: ['Skip the zeros in front.', 'Count everything from there on.', 'Zeros at the end only count after a decimal point.'], watch: ['0.0045 has 2, but 0.00450 has 3.', '1500 is unclear. 1.50 × 10³ isn’t.'], check: 'Write it in scientific notation: every digit you see there is significant.' },
  };
}

const OP: Choice = { kind: 'choice', key: 'c_op', label: '', options: [{ id: '*', label: '×' }, { id: '/', label: '÷' }, { id: '+', label: '+' }, { id: '-', label: '−' }] };
function calc(i: Inputs): KitOk {
  const op = choiceOf(OP, i);
  const [a, b] = [readNum(text(i, 'a', 'Type the first number.'), 'a'), readNum(text(i, 'b', 'Type the second number.'), 'b')];
  if (op === '/' && b.v === 0) fail('Can’t divide by 0.', 'b');
  const v = op === '*' ? a.v * b.v : op === '/' ? a.v / b.v : op === '+' ? a.v + b.v : a.v - b.v;
  const mult = op === '*' || op === '/';
  const { steps, add } = stepList();
  const sign = { '*': '·', '/': '÷', '+': '+', '-': '-' }[op] ?? '·';
  add('Work it out in full first', `${a.raw.replace('−', '-')}${a.exp !== null ? ` × 10^{${a.exp}}` : ''} ${sign} ${b.raw.replace('−', '-')}${b.exp !== null ? ` × 10^{${b.exp}}` : ''} = ${n(v, 9)}`, 'Round only at the end.', 'v');
  // The last place each number is sure of: 12.3 → −1, 1500 → 2.
  const last = (x: Num) => (x.exp ?? 0) - x.places + x.vague;
  let answer: Markup;
  let k = Math.min(a.count, b.count);
  if (mult) {
    add('Multiplying or dividing: the fewest significant figures wins', `"${a.raw} has ${a.count}, ${b.raw} has ${b.count}"  →  ${k}`, undefined, 'rule');
    answer = toSig(v, k);
  } else {
    const p = Math.max(last(a), last(b));
    const name = (q: number) => (q === 0 ? 'the ones' : q < 0 ? `${-q} decimal place${q === -1 ? '' : 's'}` : ['', 'the tens', 'the hundreds', 'the thousands'][q] ?? `10${[...String(q)].map((c) => SUP[Number(c)]).join('')}`);
    add('Adding or subtracting: the fewest decimal places wins', `"${a.raw} goes to ${name(last(a))}, ${b.raw} goes to ${name(last(b))}"`, 'It’s about columns, not how many digits.', 'rule');
    const r = Math.round(v / 10 ** p) * 10 ** p;
    k = r === 0 ? 1 : Math.max(1, Math.floor(Math.log10(Math.abs(r)) + 1e-12) - p + 1);
    answer = r === 0 ? '0' : toSig(r, k);
  }
  add('Round to that', answer, undefined, 'round');
  const other = mult ? Math.max(a.count, b.count) : k + 1;
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/"/g, ''), steps, label: `${a.raw} ${plain(sign)} ${b.raw}, with significant figures`,
    details: [{ label: 'On the calculator', value: n(v, 9) }], quantities: [{ key: 'v', label: 'Answer', symbol: 'x', value: v }],
    asks: [
      askPick({ id: 'rule', teach: mult ? 'When you multiply or divide, the answer gets as many **significant figures** as the number with the fewest.' : 'When you add or subtract, line up the columns. The answer stops at the **last column both numbers reach**.', prompt: 'What decides how to round this one?', options: mult ? ['The fewest significant figures', 'The fewest decimal places', 'Always 3 figures'] : ['The fewest decimal places', 'The fewest significant figures', 'Always 3 figures'], why: 'An answer can’t be more exact than what went into it.', after: mult ? `"keep " ${k}` : '"match the decimal places"' }),
      askPick({ id: 'round', teach: 'Do the sum in full, then round once.', prompt: `The calculator says ${np(Number(v.toPrecision(8)))}. What do you write?`, options: [plain(answer), plain(toSig(v, Math.max(other, k + 1))), plain(n(v, 9))].filter((o, j, z) => z.indexOf(o) === j), why: mult ? `${k} significant figure${k === 1 ? '' : 's'}.` : 'Rounded to the last column both reach.', after: answer }),
    ],
    guide: { goal: 'Give the answer with the right number of digits.', idea: 'A chain is as strong as its weakest link. The **least careful** measurement limits the answer, and the rest of the calculator’s digits are made up.', plan: ['Calculate in full.', mult ? 'Count the figures in each number.' : 'See which column each number stops at.', 'Round to match the worse one.'], watch: ['× and ÷ count **figures**. + and − count **decimal places**.', 'Exact numbers (12 eggs) don’t limit anything.'], check: 'You shouldn’t have more figures than your roughest number.' },
  };
}

function scientific(i: Inputs): KitOk {
  const x = readNum(text(i, 's', 'Type a number, like 0.000042 or 4.2 × 10^-5.'), 's');
  if (x.v === 0) fail('0 is just 0.', 's');
  const back = x.exp !== null;
  const { steps, add } = stepList();
  const k = x.count;
  const [m, e] = x.v.toExponential(Math.max(0, k - 1)).split('e');
  const E = Number(e);
  // Written from the digits, so 6.02 × 10²³ is 602 and zeros, not whatever a computer keeps.
  const full = Math.abs(E) <= 40 ? (E >= k - 1 ? m.replace(/[-.]/g, '').padEnd(E + 1, '0').replace(/\B(?=(\d{3})+$)/g, ',') : Math.abs(x.v).toFixed(Math.max(0, k - 1 - E))) : null;
  if (back && !full) fail('That’s too many zeros to write out. Try a power up to 40.', 's');
  const plainNum = `${x.v < 0 ? '-' : ''}${full}`;
  const move = `${Math.abs(E)} place${Math.abs(E) === 1 ? '' : 's'}`;
  if (back) add(E === 0 ? '10⁰ is 1' : `Move the point ${move} ${E > 0 ? 'right' : 'left'}`, `"${plainNum.replace('-', '−')}"`, E > 0 ? 'A positive power makes it big.' : E < 0 ? 'A negative power makes it small.' : undefined, 'e');
  else { add('Put the point after the first digit that isn’t 0', m, 'That number has to be from 1 up to 10.', 'm'); add(`Count how far the point moved: ${move}`, `10^{${E}}`, E > 0 ? 'The number was big, so the power is positive.' : E < 0 ? 'The number was small, so the power is negative.' : 'It didn’t move.', 'e'); }
  const sm = `${m} × 10^{${E}}`;
  const answer = back ? `"${plainNum.replace('-', '−')}"` : sm;
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/"/g, ''), answerSize: answer.length > 18 ? 'lg' : 'xl', steps, label: back ? `${plain(sm)} written out` : `${x.raw} in scientific notation`,
    details: [...(back && (x.raw.replace('−', '').split('.')[0].length !== 1 || Math.abs(Number(x.raw.replace('−', '-'))) < 1) ? [{ label: 'Tidied', value: sm }] : []), { label: 'Significant figures', value: String(k) }, { label: 'On a calculator', value: `"${m.replace('-', '−')}E${E < 0 ? '−' : ''}${Math.abs(E)}"` }],
    quantities: [{ key: 'v', label: 'Number', symbol: 'x', value: x.v }],
    asks: [
      ...(back ? [] : [askNum({ id: 'm', teach: 'Scientific notation is **a number from 1 up to 10**, times a power of 10.', prompt: 'What’s the first part?', answer: Number(m), why: 'The point goes after the first digit that isn’t 0.', after: `${m} × 10^{"?"}` })]),
      askNum({ id: 'e', teach: back ? 'The power says how far to move the point: right for positive, left for negative.' : 'Count the places the point moved. Big numbers get a positive power, small ones a negative power.', prompt: back ? `How many places does the point move?` : 'What’s the power of 10?', answer: back ? Math.abs(E) : E, slip: back ? undefined : [[-E, 'Right size, wrong sign. Is the number big or small?']], why: `${move[0].toUpperCase()}${move.slice(1)}, ${E >= 0 ? 'to the right for a big number' : 'to the left for a small one'}.`, after: back ? answer : sm }),
    ],
    guide: { goal: back ? 'Write it out in full.' : 'Write it as a number times a power of 10.', idea: 'Nobody wants to count the zeros in 0.00000000016. Scientific notation keeps the digits that matter and lets **10 to a power** carry the zeros.', plan: back ? ['Look at the power.', 'Move the point that many places.', 'Fill the gaps with zeros.'] : ['Point after the first real digit.', 'Count the places it moved.', 'Big: positive. Small: negative.'], watch: ['12 × 10³ isn’t finished: the first part has to be under 10.'], check: 'Type it into a calculator with the EE or EXP key.' },
  };
}

const CONV: [string, string, string][] = [['60', 'mi/h', 'm/s'], ['5.5', 'ft', 'cm'], ['2.5', 'h', 's'], ['72', 'km/h', 'm/s'], ['1.2', 'g/cm^3', 'kg/m^3'], ['350', 'cm^2', 'm^2'], ['0.75', 'L', 'cm^3'], ['25', '°C', '°F'], ['98.6', '°F', '°C'], ['2', 'atm', 'kPa'], ['150', 'lb', 'kg'], ['3', 'day', 'min'], ['400', 'nm', 'm'], ['500', 'kcal', 'kJ']];
const kit: KitDef = {
  asTyped: true,
  modes: [
    { id: 'conv', label: 'Convert', title: 'Change units, with the working', fields: [{ kind: 'num', key: 'v', label: 'Amount', placeholder: '60' }, { kind: 'num', key: 'from', label: 'From', placeholder: 'mi/h' }, { kind: 'num', key: 'to', label: 'To', placeholder: 'm/s' }], live: (i, set) => <Suggest i={i} set={set} />, solve: convert, examples: CONV.slice(0, 5).map(([v, from, to]) => ({ v, from, to })).concat([{ v: '25', from: '°C', to: '°F' }]), make: (r): Inputs => { const [v, from, to] = pick(r, CONV); return { v: String(Number((Number(v) * (0.6 + r())).toPrecision(2))), from, to }; } },
    { id: 'sig', label: 'Sig figs', title: 'Count or round to significant figures', fields: [{ kind: 'expr', key: 'x', label: 'Number', placeholder: '0.00450' }, { kind: 'num', key: 'k', label: 'Round to', placeholder: '2', optional: true }], solve: sigs, examples: [{ x: '0.00450' }, { x: '1500' }, { x: '12.3456', k: '3' }, { x: '0.0699', k: '2' }], make: (r, cur): Inputs => { const v = (int(r, 100, 99999) / 10 ** int(r, 0, 7)); const s = r() < 0.4 ? `${v}0` : String(v); return { x: /e/.test(s) ? '0.00307' : s, ...(has(cur, 'k') ? { k: String(int(r, 1, 3)) } : {}) }; } },
    { id: 'calc', label: 'Calculate', title: 'Rounding an answer the right way', fields: [{ kind: 'expr', key: 'a', label: 'First', placeholder: '4.56' }, OP, { kind: 'expr', key: 'b', label: 'Second', placeholder: '1.4' }], solve: calc, examples: [{ c_op: '*', a: '4.56', b: '1.4' }, { c_op: '+', a: '12.11', b: '18.0' }, { c_op: '/', a: '0.0450', b: '3.00' }, { c_op: '-', a: '105.4', b: '98.62' }], make: (r, cur): Inputs => ({ c_op: cur.c_op || '*', a: (int(r, 11, 999) / 10 ** int(r, 0, 2)).toFixed(int(r, 1, 3)), b: (int(r, 11, 99) / 10 ** int(r, 0, 1)).toFixed(int(r, 1, 2)) }) },
    { id: 'sci', label: 'Scientific', title: 'Scientific notation, both ways', fields: [{ kind: 'expr', key: 's', label: 'Number', placeholder: '0.000042', hint: 'Or 4.2 × 10^−5 to write it out.' }], solve: scientific, examples: [{ s: '0.000042' }, { s: '93,000,000' }, { s: '6.02 × 10^8' }, { s: '1.6 × 10^-5' }], make: (r, cur): Inputs => { const m = int(r, 101, 999) / 100; const e = pick(r, [-7, -6, -5, -4, -3, 4, 5, 6, 7, 8]); return { s: /10|e/i.test((cur.s ?? '').replace(/^[\d.,]+$/, '')) ? `${m} × 10^${e}` : e < 0 ? (m * 10 ** e).toFixed(-e + 2) : String(Math.round(m * 10 ** e)) }; } },
  ],
  khan: [khan('unit', 'Working with units', 'https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:working-units')],
};
export default kit;
