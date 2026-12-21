import type { WindowType } from '../../src/state/types';
import { TOPICS, type NewTopic } from '../../src/math/challengeTopics';
import { solveStandardToSlope } from '../../src/math/standardToSlope';
import { parsePointsInput, solveSlopeFromPoints } from '../../src/math/slopeFromPoints';
import { blankInputs } from '../../src/data/reader/check';
import { answerNumbers, solveShape } from '../../src/data/reader/solve';

/**
 * The answer a tool would show for some inputs, boiled down so two readings
 * that open the same problem compare equal: a shape tool's numbers, a named
 * tool's answers (or, for the science tools, the inputs themselves). Null when
 * the tool can't solve them.
 */
export function answerFor(type: WindowType, inputs: Record<string, string>): string | null {
  const full = { ...blankInputs(type), ...inputs };
  const shape = solveShape(type, full);
  if (shape) return shape.ok ? answerNumbers(shape.answer) || shape.answer : null;
  try {
    switch (type) {
      case 'standardToSlope': {
        const r = solveStandardToSlope(full.eq ?? '');
        return r.kind === 'error' ? null : norm(r.answerPlain);
      }
      case 'slopeFromPoints': {
        const p = parsePointsInput({ x1: full.x1 ?? '', y1: full.y1 ?? '', x2: full.x2 ?? '', y2: full.y2 ?? '' });
        if (!p.ok) return null;
        const r = solveSlopeFromPoints(p.value);
        return r.kind === 'error' ? null : norm(r.answerPlain);
      }
      case 'nuclearDecay':
        return full.el && full.a ? `${full.el.toLowerCase()} ${full.a} ${full.type || 'alpha'}` : null;
      case 'electronConfig': {
        const c = (full.charge ?? '').replace(/\s/g, '').replace(/^([+-])(\d*)$/, '$2$1');
        return full.el ? `${full.el.toLowerCase()} ${c === '1+' ? '+' : c === '1-' ? '-' : c} ${full.form || 'long'}` : null;
      }
    }
    const topic = TOPICS[type as NewTopic];
    if (!topic) return null;
    const got = Object.values(topic.answers(full)).filter(Boolean);
    // No answer key for this one (irrational roots): the inputs stand in for it.
    return got.length ? norm(got.join(' | ')) : `inputs ${norm(Object.values(full).join(' | '))}`;
  } catch {
    return null;
  }
}

const norm = (s: string) => s.replace(/[−–]/g, '-').replace(/\s+/g, '').replace(/\^/g, '').toLowerCase();

const numbers = (s: string) => (/^[-\d. ]+$/.test(s) ? s.split(' ').map(Number) : null);

/**
 * Same answer: the same text, or the same numbers. A final decimal that only
 * differs in rounding counts (8.06 for 8.1): the problem's "nearest tenth" is
 * easy to miss and changes nothing about the reading.
 */
export function sameAnswer(want: string | null, got: string | null): boolean {
  if (want === null || got === null) return false;
  if (want === got) return true;
  const [a, b] = [numbers(want), numbers(got)];
  if (!a || !b) return false;
  if (a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-6)) return true;
  const [x, y] = [a[a.length - 1], b[b.length - 1]];
  return Number.isFinite(x) && Number.isFinite(y) && !Number.isInteger(x) && Math.abs(x - y) < 0.051 + Math.abs(x) * 1e-3;
}
