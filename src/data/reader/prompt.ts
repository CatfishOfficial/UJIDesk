// .js on purpose: api/recognize.ts runs this file as a plain ES module (see tools.ts).
import { MODEL_TOOLS, RECOGNIZABLE_TOOLS, UI_EXAMPLES, type RecognitionKind, type RecognizableTool } from './tools.js';

/**
 * What the photo reader is told: a format spec. It says what goes in each
 * field and where, and nothing about how geometry works: the model already
 * knows that, and route.ts makes the decisions. The one judgement left to the
 * model is naming a tool for a problem without a figure. The instructions are
 * the same for every read, so OpenAI can cache them; what changes (the tool
 * the student opened, a careful second look) goes in the message.
 * The version before this one is eval/reader/baseline/previousPrompt.ts.
 */

/** One tool the model may name: what it's for, an example, then its fields with their choices. */
function guideFor(t: RecognizableTool): string {
  // Fields that share a hint go together: "x1, y1: the first point".
  const groups: { names: string[]; hint: string }[] = [];
  for (const f of t.fields) {
    const { hint, options } = t.spec[f];
    const name = `${f}${options ? ` (${options.map((o) => o || "''").join('|')})` : ''}`;
    const same = groups.find((g) => g.hint === (hint ?? '') && !options);
    if (same) same.names.push(name);
    else groups.push({ names: [name], hint: hint ?? '' });
  }
  return `- ${t.type}: ${t.when} e.g. "${t.example}". ${groups.map((g) => `${g.names.join(', ')}: ${g.hint}`).join('; ')}`;
}

export const toolGuide = () => MODEL_TOOLS.map(guideFor).join('\n');

export function instructions(): string {
  return `Copy one problem from a photo of homework into the reply format, for UJI, a study app. Copy only: don't solve it or work anything out. UJI's code does that.

Which problem: the circled or marked one (marked: true), else the first complete one. others: how many other problems the photo shows, whole or cut off. Ignore app buttons and placeholder text like "${UI_EXAMPLES.importAny}".

Fields, in the order you write them:
- problem: the words on one line, as typed: ^ for powers, sqrt() for roots, / for fractions, digits for number words. Keep its numbers, letters and units. Describe the figure in facts, not here.
- facts: every label, mark and number a figure shows, one per item, as {kind, name, of, value} ("" when unused). Also for a shape in the words or a story. Nothing the photo doesn't show. If the figure has no letters, make some up (A, B, C…) and list them in invented.
- find: {what, name}: angle (name "RWU" or "T"), side ("DE"), value (an unknown, "x"), perimeter, area, circumference (name: the shape or ""), point ("C"), centroid ("G"), or "". unit: the length unit, if any.
- tool and fields: only when there are no facts. tool is the UJI tool below, or "" if none fits. fields are {name, value} for what the problem gives, values as written without units (twice is 2, 15% is 0.15), never calculated, leaving out what's asked. setup: for a word problem, one sentence on how the story became the fields.
- unsure: {snippet, note} for characters you can't read for sure: the snippet as it is in problem, and the other way to read it.
- notMath: true only when there's no math or science problem.

Facts (kind: name; of; value):
- shape: corners in order ("RST"), or a circle's centre; value: triangle, rectangle, square, parallelogram, trapezoid, quadrilateral or circle
- side: segment ("BC"); value: as written ("18", "2x + 3", "x")
- angle: corner ("T"), or three letters with the corner in the middle ("RWU"); value: degrees, no °
- right: the corner of a right-angle mark ("C"), or three letters when more than two segments meet there ("ADB")
- on: a point ("W"); of: the segment it sits on ("RT"); value: "midpoint" only if marked or stated
- equal: everything with the same tick marks or arcs ("MN, NO" or "∠M, ∠O")
- parallel: segments with matching arrows ("DE, BC")
- point: a point ("A"); value: "(1, -2)"
- centroid: the centroid ("G"); of: its triangle ("ABC")
- radius, diameter: the segment if lettered ("OA"); value: the length
- height: the segment if lettered ("AD"); of: the side it meets at a right angle ("BC"); value: the length
- exterior: three letters, corner in the middle ("ACD"); of: the triangle ("ABC"); value: degrees
A number goes with the side or angle it's written beside.

UJI's conventions for word problems: two moments are two points, like (2010, 500) and (2015, 650); a fee plus a rate is pointSlope, mode slope, point (0, fee), m the rate (negative if it takes away); two unknowns are systems, one equation per fact; a sequence gets its first three terms.

Tools (fields; choices in brackets):
${toolGuide()}

Example: a right triangle, square at C, 8 along AC, x along BC, 12 along AB, "Solve for x." → problem "Solve for x."; facts: shape ABC triangle; right C; side AC 8; side BC x; side AB 12; find: value x.`;
}

/**
 * The message with the photo: what to do, the tool the student opened (a hint,
 * not a rule), and on a careful second look, what was wrong with the first.
 * The doubts come from UJI's own checks (checkFigure, a tool that couldn't
 * solve it), but through the browser, so they're capped.
 */
export function askText(kind: RecognitionKind | undefined, careful = false, doubts: readonly unknown[] = []): string {
  const t = RECOGNIZABLE_TOOLS.find((x) => x.kind === kind);
  const parts = ['Read the problem in this photo.'];
  if (t) parts.push(`The student opened this from UJI's ${t.type} tool, so it's probably (not certainly) that kind of problem.`);
  if (careful) {
    const notes = doubts
      .filter((d): d is string => typeof d === 'string')
      .slice(0, 3)
      .map((d) => d.replace(/\s+/g, ' ').trim().slice(0, 200))
      .filter(Boolean);
    parts.push(
      `This is a second, careful look: ${notes.length ? `a quicker reading didn't add up (${notes.join(' ')})` : 'the student says a quicker reading got something wrong'}. Read every letter, mark and number on the figure again, and check which side or corner each number sits beside.`,
    );
  }
  return parts.join(' ');
}
