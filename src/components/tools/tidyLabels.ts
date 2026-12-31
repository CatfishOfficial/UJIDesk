import { useEffect, useLayoutEffect, useRef } from 'react';

/** Layout effects have nothing to do when a figure is drawn to text (tests), and React says so out loud. */
const useSoon = typeof document === 'undefined' ? useEffect : useLayoutEffect;

type Box = [x0: number, y0: number, x1: number, y1: number];
/** Where a label may move to when its own spot is taken: itself, then a line up or down, then further off. */
const MOVES: [number, number][] = [[0, 0], [0, -11], [0, 11], [0, 14], [0, -14], [0, 23], [0, -23], [14, 0], [-14, 0], [24, 0], [-24, 0], [30, 11], [-30, 11]];

/** Letters fixed to the drawing come first, then a point's label, then an axis's name, then the numbers along an axis. */
const rank = (t: Element) => {
  const c = t.classList;
  if (c.contains('fig-key')) return 0;
  if (c.contains('fig-label')) return 1;
  if (c.contains('kit-axis-name') || c.contains('kit-guide-label') || c.contains('is-name')) return 2;
  return 3;
};

/** Moves labels off each other, and hides an axis number that would sit under one. */
export function tidyLabels(svg: SVGSVGElement) {
  const view = svg.viewBox.baseVal;
  const texts = [...svg.querySelectorAll<SVGTextElement>('text')].filter((t) => t.textContent?.trim() && !t.closest('[transform], [data-still]'));
  for (const t of texts) {
    t.style.removeProperty('visibility');
    t.style.removeProperty('translate');
  }
  const taken: Box[] = [];
  const over = (a: Box) => taken.reduce((sum, b) => sum + Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])), 0);
  const order = texts.map((t, i) => ({ t, i, r: rank(t) })).sort((a, b) => a.r - b.r || a.i - b.i);
  for (const { t, r } of order) {
    let b: DOMRect;
    try {
      b = t.getBBox();
    } catch {
      return; // not on the page yet
    }
    if (!b.width) continue;
    // A line of text's box has room above and below the letters.
    const own: Box = [b.x - 1, b.y + b.height * 0.18, b.x + b.width + 1, b.y + b.height * 0.86];
    if (r === 0) {
      taken.push(own);
      continue;
    }
    if (r === 3) {
      if (over(own) > 0) t.style.visibility = 'hidden';
      else taken.push(own);
      continue;
    }
    let best = { bad: Infinity, move: MOVES[0], box: own };
    for (const move of MOVES) {
      const box: Box = [own[0] + move[0], own[1] + move[1], own[2] + move[0], own[3] + move[1]];
      const inside = box[0] >= view.x && box[1] >= view.y && box[2] <= view.x + view.width && box[3] <= view.y + view.height;
      const bad = over(box) + (move === MOVES[0] || inside ? 0 : 1e6);
      if (bad < best.bad) best = { bad, move, box };
      if (!bad) break;
    }
    if (best.move !== MOVES[0]) t.style.translate = `${best.move[0]}px ${best.move[1]}px`;
    taken.push(best.box);
  }
}

/**
 * Put the ref on a figure's svg and its labels stay readable whatever the numbers are.
 * It looks again when `on` changes (left out: every time the figure is drawn).
 */
export function useTidyLabels<T extends SVGSVGElement = SVGSVGElement>(on?: unknown) {
  const ref = useRef<T>(null);
  useSoon(() => {
    if (ref.current) tidyLabels(ref.current);
  }, on === undefined ? undefined : [on]);
  return ref;
}
