import { solvePattern } from './sequencePatterns';
import { scienceShort } from '../kits/detectScience';
import { moreMath } from '../kits/detectMore';
import { mathShort } from '../kits/detectMath';
import { parseLinearEquation } from './linear';
import { parseDecayType, parseNuclide } from '../science/decay';
import { readElectronProblem } from '../science/electrons';
import { degree, parsePoly } from './poly';
import { parseNumberList } from './surd';
import { solveSequence } from './sequences';
import { readLinearEq } from './linearEq';
import type { KitType } from '../kits/meta';
import { detectKit } from '../kits/detect';
import { detectEveryday } from '../kits/detectEveryday';
import { tidy } from '../kits/detectTidy';
import { canSimplify } from '../kits/math/like';
import { shortTool } from '../kits/detectShort';
import { gravityIn } from '../kits/units';
import { knowsArea } from '../kits/shapesBack';
import { detectStory } from '../kits/detectStory';

export type ProblemType =
  | 'nuclearDecay'
  | 'electronConfig'
  | 'bonding'
  | 'standardToSlope'
  | 'slopeFromPoints'
  | 'pointSlope'
  | 'systems'
  | 'quadratic'
  | 'factoring'
  | 'pythag'
  | 'area'
  | 'trig'
  | 'midsegment'
  | 'isosceles'
  | 'linearEq'
  | 'triangleAngles'
  | 'centroid'
  | 'stats'
  | 'sequences'
  | 'kinematics'
  | 'forces'
  | 'energy'
  | 'momentum'
  | 'circular'
  | 'rotation'
  | 'oscillations'
  | 'fluids'
  | KitType;

export interface DetectedProblem {
  type: ProblemType;
  inputs: Record<string, string>;
}

const NUM = /-?\d*\.?\d+(?:\/\d+)?/g;
const nums = (s: string) => s.replace(/[−–]/g, '-').match(NUM) ?? [];

/** Pulls four numbers out of text such as "(2, 3) and (4, 7)" or "slope through 1,2 3,-4". */
export function extractPoints(text: string): { x1: string; y1: string; x2: string; y2: string } | null {
  const n = nums(text);
  if (n.length !== 4) return null;
  return { x1: n[0], y1: n[1], x2: n[2], y2: n[3] };
}

/** The first number after a label like "radius", "base =", "hypotenuse of". */
function after(text: string, label: RegExp): string {
  const m = new RegExp(`${label.source}\\w*\\s*(?:is|of|=|:)?\\s*(-?\\d*\\.?\\d+(?:/\\d+)?)`, 'i').exec(text.replace(/[−–]/g, '-'));
  return m?.[1] ?? '';
}

/** Two equations side by side: "2x + 3y = 12, x − y = 1" or "y = 2x and y = −x + 3". */
function splitSystem(raw: string): [string, string] | null {
  // "… where do they cross?" is what a system is for.
  const t = raw.replace(/[,.;]?\s*(?:where|when|at what point|find (?:where|the point)|do|what is the point where)\b[^=]*\b(?:cross|meet|intersect\w*|equal)\b[^=]*$/i, '').replace(/^\s*(?:where|at what point)\s+(?:do|does|will)\s+(?:the\s+)?(?:lines?\s+|graphs?\s+(?:of\s+)?)?(?=.*=)|\s+(?:cross|meet|intersect)\s*$/gi, '');
  const parts = t.replace(/^\s*(?:please\s+)?(?:solve|find)?\s*(?:the\s+|this\s+)?(?:system|simultaneous equations?)?\s*(?:of\s+(?:linear\s+)?equations?)?\s*(?:for\s+x\s+and\s+y)?\s*:?\s+(?=\S.*=)/i, '').replace(/[?.]\s*$/, '').split(/\s*(?:[;\n]|,(?![^(]*\))|\band\b)\s*/i).map((p) => p.trim()).filter(Boolean);
  if (parts.length !== 2 || !parts.every((p) => p.includes('='))) return null;
  if (!parts.every((p) => parseLinearEquation(p).ok)) return null;
  return [parts[0], parts[1]];
}

function detectArea(t: string): Record<string, string> | null {
  const s = t.toLowerCase();
  const shape = /circle|radius|diameter/.test(s)
    ? 'circle'
    : /trapez/.test(s)
      ? 'trapezoid'
      : /parallelogram/.test(s)
        ? 'parallelogram'
        : /triangle/.test(s)
          ? 'triangle'
          : /square/.test(s) && !/rectangle/.test(s)
            ? 'square'
            : /rectangle|length|width|\d\s*(by|x|×)\s*\d/.test(s)
              ? 'rectangle'
              : null;
  if (!shape) return null;
  const unit = /\b(mm|cm|km|in|ft|yd|mi|m)\b|\b(?:inch|feet|foot|meter|metre|yard|mile)/.exec(s)?.[0] ?? '';
  const unitMap: Record<string, string> = { inch: 'in', feet: 'ft', foot: 'ft', meter: 'm', metre: 'm', yard: 'yd', mile: 'mi' };
  const out: Record<string, string> = { shape, unit: unitMap[unit] ?? unit };
  const n = nums(t);
  // More lengths than a circle has, or three sides to add up: something else's question.
  if (shape === 'circle' && n.length > 1 && !/area|circumference|perimeter/.test(s)) return null;
  if (shape === 'triangle' && /perimeter/.test(s) && n.length === 3 && !/height|area/.test(s)) return null;
  if (shape === 'circle') {
    out.r = after(t, /radius/);
    out.d = out.r ? '' : after(t, /diameter/) || '';
    if (!out.r && !out.d && n[0]) out.r = n[0];
  } else if (shape === 'square') out.s = after(t, /side/) || n[0] || '';
  else if (shape === 'rectangle') {
    out.l = after(t, /length/) || n[0] || '';
    out.w = after(t, /width/) || n[1] || '';
  } else if (shape === 'triangle' || shape === 'parallelogram') {
    out.b = after(t, /base/) || n[0] || '';
    out.h = after(t, /height/) || n[1] || '';
  } else {
    out.b1 = n[0] ?? '';
    out.b2 = n[1] ?? '';
    out.h = after(t, /height/) || n[2] || '';
  }
  return out;
}

function detectTrig(t: string): Record<string, string> | null {
  const s = t.toLowerCase();
  if (!/\b(sin|cos|tan|soh|cah|toa|trig)\b|°|degree|angle|opposite|adjacent/.test(s)) return null;
  const angle = /(\d+(?:\.\d+)?)\s*(°|deg)/.exec(s)?.[1] ?? after(s, /angle/);
  const out = { angle, opp: after(s, /opp/), adj: after(s, /adj/), hyp: after(s, /hyp/) };
  return Object.values(out).filter(Boolean).length >= 2 ? out : null;
}

const N_ = String.raw`(-?\d*\.?\d+(?:\/\d+)?)`;
const isNum = (v: string) => new RegExp(`^${N_}$`).test(v);

/**
 * Right triangles by their sides. The hypotenuse can be named ("hypotenuse 15",
 * "the other side (hypotenuse?) = 15") or placed: the side opposite (across
 * from) the right angle. A figure read as "right angle between 9 and x" makes
 * those two the legs, so any other length is the hypotenuse.
 */
function detectPythag(t: string): Record<string, string> | null {
  const s = t.toLowerCase().replace(/[−–]/g, '-');
  // "Area of a right triangle with legs 6 and 8" is the area tool's.
  if (!/pythag|hypotenuse|\blegs?\b|right triangle|right angle/.test(s) || /\b(area|perimeter)\b/.test(s)) return null;
  const named = new RegExp(String.raw`hyp\w*\??\)?\s*(?:is|of|=|:)?\s*${N_}`).exec(s);
  const across =
    new RegExp(String.raw`${N_}\s+(?:is\s+)?(?:on\s+)?(?:the\s+)?(?:side\s+)?(?:opposite|across\s+from)\s+the\s+right\s+angle`).exec(s) ??
    new RegExp(String.raw`(?:opposite|across\s+from)\s+the\s+right\s+angle\s*(?:is|=|:)?\s*${N_}`).exec(s);
  const between = /right\s+angle\s+between\s+(\S+)\s+and\s+([^\s.,;]+)/.exec(s);
  const legs = between ? [between[1], between[2]].filter(isNum) : [];
  let c = named?.[1] ?? across?.[1] ?? '';
  const all = nums(s);
  // Every length except the hypotenuse (once) is a leg candidate.
  const rest = [...all];
  if (c && rest.includes(c)) rest.splice(rest.indexOf(c), 1);
  if (!c && legs.length) {
    // The legs meet at the right angle; a length that isn't one of them is across from it.
    const others = [...all];
    for (const l of legs) if (others.includes(l)) others.splice(others.indexOf(l), 1);
    if (others.length === 1) {
      c = others[0];
      rest.splice(0, rest.length, ...legs);
    }
  }
  const a = after(s, /\ba\s*=/) || rest[0] || '';
  const b = after(s, /\bb\s*=/) || (c ? '' : rest[1] ?? '');
  if ([a, b, c].filter(Boolean).length < 2) return null;
  const form = /nearest\s+tenth/.test(s) ? 'tenth' : /radical|exact/.test(s) ? 'radical' : '';
  return { a, b, c, ...(form ? { form } : {}) };
}

/**
 * Right triangles named by their corners: "In triangle EFD, right angle at F,
 * EF = 12, ∠E = 42°. Find DF." The corners say which side is which: the side
 * joining the right angle to the angle in question is adjacent, the other side
 * touching the right angle is opposite, and the side away from it is the
 * hypotenuse. With no angle given or asked for, it's sides only (Pythagoras).
 */
function detectLabeledRightTriangle(t: string): DetectedProblem | null {
  const s = t.replace(/[−–]/g, '-').replace(/º/g, '°');
  if (/\b(area|perimeter)\b/i.test(s)) return null;
  // ∠F, angle F, m∠F; a three-letter name like ∠DEF means the middle corner.
  const ANGLE = String.raw`(?:m\s*)?(?:∠|[Aa]ngle\s+)\s*([A-Z]{3}|[A-Z])\b`;
  const vertex = (name: string) => (name.length === 3 ? name[1] : name);
  const right =
    /[Rr]ight\s+angle\s+(?:(?:at|is)\s+)?(?:∠\s*|[Aa]ngle\s+)?([A-Z])\b/.exec(s)?.[1] ??
    /(?:∠\s*)?\b([A-Z])\s+is\s+(?:a\s+)?right\s+angle/.exec(s)?.[1] ??
    [...s.matchAll(new RegExp(`${ANGLE}\\s*(?:=|is)\\s*90\\b`, 'g'))].map((m) => vertex(m[1]))[0];
  if (!right) return null;

  const sides = [...s.matchAll(/\b([A-Z])([A-Z])\s*(?:=|is)\s*(\d*\.?\d+(?:\/\d+)?)/g)].map((m) => ({ ends: [m[1], m[2]], value: m[3] }));
  if (!sides.length) return null;
  const given = [...s.matchAll(new RegExp(`${ANGLE}\\s*(?:=|is|measures)\\s*(\\d+(?:\\.\\d+)?)\\s*°?`, 'g'))]
    .map((m) => ({ at: vertex(m[1]), value: m[2] }))
    .find((a) => a.at !== right && a.value !== '90');
  const asked = new RegExp(String.raw`(?:[Ff]ind|[Ww]hat\s+is|[Cc]alculate|[Dd]etermine)\s+(?:the\s+)?(?:(?:measure|size)\s+of\s+)?${ANGLE}`).exec(s)?.[1];
  const angleAt = given?.at ?? (asked && vertex(asked) !== right ? vertex(asked) : undefined);

  if (angleAt) {
    const out: Record<string, string> = { angle: given?.value ?? '', opp: '', adj: '', hyp: '' };
    for (const side of sides) out[!side.ends.includes(right) ? 'hyp' : side.ends.includes(angleAt) ? 'adj' : 'opp'] = side.value;
    return Object.values(out).filter(Boolean).length >= 2 ? { type: 'trig', inputs: out } : null;
  }
  const legs = sides.filter((x) => x.ends.includes(right));
  const out = { a: legs[0]?.value ?? '', b: legs[1]?.value ?? '', c: sides.find((x) => !x.ends.includes(right))?.value ?? '' };
  return Object.values(out).filter(Boolean).length >= 2 ? { type: 'pythag', inputs: out } : null;
}

// A length as typed: 18, 4.5, 2x + 3, x - 7 (one lowercase letter for the unknown).
const LIN_TERM = String.raw`(?:\d*\.?\d+(?:\/\d+)?[a-z](?![a-z])|\d*\.?\d+(?:\/\d+)?|[a-z](?![a-z]))`;
const LIN = String.raw`-?\s*${LIN_TERM}(?:\s*[-+]\s*${LIN_TERM})*`;
const FIND = String.raw`(?:[Ff]ind|[Ww]hat\s+is|[Cc]alculate|[Dd]etermine|[Gg]ive)\s+(?:the\s+)?`;

/**
 * Triangles with their side midpoints joined: "D and E are the midpoints of AB
 * and AC, BC = 18. Find DE." or "U, V and W are the midpoints of RS, ST and RT,
 * m∠T = 98°, m∠S = 41°. Find m∠RWU." The letters say where everything is, so
 * the values land in the tool's fields by name: corner angles, sides and
 * midsegments, indexed by the corner across from them.
 */
function detectMidsegment(t: string): Record<string, string> | null {
  const s = t.replace(/[−–]/g, '-').replace(/º/g, '°');
  // The midpoint of (2, 3) and (4, 7) is coordinates, not a triangle.
  if (/\(\s*-?\d/.test(s)) return null;
  const keyword = /[Mm]id-?segment|[Mm]idpoints?|[Mm]edial/.test(s);

  // The figure on its own, read off a photo with no question: "W is on RT, U is on RS, V is on ST".
  const onSides: { mid: string; side: string }[] = [];
  for (const m of s.matchAll(/\b([A-Z])\s+(?:is\s+|lies\s+)?on\s+(?:side\s+|segment\s+)?([A-Z]{2})\b/g)) onSides.push({ mid: m[1], side: m[2] });
  for (const m of s.matchAll(/\b((?:[A-Z]\s*,\s*)*[A-Z])\s*,?\s*and\s+([A-Z])\s+(?:are|lie)\s+on\s+(?:(?:the\s+)?sides\s+)?((?:[A-Z]{2}\s*,\s*)*[A-Z]{2})\s*,?\s*and\s+([A-Z]{2})\b/g)) {
    const ms = [...m[1].split(/\s*,\s*/), m[2]];
    const ss = [...m[3].split(/\s*,\s*/), m[4]];
    if (ms.length === ss.length) ms.forEach((mid, i) => onSides.push({ mid, side: ss[i] }));
  }
  // That figure is the midsegment one: a point on each of three different sides.
  const figure = new Set(onSides.map((p) => [...p.side].sort().join(''))).size === 3 && new Set(onSides.map((p) => p.mid)).size === 3;
  if (!keyword && !figure) return null;

  // Which midpoint is on which side.
  const pairs: { mid: string; side: string }[] = [];
  const list = (x: string) => x.split(/\s*,\s*/).map((p) => p.trim()).filter(Boolean);
  const zip = (mids: string[], sides: string[]) => {
    if (mids.length === sides.length) mids.forEach((mid, i) => pairs.push({ mid, side: sides[i] }));
  };
  for (const m of s.matchAll(/\b((?:[A-Z]\s*,\s*)*[A-Z])\s*,?\s*and\s+([A-Z])\s+are\s+(?:the\s+)?midpoints\s+of\s+(?:(?:the\s+)?sides\s+)?((?:[A-Z]{2}\s*,\s*)*[A-Z]{2})\s*,?\s*and\s+([A-Z]{2})\b/g))
    zip([...list(m[1]), m[2]], [...list(m[3]), m[4]]);
  for (const m of s.matchAll(/midpoints\s+of\s+(?:(?:the\s+)?sides\s+)?((?:[A-Z]{2}\s*,\s*)*[A-Z]{2})\s*,?\s*and\s+([A-Z]{2})\s+are\s+((?:[A-Z]\s*,\s*)*[A-Z])\s*,?\s*and\s+([A-Z])\b/g))
    zip([...list(m[3]), m[4]], [...list(m[1]), m[2]]);
  for (const m of s.matchAll(/\b([A-Z])\s+is\s+(?:the\s+)?midpoint\s+of\s+(?:side\s+|segment\s+)?([A-Z]{2})\b/g)) pairs.push({ mid: m[1], side: m[2] });
  for (const m of s.matchAll(/midpoint\s+of\s+(?:side\s+|segment\s+)?([A-Z]{2})\s+is\s+([A-Z])\b/g)) pairs.push({ mid: m[2], side: m[1] });
  // "… and U of RS": the rest of a list that started with "W is the midpoint of RT".
  if (pairs.length) for (const m of s.matchAll(/,\s*(?:and\s+)?([A-Z])\s+(?:of|on)\s+([A-Z]{2})\b/g)) pairs.push({ mid: m[1], side: m[2] });
  if (!pairs.length && figure) pairs.push(...onSides);

  // The big triangle: the one whose sides have the midpoints.
  const named = [...s.matchAll(/(?:[Tt]riangle\s+|△\s*|Δ\s*)([A-Z]{3})\b/g)].map((m) => m[1]);
  const big = /[Mm]id(?:points?|segments?)\s+of\s+(?:the\s+)?(?:sides?\s+of\s+)?(?:triangle\s+|△\s*|Δ\s*)([A-Z]{3})\b/.exec(s)?.[1];
  const midLetters = new Set(pairs.map((p) => p.mid));
  const sideLetters = [...new Set(pairs.flatMap((p) => [...p.side]))];
  let tri =
    big ??
    named.find((nm) => sideLetters.every((c) => nm.includes(c)) && ![...nm].some((c) => midLetters.has(c))) ??
    (sideLetters.length === 3 ? sideLetters.join('') : '');
  if (!tri) {
    const segLetters = [...new Set([...s.matchAll(/\b([A-Z]{2})\s*(?:=|is)\s*\d/g)].flatMap((m) => [...m[1]]).filter((c) => !midLetters.has(c)))];
    tri = sideLetters.length && segLetters.length ? [...new Set([...sideLetters, ...segLetters])].join('') : '';
    if (tri.length !== 3) tri = '';
  }

  const out: Record<string, string> = { mode: 'angles', tri, mid1: '', mid2: '', mid3: '', ang1: '', ang2: '', ang3: '', side1: '', side2: '', side3: '', seg1: '', seg2: '', seg3: '', find: '' };
  /** The corner across from a side, by its two letters: −1 if it isn't a side. */
  const across = (side: string) => (tri && side.length === 2 && [...side].every((c) => tri.includes(c)) && side[0] !== side[1] ? [...tri].findIndex((c) => !side.includes(c)) : -1);
  const midIndex: Record<string, number> = {};
  for (const p of pairs) {
    const i = across(p.side);
    if (i >= 0 && !tri.includes(p.mid)) {
      out[`mid${i + 1}`] = p.mid;
      midIndex[p.mid] = i;
    }
  }

  let gotAngle = false;
  // Corner angles: 41, 41°, or an expression like 2x + 5.
  for (const m of s.matchAll(new RegExp(String.raw`(?:m\s*)?(?:∠\s*|\b[Aa]ngle\s+)([A-Z]{1,3})\s*(?:=|is|measures)\s*(${LIN})`, 'g'))) {
    const name = m[1];
    const corner = name.length === 1 ? name : name.length === 3 && [...name].every((c) => tri.includes(c)) ? name[1] : '';
    const i = corner && tri ? tri.indexOf(corner) : -1;
    if (i >= 0) {
      out[`ang${i + 1}`] = m[2].trim().replace(/\s+/g, ' ');
      gotAngle = true;
    }
  }
  let gotLength = false;
  for (const m of s.matchAll(new RegExp(String.raw`\b([A-Z]{2})\s*(?:=|is)\s*(${LIN})`, 'g'))) {
    const [a, b] = m[1];
    const value = m[2].trim().replace(/\s+/g, ' ');
    const i = across(m[1]);
    if (i >= 0) out[`side${i + 1}`] = value;
    else if (a in midIndex && b in midIndex && a !== b) out[`seg${3 - midIndex[a] - midIndex[b] + 1}`] = value;
    else continue;
    gotLength = true;
  }

  const angle = new RegExp(String.raw`${FIND}(?:measure\s+of\s+)?(?:m\s*)?(?:∠\s*|angle\s+)([A-Z]{1,3})\b`).exec(s)?.[1];
  const perimeter = /perimeter\s+of\s+(?:triangle\s+|△\s*|Δ\s*)?([A-Z]{3})\b/.exec(s)?.[1];
  const variable = /(?:[Ff]ind|[Ss]olve\s+for|value\s+of)\s+(?:the\s+value\s+of\s+)?([a-z])\b(?!\s*[a-z])/.exec(s)?.[1];
  const segment = new RegExp(String.raw`${FIND}(?:length\s+of\s+)?(?:segment\s+)?([A-Z]{2})\b`).exec(s)?.[1];
  if (angle) out.find = angle;
  else if (perimeter) out.find = `perimeter ${perimeter}`;
  else if (variable) out.find = variable;
  else if (segment) out.find = segment;
  // Angles only (even when it asks for x, from the angles) is the angles side; any length makes it lengths.
  out.mode = angle || (gotAngle && !gotLength) || (!gotLength && !perimeter && !variable && !segment && gotAngle) ? 'angles' : 'lengths';
  const useful = out.mode === 'angles' ? gotAngle || !!angle : gotLength;
  return useful && (tri || pairs.length) ? out : null;
}

/**
 * Isosceles and equilateral triangles: matching marks read off a figure
 * ("∠M ≅ ∠O", "MN ≅ NO", "AB = AC"), or the words isosceles or equilateral.
 * The letters say which sides and angles match, so values land by name:
 * angle i at corner i, side i across from it. With no letters at all ("the
 * vertex angle of an isosceles triangle is 40°"), the legs meet at A.
 */
/**
 * Centroids: "Find the centroid of the triangle with vertices A(1, 2), B(5, 4)
 * and C(3, 9)", "The centroid of triangle ABC is G(3, 5)… find C", or lengths
 * along a median: "G is the centroid of triangle ABC. AG = 3x + 2 and
 * GD = x + 4. Find x." Only when the word centroid is there.
 */
function detectCentroid(t: string): Record<string, string> | null {
  const s = t.replace(/[−–]/g, '-');
  if (!/centroid/i.test(s)) return null;
  const triRaw = /(?:triangle|△|Δ)\s*([A-Z]{3})\b/.exec(s)?.[1] ?? '';
  const cen = (/\b(?:point\s+)?([A-Z])\s+is\s+the\s+centroid/.exec(s) ?? /centroid(?:\s+of\s+(?:triangle|△|Δ)\s*[A-Z]{3})?\s+(?:is\s+)?(?:at\s+)?(?:point\s+)?([A-Z])(?![A-Za-z])/.exec(s))?.[1] ?? '';
  const NUMBER = String.raw`-?\d*\.?\d+(?:\/\d+)?`;

  // ── Points on a grid ──
  const found = [...s.matchAll(new RegExp(String.raw`(?:\b([A-Z])\s*(?:is\s+(?:at\s+)?|at\s+|=\s*)?)?\(\s*(${NUMBER})\s*,\s*(${NUMBER})\s*\)`, 'g'))].map((m) => ({
    letter: m[1] ?? '',
    x: m[2],
    y: m[3],
    // An unlettered point straight after "centroid … is/at" is the centroid.
    isG: m[1] ? m[1] === cen : /centroid[^()]*$/i.test(s.slice(Math.max(0, m.index! - 40), m.index!)),
  }));
  if (found.length >= 3) {
    const g = found.find((p) => p.isG);
    const corners = found.filter((p) => !p.isG).slice(0, 3);
    if (!g && corners.length < 3) return null;
    const out: Record<string, string> = { mode: 'coords', tri: '', cen: g?.letter || cen, mid: '', p1x: '', p1y: '', p2x: '', p2y: '', p3x: '', p3y: '', gx: g?.x ?? '', gy: g?.y ?? '' };
    const letters = corners.map((c) => c.letter);
    let tri = triRaw;
    if (!tri && letters.every(Boolean)) {
      const want = /\b[Ff]ind\s+(?:the\s+)?(?:coordinates\s+of\s+)?(?:(?:vertex|point|corner)\s+)?([A-Z])\b/.exec(s)?.[1];
      const all = corners.length === 3 ? letters : want && !letters.includes(want) ? [...letters, want] : [];
      if (new Set(all).size === 3) tri = all.join('');
    }
    out.tri = tri;
    corners.forEach((c, k) => {
      const i = tri && c.letter && tri.includes(c.letter) ? tri.indexOf(c.letter) : k;
      out[`p${i + 1}x`] = c.x;
      out[`p${i + 1}y`] = c.y;
    });
    return out;
  }

  // ── Lengths along a median ──
  const END = String.raw`(?=\s*(?:,|;|\.\s|\.$|\?|$|\band\b|\b[Ff]ind\b|\bthen\b|\b[Ww]hat\b))`;
  const segs = [...s.matchAll(new RegExp(String.raw`\b([A-Z]{2})\s*=\s*([^,;?]+?)${END}`, 'g'))]
    .map((m) => ({ name: m[1], expr: angleExpr(m[2]) }))
    .filter((x): x is { name: string; expr: string } => !!x.expr);
  if (!segs.length) return null;
  const medianName = /\b([A-Z]{2})\s+is\s+(?:a|the)\s+median|\bmedian\s+([A-Z]{2})\b/.exec(s);
  const findM = /\b(?:[Ff]ind|[Ww]hat\s+is)\s+(?:the\s+)?(?:length\s+of\s+|value\s+of\s+)?([A-Z]{2}|[a-z])\b/.exec(s);
  const names = [...segs.map((x) => x.name), ...(findM && /^[A-Z]{2}$/.test(findM[1]) ? [findM[1]] : [])];
  const G = cen || 'G';
  // The corner: named by the median, or the letter written before the centroid ("AG"), or the one in the triangle.
  const med = medianName ? medianName[1] ?? medianName[2] : '';
  let V = med ? med[0] : '';
  if (!V) V = names.find((n) => n[1] === G)?.[0] ?? '';
  if (!V && triRaw) V = names.flatMap((n) => [...n]).find((c) => c !== G && triRaw.includes(c)) ?? '';
  if (!V) V = names.find((n) => !n.includes(G))?.[0] ?? '';
  if (!V) return null;
  const M = (med ? med[1] : '') || names.flatMap((n) => [...n]).find((c) => c !== G && c !== V) || '';
  const partOf = (n: string) => {
    const set = new Set(n);
    return set.has(V) && set.has(G) ? 'vg' : set.has(G) && set.has(M) ? 'gm' : set.has(V) && set.has(M) ? 'vm' : null;
  };
  const out: Record<string, string> = { mode: 'median', tri: '', cen: G, mid: M, vg: '', gm: '', vm: '', find: '' };
  for (const x of segs) {
    const p = partOf(x.name);
    if (p) out[p] = x.expr;
  }
  if (!out.vg && !out.gm && !out.vm) return null;
  if (findM) out.find = /^[A-Z]{2}$/.test(findM[1]) ? partOf(findM[1]) ?? '' : findM[1];
  // Corner letters starting at the median's corner.
  if (triRaw && triRaw.includes(V)) {
    const i = triRaw.indexOf(V);
    out.tri = triRaw.slice(i) + triRaw.slice(0, i);
  } else {
    const spare = [...'ABCDEFHJKLNQRSTUVWXYZ'].filter((c) => c !== V && c !== G && c !== M);
    out.tri = V + spare.slice(0, 2).join('');
  }
  return out;
}

/** An angle's value as written, if it is one: a number, or an expression in one letter ("2x + 10"). */
function angleExpr(raw: string): string | null {
  const t = raw.replace(/°|degrees?/gi, '').trim();
  if (!t || !/\d|^[a-z]$|\d?[a-z]/i.test(t)) return null;
  const p = parsePoly(t);
  return p.ok && !p.value.isEquation && degree(p.value.poly) <= 1 ? t : null;
}

/**
 * A triangle's angles: "The angles of a triangle measure x, 3x and 2x",
 * "In triangle ABC, m∠A = 50° and m∠B = 60°. Find m∠C.", "The exterior angle
 * at C is 115° and its remote interior angles are 40° and x." Marked or right
 * triangles belong to the isosceles, midsegment and right-triangle tools.
 */
function detectTriangleAngles(t: string): Record<string, string> | null {
  const s = t.replace(/[−–]/g, '-').replace(/º/g, '°');
  const low = s.toLowerCase();
  if (!/angle/.test(low) || !/triangle|△|exterior angle|angle sum/.test(low)) return null;
  if (/\b(area|perimeter|midpoints?|midsegments?|isosceles|equilateral|congruent|hypotenuse|legs?|sin|cos|tan)\b|≅|right angle|\b90\s*°/.test(low)) return null;
  const END = String.raw`(?=\s*(?:,|;|\.\s|\.$|\?|$|\band\b|\bfind\b))`;
  const tri = /(?:triangle|△|Δ)\s*([A-Z]{3})\b/.exec(s)?.[1] ?? '';
  const named = [...s.matchAll(new RegExp(String.raw`(?:m\s*)?(?:∠|\bangle\s+)([A-Z])\s*(?:=|is|measures)\s*([^,;]+?)\s*(?:°|degrees)?${END}`, 'g'))]
    .map((m) => ({ at: m[1], expr: angleExpr(m[2]) }))
    .filter((n): n is { at: string; expr: string } => !!n.expr);
  const extM = new RegExp(String.raw`exterior\s+angle(?:\s+at\s+([A-Z]))?\s*(?:=|is|measures|of)\s*([^,;]+?)\s*(?:°|degrees)?${END}`, 'i').exec(s);
  const ext = extM ? angleExpr(extM[2]) : null;
  const listM = /(?:remote\s+interior\s+)?angles?(?:\s+of\s+(?:a|the|this)\s+triangle)?\s*(?:are|measure|measures|:|=)\s+(.+?)(?:\.\s|\.$|\?|$|\bfind\b|\bwhat\b)/i.exec(s);
  const list = listM ? listM[1].split(/\s*,\s*(?:and\s+)?|\s+and\s+/).map(angleExpr).filter((e): e is string => !!e) : [];

  if (ext) {
    // The exterior angle sits at corner 2 of 3 (index 1); the other two corners are the remote ones.
    const at = extM![1];
    const letters = tri && at && tri.includes(at) ? [tri[(tri.indexOf(at) + 2) % 3], at, tri[(tri.indexOf(at) + 1) % 3]].join('') : '';
    const out: Record<string, string> = { mode: 'exterior', tri: letters, ang1: '', ang2: '', ang3: '', ext };
    if (letters && named.length) for (const n of named) out[`ang${letters.indexOf(n.at) + 1}`] = n.expr;
    else if (/remote/i.test(s) && list.length) [out.ang1, out.ang3] = [list[0] ?? '', list[1] ?? ''];
    else if (named.length) [out.ang1, out.ang3] = [named[0]?.expr ?? '', named[1]?.expr ?? ''];
    return [out.ang1, out.ang2, out.ang3].some(Boolean) ? out : null;
  }
  if (named.length >= 2) {
    const order = tri || [...new Set(named.map((n) => n.at))].join('');
    const letters = order.length === 3 ? order : order.length === 2 ? order + 'ABCPQRXYZ'.split('').find((c) => !order.includes(c)) : '';
    if (!letters) return null;
    const out: Record<string, string> = { mode: 'sum', tri: letters, ang1: '', ang2: '', ang3: '', ext: '' };
    for (const n of named) if (letters.includes(n.at)) out[`ang${letters.indexOf(n.at) + 1}`] = n.expr;
    return out;
  }
  if (list.length >= 2 && list.length <= 3) return { mode: 'sum', tri: '', ang1: list[0], ang2: list[1], ang3: list[2] ?? '', ext: '' };
  return null;
}

function detectIsosceles(t: string): Record<string, string> | null {
  const s = t.replace(/[−–]/g, '-').replace(/º/g, '°');
  const low = s.toLowerCase();
  // Coordinates, right triangles, areas, heights and midpoints belong to other tools.
  if (/\(\s*-?\d/.test(s) || /(?<!(?:lower|upper|bottom|top)\s)\bright\s+(?:triangle|angle)|hypotenuse|\barea\b|\bheight\b|altitude|midpoint|mid-?segment/.test(low)) return null;
  const iso = /isosceles/.test(low);
  const equi = /equilateral|equiangular/.test(low);
  const CONG = String.raw`\s*(?:≅|=|is\s+congruent\s+to)\s*`;
  const ANG = String.raw`(?:m\s*)?(?:∠\s*|\b[Aa]ngle\s+(?:at\s+)?(?:vertex\s+|corner\s+|point\s+)?)([A-Z]{1,3})\b`;
  // A note in brackets between a name and its value: "QO (right side) = 16".
  const NOTE = String.raw`(?:\s*\([^)]*\))?`;
  const angPairs = [...s.matchAll(new RegExp(`${ANG}${CONG}${ANG}`, 'g'))].map((m) => [m[1], m[2]]);
  const sideChains = [...s.matchAll(new RegExp(String.raw`(?<![∠A-Za-z])([A-Z]{2})${CONG}([A-Z]{2})\b(?:${CONG}([A-Z]{2})\b)?`, 'g'))].map((m) => [m[1], m[2], m[3]].filter(Boolean));
  // Marks put in words instead ("m∠M (at M) is marked", "∠M and ∠O have arcs", "MN and NO each have a tick mark"):
  // two angles marked, with no measure given, are the matching pair; so are two ticked sides (three: equilateral).
  const measured = new Set([...s.matchAll(new RegExp(String.raw`${ANG}${NOTE}\s*(?:=|measures)`, 'g'))].map((m) => m[1]));
  const markedAngles = new Set<string>();
  const tickedSides = new Set<string>();
  for (const sentence of s.split(/(?<=\.)\s+|;\s*/)) {
    if (/\b(?:marks?|marked|arcs?)\b/i.test(sentence)) {
      for (const m of sentence.matchAll(new RegExp(ANG, 'g'))) if (!measured.has(m[1])) markedAngles.add(m[1].length === 3 ? m[1][1] : m[1]);
      for (const m of sentence.matchAll(/\bat\s+(?:vertex\s+|corner\s+|point\s+)?([A-Z])\b((?:\s*(?:,|and)\s*(?:at\s+)?[A-Z]\b)*)/g))
        for (const c of [m[1], ...(m[2].match(/[A-Z]/g) ?? [])]) if (!measured.has(c)) markedAngles.add(c);
    }
    if (/\bticks?\b|\btick\s+marks?\b|\bhash\s+marks?\b/i.test(sentence)) for (const m of sentence.matchAll(/(?<![∠A-Za-z])([A-Z]{2})\b/g)) tickedSides.add(m[1]);
  }
  if (markedAngles.size === 2) angPairs.push([...markedAngles]);
  if (tickedSides.size === 2 || tickedSides.size === 3) sideChains.push([...tickedSides]);
  if (!iso && !equi && !angPairs.length && !sideChains.length) return null;

  // "is" takes a value, but not an article: "MN is a side" isn't MN = a.
  const IS = String.raw`(?:=|is(?!\s+(?:an?|the)\s+[a-z])|measures)`;
  const angVals = [...s.matchAll(new RegExp(String.raw`${ANG}${NOTE}\s*${IS}\s*(${LIN})`, 'g'))];
  const sideVals = [...s.matchAll(new RegExp(String.raw`(?<![∠A-Za-z])([A-Z]{2})\b${NOTE}\s*${IS}\s*(${LIN})`, 'g'))];
  // The triangle: named, or the letters its marks and values use (alphabetical: △MNO).
  const named = /(?:[Tt]riangle\s+|△\s*|Δ\s*)([A-Z](?:[\s,]*[A-Z]){2})\b/.exec(s)?.[1].replace(/[\s,]/g, '');
  const found = [...new Set([...angPairs.flat(), ...sideChains.flat(), ...angVals.map((m) => m[1]), ...sideVals.map((m) => m[1])].join(''))].sort();
  const tri = named && found.every((c) => named.includes(c)) ? named : found.length === 3 ? found.join('') : (named ?? '');
  if (!tri && found.length) return null;
  const T = tri || 'ABC';
  const corner = (name: string) => (name.length === 3 && [...name].every((c) => T.includes(c)) ? name[1] : name.length === 1 ? name : '');
  const sideIndex = (x: string) => (x.length === 2 && x[0] !== x[1] && [...x].every((c) => T.includes(c)) ? [...T].findIndex((c) => !x.includes(c)) : -1);
  const sideOf = (i: number) => (i === 0 ? T[1] + T[2] : i === 1 ? T[0] + T[2] : T[0] + T[1]);

  const out: Record<string, string> = { marked: 'angles', tri, same: '', ang1: '', ang2: '', ang3: '', side1: '', side2: '', side3: '', find: '' };
  let apex = -1;
  const chain3 = sideChains.find((ch) => ch.length === 3 && new Set(ch.map(sideIndex)).size === 3 && ch.every((x) => sideIndex(x) >= 0));
  const ap = angPairs.map(([a, b]) => [corner(a), corner(b)]).find(([a, b]) => a && b && a !== b);
  const sp = sideChains.find((ch) => ch.length === 2 && ch.every((x) => sideIndex(x) >= 0) && sideIndex(ch[0]) !== sideIndex(ch[1]));
  if (equi || chain3) out.marked = 'all';
  else if (ap) {
    out.same = `∠${ap[0]}, ∠${ap[1]}`;
    apex = 3 - T.indexOf(ap[0]) - T.indexOf(ap[1]);
  } else if (sp) {
    out.marked = 'sides';
    out.same = `${sp[0]}, ${sp[1]}`;
    apex = 3 - sideIndex(sp[0]) - sideIndex(sp[1]);
  } else if (iso) {
    // "vertex angle A", "base BC", or no letters at all: the legs meet at the first corner.
    const vtx = /vertex(?:\s+angle)?\s+(?:is\s+|at\s+)?(?:∠\s*)?([A-Z])\b/.exec(s)?.[1];
    const base = /\bbase\s+(?:is\s+)?([A-Z]{2})\b/.exec(s)?.[1];
    apex = vtx && T.includes(vtx) ? T.indexOf(vtx) : base && sideIndex(base) >= 0 ? sideIndex(base) : tri ? -1 : 0;
    if (apex >= 0) {
      const [q, r] = [0, 1, 2].filter((i) => i !== apex);
      out.marked = 'sides';
      out.same = `${sideOf(q)}, ${sideOf(r)}`;
    }
  } else return null;

  let got = false;
  for (const m of angVals) {
    const i = T.indexOf(corner(m[1]) || '-');
    if (i < 0) continue;
    out[`ang${i + 1}`] = m[2].trim().replace(/\s+/g, ' ');
    got = true;
  }
  for (const m of sideVals) {
    const i = sideIndex(m[1]);
    if (i < 0) continue;
    out[`side${i + 1}`] = m[2].trim().replace(/\s+/g, ' ');
    got = true;
  }
  const base = apex >= 0 ? [0, 1, 2].filter((i) => i !== apex) : [1, 2];
  if (!tri) {
    // No letters: words name the parts. Each value is the first one after its words, in the same sentence.
    const val = (words: string) => new RegExp(String.raw`${words}[^.]*?\b(?:is|are|=|measures?|of)\s+(${LIN})`, 'i').exec(s)?.[1]?.trim().replace(/\s+/g, ' ');
    const vertexAngle = val(String.raw`vertex\s+angle`);
    const baseAngle = val(String.raw`base\s+angles?`);
    const leg = val(String.raw`\blegs?`);
    const baseLen = new RegExp(String.raw`\bbase\s+(?:is|=|of|measures?)\s+(${LIN})`, 'i').exec(s)?.[1]?.trim();
    const a = apex >= 0 ? apex : 0;
    if (vertexAngle) out[`ang${a + 1}`] = vertexAngle;
    if (baseAngle) out[`ang${base[0] + 1}`] = baseAngle;
    if (leg) out[`side${base[1] + 1}`] = leg;
    if (baseLen) out[`side${a + 1}`] = baseLen;
    got = got || !!(vertexAngle || baseAngle || leg || baseLen);
  }

  const angle = new RegExp(String.raw`${FIND}(?:measure\s+of\s+)?(?:m\s*)?(?:∠\s*|angle\s+)([A-Z]{1,3})\b`).exec(s)?.[1];
  const variable = /(?:[Ff]ind|[Ss]olve\s+for|value\s+of)\s+(?:the\s+value\s+of\s+)?([a-z])\b(?!\s*[a-z])/.exec(s)?.[1];
  const segment = new RegExp(String.raw`${FIND}(?:(?:measure|length)\s+of\s+)?(?:segment\s+|side\s+)?([A-Z]{2})\b`).exec(s)?.[1];
  const part = /(?:find|what\s+is|calculate|determine)\s+(?:the\s+|a\s+|each\s+|one\s+)?(?:measure\s+of\s+(?:the\s+|a\s+|each\s+|one\s+)?)?(base\s+angle|vertex\s+angle|leg|base)\b/i.exec(s)?.[1]?.toLowerCase();
  if (angle && corner(angle)) out.find = angle;
  else if (variable) out.find = variable;
  else if (segment && sideIndex(segment) >= 0) out.find = segment;
  else if (/perimeter/.test(low)) out.find = 'perimeter';
  else if (part && apex >= 0) out.find = part === 'base angle' ? T[base[0]] : part === 'vertex angle' ? T[apex] : part === 'leg' ? sideOf(base[1]) : sideOf(apex);
  else if (part && out.marked === 'all') out.find = part.includes('angle') ? T[0] : sideOf(0);
  return got || (out.marked === 'all' && out.find) ? out : null;
}

function detectPointSlope(t: string): Record<string, string> | null {
  const s = t.toLowerCase().replace(/[−–]/g, '-');
  // "Point-slope", or the equation of a line through two points (just its slope is slopeFromPoints).
  const named = /point[\s-]*slope|\bequation\b|\bintercepts?\b/.test(s);
  const slope = /(?:slope|\bm)\s*(?:is|of|=|:)?\s*(-?\d*\.?\d+(?:\/\d+)?|undefined)/.exec(s);
  const pts = [...s.matchAll(/\(\s*(-?\d*\.?\d+(?:\/\d+)?)\s*,\s*(-?\d*\.?\d+(?:\/\d+)?)\s*\)/g)];
  if (slope && pts.length === 1) return { mode: 'slope', x1: pts[0][1], y1: pts[0][2], m: slope[1], x2: '', y2: '' };
  if (named && pts.length === 2) return { mode: 'points', x1: pts[0][1], y1: pts[0][2], m: '', x2: pts[1][1], y2: pts[1][2] };
  return null;
}

/**
 * Works out which tool a typed problem belongs to, so students can just type
 * it without choosing a tool first. Returns null when it's genuinely unclear.
 */
const SPEED_RE = /(-?\d*\.?\d+)\s*(m\/s|km\/h|mph|ft\/s)(?![\w^²])/g;
const LENGTH = '(\\d*\\.?\\d+)\\s*(m|cm|km|ft)(?![\\w/])';

/**
 * Motion word problems for the Kinematics tool: "dropped from 20 m", "launched
 * at 15 m/s at 30° from a 10 m cliff", "a boat goes 4 m/s across a 100 m wide
 * river with a 3 m/s current". Only these clear shapes; anything else is left
 * for the student to fill in.
 */
function detectKinematics(t: string): Record<string, string> | null {
  const s = t.toLowerCase().replace(/[−–]/g, '-').replace(/\bmeters?\b|\bmetres?\b/g, 'm').replace(/\bseconds?\b/g, 's').replace(/m\s*per\s*s\b/g, 'm/s');
  const speeds = [...s.matchAll(SPEED_RE)];
  const height = new RegExp(`(?:from|off|height of|top of|above)\\s+(?:a\\s+|the\\s+|an?\\s+)?(?:height of\\s+)?${LENGTH}`).exec(s);

  if (/\b(boat|swimmer|canoe|kayak|ferry)\b/.test(s) && /\b(river|current|stream)\b/.test(s) && speeds.length >= 2) {
    const width = new RegExp(`${LENGTH}\\s*(?:-\\s*)?wide|width of\\s+${LENGTH}`).exec(s);
    if (!width) return null;
    // The current's speed is the one in the same clause as "current" (or "flows"); the boat's is the other.
    const clause = (m: RegExpMatchArray) => {
      const start = Math.max(s.lastIndexOf('.', m.index! - 1), s.lastIndexOf(',', m.index! - 1), s.lastIndexOf(' and ', m.index! - 1), s.lastIndexOf(' while ', m.index! - 1));
      const ends = ['.', ',', ' and ', ' while '].map((x) => s.indexOf(x, m.index! + m[0].length)).filter((i) => i >= 0);
      return s.slice(start + 1, ends.length ? Math.min(...ends) : s.length);
    };
    const near = (m: RegExpMatchArray) => /current|stream|flows?/.test(clause(m));
    const c = speeds.find(near) ?? speeds[1];
    const b = speeds.find((m) => m !== c)!;
    return { mode: 'river', vb: b[1], vbU: b[2], vc: c[1], vcU: c[2], w: width[1] ?? width[3], wU: width[2] ?? width[4] };
  }

  const angle = /(-?\d*\.?\d+)\s*(?:°|degrees?\b|deg\b)/.exec(s);
  if (speeds.length && angle && /\b(launch|thrown|throws?|kick|fired|fires|shot|hit|projectile|cannon|ball|arrow)/.test(s)) {
    return { mode: 'projectile', v0: speeds[0][1], v0U: speeds[0][2], angle: angle[1], ...(height ? { y0: height[1], y0U: height[2] } : {}) };
  }
  if (speeds.length === 1 && height && (/\b(horizontally|level)\b/.test(s) || (/\b(?:rolls?|slides?|runs?|drives?|falls?)\s+off\b/.test(s) && /\b(?:table|desk|counter|cliff|ledge|roof|shelf|bench)\b/.test(s)))) {
    return { mode: 'projectile', v0: speeds[0][1], v0U: speeds[0][2], angle: '0', y0: height[1], y0U: height[2] };
  }

  // One thing falling, all the way: not two that meet, or a force that stops it.
  if (height && /\b(dropp|falls?\b|fell|released|let go)/.test(s) && !/\bmeet\b|\banother\b|\bsecond (?:ball|rock|stone|object)|\bforce\b|\bstops? in\b/.test(s)) {
    return { mode: 'fall', find: /how fast|speed|velocity/.test(s) && !/how long|time/.test(s) ? 'v' : 't', h: height[1], hU: height[2] };
  }
  return null;
}

export function detectProblem(text: string): DetectedProblem | null {
  text = tidy(text);
  const { text: rest, g, two } = gravityIn(text);
  if (!g && !two) return detectOne(text);
  const found = detectOne(rest);
  // Gravity only matters to some tools. For the rest, the text is read as it was typed.
  if (!found || !FALLS.has(found.type)) return rest === text ? found : detectOne(text);
  if (two) return null;
  const a = found.inputs.a;
  return { type: found.type, inputs: { ...found.inputs, g, ...(a === '9.8' || a === '-9.8' ? { a: a.replace('9.8', g) } : {}) } };
}

/** The tools where things fall, hang, float or swing. */
const FALLS = new Set<DetectedProblem['type']>(['kinematics', 'forces', 'energy', 'oscillations', 'fluids', 'momentum', 'rotation']);

function detectOne(text: string): DetectedProblem | null {
  // The question mark at the end isn't part of the last number or function.
  const t = text.trim().replace(/\s*\?+$/, '').replace(/(?<=[^.…\s])\.$/, '').trim();
  if (!t) return null;
  const s = t.toLowerCase();

  // Exact shapes that would be read as something else further down.
  const plainly = mathShort(t) ?? moreMath(t) ?? scienceShort(t);
  if (plainly) return plainly;

  // Short word problems first: they need every number their story calls for.
  const story = detectStory(t);
  if (story) return story;

  // The subjects in src/kits, by words and shapes only they use.
  const kit = detectKit(t);
  if (kit) return kit;

  // The same, with hardly any words.
  const short = shortTool(t);
  if (short) return short;

  // "electron configuration of Fe3+", "Cl noble gas notation", "orbital notation for sulfur"
  if (/electron(ic)?\s+config|\be(lectron)?\.?\s*config\b|orbital (diagram|notation)|noble[- ]gas (notation|configuration|shorthand)/.test(s)) {
    const e = readElectronProblem(t);
    if (e) return { type: 'electronConfig', inputs: e };
  }

  // "Po-210 alpha decay", "beta decay of C-14", "Na-22 positron emission"
  const decay = parseDecayType(t);
  if (decay) {
    const n = parseNuclide(t.replace(/→.*$/, ''));
    if (n.el && n.a) return { type: 'nuclearDecay', inputs: { el: n.el.symbol, a: String(n.a), type: decay } };
  }

  // Motion, before the triangle checks: launch angles and heights aren't triangles.
  const kin = detectKinematics(t);
  if (kin) return { type: 'kinematics', inputs: kin };

  // Centroids before lists: "AD is a median" isn't the statistics kind.
  const cen = detectCentroid(t);
  if (cen) return { type: 'centroid', inputs: cen };

  // Lists: statistics by keyword, sequences by keyword or a trailing "…".
  if (/\b(mean|median|mode|average)\b|\brange\s+(?:of|for)\b/.test(s) && !/\bz[- ]?score|standard deviation (?:is|of|=)?\s*\d/.test(s) && !/domain|function|f\s*\(|theorem|\b[tz][- ]?(?:test|interval)|confidence|hypothesis|x\s*\^|average\s+(?:speed|velocity|rate|acceleration|force|power|atomic)/.test(s)) {
    const l = parseNumberList(t.replace(/^[^\d−-]*/, '').replace(/[a-z]+/gi, ' '));
    if (l.ok && l.values.length >= 2) return { type: 'stats', inputs: { list: l.values.map(String).join(', ') } };
  }
  const nth = /(\d+)(?:st|nd|rd|th)\s+term|term\s+(?:number\s+)?(\d+)|\bn\s*=\s*(\d+)|\ba_?(\d+)\b/.exec(s);
  if (/sequence|series|next term|nth term|common (difference|ratio)|\d+(st|nd|rd|th)\s+term/.test(s) || /(\.\.\.|…)/.test(t)) {
    const first = /(?:first|sum of(?: the)?)\s+(\d+)\s+terms?/i.exec(t);
    const body = t.replace(nth?.[0] ?? '\u0000', ' ').replace(first?.[0] ?? '\u0000', ' ').replace(/[a-z]+/gi, ' ');
    const l = parseNumberList(body);
    if (l.ok && l.values.length >= 3) return { type: 'sequences', inputs: { terms: l.values.map(String).join(', '), n: nth ? nth[1] ?? nth[2] ?? nth[3] ?? nth[4] : first?.[1] ?? '' } };
  }

  // Before the right-triangle and area checks: these mention angles, degrees and perimeters too.
  const mid = detectMidsegment(t);
  if (mid) return { type: 'midsegment', inputs: mid };
  const iso = detectIsosceles(t);
  if (iso) return { type: 'isosceles', inputs: iso };
  const angles = detectTriangleAngles(t);
  if (angles) return { type: 'triangleAngles', inputs: angles };

  const labeled = detectLabeledRightTriangle(t);
  if (labeled) return labeled;
  const ps = detectPointSlope(t);
  if (ps) return { type: 'pointSlope', inputs: ps };
  const trig = detectTrig(t);
  if (trig) return { type: 'trig', inputs: trig };
  const py = detectPythag(t);
  if (py) return { type: 'pythag', inputs: py };
  // Flat shapes only: a cylinder's volume or a sphere's surface area mentions a radius too.
  if (/\b(area|perimeter|circumference)\b|radius|diameter/.test(s) && !/\b(volume|surface area|cylinders?|cones?|spheres?|prisms?|pyramids?|cubes?|cuboids?|centripetal|pressure|torque|semi-?circles?|quarter[- ]circles?|annulus|ring|curve|orbit|speed|velocity|twice|half|more than|less than|longer|shorter|wider|times|same|doubles?|doubled|triples?|tripled|changes?|increase[sd]?|decrease[sd]?)\b/.test(s)) {
    // Three sides, a square by its diagonal, or the area already known: none of them is a base and a height.
    const other = (/triangle/.test(s) && /\bsides\b/.test(s) && !/base|height/.test(s)) || (/square/.test(s) && /diagonal/.test(s)) || (/equilateral|isosceles/.test(s) && !/base|height/.test(s)) || knowsArea(s);
    const a = other ? null : detectArea(t);
    if (a) return { type: 'area', inputs: a };
  }

  const sys = splitSystem(t);
  if (sys) return { type: 'systems', inputs: { eq1: sys[0], eq2: sys[1] } };

  // "Simplify 3(2x − 5) + 4x", or the same with no words: brackets to open, like terms to join.
  const told = /^(?:please\s+)?(?:simplify|expand(?:\s+and\s+simplify)?|distribute|combine(?:\s+(?:the\s+)?like\s+terms)?|collect\s+like\s+terms|open\s+(?:the\s+)?brackets)\s*(?:in|of|for)?\s*:?\s+(.+)$/i.exec(t);
  const bare = told ? told[1] : t.replace(/^what(?:'s| is)\s+/i, '');
  // Two brackets added or subtracted have their own tab, which lines them up.
  const twoOf = /^\([^()]+\)\s*[-+−]\s*\([^()]+\)$/.test(bare) && new Set(bare.toLowerCase().match(/[a-z]/g)).size === 1;
  if (!twoOf && canSimplify(bare, !!told)) return { type: 'polynomials', inputs: { mode: 'tidy', e: bare } };
  // "Evaluate 3x² + 5 when x = 2".
  const plug = /^(?:(?:please\s+)?(?:evaluate|simplify|find|calculate|compute|what(?:'s| is))\s+)?(?:the\s+value\s+of\s+)?([^=]*x[^=]*?)\s*,?\s+(?:when|if|for|at|where|given(?:\s+that)?)\s+x\s*=\s*(-?\d+(?:\.\d+)?(?:\/\d+)?)$/i.exec(t);
  if (plug && !/[a-z]{2,}|[a-wyz]/i.test(plug[1].replace(/sqrt|abs|sin|cos|tan|log|ln|\be\b/gi, ''))) return { type: 'functions', inputs: { mode: 'eval', f: plug[1].trim(), a: plug[2] } };

  // Polynomials: "factor …" or a bare quadratic expression factors; an equation solves.
  const wantsFactor = /\bfactor/.test(s);
  const whole = /^(?:find\s+|list\s+|what\s+are\s+)?(?:all\s+)?(?:the\s+)?(?:of\s+the\s+)?factor(?:s\s+of|ise|ize)?\s+(\d+)$/.exec(s);
  if (whole) return { type: 'numbers', inputs: { mode: 'factors', list: whole[1] } };
  const polySrc = t.replace(/\b(factor|factorise|factorize|completely|fully|solve|for x|roots?|zeros?|of|the|using|quadratic|formula)\b|:/gi, ' ').trim();
  const p = parsePoly(polySrc);
  // "Factor 24x + 36": only a number to take out.
  if (wantsFactor && p.ok && !p.value.isEquation && degree(p.value.poly) === 1) return { type: 'polynomials', inputs: { mode: 'factor', f: polySrc } };
  if (p.ok && degree(p.value.poly) >= 2 && !(p.value.variable === 'e' && !wantsFactor && !p.value.isEquation)) {
    // Past a quadratic (once any shared x is out), Polynomials has the patterns.
    const low = p.value.poly.findIndex((c) => !c.isZero());
    if ((wantsFactor || !p.value.isEquation) && degree(p.value.poly) - Math.max(0, low) > 2) return { type: 'polynomials', inputs: { mode: 'factor', f: polySrc } };
    // "Zeros of x² − 5x + 6" wants the numbers, not the brackets.
    if (!wantsFactor && !p.value.isEquation && /\b(?:zeroe?s|roots?|solutions?)\s+(?:of|for)\b|\bsolve\b/.test(s)) return { type: 'quadratic', inputs: { eq: `${polySrc} = 0` } };
    if (wantsFactor || !p.value.isEquation) return { type: 'factoring', inputs: { expr: polySrc } };
    // x⁴ = 16 has two real answers, and x³ = 27 has one (and two that aren't).
    if (degree(p.value.poly) > 2) return { type: 'polynomials', inputs: { mode: 'roots', f: polySrc } };
    if (degree(p.value.poly) === 2) return { type: 'quadratic', inputs: { eq: polySrc } };
  }

  // One unknown to solve for: "6x − 2 = 2x + 22". Not "x = 4" alone, which is already solved (or a vertical line).
  if (t.includes('=') && !/^\s*[a-z]\s*=\s*-?[\d./]+\s*$/i.test(t)) {
    const one = readLinearEq(t);
    if (one.ok) return { type: 'linearEq', inputs: { eq: t } };
  }

  // "Solve for y: 3x + 2y = 8", "3x + 2y = 8 for y": a line, written the other way.
  const forY = /^(?:(?:solve|find|get)\s+(?:for\s+)?y\s*(?:in|:|,|if|when|from)?\s+(.+=.+)|(?:solve\s+)?(.+=.+?),?\s+(?:solve\s+)?for\s+y)$/i.exec(t);
  const asLine = forY && (forY[1] ?? forY[2]);
  if (asLine && parseLinearEquation(asLine).ok) return { type: 'standardToSlope', inputs: { eq: asLine } };

  if (t.includes('=')) {
    // "x1 = 2, y1 = 3, ..." is points, not an equation.
    if (/[xy]\s*[₁₂12]\s*=/.test(t)) {
      const pts = extractPoints(t.replace(/[xy]\s*[₁₂12]/g, ''));
      if (pts) return { type: 'slopeFromPoints', inputs: pts };
    }
    const lin = parseLinearEquation(t);
    return lin.ok ? { type: 'standardToSlope', inputs: { eq: t } } : detectEveryday(t);
  }

  // A long list of plain numbers: a sequence if it follows a pattern, otherwise statistics.
  const list = parseNumberList(t);
  if (list.ok && list.values.length >= 5 && !/[()]/.test(t)) {
    const seq = solveSequence(t, '');
    return seq.kind === 'error' && !solvePattern(t, '') ? { type: 'stats', inputs: { list: t } } : { type: 'sequences', inputs: { terms: t, n: '' } };
  }
  // Four of them only when they step evenly: 2, 4, 8, 16 is a pattern, and 1, 2, 5, −5 could be two points.
  if (list.ok && list.values.length === 4 && !/[()a-z]/i.test(t)) {
    const v = list.values.map(Number);
    const even = v.slice(1).every((x, j) => Math.abs(x - v[j] - (v[1] - v[0])) < 1e-9) || (v.every((x) => x) && v.slice(1).every((x, j) => Math.abs(x / v[j] - v[1] / v[0]) < 1e-9));
    if (even && v[0] !== v[1]) return { type: 'sequences', inputs: { terms: v.join(', '), n: '' } };
  }
  const plainOnes = detectEveryday(t);
  if (plainOnes) return plainOnes;
  // Four numbers are two points when they're written as points, or something says so.
  if ((t.match(/\([^()]*,[^()]*\)/g)?.length ?? 0) < 2 && !/\bslope\b|\bpoints?\b|\bline\b|\brise\b|gradient|steep/.test(s) && /[a-z]{2,}|[+×÷*^=|[\]{}]|\d\s*\/\s*\d.*[-−]|\d\s*x\s*\d/i.test(t)) return null;
  if (/translat|reflect|rotat|dilat|enlarg|vector|midpoint|dot product/.test(s)) return null;
  const pts = extractPoints(t);
  return pts ? { type: 'slopeFromPoints', inputs: pts } : null;
}
