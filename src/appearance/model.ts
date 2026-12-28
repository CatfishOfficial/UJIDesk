import type { UiFont } from '../state/types';

/**
 * Customize: how the desk looks and feels, saved in settings.appearance (and synced
 * with the account like every other setting). Each part can be picked on its own;
 * a look is just a ready-made set of picks. The Light/Dark/Dynamic choice and the
 * main font stay where they were (settings.theme, settings.font).
 */
export type PaletteId = 'uji' | 'sorbet' | 'arcade' | 'field' | 'bubble' | 'ember';
export type BackgroundId = 'board' | 'confetti' | 'echo' | 'pixels' | 'contours' | 'gradient';
export type FinishId = 'clean' | 'sticker' | 'arcade' | 'paper' | 'glass' | 'pebble';
export type ButtonsId = 'classic' | 'jelly' | 'arcade' | 'stamp' | 'soap' | 'pebble';
export type TitleFontId = 'ui' | 'dreamdrunk' | 'officebent' | 'starfcked' | 'pixel' | 'hand' | 'mono';
export type AnimId = 'calm' | 'normal' | 'bouncy';
export type ClickFxId = 'none' | 'sparks' | 'rings';
export type TitleFxId = 'none' | 'decode';
export type SoundId = 'off' | 'candy' | 'arcade' | 'paper' | 'bubble';
export type LookId = 'classic' | 'sorbet' | 'arcade' | 'field' | 'bubble';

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
  { id: 'uji', label: 'UJI', hint: 'UJI’s own colours', light: {}, dark: {} },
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
      '--board': '#1e1526', '--board-dot': 'rgba(255, 143, 177, 0.12)', '--surface': '#281c33', '--surface-2': '#30223d', '--surface-3': '#3b2b4a',
      '--line': '#45345a', '--line-strong': '#5a4673', '--ink': '#fbeefa', '--ink-2': '#dcc9e6', '--ink-3': '#a893b8', '--ink-4': '#6f5d82',
      '--accent': '#b28cff', '--coral': '#ff7a5c', '--coral-soft': '#3d2027', '--green': '#4fd1a0', '--green-soft': '#173328', '--bag': '#241a2e',
      '--graph-bg': '#221829', '--graph-minor': '#2d2137', '--graph-major': '#3b2b4a', '--graph-axis': '#a893b8',
      '--tint-1': '#4a2340', '--tint-2': '#4a3d1f', '--tint-3': '#2f2a5c', '--tint-4': '#1f4236', '--pop': '#ff6f9c',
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
    light: {
      '--board': '#f4efe3', '--board-dot': 'rgba(120, 110, 86, 0.2)', '--surface': '#fffdf7', '--surface-2': '#faf6ec', '--surface-3': '#eee8da',
      '--line': 'rgba(120, 110, 86, 0.18)', '--line-strong': 'rgba(120, 110, 86, 0.32)', '--ink': '#2c3a33', '--ink-2': '#4f5d55', '--ink-3': '#7f8a82', '--ink-4': '#b0b6ad',
      '--accent': '#5e8f7a', '--bag': '#fcf9f1', '--graph-bg': '#fffefa',
      '--tint-1': '#e7eedc', '--tint-2': '#f3e6cc', '--tint-3': '#e3e0f1', '--tint-4': '#dcebe4', '--pop': '#e2a54c',
    },
    dark: {
      '--board': '#1a1e1b', '--board-dot': 'rgba(200, 190, 160, 0.1)', '--surface': '#232925', '--surface-2': '#2a312c', '--surface-3': '#343c36',
      '--line': 'rgba(200, 190, 160, 0.14)', '--line-strong': 'rgba(200, 190, 160, 0.26)', '--ink': '#ece6d6', '--ink-2': '#c9c2b0', '--ink-3': '#958f80', '--ink-4': '#625e54',
      '--accent': '#7fb89d', '--bag': '#202622', '--graph-bg': '#1f2421', '--graph-minor': '#29302b', '--graph-major': '#363e38', '--graph-axis': '#958f80',
      '--tint-1': '#2c3a2f', '--tint-2': '#3b3424', '--tint-3': '#2f2e44', '--tint-4': '#24372f', '--pop': '#e2b25c',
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
      '--board': '#17142a', '--board-dot': 'rgba(170, 160, 255, 0.12)', '--surface': '#221e3a', '--surface-2': '#2a2546', '--surface-3': '#342e55',
      '--line': 'rgba(170, 160, 255, 0.16)', '--line-strong': 'rgba(170, 160, 255, 0.28)', '--ink': '#f1eeff', '--ink-2': '#cdc7ee', '--ink-3': '#9a93c4', '--ink-4': '#665f91',
      '--accent': '#9b8cff', '--bag': '#1e1a34', '--graph-bg': '#1d1934', '--graph-minor': 'rgba(170, 160, 255, 0.08)', '--graph-major': 'rgba(170, 160, 255, 0.16)', '--graph-axis': '#9a93c4',
      '--tint-1': '#2e2758', '--tint-2': '#4a2442', '--tint-3': '#1d3f42', '--tint-4': '#47401f', '--pop': '#ff8fc6',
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
      '--board': '#1b1412', '--board-dot': 'rgba(255, 170, 120, 0.1)', '--surface': '#261c19', '--surface-2': '#2e2320', '--surface-3': '#3a2c28',
      '--line': '#3e302b', '--line-strong': '#57443d', '--ink': '#fbeee6', '--ink-2': '#dcc6ba', '--ink-3': '#a48e83', '--ink-4': '#6e5c54',
      '--accent': '#ff8a4c', '--green': '#9bd88a', '--green-soft': '#1f2e1b', '--coral': '#ff6f61', '--coral-soft': '#3d201c', '--bag': '#221916',
      '--graph-bg': '#1f1715', '--graph-minor': '#2a201d', '--graph-major': '#3a2c28', '--graph-axis': '#a48e83',
      '--tint-1': '#3a2620', '--tint-2': '#3a3020', '--tint-3': '#33233a', '--tint-4': '#203326', '--pop': '#ffd27a',
    },
  },
];

/** The colours to draw a palette with (thumbnails, swatches, backgrounds) in light or dark. */
export const previewVars = (id: PaletteId, mode: 'light' | 'dark') => (id === 'uji' ? UJI_PREVIEW[mode] : PALETTES.find((p) => p.id === id)![mode]);

export const ACCENTS = ['#6d74cf', '#ff5a8a', '#7a3cf0', '#1592b5', '#1e9c6e', '#e2a54c', '#ff6b35', '#24232b'];

export const BACKGROUNDS: Opt<BackgroundId>[] = [
  { id: 'board', label: 'Whiteboard', hint: 'The classic board' },
  { id: 'confetti', label: 'Confetti', hint: 'Dots drifting down' },
  { id: 'echo', label: 'Echo', hint: 'Soft colour arcs (ReactDrops Radial Echo)' },
  { id: 'pixels', label: 'Pixel waves', hint: 'Dithered waves that ripple under the cursor (React Bits Dither)' },
  { id: 'contours', label: 'Contours', hint: 'A drifting map (ReactDrops Topographic Flow)' },
  { id: 'gradient', label: 'Grain', hint: 'A slow grainy gradient (React Bits Grainient)' },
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
    label: 'Arcade',
    blurb: 'Pixel waves, neon and a blinking cursor',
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
