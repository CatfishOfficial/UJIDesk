import type { UiFont } from '../state/types';

/**
 * Customize: how the desk looks and feels, saved in settings.appearance (and synced
 * with the account like every other setting). Each part can be picked on its own;
 * a look is just a ready-made set of picks. The Light/Dark/Dynamic choice and the
 * main font stay where they were (settings.theme, settings.font).
 */
export type PaletteId = 'uji' | 'sorbet' | 'arcade' | 'field' | 'bubble' | 'pond' | 'ember';
export type BackgroundId = 'board' | 'confetti' | 'echo' | 'pixels' | 'contours' | 'gradient' | 'pond';
export type FinishId = 'clean' | 'sticker' | 'arcade' | 'paper' | 'glass' | 'pebble';
export type ButtonsId = 'classic' | 'jelly' | 'arcade' | 'stamp' | 'soap' | 'pebble';
export type TitleFontId = 'ui' | 'dreamdrunk' | 'officebent' | 'starfcked' | 'pixel' | 'hand' | 'mono';
export type AnimId = 'calm' | 'normal' | 'bouncy';
export type ClickFxId = 'none' | 'sparks' | 'rings';
export type TitleFxId = 'none' | 'decode';
export type SoundId = 'off' | 'candy' | 'arcade' | 'paper' | 'bubble' | 'water';
export type LookId = 'classic' | 'sorbet' | 'arcade' | 'field' | 'bubble' | 'pond';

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
  /** Eased wheel scrolling with a little glide. */
  smoothScroll: boolean;
  sound: SoundId;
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
  smoothScroll: false,
  sound: 'off',
};

type Opt<T extends string> = { id: T; label: string; hint?: string };

/** Colours for each palette. 'uji' has none of its own: it is tokens.css, light or dark. */
export interface Palette extends Opt<PaletteId> {
  /** Fixed light or dark; 'uji' follows Settings → Appearance. */
  mode: 'light' | 'dark' | 'auto';
  swatch: [string, string, string];
  vars: Record<string, string>;
}

export const PALETTES: Palette[] = [
  { id: 'uji', label: 'UJI', hint: 'Light, dark or by the clock', mode: 'auto', swatch: ['#faf9f6', '#6d74cf', '#24232b'], vars: {} },
  {
    id: 'sorbet',
    label: 'Sorbet',
    mode: 'light',
    swatch: ['#fff3ea', '#ff5a8a', '#7a3cf0'],
    vars: {
      '--board': '#fff3ea', '--board-dot': 'rgba(80, 32, 170, 0.16)', '--surface': '#fffdf9', '--surface-2': '#fff6ef', '--surface-3': '#ffeadf',
      '--line': '#ead8e8', '--line-strong': '#d9bfd6', '--ink': '#2b1d4a', '--ink-2': '#4e3f6e', '--ink-3': '#7d6f97', '--ink-4': '#b3a8c6',
      '--accent': '#7a3cf0', '--coral': '#ff5a36', '--coral-soft': '#ffe6dd', '--green': '#1e9c6e', '--bag': '#fffaf4', '--graph-bg': '#fffdf9',
      '--tint-1': '#ffd9ec', '--tint-2': '#fff0b8', '--tint-3': '#dcd9ff', '--tint-4': '#c9f2dd', '--pop': '#ff5a8a',
    },
  },
  {
    id: 'arcade',
    label: 'Night arcade',
    mode: 'dark',
    swatch: ['#0d0b1f', '#8a90ea', '#4dffc3'],
    vars: {
      '--board': '#0d0b1f', '--board-dot': 'rgba(138, 144, 234, 0.12)', '--surface': '#17142e', '--surface-2': '#1e1a3a', '--surface-3': '#282347',
      '--line': '#36305e', '--line-strong': '#4d4589', '--ink': '#eeeaff', '--ink-2': '#c3bde6', '--ink-3': '#8f88bb', '--ink-4': '#5e5888',
      '--accent': '#8a90ea', '--green': '#4dffc3', '--green-soft': '#10362d', '--coral': '#ff6b9a', '--coral-soft': '#3d1830', '--bag': '#15122b',
      '--graph-bg': '#120f27', '--graph-minor': '#1d1a38', '--graph-major': '#2a2650', '--graph-axis': '#8f88bb',
      '--tint-1': '#221d44', '--tint-2': '#1c2a3f', '--tint-3': '#2a1d3f', '--tint-4': '#1b3330', '--pop': '#4dffc3',
    },
  },
  {
    id: 'field',
    label: 'Field notes',
    mode: 'light',
    swatch: ['#f4efe3', '#5e8f7a', '#6d74cf'],
    vars: {
      '--board': '#f4efe3', '--board-dot': 'rgba(120, 110, 86, 0.2)', '--surface': '#fffdf7', '--surface-2': '#faf6ec', '--surface-3': '#eee8da',
      '--line': 'rgba(120, 110, 86, 0.18)', '--line-strong': 'rgba(120, 110, 86, 0.32)', '--ink': '#2c3a33', '--ink-2': '#4f5d55', '--ink-3': '#7f8a82', '--ink-4': '#b0b6ad',
      '--accent': '#5e8f7a', '--bag': '#fcf9f1', '--graph-bg': '#fffefa',
      '--tint-1': '#e7eedc', '--tint-2': '#f3e6cc', '--tint-3': '#e3e0f1', '--tint-4': '#dcebe4', '--pop': '#e2a54c',
    },
  },
  {
    id: 'bubble',
    label: 'Bubble',
    mode: 'light',
    swatch: ['#efe9ff', '#6b5cff', '#9be7d8'],
    vars: {
      '--board': '#efe9ff', '--board-dot': 'rgba(70, 60, 120, 0.14)', '--surface': '#ffffff', '--surface-2': '#f7f4ff', '--surface-3': '#eeeafd',
      '--line': 'rgba(70, 60, 120, 0.12)', '--line-strong': 'rgba(70, 60, 120, 0.2)', '--ink': '#241f3d', '--ink-2': '#4a4468', '--ink-3': '#7b7598', '--ink-4': '#aaa5c4',
      '--accent': '#6b5cff', '--bag': '#fbf9ff', '--graph-bg': '#ffffff', '--graph-minor': 'rgba(80, 70, 140, 0.08)', '--graph-major': 'rgba(80, 70, 140, 0.16)',
      '--tint-1': '#ece6ff', '--tint-2': '#ffe6f2', '--tint-3': '#dff7f1', '--tint-4': '#fff3d6', '--pop': '#ff8fc6',
    },
  },
  {
    id: 'pond',
    label: 'Pond',
    mode: 'light',
    swatch: ['#eef9fb', '#1592b5', '#a99cf2'],
    vars: {
      '--board': '#eef9fb', '--board-dot': 'rgba(20, 90, 120, 0.16)', '--surface': '#ffffff', '--surface-2': '#f3fafc', '--surface-3': '#e6f3f7',
      '--line': 'rgba(20, 90, 120, 0.12)', '--line-strong': 'rgba(20, 90, 120, 0.22)', '--ink': '#12303d', '--ink-2': '#3d5c69', '--ink-3': '#6f8b96', '--ink-4': '#a6bcc4',
      '--accent': '#1592b5', '--bag': '#fbfeff', '--graph-bg': '#ffffff', '--graph-minor': 'rgba(20, 90, 120, 0.07)', '--graph-major': 'rgba(20, 90, 120, 0.15)',
      '--tint-1': '#e0f4f8', '--tint-2': '#eaf7e9', '--tint-3': '#ece9fb', '--tint-4': '#fdf3e2', '--pop': '#4fd1c5',
    },
  },
  {
    id: 'ember',
    label: 'Ember',
    mode: 'dark',
    swatch: ['#1b1412', '#ff8a4c', '#ffd27a'],
    vars: {
      '--board': '#1b1412', '--board-dot': 'rgba(255, 170, 120, 0.1)', '--surface': '#261c19', '--surface-2': '#2e2320', '--surface-3': '#3a2c28',
      '--line': '#3e302b', '--line-strong': '#57443d', '--ink': '#fbeee6', '--ink-2': '#dcc6ba', '--ink-3': '#a48e83', '--ink-4': '#6e5c54',
      '--accent': '#ff8a4c', '--green': '#9bd88a', '--green-soft': '#1f2e1b', '--coral': '#ff6f61', '--coral-soft': '#3d201c', '--bag': '#221916',
      '--graph-bg': '#1f1715', '--graph-minor': '#2a201d', '--graph-major': '#3a2c28', '--graph-axis': '#a48e83',
      '--tint-1': '#3a2620', '--tint-2': '#3a3020', '--tint-3': '#33233a', '--tint-4': '#203326', '--pop': '#ffd27a',
    },
  },
];

export const ACCENTS = ['#6d74cf', '#ff5a8a', '#7a3cf0', '#1592b5', '#1e9c6e', '#e2a54c', '#ff6b35', '#24232b'];

export const BACKGROUNDS: Opt<BackgroundId>[] = [
  { id: 'board', label: 'Whiteboard', hint: 'The classic board' },
  { id: 'confetti', label: 'Confetti', hint: 'Dots drifting down' },
  { id: 'echo', label: 'Echo', hint: 'Soft colour arcs (ReactDrops Radial Echo)' },
  { id: 'pixels', label: 'Pixel waves', hint: 'Dithered waves that ripple under the cursor (React Bits Dither)' },
  { id: 'contours', label: 'Contours', hint: 'A drifting map (ReactDrops Topographic Flow)' },
  { id: 'gradient', label: 'Grain', hint: 'A slow grainy gradient (React Bits Grainient)' },
  { id: 'pond', label: 'Pond', hint: 'Clicks and typing ripple the water (ReactDrops Fluid Ripples)' },
];

export const FINISHES: Opt<FinishId>[] = [
  { id: 'clean', label: 'Clean', hint: 'Crisp white cards' },
  { id: 'sticker', label: 'Sticker', hint: 'Ink outlines, hard shadows, coloured title strips' },
  { id: 'arcade', label: 'Cabinet', hint: 'Neon edges and scanline title bars' },
  { id: 'paper', label: 'Paper', hint: 'Frosted window in use, a soap-film rim' },
  { id: 'glass', label: 'Glass', hint: 'Milky windows; the one in use is clear glass' },
  { id: 'pebble', label: 'Pebble', hint: 'Soft round cards that float up when used' },
];

export const BUTTONS: Opt<ButtonsId>[] = [
  { id: 'classic', label: 'Classic' },
  { id: 'jelly', label: 'Jelly', hint: 'Squishes into its shadow' },
  { id: 'arcade', label: 'Arcade', hint: 'Real key travel' },
  { id: 'stamp', label: 'Stamp', hint: 'Lands a little crooked' },
  { id: 'soap', label: 'Soap', hint: 'Round and bouncy' },
  { id: 'pebble', label: 'Pebble', hint: 'Smooth and wet' },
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
  { id: 'sparks', label: 'Sparks', hint: 'Little stars where you click (React Bits ClickSpark)' },
  { id: 'rings', label: 'Rings', hint: 'A ring where you click' },
];

export const TITLE_FX: Opt<TitleFxId>[] = [
  { id: 'none', label: 'None' },
  { id: 'decode', label: 'Decode', hint: 'Titles scramble in when a window opens or is picked (React Bits DecryptedText)' },
];

export const SOUNDS: Opt<SoundId>[] = [
  { id: 'off', label: 'Off' },
  { id: 'candy', label: 'Candy', hint: 'Confetti, boop, blop' },
  { id: 'arcade', label: 'Arcade', hint: 'Coin, pixel, bit flip' },
  { id: 'paper', label: 'Paper', hint: 'Stamp, nib, pebble' },
  { id: 'bubble', label: 'Bubble', hint: 'Glint, bubble, dew' },
  { id: 'water', label: 'Water', hint: 'Dip, ripple, pebble' },
];

/** A look: a ready-made set of picks, plus the main font that suits it. */
export interface Look {
  id: LookId;
  label: string;
  blurb: string;
  font: UiFont;
  picks: Omit<Appearance, 'smoothScroll' | 'sound' | 'accent' | 'corners'> & { sound: Exclude<SoundId, 'off'> };
}

export const LOOKS: Look[] = [
  {
    id: 'classic',
    label: 'Classic',
    blurb: 'UJI as it comes',
    font: 'dreamdrunk',
    picks: { palette: 'uji', background: 'board', finish: 'clean', buttons: 'classic', titleFont: 'ui', anim: 'normal', clickFx: 'none', titleFx: 'none', glare: false, sound: 'candy' },
  },
  {
    id: 'sorbet',
    label: 'Sorbet Pop',
    blurb: 'Candy daylight and sticker windows',
    font: 'dreamdrunk',
    picks: { palette: 'sorbet', background: 'echo', finish: 'sticker', buttons: 'jelly', titleFont: 'dreamdrunk', anim: 'bouncy', clickFx: 'sparks', titleFx: 'none', glare: false, sound: 'candy' },
  },
  {
    id: 'arcade',
    label: 'Night Arcade',
    blurb: 'Pixel waves and neon after hours',
    font: 'officebent',
    picks: { palette: 'arcade', background: 'pixels', finish: 'arcade', buttons: 'arcade', titleFont: 'pixel', anim: 'normal', clickFx: 'none', titleFx: 'decode', glare: false, sound: 'arcade' },
  },
  {
    id: 'field',
    label: 'Field Notes',
    blurb: 'A surveyor’s notebook',
    font: 'officebent',
    picks: { palette: 'field', background: 'contours', finish: 'paper', buttons: 'stamp', titleFont: 'hand', anim: 'calm', clickFx: 'none', titleFx: 'none', glare: false, sound: 'paper' },
  },
  {
    id: 'bubble',
    label: 'Bubble Glass',
    blurb: 'Soft glass over a grainy glow',
    font: 'dreamdrunk',
    picks: { palette: 'bubble', background: 'gradient', finish: 'glass', buttons: 'soap', titleFont: 'dreamdrunk', anim: 'bouncy', clickFx: 'none', titleFx: 'none', glare: true, sound: 'bubble' },
  },
  {
    id: 'pond',
    label: 'Pond',
    blurb: 'Every click and keystroke ripples',
    font: 'dreamdrunk',
    picks: { palette: 'pond', background: 'pond', finish: 'pebble', buttons: 'pebble', titleFont: 'dreamdrunk', anim: 'normal', clickFx: 'none', titleFx: 'none', glare: true, sound: 'water' },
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
    background: pick(a.background, BACKGROUNDS, d.background),
    finish: pick(a.finish, FINISHES, d.finish),
    buttons: pick(a.buttons, BUTTONS, d.buttons),
    titleFont: pick(a.titleFont, TITLE_FONTS, d.titleFont),
    corners,
    anim: pick(a.anim, ANIMS, d.anim),
    clickFx: pick(a.clickFx, CLICK_FX, d.clickFx),
    titleFx: pick(a.titleFx, TITLE_FX, d.titleFx),
    glare: typeof a.glare === 'boolean' ? a.glare : d.glare,
    smoothScroll: typeof a.smoothScroll === 'boolean' ? a.smoothScroll : d.smoothScroll,
    sound: pick(a.sound, SOUNDS, d.sound),
  };
}

/** The picks a look makes. Scrolling stays as it was, and so does sound unless it's on (then it takes the look's pack). */
export function applyLook(current: Appearance, look: Look): Appearance {
  const { sound, ...picks } = look.picks;
  return { ...current, ...picks, accent: '', corners: null, sound: current.sound === 'off' ? 'off' : sound };
}

/** Which look the picks match exactly, if any. */
export function lookOf(a: Appearance): LookId | null {
  const match = LOOKS.find((l) => {
    const { sound: _s, ...picks } = l.picks;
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

/** Light or dark for this palette, given the theme the rest of UJI resolved. */
export const paletteMode = (palette: PaletteId, theme: 'light' | 'dark'): 'light' | 'dark' => {
  const m = PALETTES.find((p) => p.id === palette)?.mode ?? 'auto';
  return m === 'auto' ? theme : m;
};
