import type { VercelRequest, VercelResponse } from '@vercel/node';
import OpenAI from 'openai';
import { zodResponseFormat } from 'openai/helpers/zod';
import { z } from 'zod/v4';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
// The .js endings are load-bearing: Vercel compiles each file on its own and runs
// it as an ES module, where Node won't guess extensions (TypeScript and Vite both
// map .js back to the .ts source).
import { TOOLS } from '../src/data/tools.js';
import { RECOGNIZABLE_TOOLS, UI_EXAMPLES, checkGuess, isOwnExample, locateUncertain, readTier, withFigure, type RecognitionKind, type RecognitionTier, type RecognizableTool } from '../src/data/recognitionSchema.js';

/**
 * Reads one math/science problem out of a photo and transcribes it as plain
 * text — never solves it, never explains it. Optionally names which existing
 * tool it goes in and fills that tool's fields. The response schema is built
 * from the tool registry, so the model can only name real tools, fields and
 * choices, and the guess is still re-checked (checkGuess) before it's
 * forwarded: a wrong tool or an impossible value is dropped, not passed on.
 */

// Created on first use, after the key check in the handler: the SDK throws when
// it's constructed without a key, which at module scope would crash every
// request instead of answering with the friendly "not set up yet" error.
let client: OpenAI | null = null;
// Timeouts are set per tier on each request (a careful read can take longer).
const openai = () => (client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 1 }));

// Rate limiting needs a store that outlives any one function instance — plain
// in-memory counters don't work here since Vercel can route requests to any
// warm (or cold) instance. Optional by design: until a Redis integration is
// connected (see README), this fails open rather than blocking every request.
const hasRedis = !!(process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL);
const ratelimit = hasRedis
  ? new Ratelimit({ redis: Redis.fromEnv(), limiter: Ratelimit.slidingWindow(20, '10 m'), prefix: 'recognize' })
  : null;
// Careful reads cost several times more, so they get a tighter limit of their own on top.
const carefulLimit = hasRedis
  ? new Ratelimit({ redis: Redis.fromEnv(), limiter: Ratelimit.slidingWindow(6, '10 m'), prefix: 'recognize-careful' })
  : null;

/**
 * Every photo is read by the quick tier first. "Read it more carefully" sends
 * the same photo to a stronger one with more room to think. Both models can be
 * swapped with environment variables, no code change.
 */
const TIERS: Record<RecognitionTier, { model: string; effort: 'low' | 'medium'; maxTokens: number; timeout: number; ask: string }> = {
  quick: {
    // gpt-5-mini, not nano: nano kept misplacing lettered points on figures (which side W is on).
    model: process.env.RECOGNIZE_MODEL || 'gpt-5-mini',
    // gpt-5 models reason before answering, and that counts against
    // max_completion_tokens: at the default effort it can use up the whole
    // budget and leave no answer at all. Low effort is plenty for most reading.
    effort: 'low',
    maxTokens: 4000,
    timeout: 25_000,
    ask: 'Read the problem in this photo.',
  },
  careful: {
    model: process.env.RECOGNIZE_MODEL_CAREFUL || 'gpt-5-mini',
    effort: 'medium',
    maxTokens: 12000,
    timeout: 50_000,
    ask: 'Read the problem in this photo. A quicker reader already tried and got something wrong, so take your time: read every label and value on the figure, check exactly which side each labeled point sits on, and fill in every field the problem gives.',
  },
};

async function underLimit(limiter: Ratelimit | null, ip: string): Promise<boolean> {
  if (!limiter) return true;
  try {
    return (await limiter.limit(ip)).success;
  } catch (err) {
    // Fails open here too: a Redis hiccup shouldn't take the reader down with it.
    console.error('rate limit check failed', err);
    return true;
  }
}

/** Optional: set ALLOWED_ORIGIN to this site's own deployed URL to stop other sites from calling this endpoint directly with your key. Unset = no check. */
function originAllowed(req: VercelRequest): boolean {
  const allowed = process.env.ALLOWED_ORIGIN;
  if (!allowed) return true;
  const origin = req.headers.origin;
  return typeof origin === 'string' && origin === allowed;
}

function clientIp(req: VercelRequest): string {
  const fwd = req.headers['x-forwarded-for'];
  const first = Array.isArray(fwd) ? fwd[0] : fwd?.split(',')[0];
  return first?.trim() || (req.headers['x-real-ip'] as string) || 'unknown';
}

// Quoted rather than indexed: the model copies the unsure characters and
// locateUncertain finds them, since models can't count string positions.
const UncertainBit = z.object({
  snippet: z.string().describe('The character or few characters from "text" you can\'t make out, copied exactly as they appear there.'),
  note: z.string().describe('What else it could be, briefly (e.g. "could be 5 or S").'),
});

// One branch per tool, each field described and each choice spelled out, so
// strict structured output can't produce a tool, field or choice that doesn't
// exist. Single-value enums rather than literals keep the schema inside what
// strict mode supports.
function toolGuess(t: RecognizableTool) {
  const inputs = Object.fromEntries(
    t.fields.map((f) => {
      const { hint, options } = t.spec[f];
      return [f, (options ? z.enum(options as [string, ...string[]]) : z.string()).describe(hint)];
    }),
  );
  return z.object({ type: z.enum([t.type]), inputs: z.object(inputs) }).describe(TOOLS[t.type].title);
}

const RecognizeResult = z.object({
  text: z.string(),
  figure: z.string(),
  notMath: z.boolean(),
  uncertain: z.array(UncertainBit),
  structured: z.union([...RECOGNIZABLE_TOOLS.map(toolGuess), z.null()]),
});

function toolMenu(): string {
  return RECOGNIZABLE_TOOLS.map((t) => `- "${t.type}" (${TOOLS[t.type].title}): ${t.when} e.g. "${t.example}"`).join('\n');
}

function systemPrompt(kind: RecognitionKind | undefined): string {
  const expected = RECOGNIZABLE_TOOLS.find((t) => t.kind === kind);
  return `You read one math or science problem from a photo (handwritten, printed or a screenshot) for UJI, a homework whiteboard for students. You transcribe the problem, pick the UJI tool that solves it and fill in that tool's fields. You never solve it, hint at the answer or comment on it: the tool does the math, and the student sees what you read and which tool you picked before anything opens.

How to fill in the response:
- "text": the problem on one line of plain text, the way a student would type it: ^ for powers, sqrt() for roots, / for fractions, - for minus. Keep numbers, variables, letters and units exactly as shown (but write a spelled-out number like "seven" as 7), keep a word problem's wording, and don't correct the student's work. If the photo has several problems, read only one: the one that's circled or marked, otherwise the first complete one. When the photo is only a figure with no question, "text" just names the shape ("Triangle RST").
- "figure": everything written or marked on the problem's figure, as short facts separated by periods: every value (each angle at its corner, like m∠T = 98°; lengths and expressions on segments, like BC = 18 or WU = 2x + 3) and where each labeled point sits (W is the midpoint of RT when the problem or a tick mark says so, otherwise W is on RT). Give every value on the figure, even ones the question doesn't seem to need, because the tool reads its numbers from here; a value that isn't in "text" or "figure" is thrown away. Only what is drawn or written there, never something worked out, and never a description of the picture ("a vertical line on the left"). Look closely at which side each labeled point sits on: a point is on a side when that side's line passes through it, between its two corners. Empty when there's no figure. Example: "m∠T = 98°. m∠S = 41°. m∠R = 41°. W is on RT. U is on RS. V is on ST."
- Read only the problem itself. Ignore app or website interface around it (buttons, menus, labels, instructions) and faded placeholder or example text inside input boxes. A screenshot of an app, UJI included, whose only math is that kind of example text has no problem in it; UJI's own grey examples look like "${UI_EXAMPLES.importAny}".
- "notMath": true only when the photo shows no math or science problem at all; "text" and "figure" are then empty.
- "uncertain": one entry per character or short group of characters you can't make out (a 5 that might be an S), in reading order, with "snippet" copied exactly from "text" and "note" giving the other reading. Nothing else goes here, such as doubts about which problem to read. Empty when you can read everything.
- "structured": the tool for this problem with its fields filled in, whenever one of the tools below fits and the problem gives the values it needs. null only when no tool fits (a proof, a 3D solid, a graph to read, a topic not listed) or the values can't be read — never force a problem into the nearest tool.

Picking the tool: go by what the problem asks you to find, using each tool's description below. A right triangle with an acute angle given or asked for is "trig"; one with only sides is "pythag"; its area is "area". Two points are "slopeFromPoints" when only the slope is asked for, "pointSlope" when the line's equation is. A triangle whose side midpoints are joined (a midsegment, or a triangle "formed by connecting the midpoints") is "midsegment", even when it asks for an angle or a perimeter. So is the figure that always comes with those problems even when nothing says "midpoint": a triangle with one labeled point on each side, those three points joined into an inner triangle. When no question is shown, still fill in "midsegment" with everything the figure gives and leave "find" empty: the student picks what to find.

Filling the fields: follow each field's description and leave a field empty when the problem doesn't give it (like the side or angle it asks you to find, or an optional box such as a term number or an extra side). Every number must appear in the problem, written plainly (4, -2.5, 3/4) without units unless the field is for a unit; never calculate one. Deciding which field a given value belongs in is part of reading, not solving. For a right triangle with lettered corners — say the right angle is at C, angle A = 30° and AC = 8 — the side joining the right angle to the angle you're using is adjacent (AC), the other side touching the right angle is opposite (BC), and the side not touching the right angle is the hypotenuse (AB). In "trig" the angle you use is the one given, or the one asked for when none is given. In "midsegment" every field is a letter or a value read off the problem or its figure: tri is the big triangle's corners in the order the problem names it (RST), each midpoint field holds the letter sitting halfway along the side its description names (for RST, mid1 is on ST), and each angle, side or midsegment value goes in the field for where it is marked. Say the figure shows W halfway along RT, U halfway along RS and V halfway along ST: then tri = RST, mid1 = V, mid2 = W, mid3 = U.

UJI's tools:
${toolMenu()}
${expected ? `\nThe student opened this from "${expected.type}" (expects: ${expected.label.toLowerCase()}), but match whatever the photo actually shows, even if it's a different tool — they may have photographed something else.` : ''}`;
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
  // reading as the model writes it ({ type: 'partial', text }), then the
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
  const stream = openai().chat.completions.stream(
    {
      model: t.model,
      reasoning_effort: t.effort,
      max_completion_tokens: t.maxTokens,
      messages: [
        { role: 'system', content: systemPrompt(kind) },
        {
          role: 'user',
          content: [
            { type: 'text', text: t.ask },
            // Full resolution: letters on a figure are small, and which side a point sits on is the whole problem.
            { type: 'image_url', image_url: { url: image, detail: 'high' } },
          ],
        },
      ],
      response_format: zodResponseFormat(RecognizeResult, 'recognition'),
    },
    { timeout: t.timeout },
  );
  // A student who closes the import window stops paying for the rest of the read.
  res.on('close', () => {
    if (!res.writableEnded) stream.abort();
  });

  // The words come first in the response, then the figure's facts: show both as they arrive.
  let shown = '';
  let lastSent = 0;
  stream.on('content.delta', ({ parsed }) => {
    const p = parsed as { text?: unknown; figure?: unknown } | null;
    if (!p || typeof p.text !== 'string') return;
    const now = withFigure(p.text, typeof p.figure === 'string' ? p.figure : '');
    // A few updates a second is smooth enough, without resending the whole reading per token.
    if (now === shown || Date.now() - lastSent < 60) return;
    shown = now;
    lastSent = Date.now();
    send({ type: 'partial', text: now });
  });

  try {
    const completion = await stream.finalChatCompletion();
    const parsed = completion.choices[0]?.message.parsed;
    if (!parsed) return fail();

    // A screenshot of UJI's own import window or backpack: the only "problem" is its grey example text.
    const notMath = parsed.notMath || isOwnExample(parsed.text);
    // The student sees, edits and routes one reading: the words, then the figure's facts.
    const text = notMath ? '' : withFigure(parsed.text, parsed.figure);
    send({
      type: 'done',
      text,
      tier,
      notMath,
      uncertain: locateUncertain(text, parsed.uncertain),
      structured: notMath || !parsed.structured ? null : checkGuess(parsed.structured.type, parsed.structured.inputs, text),
    });
    res.end();
  } catch (err) {
    if (res.writableEnded || res.destroyed) return;
    console.error('recognize failed', err);
    fail();
  }
}
