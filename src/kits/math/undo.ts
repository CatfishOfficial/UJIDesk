import { Rational } from '../../math/rational';
import { E, add, at, div, exact, fn, mul, neg, num, pow, powR, show, simplify, sub, uses, type Node } from './expr';
import type { Markup } from '../../math/markup';

/**
 * Getting a letter on its own by undoing what's done to it, outermost first.
 * Works when the letter shows up once: 3·2^(x−1) + 5 = 29, y = √(2x + 1) − 4.
 */

export interface Undone {
  title: string;
  eq: Markup;
  note?: string;
  /** What was undone: 'log' for bringing a power down, 'exp' for undoing a log, and so on. */
  kind: 'move' | 'scale' | 'log' | 'exp' | 'power' | 'root' | 'trig';
}
/** The letter equals each of these; empty when nothing works (with the reason). */
export type Outcome = { steps: Undone[]; values: Node[]; why?: string };

export const count = (n: Node, letter: string): number => (n.t === 'var' ? Number(n.name === letter) : n.t === 'neg' || n.t === 'fn' ? count(n.a, letter) : n.t === 'bin' ? count(n.a, letter) + count(n.b, letter) : 0);

/** log_b(v) when it's a whole number or simple fraction. */
export function logExact(b: Rational, v: Rational): Rational | null {
  if (b.sign() <= 0 || v.sign() <= 0 || b.isOne()) return null;
  const k = Math.log(v.toNumber()) / Math.log(b.toNumber());
  for (let d = 1; d <= 6; d++) {
    const top = Math.round(k * d);
    if (Math.abs(k * d - top) > 1e-9 || Math.abs(top) > 60) continue;
    const [l, r] = [powR(b, top), powR(v, d)];
    if (l && r && l.equals(r)) return Rational.of(BigInt(top), BigInt(d));
  }
  return null;
}
const tidy = (n: Node): Node => simplify(n);
const constant = (n: Node) => at(n, NaN, '\0');

export function undo(left: Node, right: Node, letter: string, opts: { both?: boolean } = {}): Outcome {
  const steps: Undone[] = [];
  /** Follows one branch; ± splits into two. */
  const go = (l: Node, r: Node, log: Undone[]): { values: Node[]; why?: string } => {
    for (let guard = 0; guard < 30; guard++) {
      const say = (title: string, kind: Undone['kind'], note?: string) => log.push({ title, eq: `${show(l)} = ${show(r)}`, kind, ...(note ? { note } : {}) });
      const known = !uses(r, 'x') && !uses(r, 'y') ? constant(r) : NaN;
      if (l.t === 'var') return { values: [r] };
      if (l.t === 'neg') {
        l = l.a;
        r = tidy(neg(r));
        say('Change both signs', 'scale');
        continue;
      }
      if (l.t === 'fn') {
        const u = l.a;
        switch (l.name) {
          case 'sqrt':
            if (known < 0) return { values: [], why: 'A square root is never negative.' };
            l = u;
            r = tidy(pow(r, num(2)));
            say('Square both sides', 'power', 'Squaring undoes a square root.');
            continue;
          case 'cbrt':
            l = u;
            r = tidy(pow(r, num(3)));
            say('Cube both sides', 'power', 'Cubing undoes a cube root.');
            continue;
          case 'ln':
          case 'log': {
            const base = l.name === 'ln' ? E : num(10);
            l = u;
            r = tidy(pow(base, r));
            say(`Raise ${base === E ? 'e' : '10'} to both sides`, 'exp', `${base === E ? 'e to a power undoes ln' : '10 to a power undoes log'}: it’s the same fact, written the other way around.`);
            continue;
          }
          case 'exp':
            if (known <= 0) return { values: [], why: 'e to a power is always positive.' };
            l = u;
            r = tidy(fn('ln', r));
            say('Take ln of both sides', 'log', 'ln undoes e.');
            continue;
          case 'abs': {
            if (known < 0) return { values: [], why: 'An absolute value is never negative.' };
            log.push({ title: 'Split into two', eq: `${show(u)} = ${show(r)}  "or"  ${show(u)} = ${show(tidy(neg(r)))}`, kind: 'root' });
            const a = go(u, r, []);
            const b = go(u, tidy(neg(r)), []);
            return { values: [...a.values, ...b.values] };
          }
          default: {
            const inv = ({ sin: 'asin', cos: 'acos', tan: 'atan', asin: 'sin', acos: 'cos', atan: 'tan' } as const)[l.name as 'sin'];
            if ((l.name === 'sin' || l.name === 'cos') && Math.abs(known) > 1) return { values: [], why: `${l.name === 'sin' ? 'Sine' : 'Cosine'} never goes past 1.` };
            l = u;
            r = tidy(fn(inv, r));
            say('Use the inverse function on both sides', 'trig');
            continue;
          }
        }
      }
      if (l.t !== 'bin') return { values: [], why: 'There’s no letter to solve for.' };
      const inA = uses(l.a, letter);
      const other = inA ? l.b : l.a;
      const u = inA ? l.a : l.b;
      switch (l.op) {
        case '+':
          l = u;
          r = tidy(sub(r, other));
          say(other.t === 'neg' ? `Add ${plainShow(other.a)} to both sides` : `Subtract ${plainShow(other)} from both sides`, 'move');
          continue;
        case '-':
          if (inA) {
            l = u;
            r = tidy(add(r, other));
            say(`Add ${plainShow(other)} to both sides`, 'move');
          } else {
            l = u;
            r = tidy(sub(other, r));
            say(`Swap the two around the minus sign`, 'move', 'If a − b = c, then b = a − c.');
          }
          continue;
        case '*': {
          l = u;
          r = tidy(div(r, other));
          say(`Divide both sides by ${plainShow(other)}`, 'scale');
          continue;
        }
        case '/':
          if (inA) {
            l = u;
            r = tidy(mul(r, other));
            say(`Multiply both sides by ${plainShow(other)}`, 'scale');
          } else {
            if (known === 0) return { values: [], why: 'A fraction is only 0 when its top is.' };
            l = u;
            r = tidy(div(other, r));
            say('Swap the bottom with the other side', 'scale', 'If a / b = c, then b = a / c.');
          }
          continue;
        case '^': {
          if (inA) {
            const e = exact(other);
            if (e && e.isInteger() && e.n % 2n === 0n && e.sign() > 0) {
              if (known < 0) return { values: [], why: 'An even power is never negative.' };
              const k = Number(e.n);
              const root = tidy(k === 2 ? fn('sqrt', r) : pow(r, num(e.recip())));
              if (opts.both && known !== 0) {
                l = u;
                log.push({ title: k === 2 ? 'Square root both sides' : `Take the ${k}th root of both sides`, eq: `${show(u)} = ±${show(root)}`, kind: 'root', note: 'An even power has two roots: one positive, one negative.' });
                const quiet: Undone[] = [];
                const p = go(u, root, quiet);
                const q = go(u, tidy(neg(root)), []);
                if (quiet.length) log.push({ title: 'Finish both', eq: [...p.values, ...q.values].map((v) => `${letter} = ${show(v)}`).join('  "or"  '), kind: 'move' });
                return { values: [...p.values, ...q.values] };
              }
              l = u;
              r = root;
              say(k === 2 ? 'Square root both sides' : `Take the ${k}th root of both sides`, 'root');
              continue;
            }
            l = u;
            r = tidy(e && e.n === 1n && e.d === 1n ? r : e && e.n === 3n && e.d === 1n ? fn('cbrt', r) : pow(r, e ? num(e.recip()) : div(num(1), other)));
            say(e && e.isInteger() ? `Take the ${e.n === 3n ? 'cube' : `${e.n}th`} root of both sides` : 'Raise both sides to the flipped power', 'root');
            continue;
          }
          // The letter is in the power.
          if (known <= 0) return { values: [], why: 'A positive number to any power is positive, so it can never equal that.' };
          const base = l.a;
          const isE = base.t === 'const' && base.name === 'e';
          const b = exact(base);
          const v = exact(r);
          const same = b && v ? logExact(b, v) : null;
          l = u;
          if (same) {
            const from = show(r);
            r = num(same);
            log.push({ title: 'Write both sides with the same base', eq: `${show(pow(base, u))} = ${show(pow(base, num(same)))}`, kind: 'log', note: `${plainText(from)} is ${plainShow(base)} to the power ${same.toString().replace('-', '−')}.` });
            say('Same base, so the powers are equal', 'log');
            continue;
          }
          r = tidy(isE ? fn('ln', r) : b && b.equals(Rational.of(10)) ? fn('log', r) : div(fn('ln', r), fn('ln', base)));
          say(isE ? 'Take ln of both sides' : b?.equals(Rational.of(10)) ? 'Take log of both sides' : 'Take ln of both sides, and bring the power down', 'log', isE ? 'ln undoes e.' : 'A log turns a power into a multiplier: ln(bᵖ) = p · ln b.');
          continue;
        }
      }
    }
    return { values: [], why: 'That one goes too deep for UJI.' };
  };
  const out = go(left, right, steps);
  return { steps, ...out };
}
const plainText = (m: Markup) => m.replace(/\{([^{}]+)\/([^{}]+)\}/g, '$1/$2').replace(/-/g, '−');
export const plainShow = (n: Node) => plainText(show(n)).replace(/√\{([^}]+)\}/g, '√$1').replace(/\^\{([^}]+)\}/g, '^$1');
