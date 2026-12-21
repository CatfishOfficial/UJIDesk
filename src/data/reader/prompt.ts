// .js on purpose: api/recognize.ts runs this file as a plain ES module (see tools.ts).
import { MODEL_TOOLS, RECOGNIZABLE_TOOLS, UI_EXAMPLES, type RecognitionKind, type RecognizableTool } from './tools.js';

/**
 * What the photo reader is told. The model's job is only to copy what the
 * photo shows: the words, and the figure as facts in a fixed vocabulary.
 * Picking a shape tool and filling it in is route.ts's job, so nothing here
 * mentions any tool's slots. The instructions are the same for every read, so
 * OpenAI can cache them; what changes (the tool the student opened, a careful
 * second look) goes in the message.
 */

/** One tool the model may name: what it's for, an example, then its fields with their choices. */
function guideFor(t: RecognizableTool): string {
  const fields = t.fields.map((f) => {
    const { hint, options } = t.spec[f];
    return `${f}${options ? ` (${options.map((o) => o || "''").join('|')})` : ''}: ${hint ?? ''}`;
  });
  return `- ${t.type}: ${t.when} e.g. "${t.example}". ${fields.join('; ')}`;
}

export const toolGuide = () => MODEL_TOOLS.map(guideFor).join('\n');

export function instructions(): string {
  return `You read one math or science problem from a photo of homework for UJI, a study app for high school students. You copy what the photo shows, exactly. You never solve the problem, work anything out, or hint at the answer: UJI's tools do that.

# Which problem
Read the problem that is circled, starred or otherwise marked, and set marked to true. If none is marked, read the first complete problem. Set others to how many other problems the photo shows, whole or cut off (0 if there are none). Ignore app buttons and faded placeholder text, like UJI's own "${UI_EXAMPLES.importAny}".

# problem
The problem's words on one line, as a student would type them: ^ for powers, sqrt() for roots, / for fractions. Keep its numbers, letters, units and wording. Write number words as digits. Don't describe the figure here; that goes in facts. If the photo shows only a figure, name it ("Triangle RST.").

# facts
For any problem about a shape, list what the shape shows, one fact per item. This includes a drawn figure, a shape described in words, and a story about one (a ladder against a wall, a ramp, a garden, a pizza). Each fact has kind, name, of and value; leave the ones it doesn't use as "".
- shape: name is its corners in order around ("RST", "ABCD"), or a circle's centre ("O"). value is triangle, rectangle, square, parallelogram, trapezoid, quadrilateral or circle.
- side: a length on a segment. name is the segment's two letters ("BC"). value is the number or expression as written ("18", "2x + 3", "x"), or "" if it has none.
- angle: an angle's measure. name is its corner ("T"), or three letters with the corner in the middle ("RWU"). value is the degrees, without the ° sign ("98", "2x + 5", "x").
- right: a small square in a corner, or a right angle the words give. name is the corner ("C"), or three letters with the corner in the middle when more than two segments meet there ("ADB").
- on: a point that sits on a segment. name is the point ("W"), of is the segment ("RT"), and value is "midpoint" only when the figure marks it or the words say so.
- equal: matching marks. name lists everything with the same marks: sides with the same tick marks ("MN, NO") or angles with the same arcs ("∠M, ∠O").
- parallel: segments with matching arrowheads. name is "DE, BC".
- point: coordinates. name is the point ("A"), value is "(1, -2)".
- centroid: name is the centroid ("G"), of is its triangle ("ABC").
- radius, diameter: value is the length; name is the segment if it has letters ("OA").
- height: a perpendicular height, often dashed. name is the segment if it has letters ("AD"), of is the side it meets at a right angle ("BC"), value is its length.
- exterior: an angle outside a triangle, between one side and the next side carried on past the corner. name is three letters with the corner in the middle ("ACD"), of is the triangle ("ABC"), value is its measure.

How to read a figure:
- List every lettered point, every mark and every number the figure shows, and nothing it doesn't show. Never work out a length or an angle, and never guess one from how the figure looks.
- A number belongs to the side or angle it's written beside. Before you name it, check which segment it runs along, or which corner it sits inside.
- Use the letters on the figure. If it has none, make up capital letters for its corners (A, B, C and so on), use them in every fact, and list them in invented ("ABC").
- In a story, the shape gets letters too, and its lengths are sides. A wall and the ground meet at a right angle.

# find
What the problem asks for. what is angle (name "RWU" or "T"), side (name "DE"), value (an unknown, name "x"), perimeter, area or circumference (name: the shape's letters, or ""), point (a missing point, name "C"), centroid (name "G"), or "" when nothing is asked. When the unknown is written on the figure (a side labelled x), that fact's value is "x" and what is value.
unit is the length unit the problem uses, if any.

# Problems that aren't about a shape
Leave facts empty. Set tool to the UJI tool for what is asked, and fields to only the fields the problem gives, as {name, value}. tool is "" when none fits (a proof, a 3D solid, reading a graph): never force one.
- Values as written (4, -2.5, 3/4, 2x + 10), with no units. Only numbers the problem gives: twice is 2, 15% is 0.15, and 0 can be a starting point. Never calculate. Leave out what is asked for.
- Word problems: set the story into the tool. Two moments are two points, like (2010, 500) and (2015, 650). A fee plus a rate is pointSlope, mode slope, point (0, fee), m the rate (negative if it takes away). Two unknowns are systems, one equation per fact. A squared unknown is quadratic. A steady step is sequences, with its first three terms. Data is stats.
- setup: for a word problem only, one short sentence on how the story became the fields. Never the answer.

Tools, with their fields (choices in brackets):
${toolGuide()}

# unsure
Each character in problem you can't make out for sure: snippet is the characters exactly as they are in problem, and note is the other way to read them.
notMath is true only when the photo has no math or science problem at all.

# Examples
- A triangle RST with W on RT, U on RS and V on ST, joined to each other; 98 in the corner at T, 41 at S and 41 at R; "Find the measure of ∠RWU." problem: "Triangle UVW is formed by connecting the midpoints of the sides of triangle RST. Find the measure of ∠RWU." facts: shape RST triangle; shape UVW triangle; on W of RT; on U of RS; on V of ST; angle T 98; angle S 41; angle R 41. find: angle RWU.
- A right triangle with the square at C, 8 along AC, x along BC and 12 along AB; "Solve for x." facts: shape ABC triangle; right C; side AC 8; side BC x; side AB 12. find: value x.
- A triangle MNO with one arc at M and one at O, 23 on MN and 32 on MO; "Find NO." facts: shape MNO triangle; equal "∠M, ∠O"; side MN 23; side MO 32. find: side NO.
- "Solve 6x − 2 = 2x + 22." problem: "Solve 6x - 2 = 2x + 22". facts: none. tool: linearEq, fields: eq "6x - 2 = 2x + 22". find: value x.`;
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
