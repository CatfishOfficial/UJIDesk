import { fmtR, type Markup } from '../../math/markup';
import { Rational, gcd } from '../../math/rational';
import { askNum, askPick, fail, int, khan, n, np, pick, stepList, text, type Inputs, type KitDef, type KitOk } from '../kit';
import { BASES } from './bases';
import { R, plain } from './geo';

/** Fractions worked out step by step, GCF, LCM and prime factors, rounding, and other bases. */

const big = (a: bigint) => (a < 0n ? -a : a);
const lcm = (a: bigint, b: bigint) => (a / gcd(a, b)) * b;

// ─── Fractions ─────────────────────────────────────────────────────────

/** A number the way it was typed: 12/18 stays 12/18 until something simplifies it. */
interface Typed { top: bigint; bottom: bigint; whole?: bigint; decimal?: string; neg?: boolean }
type Op = '+' | '-' | '×' | '÷';
type Part = Typed | Op | Part[];
const isOp = (p: Part): p is Op => typeof p === 'string';
const VULGAR: Record<string, string> = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };

function read(src: string): Part[] {
  const s = src
    .replace(/(\d)?\s*([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])/g, (_, d: string | undefined, v: string) => `${d ? `${d} ` : ''}${VULGAR[v]}`)
    .replace(/[−–]/g, '-').replace(/[*·⋅∙x]/gi, '×').replace(/⁄/g, '/').replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
  let at = 0;
  const skip = () => { while (s[at] === ' ') at++; };
  const take = (re: RegExp) => { const m = re.exec(s.slice(at)); if (m) at += m[0].length; return m; };
  const list = (inside: boolean): Part[] => {
    const out: Part[] = [];
    let want = true;
    for (;;) {
      skip();
      if (at >= s.length) { if (inside) fail('A bracket is never closed.', 'e'); break; }
      if (s[at] === ')') { if (!inside) fail('There’s a ) with nothing open.', 'e'); at++; break; }
      if (want) {
        let neg = false;
        for (let m = take(/^([-+])\s*/); m; m = take(/^([-+])\s*/)) if (m[1] === '-') neg = !neg;
        if (s[at] === '(') { at++; const inner = list(true); if (neg) out.push({ top: 1n, bottom: 1n, neg: true }, '×'); out.push(inner); }
        else {
          const mixed = take(/^(\d+)\s+(\d+)\s*\/\s*(\d+)(?![\d.])/), fraction = mixed ? null : take(/^(\d+)\s*\/\s*(\d+)(?![\d.])/), dec = mixed || fraction ? null : take(/^(\d*\.\d+|\d+)/);
          if (mixed) out.push({ whole: BigInt(mixed[1]), top: BigInt(mixed[2]), bottom: BigInt(mixed[3]), neg });
          else if (fraction) out.push({ top: BigInt(fraction[1]), bottom: BigInt(fraction[2]), neg });
          else if (dec) { const r = Rational.parse(dec[1].replace(/^\./, '0.'))!; out.push({ top: r.n, bottom: r.d, neg, ...(dec[1].includes('.') ? { decimal: dec[1].replace(/^\./, '0.') } : {}) }); }
          else fail(/[a-z]/i.test(s[at] ?? '') ? 'This one is just for numbers. With letters in it, use Rational expressions.' : 'Type fractions with +, −, × or ÷ between them, like 1 1/2 + 2/3.', 'e');
          const last = out[out.length - 1] as Typed;
          if (last.bottom === 0n) fail('A fraction can’t have 0 on the bottom.', 'e');
        }
        want = false;
      } else {
        const m = take(/^([-+×÷/:])/);
        if (m) out.push((m[1] === '/' || m[1] === ':' ? '÷' : m[1]) as Op);
        else if (s[at] === '(') out.push('×');
        else return fail(/[a-z]/i.test(s[at]) ? 'This one is just for numbers. With letters in it, use Rational expressions.' : 'Put +, −, × or ÷ between the numbers.', 'e');
        want = true;
      }
    }
    if (want) fail(out.length ? 'There’s nothing after the last sign.' : 'Type a fraction, like 3/4.', 'e');
    return out;
  };
  return list(false);
}

const value = (t: Typed): Rational => { const v = R(t.top, t.bottom).add(R(t.whole ?? 0n)); return t.neg ? v.neg() : v; };
const shown = (t: Typed): Markup => `${t.neg ? '-' : ''}${t.decimal ?? (t.whole !== undefined ? `${t.whole}{${t.top}/${t.bottom}}` : t.bottom === 1n ? t.top : `{${t.top}/${t.bottom}}`)}`;
const over = (r: Rational): Markup => fmtR(r);
/** In the middle of a sum: a negative needs brackets. */
const inside = (m: Markup, first: boolean) => (!first && m.startsWith('-') ? `(${m})` : m);
const line = (parts: Part[], show: (t: Typed) => Markup = shown): Markup => parts.map((p, j) => (isOp(p) ? ` ${p === '×' ? '·' : p} ` : Array.isArray(p) ? `(${line(p, show)})` : inside(show(p), j === 0))).join('');
/** 17/4 as 4 1/4. Null when it's already less than 1, or whole. */
const asMixed = (r: Rational): Markup | null => { const a = r.abs(); if (a.isInteger() || a.n < a.d) return null; return `${r.isNegative() ? '-' : ''}${a.n / a.d}{${a.n % a.d}/${a.d}}`; };
const typed = (r: Rational): Typed => ({ top: big(r.n), bottom: r.d, neg: r.isNegative() });

/** Bars cut into equal pieces, so both sides of the sum are counted in the same size of piece. */
function Bars({ rows, cut }: { rows: { name: string; v: Rational; pieces?: bigint }[]; cut: bigint }) {
  const wide = Math.max(1, ...rows.map((r) => Math.ceil(r.v.toNumber() - 1e-9)));
  const W = 320, x0 = 58, w = Math.min(200, (W - x0 - 8) / wide - 4), H = 22;
  return (
    <svg className="fig kit-numline" viewBox={`0 0 ${W} ${rows.length * 34 + 6}`} role="img" aria-label={`Fraction bars: ${rows.map((r) => r.name).join(', ')}`}>
      {rows.map((r, j) => {
        const k = Number(r.pieces ?? cut);
        const on = Math.round(r.v.toNumber() * k);
        const y = 6 + j * 34;
        return (
          <g key={j}>
            <text x={50} y={y + 15} textAnchor="end" className="fig-label">{r.name}</text>
            {Array.from({ length: Math.max(1, Math.ceil(r.v.toNumber() - 1e-9)) }, (_, b) => (
              <g key={b}>
                {Array.from({ length: k }, (_x, c) => <rect key={c} x={x0 + b * (w + 6) + (c * w) / k} y={y} width={w / k} height={H} className="kit-piece" data-on={b * k + c < on || undefined} data-tone={j === rows.length - 1 ? 'green' : 'accent'} />)}
                <rect x={x0 + b * (w + 6)} y={y} width={w} height={H} rx={2} className="kit-piece-edge" />
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

function fractions(i: Inputs): KitOk {
  const parts = read(text(i, 'e', 'Type a fraction, or a sum of them, like 1 1/2 + 2/3.'));
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const once = (a: KitOk['asks'][number]) => { if (!asks.some((o) => o.id === a.id)) asks.push(a); return a.id; };
  const label = line(parts);
  const guard = (r: Rational) => { if (big(r.n) > 10n ** 15n || r.d > 10n ** 15n) fail('Those numbers are too big for UJI to work with here.', 'e'); return r; };

  /** One row with no brackets left in it. */
  const flat = (row: Part[]): Rational => {
    let now: Part[] = row.map((p) => (Array.isArray(p) ? typed(flat2(p)) : p));
    if (row.some(Array.isArray)) add('Put the bracket back in', line(now));
    const all = () => now.filter((p): p is Typed => !isOp(p) && !Array.isArray(p));
    if (now.length > 1 && all().some((t) => t.whole !== undefined || (t.decimal && all().some((o) => o.bottom !== 1n && !o.decimal)))) {
      const change = all().filter((t) => t.whole !== undefined || t.decimal);
      const mixed = change.find((t) => t.whole !== undefined);
      if (mixed) once(askNum({ id: 'mixed', teach: 'A **mixed number** is a whole number plus a fraction. Before doing anything with it, turn it into one fraction: **whole × bottom + top**, over the same bottom.', prompt: `What’s the top of ${plain(shown({ ...mixed, neg: false }))} as one fraction?`, answer: Number(mixed.whole! * mixed.bottom + mixed.top), why: `${mixed.whole} × ${mixed.bottom} + ${mixed.top}.`, after: `${shown({ ...mixed, neg: false })} = ${over(value({ ...mixed, neg: false }))}` }));
      add(mixed ? 'Turn the mixed numbers into one fraction' : 'Turn the decimals into fractions', change.map((t) => `${shown(t)} = ${t.whole !== undefined ? `${t.neg ? '-' : ''}{${t.whole * t.bottom + t.top}/${t.bottom}}` : over(value(t))}`).join(',   '), mixed ? `Whole × bottom + top: ${mixed.whole} × ${mixed.bottom} + ${mixed.top} = ${mixed.whole! * mixed.bottom + mixed.top}.` : undefined, mixed ? 'mixed' : undefined);
      now = now.map((p) => (isOp(p) || Array.isArray(p) ? p : p.whole !== undefined ? { top: p.whole * p.bottom + p.top, bottom: p.bottom, neg: p.neg } : { ...p, decimal: undefined }));
    }
    // Times and divided by first, from the left.
    for (let j = now.findIndex((p) => p === '×' || p === '÷'); j > 0; j = now.findIndex((p) => p === '×' || p === '÷')) {
      const [a, b] = [now[j - 1] as Typed, now[j + 1] as Typed];
      let c = b;
      if (now[j] === '÷') {
        if (b.top === 0n) fail('Dividing by 0 has no answer.', 'e');
        c = { top: b.bottom, bottom: b.top, neg: b.neg };
        const flipped = plain(shown({ ...c, neg: false }));
        add('Dividing is multiplying by the flip', `${shown(a)} ÷ ${inside(shown(b), false)} = ${shown(a)} · ${inside(shown(c), false)}`, 'Keep the first one, flip the second.', once(askPick({ id: 'flip', teach: 'To **divide** by a fraction, multiply by it upside down: keep the first, change ÷ to ×, flip the second.', prompt: `Dividing by ${plain(shown({ ...b, neg: false }))} is the same as multiplying by…`, options: [flipped, plain(shown({ ...b, neg: false })), plain(over(R(b.top * b.top, b.bottom * b.bottom)))], why: 'Only the second one flips.', after: `${shown(a)} · ${inside(shown(c), false)}` })));
      }
      const [top, bottom] = [a.top * c.top, a.bottom * c.bottom];
      const neg = !!a.neg !== !!c.neg && top !== 0n;
      const raw: Markup = `${neg ? '-' : ''}{${top}/${bottom}}`;
      const out = guard(R(neg ? -top : top, bottom));
      const g = gcd(top, bottom);
      add('Multiply the tops, multiply the bottoms', `${shown(a)} · ${inside(shown(c), false)} = ${neg ? '-' : ''}{${a.top} · ${c.top}/${a.bottom} · ${c.bottom}} = ${bottom === 1n ? over(out) : raw}`, undefined, once(askNum({ id: 'top', teach: 'Multiplying fractions is the easy one: top × top, bottom × bottom. No common bottom needed.', prompt: `What’s the new top: ${a.top} × ${c.top}?`, answer: Number(top), why: 'Top times top.', after: raw })));
      if (g > 1n && top !== 0n && bottom !== 1n) add('Simplify', `${raw} = ${over(out)}`, `Divide top and bottom by ${g}.`);
      now = [...now.slice(0, j - 1), typed(out), ...now.slice(j + 2)];
    }
    if (now.length === 1) return value(now[0] as Typed);
    // Then the adding and taking away, all over one bottom.
    const terms = now.flatMap((p, j) => (isOp(p) || Array.isArray(p) ? [] : [{ t: p, minus: now[j - 1] === '-' }]));
    const cut = guard(R(terms.reduce((m, { t }) => lcm(m, t.bottom), 1n))).n;
    const tops = terms.map(({ t }) => (t.neg ? -1n : 1n) * t.top * (cut / t.bottom));
    if (cut > 1n && terms.some(({ t }) => t.bottom !== cut)) {
      add('Give them all the same bottom', terms.map(({ t }, j) => `${shown(t)} = {${tops[j]}/${cut}}`).filter((_, j) => terms[j].t.bottom !== cut).join(',   '), `${cut} is the smallest number that ${[...new Set(terms.map(({ t }) => t.bottom))].filter((d) => d > 1n).join(' and ')} ${new Set(terms.map(({ t }) => t.bottom).filter((d) => d > 1n)).size === 1 ? 'goes' : new Set(terms.map(({ t }) => t.bottom).filter((d) => d > 1n)).size === 2 ? 'both go' : 'all go'} into.`, once(askNum({ id: 'lcd', teach: 'You can only add pieces of the **same size**, so both bottoms have to match. Use the smallest number they all go into.', prompt: `What’s the smallest number that ${[...new Set(terms.map(({ t }) => t.bottom))].filter((d) => d > 1n).join(' and ')} ${new Set(terms.map(({ t }) => t.bottom).filter((d) => d > 1n)).size === 1 ? 'goes' : new Set(terms.map(({ t }) => t.bottom).filter((d) => d > 1n)).size === 2 ? 'both go' : 'all go'} into?`, answer: Number(cut), why: 'Count up in the bigger one until the other goes in too.', after: `"bottom:" ${cut}` })));
    }
    const sum = tops.reduce((m, v, j) => (terms[j].minus ? m - v : m + v), 0n);
    const work = terms.map(({ minus }, j) => `${j ? (minus ? ' - ' : ' + ') : ''}${j && tops[j] < 0n ? `(${tops[j]})` : tops[j]}`).join('');
    const out = guard(R(sum, cut));
    const raw: Markup = cut === 1n ? String(sum) : `${sum < 0n ? '-' : ''}{${big(sum)}/${cut}}`;
    add(cut === 1n ? 'Work it out' : 'Add up the tops, keep the bottom', cut === 1n ? `${work} = ${sum}` : `{${work}/${cut}} = ${raw}`, cut === 1n ? undefined : 'The bottom is the size of the pieces. That doesn’t change.', once(askNum({ id: 'sum', teach: 'Same bottom now, so just count the pieces: work with the tops and **keep the bottom**.', prompt: `What’s ${plain(work)}?`, answer: Number(sum), why: 'Only the tops.', after: raw })));
    const g = gcd(big(sum), cut);
    if (g > 1n && cut > 1n && sum !== 0n) add('Simplify', `${raw} = ${over(out)}`, `Divide top and bottom by ${g}.`);
    return out;
  };
  const flat2 = (row: Part[]) => { const v = flat(row); return v; };

  let r: Rational;
  const only = parts.length === 1 && !Array.isArray(parts[0]) && !isOp(parts[0]) ? parts[0] : null;
  if (only) {
    r = guard(value(only));
    const g = gcd(only.top, only.bottom);
    if (only.decimal) {
      const zeros = 10n ** BigInt(only.decimal.split('.')[1].length);
      const top = (only.top * zeros) / only.bottom;
      add('Read the decimal as a fraction', `${shown(only)} = ${only.neg ? '-' : ''}{${top}/${zeros}}`, `${only.decimal.split('.')[1].length === 1 ? 'One place' : `${only.decimal.split('.')[1].length} places`} after the point, so it’s over ${zeros}.`, once(askNum({ id: 'lcd', teach: 'Each place after the point is another ×10 on the bottom: tenths, hundredths, thousandths.', prompt: 'What goes on the bottom?', answer: Number(zeros), why: 'One 0 for each decimal place.', after: `{${top}/${zeros}}` })));
      const h = gcd(top, zeros);
      if (h > 1n) add('Simplify', `{${top}/${zeros}} = ${over(r.abs())}`, `Divide top and bottom by ${h}.`);
    } else {
      if (g > 1n && only.top !== 0n) add(`Divide top and bottom by ${g}`, `{${only.top}/${only.bottom}} = {${only.top} ÷ ${g}/${only.bottom} ÷ ${g}} = ${over(R(only.top, only.bottom))}`, `${g} is the biggest number that goes into both.`, once(askNum({ id: 'g', teach: 'To **simplify**, divide the top and the bottom by the same number: the biggest one that goes into both.', prompt: `What’s the biggest number that goes into both ${only.top} and ${only.bottom}?`, answer: Number(g), why: 'It’s their greatest common factor.', after: `{${only.top}/${only.bottom}} = ${over(R(only.top, only.bottom))}` })));
      if (only.whole !== undefined) { const f = R(only.top, only.bottom); add('Put the whole number in', `${only.whole}${over(f)} = {${only.whole} · ${f.d} + ${f.n}/${f.d}} = ${over(value({ ...only, neg: false }))}`, undefined, once(askNum({ id: 'mixed', teach: 'A mixed number is a whole plus a fraction: **whole × bottom + top**.', prompt: 'What’s the top as one fraction?', answer: Number(only.whole * f.d + f.n), why: `${only.whole} × ${f.d} + ${f.n}.`, after: over(value({ ...only, neg: false })) }))); }
      if (!steps.length) add(only.bottom === 1n ? 'That’s a whole number' : 'Nothing goes into both, so it’s as simple as it gets', only.bottom === 1n ? `${only.top} = {${only.top}/1}` : shown(only));
    }
  } else r = guard(flat(parts));

  const mixed = asMixed(r);
  if (mixed && !only?.whole) add('As a mixed number', `${over(r)} = ${mixed}`, `${r.abs().n} ÷ ${r.abs().d} is ${r.abs().n / r.abs().d}, with ${r.abs().n % r.abs().d} left over.`);
  asks.push(askNum({ id: 'out', teach: 'Last look: can the top and bottom be divided by the same number? If the top is bigger, it’s also a mixed number.', prompt: 'So what’s the answer? A fraction, like 5/6, is fine.', answer: r.toNumber(), places: 3, why: 'Simplified as far as it goes.', after: mixed ? `${over(r)} = ${mixed}` : over(r) }));
  steps[steps.length - 1].lesson ??= 'out';

  // A picture when the pieces are big enough to count.
  const flatOnes = parts.filter((p): p is Typed => !isOp(p) && !Array.isArray(p));
  const two = parts.length === 3 && flatOnes.length === 2 && flatOnes.every((t) => !t.neg) ? flatOnes : null;
  let figure: KitOk['figure'];
  const name = (v: Rational) => (asMixed(v) ? `${v.n / v.d} ${v.n % v.d}/${v.d}` : v.toString());
  if (two && (parts[1] === '+' || parts[1] === '-') && !r.isNegative()) {
    const cut = lcm(two[0].bottom, two[1].bottom);
    if (cut <= 24n && Math.max(...two.map((t) => value(t).toNumber()), r.toNumber()) <= 4) figure = <Bars cut={cut} rows={[...two.map((t, j) => ({ name: `${j ? (parts[1] === '-' ? '− ' : '+ ') : ''}${name(value(t))}`, v: value(t) })), { name: `= ${name(r)}`, v: r }]} />;
  } else if (two && parts[1] === '×' && two.every((t) => t.whole === undefined && t.top <= t.bottom && t.bottom <= 12n && t.bottom > 1n)) {
    const [a, b] = two;
    const [bw, bh] = [Number(a.bottom), Number(b.bottom)];
    figure = (
      <svg className="fig" viewBox="0 0 320 170" role="img" aria-label="A square cut both ways">
        {Array.from({ length: bw * bh }, (_, k) => { const [x, y] = [k % bw, Math.floor(k / bw)]; const [p, q] = [x < Number(a.top), y < Number(b.top)]; return <rect key={k} x={90 + (x * 140) / bw} y={8 + (y * 140) / bh} width={140 / bw} height={140 / bh} className="kit-piece" data-on={p && q ? true : undefined} data-half={p !== q || undefined} data-tone="green" />; })}
        <rect x={90} y={8} width={140} height={140} className="kit-piece-edge" />
        <text x={90 + (70 * Number(a.top)) / bw} y={164} textAnchor="middle" className="fig-label">{`${a.top}/${a.bottom} across`}</text>
        <text x={84} y={12 + (70 * Number(b.top)) / bh} textAnchor="end" className="fig-label">{`${b.top}/${b.bottom} down`}</text>
      </svg>
    );
  } else if (only && !only.neg && only.whole === undefined && only.bottom <= 36n && only.bottom > 1n && r.toNumber() <= 3 && gcd(only.top, only.bottom) > 1n && !only.decimal) figure = <Bars cut={only.bottom} rows={[{ name: `${only.top}/${only.bottom}`, v: r, pieces: only.bottom }, { name: `= ${name(r)}`, v: r, pieces: r.d }]} />;

  const answer = over(r);
  const dec = r.toNumber();
  // 17/5 as a division with something left over.
  const whole = only && !only.neg && only.whole === undefined && !only.decimal && only.top > only.bottom ? only : null;
  const left = whole ? [{ label: 'Divided', value: `${whole.top / whole.bottom} "remainder" ${whole.top % whole.bottom}` }] : [];
  return {
    ok: true, answer: mixed ? `${answer} = ${mixed}` : answer, answerPlain: plain(answer) + (mixed ? ` = ${name(r.abs()).replace(/^/, r.isNegative() ? '−' : '')}` : ''), steps, label: plain(label),
    figure,
    details: [...left, ...(r.isInteger() ? [] : [{ label: 'As a decimal', value: `${r.toDecimalString(8) ?? `${n(dec, 6)}…`}` }]), { label: 'As a percent', value: `${n(Number((dec * 100).toPrecision(8)))}%` }],
    quantities: [{ key: 'v', label: 'Answer', symbol: 'q', value: dec }],
    asks,
    guide: { goal: only ? 'Write it as simply as possible.' : 'Work it out as one fraction, as simple as it gets.', idea: 'The bottom says how big the pieces are and the top says how many. **Adding** needs pieces of the same size; **multiplying** doesn’t.', plan: only ? ['Find the biggest number that goes into the top and the bottom.', 'Divide both by it.'] : ['Turn mixed numbers into one fraction.', '× and ÷ first: multiply straight across, and flip the second one to divide.', '+ and −: same bottom, then add the tops.', 'Simplify.'], watch: ['Never add the bottoms: 1/2 + 1/2 isn’t 2/4.', 'When dividing, only the second one flips.'], check: 'Turn everything into decimals and do it again: you should get the same number.' },
  };
}

// ─── Factors and multiples ─────────────────────────────────────────────

const SUP = (k: number) => [...String(k)].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)]).join('');
function primes(v: number): [number, number][] {
  const out: [number, number][] = [];
  for (let p = 2; p * p <= v; p += p === 2 ? 1 : 2) { let k = 0; while (v % p === 0) { v /= p; k++; } if (k) out.push([p, k]); }
  if (v > 1) out.push([v, 1]);
  return out;
}
const product = (ps: [number, number][]): Markup => (ps.length ? ps.map(([p, k]) => (k > 1 ? `${p}^{${k}}` : `${p}`)).join(' · ') : '1');
const productPlain = (ps: [number, number][]) => (ps.length ? ps.map(([p, k]) => `${p}${k > 1 ? SUP(k) : ''}`).join(' · ') : '1');
const spread = (ps: [number, number][]) => ps.flatMap(([p, k]) => Array<number>(k).fill(p));

/** Split a number in two, again and again, until only primes are left. */
function Tree({ v }: { v: number }) {
  const rows: { a: number; b: number; x: number }[] = [];
  let left = v;
  const all = spread(primes(v));
  for (let j = 0; j < all.length - 1; j++) { rows.push({ a: all[j], b: left / all[j], x: 0 }); left /= all[j]; }
  const [dx, dy, x0] = [34, 34, Math.max(60, 160 - (rows.length * 34) / 2)];
  const W = 320, H = 30 + rows.length * dy + 6;
  return (
    <svg className="fig" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Factor tree of ${v}`}>
      {rows.map((_, j) => { const [x, y] = [x0 + j * dx, 20 + j * dy]; return <g key={j}><line x1={x - 5} y1={y + 6} x2={x - 24} y2={y + dy - 13} className="fig-axis" /><line x1={x + 5} y1={y + 6} x2={x + dx - 6} y2={y + dy - 13} className="fig-axis" /></g>; })}
      <text x={x0} y={20} textAnchor="middle" className="fig-label">{v}</text>
      {rows.map((r, j) => { const [x, y] = [x0 + j * dx, 20 + (j + 1) * dy]; const last = j === rows.length - 1; return <g key={j}><circle cx={x - 28} cy={y - 4} r={r.a > 99 ? 15 : 11} className="kit-prime" /><text x={x - 28} y={y} textAnchor="middle" className="fig-label">{r.a}</text>{last && <circle cx={x + dx} cy={y - 4} r={r.b > 99 ? 15 : 11} className="kit-prime" />}<text x={x + dx} y={y} textAnchor="middle" className="fig-label">{r.b}</text></g>; })}
    </svg>
  );
}
/** Two circles of primes: the ones they share, in the middle, make the GCF; all of them make the LCM. */
function Venn({ a, b }: { a: number; b: number }) {
  const [A, B] = [spread(primes(a)), spread(primes(b))];
  const mid: number[] = [];
  for (const p of [...A]) { const k = B.indexOf(p); if (k >= 0) { mid.push(p); B.splice(k, 1); A.splice(A.indexOf(p), 1); } }
  const put = (list: number[], cx: number) => list.map((p, j) => { const cols = list.length > 3 ? 2 : 1; const rows = Math.ceil(list.length / cols); return <text key={j} x={cx + (cols === 2 ? ((j % 2) - 0.5) * 26 : 0)} y={92 + (Math.floor(j / cols) - (rows - 1) / 2) * 20} textAnchor="middle" className="fig-label">{p}</text>; });
  return (
    <svg className="fig" viewBox="0 0 320 166" role="img" aria-label={`The primes of ${a} and ${b}, with the shared ones in the middle`}>
      <circle cx={122} cy={88} r={70} className="kit-venn" />
      <circle cx={198} cy={88} r={70} className="kit-venn" data-b />
      <text x={64} y={16} textAnchor="middle" className="fig-label">{a}</text>
      <text x={256} y={16} textAnchor="middle" className="fig-label">{b}</text>
      <text x={160} y={14} textAnchor="middle" className="fig-tick">shared</text>
      {put(A, 86)}{put(mid, 160)}{put(B, 234)}
    </svg>
  );
}

function factors(i: Inputs): KitOk {
  const list = text(i, 'list', 'Type a whole number, or two or more to compare, like 24, 36.').replace(/(\d),(?=\d{3}(?!\d))/g, '$1').split(/\s*(?:,|;|&|\band\b|\s)\s*/i).filter(Boolean).map((w) => (/^\d+$/.test(w) ? Number(w) : fail(`“${w}” isn’t a whole number. Factors only work for whole numbers above 0.`, 'list')));
  if (list.some((v) => v < 1)) fail('Use whole numbers above 0.', 'list');
  if (list.some((v) => v > 1e12)) fail('That’s too big for UJI to take apart. Keep it under a trillion.', 'list');
  if (list.length > 6) fail('Up to six numbers at a time.', 'list');
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  if (list.length === 1) {
    const [v] = list;
    if (v === 1) fail('1 has no prime factors. It’s only got itself.', 'list');
    const ps = primes(v);
    const prime = ps.length === 1 && ps[0][1] === 1;
    let left = v;
    if (prime) add('Try every prime up to its square root', `√${v} ≈ ${n(Math.sqrt(v))}`, `None of them go into ${v}, so it’s prime.`, 'prime');
    else for (const [p, k] of ps) {
      if (left === p ** k && ps.length > 1 && k === 1) break;
      const was = left;
      left /= p ** k;
      add(k > 1 ? `Divide by ${p} as many times as you can` : `Divide by ${p}`, `${was} = ${Array(k).fill(p).join(' · ')}${left > 1 ? ` · ${left}` : ''}`, undefined, p === ps[0][0] ? 'prime' : undefined);
    }
    if (!prime) add('Put them together', `${v} = ${product(ps)}`, undefined, 'out');
    const total = ps.reduce((m, [, k]) => m * (k + 1), 1);
    const divisors = total <= 64 ? ps.reduce<number[]>((ds, [p, k]) => ds.flatMap((d) => Array.from({ length: k + 1 }, (_, e) => d * p ** e)), [1]).sort((a, b) => a - b) : null;
    asks.push(askNum({ id: 'prime', teach: 'A **prime** only divides by 1 and itself. Start with the smallest primes: 2, 3, 5, 7, 11…', prompt: `What’s the smallest prime that goes into ${v}?`, answer: ps[0][0], why: prime ? 'Only itself: it’s prime.' : `${v} ÷ ${ps[0][0]} = ${v / ps[0][0]}.`, after: prime ? `${v} "is prime"` : `${v} = ${ps[0][0]} · ${v / ps[0][0]}` }));
    if (!prime) asks.push(askNum({ id: 'out', teach: 'Keep dividing what’s left until it’s prime too.', prompt: 'What’s the biggest prime in it?', answer: ps[ps.length - 1][0], why: 'That’s the last one left.', after: `${v} = ${product(ps)}` }));
    return {
      ok: true, answer: prime ? `${v} "is prime"` : `${v} = ${product(ps)}`, answerPlain: prime ? `${v} is prime` : `${v} = ${productPlain(ps)}`, steps, label: `Prime factors of ${v}`,
      figure: !prime && spread(ps).length <= 9 && v < 1e7 ? <Tree v={v} /> : undefined,
      details: [{ label: 'How many factors', value: String(total) }, ...(divisors ? [{ label: 'All its factors', value: divisors.join(',  ') }] : [])],
      quantities: [{ key: 'count', label: 'How many factors', symbol: 'd', value: total }],
      asks,
      guide: { goal: `Write ${v} as primes multiplied together.`, idea: 'Every whole number is made of **primes**, in exactly one way. Dividing by small primes takes it apart.', plan: ['Divide by the smallest prime that goes in.', 'Do it again with what’s left.', 'Stop when what’s left is prime.'], watch: ['1 isn’t a prime.'], check: 'Multiply them back together.' },
    };
  }
  const each = list.map(primes);
  const keys = [...new Set(each.flat().map(([p]) => p))].sort((a, b) => a - b);
  const pow = (ps: [number, number][], p: number) => ps.find(([q]) => q === p)?.[1] ?? 0;
  const low = keys.map((p): [number, number] => [p, Math.min(...each.map((ps) => pow(ps, p)))]).filter(([, k]) => k);
  const high = keys.map((p): [number, number] => [p, Math.max(...each.map((ps) => pow(ps, p)))]);
  const G = low.reduce((m, [p, k]) => m * BigInt(p) ** BigInt(k), 1n);
  const L = high.reduce((m, [p, k]) => m * BigInt(p) ** BigInt(k), 1n);
  if (L > 10n ** 24n) fail('Their LCM is too big to be any use. Try smaller numbers.', 'list');
  add('Take each one apart into primes', list.map((v, j) => `${v} = ${product(each[j])}`).join(',   '), undefined, 'p');
  add('GCF: the primes they all have', `${product(low)} = ${G}`, low.length ? 'Take the smaller power of each one.' : 'They don’t share any, so it’s 1.', 'g');
  add('LCM: every prime, as many as anyone needs', `${product(high)} = ${L}`, 'Take the bigger power of each one.', 'l');
  asks.push(askPick({ id: 'p', teach: 'Break each number into **primes**: numbers that only divide by 1 and themselves.', prompt: `Which is ${list[0]} in primes?`, options: [productPlain(each[0]), productPlain(each[1]), `1 · ${list[0]}`, ...(list[0] % 2 === 0 && list[0] > 4 ? [`2 · ${list[0] / 2}`] : [])].filter((o, j, all) => j === 0 || o !== all[0]), why: 'All primes, and they multiply back to it.', after: `${list[0]} = ${product(each[0])}` }));
  asks.push(askNum({ id: 'g', teach: 'The **greatest common factor** is what they share: only the primes in all of them.', prompt: 'What’s the GCF?', answer: Number(G), why: low.length ? `${productPlain(low)}.` : 'Nothing shared, so 1.', slip: [[Number(L), 'That’s the LCM. The GCF is never bigger than the numbers.']], after: `"GCF" = ${G}` }));
  asks.push(askNum({ id: 'l', teach: 'The **least common multiple** has to hold every number inside it: each prime, at its biggest power.', prompt: 'And the LCM?', answer: Number(L), why: `${productPlain(high)}.`, slip: [[Number(G), 'That’s the GCF. The LCM is never smaller than the numbers.'], [list.reduce((a, b) => a * b, 1), 'That works, but there’s a smaller one: don’t count shared primes twice.']], after: `"LCM" = ${L}` }));
  return {
    ok: true, answer: `"GCF" = ${G},   "LCM" = ${L}`, answerPlain: `GCF = ${G}, LCM = ${L}`, steps, label: `GCF and LCM of ${list.join(', ')}`,
    figure: list.length === 2 && each.every((ps) => spread(ps).length <= 8 && ps.every(([p]) => p < 1000)) ? <Venn a={list[0]} b={list[1]} /> : undefined,
    caption: G === 1n ? 'They share nothing but 1, so they’re called relatively prime.' : undefined,
    quantities: [{ key: 'g', label: 'GCF', symbol: 'g', value: Number(G) }, { key: 'l', label: 'LCM', symbol: 'l', value: Number(L) }],
    asks,
    guide: { goal: 'Find the biggest number that goes into all of them, and the smallest number they all go into.', idea: 'Take each number apart into primes. What they **share** makes the GCF. **Everything**, without doubling up, makes the LCM.', plan: ['Prime factors of each number.', 'GCF: shared primes, smaller powers.', 'LCM: every prime, bigger powers.'], watch: ['The GCF is never bigger than your smallest number, and the LCM is never smaller than your biggest.'], check: list.length === 2 ? `GCF × LCM should equal ${list[0]} × ${list[1]}.` : 'The GCF should divide every number, and every number should divide the LCM.' },
  };
}

// ─── Rounding ──────────────────────────────────────────────────────────

const PLACES = [{ id: '3', label: 'Thousand' }, { id: '2', label: 'Hundred' }, { id: '1', label: 'Ten' }, { id: '0', label: 'Whole number' }, { id: '-1', label: 'Tenth' }, { id: '-2', label: 'Hundredth' }, { id: '-3', label: 'Thousandth' }];
const DIGIT: Record<string, string> = { 4: 'ten thousands', 3: 'thousands', 2: 'hundreds', 1: 'tens', 0: 'ones', '-1': 'tenths', '-2': 'hundredths', '-3': 'thousandths', '-4': 'ten thousandths' };
function round(i: Inputs): KitOk {
  const raw = text(i, 'v', 'Type a number to round.').replace(/[−–]/g, '-').replace(/[$,\s]/g, '');
  const v = Rational.parse(raw) ?? fail('Type a number, like 3.14159.', 'v');
  if (Math.abs(v.toNumber()) > 1e12) fail('That’s too big for UJI to work with here.', 'v');
  const to = Number(i.c_to ?? '-1');
  const size = to >= 0 ? R(10n ** BigInt(to)) : R(1n, 10n ** BigInt(-to));
  const a = v.abs();
  const down = a.div(size); const k = down.n / down.d;
  const rest = a.sub(R(k).mul(size));
  const next = rest.div(size).mul(R(10)); const digit = Number(next.n / next.d);
  const up = digit >= 5;
  const out = R(up ? k + 1n : k).mul(size);
  const sign = v.isNegative() && !out.isZero() ? '−' : '';
  const write = (r: Rational) => (to < 0 ? r.toNumber().toFixed(-to) : String(r.n));
  const shownV = a.toDecimalString(12) ?? np(a.toNumber());
  const place = PLACES.find((p) => p.id === String(to))!.label.toLowerCase();
  const { steps, add } = stepList();
  add(`Find the ${DIGIT[to]} digit`, `${sign ? '-' : ''}${shownV}`, `It’s the ${k % 10n}.`, 'next');
  add('Look at the digit just after it', `${digit} ${up ? '≥' : '<'} 5`, up ? '5 or more: round up.' : 'Less than 5: leave it alone.', 'way');
  add(to > 0 ? 'Everything after it becomes 0' : 'Drop everything after it', `${sign ? '-' : ''}${write(out)}`, undefined, 'out');
  const [lo, hi] = [R(k).mul(size), R(k + 1n).mul(size)];
  const X = (r: Rational) => 40 + (Number(r.sub(lo).div(size).toNumber())) * 240;
  return {
    ok: true, answer: `${sign ? '-' : ''}${write(out)}`, answerPlain: `${sign}${write(out)}`, steps, label: `${v.isNegative() ? '−' : ''}${shownV} to the nearest ${place}`,
    figure: (
      <svg className="fig kit-numline" viewBox="0 0 320 78" role="img" aria-label={`${shownV} between ${write(lo)} and ${write(hi)}`}>
        <line x1={28} x2={292} y1={40} y2={40} className="fig-axis" />
        {Array.from({ length: 11 }, (_, j) => <line key={j} x1={40 + j * 24} x2={40 + j * 24} y1={j % 5 ? 36 : 32} y2={j % 5 ? 44 : 48} className="fig-axis" />)}
        <text x={40} y={66} textAnchor="middle" className="fig-label">{write(lo)}</text>
        <text x={280} y={66} textAnchor="middle" className="fig-label">{write(hi)}</text>
        <text x={160} y={66} textAnchor="middle" className="fig-tick">halfway</text>
        <circle cx={X(a)} cy={40} r={5} className="kit-prime" />
        <text x={Math.min(262, Math.max(58, X(a)))} y={22} textAnchor="middle" className="fig-label">{shownV.slice(0, 12)}</text>
      </svg>
    ),
    quantities: [{ key: 'out', label: 'Rounded', symbol: 'r', value: Number(write(out)) * (sign ? -1 : 1) }],
    asks: [
      askNum({ id: 'next', teach: `Find the **${DIGIT[to]}** place. The digit just to its right decides.`, prompt: 'Which digit comes right after it?', answer: digit, why: 'Only that one digit matters.', after: `${digit}` }),
      askPick({ id: 'way', teach: '**5 or more** rounds up. **4 or less** leaves it as it is.', prompt: 'So do you round up or leave it?', options: up ? ['Round up', 'Leave it'] : ['Leave it', 'Round up'], why: `${digit} is ${up ? '5 or more' : 'less than 5'}.`, after: up ? '"up"' : '"leave it"' }),
      askNum({ id: 'out', teach: to > 0 ? 'Everything after that place turns into 0.' : 'Everything after that place goes away.', prompt: `What’s it to the nearest ${place}?`, answer: Number(write(out)) * (sign ? -1 : 1), places: Math.max(2, -to), why: `It’s closer to ${write(out)}.`, after: `${sign ? '-' : ''}${write(out)}` }),
    ],
    guide: { goal: `Round to the nearest ${place}.`, idea: 'Rounding finds the nearest “tidy” number. The digit after the one you’re keeping tells you which side you’re closer to.', plan: ['Find the place.', 'Look one digit to the right.', '5 or more: up. Less: leave it.'], watch: ['Look at one digit only. 2.449 to a whole number is 2, not 3.'], check: 'The answer should be less than half a step away from where you started.' },
  };
}

const kit: KitDef = {
  asTyped: true,
  modes: [
    {
      id: 'fractions', label: 'Fractions', title: 'Add, take away, multiply, divide and simplify',
      fields: [{ kind: 'expr', key: 'e', label: 'Fractions', placeholder: '1 1/2 + 2/3', hint: 'One fraction gets simplified. A decimal turns into a fraction.' }],
      solve: fractions,
      examples: [{ e: '3/4 + 5/6' }, { e: '1 1/2 × 2/3' }, { e: '2/3 ÷ 4/5' }, { e: '12/18' }, { e: '3 1/4 − 1 2/3' }],
      make: (r, now): Inputs => {
        const f = () => { const d = pick(r, [2, 3, 4, 5, 6, 8, 10, 12]); const t = int(r, 1, d - 1); return `${t}/${d}`; };
        const op = /[+]/.test(now.e ?? '') ? '+' : /×/.test(now.e ?? '') ? '×' : /÷/.test(now.e ?? '') ? '÷' : /[−-]/.test(now.e ?? '') ? '−' : '';
        if (!op) { const [a, b, k] = [int(r, 1, 8), int(r, 9, 13), int(r, 2, 9)]; return { e: `${a * k}/${b * k}` }; }
        const whole = /\d \d/.test(now.e ?? '');
        return { e: `${whole || op === '−' ? `${int(r, 2, 5)} ` : ''}${f()} ${op} ${whole && op !== '−' ? `${int(r, 1, 3)} ` : ''}${f()}` };
      },
    },
    {
      id: 'factors', label: 'GCF & LCM', title: 'Prime factors, what numbers share, and where they meet',
      fields: [{ kind: 'expr', key: 'list', label: 'Whole numbers', placeholder: '24, 36', hint: 'One number gets a factor tree. Two or more get a GCF and LCM.' }],
      solve: factors,
      examples: [{ list: '24, 36' }, { list: '84' }, { list: '8, 12, 30' }, { list: '97' }],
      make: (r, now) => { const many = (now.list ?? '').split(/[,\s]+/).filter(Boolean).length || 2; if (many === 1) return { list: String(int(r, 3, 60) * pick(r, [2, 3, 4, 6])) }; const g = pick(r, [2, 3, 4, 5, 6, 8, 12]); return { list: Array.from({ length: Math.min(4, many) }, () => g * int(r, 2, 11)).filter((v, j, all) => all.indexOf(v) === j).join(', ') }; },
    },
    {
      id: 'round', label: 'Rounding', title: 'To the nearest ten, whole number, tenth…',
      fields: [{ kind: 'num', key: 'v', label: 'Number', placeholder: '3.14159' }, { kind: 'choice', key: 'c_to', label: 'To the nearest', options: PLACES }],
      solve: round,
      examples: [{ v: '3.14159', c_to: '-2' }, { v: '2487', c_to: '2' }, { v: '0.6951', c_to: '-1' }],
      make: (r, now) => { const to = Number(now.c_to ?? '-1'); return { v: String(Number((int(r, 1001, 99999) * 10 ** (to - 2)).toFixed(Math.max(0, 2 - to)))), c_to: String(to) }; },
    },
    BASES,
  ],
  khan: [khan('unit', 'Fractions', 'https://www.khanacademy.org/math/arithmetic/fraction-arithmetic')],
};
export default kit;
