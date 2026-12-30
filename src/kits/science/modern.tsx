import type { Ctx, PMode, TopicOk } from '../../physics/topic';
import { khan, type TopicKit } from '../kit';
import { Arrow, Plot } from '../figures';
import { box, colorName, CONST, eng, finite, lightColor, notZero, Scene, sci, T } from './sci';

/** Quantum basics: photons, the photoelectric effect, matter waves, and the hydrogen atom. */

const LAM = ['nm', 'µm', 'pm', 'm'];
const FREQ = ['THz', 'GHz', 'Hz'];
const EV = ['eV', 'keV', 'J'];
const HC = [CONST.h, CONST.c];
const METALS = [{ id: 'na', label: 'Sodium', W: 2.28 }, { id: 'k', label: 'Potassium', W: 2.3 }, { id: 'cs', label: 'Cesium', W: 2.1 }, { id: 'zn', label: 'Zinc', W: 4.3 }, { id: 'cu', label: 'Copper', W: 4.7 }, { id: 'pt', label: 'Platinum', W: 6.35 }, { id: 'other', label: 'Something else', W: 0 }];
const phi = (c: Ctx) => { const m = METALS.find((x) => x.id === c.choice('c_metal')); return m && m.W ? m.W * 1.602e-19 : c.si('phi'); };
const THINGS = [{ id: 'electron', label: 'An electron', m: '9.109e-31 kg' }, { id: 'proton', label: 'A proton', m: '1.673e-27 kg' }, { id: 'neutron', label: 'A neutron', m: '1.675e-27 kg' }, { id: 'other', label: 'Something else', m: '' }];
const kind = (lam: number) => { const nm = lam * 1e9; return nm < 0.01 ? 'gamma rays' : nm < 10 ? 'X-rays' : nm < 380 ? 'ultraviolet' : nm <= 750 ? `${colorName(nm)} light` : nm < 1e6 ? 'infrared' : nm < 1e9 ? 'microwaves' : 'radio waves'; };
const SERIES: Record<number, string> = { 1: 'Lyman', 2: 'Balmer', 3: 'Paschen', 4: 'Brackett', 5: 'Pfund' };

const modes: PMode[] = [
  {
    id: 'photon', label: 'Photons', title: 'The energy of one packet of light',
    fields: [box('E', 'Energy E', EV), box('lam', 'Wavelength λ', LAM, { name: 'λ', optional: true, placeholder: 'this one' }), box('f', 'Frequency f', FREQ, { optional: true, placeholder: 'or this one' })],
    finds: ['E', 'lam', 'f'],
    consts: HC,
    want: (c) => [...(c.find !== 'f' && c.si('f') === null ? ['f'] : []), ...(c.find !== 'lam' && c.si('lam') === null ? ['λ'] : []), ...(c.find !== 'E' && c.si('E') === null ? ['E'] : []), 'p'],
    out: { E: 'E', λ: 'lam', f: 'f', p: 'kg m/s' }, labels: { p: 'Momentum p' }, main: (c) => [{ E: 'E', lam: 'λ', f: 'f' }[c.find ?? 'E']!],
    equations: (c) => [...(c.si('E') !== null ? ['f = E/h', 'λ = c/f'] : c.si('lam') !== null ? ['f = c/λ', 'E = h*f'] : ['λ = c/f', 'E = h*f']), 'p = h/λ'],
    check: (c) => {
      const got = ['E', 'lam', 'f'].filter((k) => k !== c.find && c.si(k) !== null);
      if (!got.length) return { error: c.find === 'E' ? 'Give the wavelength or the frequency.' : 'Give one of the others.', field: c.find === 'E' ? 'lam' : 'E' };
      // Two are fine when they agree.
      const [E, l, f] = [c.si('E'), c.si('lam'), c.si('f')];
      const hz = [E === null || c.find === 'E' ? null : E / 6.626e-34, l === null || c.find === 'lam' ? null : 2.998e8 / l, c.find === 'f' ? null : f].filter((x): x is number => x !== null);
      if (hz.some((x) => Math.abs(x / hz[0] - 1) > 0.01)) return { error: 'Those two don’t belong to the same light. One is enough: clear the other one.', field: got[1] };
      return notZero(['E', 'The energy'], ['lam', 'The wavelength'], ['f', 'The frequency'])(c);
    },
    verdict: (s) => `That’s ${kind(s.λ)}.`,
    assumptions: () => ['In empty space, where light goes 3.00 × 10⁸ m/s.'],
    teach: { f: { teach: 'Speed = frequency × wavelength, and light’s speed never changes: $f = c / λ$.', why: 'Short waves come more often.' }, E: { teach: 'Light comes in packets called **photons**. Each carries $E = h f$.', why: 'h is Planck’s constant, a tiny 6.63 × 10⁻³⁴.' }, p: { teach: 'Photons have no mass, but they still push.', why: '$p = h / λ$.' } },
    guide: () => ({ goal: 'Find how much energy one photon carries.', idea: 'Light isn’t a smooth flow. It comes in packets, and the **colour** sets how big each one is. Blue packets carry more than red.', plan: ['Frequency from the wavelength: $f = c / λ$.', '$E = h f$.', 'Divide by 1.602 × 10⁻¹⁹ for eV.'], watch: ['A brighter light has **more** photons, not bigger ones.'], check: 'Shortcut: 1240 ÷ (wavelength in nm) gives eV.' }),
  },
  {
    id: 'photo', label: 'Photoelectric', title: 'Light knocking electrons out of metal',
    choices: [{ key: 'c_metal', label: 'Metal', options: METALS.map(({ id, label }) => ({ id, label })) }],
    fields: [box('KE', 'Electron’s energy K', EV, { name: 'K' }), box('lam', 'Wavelength λ', LAM, { name: 'λ' }), box('phi', 'Work function φ', EV, { name: 'φ', when: (i) => i.c_metal === 'other' })],
    finds: ['KE', 'lam', 'phi'],
    consts: (c) => { const m = METALS.find((x) => x.id === c.choice('c_metal')); return [...HC, ...(m && m.W ? [{ name: 'φ', value: `${m.W} eV` }] : [])]; },
    want: ['E', 'λ_0'], out: { E: 'eV', λ_0: 'nm' }, labels: { E: 'Energy of each photon E', λ_0: 'Longest wavelength that works' }, main: (c) => [{ KE: 'K', lam: 'λ', phi: 'φ' }[c.find ?? 'KE']!],
    equations: ['E = h*c/λ', 'K = E - φ', 'λ_0 = h*c/φ'],
    check: (c) => {
      const bad = notZero(['lam', 'The wavelength'], ['phi', 'The work function'])(c);
      if (bad) return bad;
      const [l, w] = [c.si('lam'), phi(c)];
      const E = l ? 1.9878e-25 / l : null;
      if (c.find === 'KE' && E !== null && w !== null && E < w) return { error: `Nothing comes out. Each photon has ${(E / 1.602e-19).toFixed(2)} eV, but it takes ${(w / 1.602e-19).toFixed(2)} eV to free an electron. Brighter light won’t help: it needs a shorter wavelength.`, field: 'lam' };
      if (c.find === 'phi' && E !== null && (c.si('KE') ?? 0) >= E) return { error: 'The electron can’t have more energy than the photon that hit it.', field: 'KE' };
      return null;
    },
    verdict: (s) => `It would take ${Number((s.K / 1.602e-19).toPrecision(3))} V to stop the fastest ones.`,
    assumptions: () => ['One photon hits one electron.', 'K is for the fastest electrons. Others lose some energy on the way out.'],
    teach: { E: { teach: 'First, how much energy does each photon bring? $E = h c / λ$.', why: 'Shorter waves hit harder.' }, K: { teach: 'It costs the **work function** φ to get out of the metal. The electron keeps what’s left.', why: '$K = E - φ$.' }, λ_0: { teach: 'At the limit, the photon’s energy only just covers φ.', why: '$λ_0 = h c / φ$. Longer than this does nothing.' } },
    guide: () => ({ goal: 'Find the energy of electrons knocked out by light.', idea: 'It’s like a vending machine that takes **one coin**. If your coin is too small, nothing happens, however many you have. That’s how Einstein showed light comes in packets.', plan: ['Photon energy: $E = h c / λ$.', 'Subtract the work function.'], watch: ['Too long a wavelength gives **no** electrons, however bright.', 'Keep both in eV, or both in J.'], check: 'K must come out positive.' }),
  },
  {
    id: 'matter', label: 'Matter waves', title: 'De Broglie: everything has a wavelength',
    choices: [{ key: 'c_thing', label: 'It’s', options: THINGS.map(({ id, label }) => ({ id, label })) }],
    fields: [box('lam', 'Wavelength λ', LAM, { name: 'λ' }), box('v', 'Speed v', ['m/s', 'km/s']), box('m', 'Mass m', ['g', 'kg'], { when: (i) => i.c_thing === 'other' })],
    finds: ['lam', 'v', 'm'],
    consts: (c) => { const t = THINGS.find((x) => x.id === c.choice('c_thing')); return [CONST.h, ...(t && t.m ? [{ name: 'm', value: t.m }] : [])]; },
    want: ['p'], out: { p: 'kg m/s' }, labels: { p: 'Momentum p' }, main: (c) => [{ lam: 'λ', v: 'v', m: 'm' }[c.find ?? 'lam']!],
    equations: ['p = m*v', 'λ = h/p'],
    check: notZero(['v', 'The speed'], ['m', 'The mass'], ['lam', 'The wavelength']),
    verdict: (s) => (s.v > 2.998e8 ? 'That’s faster than light, so something’s off.' : s.v > 3e7 ? 'That’s over a tenth of light speed, so relativity would change it a little.' : s.λ < 1e-18 ? 'Far smaller than an atom’s nucleus, so nobody could ever notice it.' : s.λ > 1e-11 && s.λ < 1e-8 ? 'About the size of an atom, so it really behaves like a wave.' : null),
    assumptions: () => ['Much slower than light.'],
    teach: { p: { teach: 'Start with the momentum: mass × speed.', why: '$p = m v$.' }, λ: { teach: 'De Broglie’s idea: if light can act like particles, particles can act like **waves**. $λ = h / p$.', why: 'More momentum, shorter wave.' } },
    guide: () => ({ goal: 'Find the wavelength of a moving thing.', idea: 'Everything that moves is a bit wavy. For a ball it’s absurdly small. For an **electron** it’s the size of an atom, which is why atoms work the way they do.', plan: ['Momentum: $p = m v$, in kg and m/s.', '$λ = h / p$.'], watch: ['Grams to kilograms.'], check: 'A baseball should come out around 10⁻³⁴ m.' }),
  },
  {
    id: 'bohr', label: 'Hydrogen', title: 'The Bohr atom: electrons jumping between levels',
    fields: [box('ni', 'From level n_i', '', { name: 'n_i' }), box('nf', 'To level n_f', '', { name: 'n_f' })],
    want: ['E_i', 'E_f', 'E', 'λ'], main: ['λ'], out: { E_i: 'eV', E_f: 'eV', E: 'eV', λ: 'nm' }, labels: { E_i: 'Energy at the start', E_f: 'Energy at the end', E: 'Energy of the photon E', λ: 'Its wavelength λ' },
    consts: [{ name: 'R_y', value: '13.6 eV' }, ...HC],
    equations: ['E_i = -R_y/n_i^2', 'E_f = -R_y/n_f^2', 'E = abs(E_i - E_f)', 'λ = h*c/E'],
    check: (c) => {
      for (const k of ['ni', 'nf']) { const v = c.si(k) ?? 1; if (!Number.isInteger(v) || v < 1) return { error: 'Levels are whole numbers: 1, 2, 3…', field: k }; }
      return c.si('ni') === c.si('nf') ? { error: 'It has to move to a different level.', field: 'nf' } : null;
    },
    verdict: (s) => `It ${s.n_i > s.n_f ? 'drops down and gives out' : 'jumps up and takes in'} a photon of ${kind(s.λ)}${SERIES[Math.min(s.n_i, s.n_f)] ? `, in the ${SERIES[Math.min(s.n_i, s.n_f)]} series` : ''}.`,
    assumptions: () => ['A hydrogen atom, with its one electron.', 'Level 1 is the lowest. Energies are negative because the electron is stuck to the atom.'],
    teach: { E_i: { teach: 'Only certain energies are allowed: $E_n = -13.6 / n^2$ electron-volts.', why: 'Like rungs on a ladder that get closer together near the top.' }, E_f: { teach: 'The same for the other level.', why: '$-13.6 / n^2$.' }, E: { teach: 'The photon carries exactly the **difference**.', why: 'Energy lost by the atom = energy of the light.' }, λ: { teach: 'Turn the energy into a wavelength: $λ = h c / E$.', why: 'Or 1240 ÷ eV, in nm.' } },
    guide: () => ({ goal: 'Find the light from an electron changing levels.', idea: 'The electron lives on a **ladder** and can’t stand between rungs. When it drops, the energy leaves as one photon. That’s why hydrogen only glows in certain colours.', plan: ['Energy of each level: $-13.6 / n^2$.', 'Subtract.', '$λ = h c / E$.'], watch: ['Bigger n means **higher** energy (less negative).'], check: '3 → 2 gives the famous red line, 656 nm.' }),
  },
];

const LINES = [656.3, 486.1, 434, 410.2];
function Spectrum({ nm }: { nm: number }) {
  const X = (v: number) => ((v - 370) / 390) * 300;
  return (
    <svg className="fig sci sci-screen" viewBox="0 0 300 40" role="img" aria-label="Hydrogen's visible lines, with this one marked" preserveAspectRatio="none">
      <rect width={300} height={40} rx={6} fill="#101014" />
      {[...LINES.filter((l) => Math.abs(l - nm) > 3), nm].map((l) => <rect key={l} x={X(l) - (l === nm ? 1.8 : 0.8)} width={l === nm ? 3.6 : 1.6} height={40} fill={lightColor(l)} opacity={l === nm ? 1 : 0.55} />)}
    </svg>
  );
}
function Figure({ r }: { r: TopicOk }) {
  const s = r.si;
  const id = r.mode.id;
  if (id === 'bohr') {
    if (!finite(s.n_i, s.n_f, s.λ)) return null;
    const nm = s.λ * 1e9;
    const top = Math.min(8, Math.max(5, s.n_i, s.n_f));
    const Y = (n: number) => 14 + 148 * (1 / n ** 2) ** 0.62;
    const [a, b] = [Y(Math.min(s.n_i, 9)), Y(Math.min(s.n_f, 9))];
    const col = nm >= 380 && nm <= 750 ? lightColor(nm) : undefined;
    const mid = (a + b) / 2;
    return (
      <div className="kit-stack">
        <Scene label="The energy ladder, with the jump" h={176}>
          {Array.from({ length: top }, (_, k) => k + 1).map((n) => (
            <g key={n}>
              <path className={`sci-line ${n === s.n_i || n === s.n_f ? '' : 'is-faint'}`} d={`M50,${Y(n)} H190`} />
              {(n <= 4 || n === s.n_i || n === s.n_f) && <T x={42} y={Y(n) + 4} anchor="end" small>{`n = ${n}`}</T>}
              {n <= 3 && <T x={198} y={Y(n) + 4} anchor="start" small>{`${(-13.6 / n ** 2).toFixed(n === 1 ? 1 : 2).replace('-', '−')} eV`}</T>}
            </g>
          ))}
          <Arrow x1={120} y1={a} x2={120} y2={b} tone={s.n_i > s.n_f ? 'coral' : 'green'} />
          <path className="sci-ray" style={col ? { stroke: col } : undefined} d={`M${s.n_i > s.n_f ? 128 : 236},${mid} ${Array.from({ length: 9 }, () => `q3,-7 6,0 t6,0`).join(' ')}`} transform={s.n_i > s.n_f ? undefined : `translate(-108 0)`} />
          <T x={246} y={mid + 4} anchor="start">{nm < 1e4 ? `${Number(nm.toPrecision(3))} nm` : eng(s.λ, 'm')}</T>
        </Scene>
        {nm >= 380 && nm <= 750 && <Spectrum nm={nm} />}
      </div>
    );
  }
  if (id === 'photo') {
    if (!finite(s.K, s.λ, s.φ, s.λ_0)) return null;
    const eV = 1.602e-19;
    const f0 = s.φ / 6.626e-34 / 1e12;
    const f = 3e8 / s.λ / 1e12;
    const K = (x: number) => ((x - f0) * 6.626e-34 * 1e12) / eV;
    return <Plot label="Electron energy against the light's frequency" x={[0, f * 1.35]} y={[-(s.φ / eV) * 1.15, K(f * 1.35) * 1.1]} curves={[{ f: K, from: f0 }, { f: K, from: 0, to: f0, dash: true, faint: true }]} points={[{ x: f, y: K(f), label: `${Number(K(f).toPrecision(3))} eV` }, { x: f0, y: 0, label: 'starts here' }]} xName="THz" yName="eV" />;
  }
  if (id === 'photon') {
    if (!finite(s.λ, s.E)) return null;
    const nm = s.λ * 1e9;
    // The whole spectrum on a log scale, short waves on the left.
    const X = (v: number) => 12 + ((Math.log10(v) + 3) / 15) * 276;
    const bands: [string, number, number][] = [['gamma', 1e-3, 0.01], ['X-ray', 0.01, 10], ['UV', 10, 380], ['', 380, 750], ['IR', 750, 1e6], ['micro', 1e6, 1e9], ['radio', 1e9, 1e12]];
    const at = Math.min(288, Math.max(12, X(nm)));
    return (
      <Scene label="Where this light sits on the spectrum" h={98}>
        <defs><linearGradient id="sci-rainbow">{[380, 430, 470, 510, 560, 590, 640, 750].map((l) => <stop key={l} offset={(l - 380) / 370} stopColor={lightColor(l)} />)}</linearGradient></defs>
        {bands.map(([n, a, b], k) => (
          <g key={a}>
            <rect x={X(a)} y={42} width={X(b) - X(a)} height={26} className="sci-fill" data-tone={k % 2 ? 'accent' : 'ink'} style={n ? undefined : { fill: 'url(#sci-rainbow)' }} />
            {n && <T x={(X(a) + X(b)) / 2} y={84} small>{n}</T>}
          </g>
        ))}
        <path className="sci-line" data-tone="coral" d={`M${at},34 V70`} strokeWidth={2.5} />
        <T x={Math.min(258, Math.max(42, at))} y={26}>{`${Number((s.E / 1.602e-19).toPrecision(3)) < 0.001 || s.E / 1.602e-19 > 1e5 ? sci(s.E / 1.602e-19) : Number((s.E / 1.602e-19).toPrecision(3))} eV`}</T>
      </Scene>
    );
  }
  return null;
}

const kit: TopicKit = {
  topic: { id: 'modern', title: 'Quantum physics', khan: [khan('unit', 'Quantum physics', 'https://www.khanacademy.org/science/physics/quantum-physics')], modes },
  examples: [
    { mode: 'photon', find: 'E', lam: '500' },
    { mode: 'photon', find: 'lam', E: '2.5' },
    { mode: 'photon', find: 'E', f: '100', fU: 'GHz' },
    { mode: 'photo', find: 'KE', lam: '400', c_metal: 'na' },
    { mode: 'photo', find: 'phi', lam: '250', KE: '1.8', c_metal: 'other' },
    { mode: 'matter', find: 'lam', v: '2000', vU: 'km/s', c_thing: 'electron' },
    { mode: 'matter', find: 'lam', v: '40', m: '145', lamU: 'm', c_thing: 'other' },
    { mode: 'bohr', ni: '3', nf: '2' },
    { mode: 'bohr', ni: '1', nf: '4' },
  ],
  figure: (r) => <Figure r={r} />,
};
export default kit;
