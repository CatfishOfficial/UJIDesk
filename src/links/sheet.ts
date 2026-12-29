import type { FeedSheet } from './types';

/**
 * What a solver sent the formula engine, as a sheet a linked Formula window
 * can load: the same formulas, the same givens with their units, and the same
 * letters to find, so it works the problem through the same way.
 */
export interface RanProcedure {
  given: { name: string; value: string }[];
  equations: string[];
  find: string[];
  /** The unit to answer each found letter in. */
  units: Record<string, string>;
  constraints?: string[];
}

export function sheetFromRun(run: RanProcedure, meanings?: Record<string, string>): FeedSheet {
  const values: FeedSheet['values'] = {};
  for (const g of run.given) {
    const m = /^(\S+)\s*(.*)$/.exec(g.value.trim());
    values[g.name] = { value: m?.[1] ?? g.value, unit: m?.[2] ?? '' };
  }
  for (const name of run.find) if (!values[name]) values[name] = { value: '', unit: run.units[name] ?? '' };
  // Formulas first, then the lines that pick between answers (t >= 0).
  const lines = [...run.equations, ...(run.constraints ?? [])].join('\n');
  const used = Object.keys(values);
  const kept = meanings && Object.fromEntries(Object.entries(meanings).filter(([k]) => used.includes(k)));
  return { lines, values, find: [...run.find], ...(kept && Object.keys(kept).length ? { meanings: kept } : {}) };
}
