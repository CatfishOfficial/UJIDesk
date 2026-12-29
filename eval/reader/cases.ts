import type { WindowType } from '../../src/state/types';
import { TOPICS } from '../../src/math/challengeTopics';
import { PYTHAG_EMPTY } from '../../src/math/pythagMulti';
import { GEOMETRY_TOPICS, TOPIC_TOOL, readingFor, type GeometryTopic } from '../../src/data/reader/fixtures';
import { EMPTY_READING, type Fact, type Reading } from '../../src/data/reader/reading';
import { blankInputs } from '../../src/data/reader/check';
import type { Pt, Scene, Style } from './draw';
import { confirmedReports } from './reported';

/**
 * The eval's cases: worksheet pages with one problem each (sometimes a second
 * one beside it), and what a right reading opens. Three groups:
 *
 * - geometry: practice problems (src/math/challengeTopics) drawn as figures,
 *   from the same facts a perfect reader would give (src/data/reader/fixtures),
 *   so the names, letters and orders vary the way they do in the router's tests;
 * - classic: the figures real photos were misread on, drawn by hand;
 * - text: problems for the other tools, and stories, as words only;
 * - reported: real photos students sent as misread, once you've confirmed
 *   their answers (import-reports.ts). These are photos, not drawn pages.
 *
 * Everything is seeded: the same seed gives the same pages.
 */

export type Group = GeometryTopic | 'classic' | 'text' | 'reported';
export const GROUPS: Group[] = [...GEOMETRY_TOPICS, 'classic', 'text', 'reported'];

export interface Look {
  paper: string;
  lined: boolean;
  /** Out of focus, in px. */
  blur: number;
  /** Uneven light across the page, 0 to about 0.3. */
  shade: number;
  /** The phone held at an angle: degrees about x, y and z. */
  tilt: [number, number, number];
}

export interface Problem {
  number: string;
  words: string;
  scene?: Scene;
}

export interface Page {
  target: Problem;
  /** Another problem on the page. "before" puts the target second, circled. */
  other?: Problem & { place: 'before' | 'after' };
  style: Style;
  look: Look;
}

export interface Case {
  id: string;
  group: Group;
  /** The tool and inputs a right reading opens. */
  expect: { type: WindowType; inputs: Record<string, string> };
  /** What a perfect reader would read off this page (figures only): the dry run routes it as a self-check. */
  perfect?: Reading;
  /** The drawn page; or, for a reported case, the photo's file instead. */
  page?: Page;
  photo?: string;
  /** What makes it harder, to break the results down by. */
  notes: string[];
}

type Rand = () => number;

/** A small seeded random number generator (mulberry32). */
export function seeded(seed: number): Rand {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T,>(r: Rand, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const chance = (r: Rand, p: number) => r() < p;
const between = (r: Rand, lo: number, hi: number) => lo + r() * (hi - lo);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const RAD = Math.PI / 180;

// ─── Reading the facts back ─────────────────────────────────────────

const factsOf = (rd: Reading, kind: Fact['kind']) => rd.facts.filter((f) => f.kind === kind);
const sameSeg = (n: string, a: string, b: string) => n.length === 2 && a !== b && n.includes(a) && n.includes(b);
const sideFact = (rd: Reading, a: string, b: string) => rd.facts.find((f) => f.kind === 'side' && sameSeg(f.name, a, b));
/** The corner of an angle named by one letter or three. */
const corner = (name: string) => (name.length === 3 ? name[1] : name);
const num = (v: string | undefined) => (v !== undefined && /^\s*-?\d+(\.\d+)?\s*$/.test(v) ? Number(v) : null);
/** The triangle the figure is about: the one none of whose corners is a point on a side. */
function mainTriangle(rd: Reading): string {
  const on = new Set(factsOf(rd, 'on').map((f) => f.name));
  return factsOf(rd, 'shape').find((f) => f.value === 'triangle' && f.name.length === 3 && ![...f.name].some((c) => on.has(c)))!.name;
}

// ─── Typesetting ────────────────────────────────────────────────────

const minus = (s: string) => s.replace(/-/g, '−');
const lengthLabel = (v: string, unit = '') => minus(num(v) !== null && unit ? `${v} ${unit}` : v);
const angleLabel = (v: string) => minus(num(v) !== null || /^[a-z]$/.test(v.trim()) ? `${v}°` : `(${v})°`);

type Seg = Scene['segs'][number];
const S = (a: string, b: string, label?: string, extra: Partial<Seg> = {}): Seg => ({ a, b, ...(label ? { label } : {}), ...extra });
/** The three sides of a triangle, each labelled with its value if the reading has one. */
const sidesOf = (rd: Reading, t: string, unit = '') => [0, 1, 2].map((i) => {
  const [a, b] = [t[i], t[(i + 1) % 3]];
  const v = sideFact(rd, a, b)?.value;
  return S(a, b, v ? lengthLabel(v, unit) : undefined);
});

/** A triangle with these angles at its first two corners, on a level base of 1. */
function fromAngles(a: number, b: number): [Pt, Pt, Pt] {
  const side = Math.sin(b * RAD) / Math.sin((180 - a - b) * RAD);
  return [[0, 0], [1, 0], [side * Math.cos(a * RAD), side * Math.sin(a * RAD)]];
}

/**
 * Corners for triangle t, drawn with the angles the reading gives where it
 * gives numbers (two are enough), and a plain-looking shape otherwise.
 */
function triangleWith(rd: Reading, t: string, r: Rand): Record<string, Pt> {
  const given: (number | null)[] = [...t].map((c) => {
    const f = factsOf(rd, 'angle').find((a) => corner(a.name) === c);
    return num(f?.value);
  });
  const known = given.map((g, i) => (g !== null ? i : -1)).filter((i) => i >= 0);
  let order: number[];
  let a: number;
  let b: number;
  if (known.length >= 2) {
    order = [known[0], known[1], 3 - known[0] - known[1]];
    [a, b] = [given[order[0]]!, given[order[1]]!];
  } else {
    order = known.length ? [known[0], (known[0] + 1) % 3, (known[0] + 2) % 3] : [0, 1, 2];
    a = known.length ? given[known[0]]! : between(r, 45, 75);
    // The third corner at 40° or more: a sliver of a triangle has no room for its labels.
    b = between(r, 40, Math.max(40, Math.min(80, 140 - a)));
  }
  // An angle near 0 or 180 can't be drawn usefully: keep the look, not the exact size.
  a = clamp(a, 18, 140);
  b = clamp(b, 18, 160 - a);
  const pts = fromAngles(a, b);
  return Object.fromEntries(order.map((i, k) => [t[i], pts[k]]));
}

const midpoint = (p: Pt, q: Pt): Pt => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
const along = (p: Pt, q: Pt, k: number): Pt => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];

// ─── One figure per topic, from the facts ───────────────────────────

interface Drawn {
  /** None when the problem is all words. */
  scene?: Scene;
  /** Facts given in the words instead of on the figure. */
  given?: string[];
  /** The question, when the figure changed it. */
  problem?: string;
  /** The perfect reading, when the figure changed it. */
  reading?: Reading;
  notes?: string[];
}

function pythagFig(rd: Reading, r: Rand): Drawn {
  const t = mainTriangle(rd);
  const q = corner(factsOf(rd, 'right')[0].name);
  const [p, s] = [...t].filter((c) => c !== q);
  let a = num(sideFact(rd, q, p)?.value);
  let b = num(sideFact(rd, q, s)?.value);
  const c = num(sideFact(rd, p, s)?.value);
  if (a === null && b !== null && c !== null && c > b) a = Math.sqrt(c * c - b * b);
  if (b === null && a !== null && c !== null && c > a) b = Math.sqrt(c * c - a * a);
  if (a === null || b === null) [a, b] = [between(r, 3, 6), between(r, 3, 6)];
  a = b * clamp(a / b, 0.45, 2.2);
  let reading = rd;
  let problem: string | undefined;
  const notes: string[] = [];
  // No letters on the figure: a side named in the question has to be marked x instead.
  if (rd.invented) {
    notes.push('no letters');
    if (rd.find.what === 'side') {
      reading = { ...rd, facts: [...rd.facts, { kind: 'side', name: rd.find.name, of: '', value: 'x' }], find: { what: 'value', name: 'x' } };
      problem = 'Solve for x.';
    }
  }
  return {
    scene: { pts: { [q]: [0, 0], [p]: [0, a], [s]: [b, 0] }, letters: rd.invented ? [] : [...t], segs: sidesOf(reading, t), angles: [{ at: q, a: p, b: s, right: true }] },
    problem,
    reading,
    notes,
  };
}

function trigFig(rd: Reading, r: Rand): Drawn {
  const t = mainTriangle(rd);
  const q = corner(factsOf(rd, 'right')[0].name);
  const angle = factsOf(rd, 'angle')[0];
  const p = corner(angle?.name ?? rd.find.name);
  const o = [...t].find((c) => c !== q && c !== p)!;
  const [opp, adj, hyp] = [num(sideFact(rd, q, o)?.value), num(sideFact(rd, p, q)?.value), num(sideFact(rd, p, o)?.value)];
  const deg = 180 / Math.PI;
  const theta =
    num(angle?.value) ?? (opp && adj ? Math.atan(opp / adj) * deg : opp && hyp && opp < hyp ? Math.asin(opp / hyp) * deg : adj && hyp && adj < hyp ? Math.acos(adj / hyp) * deg : between(r, 25, 60));
  const th = clamp(theta, 16, 74);
  const asked = rd.find.what === 'angle';
  return {
    scene: {
      pts: { [p]: [0, 0], [q]: [1, 0], [o]: [1, Math.tan(th * RAD)] },
      letters: [...t],
      segs: sidesOf(rd, t),
      angles: [
        { at: q, a: p, b: o, right: true },
        ...(angle?.value ? [{ at: p, a: q, b: o, label: angleLabel(angle.value), arcs: chance(r, 0.6) ? 1 : 0 }] : asked && chance(r, 0.5) ? [{ at: p, a: q, b: o, arcs: 1 }] : []),
      ],
    },
  };
}

function areaFig(rd: Reading, r: Rand): Drawn {
  const shape = factsOf(rd, 'shape')[0];
  const u = rd.unit;
  const L = (v: string | undefined) => (v ? lengthLabel(v, u) : undefined);
  const notes: string[] = [];
  if (shape.value === 'circle') {
    const rad = factsOf(rd, 'radius')[0];
    const dia = factsOf(rd, 'diameter')[0];
    const phi = between(r, -0.5, 0.9);
    const [x, y] = [Math.cos(phi), Math.sin(phi)];
    const named = (rad ?? dia).name;
    const scene: Scene = rad
      ? { pts: { O: [0, 0], A: [x, y] }, letters: named ? ['O', 'A'] : ['O'], dots: ['O'], segs: [S('O', 'A', L(rad.value), { at: 0.55 })], circles: [{ c: 'O', r: 1 }] }
      : { pts: { O: [0, 0], A: [-x, -y], B: [x, y] }, letters: named ? ['O', 'A', 'B'] : ['O'], dots: ['O'], segs: [S('A', 'B', L(dia.value), { at: 0.72 })], circles: [{ c: 'O', r: 1 }] };
    return { scene };
  }
  if (shape.value === 'triangle') {
    const t = shape.name;
    const height = factsOf(rd, 'height')[0];
    if (height) {
      const [apex, foot] = [height.name[0], height.name[1]];
      const [b1, b2] = [height.of[0], height.of[1]];
      const bv = sideFact(rd, b1, b2)?.value;
      const B = num(bv) ?? 6;
      const H = B * clamp((num(height.value) ?? 4) / B, 0.35, 1.6);
      const k = between(r, 0.2, 0.8);
      const showFoot = chance(r, 0.5);
      if (!showFoot) notes.push('foot unlabelled');
      return {
        scene: {
          pts: { [b1]: [0, 0], [b2]: [B, 0], [apex]: [k * B, H], [foot]: [k * B, 0] },
          letters: showFoot ? [...t, foot] : [...t],
          segs: [S(b1, b2, L(bv)), S(b1, apex), S(b2, apex), S(apex, foot, L(height.value), { dashed: true })],
          angles: [{ at: foot, a: apex, b: b2, right: true }],
        },
        notes,
      };
    }
    const q = corner(factsOf(rd, 'right')[0].name);
    const [p, s] = [...t].filter((c) => c !== q);
    const [vp, vs] = [sideFact(rd, q, p)?.value, sideFact(rd, q, s)?.value];
    const [P, Q] = [num(vp) ?? 4, num(vs) ?? 6];
    return { scene: { pts: { [q]: [0, 0], [p]: [0, P * clamp(P / Q, 0.4, 2) / (P / Q)], [s]: [Q, 0] }, letters: [...t], segs: [S(q, p, L(vp)), S(q, s, L(vs)), S(p, s)], angles: [{ at: q, a: p, b: s, right: true }] } };
  }
  const [A, B, C, D] = [...shape.name];
  const v = (a: string, b: string) => sideFact(rd, a, b)?.value;
  const corners = (a: string, b: string, c: string, d: string) => [S(a, b, L(v(a, b))), S(b, c, L(v(b, c))), S(c, d, L(v(c, d))), S(d, a, L(v(d, a)))];
  if (shape.value === 'rectangle' || shape.value === 'square') {
    const side = num(v(A, B) ?? v(C, D) ?? v(B, C) ?? v(D, A)) ?? 5;
    const l = shape.value === 'square' ? side : num(v(A, B) ?? v(C, D)) ?? 8;
    const w = shape.value === 'square' ? side : (num(v(B, C) ?? v(D, A)) ?? 5);
    const W = l * clamp(w / l, 0.3, 3);
    const segs = corners(A, B, C, D);
    if (shape.value === 'square' && chance(r, 0.5)) for (const g of segs) g.ticks = 1;
    const marks = chance(r, 0.5) ? [A, B, C, D] : [A];
    const next: Record<string, [string, string]> = { [A]: [D, B], [B]: [A, C], [C]: [B, D], [D]: [C, A] };
    return {
      scene: {
        pts: { [A]: [0, 0], [B]: [l, 0], [C]: [l, W], [D]: [0, W] },
        letters: [A, B, C, D],
        segs,
        angles: marks.map((m) => ({ at: m, a: next[m][0], b: next[m][1], right: true })),
      },
    };
  }
  const height = factsOf(rd, 'height')[0];
  const E = height.name[1];
  const H = num(height.value) ?? 4;
  if (shape.value === 'parallelogram') {
    const base = num(v(A, B)) ?? 8;
    const k = between(r, 0.25, 0.5) * base;
    const segs = corners(A, B, C, D);
    // The slanted side's length, as a distraction: the area uses the height, not it.
    const slant = Math.round(Math.hypot(k, H));
    if (chance(r, 0.3) && slant !== H && slant !== base) {
      segs[3].label = L(String(slant));
      notes.push('slant side');
    }
    return {
      scene: {
        pts: { [A]: [0, 0], [B]: [base, 0], [C]: [base + k, H], [D]: [k, H], [E]: [k, 0] },
        letters: chance(r, 0.6) ? [A, B, C, D, E] : [A, B, C, D],
        segs: [...segs, S(D, E, L(height.value), { dashed: true })],
        angles: [{ at: E, a: D, b: B, right: true }],
      },
      reading: notes.length ? { ...rd, facts: [...rd.facts, { kind: 'side', name: D + A, of: '', value: String(slant) }] } : rd,
      notes,
    };
  }
  // Trapezoid ABCD: AB along the bottom, DC along the top.
  const b1 = num(v(A, B)) ?? 10;
  const b2 = num(v(D, C)) ?? 6;
  const k = clamp((b1 - b2) / 2 + between(r, -0.15, 0.15) * b1, 0.1 * b1, 0.8 * b1);
  const segs = corners(A, B, C, D);
  if (factsOf(rd, 'parallel').length) {
    segs[0].arrows = 1;
    segs[2].arrows = 1;
  }
  return {
    scene: {
      pts: { [A]: [0, 0], [B]: [b1, 0], [C]: [k + b2, H], [D]: [k, H], [E]: [k, 0] },
      letters: chance(r, 0.6) ? [A, B, C, D, E] : [A, B, C, D],
      segs: [...segs, S(D, E, L(height.value), { dashed: true })],
      angles: [{ at: E, a: D, b: B, right: true }],
    },
  };
}

function midsegmentFig(rd: Reading, r: Rand): Drawn {
  const t = mainTriangle(rd);
  const pts = triangleWith(rd, t, r);
  const ons = factsOf(rd, 'on');
  const marked = ons.some((o) => o.value === 'midpoint');
  const segs: Seg[] = [];
  const given: string[] = [];
  ons.forEach((o, i) => {
    const [a, b] = [o.of[0], o.of[1]];
    pts[o.name] = midpoint(pts[a], pts[b]);
    segs.push(S(a, b));
    // A side's own length goes in the words: its midpoint's letter sits where the label would.
    const v = sideFact(rd, a, b)?.value;
    if (v) given.push(`${a}${b} = ${minus(v)}.`);
    if (marked) segs.push(S(a, o.name, undefined, { ticks: i + 1 }), S(o.name, b, undefined, { ticks: i + 1 }));
  });
  const mids = ons.map((o) => o.name);
  const between3 = mids.flatMap((m, i) => mids.slice(i + 1).map((n) => [m, n] as [string, string]));
  const named = (a: string, b: string) => !!sideFact(rd, a, b) || sameSeg(rd.find.name, a, b) || factsOf(rd, 'angle').some((f) => f.name.length === 3 && f.name.includes(a) && f.name.includes(b)) || (rd.find.name.length === 3 && rd.find.name.includes(a) && rd.find.name.includes(b));
  const all = chance(r, 0.6) || !between3.some(([a, b]) => named(a, b));
  for (const [a, b] of between3) {
    if (!all && !named(a, b)) continue;
    const v = sideFact(rd, a, b)?.value;
    segs.push(S(a, b, v ? lengthLabel(v) : undefined));
  }
  const angles = factsOf(rd, 'angle').map((f) => {
    const c = corner(f.name);
    const [x, y] = [...t].filter((k) => k !== c);
    return { at: c, a: x, b: y, label: angleLabel(f.value) };
  });
  return { scene: { pts, letters: [...t, ...mids], segs, angles }, given, notes: given.length ? ['sides in words'] : [] };
}

function isoscelesFig(rd: Reading, r: Rand): Drawn {
  const t = mainTriangle(rd);
  const eq = factsOf(rd, 'equal')[0];
  const names = eq ? eq.name.split(/,\s*/) : [];
  let apex: string;
  let equilateral = false;
  if (names[0]?.startsWith('∠')) apex = [...t].find((c) => !names.some((n) => n.includes(c)))!;
  else if (names.length === 2) apex = [...t].find((c) => names.every((n) => n.includes(c)))!;
  else {
    equilateral = true;
    apex = t[0];
  }
  const [b1, b2] = [...t].filter((c) => c !== apex);
  const angleAt = (c: string) => num(factsOf(rd, 'angle').find((f) => corner(f.name) === c)?.value);
  const top = angleAt(apex);
  const base = angleAt(b1) ?? angleAt(b2);
  const h = equilateral ? Math.sqrt(3) : top !== null ? 1 / Math.tan(clamp(top, 20, 150) * RAD / 2) : base !== null ? Math.tan(clamp(base, 20, 75) * RAD) : between(r, 0.6, 2.4);
  const segs = sidesOf(rd, t);
  const angles: NonNullable<Scene['angles']> = factsOf(rd, 'angle').map((f) => {
    const c = corner(f.name);
    const [x, y] = [...t].filter((k) => k !== c);
    return { at: c, a: x, b: y, label: angleLabel(f.value) };
  });
  if (eq && names[0].startsWith('∠')) {
    for (const c of [b1, b2]) {
      const a = angles.find((g) => g.at === c);
      if (a) a.arcs = 1;
      else angles.push({ at: c, a: apex, b: c === b1 ? b2 : b1, arcs: 1 });
    }
  } else if (eq) {
    for (const g of segs) if (equilateral || g.a === apex || g.b === apex) g.ticks = 1;
  }
  return { scene: { pts: { [apex]: [0, h], [b1]: [-1, 0], [b2]: [1, 0] }, letters: [...t], segs, angles } };
}

function triangleAnglesFig(rd: Reading, r: Rand): Drawn {
  const t = mainTriangle(rd);
  const pts = triangleWith(rd, t, r);
  const segs = sidesOf(rd, t);
  // An arc ties a long label to its corner.
  const angles: NonNullable<Scene['angles']> = factsOf(rd, 'angle').map((f) => {
    const c = corner(f.name);
    const [x, y] = [...t].filter((k) => k !== c);
    return { at: c, a: x, b: y, label: angleLabel(f.value), arcs: f.value.length > 3 && chance(r, 0.6) ? 1 : 0 };
  });
  const ext = factsOf(rd, 'exterior')[0];
  if (ext) {
    const c = ext.name[1];
    const [end1, end2] = [ext.name[0], ext.name[2]];
    const e = t.includes(end1) ? end2 : end1;
    const from = e === end1 ? end2 : end1;
    // The side from the third corner, carried on past c to e.
    const third = [...t].find((k) => k !== c && k !== from)!;
    const d: Pt = [pts[c][0] - pts[third][0], pts[c][1] - pts[third][1]];
    const size = Math.hypot(...d) || 1;
    pts[e] = [pts[c][0] + (d[0] / size) * 0.55, pts[c][1] + (d[1] / size) * 0.55];
    segs.push(S(c, e));
    angles.push({ at: c, a: e, b: from, label: angleLabel(ext.value), arcs: chance(r, 0.5) ? 1 : 0 });
  }
  return { scene: { pts, letters: [...t, ...(ext && chance(r, 0.7) ? [ext.name.split('').find((k) => !t.includes(k))!] : [])], segs, angles }, notes: ext ? ['exterior'] : [] };
}

function centroidFig(rd: Reading, r: Rand): Drawn {
  const t = mainTriangle(rd);
  const g = factsOf(rd, 'centroid')[0].name;
  const points = factsOf(rd, 'point');
  if (points.length) {
    // Coordinates: in the words, or beside the points of a sketch.
    const at = (f: Fact) => `${f.name}${minus(f.value)}`;
    if (chance(r, 0.5)) {
      const corners = points.filter((f) => t.includes(f.name));
      const cen = points.find((f) => f.name === g);
      const given = [`△${t} has vertices ${corners.map(at).join(', ')}.`];
      if (cen) given.push(`Its centroid is ${at(cen)}.`);
      return { given, notes: ['words only'] };
    }
    const pts: Record<string, Pt> = {};
    const labels: Record<string, string> = {};
    for (const f of points) {
      const m = f.value.match(/-?\d+(\.\d+)?/g)?.map(Number);
      if (m && m.length === 2) pts[f.name] = [m[0], m[1]];
      labels[f.name] = at(f);
    }
    // A corner without coordinates goes where the centroid puts it.
    const missing = [...t].filter((c) => !pts[c]);
    if (missing.length === 1 && pts[g]) {
      const [a, b] = [...t].filter((c) => c !== missing[0]);
      pts[missing[0]] = [3 * pts[g][0] - pts[a][0] - pts[b][0], 3 * pts[g][1] - pts[a][1] - pts[b][1]];
    }
    if (!pts[g]) pts[g] = [([...t].reduce((s, c) => s + pts[c][0], 0)) / 3, ([...t].reduce((s, c) => s + pts[c][1], 0)) / 3];
    // Where the question doesn't already say which point is the centroid.
    const given = /centroid/i.test(rd.problem) ? [] : [`${g} is the centroid of △${t}.`];
    return { scene: { pts, letters: [...t, g], labels, dots: [g, ...t], segs: sidesOf({ ...rd, facts: [] }, t) }, given, notes: ['coordinates'] };
  }
  const on = factsOf(rd, 'on')[0];
  const m = on.name;
  const v = [...t].find((c) => !on.of.includes(c))!;
  // Wide, with the median's corner on top: labels along the median need room on either side.
  const pts: Record<string, Pt> = { [on.of[0]]: [0, 0], [on.of[1]]: [1, 0], [v]: [between(r, 0.3, 0.7), between(r, 0.45, 0.7)] };
  pts[m] = midpoint(pts[on.of[0]], pts[on.of[1]]);
  pts[g] = along(pts[v], pts[m], 2 / 3);
  const label = (a: string, b: string) => {
    const f = sideFact(rd, a, b);
    return f ? lengthLabel(f.value) : undefined;
  };
  const segs = [...sidesOf({ ...rd, facts: [] }, t), S(v, g, label(v, g)), S(g, m, label(g, m))];
  const given = [`${g} is the centroid of △${t}.`];
  const whole = sideFact(rd, v, m);
  if (whole) given.push(`${whole.name} = ${minus(whole.value)}.`);
  if (on.value === 'midpoint') segs.push(S(on.of[0], m, undefined, { ticks: 1 }), S(m, on.of[1], undefined, { ticks: 1 }));
  // The other two medians, unlabelled, half the time (not when they'd cross a label beside the centroid).
  const letters = [...t, g, m];
  if (!sideFact(rd, g, m) && chance(r, 0.5)) {
    for (const c of [...t].filter((k) => k !== v)) {
      const [a, b] = [...t].filter((k) => k !== c);
      const key = `${c}'`;
      pts[key] = midpoint(pts[a], pts[b]);
      segs.push(S(c, key, undefined, { dashed: chance(r, 0.3) }));
    }
  }
  return { scene: { pts, letters, dots: [g], segs }, given, notes: whole ? ['median in words'] : [] };
}

const FIGURES: Record<GeometryTopic, (rd: Reading, r: Rand) => Drawn> = {
  pythag: pythagFig,
  trig: trigFig,
  area: areaFig,
  midsegment: midsegmentFig,
  isosceles: isoscelesFig,
  triangleAngles: triangleAnglesFig,
  centroid: centroidFig,
};

// ─── The figures real photos were misread on ────────────────────────

const F = (kind: Fact['kind'], name: string, value = '', of = ''): Fact => ({ kind, name, of, value });
const read = (facts: Fact[], find: Reading['find'], problem: string): Reading => ({ ...EMPTY_READING, problem, facts, find });

interface Classic {
  id: string;
  words: string;
  scene: Scene;
  perfect: Reading;
  expect: { type: WindowType; inputs: Record<string, string> };
}

const CLASSICS: Classic[] = [
  {
    id: 'hypotenuse-12',
    words: 'Solve for x.',
    scene: { pts: { C: [0, 0], A: [0, 8], B: [Math.sqrt(80), 0] }, letters: ['A', 'B', 'C'], segs: [S('A', 'C', '8'), S('C', 'B', 'x'), S('A', 'B', '12')], angles: [{ at: 'C', a: 'A', b: 'B', right: true }] },
    perfect: read([F('shape', 'ABC', 'triangle'), F('right', 'C'), F('side', 'AC', '8'), F('side', 'BC', 'x'), F('side', 'AB', '12')], { what: 'value', name: 'x' }, 'Solve for x.'),
    expect: { type: 'pythag', inputs: { mode: 'one', a: '8', b: '', c: '12' } },
  },
  {
    id: 'legs-4-7',
    words: 'Find x to the nearest tenth.',
    scene: { pts: { P: [0, 4], Q: [0, 0], R: [7, 0] }, letters: ['P', 'Q', 'R'], segs: [S('P', 'Q', '4'), S('Q', 'R', '7'), S('P', 'R', 'x')], angles: [{ at: 'Q', a: 'P', b: 'R', right: true }] },
    perfect: read([F('shape', 'PQR', 'triangle'), F('right', 'Q'), F('side', 'PQ', '4'), F('side', 'QR', '7'), F('side', 'PR', 'x')], { what: 'value', name: 'x' }, 'Find x to the nearest tenth.'),
    expect: { type: 'pythag', inputs: { mode: 'one', form: 'tenth', a: '4', b: '7', c: '' } },
  },
  (() => {
    const [R, S2, T] = fromAngles(41, 41);
    const pts: Record<string, Pt> = { R, S: S2, T, U: midpoint(R, S2), V: midpoint(S2, T), W: midpoint(R, T) };
    return {
      id: 'midsegment-RWU',
      words: 'Triangle UVW is formed by connecting the midpoints of the sides of triangle RST. Find the measure of ∠RWU.',
      scene: {
        pts,
        letters: ['R', 'S', 'T', 'U', 'V', 'W'],
        segs: [S('R', 'S'), S('S', 'T'), S('T', 'R'), S('U', 'V'), S('V', 'W'), S('W', 'U')],
        angles: [
          { at: 'T', a: 'R', b: 'S', label: '98°' },
          { at: 'S', a: 'R', b: 'T', label: '41°' },
          { at: 'R', a: 'S', b: 'T', label: '41°' },
        ],
      },
      perfect: read(
        [F('shape', 'RST', 'triangle'), F('shape', 'UVW', 'triangle'), F('angle', 'T', '98'), F('angle', 'S', '41'), F('angle', 'R', '41'), F('on', 'W', '', 'RT'), F('on', 'U', '', 'RS'), F('on', 'V', '', 'ST')],
        { what: 'angle', name: 'RWU' },
        'Triangle UVW is formed by connecting the midpoints of the sides of triangle RST. Find the measure of ∠RWU.',
      ),
      expect: { type: 'midsegment', inputs: { mode: 'angles', tri: 'RST', mid1: 'V', mid2: 'W', mid3: 'U', ang1: '41', ang2: '41', ang3: '98', find: 'RWU' } },
    };
  })(),
  {
    id: 'isosceles-MNO',
    words: 'Find NO.',
    scene: {
      pts: { M: [-16, 0], O: [16, 0], N: [0, Math.sqrt(273)] },
      letters: ['M', 'N', 'O'],
      segs: [S('M', 'N', '23'), S('N', 'O'), S('M', 'O', '32')],
      angles: [
        { at: 'M', a: 'N', b: 'O', arcs: 1 },
        { at: 'O', a: 'N', b: 'M', arcs: 1 },
      ],
    },
    perfect: read([F('shape', 'MNO', 'triangle'), F('equal', '∠M, ∠O'), F('side', 'MN', '23'), F('side', 'MO', '32')], { what: 'side', name: 'NO' }, 'Find NO.'),
    expect: { type: 'isosceles', inputs: { marked: 'angles', tri: 'MNO', same: '∠M, ∠O', side3: '23', side2: '32', find: 'NO' } },
  },
  {
    id: 'two-triangles',
    words: 'Solve for x. Round to the nearest tenth.',
    scene: {
      pts: { B: [0, 0], A: [0, 8], C: [6, 0], D: [13.2, 5.4] },
      letters: ['A', 'B', 'C', 'D'],
      segs: [S('A', 'B', '8'), S('B', 'C', '6'), S('A', 'C'), S('C', 'D', '9'), S('A', 'D', 'x')],
      angles: [
        { at: 'B', a: 'A', b: 'C', right: true },
        { at: 'C', a: 'A', b: 'D', right: true },
      ],
    },
    perfect: read([F('shape', 'ABC', 'triangle'), F('right', 'B'), F('side', 'AB', '8'), F('side', 'BC', '6'), F('shape', 'ACD', 'triangle'), F('right', 'ACD'), F('side', 'CD', '9'), F('side', 'AD', 'x')], { what: 'value', name: 'x' }, 'Solve for x. Round to the nearest tenth.'),
    expect: { type: 'pythag', inputs: { ...PYTHAG_EMPTY, mode: 'two', form: 'tenth', a: '8', b: '6', link: 'a', b2: '9' } },
  },
  {
    id: 'rectangle-diagonal',
    words: 'ACDE is a rectangle. Find x.',
    scene: {
      pts: { B: [0, 0], A: [0, 8], C: [6, 0], D: [25.2, 14.4], E: [19.2, 22.4] },
      letters: ['A', 'B', 'C', 'D', 'E'],
      segs: [S('A', 'B', '8'), S('B', 'C', '6'), S('A', 'C'), S('C', 'D', 'x'), S('D', 'E'), S('E', 'A'), S('C', 'E', '26', { at: 0.62 })],
      angles: [{ at: 'B', a: 'A', b: 'C', right: true }],
    },
    perfect: read([F('shape', 'ABC', 'triangle'), F('right', 'B'), F('side', 'AB', '8'), F('side', 'BC', '6'), F('shape', 'ACDE', 'rectangle'), F('side', 'CE', '26'), F('side', 'CD', 'x')], { what: 'value', name: 'x' }, 'ACDE is a rectangle. Find x.'),
    expect: { type: 'pythag', inputs: { mode: 'two', a: '8', b: '6', link: 'a', c2: '26' } },
  },
  {
    id: 'altitude',
    words: 'Find x.',
    scene: {
      pts: { D: [0, 0], A: [0, 8], B: [-6, 0], C: [15, 0] },
      letters: ['A', 'B', 'C', 'D'],
      segs: [S('A', 'B', '10'), S('B', 'D', '6'), S('D', 'C', '15'), S('A', 'C', 'x'), S('A', 'D')],
      angles: [{ at: 'D', a: 'A', b: 'B', right: true }],
    },
    perfect: read([F('shape', 'ABC', 'triangle'), F('on', 'D', '', 'BC'), F('right', 'ADB'), F('side', 'AB', '10'), F('side', 'BD', '6'), F('side', 'DC', '15'), F('side', 'AC', 'x')], { what: 'value', name: 'x' }, 'Find x.'),
    expect: { type: 'pythag', inputs: { mode: 'two', a: '6', c: '10', link: 'a', b2: '15' } },
  },
  {
    id: 'right-trapezoid',
    words: 'Solve for x.',
    scene: {
      pts: { A: [0, 0], B: [8, 0], C: [8, 5], D: [0, 11] },
      letters: ['A', 'B', 'C', 'D'],
      segs: [S('A', 'B', '8'), S('B', 'C', '5'), S('C', 'D', 'x'), S('D', 'A', '11')],
      angles: [
        { at: 'A', a: 'D', b: 'B', right: true },
        { at: 'B', a: 'A', b: 'C', right: true },
      ],
    },
    perfect: read([F('shape', 'ABCD', 'quadrilateral'), F('right', 'A'), F('right', 'B'), F('side', 'AD', '11'), F('side', 'BC', '5'), F('side', 'AB', '8'), F('side', 'CD', 'x')], { what: 'value', name: 'x' }, 'Solve for x.'),
    expect: { type: 'pythag', inputs: { mode: 'trap', h1: '11', h2: '5', w: '8', s: '' } },
  },
  {
    id: 'centroid-median',
    words: 'G is the centroid of △ABC. Find x.',
    scene: {
      pts: { A: [0, 7], B: [-4, 0], C: [6, 0], D: [1, 0], G: [2 / 3, 7 / 3] },
      letters: ['A', 'B', 'C', 'D', 'G'],
      dots: ['G'],
      segs: [S('A', 'B'), S('B', 'C'), S('C', 'A'), S('A', 'G', '3x + 2'), S('G', 'D', 'x + 4'), S('B', 'D', undefined, { ticks: 1 }), S('D', 'C', undefined, { ticks: 1 })],
    },
    perfect: read([F('shape', 'ABC', 'triangle'), F('centroid', 'G', '', 'ABC'), F('on', 'D', 'midpoint', 'BC'), F('side', 'AG', '3x + 2'), F('side', 'GD', 'x + 4')], { what: 'value', name: 'x' }, 'G is the centroid of △ABC. Find x.'),
    expect: { type: 'centroid', inputs: { mode: 'median', tri: 'ABC', cen: 'G', mid: 'D', vg: '3x + 2', gm: 'x + 4', find: 'x' } },
  },
  {
    id: 'median-other-corner',
    words: 'G is the centroid of △PQR and QS = 18. Find GS.',
    scene: {
      pts: { P: [0, 0], R: [8, 0], Q: [3, 6], S: [4, 0], G: [11 / 3, 2] },
      letters: ['P', 'Q', 'R', 'S', 'G'],
      dots: ['G'],
      segs: [S('P', 'Q'), S('Q', 'R'), S('R', 'P'), S('Q', 'S'), S('P', 'S', undefined, { ticks: 1 }), S('S', 'R', undefined, { ticks: 1 })],
    },
    perfect: read([F('shape', 'PQR', 'triangle'), F('centroid', 'G', '', 'PQR'), F('on', 'S', 'midpoint', 'PR'), F('side', 'QS', '18')], { what: 'side', name: 'GS' }, 'G is the centroid of △PQR and QS = 18. Find GS.'),
    expect: { type: 'centroid', inputs: { mode: 'median', tri: 'QRP', cen: 'G', mid: 'S', vm: '18', find: 'gm' } },
  },
];

// ─── Words only ─────────────────────────────────────────────────────

const TEXT: { id: string; words: string; type: WindowType; inputs: Record<string, string> }[] = [
  { id: 'standard-1', words: 'Write 3x + 2y = 8 in slope-intercept form.', type: 'standardToSlope', inputs: { eq: '3x + 2y = 8' } },
  { id: 'standard-2', words: 'Find the slope and y-intercept of 5x − y = 10.', type: 'standardToSlope', inputs: { eq: '5x - y = 10' } },
  { id: 'slope-1', words: 'Find the slope of the line through (2, −3) and (6, 5).', type: 'slopeFromPoints', inputs: { x1: '2', y1: '-3', x2: '6', y2: '5' } },
  { id: 'slope-story', words: 'A hiker is 1200 ft up after 2 hours and 2000 ft up after 6 hours. Find the rate of change.', type: 'slopeFromPoints', inputs: { x1: '2', y1: '1200', x2: '6', y2: '2000' } },
  { id: 'point-slope-1', words: 'Write an equation of the line through (4, −1) with slope 3/2.', type: 'pointSlope', inputs: { mode: 'slope', x1: '4', y1: '-1', m: '3/2' } },
  { id: 'point-slope-2', words: 'Write an equation in point-slope form for the line through (1, 2) and (3, 8).', type: 'pointSlope', inputs: { mode: 'points', x1: '1', y1: '2', x2: '3', y2: '8' } },
  { id: 'system-1', words: 'Solve the system: 2x + y = 11 and x − 3y = −5', type: 'systems', inputs: { eq1: '2x + y = 11', eq2: 'x - 3y = -5' } },
  { id: 'system-story', words: 'Adult tickets cost $8 and student tickets cost $5. The school sold 120 tickets for $780. How many of each kind were sold?', type: 'systems', inputs: { eq1: 'x + y = 120', eq2: '8x + 5y = 780' } },
  { id: 'quadratic-1', words: 'Solve x² − 7x + 12 = 0.', type: 'quadratic', inputs: { eq: 'x^2 - 7x + 12 = 0' } },
  { id: 'quadratic-2', words: 'Use the quadratic formula to solve 2x² + 3x − 5 = 0.', type: 'quadratic', inputs: { eq: '2x^2 + 3x - 5 = 0' } },
  { id: 'factor-1', words: 'Factor completely: x² + 9x + 20', type: 'factoring', inputs: { expr: 'x^2 + 9x + 20' } },
  { id: 'factor-2', words: 'Factor 6x² − 7x − 3.', type: 'factoring', inputs: { expr: '6x^2 - 7x - 3' } },
  { id: 'linear-1', words: 'Solve for x: 4(x − 3) + 2 = 2x + 6', type: 'linearEq', inputs: { eq: '4(x - 3) + 2 = 2x + 6' } },
  { id: 'linear-2', words: 'Solve: x/3 + 5 = 11', type: 'linearEq', inputs: { eq: 'x/3 + 5 = 11' } },
  { id: 'stats-1', words: 'Find the mean, median, mode and range of the data: 12, 15, 11, 15, 19, 14, 12, 15', type: 'stats', inputs: { list: '12, 15, 11, 15, 19, 14, 12, 15' } },
  { id: 'sequence-1', words: 'Find the 20th term of the sequence 4, 9, 14, 19, …', type: 'sequences', inputs: { terms: '4, 9, 14, 19', n: '20' } },
  { id: 'sequence-2', words: 'What is the next term? 3, 6, 12, 24, …', type: 'sequences', inputs: { terms: '3, 6, 12, 24', n: '' } },
  { id: 'decay-1', words: 'Write the nuclear equation for the alpha decay of uranium-238.', type: 'nuclearDecay', inputs: { el: 'U', a: '238', type: 'alpha' } },
  { id: 'decay-2', words: 'Carbon-14 undergoes beta decay. Write the balanced nuclear equation.', type: 'nuclearDecay', inputs: { el: 'C', a: '14', type: 'beta' } },
  { id: 'electrons-1', words: 'Write the electron configuration for Fe³⁺.', type: 'electronConfig', inputs: { el: 'Fe', charge: '3+', form: 'long' } },
  { id: 'electrons-2', words: 'Give the noble-gas configuration of selenium.', type: 'electronConfig', inputs: { el: 'Se', charge: '', form: 'short' } },
  { id: 'ladder', words: 'A 13 ft ladder leans against a wall. Its foot is 5 ft from the wall. How high up the wall does the ladder reach?', type: 'pythag', inputs: { mode: 'one', a: '5', b: '', c: '13' } },
  { id: 'garden', words: 'A rectangular garden is 14 m long and 9 m wide. What is its area?', type: 'area', inputs: { shape: 'rectangle', unit: 'm', l: '14', w: '9' } },
  { id: 'pizza', words: 'A pizza has a diameter of 16 in. Find its area.', type: 'area', inputs: { shape: 'circle', unit: 'in', d: '16' } },
];

/** Short problems to put beside the one being read, as a second problem on the page. */
const OTHERS = ['Solve 2x + 5 = 17.', 'Simplify 3(x + 4) − 2x.', 'Graph y = 2x − 1.', 'Evaluate 4² − 3 · 2.', 'Find the perimeter of a square with side 7 cm.', 'Write 0.75 as a fraction.'];

// ─── Pages ──────────────────────────────────────────────────────────

function styleFor(r: Rand): Style {
  const font = pick(r, ['serif', 'serif', 'hand', 'hand', 'sans'] as const);
  const turn = chance(r, 0.55) ? 0 : chance(r, 0.6) ? between(r, -20, 20) : pick(r, [90, 180, 270, between(r, 0, 360)]);
  return {
    font,
    turn,
    mirror: chance(r, 0.3),
    ink: font === 'hand' ? pick(r, ['#1c1c1c', '#1f2a6b', '#3a3a3a']) : '#141414',
    stroke: font === 'hand' ? between(r, 2.4, 3.6) : between(r, 1.8, 2.8),
    size: between(r, 25, 33),
  };
}

function lookFor(r: Rand): Look {
  const tilted = chance(r, 0.5);
  return {
    paper: pick(r, ['#ffffff', '#fbfaf6', '#f3efe4', '#eceef1']),
    lined: chance(r, 0.2),
    blur: chance(r, 0.4) ? between(r, 0.3, 1.1) : 0,
    shade: chance(r, 0.5) ? between(r, 0.08, 0.3) : 0,
    tilt: tilted ? [between(r, -9, 9), between(r, -9, 9), between(r, -4, 4)] : [0, 0, between(r, -1.5, 1.5)],
  };
}

function pageFor(r: Rand, target: Problem, notes: string[]): Page {
  const style = styleFor(r);
  const look = lookFor(r);
  if (style.turn) notes.push('turned');
  if (style.mirror) notes.push('mirrored');
  notes.push(style.font === 'hand' ? 'handwritten' : 'printed');
  if (look.blur) notes.push('blurred');
  if (look.tilt[0] || look.tilt[1]) notes.push('tilted');
  let other: Page['other'];
  if (chance(r, 0.25)) {
    const place = chance(r, 0.6) ? 'after' : 'before';
    const n = Number(target.number) || 1;
    other = { number: String(place === 'after' ? n + 1 : n - 1 || 1), words: pick(r, OTHERS), place };
    notes.push(place === 'after' ? 'second problem' : 'circled');
  }
  return { target, other, style, look };
}

const number = (r: Rand) => String(1 + Math.floor(r() * 24));

export interface CaseOptions {
  /** Practice problems per geometry topic. */
  perTopic: number;
  seed: number;
}

/** Every case, in a stable order. */
export function makeCases({ perTopic, seed }: CaseOptions): Case[] {
  const out: Case[] = [];
  for (const topic of GEOMETRY_TOPICS) {
    const r = seeded(seed * 1000 + GEOMETRY_TOPICS.indexOf(topic));
    for (let i = 0; i < perTopic; i++) {
      const spec = TOPICS[topic].generate(r, pick(r, ['gentle', 'regular', 'spicy'] as const));
      const rd = readingFor(topic, spec, r);
      const fig = FIGURES[topic](rd, r);
      const words = [...(fig.given ?? []), fig.problem ?? rd.problem].join(' ').trim();
      const notes = [...(fig.notes ?? [])];
      const type = TOPIC_TOOL[topic];
      out.push({
        id: `${topic}-${String(i + 1).padStart(2, '0')}`,
        group: topic,
        expect: { type, inputs: { ...blankInputs(type), ...spec } },
        perfect: fig.reading ?? rd,
        page: pageFor(r, { number: number(r), words, scene: fig.scene }, notes),
        notes,
      });
    }
  }
  const rc = seeded(seed * 1000 + 101);
  for (const c of CLASSICS) {
    const notes: string[] = [];
    out.push({ id: `classic-${c.id}`, group: 'classic', expect: { type: c.expect.type, inputs: { ...blankInputs(c.expect.type), ...c.expect.inputs } }, perfect: c.perfect, page: pageFor(rc, { number: number(rc), words: c.words, scene: c.scene }, notes), notes });
  }
  const rt = seeded(seed * 1000 + 102);
  for (const t of TEXT) {
    const notes: string[] = [];
    out.push({ id: `text-${t.id}`, group: 'text', expect: { type: t.type, inputs: { ...blankInputs(t.type), ...t.inputs } }, page: pageFor(rt, { number: number(rt), words: t.words }, notes), notes });
  }
  for (const c of confirmedReports()) {
    out.push({ id: c.id, group: 'reported', expect: { type: c.expect.type, inputs: { ...blankInputs(c.expect.type), ...c.expect.inputs } }, photo: c.file, notes: ['real photo'] });
  }
  return out;
}
