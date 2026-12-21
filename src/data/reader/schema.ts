import { z } from 'zod/v4';
// .js on purpose: api/_reader.ts runs this file as a plain ES module (see tools.ts).
import { FACT_KINDS, FIND_WHATS } from './reading.js';
import { MODEL_TOOL_TYPES, UNIT_OPTIONS } from './tools.js';

/**
 * The reading's shape (reading.ts) for structured outputs, used by the server
 * only, so zod stays out of the page. Every property is required and nothing
 * is a union, so it fits strict mode; empty strings and lists stand in for
 * "not there". The properties are in the order the model writes them, words
 * first, so the words can stream to the student.
 */

const FactSchema = z.object({
  kind: z.enum(FACT_KINDS),
  name: z.string(),
  of: z.string(),
  value: z.string(),
});

export const ReadingSchema = z.object({
  problem: z.string(),
  facts: z.array(FactSchema),
  find: z.object({ what: z.enum(FIND_WHATS), name: z.string() }),
  invented: z.string(),
  unit: z.enum(UNIT_OPTIONS),
  others: z.number(),
  marked: z.boolean(),
  tool: z.enum(['', ...MODEL_TOOL_TYPES] as [string, ...string[]]),
  fields: z.array(z.object({ name: z.string(), value: z.string() })),
  setup: z.string(),
  unsure: z.array(z.object({ snippet: z.string(), note: z.string() })),
  notMath: z.boolean(),
});
