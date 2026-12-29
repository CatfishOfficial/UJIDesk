// .js on purpose: api/ask.ts runs these files as plain ES modules.
import { z } from 'zod/v4';
import { MODEL_TOOLS, MODEL_TOOL_TYPES } from '../reader/tools.js';
import { checkGuess, guessFromFields } from '../reader/check.js';
import { runProcedure, SCOPE_NOTE, type Procedure } from '../../math/formula/index.js';
import type { WindowType } from '../../state/types.js';

/**
 * The two things the Terminal's AI can ask UJI to do. It never works numbers
 * out itself; these do, in UJI's own code:
 *
 * - run_formula: the formula engine (src/math/formula) works out a procedure
 *   the AI defines: given values, formulas, what to find.
 * - open_tool: one of UJI's solvers takes the problem, checked the same way
 *   as a photo reading (data/reader/check.ts), so a number the question
 *   never mentions is dropped rather than trusted.
 *
 * Each call's arguments are checked against a schema before anything runs.
 * What goes back to the model is short (answers and problems, no steps); the
 * full working is re-run and shown in the browser.
 */

export const PROCEDURE_ARGS = z.object({
  given: z.array(z.object({ name: z.string(), value: z.string() })),
  equations: z.array(z.string()).min(1),
  find: z.array(z.string()),
  units: z.array(z.object({ name: z.string(), unit: z.string() })),
  constraints: z.array(z.string()),
  angle: z.enum(['deg', 'rad']),
});
export type ProcedureArgs = z.infer<typeof PROCEDURE_ARGS>;

export const OPEN_TOOL_ARGS = z.object({
  tool: z.enum(MODEL_TOOL_TYPES as unknown as [string, ...string[]]),
  fields: z.array(z.object({ name: z.string(), value: z.string() })),
});

/** The model's tool list, for the Responses API. Strict: every property is required. */
export function askTools() {
  const toolList = MODEL_TOOLS.map((t) => `${t.type} (${t.when} Fields: ${t.fields.join(', ')}. e.g. "${t.example}")`).join('; ');
  return [
    {
      type: 'function' as const,
      name: 'run_formula',
      description:
        'Work out a calculation with UJI\'s formula engine. Give every known value with its unit, the formulas (one per entry, e.g. "v = sqrt(v_0^2 + 2*a*d)"), and what to find. Names: letters with optional subscripts (v_0, theta_1); write * between letters. UJI solves for any letter, checks units, and returns the answers. Never put a value you calculated in given.',
      strict: true,
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['given', 'equations', 'find', 'units', 'constraints', 'angle'],
        properties: {
          given: {
            type: 'array',
            description: 'Known values from the question, as written: {name: "v_0", value: "5 m/s"}. Unitless numbers have no unit.',
            items: { type: 'object', additionalProperties: false, required: ['name', 'value'], properties: { name: { type: 'string' }, value: { type: 'string' } } },
          },
          equations: { type: 'array', items: { type: 'string' }, description: 'Formulas, one per entry.' },
          find: { type: 'array', items: { type: 'string' }, description: 'Letters to find.' },
          units: {
            type: 'array',
            description: 'Units for answers, when the question asks for one: {name: "v", unit: "km/h"}.',
            items: { type: 'object', additionalProperties: false, required: ['name', 'unit'], properties: { name: { type: 'string' }, unit: { type: 'string' } } },
          },
          constraints: { type: 'array', items: { type: 'string' }, description: 'Conditions that pick between answers, like "t > 0".' },
          angle: { type: 'string', enum: ['deg', 'rad'], description: 'How plain numbers in trig are read.' },
        },
      },
    },
    {
      type: 'function' as const,
      name: 'open_tool',
      description: `Open one of UJI's solvers with the problem filled in, when it handles the problem. It solves it and shows the steps. Tools: ${toolList}`,
      strict: true,
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['tool', 'fields'],
        properties: {
          tool: { type: 'string', enum: [...MODEL_TOOL_TYPES] },
          fields: {
            type: 'array',
            description: 'Only the fields the question gives, values as written.',
            items: { type: 'object', additionalProperties: false, required: ['name', 'value'], properties: { name: { type: 'string' }, value: { type: 'string' } } },
          },
        },
      },
    },
  ];
}

/** A tool call's result: what the model is told, and what the terminal is sent. */
export interface ToolOutcome {
  /** JSON for the model. */
  output: string;
  /** For the browser to re-run or open. Null when the call was rejected. */
  line: { type: 'formula'; procedure: Procedure } | { type: 'tool'; tool: WindowType; inputs: Record<string, string> } | null;
  /** The call didn't work: bad arguments, or the engine reported problems. */
  failed: boolean;
}

export function procedureFromArgs(a: ProcedureArgs): Procedure {
  return {
    given: a.given,
    equations: a.equations,
    find: a.find,
    units: Object.fromEntries(a.units.map((u) => [u.name, u.unit])),
    constraints: a.constraints,
    options: { angle: a.angle },
  };
}

/** Runs one tool call. Never throws: bad arguments come back as an error the model can fix. */
export function runAskTool(name: string, rawArgs: string, question: string): ToolOutcome {
  let args: unknown;
  try {
    args = JSON.parse(rawArgs);
  } catch {
    return { output: JSON.stringify({ error: 'The arguments are not valid JSON.' }), line: null, failed: true };
  }
  if (name === 'run_formula') {
    const parsed = PROCEDURE_ARGS.safeParse(args);
    if (!parsed.success) return { output: JSON.stringify({ error: `Bad arguments: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}` }), line: null, failed: true };
    const procedure = procedureFromArgs(parsed.data);
    const r = runProcedure(procedure);
    const output = {
      ok: r.ok,
      answers: r.answers.map((a) => ({ name: a.name, value: a.text, method: a.method, ...(a.others ? { other_values: a.others } : {}) })),
      problems: r.problems.map((p) => p.message),
      warnings: r.warnings,
      note: SCOPE_NOTE,
    };
    // Even a failed run goes to the terminal: the student sees what UJI couldn't work out, and why.
    return { output: JSON.stringify(output), line: { type: 'formula', procedure }, failed: !r.ok };
  }
  if (name === 'open_tool') {
    const parsed = OPEN_TOOL_ARGS.safeParse(args);
    if (!parsed.success) return { output: JSON.stringify({ error: 'Bad arguments: tool must be one of the listed tools, with fields as {name, value}.' }), line: null, failed: true };
    const guess = guessFromFields(parsed.data.tool, parsed.data.fields);
    const checked = guess && checkGuess(guess.type, guess.inputs, question);
    if (!checked) return { output: JSON.stringify({ error: `${parsed.data.tool} can't take those fields. Check the field names and values.` }), line: null, failed: true };
    const output = {
      opened: checked.type,
      inputs: checked.inputs,
      ...(checked.emptied.length ? { cleared: checked.emptied, why: 'Those numbers are not in the question, so the student fills them in.' } : {}),
      note: 'The tool solves it and shows the steps to the student. Explain the method; do not give the answer yourself.',
    };
    return { output: JSON.stringify(output), line: { type: 'tool', tool: checked.type, inputs: checked.inputs }, failed: false };
  }
  return { output: JSON.stringify({ error: `There's no tool called ${name}.` }), line: null, failed: true };
}
