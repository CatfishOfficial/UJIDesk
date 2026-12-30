import { expect } from 'vitest';
import type { LessonGuide } from '../math/teaching';

/** Shared by the kit tests: a lesson's opening page has everything it needs and no stray markup. */
export function checkGuide(g: Omit<LessonGuide, 'khan'>, where: string) {
  expect(g.goal, where).toBeTruthy();
  expect(g.plan.length, `${where}: no plan`).toBeGreaterThan(0);
  for (const t of [g.goal, g.idea, ...g.plan, ...(g.watch ?? []), g.check ?? '', ...(g.vocab ?? []).flatMap((v) => [v.term, v.meaning])]) {
    expect(t, where).not.toMatch(/\bundefined\b|\bNaN\b/);
    expect((t ?? '').replace(/\$[^$]*\$/g, ''), `${where}: ${t}`).not.toMatch(/[{}$]/);
  }
}
