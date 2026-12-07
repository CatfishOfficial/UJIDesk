import type { KhanLink } from '../data/khan';
import { KHAN } from '../data/khan';
import { Rational } from './rational';
import { plainR, round } from './surd';
import type { PointsInput, SlopeResult } from './slopeFromPoints';
import type { StandardResult } from './standardToSlope';
import type { PointSlopeInput, PointSlopeResult } from './pointSlope';
import type { SystemResult } from './systems';
import type { QuadResult } from './quadratic';
import type { FactorResult } from './factoring';
import type { AreaResult, PythagResult, Shape } from './geometry';
import type { TrigResult } from './trig';
import type { StatsResult } from './stats';
import type { SeqResult } from './sequences';
import { innerName, numText, segName, sideName, triName, type MidResult } from './midsegment';
import { isoSide, sidesInOrder, type IsoResult } from './isosceles';
import type { LinEqResult } from './linearEq';
import type { TriAngleResult } from './triangleAngles';
import type { CoordResult, MedianResult } from './centroid';

/**
 * The teaching wrapped around a lesson, following the usual classroom arc:
 * say what we're doing and why (the goal and the big idea), name the words
 * that matter, show the plan, practise it together one decision at a time,
 * check the answer, then try one alone. Khan Academy links are there for
 * anyone who wants a video or more practice.
 */
export interface LessonGuide {
  /** What this lesson gets done, for this problem. */
  goal: string;
  /** The idea behind the method, in two or three sentences. Rich text. */
  idea: string;
  /** The method as reusable steps. */
  plan: string[];
  vocab?: { term: string; meaning: string }[];
  /** Common slip-ups, said up front. */
  watch?: string[];
  /** How to check the answer, for this problem. Rich text. */
  check: string;
  khan: KhanLink[];
}

const P = (r: Rational) => plainR(r);
const pt = (x: Rational, y: Rational) => `(${P(x)}, ${P(y)})`;
const move = (d: Rational, pos: string, neg: string) => (d.isZero() ? null : `${P(d.abs())} ${d.isNegative() ? neg : pos}`);

export function guideSlope(p: PointsInput, r: Extract<SlopeResult, { kind: 'slope' | 'vertical' }>): LessonGuide {
  const across = move(r.run, 'right', 'left');
  const up = move(r.rise, 'up', 'down');
  return {
    goal: `Find the slope of the line through ${pt(p.x1, p.y1)} and ${pt(p.x2, p.y2)}.`,
    idea: 'Slope measures how steep a line is: how far it goes **up or down** (the rise) for how far it goes **across** (the run). A straight line is equally steep everywhere, so any two of its points give the slope: $m = {y_2 - y_1/x_2 - x_1}$.',
    plan: ['Find the rise: subtract the y-coordinates.', 'Find the run: subtract the x-coordinates, in the same order.', 'Divide the rise by the run, and simplify.'],
    vocab: [
      { term: 'rise', meaning: 'the change in y (up is positive, down is negative)' },
      { term: 'run', meaning: 'the change in x (right is positive, left is negative)' },
      { term: 'slope m', meaning: 'rise ÷ run: how much y changes for each 1 step right' },
    ],
    watch: ['Subtract in the same order on the top and the bottom.', 'The rise (y) goes on top.', 'Subtracting a negative is the same as adding.'],
    check:
      r.kind === 'vertical'
        ? `Both points have x = ${P(p.x1)}, so the line goes straight up and down: there's no run to divide by.`
        : `Start at ${pt(p.x1, p.y1)}, go ${[across, up].filter(Boolean).join(' and ') || 'nowhere'}: you land on ${pt(p.x2, p.y2)}. The slope ${P(r.m)} is that rise over that run.`,
    khan: KHAN.slope,
  };
}

export function guideStandard(eq: string, r: Extract<StandardResult, { kind: 'slope' | 'vertical' }>): LessonGuide {
  return {
    goal: `Rewrite ${eq} as y = mx + b.`,
    idea: 'Slope-intercept form, $y = mx + b$, puts the two most useful facts about a line on display: its slope m and where it crosses the y-axis, b. To get there you **solve for y**, using opposite operations until y is alone. Whatever you do to one side, you do to the other, so the equation stays balanced.',
    plan: ['Line it up as Ax + By = C.', 'Move the x-term to the other side with the opposite operation.', 'Divide every term by the number on y.', 'Read off the slope m and the intercept b.'],
    vocab: [
      { term: 'standard form', meaning: 'Ax + By = C' },
      { term: 'slope-intercept form', meaning: 'y = mx + b' },
      { term: 'coefficient', meaning: 'the number multiplying a variable, sign included' },
    ],
    watch: ['A term that crosses the equals sign changes sign.', 'Divide every term, the constant too.', 'The sign in front of a term belongs to it.'],
    check:
      r.kind === 'vertical'
        ? `There's no y, so the line is vertical (x = ${P(r.xValue)}) and has no slope-intercept form.`
        : `Put x = 0 into the original equation: it gives y = ${P(r.b)}, which matches b. Then try x = 1: y should be ${P(r.m.add(r.b))} (that's m + b).`,
    khan: KHAN.standard,
  };
}

export function guidePointSlope(input: PointSlopeInput, r: Extract<PointSlopeResult, { kind: 'line' | 'vertical' }>): LessonGuide {
  const two = !!input.second;
  return {
    goal: two
      ? `Write the equation of the line through ${pt(input.x1, input.y1)} and ${pt(input.second!.x2, input.second!.y2)}.`
      : `Write the equation of the line through ${pt(input.x1, input.y1)} with slope ${input.m ? P(input.m) : 'undefined'}.`,
    idea: 'Point-slope form, $y - y_1 = m(x - x_1)$, is the slope formula rearranged. It says: how far y is from your point equals the slope times how far x is from your point. One point plus the slope is all you need to pin down a line.',
    plan: [
      ...(two ? ['Find the slope from the two points (rise over run).'] : []),
      'Put m, x₁ and y₁ into y − y₁ = m(x − x₁).',
      'Tidy the signs: minus a negative becomes plus.',
      'Optional: distribute m and solve for y to get y = mx + b.',
    ],
    vocab: [
      { term: 'point-slope form', meaning: 'y − y₁ = m(x − x₁)' },
      { term: '(x₁, y₁)', meaning: 'a point you know is on the line' },
    ],
    watch: ['The form subtracts the coordinates, so negative coordinates turn into plus signs.', 'x₁ goes with x, y₁ goes with y.'],
    check:
      r.kind === 'vertical'
        ? `Every point on x = ${P(input.x1)} has that x, including ${pt(input.x1, input.y1)}.`
        : `Put x = ${P(input.x1)} in: the right side becomes 0, so y = ${P(input.y1)}. The point is on the line.`,
    khan: KHAN.pointSlope,
  };
}

export function guideSystem(r: Extract<SystemResult, { method: string }>): LessonGuide {
  const sub = r.method === 'substitution';
  return {
    goal: 'Find the point (x, y) that makes both equations true.',
    idea: `Each equation is a line, and a **solution** is a point on both lines: where they cross. The strategy is to get rid of one variable, leaving one equation with one unknown. ${
      sub ? '**Substitution** does that by replacing a variable with what the other equation says it equals.' : '**Elimination** does that by adding or subtracting the equations so one variable cancels out.'
    }`,
    plan: sub
      ? ['Start with the equation that says what a variable equals.', 'Substitute that expression into the other equation.', 'Solve the one-variable equation.', 'Substitute back to find the other variable.', 'Check the point in both equations.']
      : ['Line both equations up as Ax + By = C.', 'Multiply so one variable has matching (or opposite) coefficients.', 'Add or subtract the equations to cancel it.', 'Solve for the variable that’s left.', 'Substitute back to find the other one.', 'Check the point in both equations.'],
    vocab: [
      { term: 'system', meaning: 'two (or more) equations that are true at the same time' },
      { term: 'solution', meaning: 'the (x, y) that makes every equation true' },
    ],
    watch: ['Multiply every term of an equation, the constant too.', 'Use parentheses when you substitute an expression.', 'If both variables vanish: something false (0 = 5) means no solution; something true (0 = 0) means infinitely many.'],
    check:
      r.kind === 'one'
        ? `Put x = ${P(r.x!)} and y = ${P(r.y!)} into both equations. Both come out true, and on a graph the lines cross at (${P(r.x!)}, ${P(r.y!)}).`
        : r.kind === 'none'
          ? 'Graph them: the lines are parallel (same slope, different intercepts), so they never cross.'
          : 'Simplify both equations: they turn into the same line, so every point on it works.',
    khan: sub ? KHAN.substitution : KHAN.elimination,
  };
}

export function guideQuadratic(eq: string, r: Extract<QuadResult, { kind: 'ok' }>): LessonGuide {
  return {
    goal: `Solve ${eq}.`,
    idea: 'The quadratic formula solves **any** equation of the form $ax^2 + bx + c = 0$: $x = {-b ± √{b^2 - 4ac}/2a}$. It comes from completing the square, so it works even when factoring doesn’t. The ± gives up to two answers: the places where the parabola crosses the x-axis.',
    plan: ['Get it into standard form: ax² + bx + c = 0.', 'Read off a, b and c, signs included.', 'Work out the discriminant, b² − 4ac.', 'Use its sign to say how many real solutions there are.', 'Finish the formula once with + and once with −, then simplify.'],
    vocab: [
      { term: 'discriminant', meaning: 'b² − 4ac, the part under the square root' },
      { term: 'root', meaning: 'a solution: an x that makes the expression 0' },
      { term: 'parabola', meaning: 'the U-shaped graph of a quadratic' },
    ],
    watch: ['b² is never negative, even when b is.', 'The 2a divides the whole top, −b included.', 'The formula starts with −b: flip the sign of b.'],
    check:
      r.D < 0n
        ? 'With a negative discriminant, a graph of the parabola never touches the x-axis: no real solutions.'
        : `Put each answer back into the equation (${r.decimals.map((x) => round(x, 3)).join(' and ')}): each one makes it 0. On a graph, those are where the parabola crosses the x-axis.`,
    khan: KHAN.quadratic,
  };
}

export function guideFactoring(expr: string, r: Extract<FactorResult, { v: string }>): LessonGuide {
  const monic = r.prim.length === 3 && r.prim[2] === 1n;
  return {
    goal: `Factor ${expr}.`,
    idea: 'Factoring is multiplying in reverse: writing an expression as a product of simpler pieces. For a trinomial $ax^2 + bx + c$ you’re looking for two binomials that multiply back to it, and the key is a pair of numbers that **multiply to a·c and add to b**.',
    plan: [
      'Take out the greatest common factor first.',
      monic ? 'Find two numbers that multiply to c and add to b.' : 'Multiply a·c, then find two numbers that multiply to it and add to b.',
      monic ? 'Write the brackets: (x + p)(x + q).' : 'Split the middle term with those numbers, group in pairs, and factor each pair.',
      'Check by multiplying back out.',
    ],
    vocab: [
      { term: 'GCF', meaning: 'greatest common factor: the biggest thing every term shares' },
      { term: 'trinomial', meaning: 'three terms, like ax² + bx + c' },
      { term: 'binomial', meaning: 'two terms, like (x + 3)' },
    ],
    watch: ['Always look for a common factor first.', 'Negative product: the two numbers have opposite signs.', 'Positive product with a negative sum: both numbers are negative.'],
    check:
      r.kind === 'prime'
        ? 'No pair of whole numbers works, so it stays as it is (it’s prime). The quadratic formula can still find its roots.'
        : `Multiply ${r.answerPlain} back out: you get ${expr} again.`,
    khan: KHAN.factoring,
  };
}

export function guidePythag(r: Extract<PythagResult, { kind: 'side' }>): LessonGuide {
  const leg = r.missing !== 'c';
  const val = round(r.decimal, 2);
  const known = (k: 'a' | 'b' | 'c') => P(r[k] as Rational);
  return {
    goal: leg ? `Find the missing leg of a right triangle with hypotenuse ${known('c')}.` : `Find the hypotenuse of a right triangle with legs ${known('a')} and ${known('b')}.`,
    idea: 'In every **right triangle**, the squares on the two legs add up to the square on the hypotenuse: $a^2 + b^2 = c^2$. Know any two sides and you can find the third. (It only works for right triangles.)',
    plan: leg ? ['Square the hypotenuse and the known leg.', 'Subtract: that’s the missing leg, squared.', 'Take the square root.'] : ['Square both legs.', 'Add them: that’s the hypotenuse, squared.', 'Take the square root.'],
    vocab: [
      { term: 'legs (a, b)', meaning: 'the two sides that make the right angle' },
      { term: 'hypotenuse (c)', meaning: 'the longest side, across from the right angle' },
    ],
    watch: ['c is always the hypotenuse.', 'Square first, then add or subtract.', 'Finding a leg means subtracting.'],
    check: leg ? `The leg (${val}) should be shorter than the hypotenuse (${known('c')}). It is.` : `The hypotenuse (${val}) should be longer than both legs. It is.`,
    khan: KHAN.pythag,
  };
}

const AREA_IDEA: Record<Shape, string> = {
  rectangle: '**Area** is the space inside a shape, counted in unit squares. A rectangle is rows of squares: length × width of them. **Perimeter** is the distance around the edge.',
  square: 'A square is a rectangle with equal sides, so its area is side × side, or side squared. **Perimeter** is the distance around: four equal sides.',
  triangle: 'Any triangle is exactly half of a parallelogram with the same base and height, so $A = {1/2}bh$. The height is measured straight up from the base, at a right angle, not along a slanted side.',
  parallelogram: 'Cut the slanted end off a parallelogram and slide it to the other side: it becomes a rectangle with the same base and height. So $A = bh$, using the straight-up height, not the slanted side.',
  trapezoid: 'A trapezoid works like a rectangle whose width is the **average** of its two parallel sides: $A = {1/2}(b_1 + b_2)h$. (Two copies of it make a parallelogram.)',
  circle: 'A circle’s area is $A = πr^2$, π times the radius squared. π (about 3.14159) is how many times the diameter fits around the circle, which is why the distance around is $C = 2πr$.',
};
const AREA_WATCH: Record<Shape, string> = {
  rectangle: 'Area multiplies; perimeter adds.',
  square: 'Area is side squared, not side × 4 (that’s the perimeter).',
  triangle: 'Don’t forget the ½.',
  parallelogram: 'Use the height, not the slanted side.',
  trapezoid: 'Add the two bases before you multiply.',
  circle: 'The radius is half the diameter. Area squares the radius; circumference doesn’t.',
};
const AREA_KHAN: Record<Shape, typeof KHAN.areaCircle> = {
  rectangle: KHAN.areaRectangle,
  square: KHAN.areaRectangle,
  triangle: KHAN.areaTriangle,
  parallelogram: KHAN.areaParallelogram,
  trapezoid: KHAN.areaTrapezoid,
  circle: KHAN.areaCircle,
};

export function guideArea(r: Extract<AreaResult, { kind: 'ok' }>): LessonGuide {
  const u = r.unit;
  const around = r.shape === 'circle' ? 'circumference' : 'perimeter';
  return {
    goal: `Find the area${r.perimeter ? ` and ${around}` : ''} of the ${r.shape}.`,
    idea: AREA_IDEA[r.shape],
    plan: ['Pick the area formula for the shape.', 'Substitute the measurements.', 'Calculate, and label the answer in square units.', ...(r.perimeter ? [`For the ${around}, measure all the way around the outside.`] : [])],
    vocab: [
      { term: 'area', meaning: `the space inside, in square units${u ? ` (${u}²)` : ''}` },
      { term: around, meaning: `the distance around the outside${u ? ` (${u})` : ''}` },
    ],
    watch: [AREA_WATCH[r.shape], 'Area is always in square units.'],
    check:
      r.shape === 'triangle'
        ? `A triangle is half the rectangle around it: ${P(r.dims.b)} × ${P(r.dims.h)} = ${P(r.dims.b.mul(r.dims.h))}, and half of that is ${P(r.area.c)}.`
        : r.shape === 'circle'
          ? `Estimate: a circle covers a bit more than 3 squares of side r. 3 × ${P(r.dims.r)}² = ${P(r.dims.r.mul(r.dims.r).mul(Rational.of(3)))}, close to ${round(r.area.c.toNumber() * Math.PI, 2)}.`
          : `Does it make sense? Area${u ? ` is in ${u}²` : ' is in square units'}${r.perimeter ? `, perimeter${u ? ` in ${u}` : ''}` : ''}, and the area should be roughly how many unit squares fit inside.`,
    khan: AREA_KHAN[r.shape],
  };
}

export function guideTrig(r: Extract<TrigResult, { kind: 'ok' }>): LessonGuide {
  const angle = r.given.angle;
  return {
    goal: angle ? `Find the missing sides of the right triangle with angle A = ${round(r.A, 1)}°.` : 'Find angle A and the third side of the right triangle.',
    idea: 'In a right triangle, the **ratios** between sides depend only on the angle. Sine, cosine and tangent are those ratios: $sin A = {opp/hyp}$, $cos A = {adj/hyp}$, $tan A = {opp/adj}$, remembered as **SOH CAH TOA**. With an angle and a side, a ratio gives another side; with two sides, an inverse function gives the angle.',
    plan: angle
      ? ['Name the sides from angle A: opposite, adjacent, hypotenuse.', 'Pick the ratio that uses the side you know and the side you want.', 'Set up the equation and solve it.', 'Repeat for the last side.']
      : ['Name the sides from angle A: opposite, adjacent, hypotenuse.', 'Pick the ratio that uses the two sides you know.', 'Use the inverse (sin⁻¹, cos⁻¹ or tan⁻¹) to get the angle.', 'Find the third side with the Pythagorean theorem.'],
    vocab: [
      { term: 'opposite', meaning: 'the side across from angle A' },
      { term: 'adjacent', meaning: 'the side next to angle A that isn’t the hypotenuse' },
      { term: 'hypotenuse', meaning: 'the longest side, across from the right angle' },
    ],
    watch: ['Opposite and adjacent depend on which angle you’re looking from.', 'Put the calculator in degree mode.', 'If the unknown is on the bottom of the ratio, you divide.'],
    check: `The sides should fit the Pythagorean theorem: ${round(r.sides.opp, 2)}² + ${round(r.sides.adj, 2)}² ≈ ${round(r.sides.opp ** 2 + r.sides.adj ** 2, 1)}, and ${round(r.sides.hyp, 2)}² ≈ ${round(r.sides.hyp ** 2, 1)}.`,
    khan: angle ? KHAN.trigSide : KHAN.trigAngle,
  };
}

export function guideStats(r: Extract<StatsResult, { kind: 'ok' }>): LessonGuide {
  return {
    goal: `Find the mean, median, mode and range of these ${r.n} numbers.`,
    idea: 'Mean, median and mode are three ways to describe the **center** of a data set: the fair share, the middle value, and the most common value. The range describes the **spread**. When a few values sit far from the rest (outliers), the median is often more typical than the mean.',
    plan: ['Mean: add them up and divide by how many there are.', 'Median: sort them and find the middle.', 'Mode: find the value that appears most often.', 'Range: biggest minus smallest.'],
    vocab: [
      { term: 'mean', meaning: 'the average: total ÷ count' },
      { term: 'median', meaning: 'the middle value once sorted' },
      { term: 'mode', meaning: 'the most common value' },
      { term: 'range', meaning: 'largest minus smallest' },
    ],
    watch: ['Sort before you find the median.', 'With an even count, average the two middle values.', 'Divide the total by the count.'],
    check: `The mean and median have to land inside the data, between ${P(r.min)} and ${P(r.max)}. And count × mean gives back the total: ${r.n} × mean = ${P(r.sum)}.`,
    khan: KHAN.stats,
  };
}

export function guideSequence(r: Extract<SeqResult, { kind: 'arithmetic' | 'geometric' }>, hasN: boolean): LessonGuide {
  const arith = r.kind === 'arithmetic';
  const first = r.terms.slice(0, 3).map(P).join(', ');
  return {
    goal: `Find the pattern in ${r.terms.map(P).join(', ')}, …${hasN ? ` and term ${r.n}` : ''}.`,
    idea: arith
      ? 'An **arithmetic** sequence grows by adding the same amount each time, the **common difference** d. Its graph is a straight line, and term n is the first term plus (n − 1) steps of d.'
      : 'A **geometric** sequence grows by multiplying by the same amount each time, the **common ratio** r. That makes it grow (or shrink) faster and faster; term n is the first term times r, (n − 1) times.',
    plan: [
      'Check the gaps: subtract neighbours (arithmetic?) or divide them (geometric?).',
      `Find the common ${arith ? 'difference d' : 'ratio r'}.`,
      `Next term: ${arith ? 'add d' : 'multiply by r'} once more.`,
      arith ? 'Term n: aₙ = a₁ + (n − 1)d.' : 'Term n: aₙ = a₁ · rⁿ⁻¹.',
      arith ? 'Sum of n terms: Sₙ = n(a₁ + aₙ) ÷ 2.' : 'Sum of n terms: Sₙ = a₁(1 − rⁿ) ÷ (1 − r).',
    ],
    vocab: [
      { term: 'term', meaning: 'one number in the sequence; aₙ is term n' },
      { term: arith ? 'common difference' : 'common ratio', meaning: arith ? 'what you add each time' : 'what you multiply by each time' },
    ],
    watch: ['From the first term to term n is n − 1 steps, not n.', arith ? 'Subtract later minus earlier.' : 'Divide later by earlier.'],
    check: `Put n = 1, 2 and 3 into the formula: it should give ${first}.`,
    khan: arith ? KHAN.arithmetic : KHAN.geometric,
  };
}

export function guideMidsegment(r: Extract<MidResult, { kind: 'angle' | 'length' }>): LessonGuide {
  const n = r.names;
  const T = triName(n);
  const mids = `${n.m[2]}, ${n.m[0]} and ${n.m[1]}`;
  const vocab = [
    { term: 'midpoint', meaning: 'the point halfway along a side' },
    { term: 'midsegment', meaning: 'a segment joining the midpoints of two sides' },
    { term: `inner triangle (△${innerName(n)})`, meaning: 'the three midsegments together, also called the medial triangle' },
  ];
  if (r.kind === 'angle') {
    const at = !r.what || r.what.kind === 'vertex' ? null : r.what.at;
    const known = r.given.filter(Boolean).length >= 2;
    const deg = (i: number) => `${numText(r.angles[i])}°`;
    // Around a midpoint the three angles fill the side, a straight line; at a corner, the triangle's angles add to 180°.
    const check =
      at !== null && known
        ? `Along ${sideName(n, at)}, the three angles at ${n.m[at]} should add up to 180°: ${deg((at + 2) % 3)} + ${deg(at)} + ${deg((at + 1) % 3)} = 180°. And the inner triangle's angles are △${T}'s own: ∠${n.v[0]}, ∠${n.v[1]} and ∠${n.v[2]}, each at the midpoint across from its corner.`
        : known
          ? `△${T}'s angles should add up to 180°: ${deg(0)} + ${deg(1)} + ${deg(2)} = 180°.`
          : 'Corresponding angles look alike in the figure: the same size, opening the same way.';
    return {
      goal: r.what ? `Find ∠${r.answerPlain.replace(/^∠| = .*$/g, '')} in △${T}, whose midpoints are ${mids}.` : `Find ${r.variable} from the angles of △${T}.`,
      idea: 'Joining the midpoints of two sides makes a **midsegment**, and the **midsegment theorem** says it’s **parallel to the third side** (and half as long). A side of the triangle crossing two parallel lines makes **corresponding angles**, which are equal, so the angles at the midpoints copy the triangle’s own corners. The three midsegments cut the triangle into four smaller copies of itself.',
      plan: [
        ...(r.x ? [`Add the three angle expressions, set the total to 180°, and solve for ${r.variable}; then put it back in.`] : []),
        ...(r.filled !== null ? ['Fill in the missing corner: a triangle’s angles add up to 180°.'] : []),
        'Find the midsegment that makes the angle, and the side it’s parallel to (the side it doesn’t touch).',
        'Match the angle to the corner of the big triangle in the same position: corresponding angles are equal.',
        'If the angle is the inner one or its neighbour, use the straight side: angles along it add up to 180°.',
      ],
      vocab: [...vocab, { term: 'corresponding angles', meaning: 'angles in the same position where one line crosses two parallel lines; equal' }],
      watch: ['A midsegment is parallel to the side it doesn’t touch.', 'Corresponding angles are equal; angles side by side on a straight line add to 180°.', 'Figures are often not to scale: trust the midpoints, not how the picture looks.'],
      check,
      khan: KHAN.midsegmentAngles,
    };
  }
  const w = r.want;
  const focus = r.from ?? (w.kind === 'side' || w.kind === 'seg' || w.kind === 'half' ? w.i : 0);
  const s = r.sides[focus];
  return {
    goal: `Find ${w.kind === 'x' ? r.wantName : w.kind === 'perimeter' ? `the perimeter of △${w.name}` : r.wantName} in △${T}, whose midpoints are ${mids}.`,
    idea: 'Joining the midpoints of two sides makes a **midsegment**. The **midsegment theorem** says it’s parallel to the third side and exactly **half as long**, because it only reaches halfway across. So halve a side to get its midsegment, and double a midsegment to get its side.',
    plan: [
      'Pair each midsegment with the side it’s parallel to: the one it doesn’t touch.',
      ...(r.x ? [`Set side = 2 × midsegment and solve for ${r.variable}.`, `Put ${r.variable} back in to get the lengths.`] : ['Midsegment = ½ × side, or side = 2 × midsegment.']),
      ...(w.kind === 'perimeter' ? ['Add the sides for the perimeter; the inner triangle’s is half the big one’s.'] : []),
    ],
    vocab,
    watch: ['Double the midsegment to get the side, not the other way around.', ...(r.x ? [`The question usually wants a length, so don’t stop at ${r.variable}.`] : []), 'The midsegment never touches the side it’s parallel to.'],
    check: s
      ? `${segName(n, focus)} should be exactly half of ${sideName(n, focus)}: ${numText(s.mul(Rational.of(1, 2)))} × 2 = ${numText(s)}.`
      : 'Every midsegment should come out half of the side it’s parallel to.',
    khan: KHAN.midsegment,
  };
}

export function guideIsosceles(r: IsoResult): LessonGuide {
  const { v } = r;
  const T = v.join('');
  const S = (i: number) => isoSide(v, i);
  const vn = r.variable ?? 'x';
  const w = r.want;
  const asked = w.kind === 'x' ? vn : w.kind === 'perimeter' ? `the perimeter of △${T}` : r.wantName;
  const vocab = [
    { term: 'legs', meaning: 'the two congruent sides of an isosceles triangle' },
    { term: 'base', meaning: 'the third side; it can be any length' },
    { term: 'base angles', meaning: 'the two angles at the ends of the base; always congruent' },
    { term: 'vertex angle', meaning: 'the angle where the legs meet, across from the base' },
  ];
  const deg = (i: number) => `${numText(r.angles[i]!)}°`;
  const allAngles = r.angles.every(Boolean);
  if (r.marked === 'all') {
    return {
      goal: `Find ${asked} in equilateral △${T}.`,
      idea: 'An **equilateral** triangle has all three sides congruent. The angles across from congruent sides are congruent (the **base angles theorem**), so all three angles match as well, and three equal angles sharing 180° are **60° each**.',
      plan: [...(r.x ? [`Set two equal things equal (two sides, or an angle and 60°) and solve for ${vn}.`, `Put ${vn} back in if the question wants a side or an angle.`] : []), 'Every side is the same length; every angle is 60°.'],
      vocab: [{ term: 'equilateral', meaning: 'all three sides congruent, and so all three angles 60°' }],
      watch: ['Every angle is 60°, whatever the side lengths are.', ...(r.x ? [`The question may want a side or an angle, so don’t stop at ${vn}.`] : [])],
      check: r.sides.every(Boolean) ? `All three sides should come out the same: ${r.sides.map((s) => numText(s!)).join(', ')}.` : 'Each angle should be 60°, and 60° × 3 = 180°.',
      khan: KHAN.isosceles,
    };
  }
  const [q, rr] = r.pair!;
  const p = r.apex!;
  const marks = r.marked === 'angles' ? `∠${v[q]} and ∠${v[rr]} are marked congruent` : `${sidesInOrder(v, [q, rr])} are marked congruent`;
  return {
    goal: `Find ${asked} in △${T}, where ${marks}.`,
    idea: 'An **isosceles** triangle has two congruent sides, the **legs**. The **base angles theorem** ties sides to angles: the angles **across from** congruent sides are congruent, and the other way around, congruent angles have congruent sides across from them. All three angles still add up to 180°.',
    plan: [
      'Find the vertex: the corner where the congruent sides meet, the one without a marked angle.',
      'Match each leg with the angle across from it: the corner it doesn’t touch.',
      ...(r.x ? [`Set the matching expressions equal (or add the angles to 180°) and solve for ${vn}.`, `Put ${vn} back in for the side or angle.`] : []),
      ...(r.angFrom.some((f) => f === 'sum' || f === 'halves') ? ['Use the 180° angle sum for whatever angle is left.'] : []),
    ],
    vocab,
    watch: [
      'The congruent sides are across from the congruent angles, not between them.',
      'The base isn’t one of the matching sides; it can be any length.',
      'Base angles are always less than 90°.',
      ...(r.x && w.kind !== 'x' ? [`The question wants ${asked}, so don’t stop at ${vn}.`] : []),
    ],
    check: r.uses.sides && r.sides[q] ? `The legs, ${S(q)} and ${S(rr)}, should both come out ${numText(r.sides[q]!)}. ${S(p)} is the base and can be different.` : allAngles ? `The three angles should add up to 180°: ${deg(0)} + ${deg(1)} + ${deg(2)} = 180°, with ∠${v[q]} = ∠${v[rr]}.` : `∠${v[q]} and ∠${v[rr]} should come out the same.`,
    khan: KHAN.isosceles,
  };
}

export function guideLinearEq(label: string, r: Extract<LinEqResult, { kind: 'one' | 'none' | 'all' }>): LessonGuide {
  const v = r.v;
  return {
    goal: `Solve ${label} for ${v}.`,
    idea: `An equation is a **balance**: both sides are equal. Doing the same thing to both sides keeps it balanced, so you undo what's been done to ${v} one step at a time: gather the ${v} terms on one side and the numbers on the other, then divide by the number in front of ${v}.`,
    plan: [
      'Simplify each side: distribute, then combine like terms.',
      `Move the ${v} terms to one side: subtract the smaller one from both sides.`,
      'Move the numbers to the other side: do the opposite of what is added or subtracted.',
      `Divide both sides by the number in front of ${v}.`,
      'Check: put the answer back into the original equation.',
    ],
    vocab: [
      { term: 'like terms', meaning: `terms with the same variable part, like 6${v} and 2${v}, or 4 and −9` },
      { term: 'coefficient', meaning: `the number in front of ${v}: 6 in 6${v}` },
      { term: 'inverse operation', meaning: 'the one that undoes another: subtracting undoes adding, dividing undoes multiplying' },
    ],
    watch: ['Do the same thing to both sides, every time.', 'Distribute to every term inside the parentheses, signs included.', 'Subtracting a negative is the same as adding.'],
    check:
      r.kind === 'one'
        ? `Put ${v} = ${P(r.x)} back in: the left side comes out ${P(r.check.left)} and the right side ${P(r.check.right)}. They match, so it's right.`
        : r.kind === 'none'
          ? `The ${v} terms cancel and leave ${P(r.b1)} = ${P(r.b2)}, which is never true: try any number for ${v} and the sides won't match.`
          : `The ${v} terms cancel and leave ${P(r.b1)} = ${P(r.b2)}, always true: any number you try for ${v} makes the sides match.`,
    khan: KHAN.linearEq,
  };
}

export function guideTriangleAngles(r: Extract<TriAngleResult, { kind: 'ok' }>): LessonGuide {
  const { v } = r;
  const T = v.join('');
  const xv = r.variable ?? 'x';
  const asked = r.asked.kind === 'x' ? xv : r.asked.kind === 'ext' ? 'the exterior angle' : r.asked.kind === 'angle' ? `m∠${v[r.asked.i]}` : 'whether the angles fit';
  const sum = r.rule === 'sum';
  return {
    goal: `Find ${asked} in △${T}.`,
    idea: sum
      ? 'The **Triangle Angle Sum Theorem**: the three angles of any triangle add up to **180°**. Line the three corners up and they make a straight line.'
      : 'An **exterior angle** sits outside the triangle, between one side and the next side carried on past the corner. It makes a straight line (180°) with the angle beside it, and the **Exterior Angle Theorem** says it equals the two angles **away** from it, added.',
    plan: [
      sum ? 'Write the three angles added together, equal to 180.' : r.rule === 'exterior' ? 'Write the exterior angle equal to the two remote angles added.' : 'Write the exterior angle plus the angle beside it, equal to 180.',
      ...(r.x ? [`Solve that equation for ${xv}: combine like terms, then undo each step.`, `Put ${xv} back into each angle.`] : ['Add the angles you know.', 'Find the missing one from that.']),
      'Check that the angles fit the theorem.',
    ],
    vocab: [
      { term: 'interior angle', meaning: 'an angle inside the triangle, at a corner' },
      { term: 'exterior angle', meaning: 'the angle outside a corner, between one side and the next side extended' },
      { term: 'remote interior angles', meaning: 'the two inside angles that are not beside the exterior angle' },
    ],
    watch: [
      ...(r.x ? [`${xv} is a step on the way: if the question wants an angle, put ${xv} back in.`] : []),
      'The exterior angle matches the two angles away from it, not the one beside it.',
      'Every angle in a triangle is more than 0° and less than 180°.',
    ],
    check: r.angles.every(Boolean)
      ? `The three angles, ${r.angles.map((a) => `${P(a!)}°`).join(', ')}, add up to 180°${r.ext ? `, and the exterior angle ${P(r.ext)}° is ${P(r.angles[0]!)}° + ${P(r.angles[2]!)}°` : ''}.`
      : 'The angles should fit the theorem you used.',
    khan: KHAN.triangleAngles,
  };
}

export function guideCentroid(r: CoordResult | MedianResult): LessonGuide {
  const T = r.v.join('');
  const vocab = [
    { term: 'median', meaning: 'a segment from a corner to the midpoint of the side across from it' },
    { term: 'centroid', meaning: 'where the three medians cross: the balance point of the triangle' },
    { term: 'midpoint', meaning: 'the point halfway along a side' },
  ];
  if (r.mode === 'coords') {
    const what = r.asked.kind === 'centroid' ? `the centroid ${r.g}` : r.asked.kind === 'vertex' ? `corner ${r.v[r.asked.i]}` : `whether ${r.g} is the centroid`;
    const avg = (k: 0 | 1) => `(${r.pts.map((p) => P(p[k])).join(' + ')}) ÷ 3 = ${P(r.real[k])}`;
    return {
      goal: `Find ${what} of △${T}.`,
      idea: 'Every triangle has three **medians**, each from a corner to the middle of the side across, and they all cross at one point, the **centroid**. On a grid it is simply the **average** of the corners: $({x_1 + x_2 + x_3/3}, {y_1 + y_2 + y_3/3})$.',
      plan:
        r.asked.kind === 'vertex'
          ? ['Multiply the centroid’s x by 3: that is what the three x’s add up to.', 'Take away the two x’s you know to get the missing one.', 'Do the same with the y’s.', 'Check: the three corners should average to the centroid.']
          : ['Add the three x-coordinates and divide by 3.', 'Add the three y-coordinates and divide by 3.', 'Write the two answers as a point.'],
      vocab,
      watch: ['Mind the signs when adding negative coordinates.', 'Divide the total by 3, not by 2: that would be a midpoint.', ...(r.asked.kind === 'vertex' ? ['Multiply the centroid by 3 before subtracting, not after.'] : [])],
      check: `x: ${avg(0)}; y: ${avg(1)}.`,
      khan: KHAN.centroid,
    };
  }
  const nm = (p: 'vg' | 'gm' | 'vm') => `${p === 'gm' ? r.g : r.v[0]}${p === 'vg' ? r.g : r.m}`;
  const xv = r.variable ?? 'x';
  const what = r.find === 'x' || (r.variable && !r.find) ? xv : r.find ? nm(r.find) : r.check ? 'whether the lengths fit' : r.found.map(nm).join(' and ');
  return {
    goal: `Find ${what} along the median ${nm('vm')} of △${T}.`,
    idea: `The centroid sits **two-thirds of the way** along every median, measured from the corner. So it splits the median **2 : 1**: ${nm('vg')} is twice ${nm('gm')}, and the whole median ${nm('vm')} is three times ${nm('gm')}.`,
    plan: [
      r.x ? `Write the 2 : 1 fact as an equation with the two expressions.` : `Find the short piece ${nm('gm')}: one of the three equal parts.`,
      ...(r.x ? [`Solve it for ${xv}.`, `Put ${xv} back into the lengths.`] : [`${nm('vg')} is 2 of those parts, ${nm('vm')} is all 3.`]),
      `Check: ${nm('vg')} = 2 · ${nm('gm')}, and the two pieces add up to ${nm('vm')}.`,
    ],
    vocab,
    watch: [
      `The longer piece is at the corner: ${nm('vg')}, not ${nm('gm')}.`,
      `${nm('vg')} is ⅔ of the median, not ½: the centroid isn't the midpoint.`,
      ...(r.x ? [`${xv} is a step on the way: if the question wants a length, put ${xv} back in.`] : []),
    ],
    check: `${nm('vg')} = ${P(r.len.vg)} is twice ${nm('gm')} = ${P(r.len.gm)}, and together they make ${nm('vm')} = ${P(r.len.vm)}.`,
    khan: KHAN.centroid,
  };
}

export function guideDecay(o: { name: string; a: number; z: number; type: 'alpha' | 'beta' | 'positron'; da: number; dz: number; pa: number; pz: number; daughter: string }): LessonGuide {
  const typeName = o.type === 'alpha' ? 'alpha decay' : o.type === 'beta' ? 'beta decay' : 'positron emission';
  return {
    goal: `Complete the equation for the ${typeName} of ${o.name}-${o.a}.`,
    idea: 'An unstable nucleus can throw out a particle and become a different element. A nuclear equation balances two totals: the **mass numbers** (top: protons + neutrons) and the **atomic numbers** (bottom: protons, which is also the charge). What comes out plus what’s left equals what you started with.',
    plan: ['Write down the particle that’s given off.', 'Balance the mass numbers (top).', 'Balance the atomic numbers (bottom).', 'Look up the element with the new atomic number.'],
    vocab: [
      { term: 'mass number (A)', meaning: 'protons + neutrons, written on top' },
      { term: 'atomic number (Z)', meaning: 'protons, written on the bottom; it names the element' },
      { term: 'alpha / beta / positron', meaning: '⁴₂He / ⁰₋₁e / ⁰₊₁e' },
    ],
    watch: ['Beta has −1 on the bottom, so the atomic number goes up by 1.', 'Alpha takes 4 off the top and 2 off the bottom.', 'A new atomic number means a new element.'],
    check: `Top: ${o.a} = ${o.da} + ${o.pa}. Bottom: ${o.z} = ${o.dz} + (${o.pz}). Both sides balance, so it’s ${o.daughter}-${o.da}.`,
    khan: KHAN.decay,
  };
}
