import type { Markup } from '../../math/markup';
import { askNum, askPick, eqn, fail, has, khan, many, n, np, num, pick, stepList, text, type Inputs, type KitDef, type KitOk } from '../kit';
import { Bars, Plot, Stack } from '../figures';
import { plain } from '../math/geo';
import { isotope, MEV, M_H, M_N, NUCLIDES, readNuclear, readNuclide, sideOf, sumOf, type NReaction, type NTerm, type Nuclide } from './nuclides';
import { Scene, T } from './sci';

/** Mass into energy: E = mc², what holds a nucleus together, and what fission and fusion give out. */

const q = (s: string): Markup => `"${s}"`;
const s4 = (v: number) => Number(v.toPrecision(4));
/** Masses keep six decimals: the answer is in the last few. */
const u6 = (v: number) => String(Number(v.toFixed(6)));
const MJ = 1.602e-13;

/** A nucleus as a little pile of protons and neutrons. */
function Pile({ x, cx, cy, R }: { x: Nuclide; cx: number; cy: number; R: number }) {
  const N = Math.max(1, Math.min(60, x.A));
  const r = Math.max(2.2, (R / Math.sqrt(N)) * 0.95);
  const prot = Math.round((N * Math.max(0, x.Z)) / Math.max(1, x.A));
  // Which ones are protons: shuffled, but the same every time.
  const mixed = new Set(Array.from({ length: N }, (_, j) => j).sort((a, b) => ((a * 0.7548777) % 1) - ((b * 0.7548777) % 1)).slice(0, prot));
  return (
    <g>
      {Array.from({ length: N }, (_, j) => {
        const d = Math.sqrt((j + 0.5) / N) * (R - r * 0.6); const a = j * 2.39996;
        const p = mixed.has(j);
        return <circle key={j} cx={cx + d * Math.cos(a)} cy={cy + d * Math.sin(a)} r={r} className="sci-fill-solid" data-tone={p ? 'coral' : 'accent'} stroke="var(--surface)" strokeWidth={0.7} />;
      })}
    </g>
  );
}

// ─── E = mc² ───────────────────────────────────────────────────────────

const KG: Record<string, number> = { g: 1e-3, kg: 1, mg: 1e-6, u: 1.6605e-27 };
const JO: Record<string, number> = { J: 1, kJ: 1e3, MJ: 1e6, MeV: MJ, 'kWh': 3.6e6 };
const C2 = 9e16;
function emc(i: Inputs): KitOk {
  const back = !has(i, 'm') && has(i, 'E');
  if (has(i, 'm') && has(i, 'E')) fail('Fill in the mass or the energy, not both.', 'E');
  if (!has(i, 'm') && !back) fail('Type a mass, or an energy to work backwards.', 'm');
  const mu = i.mU in KG ? i.mU : 'g'; const eu = i.EU in JO ? i.EU : 'J';
  const { steps, add } = stepList();
  let m: number; let E: number; let answer: Markup;
  if (back) {
    E = num(i, 'E', 'the energy', { above: 0 }) * JO[eu]; m = E / C2;
    if (eu !== 'J') add('Into joules', `E = ${n(num(i, 'E', ''))} "${eu}" ${eqn(E, 0)} "J"`, undefined, 'u');
    add('Turn it around', `m = {E/c^2} = {${n(E, 4, 0)}/(3 × 10^8)^2} ${eqn(m, 0)} "kg"`, undefined, 'x');
    const out = m / KG[mu]; answer = `m ${eqn(out, 0)} "${mu}"`; if (mu !== 'kg') add('In your unit', answer);
  } else {
    m = num(i, 'm', 'the mass', { above: 0 }) * KG[mu]; E = m * C2;
    if (mu !== 'kg') add('Into kilograms', `m = ${n(num(i, 'm', ''))} "${mu}" ${eqn(m, 0)} "kg"`, undefined, 'u');
    add('Times the speed of light, squared', `E = mc^2 = ${n(m, 4, 0)} · (3 × 10^8)^2 ${eqn(E, 0)} "J"`, 'c² is 9 × 10¹⁶, which is why a little mass is a lot of energy.', 'x');
    const out = E / JO[eu]; answer = `E ${eqn(out, 0)} "${eu}"`; if (eu !== 'J') add('In your unit', answer);
  }
  const homes = E / (3.6e6 * 10500);
  const compare = homes >= 1 ? `about ${np(Number(homes.toPrecision(2)))} homes’ electricity for a year` : E > 3.6e6 ? `about ${np(Number((E / 3.6e6 / 29).toPrecision(2)))} days of electricity for a home` : E > 1 ? 'less than a day of electricity for a home' : `${np(s4(E / MJ))} MeV: tiny, but huge for one atom`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: back ? `Mass from ${np(E / JO[eu])} ${eu}` : `Energy in ${np(m / KG[mu])} ${mu}`, caption: `That’s ${compare}.`, details: [{ label: 'In MeV', value: `${n(s4(E / MJ))}` }, { label: 'Same as burning coal', value: `${n(Number((E / 3e7).toPrecision(2)), 4, 0)} "kg"` }],
    quantities: [{ key: 'E', label: 'Energy', symbol: 'E', value: E, unit: 'J' }, { key: 'm', label: 'Mass', symbol: 'm', value: m, unit: 'kg' }],
    asks: [...((back ? eu !== 'J' : mu !== 'kg') ? [askNum({ id: 'u', teach: 'The formula wants **kilograms** and gives **joules**.', prompt: back ? 'What’s the energy in joules?' : 'What’s the mass in kilograms?', answer: back ? E : m, noise: 0, why: 'Convert first.', after: back ? `${n(E, 4, 0)} "J"` : `${n(m, 4, 0)} "kg"` })] : []), askNum({ id: 'x', teach: 'Einstein’s idea: mass **is** energy, packed very tightly. $c$ is 3 × 10⁸ m/s, and it’s squared.'.replace(/\$/g, ''), prompt: back ? 'So what mass is that, in kg?' : 'So what’s the energy, in joules?', answer: back ? m : E, noise: 0, slip: back ? [] : [[m * 3e8, 'Square the speed of light.']], why: back ? 'Divide by 9 × 10¹⁶.' : 'Times 9 × 10¹⁶.', after: answer })],
    guide: { goal: 'Turn mass into energy, or back.', idea: 'Mass and energy are the same thing in two forms. The swap rate is **c²**, a gigantic number, so a paperclip’s mass could power a town.', plan: ['Mass in kilograms.', 'Times (3 × 10⁸)².', 'That’s joules.'], watch: ['Square the 10⁸ too: it becomes 10¹⁶.', 'Only the mass that **disappears** counts, not the whole fuel.'], check: 'The answer should look absurdly big.' },
  };
}

// ─── Binding energy ────────────────────────────────────────────────────

const perNucleon = (Z: number, A: number, m: number) => ((Z * M_H + (A - Z) * M_N - m) * MEV) / A;
const CURVE = NUCLIDES.filter((x) => x.A > 1).map((x) => ({ x, y: perNucleon(x.el.z, x.A, x.m) }));
function binding(i: Inputs): KitOk {
  const x = readNuclide(text(i, 'nu', 'Type an atom, like Fe-56.'), 'nu');
  if (!x.el || x.A < 2) fail('One particle on its own has nothing to hold together. Try He-4.', 'nu');
  const typed = has(i, 'ma') ? num(i, 'ma', 'the mass', { above: 0 }) : null;
  const m = typed ?? x.mass ?? fail(`UJI doesn’t have the mass of ${x.name}. Type it in the second box, in u.`, 'ma');
  if (Math.abs(m - x.A) > 0.6) fail(`An atom of ${x.name} should weigh about ${x.A} u.`, 'ma');
  const N = x.A - x.Z;
  const parts = x.Z * M_H + N * M_N;
  const d = parts - m;
  if (d <= 0) fail('The whole can’t weigh more than its parts. Check the mass.', 'ma');
  const BE = d * MEV; const each = BE / x.A;
  const { steps, add } = stepList();
  add('What’s in it?', `"${many(x.Z, 'proton')}",  "${many(N, 'neutron')}"`, `The mass number ${x.A} minus ${x.Z}.`, 'N');
  add('Weigh the parts', `${x.Z} · 1.007825 + ${N} · 1.008665 = ${u6(parts)} "u"`, 'Using hydrogen atoms for the protons, so the electrons cancel out.', 'd');
  add('Take away the real atom', `${u6(parts)} - ${u6(m)} = ${u6(d)} "u"`, 'That’s the mass defect: mass that turned into energy when it was put together.', 'd');
  add('Into energy', `${u6(d)} · 931.5 ≈ ${n(s4(BE))} "MeV"`, '1 u of mass is 931.5 MeV.', 'BE');
  add('Share it out', `{${n(s4(BE))}/${x.A}} ≈ ${n(Number(each.toFixed(3)))} "MeV each"`, undefined, 'x');
  const answer = `${n(s4(BE))} "MeV"`;
  const best = each > 8.7;
  return {
    ok: true, answer, answerPlain: `${np(s4(BE))} MeV`, answerSize: 'xl', steps, label: `Binding energy of ${isotope(x)}`, caption: `${np(Number(each.toFixed(2)))} MeV for each particle. ${best ? 'That’s near the top: it’s one of the most stable there is.' : x.A < 56 ? 'Lighter than iron, so joining up (fusion) gives out energy.' : 'Heavier than iron, so splitting (fission) can give out energy.'}`,
    details: [{ label: 'Mass defect', value: `${u6(d)} "u"` }, { label: 'For each particle', value: `${n(Number(each.toFixed(3)))} "MeV"` }],
    figure: <Plot label="Binding energy for each particle, across the elements" x={[-6, 250]} y={[-0.6, 10]} h={210} paths={[{ pts: [...CURVE].sort((a, b) => a.x.A - b.x.A).filter((p) => p.x.A > 16 || [2, 3, 4, 6, 7, 9, 12].includes(p.x.A)).map((p): [number, number] => [p.x.A, p.y]) }]} points={[{ x: x.A, y: each, tone: 'coral', label: isotope(x) }]} xName="mass number" yName="MeV each" />,
    quantities: [{ key: 'BE', label: 'Binding energy', symbol: 'E_b', value: BE, unit: 'MeV' }, { key: 'each', label: 'For each particle', symbol: 'e', value: each, unit: 'MeV' }],
    asks: [
      askNum({ id: 'N', teach: `The number after the name is protons **and** neutrons together. ${x.el!.name} always has ${many(x.Z, 'proton')}.`, prompt: 'How many neutrons does it have?', answer: N, why: `${x.A} − ${x.Z}.`, after: `"${many(x.Z, 'proton')}",  "${many(N, 'neutron')}"` }),
      askNum({ id: 'd', teach: 'Weigh the pieces one by one, then the real atom. The real one is **lighter**. What’s missing is called the mass defect.', prompt: 'What’s the mass defect, in u?', context: `${x.Z} · 1.007825 + ${N} · 1.008665 - ${u6(m)}`, calc: `${x.Z}*1.007825+${N}*1.008665-${m}`, answer: d, places: 4, why: 'Parts minus whole.', after: `${u6(d)} "u"` }),
      askNum({ id: 'BE', teach: 'That missing mass became energy. Each u is worth **931.5 MeV**.', prompt: 'What’s the binding energy, in MeV?', calc: `${u6(d)}*931.5`, answer: BE, places: 1, why: 'Times 931.5.', after: answer }),
      askNum({ id: 'x', teach: 'To compare atoms fairly, share it between all the particles.', prompt: 'How much is that for each particle, in MeV?', answer: each, places: 1, why: `÷ ${x.A}.`, after: `${n(Number(each.toFixed(3)))} "MeV each"` }),
    ],
    guide: { goal: 'Find what holds a nucleus together.', idea: 'A nucleus weighs **less** than its parts. The missing mass left as energy when it formed, and you’d have to pay it back to pull it apart.', plan: ['Count protons and neutrons.', 'Add up their masses.', 'Subtract the real mass.', 'Times 931.5 for MeV.'], watch: ['Keep every decimal: the answer lives in the last few.', 'With **atom** masses, use hydrogen’s mass for each proton.'], check: 'It’s about 8 MeV for each particle, for nearly everything past carbon.' },
  };
}

// ─── Reactions ─────────────────────────────────────────────────────────

const RX = ['U-235 + n -> Ba-141 + Kr-92 + 3 n', 'H-2 + H-3 -> He-4 + n', 'H-2 + H-2 -> He-3 + n', 'Ra-226 -> Rn-222 + He-4', 'U-235 + n -> Xe-140 + Sr-94 + 2 n', 'H-2 + He-3 -> He-4 + p', 'C-14 -> N-14 + e-', 'Li-6 + n -> He-4 + H-3', 'U-238 -> Th-234 + He-4', 'Po-210 -> Pb-206 + He-4', 'Cs-137 -> Ba-137 + e-', 'F-18 -> O-18 + e+', 'N-14 + He-4 -> O-17 + p'];
function kindOf(r: NReaction): { name: string; why: string } {
  const big = (xs: NTerm[]) => Math.max(...xs.map((t) => t.x.A));
  const [L, R] = [r.left.reduce((s, t) => s + t.n, 0), r.right.filter((t) => t.x.A > 4).length];
  if (big(r.left) > 200 && R >= 2) return { name: 'Fission', why: 'A heavy nucleus splits into two middling ones.' };
  if (L === 1) return { name: r.right.some((t) => t.x.name === 'He-4') ? 'Alpha decay' : r.right.some((t) => t.x.name.startsWith('β')) ? 'Beta decay' : 'Decay', why: 'It falls apart by itself.' };
  if (big(r.left) <= 12 && big(r.right) >= big(r.left) && r.left.every((t) => t.x.A > 0 && t.x.name !== 'n')) return { name: 'Fusion', why: 'Light nuclei join into a heavier one.' };
  return { name: 'Nuclear reaction', why: 'One nucleus is hit by something and changes.' };
}
/** The nuclei before and after, to scale. */
function BeforeAfter({ r }: { r: NReaction }) {
  const row = (xs: NTerm[]) => xs.flatMap((t) => Array.from({ length: Math.min(4, t.n) }, () => t.x));
  const [a, b] = [row(r.left), row(r.right)];
  const top = Math.max(...[...a, ...b].map((x) => Math.max(1, x.A)));
  const R = (x: Nuclide) => Math.max(5, 34 * Math.cbrt(Math.max(1, x.A) / top) * (top < 12 ? 0.62 : 1));
  const place = (xs: Nuclide[], from: number, to: number) => { const w = xs.reduce((s, x) => s + 2 * R(x) + 8, -8); const k = Math.min(1, (to - from) / w); let at = (from + to) / 2 - (w * k) / 2; return xs.map((x) => { const r1 = R(x) * k; const cx = at + r1; at += 2 * r1 + 8 * k; return { x, cx, r1 }; }); };
  const put = (xs: Nuclide[], from: number, to: number) => place(xs, from, to).map(({ x, cx, r1 }, j) => <g key={j}>{x.A > 0 ? <Pile x={x} cx={cx} cy={52} R={r1} /> : <circle cx={cx} cy={52} r={4} className="sci-fill-solid" data-tone="green" />}<T x={cx} y={106} small>{isotope(x)}</T></g>);
  return (
    <Scene label={`${sideOf(r.left)} turns into ${sideOf(r.right)}`} w={340} h={114}>
      {put(a, 4, 134)}
      <path className="sci-line" d="M146,52 H170 M164,46 L171,52 L164,58" />
      {put(b, 184, 336)}
    </Scene>
  );
}
function react(i: Inputs): KitOk {
  const r = readNuclear(i.rx ?? '');
  const [AL, AR, ZL, ZR] = [sumOf(r.left, (x) => x.A), sumOf(r.right, (x) => x.A), sumOf(r.left, (x) => x.Z), sumOf(r.right, (x) => x.Z)];
  if (AL !== AR) fail(`The mass numbers don’t match: ${AL} on the left, ${AR} on the right.${AL > AR && (AL - AR) < 8 && ZL === ZR ? ` Maybe ${AL - AR} more neutron${AL - AR > 1 ? 's' : ''}?` : ''}`, 'rx');
  if (ZL !== ZR) fail(`The protons don’t match: ${ZL} on the left, ${ZR} on the right.`, 'rx');
  const miss = [...r.left, ...r.right].find((t) => t.x.mass === null);
  if (miss) fail(`UJI doesn’t have the mass of ${miss.x.name}, so it can’t work out the energy.`, 'rx');
  const [mL, mR] = [sumOf(r.left, (x) => x.mass!), sumOf(r.right, (x) => x.mass!)];
  const d = Number((mL - mR).toFixed(6)); const Q = d * MEV;
  const k = kindOf(r);
  const { steps, add } = stepList();
  add('Check it balances', `${AL} = ${AR},  ${ZL} = ${ZR}`, 'The mass numbers match, and so do the protons.', 'bal');
  const terms = (xs: NTerm[]) => xs.map((t) => `${t.n > 1 ? `${t.n} · ` : ''}${u6(t.x.mass!)}`).join(' + ');
  add('Mass before', `${terms(r.left)} = ${u6(mL)} "u"`, undefined, 'd');
  add('Mass after', `${terms(r.right)} = ${u6(mR)} "u"`, [...r.left, ...r.right].some((t) => t.x.name === 'β⁻') ? 'These are whole atoms, so the new electron is already counted.' : [...r.left, ...r.right].some((t) => t.x.name === 'β⁺') ? 'These are whole atoms, so a positron costs two electron masses.' : undefined, 'd');
  add('What went missing', `${u6(mL)} - ${u6(mR)} = ${u6(d)} "u"`, undefined, 'd');
  add('Into energy', `${n(d)} · 931.5 ≈ ${n(s4(Q))} "MeV"`, Q >= 0 ? 'Positive, so it gives out energy.' : 'Negative, so it needs energy put in.', 'x');
  const answer = `Q ≈ ${n(s4(Q))} "MeV"`;
  const fuel = sumOf(r.left, (x) => x.A); const perKg = (Q * MJ * 6.022e26) / fuel;
  return {
    ok: true, answer, answerPlain: `Q ≈ ${np(s4(Q))} MeV`, answerSize: 'xl', steps, label: `${sideOf(r.left)} → ${sideOf(r.right)}`, caption: `${k.name}. ${k.why}`,
    details: [{ label: 'Mass lost', value: `${u6(d)} "u"` }, { label: 'For each particle', value: `${n(Number((Q / AL).toPrecision(3)))} "MeV"` }, ...(Q > 0 ? [{ label: '1 kg of fuel gives', value: `${n(Number(perKg.toPrecision(3)))} "J"` }, { label: 'Same as burning', value: `${n(Number((perKg / 3e7 / 1000).toPrecision(2)))} "tonnes of coal"` }] : [])],
    figure: <Stack><BeforeAfter r={r} /><Bars label="Energy for each particle, next to others" items={[{ label: 'This one', value: Math.abs(Q / AL), note: `${np(Number((Q / AL).toPrecision(2)))} MeV`, lit: true }, { label: 'Uranium fission', value: 0.73, note: '0.73 MeV', tone: 'coral' as const }, { label: 'H-2 + H-3 fusion', value: 3.52, note: '3.5 MeV', tone: 'green' as const }].filter((b, j) => j === 0 || Math.abs(b.value - Math.abs(Q / AL)) > 0.02)} /></Stack>,
    quantities: [{ key: 'Q', label: 'Energy released', symbol: 'Q', value: Q, unit: 'MeV' }],
    asks: [
      askPick({ id: 'kind', teach: '**Fission** splits a heavy nucleus. **Fusion** joins light ones. **Decay** is one falling apart by itself.', prompt: `What kind is ${sideOf(r.left)} → ${sideOf(r.right)}?`, options: [k.name, ...['Fission', 'Fusion', 'Alpha decay', 'Beta decay'].filter((o) => o !== k.name)].slice(0, 3), why: k.why, after: q(k.name) }),
      askNum({ id: 'd', teach: 'Add up the masses on each side, keeping **every decimal**. A little is missing.', prompt: 'How much mass went missing, in u?', context: `${u6(mL)} - ${u6(mR)}`, calc: `${u6(mL)}-${u6(mR)}`, answer: d, places: 4, why: 'Before minus after.', after: `${u6(d)} "u"` }),
      askNum({ id: 'x', teach: 'That mass became energy: **931.5 MeV** for each u.', prompt: 'How much energy is that, in MeV?', calc: `${u6(d)}*931.5`, answer: Q, places: 1, why: 'Times 931.5.', after: answer }),
    ],
    guide: { goal: 'Find the energy from a nuclear reaction.', idea: 'Weigh everything before and after. If some mass is **gone**, it left as energy. Splitting heavy atoms and joining light ones both do it, because iron in the middle is the most tightly packed.', plan: ['Check mass numbers and protons on both sides.', 'Mass before − mass after.', 'Times 931.5.'], watch: ['Keep all the decimals.', 'Count every neutron: 3 n is three of them.'], check: 'Fission gives about 200 MeV. Fusion gives less for each reaction, but more for each gram.' },
  };
}

const readsN = (v: string): Markup | null => { try { const x = readNuclide(v); return q(`${isotope(x)}${x.el ? `  (${x.el.name}, ${many(x.Z, 'proton')}, ${many(x.A - x.Z, 'neutron')})` : ''}`); } catch { return null; } };
const readsR = (v: string): Markup | null => { try { const r = readNuclear(v); return q(`${sideOf(r.left)} → ${sideOf(r.right)}`); } catch { return null; } };
const kit: KitDef = {
  modes: [
    { id: 'emc', label: 'E = mc²', title: 'Mass into energy', solve: emc, fields: [{ kind: 'unit', key: 'm', label: 'Mass', units: Object.keys(KG) }, { kind: 'unit', key: 'E', label: 'Energy', units: Object.keys(JO) }], examples: [{ m: '1', mU: 'g' }, { E: '200', EU: 'MeV', mU: 'kg' }, { m: '1', mU: 'u', EU: 'MeV' }], make: (r): Inputs => (r() < 0.7 ? { m: String(pick(r, [0.5, 2, 3, 5, 10, 25])), mU: pick(r, ['g', 'mg', 'kg']), EU: 'J' } : { E: `${pick(r, [2, 4.5, 6, 9])}e${pick(r, [12, 13, 14, 15])}`, EU: 'J', mU: 'g' }) },
    { id: 'bind', label: 'Binding energy', title: 'What holds a nucleus together', solve: binding, fields: [{ kind: 'expr', key: 'nu', label: 'Atom', placeholder: 'Fe-56', reads: readsN }, { kind: 'num', key: 'ma', label: 'Mass, if given', optional: true, suffix: 'u' }], examples: [{ nu: 'He-4' }, { nu: 'Fe-56' }, { nu: 'U-235' }], make: (r, c) => ({ nu: pick(r, NUCLIDES.filter((x) => x.A > 1 && `${x.el.symbol}-${x.A}` !== c.nu).map((x) => `${x.el.symbol}-${x.A}`)) }) },
    { id: 'react', label: 'Fission & fusion', title: 'Energy from a reaction', solve: react, fields: [{ kind: 'expr', key: 'rx', label: 'Reaction', placeholder: 'H-2 + H-3 -> He-4 + n', reads: readsR }], examples: [{ rx: RX[0] }, { rx: RX[1] }, { rx: RX[3] }, { rx: RX[6] }], make: (r, c) => ({ rx: pick(r, RX.filter((x) => x !== c.rx)) }) },
  ],
  khan: [khan('unit', 'Physics: Nuclei', 'https://www.khanacademy.org/science/physics/quantum-physics')],
};
export default kit;
