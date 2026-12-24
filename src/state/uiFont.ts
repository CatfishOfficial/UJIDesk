import { useEffect } from 'react';
import { useWorkspace } from './store';
import type { UiFont } from './types';

/** Settings → Font, in the order Settings shows them. The CSS for each lives in styles/fonts.css. */
export const UI_FONTS: { id: UiFont; label: string; family: string }[] = [
  { id: 'dreamdrunk', label: 'Dreamdrunk', family: "'UJI Dreamdrunk'" },
  { id: 'officebent', label: 'Officebent', family: "'UJI Officebent'" },
  { id: 'starfcked', label: 'Starf*cked', family: "'UJI Starf*cked'" },
];

export const DEFAULT_UI_FONT: UiFont = 'dreamdrunk';

export const isUiFont = (v: unknown): v is UiFont => UI_FONTS.some((f) => f.id === v);

/** The font in use: a choice that's no longer offered (UJI Display, Classic) counts as the default. */
export const uiFontOf = (v: unknown): UiFont => (isUiFont(v) ? v : DEFAULT_UI_FONT);

/** Applies Settings → Font as data-font on <html>, which swaps --font-ui. */
export function useApplyUIFont() {
  const font = useWorkspace((s) => s.settings.font);
  useEffect(() => {
    const root = document.documentElement;
    const id = uiFontOf(font);
    if (id !== DEFAULT_UI_FONT) root.dataset.font = id;
    else delete root.dataset.font;
  }, [font]);
}
