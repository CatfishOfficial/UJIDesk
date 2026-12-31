import type { CheckResult, LessonDecision } from '../math/lessons';
import type { LessonGuide } from '../math/teaching';
import { answerText, asPercent } from '../math/answerText';
import { readNumber } from '../math/surd';
import { KHAN } from '../data/khan';
import { nameMarkup } from '../math/formula/format';
import { eqMarkup, KIN_FIELDS, type KinAnswer, type KinResult } from './kinematics';

type KinOk = Extract<KinResult, { ok: true }>;

/**
 * Lesson mode for Kinematics, built from the solved result: choose the
 * equation, then work out each number. Answers are measurements, so anything
 * within rounding of UJI's value (half a percent) counts.
 */

/** "3.6" for an answer shown as 3.6 × 10⁶ N/C is right, and so is 3.6e6. */
export function withScale(n: number, unit: string): number[] {
  const m = /^×\s*10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)/.exec(unit);
  return m ? [n, n * 10 ** Number([...m[1]].map((c) => (c === '⁻' ? '-' : '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c))).join(''))] : [n];
}

/** A typed answer against the true value, in the answer's own unit. Accepts "35.3", "35.3 m", "3.53e1". */
export function checkMeasured(raw: string, targets: number[]): CheckResult {
  const r = readNumber(answerText(raw));
  if (!r) return { ok: false, feedback: 'Type a number, like 35.3.' };
  for (const t of targets) {
    const tol = 0.005 * Math.abs(t) || 1e-9;
    if (Math.abs(r.value - t) <= (1e-9 * Math.abs(t) || 1e-9)) return { ok: true };
    if (Math.abs(r.value - t) <= tol) return { ok: true, feedback: 'Rounded is fine.' };
    if (t !== 0 && Math.abs(r.value + t) <= tol) return { ok: false, feedback: 'Right size, wrong sign. Which way is positive here?' };
  }
  return { ok: false, feedback: 'Not quite. Check the values you put in, and the arithmetic.' };
}

/** The number to type for an answer, in the unit it's shown in: "35.3 m" → 35.3. */
const shownNumber = (a: KinAnswer) => Number(a.text.replace(/−/g, '-').replace(/[^\d.eE+-].*$/, '').replace(/ ×.*/, ''));
const othersNumbers = (a: KinAnswer) => (a.others ?? []).map((o) => Number(o.replace(/−/g, '-').replace(/[^\d.eE+-].*$/, '')));
const unitOf = (a: KinAnswer) => a.text.replace(/^[^ ]+\s*/, '').replace(/^[−\d.,]+$/, '');

function numberStep(r: KinOk, name: string, teach: string, prompt: string, why: string, calc?: string): LessonDecision | null {
  const a = r.answers.find((x) => x.name === name);
  if (!a) return null;
  const n = shownNumber(a);
  const unit = unitOf(a);
  return {
    id: name,
    teach,
    prompt: `${prompt}${unit ? ` Give it in ${unit}.` : ''}`,
    why,
    input: { kind: 'number', label: name.replace('_', '') },
    helper: 'calculator',
    ...(calc ? { calc } : {}),
    hints: ['Put the known values into the formula, then use the calculator.', `It comes out to about ${a.text}.`],
    after: `${nameMarkup(name)} = ${a.markup}`,
    answer: String(n),
    check: (raw) => checkMeasured(asPercent(raw, unit === '%' ? 'in %' : ''), [...withScale(n, unit), ...othersNumbers(a)]),
  };
}

export function buildKinLesson(r: KinOk): LessonDecision[] {
  const out: (LessonDecision | null)[] = [];
  if ((r.mode === 'suvat' || r.mode === 'fall') && r.equation && r.choices) {
    const a = r.answers[0];
    const field = KIN_FIELDS[r.mode].find((f) => f.name === a.name);
    const skipped = KIN_FIELDS[r.mode].find((f) => f.name === r.equation!.skips);
    const eq = r.equation;
    out.push({
      id: 'equation',
      teach:
        r.mode === 'suvat'
          ? 'Each constant-acceleration equation leaves out one of $v_0$, $v$, $a$, $t$ and $d$. Pick the one that has what you want and leaves out what you weren’t given.'
          : 'In free fall the acceleration is $g$, the same the whole way down. Each equation leaves out one of $h$, $t$ and $v$.',
      prompt: `You want ${field?.label.toLowerCase() ?? a.name}. Which equation has it, and only things you know?`,
      why: `It leaves out ${skipped ? `$${nameMarkup(skipped.name)}$` : 'the one you don’t know'}, which you weren’t given and don’t need.`,
      input: { kind: 'choice', options: r.choices.map((c) => ({ id: c.id, label: `$${eqMarkup(c)}$` })) },
      hints: [`What weren’t you given, and aren’t asked for? Find the equation without it.`],
      after: eqMarkup(eq),
      answer: eq.id,
      check: (raw) => {
        if (raw === eq.id) return { ok: true };
        const picked = r.choices!.find((c) => c.id === raw);
        if (!picked) return { ok: false, feedback: 'Pick one of the equations.' };
        return { ok: false, feedback: picked.skips === a.name ? `That one leaves out $${nameMarkup(a.name)}$, the thing you want.` : `That one needs $${nameMarkup(eq.skips)}$, which you weren’t given.` };
      },
    });
    out.push(
      numberStep(
        r,
        a.name,
        'Rearrange for the unknown, put the values in (in SI units), and work it out.',
        `So what is $${nameMarkup(a.name)}$?`,
        `${a.text}${a.others?.length ? ` (or ${a.others.join(', ')}: both fit)` : ''}.`,
      ),
    );
  } else if (r.mode === 'projectile') {
    out.push(
      numberStep(r, 'v_x', 'Split the launch velocity into parts. The sideways part never changes: nothing pushes sideways.', 'The sideways velocity is $v_x = v_0 cos θ$. What is it?', 'Cosine gives the side next to the angle.'),
      numberStep(r, 'v_y', 'The upward part is what gravity works against.', 'The upward velocity is $v_y = v_0 sin θ$. What is it?', 'Sine gives the side across from the angle.'),
      numberStep(r, 'T', 'The time in the air comes from the up-and-down motion alone.', 'How long is it in the air?', 'Up and back down, with g slowing it, then speeding it up.'),
      numberStep(r, 'R', 'Sideways it moves at a steady $v_x$ for the whole time in the air.', 'How far does it land? $R = v_x T$', 'Steady speed times time.'),
      numberStep(r, 'H', 'At the top, the upward velocity is 0 for an instant.', 'How high does it get?', 'All the upward speed is used up against gravity.'),
    );
  } else if (r.mode === 'river') {
    out.push(
      numberStep(r, 't', 'Only the boat’s own speed carries it across: the current pushes along the river, not across it.', 'How long does it take to cross? $t = w / v_b$', 'Width divided by the speed across.'),
      numberStep(r, 'x', 'While it crosses, the current carries it downstream the whole time.', 'How far downstream does it land? $x = v_c t$', 'Current speed times the crossing time.'),
      numberStep(r, 'v', 'The two velocities are at right angles, so they add like the sides of a right triangle.', 'How fast is it moving, seen from the bank? $v = √{v_b^2 + v_c^2}$', 'The Pythagorean theorem on the two velocities.'),
    );
  }
  return out.filter((d): d is LessonDecision => d !== null);
}

export function guideKinematics(r: KinOk): LessonGuide {
  if (r.mode === 'projectile')
    return {
      goal: 'Find how long it flies, how far it goes, and how high it gets.',
      idea: 'A projectile moves two ways at once, and they don’t affect each other. **Sideways** it keeps the same speed. **Up and down** it’s in free fall, slowing on the way up and speeding up on the way down. The time is shared by both.',
      plan: ['Split the launch velocity: $v_x = v_0 cos θ$, $v_y = v_0 sin θ$.', 'Use the up-and-down motion to find the time in the air.', 'Range: sideways speed × time.', 'Top: where the upward velocity reaches 0.'],
      watch: ['Use the sideways speed for the range, not the launch speed.', 'Keep the calculator in degrees.'],
      check: 'The range is biggest near 45° (on level ground). The path should look like a symmetric arch when it lands where it started.',
      khan: KHAN.projectile,
    };
  if (r.mode === 'river')
    return {
      goal: 'Find how long the boat takes to cross, where it lands, and its speed seen from the bank.',
      idea: 'The boat’s velocity and the current’s add as **vectors**. Pointed straight across, only the boat’s speed gets it across, and the current only carries it downstream.',
      plan: ['Time across: width ÷ boat speed.', 'Drift: current speed × time.', 'Speed from the bank: the two velocities as legs of a right triangle.'],
      watch: ['The current doesn’t change the crossing time when the boat points straight across.'],
      check: 'The speed from the bank is more than either speed alone, but less than the two added.',
      khan: KHAN.relativeVelocity,
    };
  const fall = r.mode === 'fall';
  return {
    goal: `Find ${r.answers[0] ? `$${nameMarkup(r.answers[0].name)}$` : 'the unknown'} from what’s given.`,
    idea: fall
      ? 'In **free fall** only gravity acts, so the acceleration is $g$ the whole way down. That makes it a constant-acceleration problem: the same equations, with $a = g$.'
      : 'With **constant acceleration**, five quantities describe the motion: $v_0$, $v$, $a$, $t$ and $d$. Know any three and the equations give the other two.',
    plan: ['List what you know and what you want.', 'Pick the equation that leaves out what you don’t know and don’t need.', 'Rearrange, put the values in, and work it out.'],
    vocab: fall
      ? [{ term: 'free fall', meaning: 'falling with only gravity acting' }]
      : [
          { term: 'v₀', meaning: 'velocity at the start' },
          { term: 'v', meaning: 'velocity at the end' },
          { term: 'd', meaning: 'displacement: how far, with a direction' },
        ],
    watch: ['Keep the signs consistent: pick which way is positive.', '"Starts from rest" means $v_0 = 0$; "comes to a stop" means $v = 0$.'],
    check: 'Put your answer back into a different equation and see that it agrees.',
    khan: fall ? KHAN.freeFall : KHAN.kinematics,
  };
}
