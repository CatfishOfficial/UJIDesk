import { cleanValue, isNumber, lettersOf, type Fact, type Reading, type ShapeType } from './reading';

/**
 * A figure, rebuilt from the reader's facts: its lettered points, the segments
 * drawn between them, which points lie on one line, the right angles and the
 * values. route.ts asks it questions ("which triangles are right-angled, and
 * where?", "what's the angle at P in triangle PQR?") instead of trusting the
 * model to know any tool's conventions. checkFigure says, in plain words, what
 * doesn't add up.
 */

/** A segment's two letters, sorted, so BC and CB are the same segment. */
export type Seg = string;
export const seg = (a: string, b: string): Seg => (a < b ? a + b : b + a);

export interface FigShape {
  /** Corners in order around (RST, ABCD), or a circle's centre. */
  name: string;
  type: ShapeType;
}

export interface Figure {
  points: string[];
  shapes: FigShape[];
  segs: Set<Seg>;
  /** A segment's length as read; segments drawn but not labelled have none. */
  values: Map<Seg, string>;
  /** p lies on segment a–b, between a and b. */
  ons: { p: string; a: string; b: string; mid: boolean }[];
  /** Other points known to sit between two more: the corner on an extended side. */
  alsoBetween: { p: string; a: string; b: string }[];
  /** Sets of three or more points on one straight line. */
  lines: string[][];
  /** Right angles: at a corner, between two given rays (∠ADB), or just "at D". */
  rights: { at: string; rays: [string, string] | null }[];
  /** Angle values: at a corner, named by its corner (T) or by three letters (RWU). */
  angles: { at: string; name: string; value: string }[];
  /** Parts marked the same: sides, or angles (by their corner). */
  equalSides: Seg[][];
  equalAngles: string[][];
  parallels: [Seg, Seg][];
  coords: Map<string, string>;
  centroid: { name: string; of: string } | null;
  radius: string;
  diameter: string;
  /** Heights: the segment, the side it's drawn to, and its length. */
  heights: { seg: Seg | ''; base: Seg | ''; value: string }[];
  /** Exterior angles: at a corner of a triangle, with the point on the extended side when it has one. */
  exteriors: { at: string; name: string; of: string; value: string }[];
  /** Facts that contradict each other, in plain words. */
  clashes: string[];
}

const SHAPE_WORDS: [RegExp, ShapeType][] = [
  [/tri/i, 'triangle'],
  [/square/i, 'square'],
  [/rect/i, 'rectangle'],
  [/parallelogram|rhomb/i, 'parallelogram'],
  [/trapez/i, 'trapezoid'],
  [/circle/i, 'circle'],
];

function shapeType(value: string, name: string): ShapeType | null {
  const known = SHAPE_WORDS.find(([re]) => re.test(value))?.[1];
  if (known) return known;
  return name.length === 4 ? 'quadrilateral' : name.length === 3 ? 'triangle' : null;
}

/** The parts of an "equal" or "parallel" fact: "MN, NO", "∠M ≅ ∠O", "AB = BC = CA". */
export const partsOf = (name: string) =>
  name
    .split(/\s*(?:,|≅|=|∥|\|\||\band\b)\s*/)
    .map((p) => p.trim())
    .filter(Boolean);

export function buildFigure(facts: readonly Fact[]): Figure {
  const fig: Figure = {
    points: [],
    shapes: [],
    segs: new Set(),
    values: new Map(),
    ons: [],
    alsoBetween: [],
    lines: [],
    rights: [],
    angles: [],
    equalSides: [],
    equalAngles: [],
    parallels: [],
    coords: new Map(),
    centroid: null,
    radius: '',
    diameter: '',
    heights: [],
    exteriors: [],
    clashes: [],
  };
  const lines: string[][] = [];
  const addSeg = (a: string, b: string) => {
    if (a && b && a !== b) fig.segs.add(seg(a, b));
  };
  const setValue = (s: Seg, v: string) => {
    if (!v) return;
    const old = fig.values.get(s);
    if (old === undefined) fig.values.set(s, v);
    else if (old !== v) fig.clashes.push(`${s} is read as both ${old} and ${v}.`);
  };
  const addRight = (n: string) => {
    if (n.length === 3) {
      fig.rights.push({ at: n[1], rays: [n[0], n[2]] });
      addSeg(n[1], n[0]);
      addSeg(n[1], n[2]);
    } else if (n.length === 1) fig.rights.push({ at: n, rays: null });
  };

  for (const f of facts) {
    const n = lettersOf(f.name);
    const of = lettersOf(f.of);
    const v = cleanValue(f.value);
    switch (f.kind) {
      case 'shape': {
        const type = shapeType(f.value, n);
        if (!type) break;
        fig.shapes.push({ name: n, type });
        if (type === 'circle' || n.length < 3) break;
        for (let i = 0; i < n.length; i++) addSeg(n[i], n[(i + 1) % n.length]);
        if (n.length === 4 && (type === 'rectangle' || type === 'square'))
          for (let i = 0; i < 4; i++) fig.rights.push({ at: n[i], rays: [n[(i + 3) % 4], n[(i + 1) % 4]] });
        break;
      }
      case 'side':
        if (n.length === 2) {
          addSeg(n[0], n[1]);
          setValue(seg(n[0], n[1]), v);
        }
        break;
      case 'angle':
        // 90° is a right angle, and still an angle with a value.
        if (v === '90') addRight(n);
        if (n.length === 1 || n.length === 3) {
          fig.angles.push({ at: n.length === 3 ? n[1] : n, name: n, value: v });
          if (n.length === 3) {
            addSeg(n[1], n[0]);
            addSeg(n[1], n[2]);
          }
        }
        break;
      case 'right':
        addRight(n);
        break;
      case 'on':
        if (n.length === 1 && of.length === 2 && !of.includes(n)) {
          fig.ons.push({ p: n, a: of[0], b: of[1], mid: /mid/i.test(f.value) });
          lines.push([of[0], n, of[1]]);
          addSeg(of[0], of[1]);
        }
        break;
      case 'equal': {
        const parts = partsOf(f.name);
        const angles = parts.some((p) => /∠|angle/i.test(p)) || parts.every((p) => [1, 3].includes(lettersOf(p).length));
        if (angles) {
          const corners = parts.map((p) => lettersOf(p)).map((p) => (p.length === 3 ? p[1] : p)).filter((p) => p.length === 1);
          if (corners.length >= 2) fig.equalAngles.push(corners);
        } else {
          const sides = parts.map(lettersOf).filter((p) => p.length === 2);
          if (sides.length >= 2) fig.equalSides.push(sides.map((s) => seg(s[0], s[1])));
          sides.forEach((s) => addSeg(s[0], s[1]));
        }
        break;
      }
      case 'parallel': {
        const parts = partsOf(f.name).map(lettersOf).filter((p) => p.length === 2);
        if (parts.length === 2) {
          fig.parallels.push([seg(parts[0][0], parts[0][1]), seg(parts[1][0], parts[1][1])]);
          parts.forEach((p) => addSeg(p[0], p[1]));
        }
        break;
      }
      case 'point':
        if (n.length === 1 && v) fig.coords.set(n, v.startsWith('(') ? v : `(${v})`);
        break;
      case 'centroid':
        fig.centroid = { name: n.slice(0, 1) || 'G', of: of.length === 3 ? of : '' };
        break;
      case 'radius':
      case 'diameter':
        if (v) fig[f.kind] = v;
        if (n.length === 2) {
          addSeg(n[0], n[1]);
          setValue(seg(n[0], n[1]), v);
        }
        break;
      case 'height': {
        const base = of.length === 2 ? seg(of[0], of[1]) : '';
        const h = n.length === 2 ? seg(n[0], n[1]) : '';
        fig.heights.push({ seg: h, base, value: v });
        if (n.length === 2) {
          addSeg(n[0], n[1]);
          setValue(h, v);
          // The foot sits on the base's line, at a right angle to it. Written apex first (AD), so the foot is usually the second letter.
          const foot = of && of.includes(n[0]) && !of.includes(n[1]) ? n[0] : n[1];
          const apex = foot === n[0] ? n[1] : n[0];
          if (of.length === 2) {
            if (!of.includes(foot)) lines.push([of[0], foot, of[1]]);
            fig.rights.push({ at: foot, rays: [apex, foot === of[0] ? of[1] : of[0]] });
          }
        }
        break;
      }
      case 'exterior': {
        const at = n.length === 3 ? n[1] : n.length === 1 ? n : '';
        if (!at) break;
        fig.exteriors.push({ at, name: n, of, value: v });
        if (n.length === 3) {
          // ∠ACD at C: one end is a corner of the triangle (A), the other (D) is on side BC carried on past C.
          const tri = of.length === 3 ? of : (fig.shapes.find((s) => s.type === 'triangle' && s.name.includes(at))?.name ?? '');
          const [x, y] = [n[0], n[2]];
          const ext = tri.includes(x) && !tri.includes(y) ? y : tri.includes(y) && !tri.includes(x) ? x : '';
          const third = [...tri].find((c) => c !== at && c !== x && c !== y);
          if (ext && third) {
            lines.push([third, at, ext]);
            fig.alsoBetween.push({ p: at, a: third, b: ext });
            addSeg(at, ext);
          }
        }
        break;
      }
    }
  }

  // Lines that share two points are the same line.
  for (const l of lines) {
    const set = new Set(l);
    for (;;) {
      const other = fig.lines.findIndex((m) => m.filter((p) => set.has(p)).length >= 2);
      if (other < 0) break;
      fig.lines[other].forEach((p) => set.add(p));
      fig.lines.splice(other, 1);
    }
    fig.lines.push([...set]);
  }
  // Every stretch of a drawn line is a segment too: D on BC makes BD and DC.
  for (const l of fig.lines) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) addSeg(l[i], l[j]);

  const pts = new Set<string>();
  for (const s of fig.segs) [...s].forEach((p) => pts.add(p));
  for (const sh of fig.shapes) [...sh.name].forEach((p) => pts.add(p));
  for (const p of fig.coords.keys()) pts.add(p);
  for (const a of fig.angles) pts.add(a.at);
  for (const r of fig.rights) pts.add(r.at);
  fig.points = [...pts].sort();
  return fig;
}

/** Whether a, b and c lie on one drawn line. */
export const collinear = (fig: Figure, a: string, b: string, c: string) => fig.lines.some((l) => l.includes(a) && l.includes(b) && l.includes(c));

/** Whether p is known to sit between a and b. */
export const isBetween = (fig: Figure, p: string, a: string, b: string) =>
  [...fig.ons, ...fig.alsoBetween].some((o) => o.p === p && ((o.a === a && o.b === b) || (o.a === b && o.b === a)));

export const joined = (fig: Figure, a: string, b: string) => a !== b && fig.segs.has(seg(a, b));

/** From p, x and q are along the same ray: the same point, or on one line with p not between them. */
export const sameRay = (fig: Figure, p: string, x: string, q: string) => x === q || (collinear(fig, p, x, q) && !isBetween(fig, p, x, q));

/** From p, x and q are along the same line (either way). */
const sameLine = (fig: Figure, p: string, x: string, q: string) => x === q || collinear(fig, p, x, q);

/** The points joined to p, grouped by the line through p they're on. */
export function linesAt(fig: Figure, p: string): string[][] {
  const groups: string[][] = [];
  for (const q of fig.points) {
    if (!joined(fig, p, q)) continue;
    const g = groups.find((x) => sameLine(fig, p, x[0], q));
    if (g) g.push(q);
    else groups.push([q]);
  }
  return groups;
}

/** The points joined to p, grouped by the ray from p they're on. */
export function raysAt(fig: Figure, p: string): string[][] {
  const groups: string[][] = [];
  for (const q of fig.points) {
    if (!joined(fig, p, q)) continue;
    const g = groups.find((x) => sameRay(fig, p, x[0], q));
    if (g) g.push(q);
    else groups.push([q]);
  }
  return groups;
}

export const triangleShapes = (fig: Figure) => fig.shapes.filter((s) => s.type === 'triangle' && s.name.length === 3).map((s) => s.name);

/** Every triangle in the figure: three points joined to each other and not on one line, each as its letters in order. */
export function trianglesIn(fig: Figure): string[] {
  const out: string[] = [];
  const ps = fig.points;
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++) {
      if (!joined(fig, ps[i], ps[j])) continue;
      for (let k = j + 1; k < ps.length; k++)
        if (joined(fig, ps[i], ps[k]) && joined(fig, ps[j], ps[k]) && !collinear(fig, ps[i], ps[j], ps[k])) out.push(ps[i] + ps[j] + ps[k]);
    }
  // Named triangles keep the order the problem names them in.
  return out.map((t) => triangleShapes(fig).find((s) => [...s].sort().join('') === t) ?? t);
}

/** A triangle shape with corner p whose other corners lie along x and y from p. */
const shapeCorner = (fig: Figure, p: string, x: string, y: string) =>
  triangleShapes(fig).some((t) => {
    if (!t.includes(p)) return false;
    const [u, w] = [...t].filter((c) => c !== p);
    return (sameRay(fig, p, u, x) && sameRay(fig, p, w, y)) || (sameRay(fig, p, u, y) && sameRay(fig, p, w, x));
  });

/** Whether the angle x–q–y is a right angle. */
export function isRight(fig: Figure, q: string, x: string, y: string): boolean {
  if (collinear(fig, q, x, y)) return false;
  return fig.rights.some((r) => {
    if (r.at !== q) return false;
    if (r.rays) {
      const [u, w] = r.rays;
      return (sameLine(fig, q, x, u) && sameLine(fig, q, y, w)) || (sameLine(fig, q, x, w) && sameLine(fig, q, y, u));
    }
    const ls = linesAt(fig, q);
    if (ls.length === 2) {
      const lx = ls.findIndex((l) => l.includes(x));
      const ly = ls.findIndex((l) => l.includes(y));
      return lx >= 0 && ly >= 0 && lx !== ly;
    }
    return shapeCorner(fig, q, x, y);
  });
}

/** The value read for the angle x–p–y, or '' when none was. */
export function angleAt(fig: Figure, p: string, x: string, y: string): string {
  for (const a of fig.angles) {
    if (a.at !== p || !a.value) continue;
    if (a.name.length === 3) {
      const [u, w] = [a.name[0], a.name[2]];
      if ((sameRay(fig, p, u, x) && sameRay(fig, p, w, y)) || (sameRay(fig, p, u, y) && sameRay(fig, p, w, x))) return a.value;
      continue;
    }
    const rays = raysAt(fig, p);
    const rx = rays.findIndex((r) => r.includes(x));
    const ry = rays.findIndex((r) => r.includes(y));
    if ((rays.length === 2 && rx >= 0 && ry >= 0 && rx !== ry) || shapeCorner(fig, p, x, y)) return a.value;
  }
  return '';
}

/**
 * The segments as long as this one, itself first: the opposite side of a
 * rectangle, square or parallelogram, every side of a square, and a rectangle's
 * other diagonal.
 */
export function equalSegs(fig: Figure, s: Seg): Seg[] {
  const out = [s];
  for (const sh of fig.shapes) {
    if (sh.name.length !== 4 || !['rectangle', 'square', 'parallelogram'].includes(sh.type)) continue;
    const n = sh.name;
    const sides = [0, 1, 2, 3].map((i) => seg(n[i], n[(i + 1) % 4]));
    const diagonals = [seg(n[0], n[2]), seg(n[1], n[3])];
    const i = sides.indexOf(s);
    if (i >= 0) out.push(...(sh.type === 'square' ? sides : [sides[(i + 2) % 4]]));
    else if (sh.type !== 'parallelogram' && diagonals.includes(s)) out.push(...diagonals);
  }
  return [...new Set(out)];
}

/** A segment's value: as read, or carried over from a segment as long as it. */
export function valueOf(fig: Figure, s: Seg): string {
  for (const o of equalSegs(fig, s)) {
    const v = fig.values.get(o);
    if (v) return v;
  }
  return '';
}

/** Whether a segment's value is the unknown: labelled x (or another lone letter). */
export const isUnknown = (v: string) => /^[a-z]$/.test(v);

/** A value as a number, when it is one (18, 2.5, 3/4). */
export const toNum = (v: string): number | null => {
  if (!isNumber(v)) return null;
  const [a, b] = v.split('/');
  return b === undefined ? Number(a) : Number(a) / Number(b);
};

/** The right triangles in the figure, as [leg end, right-angle corner, leg end]. */
export function rightTriangles(fig: Figure): [string, string, string][] {
  const out: [string, string, string][] = [];
  for (const t of trianglesIn(fig))
    for (let i = 0; i < 3; i++) {
      const q = t[i];
      const [p, r] = [t[(i + 1) % 3], t[(i + 2) % 3]];
      if (isRight(fig, q, p, r)) out.push([p, q, r]);
    }
  return out;
}

/**
 * What doesn't add up in a reading, in plain words: angles that don't make
 * 180°, a hypotenuse that isn't the longest side, a midpoint with unequal
 * halves, an exterior angle smaller than a remote one, the thing asked for
 * already given, and facts read two ways. Each is a sign of a misread, so the
 * import window takes a second, careful look.
 */
export function checkFigure(reading: Reading, fig: Figure = buildFigure(reading.facts)): string[] {
  const doubts = [...fig.clashes];
  for (const t of trianglesIn(fig)) {
    const vals = [0, 1, 2].map((i) => {
      const [p, x, y] = [t[i], t[(i + 1) % 3], t[(i + 2) % 3]];
      return isRight(fig, p, x, y) ? 90 : toNum(angleAt(fig, p, x, y));
    });
    const known = vals.filter((v): v is number => v !== null);
    const sum = known.reduce((a, b) => a + b, 0);
    if (known.length === 3 && Math.abs(sum - 180) > 0.5) doubts.push(`The angles of △${t} add up to ${Math.round(sum * 10) / 10}°, not 180°.`);
    else if (known.length === 2 && sum >= 180) doubts.push(`Two angles of △${t} already add up to ${Math.round(sum * 10) / 10}°.`);
  }
  for (const [p, q, r] of rightTriangles(fig)) {
    const hyp = toNum(valueOf(fig, seg(p, r)));
    const legs = [seg(p, q), seg(q, r)].map((s) => ({ s, v: toNum(valueOf(fig, s)) }));
    const long = legs.find((l) => l.v !== null && hyp !== null && l.v >= hyp);
    if (long) doubts.push(`In △${p}${q}${r} the side across from the right angle, ${seg(p, r)} = ${valueOf(fig, seg(p, r))}, should be longer than ${long.s} = ${valueOf(fig, long.s)}.`);
  }
  for (const o of fig.ons) {
    if (!o.mid) continue;
    const [h1, h2] = [toNum(valueOf(fig, seg(o.a, o.p))), toNum(valueOf(fig, seg(o.p, o.b)))];
    if (h1 !== null && h2 !== null && h1 !== h2) doubts.push(`${o.p} is the midpoint of ${o.a}${o.b}, but its halves were read as ${h1} and ${h2}.`);
  }
  for (const e of fig.exteriors) {
    const ext = toNum(e.value);
    const tri = e.of.length === 3 ? e.of : (triangleShapes(fig).find((t) => t.includes(e.at)) ?? '');
    if (ext === null || tri.length !== 3) continue;
    for (const c of [...tri].filter((x) => x !== e.at)) {
      const other = [...tri].find((x) => x !== e.at && x !== c)!;
      const v = toNum(angleAt(fig, c, e.at, other));
      if (v !== null && v >= ext) doubts.push(`The exterior angle at ${e.at} (${ext}°) should be bigger than ∠${c} (${v}°).`);
    }
  }
  const asked = lettersOf(reading.find.name);
  if (reading.find.what === 'side' && asked.length === 2 && isNumber(valueOf(fig, seg(asked[0], asked[1])))) doubts.push(`${asked} is what's asked, but it was also read as ${valueOf(fig, seg(asked[0], asked[1]))}.`);
  if (reading.find.what === 'angle' && asked) {
    const given = fig.angles.find((a) => a.name === asked && isNumber(a.value));
    if (given) doubts.push(`∠${asked} is what's asked, but it was also read as ${given.value}°.`);
  }
  return [...new Set(doubts)];
}
