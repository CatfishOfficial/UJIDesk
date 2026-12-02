import type { Dash, View } from './render';

/** How one line of the list is drawn. Everything is optional so old saves keep working. */
export interface LineStyle {
  dash?: Dash;
  width?: number;
  opacity?: number;
  /** Shading strength for inequalities, 0–1. */
  fill?: number;
  point?: 'filled' | 'open' | 'cross';
  /** Show each point's coordinates beside it. */
  coords?: boolean;
}

export interface GraphSettings {
  grid: boolean;
  minor: boolean;
  axes: boolean;
  labels: boolean;
  /** x-axis in multiples of π. */
  piLabels: boolean;
  polar: boolean;
  deg: boolean;
  keypad: boolean;
}

export const DEFAULT_SETTINGS: GraphSettings = { grid: true, minor: true, axes: true, labels: true, piLabels: false, polar: false, deg: false, keypad: false };

export const DEFAULT_VIEW: View = { cx: 0, cy: 0, scale: 32 };

export const DEFAULT_STYLE: Required<Omit<LineStyle, 'coords'>> & { coords: boolean } = { dash: 'solid', width: 2.5, opacity: 1, fill: 0.22, point: 'filled', coords: false };
