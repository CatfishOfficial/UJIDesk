import type { WindowType } from '../../state/types';
import { detectProblem } from '../../math/detect';
import { pairText } from '../../math/isosceles';
import { classifyAngle, readNames } from '../../math/midsegment';
import { RECOGNIZABLE_BY_KIND, type RecognitionKind } from './tools';
import { blankInputs, checkGuess, guessFromFields } from './check';
import { describe, isNumber, lettersOf, type Reading } from './reading';
import { angleAt, buildFigure, checkFigure, equalSegs, isRight, isUnknown, joined, rightTriangles, seg, toNum, triangleShapes, trianglesIn, valueOf, type Figure, type Seg } from './figure';
import { answerNumbers, solveShape } from './solve';

/**
 * Picks the tool for a reading and fills it in. Three routes, first match wins:
 *
 * 1. Figure: the facts say what the shape is, and code that knows each shape
 *    tool's conventions fills it in (which side is the hypotenuse, which
 *    midpoint is which). The model never has to know them.
 * 2. Tool: for problems that aren't about a shape, the tool and fields the
 *    model named, checked against the real tool.
 * 3. Text: the reading as plain sentences, through the typed-problem router.
 *
 * Whatever comes out is checked: the figure's facts against each other
 * (checkFigure), the numbers against the reading, and a shape tool's inputs by
 * solving them. Anything off is a doubt, and a reading with doubts isn't sure.
 */

export interface Route {
  type: WindowType;
  inputs: Record<string, string>;
  from: 'figure' | 'tool' | 'text';
  /** What doesn't add up, in plain words. */
  doubts: string[];
  /** Fields whose number was thrown away as worked out or made up. */
  emptied: string[];
  /** A word problem's setup note from the reader. */
  setup: string;
  /** Nothing in doubt: open the tool straight away. */
  sure: boolean;
}

type Guess = { type: WindowType; inputs: Record<string, string> };

interface Ctx {
  r: Reading;
  fig: Figure;
  /** The asked part's letters (RWU, DE, ABC), or the unknown's letter (x). */
  asked: string;
  /** The segment the problem asks for: named, or labelled with the unknown. */
  unknown: Seg | null;
  /** The corner whose angle the problem asks for: named, or labelled with the unknown. */
  askedAngle: string;
}

const num = (v: string) => (isNumber(v) ? v : '');
const answerForm = (words: string) => (/nearest\s+tenth|one\s+decimal/i.test(words) ? 'tenth' : /radical|exact|simplest/i.test(words) ? 'radical' : '');

function context(r: Reading, fig: Figure): Ctx {
  const what = r.find.what;
  const asked = what === 'value' ? (/^[a-z]$/.exec(r.find.name.trim())?.[0] ?? '') : lettersOf(r.find.name);
  let unknown: Seg | null = null;
  if (what === 'side' && asked.length === 2) unknown = seg(asked[0], asked[1]);
  else {
    const labelled = [...fig.values.entries()].filter(([, v]) => isUnknown(v) && (!asked || v === asked));
    if (labelled.length === 1) unknown = labelled[0][0];
  }
  const labelledAngle = what === 'value' && asked ? fig.angles.find((a) => a.value === asked) : undefined;
  const askedAngle = what === 'angle' ? (asked.length === 3 ? asked[1] : asked) : (labelledAngle?.at ?? '');
  return { r, fig, asked, unknown, askedAngle };
}

const corner = (name: string) => (name.length === 3 ? name[1] : name);
/** Side i of a triangle: the one across from corner i, joining the other two. */
const sideOf = (t: string, i: number) => seg(t[(i + 1) % 3], t[(i + 2) % 3]);
/** The value read for corner i's angle in triangle t. */
const cornerAngle = (fig: Figure, t: string, i: number) => angleAt(fig, t[i], t[(i + 1) % 3], t[(i + 2) % 3]);
/** The corner across from a side of t, or −1 when it isn't one. */
const acrossFrom = (t: string, s: string) => (s.length === 2 && s[0] !== s[1] && [...s].every((c) => t.includes(c)) ? [...t].findIndex((c) => !s.includes(c)) : -1);

// ─── Centroid ────────────────────────────────────────────────────────

const pair = (v: string | undefined) => {
  const m = /^\(\s*(-?\d*\.?\d+(?:\/\d+)?)\s*,\s*(-?\d*\.?\d+(?:\/\d+)?)\s*\)$/.exec((v ?? '').replace(/[−–]/g, '-'));
  return m ? [m[1], m[2]] : null;
};

function centroidRoute({ r, fig, asked, unknown }: Ctx): Guess | null {
  if (!fig.centroid && !/centroid/i.test(r.problem)) return null;
  const G = fig.centroid?.name || 'G';
  let tri = fig.centroid?.of || triangleShapes(fig)[0] || '';

  if ([...fig.coords.keys()].filter((k) => k !== G).length >= 2) {
    if (tri.length !== 3) {
      const corners = [...fig.coords.keys()].filter((k) => k !== G);
      if (corners.length === 2 && r.find.what === 'point' && asked.length === 1 && !corners.includes(asked)) corners.push(asked);
      tri = corners.length === 3 ? corners.join('') : '';
    }
    const inputs: Record<string, string> = { mode: 'coords', tri, cen: G, mid: '' };
    const corners = tri ? [...tri] : [...fig.coords.keys()].filter((k) => k !== G).slice(0, 3);
    corners.forEach((k, i) => {
      const xy = pair(fig.coords.get(k));
      inputs[`p${i + 1}x`] = xy?.[0] ?? '';
      inputs[`p${i + 1}y`] = xy?.[1] ?? '';
    });
    const g = pair(fig.coords.get(G));
    inputs.gx = g?.[0] ?? '';
    inputs.gy = g?.[1] ?? '';
    return { type: 'centroid', inputs };
  }

  // Lengths along a median, which runs from corner V through G to the midpoint M across from V.
  const named = [...fig.values.keys(), ...(unknown ? [unknown] : [])];
  const medians: { V: string; M: string }[] = [];
  if (tri.length === 3)
    for (const o of fig.ons) {
      const i = acrossFrom(tri, o.a + o.b);
      if (i >= 0) medians.push({ V: tri[i], M: o.p });
    }
  // With no midpoint marked, the letters say it: the corner is the one written next to G (AG), the midpoint the other.
  if (!medians.length) {
    const withG = named.filter((s) => s.includes(G)).map((s) => s.replace(G, ''));
    const V = withG.find((c) => tri.includes(c)) ?? withG.find((c) => named.some((s) => s.includes(c) && !s.includes(G))) ?? withG[0];
    const M = [...new Set(named.join(''))].find((c) => c !== G && c !== V && !tri.includes(c)) ?? [...new Set(named.join(''))].find((c) => c !== G && c !== V);
    if (V && M) medians.push({ V, M });
  }
  const score = (m: { V: string; M: string }) => named.filter((s) => [seg(m.V, G), seg(G, m.M), seg(m.V, m.M)].includes(s)).length;
  const best = medians.sort((a, b) => score(b) - score(a))[0];
  if (!best || !score(best)) return null;
  const { V, M } = best;
  const part = (s: Seg | null) => (s === seg(V, G) ? 'vg' : s === seg(G, M) ? 'gm' : s === seg(V, M) ? 'vm' : '');
  const inputs: Record<string, string> = {
    mode: 'median',
    tri: tri.includes(V) ? tri.slice(tri.indexOf(V)) + tri.slice(0, tri.indexOf(V)) : V + [...'ABCDEFHJKLNQRSTUVWXYZ'].filter((c) => c !== V && c !== G && c !== M).slice(0, 2).join(''),
    cen: G,
    mid: M,
    vg: valueOf(fig, seg(V, G)),
    gm: valueOf(fig, seg(G, M)),
    vm: valueOf(fig, seg(V, M)),
    find: r.find.what === 'value' ? asked : part(unknown),
  };
  // The part asked for is the unknown, not a value to use.
  for (const k of ['vg', 'gm', 'vm']) if (isUnknown(inputs[k]) && inputs.find === k) inputs[k] = '';
  return { type: 'centroid', inputs };
}

// ─── Midsegments ────────────────────────────────────────────────────

const twice = (v: string) => {
  const n = toNum(v);
  if (n !== null) return String(Math.round(2 * n * 1e6) / 1e6);
  return v ? `2(${v})` : '';
};

function midsegmentRoute({ r, fig, asked, unknown }: Ctx): Guess | null {
  const evidence = fig.ons.some((o) => o.mid) || /mid-?points?|mid-?segments?/i.test(r.problem) || fig.parallels.length > 0;
  let best: { t: string; mids: string[]; count: number } | null = null;
  for (const t of [...triangleShapes(fig), ...trianglesIn(fig)]) {
    const mids = [0, 1, 2].map((i) => {
      const on = fig.ons.filter((o) => seg(o.a, o.b) === sideOf(t, i) && !t.includes(o.p) && !fig.rights.some((x) => x.at === o.p));
      return (on.find((o) => o.mid) ?? on[0])?.p ?? '';
    });
    const count = mids.filter(Boolean).length;
    const linked = mids.some((a) => a && mids.some((b) => b && a !== b && joined(fig, a, b)));
    if (count >= 2 && (evidence || linked || count === 3) && (!best || count > best.count)) best = { t, mids, count };
  }
  if (!best) return null;
  const { t, mids } = best;
  const inputs: Record<string, string> = { mode: 'angles', tri: t, mid1: mids[0], mid2: mids[1], mid3: mids[2], find: '' };
  let angles = false;
  let lengths = false;
  for (let i = 0; i < 3; i++) {
    inputs[`ang${i + 1}`] = cornerAngle(fig, t, i);
    const [a, b] = [t[(i + 1) % 3], t[(i + 2) % 3]];
    const m = mids[i];
    // The whole side, or twice a half of it (the midpoint cuts it in two).
    let side = valueOf(fig, seg(a, b));
    if (!side && m) side = twice(valueOf(fig, seg(a, m)) || valueOf(fig, seg(m, b)));
    inputs[`side${i + 1}`] = side;
    const [j, k] = [0, 1, 2].filter((x) => x !== i);
    inputs[`seg${i + 1}`] = mids[j] && mids[k] ? valueOf(fig, seg(mids[j], mids[k])) : '';
  }
  // Angles read at a midpoint ("m∠RWU = 98") are one of the corners' angles, or what it leaves on a straight line.
  const names = readNames(inputs);
  if (names.ok)
    for (const a of fig.angles) {
      if (a.name.length !== 3 || t.includes(a.at) || !a.value) continue;
      const w = classifyAngle(names.names, a.name);
      if ('error' in w) continue;
      const at = w.kind === 'corr' ? w.other : w.kind === 'supp' ? w.end : w.kind === 'straight' ? -1 : w.at;
      const v = w.kind === 'supp' ? (toNum(a.value) !== null ? String(180 - toNum(a.value)!) : '') : a.value;
      if (at >= 0 && v && !inputs[`ang${at + 1}`]) inputs[`ang${at + 1}`] = v;
    }
  for (let i = 1; i <= 3; i++) {
    angles ||= !!inputs[`ang${i}`];
    lengths ||= !!inputs[`side${i}`] || !!inputs[`seg${i}`];
  }
  const what = r.find.what;
  inputs.find = what === 'angle' || what === 'side' || what === 'value' ? asked : what === 'perimeter' ? `perimeter ${asked}`.trim() : '';
  const xInAngles = [1, 2, 3].some((i) => /[a-z]/.test(inputs[`ang${i}`]));
  inputs.mode = what === 'angle' ? 'angles' : what === 'side' || what === 'perimeter' ? 'lengths' : what === 'value' ? (xInAngles ? 'angles' : 'lengths') : angles && !lengths ? 'angles' : 'lengths';
  if (unknown && what !== 'value') {
    // The part asked for isn't also a given.
    for (const k of Object.keys(inputs)) if (/^(side|seg)\d$/.test(k) && isUnknown(inputs[k])) inputs[k] = '';
  }
  return { type: 'midsegment', inputs };
}

// ─── Right triangles: Pythagoras and trig ───────────────────────────

/** The sides of right triangle [p, q, r] (right angle at q). */
const partsOf = ([p, q, r]: [string, string, string]) => ({ legs: [seg(p, q), seg(q, r)] as [Seg, Seg], hyp: seg(p, r) });

/** A right trapezoid: four sides, square corners at both ends of one side. */
function trapezoidRoute({ r, fig, unknown }: Ctx): Guess | null {
  for (const sh of fig.shapes) {
    const n = sh.name;
    if (n.length !== 4 || sh.type === 'rectangle' || sh.type === 'square') continue;
    for (let i = 0; i < 4; i++) {
      const [p0, p1, p2, p3] = [n[i], n[(i + 1) % 4], n[(i + 2) % 4], n[(i + 3) % 4]];
      if (!isRight(fig, p0, p3, p1) || !isRight(fig, p1, p0, p2)) continue;
      const w = seg(p0, p1);
      const h1 = seg(p0, p3);
      const h2 = seg(p1, p2);
      const s = seg(p2, p3);
      const v = (x: Seg) => (x === unknown ? '' : num(valueOf(fig, x)));
      if (['area', 'perimeter'].includes(r.find.what))
        return { type: 'area', inputs: { shape: 'trapezoid', unit: r.unit, b1: v(h1), b2: v(h2), h: v(w), s1: v(w), s2: v(s) } };
      return { type: 'pythag', inputs: { mode: 'trap', form: answerForm(r.problem), h1: v(h1), h2: v(h2), w: v(w), s: v(s) } };
    }
  }
  return null;
}

function rightRoute(c: Ctx): Guess | null {
  const { r, fig, unknown, askedAngle } = c;
  const trap = trapezoidRoute(c);
  if (trap) return trap;
  const rts = rightTriangles(fig);
  if (!rts.length) return null;
  // A rectangle's opposite sides are one length: either one can be the unknown, or the side two triangles share.
  const same = (a: Seg, b: Seg) => equalSegs(fig, a).includes(b);
  const isAsked = (s: Seg) => !!unknown && same(s, unknown);
  const known = (s: Seg) => (isAsked(s) ? '' : num(valueOf(fig, s)));
  const sides = (t: [string, string, string]) => {
    const { legs, hyp } = partsOf(t);
    return [...legs, hyp];
  };
  const countKnown = (t: [string, string, string]) => sides(t).filter((s) => known(s)).length;
  // Legs in the order the problem gives them, so the tool reads like the figure.
  const order = (s: Seg) => {
    const i = r.facts.findIndex((f) => f.kind === 'side' && lettersOf(f.name).length === 2 && same(seg(lettersOf(f.name)[0], lettersOf(f.name)[1]), s));
    return i < 0 ? Infinity : i;
  };
  const inOrder = (xs: Seg[]) => [...xs].sort((a, b) => order(a) - order(b));

  // An acute angle given or asked (named, or labelled x): trig, named from that corner.
  const askedCorner = askedAngle;
  for (const t of rts) {
    const [p, q, rr] = t;
    const at = [p, rr].find((x) => x === askedCorner) ?? [p, rr].find((x) => isNumber(angleAt(fig, x, q, x === p ? rr : p)));
    if (!at) continue;
    const other = at === p ? rr : p;
    const angle = num(angleAt(fig, at, q, other));
    const opp = seg(q, other);
    const adj = seg(at, q);
    const hyp = seg(at, other);
    const given = [opp, adj, hyp].filter((s) => known(s)).length;
    // Angles only: the third angle, from the 180° sum.
    if (!given) {
      if (askedCorner || r.find.what === 'value' || !unknown) return { type: 'triangleAngles', inputs: { mode: 'sum', tri: t.join(''), ang1: angleAt(fig, p, q, rr), ang2: '90', ang3: angleAt(fig, rr, q, p), ext: '' } };
      continue;
    }
    // Two sides and the angle asked for, or an angle and one side; two known sides and a side asked is Pythagoras.
    if (askedCorner === at && given >= 2) return { type: 'trig', inputs: { angle: '', opp: known(opp), adj: known(adj), hyp: known(hyp) } };
    if (angle && given === 1) return { type: 'trig', inputs: { angle, opp: known(opp), adj: known(adj), hyp: known(hyp) } };
  }

  if (['area', 'perimeter'].includes(r.find.what)) return null;
  const target = (unknown && rts.find((t) => sides(t).some(isAsked))) || (rts.length === 1 ? rts[0] : [...rts].sort((a, b) => countKnown(b) - countKnown(a))[0]);
  const form = answerForm(r.problem);
  if (countKnown(target) >= 2) {
    const { legs, hyp } = partsOf(target);
    const [a, b] = inOrder(legs);
    return { type: 'pythag', inputs: { mode: 'one', form, a: known(a), b: known(b), c: known(hyp) } };
  }
  if (countKnown(target) !== 1) return null;
  // Two right triangles sharing a side: find it in the one with two sides known, then use it in this one.
  for (const t1 of rts) {
    if (t1 === target) continue;
    // The shared side: in both triangles (or as long as a side of the other), and not known yet.
    const shared = sides(t1).find((s) => sides(target).some((x) => same(x, s)) && !known(s) && !isAsked(s));
    if (!shared || sides(t1).filter((s) => s !== shared && known(s)).length !== 2) continue;
    const shared2 = sides(target).find((x) => same(x, shared))!;
    const p1 = partsOf(t1);
    const p2 = partsOf(target);
    const inputs: Record<string, string> = { mode: 'two', form, a: '', b: '', c: '', link: '', a2: '', b2: '', c2: '' };
    const legs1 = inOrder(p1.legs.filter((s) => s !== shared));
    if (p1.hyp === shared) [inputs.a, inputs.b] = legs1.map(known);
    else [inputs.a, inputs.c] = [known(legs1[0]), known(p1.hyp)];
    if (p2.hyp === shared2) {
      inputs.link = 'c';
      [inputs.a2, inputs.b2] = p2.legs.map(known);
    } else {
      inputs.link = 'a';
      inputs.b2 = known(p2.legs.find((s) => s !== shared2)!);
      inputs.c2 = known(p2.hyp);
    }
    return { type: 'pythag', inputs };
  }
  return null;
}

// ─── Isosceles ───────────────────────────────────────────────────────

function isoscelesRoute({ r, fig, asked }: Ctx): Guess | null {
  const equi = /equilateral|equiangular/i.test(r.problem) || fig.shapes.some((s) => /equilateral/i.test(s.type));
  if (!fig.equalSides.length && !fig.equalAngles.length && !equi) return null;
  const marks = [...fig.equalSides.flat().join(''), ...fig.equalAngles.flat()];
  const t = [...triangleShapes(fig), ...trianglesIn(fig)].find((x) => marks.every((c) => x.includes(c))) ?? (new Set(marks).size === 3 ? [...new Set(marks)].sort().join('') : '');
  if (t.length !== 3) return null;
  const v = [...t];
  let marked: 'angles' | 'sides' | 'all' = 'angles';
  let same = '';
  const sideIdx = fig.equalSides.map((g) => [...new Set(g.map((s) => acrossFrom(t, s)).filter((i) => i >= 0))]);
  const angIdx = fig.equalAngles.map((g) => [...new Set(g.map((c) => t.indexOf(c)).filter((i) => i >= 0))]);
  if (equi || sideIdx.some((g) => g.length === 3) || new Set(sideIdx.filter((g) => g.length >= 2).flat()).size === 3 || angIdx.some((g) => g.length === 3)) marked = 'all';
  else {
    const a = angIdx.find((g) => g.length === 2);
    const s = sideIdx.find((g) => g.length === 2);
    if (a) same = pairText(v, 'angles', [Math.min(...a), Math.max(...a)] as [number, number]);
    else if (s) {
      marked = 'sides';
      same = pairText(v, 'sides', [Math.min(...s), Math.max(...s)] as [number, number]);
    } else return null;
  }
  const inputs: Record<string, string> = { marked, tri: t, same, find: '' };
  for (let i = 0; i < 3; i++) {
    inputs[`ang${i + 1}`] = cornerAngle(fig, t, i);
    inputs[`side${i + 1}`] = valueOf(fig, sideOf(t, i));
  }
  const what = r.find.what;
  inputs.find = what === 'angle' ? corner(asked) : what === 'side' || what === 'value' ? asked : what === 'perimeter' ? 'perimeter' : '';
  return { type: 'isosceles', inputs };
}

// ─── A triangle's angles ────────────────────────────────────────────

function triangleAnglesRoute({ fig }: Ctx): Guess | null {
  const all = trianglesIn(fig);
  const ext = fig.exteriors[0];
  const t =
    (ext && [...triangleShapes(fig), ...all].find((x) => x.includes(ext.at) && (!ext.of || [...ext.of].every((c) => x.includes(c))))) ||
    triangleShapes(fig)[0] ||
    (all.length === 1 ? all[0] : '') ||
    (() => {
      const corners = [...new Set(fig.angles.map((a) => a.at))];
      return corners.length === 3 && !fig.segs.size ? corners.join('') : '';
    })();
  if (!t) return null;
  const at = (i: number) => {
    const [p, x, y] = [t[i], t[(i + 1) % 3], t[(i + 2) % 3]];
    if (isRight(fig, p, x, y)) return '90';
    // With no sides drawn, a corner's angle is just its letter's.
    return angleAt(fig, p, x, y) || (fig.segs.size ? '' : (fig.angles.find((a) => a.name === p)?.value ?? ''));
  };
  const vals = [0, 1, 2].map(at);
  if (ext && t.includes(ext.at)) {
    const i = t.indexOf(ext.at);
    const order = [(i + 2) % 3, i, (i + 1) % 3];
    return { type: 'triangleAngles', inputs: { mode: 'exterior', tri: order.map((k) => t[k]).join(''), ang1: vals[order[0]], ang2: vals[order[1]], ang3: vals[order[2]], ext: ext.value } };
  }
  if (vals.filter(Boolean).length < 2 && !vals.some((x) => /[a-z]/.test(x))) return null;
  return { type: 'triangleAngles', inputs: { mode: 'sum', tri: t, ang1: vals[0], ang2: vals[1], ang3: vals[2], ext: '' } };
}

// ─── Area, perimeter and circumference ──────────────────────────────

function areaRoute({ r, fig, asked, unknown }: Ctx): Guess | null {
  if (!['area', 'perimeter', 'circumference'].includes(r.find.what)) return null;
  const v = (s: Seg) => (s === unknown ? '' : num(valueOf(fig, s)));
  const base = { unit: r.unit };
  const circle = fig.shapes.find((s) => s.type === 'circle');
  const shape = fig.shapes.find((s) => s.type !== 'circle' && asked && [...asked].every((c) => s.name.includes(c))) ?? fig.shapes.find((s) => s.type !== 'circle') ?? null;
  if ((circle && !shape) || (!shape && (fig.radius || fig.diameter)) || r.find.what === 'circumference')
    return { type: 'area', inputs: { ...base, shape: 'circle', r: num(fig.radius), d: num(fig.diameter) } };
  if (!shape) return null;
  const n = shape.name;
  const height = fig.heights.find((h) => !h.base || [...h.base].every((c) => n.includes(c))) ?? fig.heights[0];
  const h = height ? num(height.value) : '';
  if (n.length === 3) {
    const right = rightTriangles(fig).find((t) => [...t].every((c) => n.includes(c)));
    if (right && !h) {
      const { legs, hyp } = partsOf(right);
      return { type: 'area', inputs: { ...base, shape: 'triangle', b: v(legs[0]), h: v(legs[1]), s1: v(legs[1]), s2: v(hyp) } };
    }
    const b = height?.base || sideOf(n, 0);
    const rest = [0, 1, 2].map((i) => sideOf(n, i)).filter((s) => s !== b);
    return { type: 'area', inputs: { ...base, shape: 'triangle', b: v(b), h, s1: v(rest[0]), s2: v(rest[1]) } };
  }
  if (n.length !== 4) return null;
  const sides = [0, 1, 2, 3].map((i) => seg(n[i], n[(i + 1) % 4]));
  if (shape.type === 'square') return { type: 'area', inputs: { ...base, shape: 'square', s: sides.map(v).find(Boolean) ?? '' } };
  if (shape.type === 'rectangle') return { type: 'area', inputs: { ...base, shape: 'rectangle', l: v(sides[0]) || v(sides[2]), w: v(sides[1]) || v(sides[3]) } };
  if (shape.type === 'parallelogram') {
    const bi = height?.base ? sides.indexOf(height.base) : -1;
    const b = bi >= 0 ? sides[bi] : sides[0];
    const i = sides.indexOf(b);
    return { type: 'area', inputs: { ...base, shape: 'parallelogram', b: v(b) || v(sides[(i + 2) % 4]), h, s1: v(sides[(i + 1) % 4]) || v(sides[(i + 3) % 4]) } };
  }
  // A trapezoid: the parallel sides are the bases (AB ∥ DC unless the figure says otherwise).
  const par = fig.parallels.find(([a, b]) => sides.includes(a) && sides.includes(b));
  const [b1, b2] = par ?? [sides[0], sides[2]];
  const legs = sides.filter((s) => s !== b1 && s !== b2);
  return { type: 'area', inputs: { ...base, shape: 'trapezoid', b1: v(b1), b2: v(b2), h, s1: v(legs[0]), s2: v(legs[1]) } };
}

// ─── Putting it together ────────────────────────────────────────────

/** The figure routes, in order: the first that recognizes the figure wins. */
const FIGURE_ROUTES = [centroidRoute, midsegmentRoute, areaRoute, rightRoute, isoscelesRoute, triangleAnglesRoute];

function figureRoute(c: Ctx, preferred: WindowType | undefined): Guess | null {
  const found: (Guess & { answer: string | null })[] = [];
  for (const route of FIGURE_ROUTES) {
    const g = route(c);
    if (!g) continue;
    const solved = solveShape(g.type, checkGuess(g.type, g.inputs)?.inputs ?? g.inputs);
    found.push({ ...g, answer: solved?.ok ? solved.answer : null });
  }
  // The first route whose tool can solve what was read; if none can, the first route (the tool will say what's missing).
  const first = found.find((g) => g.answer !== null) ?? found[0];
  if (!first) return null;
  // A tie (the tool the student opened solves it to the same numbers) goes to that tool.
  const mine = preferred && preferred !== first.type && first.answer ? found.find((g) => g.type === preferred && g.answer && answerNumbers(g.answer) === answerNumbers(first.answer!)) : undefined;
  const pick = mine ?? first;
  return { type: pick.type, inputs: pick.inputs };
}

/**
 * The tool and inputs for a reading, from the window the student opened it
 * from (`kind`), or null when nothing fits.
 */
export function routeReading(reading: Reading, kind?: RecognitionKind): Route | null {
  if (reading.notMath) return null;
  const fig = buildFigure(reading.facts);
  const doubts = reading.facts.length ? checkFigure(reading, fig) : [];
  const text = describe(reading);
  const preferred = kind ? RECOGNIZABLE_BY_KIND[kind]?.type : undefined;
  const c = context(reading, fig);

  let from: Route['from'] = 'figure';
  let checked = null as ReturnType<typeof checkGuess>;
  // A shape problem: the model named no tool, or the figure says what's asked.
  const shape = reading.facts.length && (!reading.tool || reading.find.what) ? figureRoute(c, preferred) : null;
  if (shape) checked = checkGuess(shape.type, shape.inputs);
  if (!checked) {
    from = 'tool';
    const g = guessFromFields(reading.tool, reading.fields);
    checked = g && checkGuess(g.type, g.inputs, text);
  }
  if (!checked) {
    from = 'text';
    const d = detectProblem(text);
    // The typed-problem router leaves a tool's usual choices out (pythag's mode): start from the tool's own blanks.
    checked = d && checkGuess(d.type, { ...blankInputs(d.type), ...d.inputs });
  }
  if (!checked) return null;

  const solved = solveShape(checked.type, checked.inputs);
  if (solved && !solved.ok) doubts.push(solved.message);
  const sure = !doubts.length && !checked.emptied.length && !reading.unsure.length;
  return { type: checked.type, inputs: checked.inputs, from, doubts, emptied: checked.emptied, setup: reading.setup, sure };
}
