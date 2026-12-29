/**
 * The UJI Formula Engine. The AI or a student defines the procedure: given
 * values, formulas and what to find. UJI parses it with a fixed grammar (never
 * running it as code), checks units and domains, solves it one unknown at a
 * time, and writes down every operation it ran. See docs/HOW-UJI-WORKS.md,
 * "The formula engine".
 */
export { runProcedure, procedureFromText, procedureVariables, parseGivenValue, SCOPE_NOTE, type LineSources, type Procedure, type RunOptions, type RunResult, type Answer, type Problem } from './procedure.js';
export { parseExpr, canonicalName, LIMITS, FormulaSyntaxError, type Node } from './parse.js';
export { FormulaError, type AngleMode } from './evaluate.js';
export { parseUnit, formatDim, UnitError, type Quantity, type Unit } from './units.js';
export { nameMarkup, namePlain, toMarkup } from './format.js';
