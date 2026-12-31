import type { Markup } from '../../math/markup';
import { askNum, askPick, eqn as eqn0, fail, has, khan, n as n0, np, num, pick, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Plot } from '../figures';
import { Wave } from '../toys';
import { plain } from '../math/geo';
import { take } from './chem';
import { Scene, T } from './sci';

/** Acids and bases: pH, weak acids and bases, buffers, and titration curves. */

// Concentrations go down to 10⁻¹⁴ and below, so tiny numbers here are real.
const n = (v: number) => n0(v, 4, 1e-30);
const eqn = (v: number) => eqn0(v, 1e-30);
const p2 = (v: number) => Number(v.toFixed(2));
const lg = (v: number) => Math.log10(v);
/** The indicator-paper colour at a pH. */
const phColor = (pH: number) => { const s = ['#d1373b', '#dd5a33', '#e68a2e', '#ecb32f', '#e9d23b', '#c3cf45', '#86bd55', '#4fa865', '#3d9d8c', '#3787a8', '#3b6cb8', '#4b56b8', '#5b47ad', '#64399c', '#5f2f86']; return s[Math.round(Math.min(14, Math.max(0, pH)))]; };
const EVERYDAY: [number, string][] = [[1, 'stomach acid'], [2.4, 'lemon juice'], [2.9, 'vinegar'], [4.5, 'tomatoes'], [5, 'black coffee'], [5.6, 'rain'], [6.6, 'milk'], [7, 'pure water'], [7.4, 'blood'], [8.1, 'sea water'], [8.4, 'baking soda in water'], [10.5, 'soap'], [11.5, 'ammonia cleaner'], [12.6, 'bleach'], [13.8, 'drain cleaner']];
const near = (pH: number) => EVERYDAY.reduce((a, b) => (Math.abs(b[0] - pH) < Math.abs(a[0] - pH) ? b : a));

function Scale({ pH }: { pH: number }) {
  const X = (v: number) => 12 + (Math.min(14.5, Math.max(-0.5, v)) + 0.5) * 18.4;
  return (
    <Scene label={`pH ${np(p2(pH))} on the pH scale`} h={84}>
      {Array.from({ length: 15 }, (_, k) => <g key={k}><rect x={X(k) - 9.2} y={34} width={18.4} height={18} fill={phColor(k)} /><T x={X(k)} y={66} small>{k}</T></g>)}
      <path className="sci-line" d={`M${X(pH)},28 V56`} strokeWidth={3} />
      <T x={Math.min(276, Math.max(24, X(pH)))} y={22}>{np(p2(pH))}</T>
      <T x={24} y={81} small>acid</T><T x={150} y={81} small>neutral</T><T x={276} y={81} small>base</T>
    </Scene>
  );
}

// ─── pH ────────────────────────────────────────────────────────────────

const HAVE = [{ id: 'pH', label: 'pH' }, { id: 'pOH', label: 'pOH' }, { id: 'H', label: '[H⁺]' }, { id: 'OH', label: '[OH⁻]' }, { id: 'acid', label: 'a strong acid' }, { id: 'base', label: 'a strong base' }];
/** A strong acid (or base) this thin has fewer ions than the water does, so the water's count too: x(x − c) = 10⁻¹⁴. */
const withWater = (c: number) => (c < 1e-6 ? (c + Math.sqrt(c * c + 4e-14)) / 2 : c);

function ph(i: Inputs): KitOk {
  const from = i.c_have || 'pH';
  const v = num(i, 'x', from === 'pH' || from === 'pOH' ? `the ${from}` : 'the concentration', from === 'pH' || from === 'pOH' ? { min: -2, max: 16 } : { above: 0, max: 100 });
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const k = has(i, 'k') && (from === 'acid' || from === 'base') ? num(i, 'k', 'how many each one gives', { int: true, min: 1, max: 3 }) : 1;
  let H: number;
  let pH: number;
  const c14: Markup = 'pH + pOH = 14';
  if (from === 'pH') { pH = v; H = 10 ** -v; } else if (from === 'pOH') { pH = 14 - v; H = 10 ** -pH; } else if (from === 'H') { H = v; pH = -lg(v); } else if (from === 'acid') { H = withWater(v * k); pH = -lg(H); } else { pH = 14 + lg(withWater(v * k)); H = 10 ** -pH; }
  const faint = (from === 'acid' || from === 'base') && v * k < 1e-6;
  const OH = from === 'OH' ? v : from === 'base' ? withWater(v * k) : 1e-14 / H;
  const pOH = 14 - pH;
  if (from === 'acid') add('A strong acid splits completely', `"[H⁺]" = ${k > 1 ? `${k} · ` : ''}${n(v)} ${k > 1 ? `= ${n(v * k)} ` : ''}"M"`, k > 1 ? `Each one gives ${k} H⁺.` : 'Every one gives up its H⁺.', 'c');
  if (from === 'base') add('A strong base splits completely', `"[OH⁻]" = ${k > 1 ? `${k} · ` : ''}${n(v)} ${k > 1 ? `= ${n(v * k)} ` : ''}"M"`, k > 1 ? `Each one gives ${k} OH⁻.` : 'Every one gives up its OH⁻.', 'c');
  if (faint) add('Water’s own ions count too', `x(x - ${n(v * k)}) = 1.0 × 10^{-14}, x = ${n(from === 'acid' ? H : OH)} "M"`, `Pure water already has 1.0 × 10⁻⁷ M of ${from === 'acid' ? 'H⁺' : 'OH⁻'}. This is so little that you can’t skip the water’s share.`);
  if ((from === 'acid' || from === 'base') && k > 1) asks.push(askNum({ id: 'c', teach: 'Strong acids and bases split up **completely** in water, so the concentration comes straight from the formula.', prompt: `What’s ${from === 'acid' ? '[H⁺]' : '[OH⁻]'}?`, answer: v * k, why: `Each one gives ${k}.`, after: `${n(v * k)} "M"` }));
  if (from === 'OH' || from === 'base') {
    add('pOH', `"pOH" = -log(${n(OH)}) ${eqn(pOH)}`, undefined, 'one');
    add('Then pH', `"pH" = 14 - ${n(p2(pOH))} ≈ ${n(p2(pH))}`, 'At 25 °C they always add to 14.', 'two');
    asks.push(askNum({ id: 'one', teach: 'The **p** means “negative log of”. It turns tiny numbers into friendly ones.', prompt: 'What’s the pOH?', context: `-log(${n(OH)})`, answer: pOH, calc: `-log(${OH})`, why: '−log of [OH⁻].', after: `"pOH" ≈ ${n(p2(pOH))}` }), askNum({ id: 'two', teach: 'pH and pOH add up to 14.', prompt: 'So what’s the pH?', answer: pH, why: '14 minus the pOH.', after: `"pH" ≈ ${n(p2(pH))}` }));
  } else if (from === 'H' || from === 'acid') {
    add('pH is −log of [H⁺]', `"pH" = -log(${n(H)}) ≈ ${n(p2(pH))}`, undefined, 'one');
    add('pOH', `14 - ${n(p2(pH))} = ${n(p2(pOH))}`, undefined, 'two');
    asks.push(askNum({ id: 'one', teach: 'The **p** means “negative log of”. It turns tiny numbers into friendly ones.', prompt: 'What’s the pH?', context: `-log(${n(H)})`, answer: pH, calc: `-log(${H})`, slip: [[-pH, 'Don’t forget the minus sign in front of the log.']], why: '−log of [H⁺].', after: `"pH" ≈ ${n(p2(pH))}` }), askNum({ id: 'two', teach: 'pH and pOH add up to 14.', prompt: 'And the pOH?', answer: pOH, why: '14 minus the pH.', after: `"pOH" ≈ ${n(p2(pOH))}` }));
  } else {
    if (from === 'pOH') add('pH from pOH', `"pH" = 14 - ${n(v)} = ${n(p2(pH))}`, 'At 25 °C they always add to 14.', 'two');
    else add('pOH', `14 - ${n(v)} = ${n(p2(pOH))}`, 'At 25 °C they always add to 14.', 'two');
    add('Undo the log', `"[H⁺]" = 10^{${n(p2(-pH))}} ${eqn(H)} "M"`, 'The opposite of log is 10 to a power.', 'one');
    asks.push(askNum({ id: 'two', teach: `pH and pOH always add up to 14 at 25 °C.`, prompt: `What’s the ${from === 'pH' ? 'pOH' : 'pH'}?`, context: c14, answer: from === 'pH' ? pOH : pH, why: '14 minus the one you have.', after: from === 'pH' ? `"pOH" = ${n(p2(pOH))}` : `"pH" = ${n(p2(pH))}` }), askNum({ id: 'one', teach: 'To undo a log, raise **10 to that power**.', prompt: 'What’s [H⁺], in M? (Like 2.5e-4.)', context: `10^{${n(p2(-pH))}}`, answer: H, noise: 0, why: '10 to the minus pH.', after: `"[H⁺]" ${eqn(H)} "M"` }));
  }
  add('[OH⁻]', `{1.0 × 10^{-14}/${n(H)}} ${eqn(OH)} "M"`, '[H⁺] × [OH⁻] is always 1.0 × 10⁻¹⁴.');
  const kind = Math.abs(pH - 7) < 0.05 ? 'Neutral' : pH < 7 ? 'Acidic' : 'Basic';
  const asked = from === 'pH';
  const answer: Markup = asked ? `"[H⁺]" ${eqn(H)} "M"` : `"pH" ${Math.abs(pH - p2(pH)) < 1e-9 ? '=' : '≈'} ${n(p2(pH))}`;
  const [nv, name] = near(pH);
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `pH ${np(p2(pH))}`, caption: `${kind}${Math.abs(nv - pH) < 0.7 ? `, about like ${name}` : ''}.${faint ? ` A ${from === 'acid' ? 'strong acid' : 'strong base'} this thin barely moves the water.` : ''}`,
    details: [{ label: 'pH', value: n(p2(pH)) }, { label: 'pOH', value: n(p2(pOH)) }, { label: '[H⁺]', value: `${n(H)} "M"` }, { label: '[OH⁻]', value: `${n(OH)} "M"` }].filter((d) => !(asked ? d.label === '[H⁺]' : d.label === 'pH')),
    figure: <Scale pH={pH} />, quantities: [{ key: 'pH', label: 'pH', symbol: 'pH', value: pH }, { key: 'H', label: 'H⁺ concentration', symbol: '[H⁺]', value: H, unit: 'M' }], asks,
    guide: { goal: 'Go between pH, pOH and concentrations.', idea: 'pH counts **powers of ten**. One step down on the scale means ten times more H⁺. So pH 3 is a hundred times more acidic than pH 5.', plan: ['$pH = -log[H⁺]$, and $[H⁺] = 10^{-pH}$.', '$pH + pOH = 14$.', '[H⁺] × [OH⁻] = 1.0 × 10⁻¹⁴.'], watch: ['Low pH means **more** H⁺.', 'Bases give you OH⁻, so go through pOH.'], check: `Below 7 is acidic, above 7 is basic. This one’s ${kind.toLowerCase()}.` },
  };
}

// ─── Weak acids and bases ──────────────────────────────────────────────

interface Weak { id: string; label: string; k: number; base?: boolean; pair: string }
const WEAK: Weak[] = [
  { id: 'acetic', label: 'Acetic acid (vinegar)', k: 1.8e-5, pair: 'CH₃COOH and CH₃COO⁻' }, { id: 'hf', label: 'Hydrofluoric acid', k: 6.8e-4, pair: 'HF and F⁻' }, { id: 'formic', label: 'Formic acid', k: 1.8e-4, pair: 'HCOOH and HCOO⁻' }, { id: 'benzoic', label: 'Benzoic acid', k: 6.3e-5, pair: 'C₆H₅COOH and C₆H₅COO⁻' }, { id: 'hno2', label: 'Nitrous acid', k: 4.5e-4, pair: 'HNO₂ and NO₂⁻' }, { id: 'hclo', label: 'Hypochlorous acid', k: 3.0e-8, pair: 'HClO and ClO⁻' }, { id: 'hcn', label: 'Hydrocyanic acid', k: 4.9e-10, pair: 'HCN and CN⁻' }, { id: 'carbonic', label: 'Carbonic acid', k: 4.3e-7, pair: 'H₂CO₃ and HCO₃⁻' }, { id: 'nh4', label: 'Ammonium', k: 5.6e-10, pair: 'NH₄⁺ and NH₃' },
];
const BASES: Weak[] = [{ id: 'nh3', label: 'Ammonia', k: 1.8e-5, base: true, pair: 'NH₃ and NH₄⁺' }, { id: 'methyl', label: 'Methylamine', k: 4.4e-4, base: true, pair: 'CH₃NH₂ and CH₃NH₃⁺' }, { id: 'pyridine', label: 'Pyridine', k: 1.7e-9, base: true, pair: 'C₅H₅N and C₅H₅NH⁺' }];
const OTHER = [{ id: 'oacid', label: 'Another acid' }, { id: 'obase', label: 'Another base' }];
const ALL = [...WEAK, ...BASES];
const which = (i: Inputs): { w: Weak | null; base: boolean } => { const w = ALL.find((x) => x.id === (i.c_weak || 'acetic')) ?? null; return { w, base: w ? !!w.base : i.c_weak === 'obase' }; };
const root = (K: number, C: number) => (-K + Math.sqrt(K * K + 4 * K * C)) / 2;
function weak(i: Inputs): KitOk {
  const { w, base } = which(i);
  const C = num(i, 'C', 'the concentration', { above: 0, max: 30 });
  const ks = base ? 'K_b' : 'K_a';
  const ion = base ? '[OH⁻]' : '[H⁺]';
  const { steps, add } = stepList();
  const givenPH = !w && !has(i, 'K') && has(i, 'pH') ? num(i, 'pH', 'the pH', { min: 0, max: 14 }) : null;
  if (!w && !has(i, 'K') && givenPH === null) fail(`Give the ${base ? 'Kb' : 'Ka'}, or the pH to find it.`, 'K');
  if (givenPH !== null) {
    const x = base ? 10 ** (givenPH - 14) : 10 ** -givenPH;
    if (x >= C) fail('That pH would take more than there is. Check the numbers.', 'pH');
    const K = (x * x) / (C - x);
    add(`${ion} from the pH`, `10^{${n(p2(-(base ? 14 - givenPH : givenPH)))}} ${eqn(x)}`, base ? 'Through pOH, since it’s a base.' : undefined, 'x');
    add('Put it in', `${ks} = {x^2/C - x} = {(${n(x)})^2/${n(C)} - ${n(x)}} ${eqn(K)}`, undefined, 'k');
    return {
      ok: true, answer: `${ks} ${eqn(K)}`, answerPlain: `${base ? 'Kb' : 'Ka'} ≈ ${np(K)}`, steps, label: `${base ? 'Kb' : 'Ka'} from pH ${np(givenPH)}`, caption: `p${base ? 'Kb' : 'Ka'} = ${np(p2(-lg(K)))}.`, details: [{ label: 'Split up', value: `${n0((x / C) * 100, 3)}%` }], figure: <Scale pH={givenPH} />,
      quantities: [{ key: 'K', label: base ? 'Kb' : 'Ka', symbol: ks, value: K }],
      asks: [askNum({ id: 'x', teach: 'The pH tells you how much really split up.', prompt: `What’s ${ion}?`, answer: x, why: '10 to the minus p.', after: `x ${eqn(x)}` }), askNum({ id: 'k', teach: `${base ? 'Kb' : 'Ka'} = products over what’s left.`, prompt: `So what’s ${base ? 'Kb' : 'Ka'}?`, context: `{(${n(x)})^2/${n(C - x)}}`, answer: K, why: 'x² over C − x.', after: `${ks} ${eqn(K)}` })],
      guide: { goal: `Find ${base ? 'Kb' : 'Ka'} from the pH.`, idea: 'A weak acid only splits up a little, and the pH tells you exactly how little.', plan: ['pH → x.', '$K = {x^2/C - x}$.'], check: 'Weak ones are usually between 10⁻² and 10⁻¹².' },
    };
  }
  const K = w ? w.k : num(i, 'K', base ? 'Kb' : 'Ka', { above: 0, max: 10 });
  const rough = Math.sqrt(K * C);
  const x = root(K, C);
  const pct = (x / C) * 100;
  const ok5 = (rough / C) * 100 <= 5;
  const eq = base ? '"B + H₂O ⇌ BH⁺ + OH⁻"' : '"HA ⇌ H⁺ + A⁻"';
  add('Only a little of it splits up', eq, w ? `${w.label}: ${w.pair}.` : undefined, 'eq');
  add('Let x be how much does', `${ks} = {x · x/${n(C)} - x} = ${n(K)}`, 'It makes x of each, and uses up x.', 'eq');
  add('Try ignoring the −x', `x ≈ √{${n(K)} · ${n(C)}} ${eqn(rough)}`, `That’s ${np(Number(((rough / C) * 100).toPrecision(3)))}% of it, ${ok5 ? 'under 5%, so the shortcut is fine.' : 'over 5%, so the shortcut isn’t good enough.'}`, 'x');
  if (!ok5) add('Use the quadratic formula', `x^2 + ${n(K)}x - ${n(K * C)} = 0 "→" x ${eqn(x)}`, 'Solved exactly.', 'x');
  const shown = ok5 ? rough : x;
  const pS = -lg(shown);
  const pHs = base ? 14 - pS : pS;
  add(base ? 'pOH, then pH' : 'pH', base ? `"pOH" = -log(${n(shown)}) ≈ ${n(p2(pS))},   "pH" ≈ ${n(p2(pHs))}` : `"pH" = -log(${n(shown)}) ≈ ${n(p2(pHs))}`, undefined, 'ph');
  const strong = base ? 14 + lg(C) : -lg(C);
  return {
    ok: true, answer: `"pH" ≈ ${n(p2(pHs))}`, answerPlain: `pH ≈ ${np(p2(pHs))}`, steps, label: `pH of ${np(C)} M ${w ? w.label.replace(/ \(.*/, '').toLowerCase() : base ? 'weak base' : 'weak acid'}`, caption: `Only ${np(Number(pct.toPrecision(2)))}% of it splits up. A strong ${base ? 'base' : 'acid'} this concentrated would be pH ${np(p2(strong))}.`,
    details: [{ label: ion, value: `${n(shown)} "M"` }, { label: base ? 'Kb' : 'Ka', value: n(K) }, { label: `p${base ? 'Kb' : 'Ka'}`, value: n(p2(-lg(K))) }], figure: <Scale pH={pHs} />, quantities: [{ key: 'pH', label: 'pH', symbol: 'pH', value: pHs }],
    asks: [
      askPick({ id: 'eq', teach: `**Strong** ${base ? 'bases' : 'acids'} split up completely. **Weak** ones mostly stay whole, and settle into a balance.`, prompt: 'If x of it splits up, how much stays whole?', context: eq, options: [`${np(C)} − x`, 'x', `${np(C)} + x`], why: 'Start with all of it, take away what split.', after: `${ks} = {x^2/${n(C)} - x}` }),
      askNum({ id: 'x', teach: ok5 ? 'x is tiny next to the starting amount, so the −x hardly matters. Then it’s just a square root.' : 'This time x is too big to ignore, so use the quadratic formula.', prompt: 'What’s x? (Like 1.3e-3.)', context: ok5 ? `x ≈ √{${n(K)} · ${n(C)}}` : `x^2 + ${n(K)}x - ${n(K * C)} = 0`, answer: shown, why: 'That’s how much split up.', after: `x ≈ ${n(shown)}` }),
      askNum({ id: 'ph', teach: base ? 'For a base, x is **[OH⁻]**. So take −log for pOH, then 14 minus it.' : 'For an acid, x is **[H⁺]**.', prompt: 'What’s the pH?', answer: pHs, slip: base ? [[pS, 'That’s the pOH. Take it from 14.']] : [], why: base ? '14 − pOH.' : '−log x.', after: `"pH" ≈ ${n(p2(pHs))}` }),
    ],
    guide: { goal: `Find the pH of a weak ${base ? 'base' : 'acid'}.`, idea: 'Vinegar and battery acid are both acids, but only one eats metal. Weak ones **hold on** to their H⁺, so there’s far less of it loose in the water.', plan: [`Write ${base ? 'Kb' : 'Ka'} with x.`, 'Drop the −x if it’s under 5%.', 'x → pH.'], watch: ['A base gives [OH⁻], so its first answer is pOH.'], check: `It should be ${base ? 'between 7 and' : 'between'} ${np(p2(strong))} ${base ? '' : 'and 7'}, weaker than a strong one.`.replace(' ,', ',') },
  };
}

// ─── Buffers ───────────────────────────────────────────────────────────

const ACIDS = [...WEAK.map(({ id, label }) => ({ id, label })), { id: 'other', label: 'Something else' }];
function buffer(i: Inputs): KitOk {
  const w = WEAK.find((x) => x.id === (i.c_buf || 'acetic')) ?? null;
  const pKa = w ? -lg(w.k) : num(i, 'pKa', 'the pKa', { min: -2, max: 16 });
  const HA = has(i, 'HA') ? num(i, 'HA', 'the acid', { above: 0 }) : null;
  const A = has(i, 'A') ? num(i, 'A', 'the conjugate base', { above: 0 }) : null;
  const want = has(i, 'pHw') ? num(i, 'pHw', 'the pH', { min: 0, max: 14 }) : null;
  const { steps, add } = stepList();
  if (HA !== null && A !== null) {
    const pH = pKa + lg(A / HA);
    if (w) add('pKa', `-log(${n(w.k)}) ≈ ${n(p2(pKa))}`, `${w.label}.`);
    add('Henderson–Hasselbalch', '"pH" = "pKa" + log({"[A⁻]"/"[HA]"})', 'Any units work for the two amounts, as long as they match.', 'rule');
    add('Put in the numbers', `${n(p2(pKa))} + log({${n(A)}/${n(HA)}}) = ${n(p2(pKa))} ${A >= HA ? '+' : '-'} ${n(p2(Math.abs(lg(A / HA))))} ≈ ${n(p2(pH))}`, undefined, 'out');
    const good = Math.abs(lg(A / HA)) <= 1;
    return {
      ok: true, answer: `"pH" ≈ ${n(p2(pH))}`, answerPlain: `pH ≈ ${np(p2(pH))}`, steps, label: `Buffer pH ${np(p2(pH))}`, caption: good ? `${A > HA ? 'More base than acid, so it’s above the pKa.' : A < HA ? 'More acid than base, so it’s below the pKa.' : 'Equal amounts, so pH = pKa.'}` : 'One is more than ten times the other, so this won’t work well as a buffer.',
      details: [{ label: 'pKa', value: n(p2(pKa)) }, { label: '[A⁻] ÷ [HA]', value: n(A / HA) }, ...(w ? [{ label: 'The pair', value: `"${w.pair}"` }] : [])], figure: <BufferFig pKa={pKa} pH={pH} />, quantities: [{ key: 'pH', label: 'pH', symbol: 'pH', value: pH }],
      asks: [
        askPick({ id: 'rule', teach: 'A **buffer** is a weak acid mixed with its partner base. The acid soaks up added OH⁻, the base soaks up added H⁺, so the pH barely moves.', prompt: `There’s ${A > HA ? 'more base than acid' : A < HA ? 'more acid than base' : 'the same of each'}. So the pH is…`, options: A > HA ? ['above the pKa', 'below the pKa', 'equal to the pKa'] : A < HA ? ['below the pKa', 'above the pKa', 'equal to the pKa'] : ['equal to the pKa', 'above the pKa', 'below the pKa'], why: 'The pKa is the halfway point, and more base pushes it up.', after: '"pH" = "pKa" + log({"[A⁻]"/"[HA]"})' }),
        askNum({ id: 'out', teach: 'Base on top, acid underneath.', prompt: 'What’s the pH?', context: `${n(p2(pKa))} + log{${n(A)}/${n(HA)}}`, answer: pH, calc: `${p2(pKa)}+log(${A}/${HA})`, slip: [[pKa - lg(A / HA), 'Upside down: the base goes on top.']], why: 'The log is how many powers of ten apart they are.', after: `"pH" ≈ ${n(p2(pH))}` }),
      ],
      guide: { goal: 'Find the pH of a buffer.', idea: 'It’s a **shock absorber** for pH. Your blood uses one to stay at 7.4.', plan: ['Find the pKa.', 'log of base over acid.', 'Add them.'], watch: ['The ratio is base ÷ acid, not the other way.'], check: 'A good buffer lands within 1 of its pKa.' },
    };
  }
  if (want === null) return fail(HA === null && A === null ? 'Give how much acid and how much base there is. Or give the pH you want, to find the mix.' : 'Give the other one too, or the pH you want.', HA === null ? 'HA' : 'A');
  const r = 10 ** (want - pKa);
  add('Henderson–Hasselbalch', '"pH" = "pKa" + log({"[A⁻]"/"[HA]"})', undefined, 'rule');
  add('Get the log alone', `log({"[A⁻]"/"[HA]"}) = ${n(want)} - ${n(p2(pKa))} = ${n(p2(want - pKa))}`, undefined, 'rule');
  add('Undo the log', `{"[A⁻]"/"[HA]"} = 10^{${n(p2(want - pKa))}} ${eqn(r)}`, undefined, 'out');
  if (HA !== null || A !== null) add('So you need', HA !== null ? `"[A⁻]" = ${n(HA)} · ${n(r)} ${eqn(HA * r)}` : `"[HA]" = {${n(A!)}/${n(r)}} ${eqn(A! / r)}`);
  const answer: Markup = HA !== null ? `"[A⁻]" ${eqn(HA * r)}` : A !== null ? `"[HA]" ${eqn(A / r)}` : `{"[A⁻]"/"[HA]"} ${eqn(r)}`;
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `Buffer for pH ${np(want)}`, caption: Math.abs(want - pKa) <= 1 ? `About ${np(Number(r.toPrecision(2)))} parts base to 1 part acid.` : 'That’s more than 1 away from the pKa. Pick an acid whose pKa is closer to the pH you want.',
    details: [{ label: 'pKa', value: n(p2(pKa)) }, ...(HA !== null || A !== null ? [{ label: '[A⁻] ÷ [HA]', value: n(r) }] : [])], figure: <BufferFig pKa={pKa} pH={want} />, quantities: [...(HA !== null ? [{ key: 'A', label: 'Base needed', symbol: '[A⁻]', value: HA * r, unit: 'M' }] : A !== null ? [{ key: 'HA', label: 'Acid needed', symbol: '[HA]', value: A / r, unit: 'M' }] : []), { key: 'r', label: 'Base to acid', symbol: 'r', value: r }],
    asks: [askNum({ id: 'rule', teach: 'How far the pH is from the pKa tells you the mix.', prompt: 'What’s pH − pKa?', answer: want - pKa, why: 'That’s the log of the ratio.', after: n(p2(want - pKa)) }), askNum({ id: 'out', teach: 'Undo the log with 10 to that power.', prompt: 'So how many times more base than acid?', answer: r, why: '10 to the difference.', after: `${eqn(r)}` })],
    guide: { goal: `Mix a buffer at pH ${np(want)}.`, idea: 'Pick a weak acid whose pKa is near the pH you want, then fine-tune with the mix.', plan: ['pH − pKa.', '10 to that power is base ÷ acid.'], check: 'Equal parts gives pH = pKa.' },
  };
}
function BufferFig({ pKa, pH }: { pKa: number; pH: number }) {
  const f = (x: number) => 100 / (1 + 10 ** (pKa - x));
  const lo = Math.min(pKa - 3, pH - 0.5), hi = Math.max(pKa + 3, pH + 0.5);
  return <Plot label="How much is in the base form at each pH" x={[lo, hi]} y={[-14, 116]} curves={[{ f, tone: 'accent' }]} shade={[{ f: () => 100, from: pKa - 1, to: pKa + 1, tone: 'green' }]} points={[{ x: pH, y: f(pH), label: `pH ${np(p2(pH))}`, tone: 'coral' }]} xName="pH" yName="% base" />;
}

// ─── Titration ─────────────────────────────────────────────────────────

/** [H⁺] from the charge balance: `Ca`/`Cb` are what's in the flask now; `Ka` null for a strong acid. */
function balancePH(Ca: number, Cb: number, Ka: number | null): number {
  let [lo, hi] = [-2, 16];
  for (let k = 0; k < 70; k++) {
    const p = (lo + hi) / 2;
    const H = 10 ** -p;
    const A = Ka === null ? Ca : (Ca * Ka) / (Ka + H);
    // Positive when there's too much + charge: the pH is too low.
    if (H + Cb - A - 1e-14 / H > 0) lo = p; else hi = p;
  }
  return (lo + hi) / 2;
}
const KIND: KitField = { kind: 'choice', key: 'c_acid', label: 'The acid is', options: [{ id: 'strong', label: 'strong' }, { id: 'weak', label: 'weak' }] };
function titration(i: Inputs): KitOk {
  const weakA = i.c_acid === 'weak';
  const Ka = weakA ? num(i, 'Ka', 'its Ka', { above: 0, max: 1 }) : null;
  const Va = take(i, 'Va', { mL: (v) => v, L: (v) => v * 1000 }, 'the acid’s volume', { above: 0 }) ?? fail('Give the volume of the acid.', 'Va');
  const Cb = num(i, 'Cb', 'the base’s molarity', { above: 0, max: 30 });
  const Veq0 = has(i, 'Ve') ? num(i, 'Ve', 'the base used', { above: 0 }) : null;
  const Ca0 = has(i, 'Ca') ? num(i, 'Ca', 'the acid’s molarity', { above: 0, max: 30 }) : null;
  if (Ca0 === null && Veq0 === null) fail('Give the acid’s molarity, or how much base it took to finish.', 'Ca');
  const Ca = Ca0 ?? (Cb * Veq0!) / Va;
  const Veq = (Ca * Va) / Cb;
  // With both, "base added" is a point along the way.
  const V = Ca0 !== null && Veq0 !== null ? Veq0 : null;
  const at = (v: number) => balancePH((Ca * Va) / (Va + v), (Cb * v) / (Va + v), Ka);
  const pEq = at(Veq);
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  if (Ca0 === null) {
    add('At the end, moles of acid = moles of base', 'M_a V_a = M_b V_b', 'One H⁺ for each OH⁻.', 'eq');
    add('Solve for the acid', `M_a = {${n(Cb)} · ${n(Veq)}/${n(Va)}} ${eqn(Ca)} "M"`, 'Both volumes in mL is fine: they cancel.', 've');
    asks.push(askPick({ id: 'eq', teach: 'At the **equivalence point**, every H⁺ has met an OH⁻.', prompt: 'What’s equal there?', options: ['moles of acid and moles of base', 'the volumes', 'the molarities'], why: 'They react one to one.', after: 'M_a V_a = M_b V_b' }), askNum({ id: 've', teach: 'Put in the numbers.', prompt: 'What’s the acid’s molarity?', context: `{${n(Cb)} · ${n(Veq)}/${n(Va)}}`, answer: Ca, why: 'Moles of base used, over the acid’s volume.', after: `M_a ${eqn(Ca)} "M"` }));
  } else {
    add('Base needed to finish', `V_b = {M_a V_a/M_b} = {${n(Ca)} · ${n(Va)}/${n(Cb)}} ${eqn(Veq)} "mL"`, 'At the equivalence point, the moles match.', 've');
    asks.push(askNum({ id: 've', teach: 'At the **equivalence point**, moles of base = moles of acid. M × V on each side.', prompt: 'How many mL of base does it take?', context: `{${n(Ca)} · ${n(Va)}/${n(Cb)}}`, answer: Veq, calc: `${Ca}*${Va}/${Cb}`, why: 'M_a V_a = M_b V_b.', after: `V_b ${eqn(Veq)} "mL"` }));
  }
  add('pH before you start', weakA ? `"[H⁺]" ≈ √{${n(Ka!)} · ${n(Ca)}} "→ pH" ≈ ${n(p2(at(0)))}` : `-log(${n(Ca)}) ≈ ${n(p2(at(0)))}`);
  if (weakA) add('Halfway there, pH = pKa', `-log(${n(Ka!)}) ≈ ${n(p2(-lg(Ka!)))}`, 'Half the acid has turned into its partner base, so it’s a perfect buffer.', 'half');
  add('pH at the equivalence point', weakA ? `"only A⁻ is left, a weak base: pH" ≈ ${n(p2(pEq))}` : '"just salt and water: pH" = 7', weakA ? 'Above 7.' : undefined, 'peq');
  if (V !== null) add(`pH after ${np(V)} mL`, `"pH" ≈ ${n(p2(at(V)))}`, V < Veq * 0.9999 ? 'Some acid is still left.' : V > Veq * 1.0001 ? 'Now there’s extra base.' : 'Right at the equivalence point.');
  asks.push(askPick({ id: 'peq', teach: 'What’s left in the flask at the end decides the pH.', prompt: 'At the equivalence point, the pH is…', options: weakA ? ['above 7', 'exactly 7', 'below 7'] : ['exactly 7', 'above 7', 'below 7'], why: weakA ? 'A weak acid leaves behind a weak base.' : 'A strong acid and strong base leave only salt water.', after: `"pH" ≈ ${n(p2(pEq))}` }));
  const answer: Markup = Ca0 === null ? `M_a ${eqn(Ca)} "M"` : V !== null ? `"pH" ≈ ${n(p2(at(V)))}` : `V_b ${eqn(Veq)} "mL"`;
  const end = Math.max(Veq * 1.9, V !== null ? V * 1.1 : 0);
  return {
    ok: true, answer, answerPlain: plain(answer), steps, label: `Titration: ${plain(answer)}`, caption: Ca0 === null ? 'The molarity of the acid you started with.' : V !== null ? `After ${np(V)} mL of base. It takes ${np(Number(Veq.toPrecision(4)))} mL to finish.` : 'That much base uses up all the acid.',
    details: [{ label: 'Equivalence point', value: `${n(Veq)} "mL, pH" ${n(p2(pEq))}` }, ...(weakA ? [{ label: 'Halfway: pH = pKa', value: `${n(Veq / 2)} "mL, pH" ${n(p2(-lg(Ka!)))}` }] : []), { label: 'A good indicator', value: pEq > 8 ? '"phenolphthalein"' : pEq < 6 ? '"methyl red"' : '"bromothymol blue"' }],
    figure: <Plot label="pH as base is added" x={[-end * 0.08, end]} y={[-1.2, 14.6]} curves={[{ f: at, from: 0 }]} vlines={[{ x: Veq, label: '', tone: 'coral' }]} points={[{ x: Veq, y: pEq, label: 'equivalence', tone: 'coral' }, ...(weakA ? [{ x: Veq / 2, y: at(Veq / 2), label: 'pH = pKa' }] : []), ...(V !== null ? [{ x: V, y: at(V), label: `${np(V)} mL`, tone: 'green' as const }] : [])]} xName="mL" yName="pH" />,
    quantities: [{ key: 'Veq', label: 'Base to finish', symbol: 'V_b', value: Veq, unit: 'mL' }, { key: 'Ca', label: 'Acid molarity', symbol: 'M_a', value: Ca, unit: 'M' }], asks,
    guide: { goal: Ca0 === null ? 'Find how strong the acid was.' : 'Follow the pH as base goes in.', idea: 'Drip in base until the acid is **used up**. The pH creeps along, then suddenly jumps. That jump is how you know you’re there.', plan: ['Equivalence: $M_a V_a = M_b V_b$.', 'Weak acid: halfway, pH = pKa.', 'What’s left at the end sets the pH.'], watch: ['The equivalence point isn’t always pH 7. Only for strong with strong.'], check: 'The curve should be steepest right at the equivalence point.' },
  };
}

const kit: KitDef = {
  modes: [
    { id: 'ph', label: 'pH', title: 'pH, pOH and concentrations', solve: ph, fields: (i) => [{ kind: 'choice', key: 'c_have', label: 'You have', options: HAVE }, { kind: 'num', key: 'x', label: ({ pH: 'pH', pOH: 'pOH', H: '[H⁺]', OH: '[OH⁻]' } as Record<string, string>)[i.c_have ?? 'pH'] ?? 'Its concentration', placeholder: i.c_have && !/^p/.test(i.c_have) ? '2.5e-4' : '3.6', suffix: i.c_have && !/^p/.test(i.c_have) ? 'M' : undefined }, ...(i.c_have === 'acid' || i.c_have === 'base' ? [{ kind: 'num', key: 'k', label: i.c_have === 'acid' ? 'H⁺ from each one' : 'OH⁻ from each one', placeholder: '1', optional: true } as KitField] : [])], examples: [{ c_have: 'pH', x: '3.6' }, { c_have: 'H', x: '2.5e-4' }, { c_have: 'base', x: '0.02', k: '2' }, { c_have: 'OH', x: '0.003' }], make: (r, c) => ({ x: c.c_have === undefined || /^p/.test(c.c_have) ? (0.5 + r() * 13).toFixed(1) : `${(1 + r() * 8.9).toFixed(1)}e-${pick(r, [1, 2, 3, 4, 5])}` }), live: (i, set) => (!i.c_have || i.c_have === 'pH' ? <Wave label="pH" value={Number(i.x) || 7} min={0} max={14} step={0.1} onChange={(v) => set({ x: String(Number(v.toFixed(1))) })} format={(v) => v.toFixed(1)} /> : null) },
    { id: 'weak', label: 'Weak', title: 'The pH of a weak acid or base', solve: weak, fields: (i) => [{ kind: 'choice', key: 'c_weak', label: 'It’s', options: [...ALL.map(({ id, label }) => ({ id, label })), ...OTHER] }, { kind: 'num', key: 'C', label: 'Concentration', suffix: 'M', placeholder: '0.10' }, ...(i.c_weak === 'oacid' || i.c_weak === 'obase' ? ([{ kind: 'num', key: 'K', label: i.c_weak === 'obase' ? 'Kb' : 'Ka', placeholder: '1.8e-5' }, { kind: 'num', key: 'pH', label: 'or the pH', optional: true }] as KitField[]) : [])], examples: [{ c_weak: 'acetic', C: '0.10' }, { c_weak: 'nh3', C: '0.25' }, { c_weak: 'oacid', C: '0.10', pH: '2.87' }], make: (r) => ({ C: (0.05 + r() * 0.9).toFixed(2), K: `${(1 + r() * 8.9).toFixed(1)}e-${pick(r, [4, 5, 6])}` }) },
    { id: 'buffer', label: 'Buffers', title: 'Henderson–Hasselbalch', solve: buffer, fields: (i) => [{ kind: 'choice', key: 'c_buf', label: 'The acid', options: ACIDS }, ...(i.c_buf === 'other' ? [{ kind: 'num', key: 'pKa', label: 'pKa' } as KitField] : []), { kind: 'num', key: 'HA', label: 'Acid [HA]', placeholder: '0.20', suffix: 'M' }, { kind: 'num', key: 'A', label: 'Partner base [A⁻]', placeholder: '0.30', suffix: 'M' }, { kind: 'num', key: 'pHw', label: 'or the pH you want', optional: true }], examples: [{ c_buf: 'acetic', HA: '0.20', A: '0.30' }, { c_buf: 'acetic', pHw: '5.0', HA: '0.20' }, { c_buf: 'other', pKa: '7.2', HA: '0.1', A: '0.1' }], make: (r) => ({ HA: (0.05 + r() * 0.5).toFixed(2), A: (0.05 + r() * 0.5).toFixed(2), pKa: (3 + r() * 7).toFixed(2) }) },
    { id: 'titration', label: 'Titration', title: 'An acid titrated with a strong base', solve: titration, fields: (i) => [KIND, { kind: 'num', key: 'Ca', label: 'Acid molarity', suffix: 'M', placeholder: '0.10' }, { kind: 'unit', key: 'Va', label: 'Acid volume', units: ['mL', 'L'], placeholder: '25' }, { kind: 'num', key: 'Cb', label: 'Base molarity', suffix: 'M', placeholder: '0.10' }, { kind: 'num', key: 'Ve', label: 'Base added', suffix: 'mL', optional: true }, ...(i.c_acid === 'weak' ? [{ kind: 'num', key: 'Ka', label: 'Ka', placeholder: '1.8e-5' } as KitField] : [])], examples: [{ c_acid: 'weak', Ca: '0.10', Va: '25', Cb: '0.10', Ka: '1.8e-5' }, { c_acid: 'strong', Va: '25', Cb: '0.150', Ve: '18.4' }, { c_acid: 'strong', Ca: '0.10', Va: '50', Cb: '0.20', Ve: '10' }], make: (r) => ({ Ca: (0.05 + r() * 0.4).toFixed(2), Va: String(pick(r, [10, 20, 25, 30, 50])), Cb: (0.05 + r() * 0.4).toFixed(2), Ka: `${(1 + r() * 8.9).toFixed(1)}e-${pick(r, [4, 5, 6])}` }) },
  ],
  khan: [khan('unit', 'High school chemistry', 'https://www.khanacademy.org/science/hs-chemistry')],
};
export default kit;
