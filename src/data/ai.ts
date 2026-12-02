/**
 * The Terminal's `ai` command and api/ask.ts share these. Plain data, no
 * imports: api/ask.ts runs it as an ES module on Vercel.
 */

/** Always the smallest, cheapest GPT: anything bigger costs real money per question. */
export const ASK_MODEL = 'gpt-5-nano';

/** The longest question the terminal will send. */
export const ASK_MAX_CHARS = 2000;

/** What a reply line from api/ask.ts can be (one JSON object per line). */
export type AskLine = { type: 'text'; text: string } | { type: 'done'; cut?: boolean } | { type: 'error'; error: string };
