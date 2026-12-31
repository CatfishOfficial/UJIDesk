import type { UiFont } from '../state/types';
import { DRAWN_PALETTES, type DrawnPaletteId } from './palettes';
import type { SceneColors } from './scenes/kit';

/**
 * Customize: how the desk looks and feels, saved in settings.appearance (and synced
 * with the account like every other setting). Each part can be picked on its own;
 * a look is just a ready-made set of picks. The Light/Dark/Dynamic choice and the
 * main font stay where they were (settings.theme, settings.font).
 */
export type PaletteId = 'uji' | 'sorbet' | 'arcade' | 'field' | 'bubble' | 'ember' | 'night' | DrawnPaletteId;
export type BackgroundId =
  | 'board' | 'stars' | 'echo' | 'pixels' | 'contours' | 'gradient'
  | 'drafting' | 'chalk' | 'transit' | 'glyphs' | 'sand' | 'silk' | 'city' | 'pines'
  | 'meadow' | 'reef' | 'lanterns' | 'court' | 'shapes' | 'molten' | 'pencils';
export type FinishId =
  | 'clean' | 'sticker' | 'arcade' | 'paper' | 'glass' | 'pebble'
  | 'draft' | 'chalk' | 'sign' | 'console' | 'ribbon' | 'frost' | 'quilt' | 'lantern' | 'letterman' | 'poster' | 'iron' | 'bevel';
export type ButtonsId =
  | 'classic' | 'jelly' | 'arcade' | 'stamp' | 'soap' | 'pebble' | 'star'
  | 'plot' | 'chalk' | 'doors' | 'bracket' | 'stone' | 'satin' | 'drop' | 'ice' | 'stitch' | 'lantern' | 'patch' | 'shape' | 'heat' | 'bevel';
export type TitleFontId = 'ui' | 'dreamdrunk' | 'officebent' | 'starfcked' | 'pixel' | 'hand' | 'mono';
export type AnimId = 'calm' | 'normal' | 'bouncy';
export type ClickFxId = 'none' | 'sparks' | 'rings';
export type TitleFxId = 'none' | 'decode' | 'shine';
export type CursorId = 'normal' | 'target';
export type LookId =
  | 'classic' | 'sorbet' | 'arcade' | 'field' | 'bubble' | 'stargazer'
  | 'blueprint' | 'chalk' | 'transit' | 'terminal' | 'sand' | 'satin' | 'rain' | 'snow'
  | 'meadow' | 'deep' | 'market' | 'varsity' | 'primary' | 'forge' | 'desktop';

export interface Appearance {
  palette: PaletteId;
  /** A colour that replaces the palette's accent, or '' for the palette's own. */
  accent: string;
  background: BackgroundId;
  finish: FinishId;
  buttons: ButtonsId;
  titleFont: TitleFontId;
  /** Window corner radius in px, or null for the finish's own. */
  corners: number | null;
  anim: AnimId;
  clickFx: ClickFxId;
  titleFx: TitleFxId;
  /** A light streak across buttons on hover. */
  glare: boolean;
  /** The pointer itself: the system arrow, or a spinning target that locks onto buttons. */
  cursor: CursorId;
}

export const DEFAULT_APPEARANCE: Appearance = {
  palette: 'uji',
  accent: '',
  background: 'board',
  finish: 'clean',
  buttons: 'classic',
  titleFont: 'ui',
  corners: null,
  anim: 'normal',
  clickFx: 'none',
  titleFx: 'none',
  glare: false,
  cursor: 'normal',
};

type Opt<T extends string> = { id: T; label: string; hint?: string };

/**
 * Colours for each palette, in a light and a dark version: every palette follows
 * Settings → Appearance (light, dark or by the clock). 'uji' writes nothing of its
 * own (it is tokens.css); its preview colours are only for drawing thumbnails.
 */
export interface Palette extends Opt<PaletteId> {
  light: Record<string, string>;
  dark: Record<string, string>;
}

/** UJI's own colours, for thumbnails and swatches (the page itself uses tokens.css). */
export const UJI_PREVIEW: Record<'light' | 'dark', Record<string, string>> = {
  light: { '--board': '#faf9f6', '--board-dot': '#dedad1', '--surface': '#ffffff', '--surface-2': '#f7f6f3', '--surface-3': '#efede8', '--line': '#e8e5de', '--line-strong': '#d5d1c7', '--ink': '#24232b', '--ink-3': '#8b8994', '--ink-4': '#b4b2bb', '--accent': '#6d74cf', '--tint-1': '#eeeffb', '--tint-2': '#fbf0b8', '--tint-3': '#f8dcd6', '--tint-4': '#d9efe2', '--pop': '#ff7aa8' },
  dark: { '--board': '#16161b', '--board-dot': '#2b2b34', '--surface': '#1f1f26', '--surface-2': '#26262e', '--surface-3': '#30303a', '--line': '#34343e', '--line-strong': '#464652', '--ink': '#ecebf2', '--ink-3': '#8c8b98', '--ink-4': '#5f5e6b', '--accent': '#8a90ea', '--tint-1': '#2a2c4a', '--tint-2': '#3a3322', '--tint-3': '#3b2521', '--tint-4': '#1d3127', '--pop': '#ff7aa8' },
};

export const PALETTES: Palette[] = [
  { id: 'uji', label: 'UJI', hint: 'UJI’s own colors', light: {}, dark: {} },
  {
    id: 'sorbet',
    label: 'Sorbet',
    light: {
      '--board': '#fff3ea', '--board-dot': 'rgba(80, 32, 170, 0.16)', '--surface': '#fffdf9', '--surface-2': '#fff6ef', '--surface-3': '#ffeadf',
      '--line': '#ead8e8', '--line-strong': '#d9bfd6', '--ink': '#2b1d4a', '--ink-2': '#4e3f6e', '--ink-3': '#7d6f97', '--ink-4': '#b3a8c6',
      '--accent': '#7a3cf0', '--coral': '#ff5a36', '--coral-soft': '#ffe6dd', '--green': '#1e9c6e', '--bag': '#fffaf4', '--graph-bg': '#fffdf9',
      '--tint-1': '#ffd9ec', '--tint-2': '#fff0b8', '--tint-3': '#dcd9ff', '--tint-4': '#c9f2dd', '--pop': '#ff5a8a',
    },
    dark: {
      '--board': '#1a1020', '--board-dot': 'rgba(255, 140, 190, 0.13)', '--surface': '#2a1b31', '--surface-2': '#33223b', '--surface-3': '#3f2c48',
      '--line': '#4a3655', '--line-strong': '#614a6f', '--ink': '#fff0f7', '--ink-2': '#e6cde0', '--ink-3': '#b497ae', '--ink-4': '#7a6080',
      '--accent': '#ff6fa3', '--coral': '#ff7a5c', '--coral-soft': '#3d1f26', '--green': '#5ee0ab', '--green-soft': '#173a2c', '--bag': '#22152a',
      '--graph-bg': '#21152a', '--graph-minor': '#2e2038', '--graph-major': '#3f2c4a', '--graph-axis': '#b497ae',
      '--tint-1': '#6b2553', '--tint-2': '#6b5419', '--tint-3': '#3b3585', '--tint-4': '#1d5a46', '--pop': '#b794ff',
    },
  },
  {
    id: 'arcade',
    label: 'Arcade',
    light: {
      '--board': '#f1efff', '--board-dot': 'rgba(90, 80, 200, 0.14)', '--surface': '#ffffff', '--surface-2': '#f6f4ff', '--surface-3': '#ebe8ff',
      '--line': '#dcd8f5', '--line-strong': '#c4bdf0', '--ink': '#1b1838', '--ink-2': '#3f3a6b', '--ink-3': '#6f6a99', '--ink-4': '#a7a2cc',
      '--accent': '#5b61d6', '--green': '#0fae7f', '--green-soft': '#dff7ee', '--coral': '#e8457a', '--coral-soft': '#fde6ee', '--bag': '#fbfaff',
      '--graph-bg': '#ffffff', '--graph-minor': '#eeecfb', '--graph-major': '#dcd8f5', '--graph-axis': '#6f6a99',
      '--tint-1': '#e6e3ff', '--tint-2': '#dff4ff', '--tint-3': '#f6e3ff', '--tint-4': '#dcf7ee', '--pop': '#0fae7f',
    },
    dark: {
      '--board': '#0a0918', '--board-dot': 'rgba(143, 149, 255, 0.12)', '--surface': '#18152f', '--surface-2': '#1f1b3b', '--surface-3': '#29244a',
      '--line': '#363061', '--line-strong': '#4f478c', '--ink': '#efebff', '--ink-2': '#c6c0e8', '--ink-3': '#938cbf', '--ink-4': '#5f598b',
      '--accent': '#8f95ff', '--green': '#4dffc3', '--green-soft': '#10362d', '--coral': '#ff6b9a', '--coral-soft': '#3d1830', '--bag': '#141129',
      '--graph-bg': '#110e26', '--graph-minor': '#1d1a38', '--graph-major': '#2a2650', '--graph-axis': '#938cbf',
      '--tint-1': '#26204f', '--tint-2': '#173048', '--tint-3': '#33204d', '--tint-4': '#123a33', '--pop': '#4dffc3',
    },
  },
  {
    id: 'field',
    label: 'Field notes',
    light: {
      '--board': '#f4efe3', '--board-dot': 'rgba(120, 110, 86, 0.2)', '--surface': '#fffdf7', '--surface-2': '#faf6ec', '--surface-3': '#eee8da',
      '--line': 'rgba(120, 110, 86, 0.18)', '--line-strong': 'rgba(120, 110, 86, 0.32)', '--ink': '#2c3a33', '--ink-2': '#4f5d55', '--ink-3': '#7f8a82', '--ink-4': '#b0b6ad',
      '--accent': '#5e8f7a', '--bag': '#fcf9f1', '--graph-bg': '#fffefa',
      '--tint-1': '#e7eedc', '--tint-2': '#f3e6cc', '--tint-3': '#e3e0f1', '--tint-4': '#dcebe4', '--pop': '#e2a54c',
    },
    dark: {
      '--board': '#141a17', '--board-dot': 'rgba(214, 205, 175, 0.1)', '--surface': '#1f2622', '--surface-2': '#262e29', '--surface-3': '#303a34',
      '--line': 'rgba(214, 205, 175, 0.13)', '--line-strong': 'rgba(214, 205, 175, 0.24)', '--ink': '#efe8d6', '--ink-2': '#cfc6b0', '--ink-3': '#9d9682', '--ink-4': '#666251',
      '--accent': '#8cc7a7', '--green': '#8cc7a7', '--green-soft': '#1d3328', '--coral': '#ef8b6e', '--coral-soft': '#3a241d', '--bag': '#1b211e',
      '--graph-bg': '#1b211e', '--graph-minor': '#252d28', '--graph-major': '#323b35', '--graph-axis': '#9d9682',
      '--tint-1': '#26382d', '--tint-2': '#3d3420', '--tint-3': '#2d2c45', '--tint-4': '#203a33', '--pop': '#f0b65c',
    },
  },
  {
    id: 'bubble',
    label: 'Bubble',
    light: {
      '--board': '#efe9ff', '--board-dot': 'rgba(70, 60, 120, 0.14)', '--surface': '#ffffff', '--surface-2': '#f7f4ff', '--surface-3': '#eeeafd',
      '--line': 'rgba(70, 60, 120, 0.12)', '--line-strong': 'rgba(70, 60, 120, 0.2)', '--ink': '#241f3d', '--ink-2': '#4a4468', '--ink-3': '#7b7598', '--ink-4': '#aaa5c4',
      '--accent': '#6b5cff', '--bag': '#fbf9ff', '--graph-bg': '#ffffff', '--graph-minor': 'rgba(80, 70, 140, 0.08)', '--graph-major': 'rgba(80, 70, 140, 0.16)',
      '--tint-1': '#ece6ff', '--tint-2': '#ffe6f2', '--tint-3': '#dff7f1', '--tint-4': '#fff3d6', '--pop': '#ff8fc6',
    },
    dark: {
      '--board': '#120f24', '--board-dot': 'rgba(180, 170, 255, 0.12)', '--surface': '#1f1b38', '--surface-2': '#272244', '--surface-3': '#312b52',
      '--line': 'rgba(180, 170, 255, 0.15)', '--line-strong': 'rgba(180, 170, 255, 0.27)', '--ink': '#f4f1ff', '--ink-2': '#d2ccf2', '--ink-3': '#9f98c9', '--ink-4': '#69628f',
      '--accent': '#a594ff', '--coral': '#ff8fa3', '--coral-soft': '#3d1f33', '--green': '#6fe3c4', '--green-soft': '#163a36', '--bag': '#1a1630',
      '--graph-bg': '#1a1630', '--graph-minor': 'rgba(180, 170, 255, 0.08)', '--graph-major': 'rgba(180, 170, 255, 0.16)', '--graph-axis': '#9f98c9',
      '--tint-1': '#2f2766', '--tint-2': '#4e2350', '--tint-3': '#183f48', '--tint-4': '#4a4220', '--pop': '#ff9bd2',
    },
  },
  {
    id: 'ember',
    label: 'Ember',
    light: {
      '--board': '#fff6ef', '--board-dot': 'rgba(200, 100, 50, 0.15)', '--surface': '#ffffff', '--surface-2': '#fff8f3', '--surface-3': '#ffeee2',
      '--line': '#f3e0d3', '--line-strong': '#e6c8b4', '--ink': '#3a2219', '--ink-2': '#6b4a3c', '--ink-3': '#9a7a6c', '--ink-4': '#c9b0a4',
      '--accent': '#e8682c', '--green': '#4f9a45', '--green-soft': '#e5f3e0', '--coral': '#e0503f', '--coral-soft': '#fde5e0', '--bag': '#fffaf6',
      '--graph-bg': '#ffffff', '--graph-minor': '#f7ebe2', '--graph-major': '#efd9ca', '--graph-axis': '#9a7a6c',
      '--tint-1': '#ffe3d1', '--tint-2': '#fff0c2', '--tint-3': '#f3dff5', '--tint-4': '#e1f2dc', '--pop': '#f2b631',
    },
    dark: {
      '--board': '#170f0c', '--board-dot': 'rgba(255, 170, 120, 0.1)', '--surface': '#251a16', '--surface-2': '#2e211c', '--surface-3': '#3a2a24',
      '--line': '#402f28', '--line-strong': '#5a453b', '--ink': '#fff0e6', '--ink-2': '#e0c8ba', '--ink-3': '#a98f81', '--ink-4': '#705c52',
      '--accent': '#ff8a4c', '--green': '#9bd88a', '--green-soft': '#1f2e1b', '--coral': '#ff6f61', '--coral-soft': '#3d201c', '--bag': '#20160f',
      '--graph-bg': '#1f1612', '--graph-minor': '#2a1f1a', '--graph-major': '#3a2a24', '--graph-axis': '#a98f81',
      '--tint-1': '#4a2a1d', '--tint-2': '#4a3a1a', '--tint-3': '#3a2440', '--tint-4': '#1f3a28', '--pop': '#ffd27a',
    },
  },
  {
    id: 'night',
    label: 'Night sky',
    // Dreamy purple: lavender mist with violet buttons by day, deep violet with lilac and pink at night.
    light: {
      '--board': '#f4effc', '--board-dot': 'rgba(110, 70, 170, 0.14)', '--surface': '#ffffff', '--surface-2': '#faf7fe', '--surface-3': '#efe8fa',
      '--line': 'rgba(90, 50, 150, 0.12)', '--line-strong': 'rgba(90, 50, 150, 0.22)', '--ink': '#2a1d44', '--ink-2': '#54476e', '--ink-3': '#857a9f', '--ink-4': '#b8b0ca',
      '--accent': '#8448dc', '--green': '#2f9a73', '--green-soft': '#ddf2e9', '--coral': '#e0566a', '--coral-soft': '#fbe3e6', '--bag': '#fcfaff',
      '--graph-bg': '#ffffff', '--graph-minor': 'rgba(110, 70, 170, 0.08)', '--graph-major': 'rgba(110, 70, 170, 0.16)', '--graph-axis': '#857a9f',
      '--tint-1': '#efe4ff', '--tint-2': '#ffe4f3', '--tint-3': '#e4e9ff', '--tint-4': '#e3f5f2', '--pop': '#f06aae',
    },
    dark: {
      '--board': '#0e0820', '--board-dot': 'rgba(200, 170, 255, 0.1)', '--surface': '#1b1236', '--surface-2': '#22173f', '--surface-3': '#2c1f50',
      '--line': 'rgba(200, 170, 255, 0.14)', '--line-strong': 'rgba(200, 170, 255, 0.26)', '--ink': '#f4eeff', '--ink-2': '#d6cbf0', '--ink-3': '#a093c4', '--ink-4': '#695d90',
      '--accent': '#c9a3ff', '--green': '#7fe0b8', '--green-soft': '#123a30', '--coral': '#ff7fa8', '--coral-soft': '#3b1a2e', '--bag': '#140c2b',
      '--graph-bg': '#140c2b', '--graph-minor': 'rgba(200, 170, 255, 0.07)', '--graph-major': 'rgba(200, 170, 255, 0.15)', '--graph-axis': '#a093c4',
      '--tint-1': '#2a1a52', '--tint-2': '#3d1a3f', '--tint-3': '#1d2350', '--tint-4': '#153a3a', '--pop': '#ff9ad5',
    },
  },
  ...DRAWN_PALETTES,
];

/** The colours to draw a palette with (thumbnails, swatches, backgrounds) in light or dark. */
export const previewVars = (id: PaletteId, mode: 'light' | 'dark') => (id === 'uji' ? UJI_PREVIEW[mode] : PALETTES.find((p) => p.id === id)![mode]);

/** The colours a drawn background is painted with. */
export function sceneColors(palette: PaletteId, mode: 'light' | 'dark', accent = ''): SceneColors {
  const v = previewVars(palette, mode);
  // Some palettes write their lines as see-through ink; scenes only ever need the solid ones.
  return { dark: mode === 'dark', board: v['--board'], surface: v['--surface'], ink: v['--ink'], line: v['--ink-4'], accent: accent || v['--accent'], pop: v['--pop'], tints: [v['--tint-1'], v['--tint-2'], v['--tint-3'], v['--tint-4']] };
}

export const ACCENTS = ['#6d74cf', '#ff5a8a', '#7a3cf0', '#1592b5', '#1e9c6e', '#e2a54c', '#ff6b35', '#24232b'];

export const BACKGROUNDS: Opt<BackgroundId>[] = [
  { id: 'board', label: 'Whiteboard', hint: 'The classic board' },
  { id: 'stars', label: 'Stars', hint: 'The Milky Way in pixels: it drifts, twinkles and sparkles under the cursor' },
  { id: 'echo', label: 'Echo', hint: 'Soft color arcs' },
  { id: 'pixels', label: 'Pixel waves', hint: 'Dithered waves that ripple under the cursor' },
  { id: 'contours', label: 'Contours', hint: 'A drifting map' },
  { id: 'gradient', label: 'Grain', hint: 'A slow grainy gradient' },
  { id: 'drafting', label: 'Blueprints', hint: 'Technical drawings that draw themselves' },
  { id: 'chalk', label: 'Chalk', hint: 'Doodles on a blackboard, or on the sidewalk by day' },
  { id: 'transit', label: 'Transit map', hint: 'A city that runs on math, with its trains' },
  { id: 'glyphs', label: 'Old screen', hint: 'Glowing characters that stir under the mouse' },
  { id: 'sand', label: 'Raked sand', hint: 'The mouse is a rake. The wind smooths it over again' },
  { id: 'silk', label: 'Silk', hint: 'Soft folds that turn slowly' },
  { id: 'city', label: 'Rainy city', hint: 'Pixel rain on a skyline. It stays dry under the mouse' },
  { id: 'pines', label: 'Snowfall', hint: 'Pixel snow over a cabin in the mountains' },
  { id: 'meadow', label: 'Meadow', hint: 'A cottage, flowers and butterflies. Fireflies at night' },
  { id: 'reef', label: 'Reef', hint: 'Fish that swim away from the mouse, under real light' },
  { id: 'lanterns', label: 'Lanterns', hint: 'Paper lanterns over a market. They swing when you pass' },
  { id: 'court', label: 'Court', hint: 'A basketball court where the plays draw themselves' },
  { id: 'shapes', label: 'Shapes', hint: 'A wall of tiles that turn as you pass over them' },
  { id: 'molten', label: 'Molten', hint: 'Slow, hot metal' },
  { id: 'pencils', label: 'Flying pencils', hint: 'Like the screensavers of old computers' },
];

export const FINISHES: Opt<FinishId>[] = [
  { id: 'clean', label: 'Clean', hint: 'Crisp white cards' },
  { id: 'sticker', label: 'Sticker', hint: 'Ink outlines, hard shadows, colored title strips' },
  { id: 'arcade', label: 'Cabinet', hint: 'Neon edges and scanline title bars' },
  { id: 'paper', label: 'Paper', hint: 'Frosted window in use, a soap-film rim' },
  { id: 'glass', label: 'Glass', hint: 'Milky windows; the one in use is clear glass' },
  { id: 'pebble', label: 'Pebble', hint: 'Soft round cards that float up when used' },
  { id: 'draft', label: 'Drafted', hint: 'Thin double lines, crosshairs at the corners' },
  { id: 'chalk', label: 'Chalked', hint: 'A wobbly line and a squiggle under the title' },
  { id: 'sign', label: 'Signage', hint: 'Black bars with a line color, like station signs' },
  { id: 'console', label: 'Console', hint: 'One-line boxes and a prompt in the title' },
  { id: 'ribbon', label: 'Ribbon', hint: 'Satin bars, a gold line, and a bow on the window in use' },
  { id: 'frost', label: 'Frost', hint: 'Snow settles on the window in use' },
  { id: 'quilt', label: 'Quilted', hint: 'Cloth edges sewn down with a running stitch' },
  { id: 'lantern', label: 'Lantern', hint: 'A string of bulbs, lit on the window in use' },
  { id: 'letterman', label: 'Letterman', hint: 'Thick team colors and ribbed cuffs' },
  { id: 'poster', label: 'Poster', hint: 'Square and heavy, with a slab of color behind' },
  { id: 'iron', label: 'Iron', hint: 'Riveted plates with a hot seam' },
  { id: 'bevel', label: 'Beveled', hint: 'Raised grey boxes from an old computer' },
];

export const BUTTONS: Opt<ButtonsId>[] = [
  { id: 'classic', label: 'Classic' },
  { id: 'jelly', label: 'Jelly', hint: 'Squishes into its shadow' },
  { id: 'arcade', label: 'Arcade', hint: 'Real key travel' },
  { id: 'stamp', label: 'Stamp', hint: 'Lands a little crooked' },
  { id: 'soap', label: 'Soap', hint: 'Round and bouncy' },
  { id: 'pebble', label: 'Pebble', hint: 'Smooth and wet' },
  { id: 'star', label: 'Starlit', hint: 'A star runs around the edge of the main buttons' },
  { id: 'plot', label: 'Plotted', hint: 'Corner marks snap in as you point' },
  { id: 'chalk', label: 'Chalk', hint: 'Scribbles itself in, and smudges' },
  { id: 'doors', label: 'Doors', hint: 'Train doors close across it' },
  { id: 'bracket', label: 'Bracketed', hint: 'The brackets step aside' },
  { id: 'stone', label: 'Stone', hint: 'Rings spread through the sand' },
  { id: 'satin', label: 'Satin', hint: 'Light slides over the cloth' },
  { id: 'drop', label: 'Raindrop', hint: 'A press sends out a ring' },
  { id: 'ice', label: 'Ice', hint: 'Cracks when you press it' },
  { id: 'stitch', label: 'Stitched', hint: 'The thread runs as you point' },
  { id: 'lantern', label: 'Lantern', hint: 'Lights up and swings' },
  { id: 'patch', label: 'Patch', hint: 'Thick felt, sewn on' },
  { id: 'shape', label: 'Shapes', hint: 'A square that turns into a circle' },
  { id: 'heat', label: 'Heated', hint: 'Goes white hot, then cools down' },
  { id: 'bevel', label: 'Beveled', hint: 'Up, and in' },
];

export const TITLE_FONTS: (Opt<TitleFontId> & { family: string })[] = [
  { id: 'ui', label: 'Same as main', family: 'var(--font-ui)' },
  { id: 'dreamdrunk', label: 'Dreamdrunk', family: "'UJI Dreamdrunk'" },
  { id: 'officebent', label: 'Officebent', family: "'UJI Officebent'" },
  { id: 'starfcked', label: 'Starf*cked', family: "'UJI Starf*cked'" },
  { id: 'pixel', label: 'Pixel', family: 'var(--font-px)' },
  { id: 'hand', label: 'Handwritten', family: 'var(--font-hand)' },
  { id: 'mono', label: 'Typewriter', family: 'var(--font-mono)' },
];

export const ANIMS: Opt<AnimId>[] = [
  { id: 'calm', label: 'Calm', hint: 'Windows just appear' },
  { id: 'normal', label: 'Normal' },
  { id: 'bouncy', label: 'Bouncy', hint: 'Pop-ins and springs' },
];

export const CLICK_FX: Opt<ClickFxId>[] = [
  { id: 'none', label: 'None' },
  { id: 'sparks', label: 'Sparks', hint: 'Little stars where you click' },
  { id: 'rings', label: 'Rings', hint: 'A ring where you click' },
];

export const CURSORS: Opt<CursorId>[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'target', label: 'Target', hint: 'A spinning target that locks onto buttons. Mouse only.' },
];

export const TITLE_FX: Opt<TitleFxId>[] = [
  { id: 'none', label: 'None' },
  { id: 'decode', label: 'Decode', hint: 'Titles scramble in when a window opens or is picked' },
  { id: 'shine', label: 'Shine', hint: 'A slow sheen of light across the title of the window in use' },
];

export type LookGroup = 'first' | 'work' | 'calm' | 'outside' | 'loud';
/** How the Looks page is laid out. */
export const LOOK_GROUPS: { id: LookGroup; label: string }[] = [
  { id: 'first', label: 'The originals' },
  { id: 'calm', label: 'Quiet' },
  { id: 'work', label: 'Down to work' },
  { id: 'outside', label: 'Somewhere else' },
  { id: 'loud', label: 'Loud' },
];

/** A look: a ready-made set of picks, plus the main font that suits it. */
export interface Look {
  id: LookId;
  label: string;
  blurb: string;
  group: LookGroup;
  font: UiFont;
  picks: Omit<Appearance, 'accent' | 'corners' | 'cursor'>;
}

export const LOOKS: Look[] = [
  {
    id: 'classic',
    label: 'Classic',
    blurb: 'UJI as it comes',
    group: 'first',
    font: 'dreamdrunk',
    picks: { palette: 'uji', background: 'board', finish: 'clean', buttons: 'classic', titleFont: 'ui', anim: 'normal', clickFx: 'none', titleFx: 'none', glare: false },
  },
  {
    id: 'sorbet',
    label: 'Sorbet Pop',
    blurb: 'Candy daylight and sticker windows',
    group: 'first',
    font: 'dreamdrunk',
    picks: { palette: 'sorbet', background: 'echo', finish: 'sticker', buttons: 'jelly', titleFont: 'dreamdrunk', anim: 'bouncy', clickFx: 'sparks', titleFx: 'none', glare: false },
  },
  {
    id: 'arcade',
    label: 'Arcade',
    blurb: 'Pixel waves, neon and a blinking cursor',
    group: 'first',
    font: 'officebent',
    picks: { palette: 'arcade', background: 'pixels', finish: 'arcade', buttons: 'arcade', titleFont: 'pixel', anim: 'normal', clickFx: 'none', titleFx: 'decode', glare: false },
  },
  {
    id: 'field',
    label: 'Field Notes',
    blurb: 'A surveyor’s notebook',
    group: 'first',
    font: 'officebent',
    picks: { palette: 'field', background: 'contours', finish: 'paper', buttons: 'stamp', titleFont: 'hand', anim: 'calm', clickFx: 'none', titleFx: 'none', glare: false },
  },
  {
    id: 'bubble',
    label: 'Bubble Glass',
    blurb: 'Soft glass over a grainy glow',
    group: 'first',
    font: 'dreamdrunk',
    picks: { palette: 'bubble', background: 'gradient', finish: 'glass', buttons: 'soap', titleFont: 'dreamdrunk', anim: 'bouncy', clickFx: 'none', titleFx: 'none', glare: true },
  },  {
    id: 'stargazer',
    label: 'Stargazer',
    blurb: 'The Milky Way behind glass windows, and starlit buttons',
    group: 'first',
    font: 'dreamdrunk',
    picks: { palette: 'night', background: 'stars', finish: 'glass', buttons: 'star', titleFont: 'dreamdrunk', anim: 'normal', clickFx: 'sparks', titleFx: 'shine', glare: false },
  },
  {
    id: 'sand',
    label: 'Sand Garden',
    blurb: 'Raked sand, smooth stones, and a leaf now and then',
    group: 'calm',
    font: 'officebent',
    picks: { palette: 'sand', background: 'sand', finish: 'paper', buttons: 'stone', titleFont: 'ui', anim: 'calm', clickFx: 'none', titleFx: 'none', glare: false },
  },
  {
    id: 'satin',
    label: 'Satin',
    blurb: 'Folds of silk, gold thread and a bow',
    group: 'calm',
    font: 'officebent',
    picks: { palette: 'satin', background: 'silk', finish: 'ribbon', buttons: 'satin', titleFont: 'starfcked', anim: 'normal', clickFx: 'none', titleFx: 'shine', glare: false },
  },
  {
    id: 'rain',
    label: 'Rainy Day',
    blurb: 'A wet pixel city, and you’re inside',
    group: 'calm',
    font: 'dreamdrunk',
    picks: { palette: 'rain', background: 'city', finish: 'glass', buttons: 'drop', titleFont: 'dreamdrunk', anim: 'calm', clickFx: 'none', titleFx: 'none', glare: false },
  },
  {
    id: 'snow',
    label: 'Snow Day',
    blurb: 'No school. A cabin, pines, and snow on your windows',
    group: 'calm',
    font: 'dreamdrunk',
    picks: { palette: 'snow', background: 'pines', finish: 'frost', buttons: 'ice', titleFont: 'dreamdrunk', anim: 'normal', clickFx: 'none', titleFx: 'none', glare: false },
  },
  {
    id: 'blueprint',
    label: 'Blueprint',
    blurb: 'Drawings that draw themselves',
    group: 'work',
    font: 'officebent',
    picks: { palette: 'blueprint', background: 'drafting', finish: 'draft', buttons: 'plot', titleFont: 'mono', anim: 'normal', clickFx: 'none', titleFx: 'none', glare: false },
  },
  {
    id: 'chalk',
    label: 'Chalk',
    blurb: 'A blackboard at night, the sidewalk by day',
    group: 'work',
    font: 'officebent',
    picks: { palette: 'chalk', background: 'chalk', finish: 'chalk', buttons: 'chalk', titleFont: 'hand', anim: 'normal', clickFx: 'none', titleFx: 'none', glare: false },
  },
  {
    id: 'transit',
    label: 'Transit',
    blurb: 'Next stop: Hypotenuse',
    group: 'work',
    font: 'officebent',
    picks: { palette: 'transit', background: 'transit', finish: 'sign', buttons: 'doors', titleFont: 'officebent', anim: 'normal', clickFx: 'none', titleFx: 'none', glare: false },
  },
  {
    id: 'terminal',
    label: 'Terminal',
    blurb: 'Green on black, or green-bar paper by day',
    group: 'work',
    font: 'officebent',
    picks: { palette: 'terminal', background: 'glyphs', finish: 'console', buttons: 'bracket', titleFont: 'mono', anim: 'calm', clickFx: 'none', titleFx: 'decode', glare: false },
  },
  {
    id: 'meadow',
    label: 'Meadow',
    blurb: 'A cottage, wildflowers, and fireflies at night',
    group: 'outside',
    font: 'dreamdrunk',
    picks: { palette: 'meadow', background: 'meadow', finish: 'quilt', buttons: 'stitch', titleFont: 'dreamdrunk', anim: 'bouncy', clickFx: 'sparks', titleFx: 'none', glare: false },
  },
  {
    id: 'deep',
    label: 'Deep End',
    blurb: 'Fish, kelp and light from far above',
    group: 'outside',
    font: 'dreamdrunk',
    picks: { palette: 'deep', background: 'reef', finish: 'pebble', buttons: 'soap', titleFont: 'dreamdrunk', anim: 'bouncy', clickFx: 'rings', titleFx: 'none', glare: false },
  },
  {
    id: 'market',
    label: 'Night Market',
    blurb: 'Paper lanterns, steam and warm light',
    group: 'outside',
    font: 'dreamdrunk',
    picks: { palette: 'market', background: 'lanterns', finish: 'lantern', buttons: 'lantern', titleFont: 'dreamdrunk', anim: 'normal', clickFx: 'none', titleFx: 'none', glare: false },
  },
  {
    id: 'varsity',
    label: 'Varsity',
    blurb: 'Game day: a court, team colors and a jacket',
    group: 'outside',
    font: 'dreamdrunk',
    picks: { palette: 'varsity', background: 'court', finish: 'letterman', buttons: 'patch', titleFont: 'officebent', anim: 'bouncy', clickFx: 'none', titleFx: 'none', glare: false },
  },
  {
    id: 'primary',
    label: 'Primary',
    blurb: 'Circles, squares and three colors',
    group: 'loud',
    font: 'officebent',
    picks: { palette: 'primary', background: 'shapes', finish: 'poster', buttons: 'shape', titleFont: 'officebent', anim: 'normal', clickFx: 'none', titleFx: 'none', glare: false },
  },
  {
    id: 'forge',
    label: 'Forge',
    blurb: 'Molten metal and buttons that go white hot',
    group: 'loud',
    font: 'officebent',
    picks: { palette: 'forge', background: 'molten', finish: 'iron', buttons: 'heat', titleFont: 'officebent', anim: 'normal', clickFx: 'sparks', titleFx: 'none', glare: false },
  },
  {
    id: 'desktop',
    label: 'Desktop ’98',
    blurb: 'Grey boxes, a teal desk and flying pencils',
    group: 'loud',
    font: 'officebent',
    picks: { palette: 'desktop', background: 'pencils', finish: 'bevel', buttons: 'bevel', titleFont: 'ui', anim: 'calm', clickFx: 'none', titleFx: 'none', glare: false },
  },
];

const ids = <T extends string>(list: { id: T }[]) => list.map((o) => o.id);
const pick = <T extends string>(v: unknown, list: { id: T }[], d: T): T => (ids(list).includes(v as T) ? (v as T) : d);
const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

/** Whatever is saved (maybe from an older or newer UJI), made whole and safe. */
export function appearanceOf(v: unknown): Appearance {
  const a = (v && typeof v === 'object' ? v : {}) as Partial<Record<keyof Appearance, unknown>>;
  const d = DEFAULT_APPEARANCE;
  const corners = typeof a.corners === 'number' && Number.isFinite(a.corners) ? Math.max(0, Math.min(28, Math.round(a.corners))) : null;
  return {
    palette: pick(a.palette, PALETTES, d.palette),
    accent: isHex(a.accent) ? a.accent.toLowerCase() : '',
    // Confetti became Stars.
    background: pick(a.background === 'confetti' ? 'stars' : a.background, BACKGROUNDS, d.background),
    finish: pick(a.finish, FINISHES, d.finish),
    buttons: pick(a.buttons, BUTTONS, d.buttons),
    titleFont: pick(a.titleFont, TITLE_FONTS, d.titleFont),
    corners,
    anim: pick(a.anim, ANIMS, d.anim),
    clickFx: pick(a.clickFx, CLICK_FX, d.clickFx),
    titleFx: pick(a.titleFx, TITLE_FX, d.titleFx),
    glare: typeof a.glare === 'boolean' ? a.glare : d.glare,
    cursor: pick(a.cursor, CURSORS, d.cursor),
  };
}

/** The picks a look makes. */
export function applyLook(current: Appearance, look: Look): Appearance {
  return { ...current, ...look.picks, accent: '', corners: null };
}

/** Which look the picks match exactly, if any. */
export function lookOf(a: Appearance): LookId | null {
  const match = LOOKS.find((l) => {
    const picks = l.picks;
    return !a.accent && a.corners == null && (Object.keys(picks) as (keyof typeof picks)[]).every((k) => a[k] === picks[k]);
  });
  return match?.id ?? null;
}

/** Surprise me: a random but coherent set of picks. */
export function shuffled(current: Appearance, rand: () => number = Math.random): Appearance {
  const any = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)];
  const palette = any(PALETTES).id;
  return {
    ...current,
    palette,
    accent: rand() < 0.35 ? any(ACCENTS) : '',
    background: any(BACKGROUNDS).id,
    finish: any(FINISHES).id,
    buttons: any(BUTTONS).id,
    titleFont: any(TITLE_FONTS).id,
    corners: null,
    anim: any(ANIMS).id,
    clickFx: rand() < 0.5 ? 'none' : any(CLICK_FX).id,
    titleFx: rand() < 0.7 ? 'none' : 'decode',
    glare: rand() < 0.4,
  };
}
