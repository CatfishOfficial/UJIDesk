import type { Node } from './parse.js';
import { countVar } from './parse.js';

/**
 * Symbolic rearrangement: makes one letter the subject of an equation it
 * appears in exactly once, by undoing what was done to it, one step at a
 * time (subtract from both sides, divide both sides, square both sides…).
 * Some steps have two answers (x² = 9) or a second answer the calculator
 * won't give (sin θ = ½); those come back as branches and notes.
 */

export interface Branch {
  /** The letter's formula: what it equals, in terms of everything else. */
  expr: Node;
  /** Each move, as the new right-hand side, for the steps. */
  moves: { did: string; rhs: Node }[];
  /** Parts that must not be negative for this branch to be real (√x = S needs S ≥ 0). */
  nonNegative: { node: Node; why: string }[];
  /** "the negative root", when ± split it. */
  label?: string;
}

export interface Rearranged {
  branches: Branch[];
  notes: string[];
}

const num = (v: number): Node => ({ t: 'num', v, raw: String(v) });
const bin = (op: '+' | '-' | '*' | '/' | '^', a: Node, b: Node): Node => ({ t: 'bin', op, a, b });
const has = (n: Node, u: string) => countVar(n, u) > 0;

/** Rearranges lhs = rhs for u, which must appear exactly once in all. */
export function rearrange(lhs: Node, rhs: Node, u: string): Rearranged {
  if (countVar(lhs, u) + countVar(rhs, u) !== 1) throw new Error('rearrange needs the letter exactly once');
  const notes: string[] = [];
  const start: Branch = { expr: has(lhs, u) ? rhs : lhs, moves: [], nonNegative: [] };
  let states: { t: Node; b: Branch }[] = [{ t: has(lhs, u) ? lhs : rhs, b: start }];
  for (let guard = 0; guard < 200; guard++) {
    if (states.every((s) => s.t.t === 'var')) break;
    const next: { t: Node; b: Branch }[] = [];
    for (const { t, b } of states) {
      if (t.t === 'var') {
        next.push({ t, b });
        continue;
      }
      for (const step of undo(t, b.expr, u, notes)) {
        next.push({
          t: step.t,
          b: {
            expr: step.s,
            moves: [...b.moves, { did: step.did, rhs: step.s }],
            nonNegative: [...b.nonNegative, ...(step.nonNeg ? [step.nonNeg] : [])],
            label: step.label ?? b.label,
          },
        });
      }
    }
    states = next;
  }
  return { branches: states.map((s) => s.b), notes: [...new Set(notes)] };
}

type Step = { t: Node; s: Node; did: string; nonNeg?: { node: Node; why: string }; label?: string };

/** One move: t (holding u) = s becomes a smaller t' = s'. */
function undo(t: Node, s: Node, u: string, notes: string[]): Step[] {
  switch (t.t) {
    case 'neg':
      return [{ t: t.a, s: { t: 'neg', a: s }, did: 'Multiply both sides by −1' }];
    case 'fn':
      switch (t.name) {
        case 'sqrt':
          return [{ t: t.a, s: bin('^', s, num(2)), did: 'Square both sides', nonNeg: { node: s, why: 'a square root is never negative' } }];
        case 'cbrt':
          return [{ t: t.a, s: bin('^', s, num(3)), did: 'Cube both sides' }];
        case 'abs':
          return [
            { t: t.a, s, did: 'The inside is the value or its negative', nonNeg: { node: s, why: 'an absolute value is never negative' }, label: 'positive' },
            { t: t.a, s: { t: 'neg', a: s }, did: 'The inside is the value or its negative', label: 'negative' },
          ];
        case 'sin':
        case 'cos':
        case 'tan': {
          const inv = { sin: 'asin', cos: 'acos', tan: 'atan' } as const;
          notes.push(
            t.name === 'sin'
              ? 'sin gives the same value for θ and 180° − θ: UJI gives the one between −90° and 90°.'
              : t.name === 'cos'
                ? 'cos gives the same value for θ and −θ: UJI gives the one between 0° and 180°.'
                : 'tan repeats every 180°: UJI gives the one between −90° and 90°.',
          );
          return [{ t: t.a, s: { t: 'fn', name: inv[t.name], a: s }, did: `Take ${t.name}⁻¹ of both sides` }];
        }
        case 'asin':
          return [{ t: t.a, s: { t: 'fn', name: 'sin', a: s }, did: 'Take sin of both sides' }];
        case 'acos':
          return [{ t: t.a, s: { t: 'fn', name: 'cos', a: s }, did: 'Take cos of both sides' }];
        case 'atan':
          return [{ t: t.a, s: { t: 'fn', name: 'tan', a: s }, did: 'Take tan of both sides' }];
        case 'ln':
          return [{ t: t.a, s: { t: 'fn', name: 'exp', a: s }, did: 'Raise e to both sides' }];
        case 'log':
          return [{ t: t.a, s: bin('^', num(10), s), did: 'Raise 10 to both sides' }];
        case 'exp':
          return [{ t: t.a, s: { t: 'fn', name: 'ln', a: s }, did: 'Take ln of both sides' }];
      }
      break;
    case 'bin': {
      const inA = has(t.a, u);
      const [x, other] = inA ? [t.a, t.b] : [t.b, t.a];
      switch (t.op) {
        case '+':
          return [{ t: x, s: bin('-', s, other), did: 'Subtract from both sides' }];
        case '-':
          return inA ? [{ t: x, s: bin('+', s, other), did: 'Add to both sides' }] : [{ t: x, s: bin('-', other, s), did: 'Swap it with the other side' }];
        case '*':
          return [{ t: x, s: bin('/', s, other), did: 'Divide both sides' }];
        case '/':
          return inA ? [{ t: x, s: bin('*', s, other), did: 'Multiply both sides' }] : [{ t: x, s: bin('/', other, s), did: 'Flip both sides over' }];
        case '^': {
          if (!inA) return [{ t: x, s: bin('/', { t: 'fn', name: 'ln', a: s }, { t: 'fn', name: 'ln', a: other }), did: 'Take logs of both sides' }];
          // x^n = S: the nth root, with ± for an even whole power.
          const p = other.t === 'num' ? other.v : other.t === 'neg' && other.a.t === 'num' ? -other.a.v : null;
          const root: Node = p === 2 ? { t: 'fn', name: 'sqrt', a: s } : bin('^', s, bin('/', num(1), other));
          const did = p === 2 ? 'Take the square root of both sides' : 'Take the root of both sides';
          if (p !== null && Number.isInteger(p) && p % 2 === 0) {
            return [
              { t: x, s: root, did, label: 'positive root' },
              { t: x, s: { t: 'neg', a: root }, did, label: 'negative root' },
            ];
          }
          return [{ t: x, s: root, did }];
        }
      }
    }
  }
  throw new Error('nothing to undo');
}
