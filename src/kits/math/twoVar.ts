import { Rational } from '../../math/rational';
import { fail } from '../kit';

/** Polynomials in x and y (circles and conics): reads an equation and moves everything to one side. */

const ZERO = Rational.ZERO;
type Map2 = Map<string, Rational>;
const key = (a: number, b: number) => `${a},${b}`;
const addTo = (m: Map2, k: string, v: Rational) => m.set(k, (m.get(k) ?? ZERO).add(v));
const sum = (a: Map2, b: Map2, s = 1): Map2 => {
  const out = new Map(a);
  for (const [k, v] of b) addTo(out, k, s < 0 ? v.neg() : v);
  return out;
};
const prod = (a: Map2, b: Map2): Map2 => {
  const out: Map2 = new Map();
  for (const [p, u] of a)
    for (const [q, v] of b) {
      const [[a1, b1], [a2, b2]] = [p.split(',').map(Number), q.split(',').map(Number)];
      addTo(out, key(a1 + a2, b1 + b2), u.mul(v));
    }
  return out;
};

export interface TwoVar {
  get: (a: number, b: number) => Rational;
  degree: number;
}

/** "(x-3)^2/9 + y^2/4 = 1" → its coefficients with 0 on the right. Throws a KitError in plain words. */
export function polyOfTwo(src: string, field: string): TwoVar {
  const s = src.replace(/[−–]/g, '-').replace(/²/g, '^2').replace(/³/g, '^3').replace(/[·×]/g, '*').replace(/÷/g, '/').replace(/\s+/g, '').toLowerCase();
  const bad = () => fail(`I can’t read “${src.trim()}”. Use x, y, numbers and one equals sign.`, field);
  const sides = s.split('=');
  if (sides.length !== 2 || !sides[0] || !sides[1]) return fail('Type an equation with one equals sign.', field);
  const read = (t: string): Map2 => {
    let at = 0;
    const expr = (): Map2 => {
      let sign = 1;
      while (t[at] === '-' || t[at] === '+') if (t[at++] === '-') sign = -sign;
      let out = sum(new Map(), term(), sign);
      while (t[at] === '+' || t[at] === '-') {
        const op = t[at++] === '-' ? -1 : 1;
        out = sum(out, term(), op);
      }
      return out;
    };
    const term = (): Map2 => {
      let out = power();
      for (;;) {
        if (t[at] === '*') {
          at++;
          out = prod(out, power());
        } else if (t[at] === '/') {
          at++;
          const d = power();
          const c = d.get('0,0');
          if (!c || c.isZero() || [...d].some(([k, v]) => k !== '0,0' && !v.isZero())) return fail('UJI can only divide by a number here.', field);
          out = prod(out, new Map([['0,0', c.recip()]]));
        } else if (at < t.length && /[\dxy(.]/.test(t[at])) out = prod(out, power());
        else return out;
      }
    };
    const power = (): Map2 => {
      const neg = t[at] === '-';
      if (neg) at++;
      let out = atom();
      if (t[at] === '^') {
        at++;
        const m = /^\(?(\d+)\)?/.exec(t.slice(at));
        if (!m || Number(m[1]) > 6) return bad();
        at += m[0].length;
        const b = out;
        out = new Map([['0,0', Rational.of(1)]]);
        for (let j = 0; j < Number(m[1]); j++) out = prod(out, b);
      }
      return neg ? sum(new Map(), out, -1) : out;
    };
    const atom = (): Map2 => {
      const c = t[at];
      if (c === 'x' || c === 'y') {
        at++;
        return new Map([[c === 'x' ? '1,0' : '0,1', Rational.of(1)]]);
      }
      if (c === '(') {
        at++;
        const out = expr();
        if (t[at++] !== ')') return bad();
        return out;
      }
      const m = /^(\d+\.?\d*|\.\d+)/.exec(t.slice(at));
      if (!m) return bad();
      at += m[0].length;
      return new Map([['0,0', Rational.parse(m[0].replace(/\.$/, '')) ?? ZERO]]);
    };
    const out = expr();
    return at === t.length ? out : bad();
  };
  const all = sum(read(sides[0]), read(sides[1]), -1);
  const live = [...all].filter(([, v]) => !v.isZero());
  return { get: (a, b) => all.get(key(a, b)) ?? ZERO, degree: Math.max(0, ...live.map(([k]) => k.split(',').reduce((p, q) => p + Number(q), 0))) };
}
