import type { WindowType } from '../../state/types';
import { solveArea, solvePythag } from '../../math/geometry';
import { pyMode, solvePythagMulti } from '../../math/pythagMulti';
import { solveTrig } from '../../math/trig';
import { solveMidsegment } from '../../math/midsegment';
import { solveIsosceles } from '../../math/isosceles';
import { solveTriangleAngles } from '../../math/triangleAngles';
import { solveCentroid } from '../../math/centroid';

export type Solved = { ok: true; answer: string } | { ok: false; message: string };

/**
 * Solves a shape tool's inputs the way the tool itself will, without opening
 * it: the router's last check (a tool that can't solve what was read is a sign
 * of a misread) and the eval's answer key. Null for the other tools.
 */
export function solveShape(type: WindowType, inputs: Record<string, string>): Solved | null {
  const r = (() => {
    switch (type) {
      case 'pythag':
        return pyMode(inputs) === 'one' ? solvePythag({ a: inputs.a ?? '', b: inputs.b ?? '', c: inputs.c ?? '' }) : solvePythagMulti(inputs);
      case 'trig':
        return solveTrig(inputs);
      case 'area':
        return solveArea(inputs);
      case 'midsegment':
        return solveMidsegment(inputs);
      case 'isosceles':
        return solveIsosceles(inputs);
      case 'triangleAngles':
        return solveTriangleAngles(inputs);
      case 'centroid':
        return solveCentroid(inputs);
      default:
        return null;
    }
  })();
  if (!r) return null;
  return r.kind === 'error' ? { ok: false, message: r.message } : { ok: true, answer: r.answerPlain };
}

/** An answer's numbers, so two tools (or two namings) that agree compare equal: "∠R = 41°" and "m∠R = 41°". */
export const answerNumbers = (answer: string) => (answer.replace(/[−–]/g, '-').match(/-?\d*\.?\d+/g) ?? []).map((n) => String(Number(n))).join(' ');
