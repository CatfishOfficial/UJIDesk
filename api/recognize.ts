import type { VercelRequest, VercelResponse } from '@vercel/node';
import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
// The .js endings are load-bearing: Vercel compiles each file on its own and runs
// it as an ES module, where Node won't guess extensions (TypeScript and Vite both
// map .js back to the .ts source).
import { clientIp, limiter, originAllowed, underLimit } from './_lib.js';
import { MAX_AFTER_READING, guessFromFields, isOwnExample, locateUncertain, partialGuess, partialReading, readTier, settleGuess, thinkingLine, withFigure, type RecognitionKind, type RecognitionTier } from '../src/data/recognitionSchema.js';
import { RecognizeResult, askText, instructions, type RecognizeReply } from '../src/data/recognitionPrompt.js';

/**
 * Reads one math/science problem out of a photo and transcribes it as plain
 * text — never solves it, never explains it. Optionally names which existing
 * tool it goes in and fills in the fields the problem gives. The tool is one
 * of the real ones (an enum in the schema), and the guess is re-checked
 * (guessFromFields, checkGuess) before it's forwarded: an unknown field or an
 * impossible value is dropped, not passed on. Every read answers within 30
 * seconds, with whatever it has by then.
 */

// Created on first use, after the key check in the handler: the SDK throws when
// it's constructed without a key, which at module scope would crash every
// request instead of answering with the friendly "not set up yet" error.
let client: OpenAI | null = null;
// Timeouts are set per tier on each request. No retries: a second try can't fit in the 30 seconds.
const openai = () => (client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 0 }));
// Built once: the same for every read, so OpenAI can cache it.
const INSTRUCTIONS = instructions();
const FORMAT = zodTextFormat(RecognizeResult, 'recognition');
// Per-IP limits (see api/_lib.ts; they fail open until Redis is connected).
const ratelimit = limiter(20, '10 m', 'recognize');
// Careful reads cost several times more, so they get a tighter limit of their own on top.
const carefulLimit = limiter(6, '10 m', 'recognize-careful');

/**
 * Every photo is read by the quick tier first. "Read it more carefully" sends
 * the same photo to a stronger one with more room to think. Both models can be
 * swapped with environment variables, no code change.
 */
type Effort = 'none' | 'low' | 'medium' | 'high';
const EFFORTS: readonly Effort[] = ['none', 'low', 'medium', 'high'];
// gpt-6 models call no thinking 'none'; an old RECOGNIZE_EFFORT of 'minimal' still means that.
const effortFrom = (v: string | undefined, fallback: Effort): Effort => {
  const e = v === 'minimal' ? 'none' : v;
  return EFFORTS.includes(e as Effort) ? (e as Effort) : fallback;
};
/** The reader's default model. gpt-6.1-terra took over from gpt-5-mini, which OpenAI shut down on 2026-12-11. */
const DEFAULT_MODEL = 'gpt-6.1-terra';

/**
 * Every read answers within 30 seconds. `timeout` is the SDK's: how long to
 * wait for the reply to start. `deadline` is the whole read, start to finish;
 * then it stops and hands back whatever was read (see salvage). The client
 * gives up at 30 s, and vercel.json allows 60, so the platform never cuts in.
 */
const TIERS: Record<RecognitionTier, { model: string; effort: Effort; maxTokens: number; timeout: number; deadline: number; ask: string }> = {
  quick: {
    // Not the nano-sized model: gpt-5-nano kept misplacing lettered points on figures (which side W is on).
    model: process.env.RECOGNIZE_MODEL || DEFAULT_MODEL,
    // Low, not none: with no thinking at all gpt-5-mini saw the right angle and still
    // filed the side across from it as a leg. Getting it right beats being quick,
    // and the smaller prompt and reply leave room in the 30 seconds for this.
    // Reasoning counts against max_output_tokens.
    effort: effortFrom(process.env.RECOGNIZE_EFFORT, 'low'),
    maxTokens: 5000,
    timeout: 20_000,
    deadline: 27_000,
    ask: 'Read the problem in this photo.',
  },
  careful: {
    model: process.env.RECOGNIZE_MODEL_CAREFUL || DEFAULT_MODEL,
    // Medium: a real second look. If it runs out of time, the quick reading stays on screen.
    effort: effortFrom(process.env.RECOGNIZE_EFFORT_CAREFUL, 'medium'),
    maxTokens: 10000,
    timeout: 25_000,
    deadline: 28_000,
    ask: 'Read the problem in this photo. A quicker reader already tried and got something wrong, so take your time: read every label and value on the figure, check exactly which side each labeled point sits on, and fill in every field the problem gives.',
  },
};

/**
 * Reasoning summaries (the "what it's thinking" lines) need a verified OpenAI
 * organization; without one, OpenAI refuses any request asking for them. The
 * first refusal switches them off for as long as this instance stays warm.
 */
let summariesRefused = false;
function isSummaryRefusal(err: unknown): boolean {
  const e = err as { status?: number; message?: string } | null;
  return e?.status === 400 && /summar|verif/i.test(e.message ?? '');
}

// Send each line as soon as it's written, instead of holding the reply until the end.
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
    res.status(500).json({ error: "The server isn't set up to read photos yet (missing API key)." });
    return;
  }
  const ip = clientIp(req);
  if (!(await underLimit(ratelimit, ip))) {
    res.status(429).json({ error: "That's a lot of photos at once — give it a minute and try again." });
    return;
  }

  const { image, kind, tier: rawTier } = (req.body ?? {}) as { image?: string; kind?: RecognitionKind; tier?: unknown };
  const tier = readTier(rawTier);
  if (tier === 'careful' && !(await underLimit(carefulLimit, ip))) {
    res.status(429).json({ error: "That's a lot of careful reads at once. Give it a few minutes, or fix the reading by hand below.", tier });
    return;
  }
  if (!image || typeof image !== 'string' || !image.startsWith('data:image/')) {
    res.status(400).json({ error: 'No image to read.' });
    return;
  }
  // A resized photo should land well under this; a huge payload here means the
  // client skipped its own downscale step, not that the photo is legitimately big.
  if (image.length > 6_000_000) {
    res.status(413).json({ error: 'That image is too large. Try again — it should resize automatically.' });
    return;
  }

  // From here on the reply streams as one JSON object per line (NDJSON): the
  // reading as the model writes it ({ type: 'partial', text }) and one-line
  // notes on what it's thinking ({ type: 'thinking', text }), then the
  // result ({ type: 'done', … }) or a failure ({ type: 'error', error }). The
  // status is already sent by then, so failures travel as a line, not a code.
  res.status(200);
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('X-Accel-Buffering', 'no');
  const send = (line: object) => res.write(`${JSON.stringify(line)}\n`);
  const fail = () => {
    send({ type: 'error', error: "Couldn't read that photo. Try typing it instead.", tier });
    res.end();
  };

  const t = TIERS[tier];
  let current: { abort: () => void } | null = null;
  // A student who closes the import window stops paying for the rest of the read.
  res.on('close', () => {
    if (!res.writableEnded) current?.abort();
  });

  let shown = '';
  let lastSent = 0;
  let thinking = '';
  let sentAny = false;
  // The reply so far, kept out here so a read that stalls or runs away can still hand back its reading.
  let raw = '';
  let stopped: 'deadline' | 'runaway' | null = null;
  const deadline = setTimeout(() => {
    stopped = 'deadline';
    current?.abort();
  }, t.deadline);
  res.on('close', () => clearTimeout(deadline));
  // For the log line at the end: how long until the first words, and in all.
  const began = Date.now();
  let firstText = 0;
  /** One read through the Responses API, streaming the reading and what the model is thinking. */
  const read = (withSummaries: boolean) => {
    const stream = openai().responses.stream(
      {
        model: t.model,
        // Photos of homework aren't kept on OpenAI's side after the read.
        store: false,
        reasoning: { effort: t.effort, ...(withSummaries ? { summary: 'auto' as const } : {}) },
        max_output_tokens: t.maxTokens,
        // The same for every read (the tool the student opened is in the message), so it's cached.
        instructions: INSTRUCTIONS,
        prompt_cache_key: 'uji-recognize',
        input: [
          {
            role: 'user',
            content: [
              { type: 'input_text', text: askText(t.ask, kind) },
              // Full resolution: letters on a figure are small, and which side a point sits on is the whole problem.
              { type: 'input_image', image_url: image, detail: 'high' },
            ],
          },
        ],
        text: { format: FORMAT },
      },
      { timeout: t.timeout },
    );
    current = stream;
    // What it's thinking: the model's own short summaries of its reasoning, one line at a time.
    let summary = '';
    stream.on('response.reasoning_summary_part.added', () => {
      summary = '';
    });
    stream.on('response.reasoning_summary_text.delta', (e) => {
      summary += e.delta;
      const line = thinkingLine(summary);
      if (line && line !== thinking) {
        thinking = line;
        sentAny = true;
        send({ type: 'thinking', text: line });
      }
    });
    // The words come first in the response, then the figure's facts: show both as they arrive.
    raw = '';
    stream.on('response.output_text.delta', (e) => {
      if (!raw) firstText = Date.now();
      raw += e.delta;
      const p = partialReading(raw);
      // Past the reading, the rest is short. A model stuck repeating itself there gets stopped, and the reading kept.
      if (p.end !== null && raw.length - p.end > MAX_AFTER_READING && !stopped) {
        stopped = 'runaway';
        stream.abort();
        return;
      }
      const now = withFigure(p.text, p.figure);
      // A few updates a second is smooth enough, without resending the whole reading per token.
      if (!now || now === shown || Date.now() - lastSent < 60) return;
      shown = now;
      lastSent = Date.now();
      sentAny = true;
      send({ type: 'partial', text: now });
    });
    return stream.finalResponse();
  };

  /** One line per read in the function log, to see where the 30 seconds go. */
  const log = (outcome: string, usage?: { input_tokens: number; output_tokens: number; input_tokens_details?: { cached_tokens: number }; output_tokens_details?: { reasoning_tokens: number } }) =>
    console.log(
      `recognize ${tier} ${outcome}: first text ${firstText ? firstText - began : '-'} ms, total ${Date.now() - began} ms` +
        (usage ? `, tokens in ${usage.input_tokens} (cached ${usage.input_tokens_details?.cached_tokens ?? 0}), reasoning ${usage.output_tokens_details?.reasoning_tokens ?? 0}, out ${usage.output_tokens}` : `, ${raw.length} chars`),
    );

  const finish = (parsed: RecognizeReply, partial = false) => {
    // A screenshot of UJI's own import window or backpack: the only "problem" is its grey example text.
    const notMath = parsed.notMath || isOwnExample(parsed.text);
    // The student sees, edits and routes one reading: the words, then the figure's facts.
    const text = notMath ? '' : withFigure(parsed.text, parsed.figure);
    const uncertain = locateUncertain(text, parsed.uncertain);
    const guess = guessFromFields(parsed.tool, parsed.fields);
    send({
      type: 'done',
      text,
      tier,
      notMath,
      uncertain,
      // Checked, with the setup note and any field whose number was thrown away (the window asks about those).
      structured: notMath || !guess ? null : settleGuess({ ...guess, setup: parsed.setup }, text, uncertain.length).guess,
      ...(partial ? { partial: true } : {}),
    });
    res.end();
  };

  /**
   * A read that didn't finish cleanly (too slow, cut off at its token limit, or
   * stuck repeating itself after the reading) still hands back what it read: the
   * whole reply if it's complete after all, otherwise the words and the figure's
   * facts, with the tool and its fields when those were written before it
   * stopped. Without them, the tool reads its numbers from the text.
   */
  const salvage = (): boolean => {
    try {
      const whole = RecognizeResult.safeParse(JSON.parse(raw));
      if (whole.success) {
        finish(whole.data);
        return true;
      }
    } catch {
      // Not complete JSON: fall back to what's there.
    }
    const p = partialReading(raw);
    if (!withFigure(p.text, p.figure).trim() || isOwnExample(p.text)) return false;
    const g = partialGuess(raw);
    finish({ text: p.text, figure: p.figure, tool: g?.tool ?? '', fields: (g?.fields as RecognizeReply['fields']) ?? [], setup: '', uncertain: [], notMath: false }, true);
    return true;
  };

  try {
    let response;
    try {
      response = await read(!summariesRefused);
    } catch (err) {
      // Reasoning summaries need a verified OpenAI organization. Without one, read without them from now on.
      if (stopped || summariesRefused || sentAny || !isSummaryRefusal(err)) throw err;
      summariesRefused = true;
      console.warn('reasoning summaries refused; reading without them', err);
      response = await read(false);
    }
    clearTimeout(deadline);
    const parsed = response.output_parsed;
    log(parsed ? 'done' : `incomplete (${response.incomplete_details?.reason ?? response.status})`, response.usage);
    if (parsed) return finish(parsed);
    if (!salvage()) fail();
  } catch (err) {
    clearTimeout(deadline);
    if (res.writableEnded || res.destroyed) return;
    if (stopped) log(`stopped (${stopped})`);
    else console.error('recognize failed', err);
    if (!salvage()) fail();
  }
}
