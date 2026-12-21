import type { WindowType } from '../../state/types';
import type { Spec } from '../../math/challengeTopics';
import { readNames } from '../../math/midsegment';
import { readPair } from '../../math/isosceles';
import { triLetters } from '../../math/triangleAngles';
import { EMPTY_READING, type Fact, type Reading } from './reading';

/**
 * The reading a perfect reader would give for a practice problem: a spec from
 * challengeTopics, turned into the facts its figure shows. Names and orders
 * vary the way real figures do (triangles named from any corner, angles by one
 * letter or three, unlabelled figures with letters made up), so the router's
 * tests and the eval see the same problem many ways. Test and eval code only;
 * the app never imports it.
 */

export type GeometryTopic = 'pythag' | 'trig' | 'area' | 'midsegment' | 'isosceles' | 'triangleAngles' | 'centroid';
export const GEOMETRY_TOPICS: GeometryTopic[] = ['pythag', 'trig', 'area', 'midsegment', 'isosceles', 'triangleAngles', 'centroid'];

/** Which tool each topic's spec belongs to (the spec is that tool's inputs). */
export const TOPIC_TOOL: Record<GeometryTopic, WindowType> = {
  pythag: 'pythag',
  trig: 'trig',
  area: 'area',
  midsegment: 'midsegment',
  isosceles: 'isosceles',
  triangleAngles: 'triangleAngles',
  centroid: 'centroid',
};

type Rand = () => number;
const pick = <T,>(r: Rand, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
function shuffle<T>(r: Rand, xs: T[]): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const F = (kind: Fact['kind'], name: string, value = '', of = ''): Fact => ({ kind, name, of, value });
/** A segment named either way round. */
const segName = (r: Rand, a: string, b: string) => (r() < 0.5 ? a + b : b + a);
/** A triangle named from any corner, either way round. */
const triName = (r: Rand, t: string) => {
  const k = Math.floor(r() * 3);
  const rot = t.slice(k) + t.slice(0, k);
  return r() < 0.5 ? rot : [...rot].reverse().join('');
};
/** The angle at corner p of a triangle with other corners x and y: by its letter, or by three. */
const angleName = (r: Rand, p: string, x: string, y: string) => (r() < 0.5 ? p : r() < 0.5 ? x + p + y : y + p + x);

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const fresh = (r: Rand, count: number, taken = '') => shuffle(r, [...LETTERS].filter((c) => !taken.includes(c))).slice(0, count);

export interface Fixture {
  topic: GeometryTopic;
  spec: Spec;
  reading: Reading;
}

function reading(r: Rand, facts: Fact[], find: Reading['find'], problem: string, extra: Partial<Reading> = {}): Reading {
  return { ...EMPTY_READING, problem, facts: shuffle(r, facts), find, ...extra };
}

/** The unknown side: named in "Find PR", or labelled x on the figure and "Solve for x". */
function askSide(r: Rand, facts: Fact[], a: string, b: string): Reading['find'] {
  if (r() < 0.5) return { what: 'side', name: segName(r, a, b) };
  facts.push(F('side', segName(r, a, b), 'x'));
  return { what: 'value', name: 'x' };
}

function pythag(r: Rand, s: Spec): Reading {
  const [P, Q, R] = fresh(r, 3);
  const flip = r() < 0.5;
  const legA: [string, string] = flip ? [Q, R] : [P, Q];
  const legB: [string, string] = flip ? [P, Q] : [Q, R];
  const facts = [F('shape', triName(r, P + Q + R), 'triangle'), F('right', r() < 0.6 ? Q : P + Q + R)];
  const sides: [string, [string, string]][] = [
    ['a', legA],
    ['b', legB],
    ['c', [P, R]],
  ];
  let find: Reading['find'] = { what: '', name: '' };
  for (const [k, [x, y]] of sides) {
    if (s[k]) facts.push(F('side', segName(r, x, y), s[k]));
    else find = askSide(r, facts, x, y);
  }
  return reading(r, facts, find, find.what === 'value' ? 'Solve for x.' : `Find ${find.name}.`, { invented: r() < 0.5 ? P + Q + R : '' });
}

function trig(r: Rand, s: Spec): Reading {
  const [P, Q, R] = fresh(r, 3);
  const at: Record<string, [string, string]> = { opp: [Q, R], adj: [P, Q], hyp: [P, R] };
  const facts = [F('shape', triName(r, P + Q + R), 'triangle'), F('right', Q)];
  if (s.angle) facts.push(F('angle', angleName(r, P, Q, R), s.angle));
  for (const k of ['opp', 'adj', 'hyp']) if (s[k]) facts.push(F('side', segName(r, ...at[k]), s[k]));
  let find: Reading['find'];
  if (s.want !== 'A') find = askSide(r, facts, ...at[s.want]);
  else if (r() < 0.5) find = { what: 'angle', name: angleName(r, P, Q, R) };
  else {
    // The angle labelled x on the figure, and "Find x".
    facts.push(F('angle', angleName(r, P, Q, R), 'x'));
    find = { what: 'value', name: 'x' };
  }
  return reading(r, facts, find, find.what === 'value' ? 'Solve for x.' : find.what === 'angle' ? `Find m∠${find.name}.` : `Find ${find.name}.`);
}

function area(r: Rand, s: Spec): Reading {
  const find: Reading['find'] = { what: 'area', name: '' };
  const unit = (s.unit ?? '') as Reading['unit'];
  const problem = `Find the area.`;
  if (s.shape === 'circle') {
    const facts = [F('shape', 'O', 'circle'), s.r ? F('radius', r() < 0.5 ? 'OA' : '', s.r) : F('diameter', r() < 0.5 ? 'AB' : '', s.d)];
    return reading(r, facts, find, problem, { unit });
  }
  if (s.shape === 'triangle') {
    const [A, B, C] = fresh(r, 3);
    const facts = [F('shape', triName(r, A + B + C), 'triangle'), F('side', segName(r, B, C), s.b)];
    // Half the time a right triangle, its legs the base and height; else a height drawn to the base.
    if (r() < 0.3) facts.push(F('right', B), F('side', segName(r, A, B), s.h));
    else {
      const D = fresh(r, 1, A + B + C)[0];
      facts.push(F('height', A + D, s.h, segName(r, B, C)));
    }
    return reading(r, facts, find, problem, { unit });
  }
  const [A, B, C, D] = fresh(r, 4);
  const name = A + B + C + D;
  const facts = [F('shape', name, s.shape)];
  if (s.shape === 'rectangle') facts.push(F('side', segName(r, A, B), s.l), F('side', r() < 0.5 ? segName(r, B, C) : segName(r, D, A), s.w));
  else if (s.shape === 'square') facts.push(F('side', segName(r, ...pick(r, [[A, B], [B, C], [C, D], [D, A]] as [string, string][])), s.s));
  else {
    const E = fresh(r, 1, name)[0];
    if (s.shape === 'parallelogram') facts.push(F('side', segName(r, A, B), s.b), F('height', D + E, s.h, segName(r, A, B)));
    else {
      facts.push(F('side', segName(r, A, B), s.b1), F('side', segName(r, D, C), s.b2), F('height', D + E, s.h, segName(r, A, B)));
      if (r() < 0.5) facts.push(F('parallel', `${segName(r, A, B)}, ${segName(r, D, C)}`));
    }
  }
  return reading(r, facts, find, problem, { unit });
}

function midsegment(r: Rand, s: Spec): Reading {
  const names = readNames(s);
  if (!names.ok) throw new Error(names.message);
  const { v, m } = names.names;
  const T = v.join('');
  const facts = [F('shape', triName(r, T), 'triangle')];
  if (r() < 0.5) facts.push(F('shape', triName(r, m.join('')), 'triangle'));
  const marked = r() < 0.6;
  for (let i = 0; i < 3; i++) {
    const [j, k] = [(i + 1) % 3, (i + 2) % 3];
    facts.push(F('on', m[i], marked ? 'midpoint' : '', segName(r, v[j], v[k])));
    // The angle at a corner, named by its letter, its neighbours, or the midpoints beside it.
    if (s[`ang${i + 1}`]) facts.push(F('angle', r() < 0.4 ? v[i] : r() < 0.5 ? v[j] + v[i] + v[k] : m[k] + v[i] + m[j], s[`ang${i + 1}`]));
    if (s[`side${i + 1}`]) facts.push(F('side', segName(r, v[j], v[k]), s[`side${i + 1}`]));
    if (s[`seg${i + 1}`]) facts.push(F('side', segName(r, m[j], m[k]), s[`seg${i + 1}`]));
  }
  const f = (s.find ?? '').trim();
  const find: Reading['find'] = /^[a-z]$/.test(f)
    ? { what: 'value', name: f }
    : /perimeter/i.test(f)
      ? { what: 'perimeter', name: f.replace(/perimeter/i, '').trim() }
      : s.mode === 'angles'
        ? { what: 'angle', name: f }
        : { what: 'side', name: f };
  const ask = find.what === 'value' ? `Find ${f}.` : find.what === 'angle' ? `Find m∠${f}.` : find.what === 'perimeter' ? `Find the perimeter of ${find.name}.` : `Find ${f}.`;
  return reading(r, facts, find, `${marked ? 'The marked points are midpoints. ' : `${[m[2], m[0], m[1]].join(', ')} are the midpoints of the sides. `}${ask}`);
}

function isosceles(r: Rand, s: Spec): Reading {
  const v = [...s.tri];
  const T = s.tri;
  const facts = [F('shape', triName(r, T), 'triangle')];
  const side = (i: number) => segName(r, v[(i + 1) % 3], v[(i + 2) % 3]);
  let problem = '';
  if (s.marked === 'all') {
    if (r() < 0.5) facts.push(F('equal', [0, 1, 2].map(side).join(', ')));
    else problem = `△${T} is equilateral. `;
  } else {
    const p = readPair(v, s.marked as 'angles' | 'sides', s.same);
    if (!p || !('pair' in p)) throw new Error(`bad pair ${s.same}`);
    const [a, b] = p.pair;
    facts.push(F('equal', s.marked === 'angles' ? `∠${v[a]}, ∠${v[b]}` : `${side(a)}, ${side(b)}`));
  }
  for (let i = 0; i < 3; i++) {
    const [j, k] = [(i + 1) % 3, (i + 2) % 3];
    if (s[`ang${i + 1}`]) facts.push(F('angle', angleName(r, v[i], v[j], v[k]), s[`ang${i + 1}`]));
    if (s[`side${i + 1}`]) facts.push(F('side', side(i), s[`side${i + 1}`]));
  }
  const f = (s.find ?? '').trim();
  const find: Reading['find'] = /^[a-z]$/.test(f) || !f ? { what: 'value', name: f || 'x' } : f === 'perimeter' ? { what: 'perimeter', name: '' } : f.length === 1 ? { what: 'angle', name: f } : { what: 'side', name: f };
  return reading(r, facts, find, `${problem}Find ${find.what === 'angle' ? `m∠${f}` : find.what === 'perimeter' ? 'the perimeter' : find.name}.`);
}

function triangleAngles(r: Rand, s: Spec): Reading {
  const v = triLetters(s);
  const T = v.join('');
  const facts = [F('shape', triName(r, T), 'triangle')];
  for (let i = 0; i < 3; i++) if (s[`ang${i + 1}`]) facts.push(F('angle', angleName(r, v[i], v[(i + 1) % 3], v[(i + 2) % 3]), s[`ang${i + 1}`]));
  const hasX = [s.ang1, s.ang2, s.ang3, s.ext].some((x) => /[a-z]/.test(x ?? ''));
  if (s.mode === 'exterior') {
    // Side 1–2 (or 3–2) carried on past corner 2, to a new point.
    const E = fresh(r, 1, T)[0];
    const from = r() < 0.5 ? v[2] : v[0];
    facts.push(F('exterior', r() < 0.5 ? from + v[1] + E : E + v[1] + from, s.ext, T));
  }
  const blank = [0, 1, 2].find((i) => !s[`ang${i + 1}`] && !(s.mode === 'exterior' && i === 1));
  const find: Reading['find'] = hasX ? { what: 'value', name: 'x' } : blank !== undefined ? { what: 'angle', name: v[blank] } : { what: '', name: '' };
  return reading(r, facts, find, find.what === 'value' ? 'Find x.' : find.what === 'angle' ? `Find m∠${find.name}.` : '');
}

function centroid(r: Rand, s: Spec): Reading {
  const T = s.tri;
  const G = s.cen;
  const facts = [F('shape', triName(r, T), 'triangle'), F('centroid', G, '', T)];
  if (s.mode !== 'median') {
    let missing = '';
    for (let i = 0; i < 3; i++) {
      if (s[`p${i + 1}x`]) facts.push(F('point', T[i], `(${s[`p${i + 1}x`]}, ${s[`p${i + 1}y`]})`));
      else missing = T[i];
    }
    if (s.gx) facts.push(F('point', G, `(${s.gx}, ${s.gy})`));
    const find: Reading['find'] = missing ? { what: 'point', name: missing } : { what: 'centroid', name: G };
    return reading(r, facts, find, missing ? `Find the coordinates of ${missing}.` : `Find the centroid ${G}.`);
  }
  const [V, M] = [T[0], s.mid];
  facts.push(F('on', M, r() < 0.7 ? 'midpoint' : '', segName(r, T[1], T[2])));
  const seg: Record<string, [string, string]> = { vg: [V, G], gm: [G, M], vm: [V, M] };
  for (const k of ['vg', 'gm', 'vm']) if (s[k]) facts.push(F('side', segName(r, ...seg[k]), s[k]));
  const find: Reading['find'] = s.find === 'x' ? { what: 'value', name: 'x' } : s.find ? { what: 'side', name: segName(r, ...seg[s.find]) } : { what: '', name: '' };
  return reading(r, facts, find, find.what === 'value' ? 'Find x.' : find.name ? `Find ${find.name}.` : '');
}

const MAKERS: Record<GeometryTopic, (r: Rand, s: Spec) => Reading> = { pythag, trig, area, midsegment, isosceles, triangleAngles, centroid };

/** The perfect reading of a practice spec. */
export const readingFor = (topic: GeometryTopic, spec: Spec, r: Rand): Reading => MAKERS[topic](r, spec);
