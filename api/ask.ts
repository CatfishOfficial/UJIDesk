import type { VercelRequest, VercelResponse } from '@vercel/node';
import OpenAI from 'openai';
// .js endings: Vercel runs these files as plain ES modules (see api/recognize.ts).
import { SIGN_IN_HINT, caller, limiter, originAllowed, overLimit, type Limits } from './_lib.js';
import { ASK_MAX_CHARS, ASK_MODEL, type AskLine } from '../src/data/ai.js';
import { askInstructions } from '../src/data/ask/prompt.js';
import { askTools } from '../src/data/ask/tools.js';
import { askLoop, type ModelTurn } from '../src/data/ask/loop.js';

/**
 * The Terminal's `ai` command: one question in, a short plain-text answer
 * streamed back. Always the cheapest model (ASK_MODEL, gpt-6-luna) with no
 * reasoning, with a capped reply. Every question goes through OpenAI's
 * (free) moderation check first, since students type whatever they like.
 * Nothing is kept on OpenAI's side (store: false), and nothing is logged here.
 *
 * The model never does the math: it can call run_formula (UJI's formula
 * engine) or open_tool (one of UJI's solvers). src/data/ask/loop.ts runs that
 * conversation; each tool result is also streamed to the browser, which
 * re-runs it and shows UJI's own working beside the AI's words.
 */

let client: OpenAI | null = null;
// No retries, and 20 s to start answering: every answer has to be done within 30 seconds.
const openai = () => (client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 0, timeout: 20_000 }));
/** The whole answer, start to finish; then it ends there, keeping what was said. */
const DEADLINE = 30_000;

// A burst of questions, then a wait: per student when signed in, per network when not
// (api/_lib.ts; they fail open until Redis is connected).
const BURST = "That's a lot of questions at once. Give it a few minutes.";
const DAY = "That's today's questions used up. Try again tomorrow.";
const LIMITS: Limits = {
  student: [
    { limiter: limiter(15, '10 m', 'ask-student'), message: BURST },
    { limiter: limiter(100, '24 h', 'ask-student-day'), message: DAY },
  ],
  network: [{ limiter: limiter(200, '10 m', 'ask-network'), message: 'Lots of questions are being asked on this network right now. Give it a few minutes.' }],
  guest: [
    { limiter: limiter(15, '10 m', 'ask'), message: `${BURST}${SIGN_IN_HINT}` },
    { limiter: limiter(100, '24 h', 'ask-day'), message: `${DAY}${SIGN_IN_HINT}` },
  ],
};

const MAX_TOKENS = 900;

// Built once: the same on every question, so OpenAI caches them.
const INSTRUCTIONS = askInstructions();
const TOOLS = askTools();

export const config = { supportsResponseStreaming: true };

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Use POST.' });
    return;
  }
  if (!originAllowed(req)) {
    res.status(403).json({ error: 'Not allowed from this origin.' });
    return;
  }
  if (!process.env.OPENAI_API_KEY) {
    res.status(500).json({ error: "The AI isn't set up on this server yet (missing API key)." });
    return;
  }
  const over = await overLimit(await caller(req), LIMITS);
  if (over) {
    res.status(429).json({ error: over });
    return;
  }

  const started = Date.now();
  const { prompt } = (req.body ?? {}) as { prompt?: unknown };
  const question = typeof prompt === 'string' ? prompt.trim() : '';
  if (!question) {
    res.status(400).json({ error: 'Ask something: ai <your question>' });
    return;
  }
  if (question.length > ASK_MAX_CHARS) {
    res.status(413).json({ error: `That's too long: keep it under ${ASK_MAX_CHARS} characters.` });
    return;
  }

  try {
    const mod = await openai().moderations.create({ model: 'omni-moderation-latest', input: question });
    if (mod.results.some((r) => r.flagged)) {
      res.status(400).json({ error: "The AI won't answer that one. If something's wrong, talk to a teacher, counselor or someone you trust." });
      return;
    }
  } catch (err) {
    // Fails closed: students' questions don't go out unchecked.
    console.error('moderation failed', err);
    res.status(503).json({ error: "The AI couldn't check that question just now. Try again in a moment." });
    return;
  }

  res.status(200);
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('X-Accel-Buffering', 'no');
  const send = (line: AskLine) => res.write(`${JSON.stringify(line)}\n`);

  // The stream in flight: Ctrl+C or the deadline stops it.
  let current: { abort: () => void } | null = null;
  let stopped = false;
  res.on('close', () => {
    if (!res.writableEnded) {
      stopped = true;
      current?.abort();
    }
  });
  // The moderation check above already took some of the 30 seconds.
  let late = false;
  let said = false;
  const deadline = setTimeout(() => {
    late = true;
    stopped = true;
    current?.abort();
  }, Math.max(5_000, DEADLINE - (Date.now() - started)));

  const callModel = async (input: unknown[], final: boolean): Promise<ModelTurn> => {
    if (stopped) throw new Error('stopped');
    const stream = openai().responses.stream({
      model: ASK_MODEL,
      store: false,
      // gpt-6 models take 'none', not 'minimal'.
      reasoning: { effort: 'none' },
      max_output_tokens: MAX_TOKENS,
      instructions: INSTRUCTIONS,
      prompt_cache_key: 'uji-ask',
      tools: TOOLS,
      tool_choice: final ? 'none' : 'auto',
      parallel_tool_calls: false,
      input: input as never,
    });
    current = stream;
    stream.on('response.output_text.delta', (e) => {
      said = true;
      send({ type: 'text', text: e.delta });
    });
    const response = await stream.finalResponse();
    const calls = response.output.flatMap((i) => (i.type === 'function_call' ? [{ call_id: i.call_id, name: i.name, arguments: i.arguments }] : []));
    // With store: false, OpenAI hasn't kept this turn, so it goes back as plain items (no ids).
    const items = response.output.flatMap((i): unknown[] =>
      i.type === 'function_call'
        ? [{ type: 'function_call', call_id: i.call_id, name: i.name, arguments: i.arguments }]
        : i.type === 'message'
          ? [{ role: 'assistant', content: i.content.flatMap((c) => (c.type === 'output_text' ? [c.text] : [])).join('') }]
          : [],
    );
    return { calls, items, incomplete: response.status === 'incomplete' };
  };

  try {
    const r = await askLoop({ question, callModel, onTool: (line) => send(line) });
    clearTimeout(deadline);
    send({ type: 'done', cut: r.incomplete });
    res.end();
  } catch (err) {
    clearTimeout(deadline);
    if (res.writableEnded || res.destroyed) return;
    // Out of time: what it said so far stands, marked as cut short.
    if (late && said) send({ type: 'done', cut: true });
    else {
      if (!late) console.error('ask failed', err);
      send({ type: 'error', error: late ? 'The AI took too long. Try again in a moment.' : "The AI didn't answer. Try again in a moment." });
    }
    res.end();
  }
}
