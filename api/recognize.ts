import type { VercelRequest, VercelResponse } from '@vercel/node';
import OpenAI from 'openai';
import { zodTextFormat } from 'openai/helpers/zod';
import { z } from 'zod/v4';
// The .js endings are load-bearing: Vercel compiles each file on its own and runs
// it as an ES module, where Node won't guess extensions (TypeScript and Vite both
// map .js back to the .ts source).
import { clientIp, limiter, originAllowed, underLimit } from './_lib.js';
import { TOOLS } from '../src/data/tools.js';
import { MAX_AFTER_READING, RECOGNIZABLE_TOOLS, UI_EXAMPLES, isOwnExample, locateUncertain, partialReading, readTier, settleGuess, thinkingLine, withFigure, type RecognitionKind, type RecognitionTier, type RecognizableTool } from '../src/data/recognitionSchema.js';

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
// Per-IP limits (see api/_lib.ts; they fail open until Redis is connected).
const ratelimit = limiter(20, '10 m', 'recognize');
// Careful reads cost several times more, so they get a tighter limit of their own on top.
const carefulLimit = limiter(6, '10 m', 'recognize-careful');

/**
 * Every photo is read by the quick tier first. "Read it more carefully" sends
 * the same photo to a stronger one with more room to think. Both models can be
 * swapped with environment variables, no code change.
 */
type Effort = 'minimal' | 'low' | 'medium' | 'high';
const EFFORTS: readonly Effort[] = ['minimal', 'low', 'medium', 'high'];
const effortFrom = (v: string | undefined, fallback: Effort): Effort => (EFFORTS.includes(v as Effort) ? (v as Effort) : fallback);

/**
 * `timeout` is the SDK's: how long to wait for the reply to start. `deadline`
 * is the whole read, start to finish, kept under the function's 60-second
 * limit (vercel.json) so the student always hears back from here, with
 * whatever was read so far, instead of the platform cutting the line.
 */
const TIERS: Record<RecognitionTier, { model: string; effort: Effort; maxTokens: number; timeout: number; deadline: number; ask: string }> = {
  quick: {
    // gpt-5-mini, not nano: nano kept misplacing lettered points on figures (which side W is on).
    model: process.env.RECOGNIZE_MODEL || 'gpt-5-mini',
    // Most of a read's wait is the model thinking before it writes anything, so
    // the first read barely thinks at all. Reasoning also counts against
    // max_output_tokens. When this misreads, the careful read thinks it through.
    effort: effortFrom(process.env.RECOGNIZE_EFFORT, 'minimal'),
    maxTokens: 4000,
    timeout: 25_000,
    deadline: 30_000,
    ask: 'Read the problem in this photo.',
  },
  careful: {
    model: process.env.RECOGNIZE_MODEL_CAREFUL || 'gpt-5-mini',
    effort: effortFrom(process.env.RECOGNIZE_EFFORT_CAREFUL, 'medium'),
    maxTokens: 12000,
    timeout: 50_000,
    deadline: 52_000,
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
  setup: z.string(),
  notMath: z.boolean(),
  uncertain: z.array(UncertainBit),
  structured: z.union([...RECOGNIZABLE_TOOLS.map(toolGuess), z.null()]),
});

function toolMenu(): string {
  return RECOGNIZABLE_TOOLS.map((t) => `- "${t.type}" (${TOOLS[t.type].title}): ${t.when} e.g. "${t.example}"`).join('\n');
}

function systemPrompt(kind: RecognitionKind | undefined): string {
  const expected = RECOGNIZABLE_TOOLS.find((t) => t.kind === kind);
  return `You read one math or science problem from a photo (handwritten, printed or a screenshot) for UJI, a homework whiteboard for students. You transcribe the problem, pick the UJI tool that solves it and fill in that tool's fields, turning a word problem into that tool's form. You never solve it, hint at the answer or comment on it: the tool does the math, and the student sees what you read and which tool you picked before anything opens.

How to fill in the response:
- "text": the problem on one line of plain text, the way a student would type it: ^ for powers, sqrt() for roots, / for fractions, - for minus. Keep numbers, variables, letters and units exactly as shown (but write a spelled-out number like "seven" as 7), keep a word problem's wording, and don't correct the student's work. If the photo has several problems, read only one: the one that's circled or marked, otherwise the first complete one. When the photo is only a figure with no question, "text" just names the shape ("Triangle RST").
- "figure": everything written or marked on the problem's figure, as short facts separated by periods: every value (each angle at its corner, like m∠T = 98°; lengths and expressions on segments, like BC = 18 or WU = 2x + 3) where each labeled point sits (W is the midpoint of RT when the problem or a tick mark says so, otherwise W is on RT), and what the marks say. Arcs drawn inside two angles with no number beside them, the same in each (one arc each, or two each), mean those two angles are congruent: write ∠M ≅ ∠O. The same tick marks across two sides (or all three) mean those sides are congruent: write MN ≅ NO. A small square drawn in a corner marks a right angle: write it as the right angle between the sides that meet there, by their values or letters (right angle between 8 and 6; right angle between 5 and x). Write a mark only as that congruence or right angle: never that a mark is there ("∠M is marked", "angle at M is marked", "arc at M") or what it looks like ("acute"). Give every value on the figure, even ones the question doesn't seem to need, because the tool reads its numbers from here; a value that isn't in "text" or "figure" is thrown away. Only what is drawn or written there, never something worked out, and never a description of the picture: no positions or layout ("Q at top", "a vertical line on the left", "MN is a side", "points P, Q, O connected") and no notes in brackets after a value. Look closely at which side each labeled point sits on: a point is on a side when that side's line passes through it, between its two corners. Empty when there's no figure: a word problem's facts stay in "text", and how you set it up goes in "setup". Examples: "m∠T = 98°. m∠S = 41°. m∠R = 41°. W is on RT. U is on RS. V is on ST." for a triangle with three points joined; "MN = 23. MO = 32. ∠M ≅ ∠O." for triangle MNO with 23 on MN, 32 on MO and one arc each at M and O.
- "setup": for a word problem, or any problem whose numbers don't go straight into the tool's fields, one or two short plain sentences on how you turned it into the tool's form: what each number stands for and where it went ("The ladder runs from its foot at (0, 0) to its top, 3 ft across and 15 ft up, at (3, 15)." or "x is the number of adult tickets and y the number of child tickets."). Never the answer or anything worked out past the setup. Empty when the problem is already in the tool's form (an equation to solve, two points, a labeled figure).
- Read only the problem itself. Ignore app or website interface around it (buttons, menus, labels, instructions) and faded placeholder or example text inside input boxes. A screenshot of an app, UJI included, whose only math is that kind of example text has no problem in it; UJI's own grey examples look like "${UI_EXAMPLES.importAny}".
- "notMath": true only when the photo shows no math or science problem at all; "text" and "figure" are then empty.
- "uncertain": one entry per character or short group of characters you can't make out (a 5 that might be an S), in reading order, with "snippet" copied exactly from "text" and "note" giving the other reading. Nothing else goes here, such as doubts about which problem to read. Empty when you can read everything.
- "structured": the tool for this problem with its fields filled in, whenever one of the tools below fits and the problem gives the values it needs, word problems included (see "Word problems" below). null only when no tool fits (a proof, a 3D solid, a graph to read, a topic not listed) or the values can't be read — never force a problem into the nearest tool.

Picking the tool: go by what the problem asks you to find, using each tool's description below. A right triangle with an acute angle given or asked for is "trig"; one with only sides is "pythag"; its area is "area". Two points are "slopeFromPoints" when only the slope is asked for, "pointSlope" when the line's equation is. A triangle whose side midpoints are joined (a midsegment, or a triangle "formed by connecting the midpoints") is "midsegment", even when it asks for an angle or a perimeter. So is the figure that always comes with those problems even when nothing says "midpoint": a triangle with one labeled point on each side, those three points joined into an inner triangle. When no question is shown, still fill in "midsegment" with everything the figure gives and leave "find" empty: the student picks what to find. A triangle with two angles or two sides marked congruent (matching arcs or tick marks, with no midpoints joined), or one called isosceles or equilateral, is "isosceles" when it asks for a side, an angle, x or the perimeter, unless a right angle is marked (then "trig" or "pythag") or it asks for the area. Arcs in two angles with no measure written on them are those marks: a triangle MNO with arcs at M and O, MN = 23, MO = 32 and "find NO" is "isosceles" with marked = angles, same = "∠M, ∠O", side3 = 23, side2 = 32, find = NO.

Filling the fields: follow each field's description and leave a field empty when the problem doesn't give it (like the side or angle it asks you to find, or an optional box such as a term number or an extra side). Every number comes from the problem, written plainly (4, -2.5, 3/4) without units unless the field is for a unit: a value it states, a number word or percent as a number (twice → 2, half → 1/2, 15% → 0.15, a dozen → 12), or 0 for a starting point (a ladder's foot, time zero, the start of a trip). Never calculate one: no unit conversions, no totals, no answers. A number the problem doesn't give in any of those ways is thrown away. Deciding which field a given value belongs in is part of reading, not solving. For a right triangle with lettered corners — say the right angle is at C, angle A = 30° and AC = 8 — the side joining the right angle to the angle you're using is adjacent (AC), the other side touching the right angle is opposite (BC), and the side not touching the right angle is the hypotenuse (AB). In "trig" the angle you use is the one given, or the one asked for when none is given. In "midsegment" every field is a letter or a value read off the problem or its figure: tri is the big triangle's corners in the order the problem names it (RST), each midpoint field holds the letter sitting halfway along the side its description names (for RST, mid1 is on ST), and each angle, side or midsegment value goes in the field for where it is marked. Say the figure shows W halfway along RT, U halfway along RS and V halfway along ST: then tri = RST, mid1 = V, mid2 = W, mid3 = U. In "isosceles" the marks go in marked and same, as drawn (matching arcs at M and O: marked = angles, same = "∠M, ∠O"), each side value goes in the field for the side it's written on (for MNO, MN = 23 is side3), and the side or angle asked for stays empty. In "pythag" with mode "two", triangle 1 is the right triangle with two sides given and triangle 2 is the one with x; the side they share is never written anywhere: leave it empty in triangle 1 and set link to where it sits in triangle 2. Say a right triangle with legs 8 and 6 has its hypotenuse along one side of a rectangle whose diagonal is 26, with x along the rectangle's long side: mode = two, a = 8, b = 6, c empty, link = a, a2 empty, b2 empty (x), c2 = 26. With mode "trap", the two parallel sides go in h1 and h2, the side they stand on at right angles in w, the slanted side in s, and x stays empty. Set "form" from what the problem asks: "simplest radical form" is radical, "nearest tenth" is tenth.

Word problems: a story that asks for a slope, a rate, an equation, two unknowns, a side, an angle, an area, a term or an average is a problem for that tool. Decide what the question asks for, pick that tool, and set the story up in the tool's form: that's part of reading, and "setup" says how. Name the input and the output (feet across and feet up, years and population, miles and cost) and keep that order everywhere.
- A slope, steepness, grade or rate of change: "slopeFromPoints" with two points (input, output). A ladder, ramp, roof or hill goes from its bottom at (0, 0) to its top at (run, rise): a ladder whose foot is 3 ft from the wall and whose top touches it 15 ft up is (0, 0) and (3, 15). Two moments (500 people in 2010, 650 in 2015) are (2010, 500) and (2015, 650).
- An equation or rule for a starting amount plus a steady rate ($25 plus $0.15 a mile): "pointSlope" with mode "slope", the point (0, starting amount) and m = the rate; a rate that takes away (loses 3 gallons an hour) is negative. Two moments and the line's equation: mode "points".
- Two unknowns with two facts about them (adult and child tickets, coins, ages, two numbers): "systems", with x and y named in "setup" and each fact as one equation (x + y = 20, 5x + 3y = 80).
- A squared unknown (a rectangle 3 longer than it is wide with area 40; a height formula equal to a value): "quadratic", with the equation as the story gives it (x(x + 3) = 40).
- A right triangle in a story (a ladder against a wall, a rectangle's diagonal, walking 3 miles north then 4 east): "pythag" with its legs and hypotenuse. With an angle of elevation or depression: "trig", where the distance along the ground is adjacent, the height is opposite, and the ladder, ramp or line of sight is the hypotenuse.
- A garden, room, pool or pizza: "area" with its shape and measurements (a pizza 12 inches across: d = 12).
- Something that starts at a value and changes by the same amount each step (2 more seats each row, doubling every hour): "sequences", with its first three terms written out from that start and step (20, 22, 24) and the term number the question asks about.
- Data in a story (test scores, temperatures): "stats" with every value.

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
  /** One read through the Responses API, streaming the reading and what the model is thinking. */
  const read = (withSummaries: boolean) => {
    const stream = openai().responses.stream(
      {
        model: t.model,
        // Photos of homework aren't kept on OpenAI's side after the read.
        store: false,
        reasoning: { effort: t.effort, ...(withSummaries ? { summary: 'auto' as const } : {}) },
        max_output_tokens: t.maxTokens,
        instructions: systemPrompt(kind),
        input: [
          {
            role: 'user',
            content: [
              { type: 'input_text', text: t.ask },
              // Full resolution: letters on a figure are small, and which side a point sits on is the whole problem.
              { type: 'input_image', image_url: image, detail: 'high' },
            ],
          },
        ],
        text: { format: zodTextFormat(RecognizeResult, 'recognition') },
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

  const finish = (parsed: z.infer<typeof RecognizeResult>) => {
    // A screenshot of UJI's own import window or backpack: the only "problem" is its grey example text.
    const notMath = parsed.notMath || isOwnExample(parsed.text);
    // The student sees, edits and routes one reading: the words, then the figure's facts.
    const text = notMath ? '' : withFigure(parsed.text, parsed.figure);
    const uncertain = locateUncertain(text, parsed.uncertain);
    send({
      type: 'done',
      text,
      tier,
      notMath,
      uncertain,
      // Checked, with the setup note and any field whose number was thrown away (the window asks about those).
      structured: notMath || !parsed.structured ? null : settleGuess({ ...parsed.structured, setup: parsed.setup }, text, uncertain.length).guess,
    });
    res.end();
  };

  /**
   * A read that didn't finish cleanly (too slow, cut off at its token limit, or
   * stuck repeating itself after the reading) still hands back what it read: the
   * whole reply if it's complete after all, otherwise the words and the figure's
   * facts with no tool guess. The tool then reads its numbers from that text.
   */
  const salvage = (): boolean => {
    try {
      const whole = RecognizeResult.safeParse(JSON.parse(raw));
      if (whole.success) {
        finish(whole.data);
        return true;
      }
    } catch {
      // Not complete JSON: fall back to the reading itself.
    }
    const p = partialReading(raw);
    const text = withFigure(p.text, p.figure);
    if (!text.trim() || isOwnExample(p.text)) return false;
    send({ type: 'done', text, tier, notMath: false, uncertain: [], structured: null, partial: true });
    res.end();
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
    if (parsed) return finish(parsed);
    console.warn('recognize: no parsed result', response.status, response.incomplete_details);
    if (!salvage()) fail();
  } catch (err) {
    clearTimeout(deadline);
    if (res.writableEnded || res.destroyed) return;
    if (stopped) console.warn(`recognize stopped (${stopped}) after ${raw.length} chars`);
    else console.error('recognize failed', err);
    if (!salvage()) fail();
  }
}
