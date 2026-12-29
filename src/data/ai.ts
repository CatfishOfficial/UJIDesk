import type { Procedure } from '../math/formula/procedure';
import type { WindowType } from '../state/types';

/**
 * The Terminal's `ai` command and api/ask.ts share these. Plain data (the
 * imports are types only): api/ask.ts runs it as an ES module on Vercel.
 */

/**
 * Always the smallest, cheapest GPT: anything bigger costs real money per question.
 * gpt-6-luna took over from gpt-5-nano, which OpenAI shut down on 2026-12-11.
 */
export const ASK_MODEL = 'gpt-6-luna';

/** The longest question the terminal will send. */
export const ASK_MAX_CHARS = 2000;

/**
 * What a reply line from api/ask.ts can be (one JSON object per line). The AI's
 * words come as text; `formula` and `tool` are what it asked UJI to work out,
 * which the browser re-runs or opens itself. An older app ignores those two.
 */
export type AskLine =
  | { type: 'text'; text: string }
  | { type: 'done'; cut?: boolean }
  | { type: 'error'; error: string }
  | { type: 'formula'; procedure: Procedure }
  | { type: 'tool'; tool: WindowType; inputs: Record<string, string> };
