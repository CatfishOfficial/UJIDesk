import type { Settings } from '../state/types';
import { UI_FONTS, isUiFont, uiFontOf } from '../state/uiFont';
import { wordTable } from '../state/wordTable';

/**
 * The desk's own settings (the ones in Settings), as the terminal sees them:
 * shared by `config` and by the theme / grid / motion / tips / scale / snap
 * commands, so both check values the same way.
 */
export interface AppSetting {
  /** The choices, as config lists them. */
  values: string[];
  help: string;
  get(s: Settings): string;
  /** The change to make, or why the value won't do. */
  set(raw: string, s: Settings): Partial<Settings> | string;
}

const ON_OFF = ['on', 'off'];
const onOff = (raw: string, apply: (on: boolean) => Partial<Settings>, name: string): Partial<Settings> | string =>
  raw === 'on' || raw === 'off' ? apply(raw === 'on') : `${name} is on or off.`;

/** Named sizes for scale; a percent from 80% to 150% works too (sudoconfig goes further). */
export const SCALE_NAMES = wordTable<number>({ small: 0.85, normal: 1, big: 1.25, giant: 1.5 });

export function parseScale(raw: string): number | string {
  const v = raw.toLowerCase();
  const pct = Number(v.replace(/%$/, ''));
  const next = SCALE_NAMES[v] ?? (Number.isFinite(pct) ? (pct > 10 ? pct / 100 : pct) : NaN);
  if (!(next >= 0.8 && next <= 1.5)) return 'scale is small, normal, big or giant, or a size from 80% to 150%.';
  return Math.round(next * 100) / 100;
}

export const APP_SETTINGS: Record<string, AppSetting> = {
  theme: {
    values: ['light', 'dark', 'dynamic'],
    help: 'Light, dark, or following the clock',
    get: (s) => s.theme,
    set: (v) => (v === 'light' || v === 'dark' || v === 'dynamic' ? { theme: v } : 'theme is light, dark or dynamic.'),
  },
  grid: {
    values: ON_OFF,
    help: 'The dot grid on the whiteboard',
    get: (s) => (s.grid ? 'on' : 'off'),
    set: (v) => onOff(v, (on) => ({ grid: on }), 'grid'),
  },
  motion: {
    values: ['system', 'reduced', 'full'],
    help: 'Follow your device, hold animations still, or always animate',
    get: (s) => s.motion,
    set: (v) => (v === 'system' || v === 'reduced' || v === 'full' ? { motion: v } : 'motion is system, reduced or full.'),
  },
  tips: {
    values: ON_OFF,
    help: 'A tip at the bottom of the screen when UJI opens',
    get: (s) => (s.tips === false ? 'off' : 'on'),
    set: (v) => onOff(v, (on) => ({ tips: on }), 'tips'),
  },
  scale: {
    values: [...Object.keys(SCALE_NAMES), '80%–150%'],
    help: 'Make everything bigger or smaller',
    get: (s) => `${Math.round((s.uiScale ?? 1) * 1000) / 10}%`,
    set: (v) => {
      const n = parseScale(v);
      return typeof n === 'string' ? n : { uiScale: n };
    },
  },
  font: {
    values: UI_FONTS.map((f) => f.id),
    help: 'The main font for menus, buttons and windows',
    get: (s) => uiFontOf(s.font),
    set: (v) => {
      const id = v.toLowerCase();
      return isUiFont(id) ? { font: id } : `font is ${UI_FONTS.map((f) => f.id).join(', ').replace(/, (?=[^,]*$)/, ' or ')}.`;
    },
  },
  snapGrid: {
    values: ON_OFF,
    help: 'Dragged windows snap to the grid',
    get: (s) => (s.arrange.grid ? 'on' : 'off'),
    set: (v, s) => onOff(v, (on) => ({ arrange: { ...s.arrange, grid: on } }), 'snapGrid'),
  },
  snapWindows: {
    values: ON_OFF,
    help: 'Dragged windows snap to each other',
    get: (s) => (s.arrange.windows ? 'on' : 'off'),
    set: (v, s) => onOff(v, (on) => ({ arrange: { ...s.arrange, windows: on } }), 'snapWindows'),
  },
  snapGuides: {
    values: ON_OFF,
    help: 'Lines that show when windows line up',
    get: (s) => (s.arrange.guides ? 'on' : 'off'),
    set: (v, s) => onOff(v, (on) => ({ arrange: { ...s.arrange, guides: on } }), 'snapGuides'),
  },
  snapSize: {
    values: ['12', '24', '48'],
    help: 'Grid spacing for snapping, in pixels',
    get: (s) => String(s.arrange.gridSize),
    set: (v, s) => (v === '12' || v === '24' || v === '48' ? { arrange: { ...s.arrange, gridSize: Number(v) as 12 | 24 | 48 } } : 'snapSize is 12, 24 or 48.'),
  },
};

/** A desk setting by name, ignoring case (config snapgrid on works too). */
export function appSetting(key: string): [string, AppSetting] | null {
  const k = Object.keys(APP_SETTINGS).find((n) => n.toLowerCase() === key.toLowerCase());
  return k ? [k, APP_SETTINGS[k]] : null;
}
