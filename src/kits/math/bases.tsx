import type { Markup } from '../../math/markup';
import { askNum, askPick, fail, int, pick, stepList, text, type Inputs, type KitField, type KitMode, type KitOk } from '../kit';

/** Whole numbers written with other digits: binary, octal and hex. */

const NAME: Record<number, string> = { 2: 'Binary', 8: 'Octal', 10: 'Decimal', 16: 'Hex' };
const BITS: Record<number, number> = { 2: 1, 8: 3, 16: 4 };
const digits = '0123456789ABCDEF';
const worth = (d: string) => digits.indexOf(d);
const OPTIONS = [{ id: '2', label: 'Binary' }, { id: '8', label: 'Octal' }, { id: '10', label: 'Decimal' }, { id: '16', label: 'Hex' }];
const choice = (key: string, label: string, dft: string): KitField => ({ kind: 'choice', key, label, options: OPTIONS, default: dft }) as KitField;
/** Quoted, so hex digits stand upright and 11001 isn't grouped into 11,001. */
const D = (s: string): Markup => `"${s}"`;
const show = (s: string, b: number): Markup => (b === 10 ? s : D(s));
const in_ = (s: string, b: number): Markup => (b === 10 ? s : `${D(s)}_{${b}}`);

/** What was typed, checked against the digits its base has. */
export function readBase(raw: string, base: number): { s: string; v: bigint } {
  const s = raw.toUpperCase().replace(/[\s,_]/g, '').replace(base === 16 ? /^(?:0X|#)/ : base === 2 ? /^0B/ : base === 8 ? /^0O/ : /^$/, '').replace(/^0+(?=.)/, '');
  if (/^[-−–]/.test(s) || s.includes('.')) fail('Whole numbers only here: no minus sign or decimal point.', 'v');
  const bad = [...s].find((c) => worth(c) < 0 || worth(c) >= base);
  if (bad || !s) fail(base === 2 ? 'Binary only uses 0 and 1.' : base === 8 ? 'Octal only uses 0 to 7.' : base === 16 ? 'Hex uses 0 to 9 and A to F.' : 'Type a whole number, like 25.', 'v');
  if (s.length > { 2: 64, 8: 21, 10: 19, 16: 16 }[base]!) fail('That’s longer than a computer’s own numbers (64 bits). Try a shorter one.', 'v');
  return { s, v: [...s].reduce((n, c) => n * BigInt(base) + BigInt(worth(c)), 0n) };
}
const write = (v: bigint, b: number) => v.toString(b).toUpperCase();

/** Each digit under the place it stands in. */
function Places({ s, base }: { s: string; base: number }) {
  const w = Math.min(58, 300 / s.length);
  const x = (j: number) => 160 + w * (j + 0.5 - s.length / 2);
  const place = (j: number) => String(BigInt(base) ** BigInt(s.length - 1 - j));
  return (
    <svg className="fig" viewBox="0 0 320 84" role="img" aria-label={[...s].map((d, j) => `${d} in the ${place(j)}s place`).join(', ')}>
      {[...s].map((d, j) => (
        <g key={j}>
          <text x={x(j)} y={18} textAnchor="middle" className="fig-tick">{place(j)}</text>
          <rect x={x(j) - Math.min(w, 44) / 2 + 2} y={27} width={Math.min(w, 44) - 4} height={30} rx={5} fill="none" className="fig-axis" />
          <text x={x(j)} y={47} textAnchor="middle" className="fig-label">{d}</text>
          <text x={x(j)} y={76} textAnchor="middle" className="fig-tick">{d === '0' ? '·' : String(BigInt(worth(d)) * BigInt(place(j)))}</text>
        </g>
      ))}
    </svg>
  );
}

function convert(i: Inputs): KitOk {
  const from = Number(i.c_in || 10);
  const to = Number(i.c_out || 2);
  const { s, v } = readBase(text(i, 'v', 'Type a number to convert.'), from);
  if (from === to) fail(`That’s already ${NAME[to].toLowerCase()}. Pick a different one to turn it into.`, 'c_out');
  const out = write(v, to);
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const grouped = from !== 10 && to !== 10 && (from === 2 || to === 2);
  const small = (d: string) => (worth(d) > 9 ? `${worth(d)} (${d})` : d);

  if (grouped) {
    const other = from === 2 ? to : from;
    const k = BITS[other];
    const big = from === 2 ? out : s;
    const parts = [...big].map((d) => ({ d, bits: worth(d).toString(2).padStart(k, '0') }));
    const word = k === 3 ? 'three' : 'four';
    if (from === 2) add(`Cut it into groups of ${word}, from the right`, parts.map((p) => `"${p.bits}"`).join('   '), s.length % k ? 'Fill the first group up with zeros.' : undefined, 'cut');
    add(from === 2 ? `Each group is one ${NAME[to].toLowerCase()} digit` : `Each digit is ${word} binary digits`, parts.map((p) => (from === 2 ? `"${p.bits}" = ${D(p.d)}` : `${D(p.d)} = "${p.bits}"`)).join(',   '), other === 16 ? 'A is 10, B is 11, up to F, which is 15.' : undefined, 'each');
    add(from === 2 ? 'Read them in order' : 'Put them side by side', `${in_(s, from)} = ${in_(out, to)}`, from === 2 ? undefined : 'Zeros at the very front can go.', 'done');
    const one = parts.find((p) => worth(p.d) > 1) ?? parts[0];
    asks.push(askPick({ id: 'cut', teach: `${k === 3 ? '8 is 2 · 2 · 2' : '16 is 2 · 2 · 2 · 2'}, so ${word} binary digits say exactly as much as **one ${NAME[other].toLowerCase()} digit**. No long division needed.`, prompt: `How many binary digits go with each ${NAME[other].toLowerCase()} digit?`, options: [String(k), String(k === 3 ? 4 : 3), '2'], why: `2 to the power ${k} is ${other}.`, after: `"${k} to 1"` }));
    asks.push(askNum({ id: 'each', teach: `The places in a group are worth ${k === 4 ? '8, ' : ''}4, 2 and 1.`, prompt: `How much is the group ${one.bits} worth, as an ordinary number?`, answer: worth(one.d), why: `Add the places that have a 1.`, after: `"${one.bits}" = ${worth(one.d)}` }));
  } else {
    if (from !== 10) {
      const n = s.length;
      const terms = [...s].map((d, j) => ({ d, p: n - 1 - j })).filter((t) => t.d !== '0');
      add(`Each place is worth ${from} times the one after it`, terms.length ? terms.map((t) => `${worth(t.d)} · ${from}^${t.p < 10 ? t.p : `{${t.p}}`}`).join(' + ') : '0', from === 16 ? 'A is 10, B is 11, up to F, which is 15.' : 'The last place is always worth 1. Zeros add nothing.', 'place');
      add('Add them up', `${terms.map((t) => String(BigInt(worth(t.d)) * BigInt(from) ** BigInt(t.p))).join(' + ') || '0'}${terms.length > 1 ? ` = ${v}` : ''}`, undefined, 'sum');
      const top = terms[0];
      if (top) asks.push(askNum({ id: 'place', teach: `The places go 1, ${from}, ${from * from}, ${from ** 3}… Each is **${from} times** the one before it, the way ours go 1, 10, 100.`, prompt: `What’s the first digit of ${s} worth where it stands?`, answer: Number(BigInt(worth(top.d)) * BigInt(from) ** BigInt(top.p)), why: `It’s ${small(top.d)} in the ${BigInt(from) ** BigInt(top.p)}s place.`, after: `${worth(top.d)} · ${from}^{${top.p}}` }));
      asks.push(askNum({ id: 'sum', teach: 'Do that for every digit, then add.', prompt: `What’s ${s} in decimal?`, answer: Number(v), why: 'Add what each digit is worth.', after: `${in_(s, from)} = ${v}` }));
    }
    if (to !== 10) {
      const rows: { a: bigint; q: bigint; r: number }[] = [];
      for (let a = v; a > 0n || !rows.length; a /= BigInt(to)) rows.push({ a, q: a / BigInt(to), r: Number(a % BigInt(to)) });
      add(`Divide by ${to} until nothing is left`, rows.map((r) => `${r.a} ÷ ${to} = ${r.q}  "r" ${r.r}`).join(',   '), to === 16 && rows.some((r) => r.r > 9) ? 'A remainder of 10 is A, 11 is B, up to 15, which is F.' : 'Keep each remainder.', 'div');
      add('Read the remainders from last to first', D(out), 'The first remainder is the last digit.', 'read');
      asks.push(askNum({ id: 'div', teach: `Divide by **${to}** and keep the remainder. It’s the last digit of the answer.`, prompt: `What’s the remainder of ${v} ÷ ${to}?`, answer: rows[0].r, why: `${to} goes in ${rows[0].q} time${rows[0].q === 1n ? '' : 's'}.`, after: `${v} ÷ ${to} = ${rows[0].q}  "r" ${rows[0].r}` }));
      const back = [...out].reverse().join('');
      asks.push(askPick({ id: 'read', teach: 'Keep dividing what’s left until it hits 0. Then read the remainders **from last to first**.', prompt: `The remainders come out ${rows.map((r) => (r.r > 9 ? digits[r.r] : r.r)).join(', ')}. What’s the number?`, options: [out, back !== out ? back : `${out}0`, write(v + 1n, to)], why: 'The last remainder is the biggest place, so it goes first.', after: D(out) }));
    }
    add('So', `${in_(s, from)} = ${in_(out, to)}`, undefined, 'done');
  }
  const shown = from === 10 ? { s: out, base: to } : { s, base: from };
  return {
    ok: true, answer: show(out, to), answerPlain: out, steps, label: `${s} in ${NAME[to].toLowerCase()}`,
    figure: shown.s.length <= 10 && !grouped ? <Places s={shown.s} base={shown.base} /> : undefined,
    details: OPTIONS.filter((o) => Number(o.id) !== to && Number(o.id) !== from).map((o) => ({ label: o.label, value: show(write(v, Number(o.id)), Number(o.id)) })),
    asks,
    guide: {
      goal: `Write ${NAME[from].toLowerCase()} ${s} in ${NAME[to].toLowerCase()}.`,
      idea: 'It’s the same amount, counted in different-sized bundles. We bundle by tens. Computers bundle by twos, and people who read computer numbers like sixteens because they’re shorter.',
      plan: grouped ? [`Match ${BITS[from === 2 ? to : from]} binary digits to one ${NAME[from === 2 ? to : from].toLowerCase()} digit.`, 'Work group by group, from the right.', 'Read them in order.'] : [...(from !== 10 ? ['Write what each place is worth.', 'Multiply by the digits and add.'] : []), ...(to !== 10 ? [`Divide by ${to} again and again, keeping remainders.`, 'Read them from last to first.'] : [])],
      watch: [to !== 10 && !grouped ? 'The **first** remainder is the **last** digit.' : 'Start from the right: the last place is worth 1, not the base.', ...(from === 16 || to === 16 ? ['After 9 comes A, which is 10. There’s no digit called “10”.'] : [])],
      check: from === 2 || to === 2 ? 'A binary number that ends in 1 is odd, and one that ends in 0 is even.' : 'Turn your answer back and see if you get where you started.',
    },
  };
}

export const BASES: KitMode = {
  id: 'bases', label: 'Binary', title: 'The same number in binary, octal, decimal or hex',
  fields: [{ kind: 'expr', key: 'v', label: 'Number', placeholder: '25', hint: 'Whole numbers. Hex can use A to F.' }, choice('c_in', 'It’s in', '10'), choice('c_out', 'Turn it into', '2')],
  solve: convert,
  examples: [{ v: '25', c_in: '10', c_out: '2' }, { v: '1011', c_in: '2', c_out: '10' }, { v: '2F', c_in: '16', c_out: '10' }, { v: '10110110', c_in: '2', c_out: '16' }],
  make: (r, now): Inputs => {
    const from = Number(now.c_in || 10);
    const to = Number(now.c_out || 2);
    return { v: write(BigInt(int(r, 5, pick(r, [31, 99, 255]))), from), c_in: String(from), c_out: String(to === from ? (from === 2 ? 10 : 2) : to) };
  },
};
