import { mix } from './colors';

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
  primary: [
    'Primary',
    { board: '#f4f1e9', surface: '#ffffff', ink: '#1c1c1c', accent: '#cf3324', pop: '#2456c8', tints: ['#dbe5fb', '#fbd95c', '#fbdcd6', '#dff0dc'] },
    { board: '#1a1a1a', surface: '#262626', ink: '#f6f3eb', accent: '#ff7461', pop: '#6b98ff', tints: ['#2a3c6b', '#6b5512', '#6b2a24', '#24492f'] },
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
