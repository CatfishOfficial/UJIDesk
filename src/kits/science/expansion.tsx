import { useState } from 'react';
import type { Ctx, PMode, TopicOk } from '../../physics/topic';
import { khan, np, type TopicKit } from '../kit';
import { Stack } from '../figures';
import { Wave } from '../toys';
import { box, clamp, eng, finite, keyOf, n3, notZero, Scene, T } from './sci';

/** Heat and materials: things growing when they warm up, and heat getting through walls and out into space. */

const TEMP = ['°C', '°F', 'K'];
/** Growth per degree, × 10⁻⁶. */
const SOLIDS = [{ id: 'aluminum', label: 'Aluminum', a: 25 }, { id: 'steel', label: 'Steel or iron', a: 12 }, { id: 'copper', label: 'Copper', a: 17 }, { id: 'brass', label: 'Brass', a: 19 }, { id: 'concrete', label: 'Concrete', a: 12 }, { id: 'glass', label: 'Glass', a: 9 }, { id: 'pyrex', label: 'Pyrex', a: 3 }, { id: 'lead', label: 'Lead', a: 29 }, { id: 'gold', label: 'Gold', a: 14 }, { id: 'other', label: 'Something else', a: 0 }];
const LIQUIDS = [{ id: 'gasoline', label: 'Gasoline', b: 950 }, { id: 'water', label: 'Water', b: 210 }, { id: 'mercury', label: 'Mercury', b: 180 }, { id: 'alcohol', label: 'Alcohol', b: 1100 }, { id: 'other', label: 'Something else', b: 0 }];
/** How well heat gets through, W/(m·K). */
const WALLS = [{ id: 'glass', label: 'Glass', k: 0.84 }, { id: 'wood', label: 'Wood', k: 0.12 }, { id: 'brick', label: 'Brick or concrete', k: 0.84 }, { id: 'wool', label: 'Fiberglass', k: 0.042 }, { id: 'air', label: 'Still air', k: 0.023 }, { id: 'ice', label: 'Ice', k: 2.2 }, { id: 'steel', label: 'Steel or iron', k: 80 }, { id: 'aluminum', label: 'Aluminum', k: 220 }, { id: 'copper', label: 'Copper', k: 390 }, { id: 'other', label: 'Something else', k: 0 }];
const names = (xs: { id: string; label: string }[]) => xs.map(({ id, label }) => ({ id, label }));
const abs0 = (c: Ctx, ...keys: string[]) => { for (const k of keys) if (c.find !== k && (c.si(k) ?? 1) < 0) return { error: 'That’s colder than absolute zero (−273.15 °C), which is as cold as anything can get.', field: k }; return null; };
const temps = [box('T1', 'Starts at T₁', TEMP, { name: 'T_1', signed: true }), box('T2', 'Ends at T₂', TEMP, { name: 'T_2', signed: true })];
const still = (c: Ctx) => (c.find !== 'T2' && c.si('T1') !== null && c.si('T1') === c.si('T2') ? { error: 'The temperature doesn’t change, so neither does the size.', field: 'T2' } : null);

const modes: PMode[] = [
  {
    id: 'len', label: 'Getting longer', title: 'ΔL = αL₀ΔT',
    choices: [{ key: 'c_solid', label: 'Made of', options: names(SOLIDS) }],
    fields: [box('dL', 'Change in length ΔL', ['mm', 'cm', 'm', 'in'], { name: 'ΔL', signed: true }), box('L0', 'Length at the start L₀', ['m', 'cm', 'km', 'ft'], { name: 'L_0' }), ...temps, box('al', 'Expansion coefficient α', ['1/K'], { name: 'α', placeholder: '12e-6', when: (i) => i.c_solid === 'other' })],
    finds: ['dL', 'T2', 'L0', 'al'],
    consts: (c) => { const s = SOLIDS.find((x) => x.id === c.choice('c_solid')); return s && s.a ? [{ name: 'α', value: `${s.a}e-6 1/K` }] : []; },
    want: ['ΔT', 'L'], out: { ΔT: 'K', L: 'L0' }, labels: { ΔT: 'Change in temperature', L: 'New length L' }, main: (c) => [{ dL: 'ΔL', T2: 'T_2', L0: 'L_0', al: 'α' }[c.find ?? 'dL']!],
    equations: (c) => (c.find === 'T2' ? ['ΔT = ΔL/(α*L_0)', 'T_2 = T_1 + ΔT', 'L = L_0 + ΔL'] : ['ΔT = T_2 - T_1', 'ΔL = α*L_0*ΔT', 'L = L_0 + ΔL']),
    check: (c) => abs0(c, 'T1', 'T2') ?? notZero(['L0', 'The length'], ['al', 'The coefficient'])(c) ?? still(c) ?? (c.find !== 'dL' && c.find !== 'T2' && (c.si('dL') ?? 1) * ((c.si('T2') ?? 0) - (c.si('T1') ?? 0)) < 0 ? { error: 'Things grow when they warm up and shrink when they cool. Check the signs.', field: 'dL' } : null),
    verdict: (s) => (s.ΔL < 0 ? 'Negative: it shrinks as it cools.' : s.L_0 > 0 ? `That’s ${np(n3((100 * s.ΔL) / s.L_0))}% longer. Small, but strong enough to buckle a track.` : null),
    assumptions: () => ['It’s free to grow, with nothing holding the ends.', 'Books give slightly different values of α.'],
    teach: { ΔT: { teach: 'Only the **change** in temperature matters: end minus start. A degree C and a kelvin are the same size.', why: '$ΔT = T_2 - T_1$.' }, ΔL: { teach: 'Longer things grow more, and so do hotter ones: $ΔL = α L_0 ΔT$.', why: 'α says how much each meter grows for each degree.' }, L: { teach: 'Add the growth to what you started with.', why: '$L = L_0 + ΔL$.' } },
    guide: () => ({ goal: 'Find how much something grows when it warms up.', idea: 'Hot particles jiggle more, so they push each other **further apart**. Every part grows by the same tiny fraction, so a long bridge grows a lot more than a ruler.', plan: ['ΔT = end − start.', 'Look up α for the material.', '$ΔL = α L_0 ΔT$.'], watch: ['ΔL comes out in the same unit as L₀. It’s usually millimeters, so convert.', 'A **hole** grows too, as if it were filled in.'], check: 'It should be a tiny part of the length: well under 1%.' }),
  },
  {
    id: 'vol', label: 'Liquids', title: 'ΔV = βV₀ΔT, and will it spill?',
    choices: [{ key: 'c_liq', label: 'Liquid', options: names(LIQUIDS) }, { key: 'c_in', label: 'In', options: [{ id: 'none', label: 'ignore the container' }, ...names(SOLIDS.filter((s) => ['glass', 'steel', 'aluminum'].includes(s.id))).map((o) => ({ ...o, label: o.label.toLowerCase() }))] }],
    fields: [box('dV', 'Change in volume ΔV', ['mL', 'L', 'm^3', 'gal'], { name: 'ΔV', signed: true }), box('V0', 'Volume at the start V₀', ['L', 'mL', 'm^3', 'gal'], { name: 'V_0' }), ...temps, box('be', 'Expansion coefficient β', ['1/K'], { name: 'β', placeholder: '950e-6', when: (i) => i.c_liq === 'other' })],
    finds: ['dV', 'T2', 'V0'],
    consts: (c) => { const l = LIQUIDS.find((x) => x.id === c.choice('c_liq')); const s = SOLIDS.find((x) => x.id === c.choice('c_in')); return [...(l && l.b ? [{ name: 'β', value: `${l.b}e-6 1/K` }] : []), ...(s ? [{ name: 'α', value: `${s.a}e-6 1/K` }] : [])]; },
    want: (c) => (c.choice('c_in') === 'none' ? ['ΔT'] : ['ΔT', 'V_c', 'V_s']), out: { ΔT: 'K', V_c: 'dV', V_s: 'dV' }, labels: { ΔT: 'Change in temperature', V_c: 'The container grows by', V_s: 'Spills over' }, main: (c) => [{ dV: 'ΔV', T2: 'T_2', V0: 'V_0' }[c.find ?? 'dV']!, ...(c.choice('c_in') === 'none' ? [] : ['V_s'])],
    equations: (c) => [...(c.find === 'T2' ? ['ΔT = ΔV/(β*V_0)', 'T_2 = T_1 + ΔT'] : ['ΔT = T_2 - T_1', 'ΔV = β*V_0*ΔT']), ...(c.choice('c_in') === 'none' ? [] : ['V_c = 3*α*V_0*ΔT', 'V_s = ΔV - V_c'])],
    check: (c) => abs0(c, 'T1', 'T2') ?? notZero(['V0', 'The volume'], ['be', 'The coefficient'])(c) ?? still(c),
    verdict: (s, c) => (c.choice('c_liq') === 'water' && Math.min(s.T_1, s.T_2) < 283 ? 'Water is odd near freezing: from 0 to 4 °C it shrinks as it warms. Don’t trust this down there.' : s.ΔV < 0 ? 'Negative: it shrinks as it cools.' : c.choice('c_in') === 'none' ? null : 'That’s if it was full to the brim.'),
    assumptions: (c) => ['It stays a liquid the whole time.', ...(c.choice('c_in') === 'none' ? [] : ['The space inside a container grows as if it were solid: 3 × α.'])],
    teach: { ΔT: { teach: 'Start with the change in temperature.', why: '$ΔT = T_2 - T_1$.' }, ΔV: { teach: 'It’s the same idea as length, with **β** for volume: $ΔV = β V_0 ΔT$.', why: 'Liquids grow a lot more than solids.' }, V_c: { teach: 'The container grows too. For a solid, the volume grows **three times** as fast as a length: 3α.', why: 'It gets longer, wider and taller.' }, V_s: { teach: 'What spills is the extra liquid that the bigger container can’t hold.', why: '$V_s = ΔV - V_c$.' } },
    guide: () => ({ goal: 'Find how much a liquid grows, and if it spills.', idea: 'Liquids grow **much more** than solids. Fill a gas tank to the top on a cold morning, and it can overflow by noon.', plan: ['ΔT = end − start.', '$ΔV = β V_0 ΔT$ for the liquid.', 'For a container, 3α in place of β.', 'Spill = liquid − container.'], watch: ['For solids, β is about 3α.', 'Water shrinks from 0 to 4 °C. That’s why ponds freeze from the top.'], check: 'The liquid should grow more than its container.' }),
  },
  {
    id: 'cond', label: 'Through a wall', title: 'Conduction: P = kAΔT/d',
    choices: [{ key: 'c_wall', label: 'Made of', options: names(WALLS) }],
    fields: [box('P', 'Heat each second P', ['W', 'kW'], { name: 'P' }), box('A', 'Area A', ['m^2', 'cm^2', 'ft^2']), box('d', 'Thickness d', ['cm', 'mm', 'm', 'in']), box('Th', 'Warm side', TEMP, { name: 'T_h', signed: true }), box('Tc', 'Cold side', TEMP, { name: 'T_c', signed: true }), box('k', 'Conductivity k', ['W/(m K)'], { when: (i) => i.c_wall === 'other' })],
    finds: ['P', 'd', 'A', 'k'],
    consts: (c) => { const w = WALLS.find((x) => x.id === c.choice('c_wall')); return [{ name: 't', value: '24 h' }, ...(w && w.k ? [{ name: 'k', value: `${w.k} W/(m K)` }] : [])]; },
    want: ['ΔT', 'E'], out: { ΔT: 'K', E: 'kWh' }, labels: { ΔT: 'Difference in temperature', E: 'Heat lost in a day' }, main: (c) => [{ P: 'P', d: 'd', A: 'A', k: 'k' }[c.find ?? 'P']!],
    equations: ['ΔT = T_h - T_c', 'P = k*A*ΔT/d', 'E = P*t'],
    check: (c) => abs0(c, 'Th', 'Tc') ?? notZero(['A', 'The area'], ['d', 'The thickness'], ['k', 'The conductivity'], ['P', 'The heat'])(c) ?? ((c.si('Th') ?? 1) <= (c.si('Tc') ?? 0) ? { error: 'Heat goes from warm to cold, so the warm side has to be hotter.', field: 'Th' } : null),
    verdict: (s) => `Twice as thick would let ${eng(s.P / 2, 'W')} through.`,
    assumptions: () => ['Both sides stay at the same temperature.', 'Real windows do better: a thin layer of still air on each side helps a lot.'],
    teach: { ΔT: { teach: 'Heat only flows because one side is **hotter**. How much hotter?', why: 'Warm side minus cold side.' }, P: { teach: 'More area or a bigger difference: more heat. Thicker: less. $P = k A ΔT / d$.', why: 'k is how easily the stuff lets heat through.' }, E: { teach: 'Watts are joules each second. There are 86,400 seconds in a day.', why: '$E = P t$.' } },
    guide: () => ({ goal: 'Find how fast heat gets through something.', idea: 'Fast particles on the warm side bump their neighbors, and the bumping passes along. Metal passes it on **quickly**, fluffy stuff full of air hardly at all.', plan: ['ΔT = warm − cold.', 'Everything in meters.', '$P = k A ΔT / d$.'], watch: ['d is on the **bottom**: thicker means less.', 'cm² to m² is ÷ 10,000.'], check: 'Metal should come out huge, and fiberglass tiny.' }),
  },
  {
    id: 'rad', label: 'Glowing', title: 'Radiation: P = eσA(T⁴ − T₀⁴)',
    fields: [box('P', 'Power given off P', ['W', 'kW', 'MW']), box('T', 'Its temperature T', ['K', '°C', '°F'], { signed: true }), box('A', 'Surface area A', ['m^2', 'cm^2', 'mm^2']), box('Ts', 'Around it T₀', ['°C', 'K', '°F'], { name: 'T_0', signed: true, optional: true, placeholder: 'empty space' }), box('e', 'Emissivity e', '', { blankMeans: '1', optional: true, placeholder: '1 (perfect)' })],
    finds: ['P', 'T', 'A'],
    consts: (c) => [{ name: 'σ', value: '5.67e-8 W/(m^2 K^4)' }, { name: 'b', value: '2.898e-3 m K' }, ...(c.si('Ts') === null ? [{ name: 'T_0', value: '0 K' }] : [])],
    want: ['λ_m'], out: { λ_m: 'nm' }, labels: { λ_m: 'Glows brightest at' }, main: (c) => [{ P: 'P', T: 'T', A: 'A' }[c.find ?? 'P']!],
    equations: (c) => [c.find === 'T' ? 'T = (P/(e*σ*A) + T_0^4)^(1/4)' : 'P = e*σ*A*(T^4 - T_0^4)', 'λ_m = b/T'],
    check: (c) => abs0(c, 'T', 'Ts') ?? notZero(['A', 'The area'], ['e', 'The emissivity'])(c) ?? ((c.si('e') ?? 0) > 1 ? { error: 'Emissivity goes from 0 (a mirror) to 1 (perfectly black).', field: 'e' } : null),
    verdict: (s) => (s.P < 0 ? 'Negative: its surroundings are hotter, so it’s warming up.' : s.T < 700 ? 'Too cool to see glowing. This light is infrared, like what a heat camera sees.' : s.T < 1300 ? 'Hot enough to glow a dull red.' : s.T < 3500 ? 'It glows orange to yellow.' : s.T < 7000 ? 'White hot, like the sun.' : 'Bluish white, like the hottest stars.'),
    assumptions: () => ['Only the heat that leaves as light, not through the air or by touch.'],
    teach: { P: { teach: 'Everything warm gives off light, and it goes up with the temperature to the **fourth power**. Twice as hot (in kelvin) is 16 times the power.', why: '$P = e σ A (T^4 - T_0^4)$.' }, λ_m: { teach: 'Hotter things glow with **shorter** waves: red first, then white, then blue.', why: 'Wien’s law: $λ = b / T$.' } },
    guide: () => ({ goal: 'Find how much heat something gives off as light.', idea: 'Everything warm glows. You do too, in **infrared**. Things around it glow back, so what counts is the difference.', plan: ['Temperatures in kelvin.', 'Raise each to the 4th power, then subtract.', 'Times e, σ and the area.'], watch: ['Use **kelvin**, or the 4th power goes badly wrong.', 'Subtract after the 4th power, not before.'], check: 'A person gives off around 100 W in a cool room.' }),
  },
];

const warm = (t: number) => `color-mix(in oklab, var(--coral) ${Math.round(100 * clamp(t, 0, 1))}%, var(--accent))`;
const degC = (k: number) => `${np(Number((k - 273.15).toFixed(k - 273.15 > 99 ? 0 : 1)))} °C`;
/** A bar that grows as the slider warms it, drawn many times bigger than life. */
function Growing({ s, size = (v) => eng(v, 'm') }: { s: Record<string, number>; size?: (v: number) => string }) {
  const [t, setT] = useState(1);
  const Tk = s.T_1 + t * (s.T_2 - s.T_1);
  const [L0, W] = [200, 320];
  const grow = 60 * t * Math.sign(s.ΔL);
  const start = s.ΔL < 0 ? 250 : L0;
  const hot = s.T_2 > s.T_1 ? t : 1 - t;
  return (
    <Stack>
      <Scene label={`The bar at ${degC(Tk)}, ${size(Math.abs(s.ΔL * t))} ${s.ΔL < 0 ? 'smaller' : 'bigger'}`} w={W} h={104}>
        <path className="sci-line" d="M20,18 V86" strokeWidth={3} />
        <rect x={21} y={38} width={start} height={26} rx={4} fill="none" className="sci-line is-faint is-dash" />
        <rect x={21} y={38} width={start + grow} height={26} rx={4} style={{ fill: warm(hot) }} />
        <path className="sci-line is-faint" d={`M${21 + start},30 V84`} />
        <T x={21 + start + grow / 2} y={26}>{`${s.ΔL < 0 ? '−' : '+'}${size(Math.abs(s.ΔL * t))}`}</T>
        <T x={21 + Math.min(start, start + grow) / 2} y={84}>{degC(Tk)}</T>
      </Scene>
      <Wave label="Warm it up" value={t} min={0} max={1} step={0.01} onChange={setT} format={() => degC(Tk)} tone="coral" />
      <p className="kit-note">The change is drawn about {np(Number((60 / start / Math.abs(s.ΔL / s.L_0)).toPrecision(1)))} times bigger than it is.</p>
    </Stack>
  );
}
/** Heat going through a wall; the slider makes the wall thicker. */
function Wall({ s }: { s: Record<string, number> }) {
  const [f, setF] = useState(1);
  const P = s.P / f;
  const w = 30 + 34 * f;
  const x0 = 160 - w / 2;
  const speed = clamp(900 * f, 300, 3600);
  return (
    <Stack>
      <Scene label={`${eng(P, 'W')} goes through the wall`} w={320} h={132}>
        <defs><linearGradient id="exp-wall"><stop offset="0" stopColor="var(--coral)" stopOpacity="0.75" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0.6" /></linearGradient></defs>
        <rect x={x0} y={8} width={w} height={96} rx={4} fill="url(#exp-wall)" />
        {[30, 56, 82].map((y) => <path key={y} className="sci-flow" d={`M60,${y} H260`} style={{ animationDuration: `${speed}ms` }} />)}
        <T x={34} y={50} >{degC(s.T_h)}</T>
        <T x={288} y={50}>{degC(s.T_c)}</T>
        <T x={160} y={124}>{eng(P, 'W')}</T>
      </Scene>
      <Wave label="Thickness" value={f} min={0.5} max={4} step={0.05} onChange={setF} format={(v) => eng(s.d * v, 'm')} />
    </Stack>
  );
}
/** Roughly the colour of something glowing at a temperature. */
const glow = (t: number) => (t < 700 ? 'color-mix(in oklab, var(--surface-3) 70%, #7a2a1a)' : t < 1100 ? '#a81f0c' : t < 1500 ? '#e2470f' : t < 2200 ? '#ff8a2b' : t < 3500 ? '#ffc067' : t < 5500 ? '#ffe9bf' : t < 7000 ? '#fff8ec' : '#cfe0ff');
function Glowing({ s }: { s: Record<string, number> }) {
  const c = glow(s.T);
  return (
    <Scene label={`Something glowing at ${np(n3(s.T))} K`} w={320} h={132}>
      <defs><radialGradient id="exp-glow"><stop offset="0.35" stopColor={c} /><stop offset="0.5" stopColor={c} stopOpacity={s.T < 700 ? 0.1 : 0.45} /><stop offset="1" stopColor={c} stopOpacity="0" /></radialGradient></defs>
      <circle cx={160} cy={58} r={56} fill="url(#exp-glow)" />
      <circle cx={160} cy={58} r={24} fill={c} stroke="var(--ink-3)" strokeOpacity={0.35} />
      <T x={160} y={126}>{`${np(Math.round(s.T))} K`}</T>
    </Scene>
  );
}
function Figure({ r }: { r: TopicOk }) {
  const s = r.si;
  if (r.mode.id === 'len') return finite(s.ΔL, s.T_1, s.T_2, s.L_0) && s.ΔL !== 0 ? <Growing key={keyOf(r)} s={s} /> : null;
  if (r.mode.id === 'vol') return finite(s.ΔV, s.V_0, s.T_1, s.T_2) && s.ΔV !== 0 ? <Growing key={keyOf(r)} s={{ ...s, ΔL: s.ΔV, L_0: s.V_0 }} size={(v) => eng(v * 1000, 'L')} /> : null;
  if (r.mode.id === 'cond') return finite(s.P, s.T_h, s.T_c, s.d) ? <Wall key={keyOf(r)} s={s} /> : null;
  return finite(s.T) ? <Glowing s={s} /> : null;
}

const kit: TopicKit = {
  topic: { id: 'expansion', title: 'Heat & materials', khan: [khan('unit', 'Thermodynamics', 'https://www.khanacademy.org/science/physics/thermodynamics')], modes },
  examples: [
    { mode: 'len', find: 'dL', c_solid: 'steel', L0: '30', T1: '10', T2: '40' },
    { mode: 'len', find: 'T2', c_solid: 'aluminum', dL: '5', L0: '4', T1: '20' },
    { mode: 'len', find: 'al', c_solid: 'other', dL: '1.7', L0: '1', T1: '0', T2: '100' },
    { mode: 'vol', find: 'dV', c_liq: 'gasoline', c_in: 'steel', V0: '60', T1: '10', T2: '35' },
    { mode: 'vol', find: 'dV', c_liq: 'mercury', c_in: 'none', V0: '2', V0U: 'mL', T1: '20', T2: '100' },
    { mode: 'cond', find: 'P', c_wall: 'glass', A: '2', d: '4', dU: 'mm', Th: '20', Tc: '15' },
    { mode: 'cond', find: 'd', c_wall: 'wool', A: '20', P: '80', Th: '21', Tc: '-4' },
    { mode: 'rad', find: 'P', T: '34', TU: '°C', A: '1.8', Ts: '20', e: '0.97' },
    { mode: 'rad', find: 'T', P: '60', A: '30', AU: 'mm^2' },
  ],
  figure: (r) => <Figure r={r} />,
};
export default kit;
