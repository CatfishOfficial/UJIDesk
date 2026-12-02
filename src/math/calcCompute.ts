import { evaluate, formatNumber, parseExpression, type AngleMode } from './expression';
import { parseLinearExpression } from './linear';
import { fmtR } from './markup';

/**
 * One calculator line: the value, and the exact fraction when the line is plain
 * arithmetic that isn't a whole number (1/3 + 1/6 → 0.5 and "1/2"). Shared by the
 * Calculator window and the terminal's `calc`, so both answer the same way.
 */
export function compute(expr: string, angle: AngleMode = 'deg'): { value: string; exact: string | null } | { error: string } {
  try {
    const node = parseExpression(expr);
    const v = evaluate(node, 0, angle);
    let exact: string | null = null;
    const lin = parseLinearExpression(expr.replace(/%/g, '/100'));
    if (lin.ok && lin.value.x.isZero() && lin.value.y.isZero() && !lin.value.c.isInteger()) exact = fmtR(lin.value.c);
    return { value: formatNumber(v), exact };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
