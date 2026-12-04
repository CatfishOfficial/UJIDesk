import { z } from 'zod/v4';
// .js on purpose: api/recognize.ts runs this file as a plain ES module on Vercel.
import { RECOGNIZABLE_TOOLS, UI_EXAMPLES, type RecognitionKind, type RecognizableTool } from './recognitionSchema.js';

/**
 * What the photo reader is told, and the shape of its reply. Kept small on
 * purpose: every read has to come back within 30 seconds, and the reader
 * spends that time writing, so it names a tool and writes only the fields the
 * problem gives (not every blank field of every tool). The instructions are
 * the same for every read, so OpenAI can cache them; what differs (the tool
 * the student opened) goes in the message instead. recognitionPrompt.test.ts
 * keeps an eye on the size.
 */

/**
 * One tool: what it's for, an example, then its fields with their choices and
 * a short hint each. Fields side by side with the same hint share it
 * ("ang1, ang2, ang3: …"), which keeps the triangle tools short.
 */
function guideFor(t: RecognizableTool): string {
  const groups: { names: string[]; hint: string; options?: readonly string[] }[] = [];
  for (const f of t.fields) {
    const { hint, options } = t.spec[f];
    const last = groups[groups.length - 1];
    if (last && last.hint === hint && !options && !last.options) last.names.push(f);
    else groups.push({ names: [f], hint, options });
  }
  const fields = groups.map((g) => `${g.names.join(', ')}${g.options ? ` (${g.options.map((o) => o || "''").join('|')})` : ''}: ${g.hint}`).join('; ');
  return `- ${t.type}: ${t.when} e.g. "${t.example}"\n  ${fields}`;
}

export const toolGuide = () => RECOGNIZABLE_TOOLS.map(guideFor).join('\n');

export function instructions(): string {
  return `You read one math or science problem from a photo for UJI, a homework app: transcribe it, pick the tool that solves it and fill in its fields. Never solve it or hint at the answer.

Reply:
- text: the problem on one line as a student would type it (^, sqrt(), /), keeping its numbers, letters, units and wording; number words as digits. Of several problems, the marked one, else the first complete one. A bare figure: name the shape ("Triangle RST"). Ignore app interface and faded placeholder text (UJI's: "${UI_EXAMPLES.importAny}").
- figure: every value and mark on the figure as short facts separated by periods: angles at corners (m∠T = 98°), lengths or expressions on segments (BC = 18, WU = 2x + 3), and where each labeled point sits (W is the midpoint of RT if marked or stated, else W is on RT; check which side it's on). Matching arcs in two angles with no number: ∠M ≅ ∠O. Matching ticks: MN ≅ NO. A small square in a corner: right angle between the two sides meeting at that corner (right angle between 8 and x), then the value on the side that doesn't touch that corner (12 is across from the right angle). Nothing else: no layout, no "is marked", no notes in brackets. Empty with no figure.
- tool, fields: the tool for what is asked, and only the fields the problem gives, as {name, value}. tool "" if none fits (a proof, a 3D solid, reading a graph); never force one.
- setup: a word problem only: one short sentence on how the story became the fields. Never the answer.
- uncertain: each character you can't make out (snippet exactly from text, note the other reading).
- notMath: true only when there's no math or science problem.

Values: as written (4, -2.5, 3/4, 2x + 10), no units or °. Only numbers the problem gives (twice → 2, 15% → 0.15, 0 for a start). Never calculate: no conversions, totals or answers. Leave out what is asked for.

Choosing: by what is asked. Right triangle with an acute angle given or asked: trig; only sides: pythag; its area: area. Two points: slope only is slopeFromPoints, the line's equation pointSlope. Midpoints joined: midsegment. Angles or sides marked congruent (isosceles, equilateral), no right angle: isosceles. Right angle at C, angle A: AC is adjacent, BC opposite, AB the hypotenuse.

Word problems: set the story into the tool. A ladder or ramp runs from (0, 0) to (run, rise). Two moments are points (2010, 500), (2015, 650). A fee plus a rate: pointSlope, mode slope, (0, fee), m = rate (negative if it takes away). Two unknowns: systems, an equation per fact. A squared unknown: quadratic. A steady step: sequences, first three terms. Data: stats.

Examples:
- Triangle RST, W halfway along RT, U on RS, V on ST, joined: midsegment; tri RST, mid1 V, mid2 W, mid3 U.
- Triangle MNO, one arc each at M and O, MN = 23, MO = 32, find NO: isosceles; marked angles, same "∠M, ∠O", side3 23, side2 32, find NO.
- Right triangle with legs 8 and 6, its hypotenuse a side of a rectangle with diagonal 26, x the long side: pythag; mode two, a 8, b 6, link a, c2 26 (the shared side is never written).

Tools and fields (choices in brackets):
${toolGuide()}`;
}

/** The message with the photo: what to do, plus the tool the student opened (a hint, not a rule). */
export function askText(base: string, kind: RecognitionKind | undefined): string {
  const t = RECOGNIZABLE_TOOLS.find((x) => x.kind === kind);
  return t ? `${base} The student opened this from ${t.type}, but pick whatever tool the photo really needs.` : base;
}

// Quoted rather than indexed: the reader copies the unsure characters and
// locateUncertain finds them, since models can't count string positions.
const UncertainBit = z.object({
  snippet: z.string().describe('characters from text, copied exactly'),
  note: z.string().describe('the other reading'),
});

/**
 * The reply, in the order it's written: the reading first (it streams to the
 * student), then the guess, then the extras. Fields are free-form pairs; the
 * server checks them against the real tools (guessFromFields, checkGuess).
 */
export const RecognizeResult = z.object({
  text: z.string(),
  figure: z.string(),
  tool: z.enum(['', ...RECOGNIZABLE_TOOLS.map((t) => t.type)] as [string, ...string[]]),
  fields: z.array(z.object({ name: z.string(), value: z.string() })),
  setup: z.string(),
  uncertain: z.array(UncertainBit),
  notMath: z.boolean(),
});

export type RecognizeReply = z.infer<typeof RecognizeResult>;
