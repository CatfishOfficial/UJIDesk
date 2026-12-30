import type { Markup } from '../../math/markup';
import { askNum, askPick, eqn, fail, has, int, khan, n, np, num, pick, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot } from '../figures';
import { Wave } from '../toys';
import { plain } from '../math/geo';

/** Radiometric dating: how old something is from what's left, or what will be left after a while. */

const ISO = [
  { id: 'c14', label: 'Carbon-14', h: 5730, to: 'nitrogen-14', good: 'things that were alive, up to about 50,000 years' },
  { id: 'k40', label: 'Potassium-40', h: 1.25e9, to: 'argon-40', good: 'volcanic rock' },
  { id: 'u235', label: 'Uranium-235', h: 7.04e8, to: 'lead-207', good: 'old rock' },
  { id: 'u238', label: 'Uranium-238', h: 4.47e9, to: 'lead-206', good: 'the oldest rock there is' },
  { id: 'th232', label: 'Thorium-232', h: 1.4e10, to: 'lead-208', good: 'very old rock' },
  { id: 'rb87', label: 'Rubidium-87', h: 4.88e10, to: 'strontium-87', good: 'very old rock' },
  { id: 'other', label: 'Another one', h: 0, to: 'the daughter', good: '' },
];
const YEARS: Record<string, number> = { years: 1, thousand: 1e3, million: 1e6, billion: 1e9 };
const YU = Object.keys(YEARS);
/** 17190 → "17,190 years", 1.25e9 → "1.25 billion years". */
function span(v: number, sig = 4): { m: Markup; plain: string } {
  const [f, w] = v >= 1e9 ? [1e9, ' billion'] : v >= 1e6 ? [1e6, ' million'] : [1, ''];
  const x = Number((v / f).toPrecision(sig));
  const s = x.toLocaleString('en-US', { maximumFractionDigits: 6 });
  return { m: `"${s}${w} years"`, plain: `${s}${w} years` };
}
const timeIn = (i: Inputs, key: string, what: string) => num(i, key, what, { min: 0 }) * (YEARS[i[`${key}U`]] ?? 1);
function isotope(i: Inputs): { name: string; to: string; h: number; good: string } {
  const it = ISO.find((x) => x.id === i.c_iso) ?? ISO[0];
  if (it.id !== 'other') return { name: it.label.toLowerCase(), to: it.to, h: it.h, good: it.good };
  const h = timeIn(i, 'h', 'the half-life');
  if (!h) fail('The half-life has to be more than 0.', 'h');
  return { name: 'the parent', to: it.to, h, good: '' };
}

function Decay({ h, t, f }: { h: number; t: number; f: number }) {
  const c = t / h;
  const end = Math.max(4, Math.ceil(c) + 0.6);
  const word = ['all of it', 'half', 'a quarter', 'an eighth', 'a sixteenth'];
  const pct = (v: number) => `${np(Number((v * 100).toPrecision(3)))}%`;
  const marks = [0, 1, 2, 3, 4].filter((k) => k <= end - 0.3 && Math.abs(k - c) > 0.35);
  return <Plot label={`${pct(f)} left after ${np(Number(c.toPrecision(3)))} half-lives`} x={[-end * 0.06, end]} y={[-8, 112]} curves={[{ f: (x) => 100 * 0.5 ** x, from: 0 }]} shade={[{ f: (x) => 100 * 0.5 ** x, from: 0, to: c }]} points={[...marks.map((k) => ({ x: k, y: 100 * 0.5 ** k, label: word[k] })), { x: c, y: f * 100, label: `${pct(f)} left`, tone: 'coral' as const }]} xName="half-lives" />;
}

/** The percent left after x years, for a graph. */
const curve = (h: number, t: number, f: number): KitOk['graph'] => ({ text: `y = 100(1/2)^(x/${h}) {x >= 0}`, points: [[0, 100], [h, 50], [Number(t.toPrecision(6)), Number((f * 100).toPrecision(6))]] });

/** The share of the parent that's left, from a percent, a ratio or two amounts. */
function left(i: Inputs): { f: number; say?: Markup; note?: string } {
  if (i.c_have === 'ratio') {
    const [p, d] = [num(i, 'pa', 'the parent atoms', { above: 0 }), num(i, 'da', 'the daughter atoms', { min: 0 })];
    return { f: p / (p + d), say: `{${n(p)}/${n(p)} + ${n(d)}} ${eqn(p / (p + d))}`, note: 'Every daughter atom used to be a parent, so together they’re what it started with.' };
  }
  if (i.c_have === 'amount') {
    const [now, start] = [num(i, 'now', 'the amount now', { above: 0 }), num(i, 'was', 'the starting amount', { above: 0 })];
    if (now > start) fail('There can’t be more now than there was at the start.', 'now');
    return { f: now / start, say: `{${n(now)}/${n(start)}} ${eqn(now / start)}`, note: 'What’s left, over what there was.' };
  }
  return { f: num(i, 'pct', 'the percent left', { above: 0, max: 100 }) / 100 };
}
function age(i: Inputs): KitOk {
  const iso = isotope(i);
  const { f, say, note } = left(i);
  const k = Math.log2(1 / f);
  const whole = Math.abs(k - Math.round(k)) < 1e-6;
  const c = whole ? Math.round(k) : k;
  const t = c * iso.h;
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  if (say) { add('What share is left?', say, note, 'f'); asks.push(askNum({ id: 'f', teach: i.c_have === 'ratio' ? 'The daughter atoms used to be parents. So the start was **both added together**.' : 'Compare what’s left with what there was.', prompt: 'What fraction of the parent is left?', answer: f, slip: i.c_have === 'ratio' ? [[num(i, 'pa', '') / Math.max(1e-9, num(i, 'da', '')), 'That’s parent over daughter. The start was parent plus daughter.']] : [], why: note!, after: say })); }
  if (whole && c <= 8) { add('How many half-lives is that?', c === 0 ? '0' : `${Array.from({ length: c + 1 }, (_, j) => (j === 0 ? '1' : `{1/${2 ** j}}`)).join(' → ')}`, c ? `Cut in half ${c === 1 ? 'once' : `${c} times`}.` : 'None of it has decayed.', 'k'); }
  else add('How many half-lives is that?', `{ln(${n(f)})/ln(0.5)} ${eqn(k)}`, 'Solve (½)^k = what’s left, with a log.', 'k');
  add('Times the half-life', `t = ${n(c)} · ${span(iso.h).m} ${whole ? '=' : '≈'} ${span(t).m}`, undefined, 't');
  asks.push(askNum({ id: 'k', teach: whole ? 'Keep cutting in half until you get there: 1, ½, ¼, ⅛…' : 'It isn’t a neat number of halvings, so use a log: ln(share left) ÷ ln(½).', prompt: 'How many half-lives have gone by?', calc: `ln(${f})/ln(0.5)`, answer: c, why: whole ? 'Count the halvings.' : 'The log finds the power.', after: `${n(c)} "half-lives"` }), askPick({ id: 't', teach: 'Each half-life takes the same time.', prompt: 'So how old is it?', context: `${n(c)} · ${span(iso.h).m}`, options: [span(t || iso.h).plain, span(iso.h * (c + 1)).plain, span(iso.h / 2).plain].map((x, j) => (j === 0 && t === 0 ? 'brand new' : x)), why: 'Half-lives × how long one takes.', after: span(t).m }));
  const out = span(t);
  return {
    ok: true, answer: `t ${whole ? '=' : '≈'} ${out.m}`, answerPlain: `t ${whole ? '=' : '≈'} ${out.plain}`, steps, label: `Age from ${iso.name}, ${np(Number((f * 100).toPrecision(3)))}% left`, caption: i.c_iso === 'c14' && t > 50000 ? 'That’s older than carbon-14 can really measure: past 50,000 years there’s too little left.' : iso.good ? `${iso.name.charAt(0).toUpperCase() + iso.name.slice(1)} is good for ${iso.good}.` : `${np(Number(c.toPrecision(3)))} half-lives.`,
    details: [{ label: 'Half-lives', value: n(Number(c.toPrecision(4))) }, { label: 'Half-life', value: span(iso.h).m }, { label: 'Parent to daughter', value: f === 1 ? '"no daughter yet"' : `1 : ${n(Number(((1 - f) / f).toPrecision(3)))}` }],
    figure: <Decay h={iso.h} t={t} f={f} />, graph: curve(iso.h, t, f),
    quantities: [{ key: 't', label: 'Age', symbol: 't', value: t, unit: 'yr' }],
    asks,
    guide: { goal: 'Work out how old something is.', idea: `Radioactive atoms are a clock. In each half-life, **half** of what’s left turns into something else (${iso.name} into ${iso.to}). Count the halvings and you know the time.`, plan: ['What share of the parent is left?', 'How many halvings is that?', 'Multiply by the half-life.'], watch: ['After two half-lives a quarter is left, not zero.', 'With a ratio, the start is parent **plus** daughter.'], check: `${np(Number((f * 100).toPrecision(3)))}% left is ${f > 0.5 ? 'more than half, so it’s younger than one half-life' : f === 0.5 ? 'exactly half, so it’s one half-life old' : 'under half, so it’s older than one half-life'}.` },
  };
}
function remain(i: Inputs): KitOk {
  const iso = isotope(i);
  const t = timeIn(i, 't', 'the time');
  const c = t / iso.h;
  const f = 0.5 ** c;
  const start = has(i, 'was') ? num(i, 'was', 'the starting amount', { above: 0 }) : null;
  const { steps, add } = stepList();
  add('How many half-lives?', `{${span(t).m}/${span(iso.h).m}} ${eqn(c)}`, undefined, 'k');
  add('Cut in half that many times', `(0.5)^{${n(c)}} ${eqn(f)} = ${n(Number((f * 100).toPrecision(4)))}%`.replace('= ', exactPct(f) ? '= ' : '≈ '), undefined, 'f');
  const amt = start ? start * f : null;
  if (amt !== null) add('Of what you started with', `${n(start!)} · ${n(f)} ${eqn(amt)}`, undefined, 'a');
  const p = Number((f * 100).toPrecision(4));
  const answer = amt !== null ? `${eqn(amt).replace(/^[=≈] /, (m) => (m[0] === '≈' ? '≈ ' : ''))} "left"` : `${exactPct(f) ? '' : '≈ '}${n(p)}% "left"`;
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `${iso.name.charAt(0).toUpperCase() + iso.name.slice(1)} after ${span(t).plain}`, caption: `${np(Number(c.toPrecision(3)))} half-lives. The rest turned into ${iso.to}.`,
    details: [{ label: 'Share left', value: `${n(p)}%` }, { label: 'Half-life', value: span(iso.h).m }],
    figure: <Decay h={iso.h} t={t} f={f} />, graph: curve(iso.h, t, f),
    quantities: [...(amt !== null ? [{ key: 'left', label: 'Amount left', symbol: 'N', value: amt }] : []), { key: 'share', label: 'Share left', value: f * 100, unit: '%' }],
    asks: [
      askNum({ id: 'k', teach: 'See how many half-lives fit in the time.', prompt: 'How many half-lives is that?', answer: c, why: 'Time ÷ half-life.', after: `${n(c)}` }),
      askNum({ id: 'f', teach: 'Every half-life cuts it in half, so multiply by ½ that many times.', prompt: 'What percent is left?', context: `(0.5)^{${n(c)}}`, calc: `100*0.5^${Number(c.toPrecision(6))}`, answer: f * 100, places: 1, slip: [[(1 - f) * 100, 'That’s how much decayed. What’s left?'], [f, 'That’s the fraction. Turn it into a percent.']], why: '½ to the number of half-lives.', after: `${n(p)}%` }),
      ...(amt !== null ? [askNum({ id: 'a', teach: 'Take that share of the starting amount.', prompt: 'So how much is left?', answer: amt, why: 'The start × the share left.', after: `${eqn(amt)}` })] : []),
    ],
    guide: { goal: 'Work out how much is left after a while.', idea: 'It never runs out all at once. Each half-life takes away **half of what’s left**, so it drops fast at first and then slower and slower.', plan: ['Time ÷ half-life.', '½ to that power.', 'Times the starting amount, if you have one.'], watch: ['Don’t subtract the same amount each time.'], check: `Less than one half-life means more than half left.` },
  };
}
const exactPct = (f: number) => Math.abs(f * 100 - Number((f * 100).toPrecision(4))) < 1e-9;

const isoFields = (i: Inputs): KitField[] => [{ kind: 'choice', key: 'c_iso', label: 'Which clock', options: ISO.map(({ id, label }) => ({ id, label })) }, ...(i.c_iso === 'other' ? [{ kind: 'unit', key: 'h', label: 'Its half-life', units: YU } as KitField] : [])];
const HAVE = [{ id: 'pct', label: 'percent left' }, { id: 'ratio', label: 'parent and daughter' }, { id: 'amount', label: 'amounts' }];
const kit: KitDef = {
  modes: [
    { id: 'age', label: 'How old?', title: 'The age, from what’s left', solve: age, live: (i, set) => ((i.c_have || 'pct') === 'pct' ? <Wave label="Parent left" value={Number(i.pct) || 0} min={1} max={100} format={(v) => `${np(v)}%`} onChange={(v) => set({ pct: String(v) })} /> : null), fields: (i) => [...isoFields(i), { kind: 'choice', key: 'c_have', label: 'You have', options: HAVE }, ...((i.c_have || 'pct') === 'pct' ? [{ kind: 'num', key: 'pct', label: 'Parent left', suffix: '%' } as KitField] : i.c_have === 'ratio' ? [{ kind: 'num', key: 'pa', label: 'Parent' } as KitField, { kind: 'num', key: 'da', label: 'Daughter' } as KitField] : [{ kind: 'num', key: 'now', label: 'Amount now' } as KitField, { kind: 'num', key: 'was', label: 'Amount at the start' } as KitField])], examples: [{ c_iso: 'c14', pct: '12.5', c_have: 'pct' }, { c_iso: 'k40', c_have: 'ratio', pa: '1', da: '3' }, { c_iso: 'c14', pct: '30', c_have: 'pct' }, { c_iso: 'other', h: '8', hU: 'million', c_have: 'amount', now: '5', was: '40' }], make: (r, c): Inputs => (c.c_have === 'ratio' ? { c_iso: pick(r, ['k40', 'u235', 'u238']), pa: '1', da: String(pick(r, [1, 3, 7, 0.5, 2])) } : c.c_have === 'amount' ? { c_iso: 'c14', now: String(int(r, 1, 9) * 5), was: String(int(r, 5, 20) * 10) } : { c_iso: pick(r, ISO.slice(0, 5)).id, pct: String(pick(r, [50, 25, 12.5, 6.25, 80, 60, 40, 10])) }) },
    { id: 'left', label: 'How much is left?', title: 'What remains after some time', solve: remain, fields: (i) => [...isoFields(i), { kind: 'unit', key: 't', label: 'Time gone by', units: YU }, { kind: 'num', key: 'was', label: 'Starting amount', optional: true }], examples: [{ c_iso: 'c14', t: '11460', was: '80' }, { c_iso: 'u238', t: '2', tU: 'billion' }], make: (r, c): Inputs => { const it = ISO.find((x) => x.id === c.c_iso && x.h) ?? ISO[0]; const u = it.h > 1e8 ? 'billion' : 'years'; return { c_iso: it.id, t: u === 'years' ? String(int(r, 3, 60) * 500) : String(Number(((it.h / 1e9) * (0.3 + r() * 3)).toPrecision(2))), tU: u, was: String(int(r, 2, 20) * 10) }; } },
  ],
  khan: [khan('unit', 'Exponential growth & decay', 'https://www.khanacademy.org/math/algebra/x2f8bb11595b61c86:exponential-growth-decay')],
};
export default kit;
