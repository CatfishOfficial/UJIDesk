import { useEffect } from 'react';
import { useWorkspace } from './store';
import type { UiFont } from './types';

/** Settings → Font, in the order Settings shows them. The CSS for each lives in styles/fonts.css. */
export const UI_FONTS: { id: UiFont; label: string; family: string }[] = [
  { id: 'dreamdrunk', label: 'Dreamdrunk', family: "'UJI Dreamdrunk'" },
  { id: 'officebent', label: 'Officebent', family: "'UJI Officebent'" },
  { id: 'starfcked', label: 'Starf*cked', family: "'UJI Starf*cked'" },
  { id: 'display', label: 'UJI Display', family: "'UJI Display'" },
  { id: 'classic', label: 'Classic', family: "'Inter Variable'" },
];

export const DEFAULT_UI_FONT: UiFont = 'dreamdrunk';

export const isUiFont = (v: unknown): v is UiFont => UI_FONTS.some((f) => f.id === v);

/** Applies Settings → Font as data-font on <html>, which swaps --font-ui. */
export function useApplyUIFont() {
  const font = useWorkspace((s) => s.settings.font);
  useEffect(() => {
    const root = document.documentElement;
    if (isUiFont(font) && font !== DEFAULT_UI_FONT) root.dataset.font = font;
    else delete root.dataset.font;
  }, [font]);
}
