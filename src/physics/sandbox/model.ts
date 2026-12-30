/**
 * The physics sandbox's setup: what's on the stage before time starts.
 *
 * Plain data, saved in the window (so it's undoable and syncs), and read
 * back through `normalizeSetup`, which repairs anything old or broken
 * rather than refusing it. Positions are in metres with y up; the ground,
 * when there is one, is the line y = 0. Angles are in degrees.
 *
 * Rules a student can rely on:
 * - Bounciness belongs to a body. Friction with a surface (the ground, a
 *   ramp, a platform) belongs to the surface; between two bodies it's the
 *   average of theirs. Carts roll on wheels, so friction never slows them.
 * - A spring obeys Hooke's law exactly: F = k × stretch.
 */

/** What a probe can read (probes.ts says what each is called). */
export const CHANNEL_KEYS = ['x', 'y', 'vx', 'vy', 'speed', 'a', 'KE', 'PE', 'angle'] as const;
export type ChannelKey = (typeof CHANNEL_KEYS)[number];

export type Vec = { x: number; y: number };

/** One end of a connector: a point on a body (in the body's own frame), or a fixed point in the world. */
export type End = { body: string; at: Vec } | { world: Vec };

export type BodyKind = 'ball' | 'block' | 'cart' | 'balloon' | 'magnet';
export type SurfaceKind = 'ramp' | 'platform' | 'conveyor';
export type MaterialId = 'wood' | 'steel' | 'rubber' | 'ice';
export type ConnectorKind = 'spring' | 'rope' | 'rod' | 'pulley' | 'pin';

export interface BodyEl {
  id: string;
  kind: BodyKind;
  x: number;
  y: number;
  angle: number;
  /** Ball radius. */
  r: number;
  /** Block or cart width and height. */
  w: number;
  h: number;
  m: number;
  /** Bounciness, 0 (thud) to 1 (no energy lost). */
  e: number;
  /** Friction against other bodies. */
  mu: number;
  /** Held in place: it never moves. */
  fixed: boolean;
  /** Starting speed and its direction. */
  v0: number;
  v0Angle: number;
  /** Starting spin, radians per second (counter-clockwise). */
  spin: number;
  color?: string;
  /** What it's made of: its friction is then its own against everything (contactRule), and steel feels magnets. */
  mat?: MaterialId;
  /** A balloon's steady upward pull, N. */
  lift?: number;
  /** A magnet's force at 1 m, N (it falls off as 1/d²), and whether it pushes instead of pulling. */
  strength?: number;
  repel?: boolean;
  /** A magnet switched off. */
  off?: boolean;
}

export interface SurfaceEl {
  id: string;
  kind: SurfaceKind;
  /** A ramp: its bottom corner. A platform: its middle. */
  x: number;
  y: number;
  /** A ramp's slope; a platform's tilt (90 makes a wall). */
  angle: number;
  /** A ramp's slope length; a platform's width. */
  length: number;
  mu: number;
  /** A ramp that rises to the right instead of the left. */
  flip?: boolean;
  /** A conveyor's belt speed, m/s: its top moves right, or left if it's negative. */
  belt?: number;
  off?: boolean;
}

export interface SpringEl {
  id: string;
  kind: 'spring';
  a: End;
  b: End;
  k: number;
  /** Its relaxed length. */
  rest: number;
  /** Slows it down: a force against how fast it stretches. */
  damping: number;
}

export interface RopeEl {
  id: string;
  kind: 'rope';
  a: End;
  b: End;
  /** Longest it can be: shorter and it goes slack. */
  length: number;
}

export interface RodEl {
  id: string;
  kind: 'rod';
  a: End;
  b: End;
}

export interface PulleyEl {
  id: string;
  kind: 'pulley';
  /** The wheel's middle and radius. */
  x: number;
  y: number;
  r: number;
  /** The rope's two ends, each on a body. */
  a: End;
  b: End;
}

export interface PinEl {
  id: string;
  kind: 'pin';
  body: string;
  /** Where on the body, in its own frame. */
  at: Vec;
}

export interface PushEl {
  id: string;
  kind: 'push';
  body: string;
  /** Newtons, and the direction it pushes. */
  F: number;
  angle: number;
  /** When it starts, and how long it lasts (0 = for ever). */
  start: number;
  duration: number;
  /** Switched off: it's still there, but doesn't push. */
  off?: boolean;
}

/** Pushes a body from a spot on it, turning with it. */
export interface ThrusterEl {
  id: string;
  kind: 'thruster';
  body: string;
  /** Where on the body, and which way it pushes, in the body's own frame. */
  at: Vec;
  angle: number;
  F: number;
  off?: boolean;
}

/** A pin that turns its body. */
export interface MotorEl {
  id: string;
  kind: 'motor';
  body: string;
  at: Vec;
  /** The speed it tries to turn at, rad/s (counter-clockwise), and the most torque it can use, N·m. */
  speed: number;
  torque: number;
  off?: boolean;
}

/** Blows on moving bodies in front of it: a steady force while a body's middle is in its stream. */
export interface FanEl {
  id: string;
  kind: 'fan';
  x: number;
  y: number;
  /** Which way it blows. */
  angle: number;
  F: number;
  reach: number;
  off?: boolean;
}

export interface ProbeEl {
  id: string;
  kind: 'probe';
  body: string;
  /** Read at the body's middle, or its bottom (a height above the ground, like a solver's). */
  ref: 'center' | 'bottom';
  /** The readings on its tag (probes.ts CHANNELS), and the one it graphs. Speed and height if not chosen. */
  show?: ChannelKey[];
  graph?: ChannelKey;
}

export interface GateEl {
  id: string;
  kind: 'gate';
  /** Its middle, tilt and length: it times anything whose middle crosses it. */
  x: number;
  y: number;
  angle: number;
  length: number;
}

export type El = BodyEl | SurfaceEl | SpringEl | RopeEl | RodEl | PulleyEl | PinEl | PushEl | ThrusterEl | MotorEl | FanEl | ProbeEl | GateEl;
export type Kind = El['kind'];

/** The places the sandbox can be. Setups from before there were maps have none, and are the open field. */
export type MapId = 'room' | 'field' | 'moon' | 'space';

export interface WorldSettings {
  /** Gravity, m/s² (0 for none). */
  g: number;
  /** Air drag k, in kg/m: every moving body feels a force k v² against its motion. */
  air: number;
  ground: boolean;
  /** Friction with the ground (and the room's walls). */
  groundMu: number;
  map?: MapId;
}

export interface Setup {
  v: 1;
  world: WorldSettings;
  els: El[];
  /** Built by a starter experiment (presets.ts), from these numbers. */
  starter?: { id: string; params: Record<string, number> };
  /**
   * Laws the student rewrote in a linked Formula window, keyed like
   * `ball1:W` or `world:g`: the right side of the formula, in the Formula
   * window's syntax (laws.ts reads them).
   */
  laws?: Record<string, string>;
}

/**
 * How far a body's middle sits above a flat surface it rests on. (world.ts
 * makes the physics shapes smaller by Planck's thin skin, so things touch
 * exactly where they're drawn. The half millimetre is so they start out
 * touching: a body that begins just above a surface falls for a step first.)
 */
export const SETTLE = 0.0005;
export const restHeight = (b: Pick<BodyEl, 'kind' | 'r' | 'h'>) => (isRound(b) ? b.r : b.h / 2) - SETTLE;

export const MAX_ELS = 60;
export const GRAVITY = { earth: 9.8, moon: 1.62, mars: 3.71, none: 0 } as const;
export const EMPTY_SETUP: Setup = { v: 1, world: { g: 9.8, air: 0, ground: true, groundMu: 0.3 }, els: [] };

/** The Room: its floor is y = 0, and it's this wide (each way from the middle) and high. */
export const ROOM = { half: 20, height: 20 } as const;

export interface MapInfo {
  id: MapId;
  name: string;
  blurb: string;
  g: number;
  ground: boolean;
}
export const MAPS: MapInfo[] = [
  { id: 'room', name: 'Room', blurb: 'Walls and a ceiling, so nothing gets away.', g: GRAVITY.earth, ground: true },
  { id: 'field', name: 'Open field', blurb: 'Flat ground that goes on for ever.', g: GRAVITY.earth, ground: true },
  { id: 'moon', name: 'Moon', blurb: 'A sixth of Earth’s gravity, and no air.', g: GRAVITY.moon, ground: true },
  { id: 'space', name: 'Space', blurb: 'No ground and no gravity: things drift.', g: GRAVITY.none, ground: false },
];
export const mapOf = (w: WorldSettings): MapInfo => MAPS.find((m) => m.id === (w.map ?? 'field'))!;

const BODIES = new Set<string>(['ball', 'block', 'cart', 'balloon', 'magnet']);
export const isBody = (e: El): e is BodyEl => BODIES.has(e.kind);
/** Drawn and bumped as a circle of radius r (the others are w by h boxes). */
export const isRound = (b: { kind: string }) => b.kind === 'ball' || b.kind === 'balloon';
export const isSurface = (e: El): e is SurfaceEl => e.kind === 'ramp' || e.kind === 'platform' || e.kind === 'conveyor';
/** A straight bar: a platform, or a conveyor. */
export const isBar = (e: El): e is SurfaceEl => e.kind === 'platform' || e.kind === 'conveyor';
/** Things with a switch. */
export type PoweredEl = PushEl | ThrusterEl | MotorEl | FanEl | SurfaceEl | BodyEl;
export const isPowered = (e: El): e is PoweredEl => ['push', 'thruster', 'motor', 'fan', 'conveyor', 'magnet'].includes(e.kind);

export interface Material {
  id: MaterialId;
  name: string;
  /** kg/m³ */
  density: number;
  e: number;
  mu: number;
}
export const MATERIALS: Material[] = [
  { id: 'wood', name: 'Wood', density: 600, e: 0.4, mu: 0.4 },
  { id: 'steel', name: 'Steel', density: 7850, e: 0.6, mu: 0.3 },
  { id: 'rubber', name: 'Rubber', density: 1100, e: 0.85, mu: 0.9 },
  { id: 'ice', name: 'Ice', density: 917, e: 0.1, mu: 0.03 },
];
/** How deep a block is, into the screen, for working out what it weighs. */
export const BLOCK_DEEP = 0.1;
/** What a ball or block of a material weighs: a solid sphere, or a slab 10 cm deep. */
export function massOf(b: Pick<BodyEl, 'kind' | 'r' | 'w' | 'h'>, mat: MaterialId): number {
  const v = isRound(b) ? (4 / 3) * Math.PI * b.r ** 3 : b.w * b.h * BLOCK_DEEP;
  return Math.min(10000, Math.max(0.01, Number((MATERIALS.find((m) => m.id === mat)!.density * v).toPrecision(3))));
}
/** How wide a fan's stream is, m. */
export const FAN_WIDE = 0.9;
/** Closer than this, a magnet gets no stronger. */
export const MAGNET_NEAR = 0.25;
export const isConnector = (e: El): e is SpringEl | RopeEl | RodEl | PulleyEl => e.kind === 'spring' || e.kind === 'rope' || e.kind === 'rod' || e.kind === 'pulley';
export const onBody = (e: El): e is PinEl | PushEl | ThrusterEl | MotorEl | ProbeEl => e.kind === 'pin' || e.kind === 'push' || e.kind === 'thruster' || e.kind === 'motor' || e.kind === 'probe';

const rad = (d: number) => (d * Math.PI) / 180;

/** Half a body's height when it sits flat: how far its bottom is below its middle. */
export const halfHeight = (b: BodyEl) => (isRound(b) ? b.r : b.h / 2);

/** A point in a body's own frame, in the world. */
export function toWorld(b: Pick<BodyEl, 'x' | 'y' | 'angle'>, at: Vec): Vec {
  const c = Math.cos(rad(b.angle));
  const s = Math.sin(rad(b.angle));
  return { x: b.x + at.x * c - at.y * s, y: b.y + at.x * s + at.y * c };
}

/** A world point in a body's own frame. */
export function toLocal(b: Pick<BodyEl, 'x' | 'y' | 'angle'>, p: Vec): Vec {
  const c = Math.cos(rad(b.angle));
  const s = Math.sin(rad(b.angle));
  const dx = p.x - b.x;
  const dy = p.y - b.y;
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}

/** Where a connector's end is in the world, for this setup (null if its body is gone). */
export function endPoint(setup: Setup, end: End): Vec | null {
  if ('world' in end) return end.world;
  const b = setup.els.find((e) => e.id === end.body);
  return b && isBody(b) ? toWorld(b, end.at) : null;
}

/** A ramp's three corners: bottom, top, and the corner under the top. */
export function rampCorners(r: SurfaceEl): [Vec, Vec, Vec] {
  const dir = r.flip ? 1 : -1;
  const top = { x: r.x + dir * r.length * Math.cos(rad(r.angle)), y: r.y + r.length * Math.sin(rad(r.angle)) };
  return [{ x: r.x, y: r.y }, top, { x: top.x, y: r.y }];
}

/** A platform's two ends (it's a thin bar). */
export function platformEnds(p: SurfaceEl): [Vec, Vec] {
  const c = Math.cos(rad(p.angle)) * (p.length / 2);
  const s = Math.sin(rad(p.angle)) * (p.length / 2);
  return [
    { x: p.x - c, y: p.y - s },
    { x: p.x + c, y: p.y + s },
  ];
}

/** How thick a platform is drawn and built. */
export const PLATFORM_THICK = 0.12;

/** The outermost points of something with a place of its own (a circle's are its four sides). Joints and things on bodies have none. */
export function outline(el: El): Vec[] {
  const box = (w: number, h: number, at: Vec & { angle: number }) =>
    [
      { x: -w / 2, y: -h / 2 },
      { x: w / 2, y: -h / 2 },
      { x: w / 2, y: h / 2 },
      { x: -w / 2, y: h / 2 },
    ].map((q) => toWorld(at, q));
  const circle = (r: number, at: Vec) => [
    { x: at.x - r, y: at.y },
    { x: at.x + r, y: at.y },
    { x: at.x, y: at.y - r },
    { x: at.x, y: at.y + r },
  ];
  if (isBody(el)) return isRound(el) ? circle(el.r, el) : box(el.w, el.h, el);
  if (isSurface(el)) return el.kind === 'ramp' ? rampCorners(el) : box(el.length, PLATFORM_THICK, el);
  switch (el.kind) {
    case 'fan':
      return box(0.22, FAN_WIDE, el);
    case 'gate':
      return box(el.length, 0, el);
    case 'pulley':
      return circle(el.r, el);
    default:
      return [];
  }
}

/**
 * Where a body, surface or fan has to be to stand on the ground and inside the
 * Room, when it's more than `slack` out; null when it's fine where it is.
 * It ends up touching: resting on the floor, or flat against the wall.
 */
export function keptIn(w: WorldSettings, el: El, slack = 0.002): Vec | null {
  if (!(isBody(el) || isSurface(el) || el.kind === 'fan')) return null;
  const pts = outline(el);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  let dx = 0;
  let dy = 0;
  if (w.ground && Math.min(...ys) < -SETTLE - slack) dy = -SETTLE - Math.min(...ys);
  if (w.map === 'room') {
    // Something taller than the Room stands on the floor.
    if (!dy && Math.max(...ys) > ROOM.height + SETTLE + slack) dy = ROOM.height + SETTLE - Math.max(...ys);
    if (Math.min(...xs) < -ROOM.half - SETTLE - slack) dx = -ROOM.half - SETTLE - Math.min(...xs);
    else if (Math.max(...xs) > ROOM.half + SETTLE + slack) dx = ROOM.half + SETTLE - Math.max(...xs);
  }
  return dx || dy ? { x: el.x + dx, y: el.y + dy } : null;
}

// ─── Making elements ──────────────────────────────────────────────────

/** The next free id for a kind: ball1, ball2… */
export function newId(kind: Kind, els: El[]): string {
  const used = new Set(els.map((e) => e.id));
  for (let n = 1; ; n++) if (!used.has(`${kind}${n}`)) return `${kind}${n}`;
}

/** A new element of a kind, at a point, with everyday sizes. Connectors get ends the caller fills in. */
export function makeEl(kind: Kind, at: Vec, els: El[]): El {
  const id = newId(kind, els);
  switch (kind) {
    case 'ball':
      return { id, kind, x: at.x, y: at.y, angle: 0, r: 0.15, w: 0.3, h: 0.3, m: 1, e: 0.6, mu: 0.3, fixed: false, v0: 0, v0Angle: 0, spin: 0 };
    case 'block':
      return { id, kind, x: at.x, y: at.y, angle: 0, r: 0.2, w: 0.4, h: 0.4, m: 2, e: 0.2, mu: 0.3, fixed: false, v0: 0, v0Angle: 0, spin: 0 };
    case 'cart':
      return { id, kind, x: at.x, y: at.y, angle: 0, r: 0.15, w: 0.6, h: 0.25, m: 1, e: 1, mu: 0, fixed: false, v0: 0, v0Angle: 0, spin: 0 };
    case 'ramp':
      return { id, kind, x: at.x, y: at.y, angle: 30, length: 3, mu: 0.2 };
    case 'platform':
      return { id, kind, x: at.x, y: at.y, angle: 0, length: 2, mu: 0.3 };
    case 'balloon':
      return { id, kind, x: at.x, y: at.y, angle: 0, r: 0.25, w: 0.5, h: 0.5, m: 0.2, e: 0.5, mu: 0.3, fixed: false, v0: 0, v0Angle: 0, spin: 0, lift: 3 };
    case 'magnet':
      return { id, kind, x: at.x, y: at.y, angle: 0, r: 0.15, w: 0.5, h: 0.2, m: 3, e: 0.1, mu: 0.4, fixed: false, v0: 0, v0Angle: 0, spin: 0, strength: 50 };
    case 'conveyor':
      return { id, kind, x: at.x, y: at.y, angle: 0, length: 3, mu: 0.8, belt: 1.5 };
    case 'thruster':
      return { id, kind, body: '', at: { x: 0, y: 0 }, angle: 90, F: 20 };
    case 'motor':
      return { id, kind, body: '', at: { x: 0, y: 0 }, speed: 6, torque: 100 };
    case 'fan':
      return { id, kind, x: at.x, y: at.y, angle: 0, F: 8, reach: 3 };
    case 'spring':
      return { id, kind, a: { world: { x: at.x - 0.5, y: at.y } }, b: { world: { x: at.x + 0.5, y: at.y } }, k: 20, rest: 1, damping: 0 };
    case 'rope':
      return { id, kind, a: { world: { x: at.x, y: at.y + 0.5 } }, b: { world: { x: at.x, y: at.y - 0.5 } }, length: 1 };
    case 'rod':
      return { id, kind, a: { world: { x: at.x, y: at.y + 0.5 } }, b: { world: { x: at.x, y: at.y - 0.5 } } };
    case 'pulley':
      return { id, kind, x: at.x, y: at.y, r: 0.15, a: { world: { x: at.x - 0.15, y: at.y - 1 } }, b: { world: { x: at.x + 0.15, y: at.y - 1 } } };
    case 'pin':
      return { id, kind, body: '', at: { x: 0, y: 0 } };
    case 'push':
      return { id, kind, body: '', F: 5, angle: 0, start: 0, duration: 0 };
    case 'probe':
      return { id, kind, body: '', ref: 'center' };
    case 'gate':
      return { id, kind, x: at.x, y: at.y, angle: 90, length: 0.6 };
  }
}

// ─── Reading saved setups ─────────────────────────────────────────────

const num = (v: unknown, def: number, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def);
const vec = (v: unknown, def: Vec): Vec => {
  const o = v as Partial<Vec> | null;
  return o && typeof o === 'object' ? { x: num(o.x, def.x, -1000, 1000), y: num(o.y, def.y, -1000, 1000) } : def;
};
const str = (v: unknown) => (typeof v === 'string' ? v : '');
const KINDS = new Set<Kind>(['ball', 'block', 'cart', 'ramp', 'platform', 'spring', 'rope', 'rod', 'pulley', 'pin', 'push', 'probe', 'gate', 'balloon', 'magnet', 'conveyor', 'thruster', 'motor', 'fan']);

function readEnd(raw: unknown, bodies: Set<string>, fallback: Vec): End | null {
  const o = raw as Record<string, unknown> | null;
  if (!o || typeof o !== 'object') return { world: fallback };
  if (typeof o.body === 'string') return bodies.has(o.body) ? { body: o.body, at: vec(o.at, { x: 0, y: 0 }) } : null;
  return { world: vec(o.world, fallback) };
}

/** One saved element, repaired: missing numbers get everyday values, out-of-range ones are held in range. Null if it can't be used. */
function readEl(raw: unknown, bodies: Set<string>): El | null {
  const o = raw as Record<string, unknown> | null;
  if (!o || typeof o !== 'object' || !KINDS.has(o.kind as Kind) || typeof o.id !== 'string' || !o.id) return null;
  const kind = o.kind as Kind;
  const base = makeEl(kind, vec({ x: o.x, y: o.y }, { x: 0, y: 1 }), []);
  const id = o.id;
  const off = o.off === true ? { off: true } : {};
  switch (base.kind) {
    case 'ball':
    case 'block':
    case 'cart':
    case 'balloon':
    case 'magnet':
      return {
        ...base,
        id,
        x: num(o.x, base.x, -1000, 1000),
        y: num(o.y, base.y, -1000, 1000),
        angle: num(o.angle, 0, -3600, 3600),
        r: num(o.r, base.r, 0.02, 20),
        w: num(o.w, base.w, 0.04, 40),
        h: num(o.h, base.h, 0.04, 40),
        m: num(o.m, base.m, 0.01, 10000),
        e: num(o.e, base.e, 0, 1),
        mu: num(o.mu, base.mu, 0, 2),
        fixed: o.fixed === true,
        v0: num(o.v0, 0, 0, 500),
        v0Angle: num(o.v0Angle, 0, -360, 360),
        spin: num(o.spin, 0, -500, 500),
        ...(typeof o.color === 'string' ? { color: o.color } : {}),
        ...(MATERIALS.some((m) => m.id === o.mat) ? { mat: o.mat as MaterialId } : {}),
        ...(base.kind === 'balloon' ? { lift: num(o.lift, base.lift!, 0, 100000) } : {}),
        ...(base.kind === 'magnet' ? { strength: num(o.strength, base.strength!, 0, 100000), ...(o.repel === true ? { repel: true } : {}), ...off } : {}),
      };
    case 'ramp':
    case 'platform':
    case 'conveyor':
      return { ...base, id, ...(base.kind === 'conveyor' ? { belt: num(o.belt, base.belt!, -50, 50), ...off } : {}), angle: num(o.angle, base.angle, base.kind === 'ramp' ? 1 : -180, base.kind === 'ramp' ? 85 : 180), length: num(o.length, base.length, 0.1, 200), mu: num(o.mu, base.mu, 0, 2), ...(o.flip === true ? { flip: true } : {}) };
    case 'spring': {
      const a = readEnd(o.a, bodies, { x: -0.5, y: 1 });
      const b = readEnd(o.b, bodies, { x: 0.5, y: 1 });
      return a && b ? { ...base, id, a, b, k: num(o.k, base.k, 0.1, 100000), rest: num(o.rest, base.rest, 0.01, 200), damping: num(o.damping, 0, 0, 1000) } : null;
    }
    case 'rope': {
      const a = readEnd(o.a, bodies, { x: 0, y: 1.5 });
      const b = readEnd(o.b, bodies, { x: 0, y: 0.5 });
      return a && b ? { ...base, id, a, b, length: num(o.length, base.length, 0.02, 200) } : null;
    }
    case 'rod': {
      const a = readEnd(o.a, bodies, { x: 0, y: 1.5 });
      const b = readEnd(o.b, bodies, { x: 0, y: 0.5 });
      return a && b ? { ...base, id, a, b } : null;
    }
    case 'pulley': {
      const a = readEnd(o.a, bodies, { x: -0.15, y: 0 });
      const b = readEnd(o.b, bodies, { x: 0.15, y: 0 });
      return a && b && 'body' in a && 'body' in b ? { ...base, id, x: num(o.x, base.x, -1000, 1000), y: num(o.y, base.y, -1000, 1000), r: num(o.r, base.r, 0.02, 5), a, b } : null;
    }
    case 'pin':
      return bodies.has(str(o.body)) ? { ...base, id, body: str(o.body), at: vec(o.at, { x: 0, y: 0 }) } : null;
    case 'push':
      return bodies.has(str(o.body)) ? { ...base, id, body: str(o.body), F: num(o.F, base.F, 0, 100000), angle: num(o.angle, 0, -360, 360), start: num(o.start, 0, 0, 1e9), duration: num(o.duration, 0, 0, 600), ...off } : null;
    case 'thruster':
      return bodies.has(str(o.body)) ? { ...base, id, body: str(o.body), at: vec(o.at, { x: 0, y: 0 }), angle: num(o.angle, base.angle, -360, 360), F: num(o.F, base.F, 0, 100000), ...off } : null;
    case 'motor':
      return bodies.has(str(o.body)) ? { ...base, id, body: str(o.body), at: vec(o.at, { x: 0, y: 0 }), speed: num(o.speed, base.speed, -200, 200), torque: num(o.torque, base.torque, 0, 1e6), ...off } : null;
    case 'fan':
      return { ...base, id, angle: num(o.angle, 0, -360, 360), F: num(o.F, base.F, 0, 100000), reach: num(o.reach, base.reach, 0.2, 100), ...off };
    case 'probe':
      return bodies.has(str(o.body)) ? { ...base, id, body: str(o.body), ref: o.ref === 'bottom' ? 'bottom' : 'center', ...(Array.isArray(o.show) ? { show: CHANNEL_KEYS.filter((k) => (o.show as unknown[]).includes(k)) } : {}), ...(CHANNEL_KEYS.includes(o.graph as ChannelKey) ? { graph: o.graph as ChannelKey } : {}) } : null;
    case 'gate':
      return { ...base, id, angle: num(o.angle, base.angle, -180, 180), length: num(o.length, base.length, 0.05, 50) };
  }
}

/** A saved setup, repaired and ready to build. Anything unreadable becomes an empty stage. */
export function normalizeSetup(raw: unknown): Setup {
  const o = raw as Partial<Setup> | null;
  if (!o || typeof o !== 'object') return structuredClone(EMPTY_SETUP);
  const w = (o.world ?? {}) as Partial<WorldSettings>;
  const world: WorldSettings = { g: num(w.g, 9.8, 0, 50), air: num(w.air, 0, 0, 1), ground: w.ground !== false, groundMu: num(w.groundMu, 0.3, 0, 2), ...(MAPS.some((m) => m.id === w.map) ? { map: w.map } : {}) };
  const list = Array.isArray(o.els) ? o.els.slice(0, MAX_ELS) : [];
  // Bodies first, so connectors and probes can check what they're attached to.
  const seen = new Set<string>();
  const bodies = new Set<string>();
  for (const r of list) {
    const k = (r as { kind?: string; id?: string } | null)?.kind;
    const id = (r as { id?: string } | null)?.id;
    if (k && BODIES.has(k) && typeof id === 'string') bodies.add(id);
  }
  const els: El[] = [];
  for (const r of list) {
    const el = readEl(r, bodies);
    if (!el || seen.has(el.id)) continue;
    seen.add(el.id);
    els.push(el);
  }
  const st = o.starter as { id?: unknown; params?: unknown } | undefined;
  const params: Record<string, number> = {};
  if (st && typeof st.id === 'string' && st.params && typeof st.params === 'object') {
    for (const [k, v] of Object.entries(st.params as Record<string, unknown>)) if (typeof v === 'number' && Number.isFinite(v)) params[k] = v;
  }
  const laws = readLaws(o.laws, els);
  return { v: 1, world, els, ...(st && typeof st.id === 'string' ? { starter: { id: st.id, params } } : {}), ...(laws ? { laws } : {}) };
}

/** The changeable laws: what each element's key ends with (laws.ts LAWS). */
const LAW_ENDS: Record<string, string[]> = { ball: ['W', 'drag'], block: ['W', 'drag'], cart: ['W', 'drag'], spring: ['F'], push: ['F'] };

/** Rewritten laws kept only for elements that are still there, and only as short text. */
function readLaws(raw: unknown, els: El[]): Record<string, string> | null {
  if (!raw || typeof raw !== 'object') return null;
  const out: Record<string, string> = {};
  for (const [key, text] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof text !== 'string' || !text.trim() || text.length > 200) continue;
    const [id, law] = key.split(':');
    const ok = id === 'world' ? law === 'g' : LAW_ENDS[els.find((e) => e.id === id)?.kind ?? '']?.includes(law);
    if (ok) out[key] = text;
  }
  return Object.keys(out).length ? out : null;
}

/** Takes an element out, along with anything attached to it (its springs, ropes, pins, pushes and probes). */
export function removeEl(setup: Setup, id: string): Setup {
  const gone = (e: El) => {
    if (e.id === id) return true;
    if (onBody(e)) return e.body === id;
    if (isConnector(e)) return ('body' in e.a && e.a.body === id) || ('body' in e.b && e.b.body === id);
    return false;
  };
  const els = setup.els.filter((e) => !gone(e));
  const left = new Set(els.map((e) => e.id));
  const laws = setup.laws && Object.fromEntries(Object.entries(setup.laws).filter(([k]) => k.startsWith('world:') || left.has(k.split(':')[0])));
  const { laws: _old, ...rest } = setup;
  return { ...rest, els, ...(laws && Object.keys(laws).length ? { laws } : {}) };
}
