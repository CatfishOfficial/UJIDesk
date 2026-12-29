import { procedureFromText, procedureVariables, runProcedure, type LineSources, type Problem, type Procedure, type RunResult } from './procedure.js';
import { FormulaError, type AngleMode } from './evaluate.js';
import { canonicalName, normalize, parseExpr } from './parse.js';
import { toMarkup } from './format.js';

/**
 * What the Formula window holds, and what a saved formula keeps: the typed
 * lines (formulas, and any givens or conditions written as lines) plus a table
 * of each letter's value and unit, and which letters to find. This file turns
 * that into a Procedure for the engine and pins each problem back onto the
 * line or table row it came from.
 */
export interface FormulaSheet {
  lines: string;
  /** Each letter's value and unit, by name. For a letter to find, the unit is the one to answer in. */
  values: Record<string, { value: string; unit: string }>;
  /** Letters to find. Empty: everything the formulas can give. */
  find: string[];
  sigFigs: number | 'auto';
  angle: AngleMode;
  /** What each letter stands for, from the built-in library: { v_0: 'starting velocity' }. */
  meanings?: Record<string, string>;
}

export const EMPTY_SHEET: FormulaSheet = { lines: '', values: {}, find: [], sigFigs: 3, angle: 'deg' };

export interface SheetRead {
  procedure: Procedure | null;
  warnings: string[];
  /** Letters the formulas use, in the order they first appear. */
  variables: string[];
  /** Letters given a value in the lines themselves (v_0 = 5 m/s), so their table row is locked. */
  givenInLines: string[];
  /** Letters a line says to find (find v). */
  findInLines: string[];
  sources: LineSources | null;
  /** Letters whose value came from the table, in the order they were added to the procedure. */
  fromTable: string[];
  /** A problem that stopped the lines being read at all. */
  problem: PinnedProblem | null;
}

/** A problem, pinned to the typed line (from 0) or the table row it's about. */
export interface PinnedProblem extends Problem {
  line?: number;
  variable?: string;
}

/** Reads a sheet into a procedure without running it. Never throws. */
export function readSheet(sheet: FormulaSheet): SheetRead {
  const empty: SheetRead = { procedure: null, warnings: [], variables: [], givenInLines: [], findInLines: [], sources: null, fromTable: [], problem: null };
  let text: ReturnType<typeof procedureFromText>;
  try {
    text = procedureFromText(sheet.lines);
  } catch (e) {
    const kind = e instanceof FormulaError ? e.kind : 'syntax';
    return { ...empty, problem: { message: e instanceof Error ? e.message : 'UJI couldn’t read those lines.', kind } };
  }
  const p = text.procedure;
  const variables = procedureVariables(p);
  const givenInLines = (p.given ?? []).map((g) => canonicalName(g.name) ?? g.name);
  const findInLines = [...(p.find ?? [])];
  const given = [...(p.given ?? [])];
  const units = { ...(p.units ?? {}) };
  const find = [...findInLines];
  const fromTable: string[] = [];
  const wanted = new Set(sheet.find.map((n) => canonicalName(n) ?? n));
  for (const name of variables) {
    if (givenInLines.includes(name)) continue;
    const row = sheet.values[name];
    if (wanted.has(name) || findInLines.includes(name)) {
      if (!find.includes(name)) find.push(name);
      if (row?.unit.trim() && !units[name]) units[name] = row.unit.trim();
      continue;
    }
    if (!row?.value.trim()) continue;
    given.push({ name, value: row.unit.trim() ? `${row.value.trim()} ${row.unit.trim()}` : row.value.trim() });
    fromTable.push(name);
  }
  const procedure: Procedure = {
    given,
    equations: p.equations,
    find,
    units,
    constraints: p.constraints,
    options: { sigFigs: sheet.sigFigs, angle: sheet.angle },
  };
  return { procedure, warnings: text.warnings, variables, givenInLines, findInLines, sources: text.sources, fromTable, problem: null };
}

export interface SheetRun {
  read: SheetRead;
  result: RunResult | null;
  problems: PinnedProblem[];
}

/** Reads and runs a sheet, pinning every problem to where it came from. Never throws. */
export function runSheet(sheet: FormulaSheet): SheetRun {
  const read = readSheet(sheet);
  if (!read.procedure) return { read, result: null, problems: read.problem ? [read.problem] : [] };
  const result = runProcedure(read.procedure);
  const src = read.sources!;
  const lineGivens = read.givenInLines.length;
  const pin = (p: Problem): PinnedProblem => {
    const [kind, n] = (p.at ?? '').split(':');
    const i = Number(n);
    if (kind === 'given') return i < lineGivens ? { ...p, line: src.given[i] } : { ...p, variable: read.fromTable[i - lineGivens] };
    if (kind === 'equation') return { ...p, line: src.equation[i] };
    if (kind === 'constraint') return { ...p, line: src.constraint[i] };
    if (kind === 'find' && src.find.length) return { ...p, line: src.find[0] };
    return p;
  };
  return { read, result: { ...result, warnings: [...read.warnings, ...result.warnings] }, problems: result.problems.map(pin) };
}

/** A key for "has this sheet changed since it was run?". */
export const sheetKey = (s: FormulaSheet) => JSON.stringify([s.lines.trim(), s.values, [...s.find].sort(), s.sigFigs, s.angle]);

/** Splits "5 m/s" into its number and its unit, for a table row. */
export function splitValue(raw: string): { value: string; unit: string } {
  const m = /^\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?(?:\s*[*×·]\s*10\s*\^\s*\(?[-+]?\d+\)?)?)\s*(.*)$/.exec(raw);
  return m ? { value: m[1].replace(/\s+/g, ''), unit: m[2].trim() } : { value: raw.trim(), unit: '' };
}

/** A procedure (from the AI, say) laid out as a sheet: equations and conditions as lines, givens in the table. */
export function sheetFromProcedure(proc: Procedure): FormulaSheet {
  const values: FormulaSheet['values'] = {};
  for (const g of proc.given ?? []) values[canonicalName(g.name) ?? g.name] = splitValue(g.value);
  for (const [k, u] of Object.entries(proc.units ?? {})) values[canonicalName(k) ?? k] = { value: '', unit: u };
  const sig = proc.options?.sigFigs;
  return {
    lines: [...(proc.equations ?? []), ...(proc.constraints ?? [])].join('\n'),
    values,
    find: (proc.find ?? []).map((f) => canonicalName(f) ?? f),
    sigFigs: sig === 'auto' || typeof sig === 'number' ? sig : 3,
    angle: proc.options?.angle ?? 'deg',
  };
}

/** One formula line drawn as math ("v = √(v₀² + 2ad)"), or null if it doesn't read. */
export function equationMarkup(line: string, names: Iterable<string> = []): string | null {
  const known = new Set(names);
  const sides = normalize(line).split('=');
  if (sides.length !== 2) return null;
  const lhs = sides[0].trim();
  const n = canonicalName(lhs);
  if (n) known.add(n);
  try {
    return sides.map((side) => toMarkup(parseExpr(side, known).node)).join(' = ');
  } catch {
    return null;
  }
}
