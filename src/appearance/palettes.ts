import { mix } from './scenes/kit';

/**
 * The palettes that came with the drawn backgrounds. Each is a handful of picked colours;
 * the in-between greys (lines, quiet text, soft fills) are mixed from them, so they always
 * belong to the same family and keep the same contrast.
 */
interface Seed {
  board: string;
  surface: string;
  ink: string;
  accent: string;
  pop: string;
  tints: [string, string, string, string];
  green?: string;
  coral?: string;
}

function build(s: Seed, dark: boolean): Record<string, string> {
  const g = (t: number) => mix(s.ink, s.surface, t);
  const green = s.green ?? (dark ? '#7fdca8' : '#1f8f5f');
  const coral = s.coral ?? (dark ? '#ff8a7a' : '#d9483b');
  return {
    '--board': s.board,
    '--board-dot': mix(s.ink, s.board, dark ? 0.14 : 0.16),
    '--surface': s.surface,
    '--surface-2': g(dark ? 0.045 : 0.03),
    '--surface-3': g(dark ? 0.1 : 0.075),
    '--line': g(dark ? 0.15 : 0.12),
    '--line-strong': g(dark ? 0.26 : 0.23),
    '--ink': s.ink,
    '--ink-2': g(0.82),
    '--ink-3': g(0.64),
    '--ink-4': g(0.4),
    '--accent': s.accent,
    '--green': green,
    '--green-soft': mix(green, s.surface, dark ? 0.2 : 0.14),
    '--coral': coral,
    '--coral-soft': mix(coral, s.surface, dark ? 0.2 : 0.13),
    '--bag': dark ? mix(s.surface, s.board, 0.75) : mix(s.surface, s.board, 0.86),
    '--graph-bg': dark ? mix(s.surface, s.board, 0.7) : s.surface,
    '--graph-minor': g(0.07),
    '--graph-major': g(0.15),
    '--graph-axis': g(0.6),
    '--tint-1': s.tints[0],
    '--tint-2': s.tints[1],
    '--tint-3': s.tints[2],
    '--tint-4': s.tints[3],
    '--pop': s.pop,
  };
}

const seeds = {
  blueprint: [
    'Blueprint',
    { board: '#ecf3fb', surface: '#ffffff', ink: '#12305a', accent: '#1f5fbf', pop: '#dd5a32', tints: ['#dbe9fa', '#fdeedd', '#e6e4fa', '#d9f1ee'] },
    { board: '#0e356b', surface: '#0c2347', ink: '#e8f1ff', accent: '#8fc4ff', pop: '#ffb27a', tints: ['#173a70', '#4a3a3a', '#2e2f6b', '#134a5a'] },
  ],
  rain: [
    'Rainy day',
    { board: '#cad3d8', surface: '#fafbfb', ink: '#26333d', accent: '#3a6a8a', pop: '#d97a35', tints: ['#dde7ec', '#f6e6cf', '#e6e2ee', '#dbe9e2'] },
    { board: '#0c1122', surface: '#182037', ink: '#e6ecf8', accent: '#8fb6ec', pop: '#ffc46b', tints: ['#22304f', '#40351f', '#33294c', '#1b3a40'] },
  ],
  meadow: [
    'Meadow',
    { board: '#dcefd4', surface: '#fffef8', ink: '#254030', accent: '#37854a', pop: '#ea6388', tints: ['#dff2d8', '#fdf0b8', '#fbdfe8', '#d6edf5'], green: '#2f8a4c' },
    { board: '#151c42', surface: '#1a2744', ink: '#edf5e8', accent: '#93dba4', pop: '#ffb3cf', tints: ['#20424a', '#453f2b', '#45305a', '#23376b'] },
  ],
  deep: [
    'Deep end',
    { board: '#bdeaf0', surface: '#fafffe', ink: '#0f3b4a', accent: '#0c7f90', pop: '#f0654f', tints: ['#d3f2f4', '#fdeccb', '#ffe0da', '#d5f3e0'] },
    { board: '#041b2e', surface: '#0a283d', ink: '#e0f6fb', accent: '#55d3da', pop: '#ff9a8a', tints: ['#0f4257', '#3d3a2c', '#4a2b3a', '#12473f'] },
  ],
  snow: [
    'Snow day',
    { board: '#e3eef8', surface: '#ffffff', ink: '#22384f', accent: '#3673b8', pop: '#d94a55', tints: ['#dcebf8', '#fbe6e2', '#e9e6f8', '#dcf1ea'] },
    { board: '#111c3a', surface: '#1a2747', ink: '#eef4ff', accent: '#a5caff', pop: '#ff9196', tints: ['#26396a', '#4a2c40', '#35306a', '#1c4552'] },
  ],
  varsity: [
    'Varsity',
    { board: '#f5e8cf', surface: '#fffdf8', ink: '#1d2340', accent: '#9f1f2e', pop: '#e3a112', tints: ['#f6dcd6', '#fbeabb', '#dfe3f3', '#e3eedb'] },
    { board: '#141a34', surface: '#1f2647', ink: '#f7f1e2', accent: '#ffc640', pop: '#ff7565', tints: ['#2d3768', '#4b3d1e', '#4d2438', '#1d4545'] },
  ],
  primary: [
    'Primary',
    { board: '#f4f1e9', surface: '#ffffff', ink: '#1c1c1c', accent: '#cf3324', pop: '#2456c8', tints: ['#dbe5fb', '#fbd95c', '#fbdcd6', '#dff0dc'] },
    { board: '#1a1a1a', surface: '#262626', ink: '#f6f3eb', accent: '#ff7461', pop: '#6b98ff', tints: ['#2a3c6b', '#6b5512', '#6b2a24', '#24492f'] },
  ],
  terminal: [
    'Terminal',
    { board: '#eef3e6', surface: '#fbfdf6', ink: '#1f2b1c', accent: '#24702a', pop: '#a85a14', tints: ['#e0f0d8', '#f5ecca', '#e6e8dc', '#d6ebe0'], green: '#24702a' },
    { board: '#050a06', surface: '#0b140d', ink: '#cdf8c8', accent: '#5cf07a', pop: '#ffc04a', tints: ['#12301a', '#332a10', '#2a2410', '#0f3030'], green: '#5cf07a' },
  ],
  transit: [
    'Transit',
    { board: '#f2f0ea', surface: '#ffffff', ink: '#171717', accent: '#0a5fc4', pop: '#e5a700', tints: ['#d9e7f9', '#fbeab0', '#fadbd7', '#d8efdf'] },
    { board: '#17181b', surface: '#222428', ink: '#f4f2ee', accent: '#74b4ff', pop: '#ffc93d', tints: ['#1e3a5e', '#4d4014', '#552824', '#1c4530'] },
  ],
  market: [
    'Night market',
    { board: '#ffe8ca', surface: '#fffaf2', ink: '#4a1f24', accent: '#c93832', pop: '#17857f', tints: ['#ffe0d0', '#fff0bd', '#fbd9e0', '#d5f0ea'] },
    { board: '#1a0e22', surface: '#2a1830', ink: '#ffeddc', accent: '#ff9455', pop: '#57d6c6', tints: ['#5a2430', '#5a3f1c', '#4d2456', '#164a4a'] },
  ],
  chalk: [
    'Chalk',
    { board: '#d3d5d7', surface: '#fdfdfb', ink: '#2b2f38', accent: '#c4366b', pop: '#2382cc', tints: ['#fbdbe7', '#fdf0c4', '#d9ebfa', '#dbf2dd'] },
    { board: '#22403a', surface: '#182e2a', ink: '#f1f5ec', accent: '#ffdb8f', pop: '#ffa3b9', tints: ['#2c4d45', '#54502c', '#543a48', '#26506a'] },
  ],
  satin: [
    'Satin',
    { board: '#f6e0e0', surface: '#fffbfa', ink: '#4a2433', accent: '#ab3b61', pop: '#b98634', tints: ['#fbe0e6', '#f9ecd2', '#eee0f2', '#e6efe2'] },
    { board: '#200e17', surface: '#2e1823', ink: '#ffebf0', accent: '#f4a0b9', pop: '#e8c480', tints: ['#5a2740', '#4d3b20', '#3f2850', '#24403a'] },
  ],
  forge: [
    'Forge',
    { board: '#e5dfd9', surface: '#fcfaf8', ink: '#2b211c', accent: '#c2410f', pop: '#e39410', tints: ['#fbdfcf', '#fbecc6', '#e9e2de', '#e2e9e4'] },
    { board: '#0e0a09', surface: '#1d1715', ink: '#fbeee4', accent: '#ff8038', pop: '#ffd35e', tints: ['#4a2010', '#47350f', '#3a1a1a', '#2a2e33'] },
  ],
  sand: [
    'Sand garden',
    { board: '#e9ddc4', surface: '#fdfaf3', ink: '#3d352a', accent: '#526f45', pop: '#b0552f', tints: ['#e6ecd8', '#f6e8c6', '#f3ddd0', '#dbe8e6'] },
    { board: '#1d2231', surface: '#272d3e', ink: '#eef0f6', accent: '#aecb9f', pop: '#e6a080', tints: ['#33453f', '#4a4230', '#4d3538', '#2a4256'] },
  ],
  desktop: [
    'Desktop ’98',
    { board: '#3b8a8a', surface: '#efeeea', ink: '#16161c', accent: '#22409f', pop: '#c93f7a', tints: ['#cfd9f2', '#f5e9ae', '#f2cfdd', '#cfe8dc'] },
    { board: '#0a0a1c', surface: '#282830', ink: '#f1f1f5', accent: '#95adff', pop: '#ff94b2', tints: ['#2c3670', '#4d451e', '#552a42', '#1f4a44'] },
  ],
} satisfies Record<string, [string, Seed, Seed]>;

export type DrawnPaletteId = keyof typeof seeds;

export const DRAWN_PALETTES = (Object.keys(seeds) as DrawnPaletteId[]).map((id) => {
  const [label, light, dark] = seeds[id] as [string, Seed, Seed];
  return { id, label, light: build(light, false), dark: build(dark, true) };
});
