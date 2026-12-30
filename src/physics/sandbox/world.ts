/**
 * Runs a sandbox setup (model.ts) in Planck, the Box2D physics engine.
 *
 * Planck is passed in rather than imported, so the window can load it only
 * when a sandbox opens (`import('planck')`), and tests can hand it straight in.
 *
 * Accuracy, so starters agree with the solvers (see presets.ts):
 * - Planck moves bodies with semi-implicit Euler, which drifts by a·t·dt/2.
 *   `prime` fixes that: one trial step measures each body's acceleration, then
 *   time rewinds and every velocity starts half a step back. Positions are then
 *   exact whenever the forces hold steady, as they do in free fall, on a ramp
 *   or across an Atwood machine.
 * - So the velocity Planck stores is half a step behind. `frame()` reports the
 *   true one: stored + a·dt/2.
 * - `lastStep` keeps what each body did in the latest step (where it started,
 *   its true velocity, its acceleration), so probes.ts can find the exact
 *   moment something crossed a line inside a step.
 *
 * Forces Planck doesn't know about (springs, pushes, air drag, a changed
 * weight) are added by hand before each step, through `forceOf`, so an edited
 * law (see `Laws`) changes the one path every run uses.
 */
import type * as PlanckNS from 'planck';
import { compileLaws } from './laws';
import {
  isBar,
  isBody,
  isConnector,
  isRound,
  isSurface,
  onBody,
  platformEnds,
  rampCorners,
  type SurfaceEl,
  toWorld,
  FAN_WIDE,
  MAGNET_NEAR,
  PLATFORM_THICK,
  ROOM,
  type BodyEl,
  type El,
  type End,
  type Setup,
  type SpringEl,
  type Vec,
  type WorldSettings,
} from './model';

export type Planck = typeof PlanckNS;
type PBody = PlanckNS.Body;
type PJoint = PlanckNS.Joint;

/** One law, given its letters, gives a force's size in newtons (or g, for 'world:g'). */
export type LawFn = (scope: Record<string, number>) => number;
/**
 * Laws that replace the usual ones, keyed by element and law:
 * - `world:g` with { g, t } gives gravity;
 * - `<body>:W` with { m, g, t, y } gives a body's weight, pulling down;
 * - `<body>:drag` with { k, v, m, t } gives air drag, against the motion;
 * - `<spring>:F` with { k, L_0, x, t } gives the pull of a spring, positive when stretched;
 * - `<push>:F` with { F, t } gives a push's size.
 */
export type Laws = Partial<Record<string, LawFn>>;

export interface WorldOptions {
  /** Seconds per step: 1/240 to play with, 1/960 when a starter acts out a solver. */
  dt?: number;
  /** Laws to use instead of the setup's own rewritten ones (`setup.laws`). */
  laws?: Laws;
  /** The clock at the start (a run rebuilt mid-way keeps its time). */
  t0?: number;
}

/** A body's true state at a moment. Angles in radians here. */
export interface BodyState {
  x: number;
  y: number;
  angle: number;
  vx: number;
  vy: number;
  /** Spin, rad/s. */
  w: number;
  ax: number;
  ay: number;
}

export interface Frame {
  t: number;
  bodies: Record<string, BodyState>;
  /** Pull in each rope, rod and pulley rope, and each spring's force (N, positive = pulling in). */
  pull: Record<string, number>;
  /** Each spring's length now. */
  length: Record<string, number>;
}

/** What a body did across the latest step, for finding crossings inside it. */
export interface StepInfo {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ax: number;
  ay: number;
  /** It touched something new this step, so its path bent: crossings may lie a little past the step. */
  hit: boolean;
}

export interface Snapshot {
  t: number;
  /** The setup then: held things moved mid-run (moveStill) go back where they were. */
  setup?: Setup;
  bodies: Record<string, { x: number; y: number; angle: number; vx: number; vy: number; w: number; ax: number; ay: number; alpha: number }>;
}

export const DT_PLAY = 1 / 240;
export const DT_EXACT = 1 / 960;
const VEL_ITERS = 20;
const POS_ITERS = 10;
const MAX_EFFORT = 40;
/** The fastest a held thing follows the pointer, m/s. */
const SLIDE_MAX = 25;
const GROUND_HALF = 2000;
/**
 * How far Planck lets resting things sink into each other before it pushes
 * them apart. Its own 5 mm shows when zoomed in (a ball that landed hard sits
 * lower than one put down gently), so the sandbox uses less.
 */
export const SLOP = 0.001;
/**
 * Planck keeps a skin this thick (always two slops) round everything but
 * circles, and rests things on their skins. So shapes are built smaller by it
 * (inset), and what touches is exactly what's drawn, to within the slop.
 * A shape thinner than two skins keeps a sliver.
 */
const SKIN = 2 * SLOP;
/** Overlapping by more than this, things are being squashed. */
const DEEP = 3 * SLOP;
const inset = (half: number) => Math.max(half - SKIN, half * 0.25);

type Role = { role: 'body'; id: string; mu: number; e: number; cart: boolean; own?: boolean } | { role: 'surface'; id: string; mu: number; belt?: number };

/**
 * Box2D only bounces hits faster than a threshold (1 m/s by default, which
 * kills small bounces). But a body resting on something seems to hit it at g·dt
 * every step, since gravity acts before the contact does, so too low a
 * threshold makes resting bouncy things jiggle. Each step sets it just above
 * that. The setting is shared by every world, which is fine: steps don't overlap.
 */
function bounceThreshold(P: Planck, g: number, dt: number) {
  P.Settings.linearSlop = SLOP;
  P.Settings.velocityThreshold = Math.max(0.02, 2.5 * Math.abs(g) * dt);
}

/** The contact rule: a surface's own friction against a body, unless the body is made of a material (`own`); between two bodies, the average. Carts roll, so they feel none. */
export function contactRule(a: Role, b: Role): { mu: number; e: number } {
  if (a.role === 'surface' && b.role === 'surface') return { mu: 0, e: 0 };
  if (a.role === 'body' && b.role === 'body') return { mu: a.cart || b.cart ? 0 : (a.mu + b.mu) / 2, e: (a.e + b.e) / 2 };
  const body = (a.role === 'body' ? a : b) as Extract<Role, { role: 'body' }>;
  const surf = a.role === 'surface' ? a : b;
  return { mu: body.cart ? 0 : body.own ? body.mu : surf.mu, e: body.e };
}

/**
 * Where a pulley's rope leaves its wheel for one end: the tangent point on the
 * wheel's outer side, so the rope runs over the top. `left` is true for the end
 * that's further left.
 */
export function pulleyTangent(c: Vec, r: number, p: Vec, left: boolean): Vec {
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  const d = Math.hypot(dx, dy);
  if (d <= r) return { x: c.x + (left ? -r : r), y: c.y };
  const phi = Math.atan2(dy, dx);
  const beta = Math.acos(r / d);
  const a = left ? phi - beta : phi + beta;
  return { x: c.x + r * Math.cos(a), y: c.y + r * Math.sin(a) };
}

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

export class SandboxWorld {
  readonly P: Planck;
  /** The setup it was built from, with held things where they've been moved to mid-run (moveStill). */
  setup: Setup;
  readonly dt: number;
  laws: Laws;
  t: number;
  readonly world: PlanckNS.World;
  private readonly ground: PBody;
  /** Bodies by element id. */
  readonly bodies = new Map<string, PBody>();
  private readonly els = new Map<string, El>();
  private readonly joints = new Map<string, PJoint>();
  /** Joints made since the last step: Planck can't say what they pull until they've been through one. */
  private readonly unstepped = new Set<string>();
  /** Ramps' and platforms' bodies, with the element as built (a ramp's shape is placed in world points, so a move is an offset from there). */
  private readonly surfaces = new Map<string, { body: PBody; base: El }>();
  /** The hand holding moving bodies mid-run (grab): one joint a body, each held `off` from the pointer. */
  private hands: { id: string; joint: PlanckNS.MouseJoint; off: Vec }[] = [];
  /** Bodies being turned by hand (turn): how fast, rad/s. */
  private readonly turning = new Map<string, number>();
  /** Each moving body's acceleration over the latest step (x, y, spin). */
  private readonly acc = new Map<string, { x: number; y: number; w: number }>();
  /**
   * Pairs of things pushing on each other ("ball1|ground") in the step being
   * taken, and in the one before. A body is hit when a pair starts pushing that
   * wasn't: that's a landing or a bump, even inside Planck's thin skin where
   * the two never stopped "touching".
   */
  private pushing = new Set<string>();
  private pushedBefore = new Set<string>();
  /** Things being squashed together: when they last were, and how many times harder than usual they're worked on. */
  private readonly squashed = new Map<string, { t: number; effort: number }>();
  /** Things on their way somewhere (slide): where to, when they were last sent, and the directions they're blocked in. */
  private readonly slides = new Map<string, { x: number; y: number; t: number; into: Vec[] }>();
  lastStep = new Map<string, StepInfo>();

  constructor(P: Planck, setup: Setup, opts: WorldOptions = {}) {
    this.P = P;
    this.setup = setup;
    this.dt = opts.dt ?? DT_PLAY;
    // The laws the student rewrote in a linked Formula window (laws.ts), unless the caller brings its own.
    this.laws = opts.laws ?? compileLaws(setup);
    this.t = opts.t0 ?? 0;
    const w = setup.world;
    this.world = new P.World({ gravity: { x: 0, y: -w.g }, allowSleep: false });
    this.solveHarder();
    this.ground = this.world.createBody();
    // Shapes take their skin from this when they're made. (Shared by every world, like the bounce threshold.)
    P.Settings.linearSlop = SLOP;
    this.addGround(w);
    for (const el of setup.els) this.els.set(el.id, el);
    for (const el of setup.els) if (isBody(el)) this.addBody(el);
    for (const el of setup.els) this.addSurfaceOrJoint(el);

    this.world.on('pre-solve', (contact) => {
      const a = contact.getFixtureA().getUserData() as Role | null;
      const b = contact.getFixtureB().getUserData() as Role | null;
      if (!a || !b) return;
      const r = contactRule(a, b);
      contact.setFriction(r.mu);
      // Squashed things don't bounce: a hair's bounce off the wall would mean the wall isn't holding them.
      contact.setRestitution(this.isSquashed(a.id) || this.isSquashed(b.id) || onWheels(contact, a, b) ? 0 : r.e);
      const belt = (a.role === 'surface' && a.belt) || (b.role === 'surface' && b.belt);
      if (belt) contact.setTangentSpeed(belt);
    });
    this.world.on('post-solve', (contact, impulse) => {
      if (!impulse.normalImpulses.some((x) => x > 1e-12)) return;
      const a = contact.getFixtureA().getUserData() as Role | null;
      const b = contact.getFixtureB().getUserData() as Role | null;
      if (a && b) this.pushing.add(a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`);
    });
    this.prime();
  }

  /** The ground, and the Room's walls and ceiling (thick, so nothing squeezes through). */
  private addGround(w: WorldSettings) {
    const P = this.P;
    const role = (id: string) => ({ friction: w.groundMu, userData: { role: 'surface', id, mu: w.groundMu } satisfies Role });
    if (w.ground) this.ground.createFixture(new P.Edge({ x: -GROUND_HALF, y: -SKIN }, { x: GROUND_HALF, y: -SKIN }), role('ground'));
    if (w.map === 'room') {
      const { half, height } = ROOM;
      const T = 5;
      const mid = { x: 0, y: height / 2 };
      this.ground.createFixture(new P.Box(T, height / 2 + 2 * T, { x: -half - T - SKIN, y: mid.y }, 0), role('wall'));
      this.ground.createFixture(new P.Box(T, height / 2 + 2 * T, { x: half + T + SKIN, y: mid.y }, 0), role('wall'));
      this.ground.createFixture(new P.Box(half + 2 * T, T, { x: 0, y: height + T + SKIN }, 0), role('ceiling'));
    }
  }

  /** A body's shape, sized and weighted from its numbers. */
  private addShape(body: PBody, b: BodyEl) {
    const P = this.P;
    const shape = isRound(b) ? new P.Circle(b.r) : new P.Box(inset(b.w / 2), inset(b.h / 2));
    body.createFixture(shape, { density: 1, friction: b.mu, restitution: b.e, userData: { role: 'body', id: b.id, mu: b.mu, e: b.e, cart: b.kind === 'cart', ...(b.mat ? { own: true } : {}) } satisfies Role });
    this.weigh(body, b);
  }

  /** A body's mass, and how hard it is to turn: a solid disc or box of its full size. */
  private weigh(body: PBody, b: BodyEl) {
    if (body.isDynamic()) body.setMassData({ mass: b.m, center: { x: 0, y: 0 }, I: isRound(b) ? (b.m * b.r * b.r) / 2 : (b.m * (b.w * b.w + b.h * b.h)) / 12 });
  }

  private addBody(b: BodyEl) {
    const body = this.world.createBody({
      type: b.fixed ? 'static' : 'dynamic',
      position: { x: b.x, y: b.y },
      angle: rad(b.angle),
      bullet: !b.fixed && b.v0 > 20,
    });
    this.addShape(body, b);
    if (!b.fixed) {
      body.setLinearVelocity({ x: b.v0 * Math.cos(rad(b.v0Angle)), y: b.v0 * Math.sin(rad(b.v0Angle)) });
      body.setAngularVelocity(b.spin);
      if (this.laws[`${b.id}:W`]) body.setGravityScale(0);
    }
    this.bodies.set(b.id, body);
  }

  /** The Planck body and world point for a connector's end (the ground for a fixed point). */
  private endOf(end: End): { body: PBody; at: Vec } | null {
    if ('world' in end) return { body: this.ground, at: end.world };
    const el = this.els.get(end.body);
    const body = this.bodies.get(end.body);
    return el && isBody(el) && body ? { body, at: toWorld(el, end.at) } : null;
  }

  /**
   * Every joint has `collideConnected`: things joined still bump into each other.
   * A fixed point in the air belongs to the ground's body, so without it a ball
   * on a rope (or in the hand) would fall through the floor.
   */
  private addSurfaceOrJoint(el: El) {
    const P = this.P;
    this.unstepped.add(el.id);
    switch (el.kind) {
      case 'ramp': {
        const body = this.world.createBody();
        body.createFixture(new P.Polygon(rampShape(el)), { friction: el.mu, userData: { role: 'surface', id: el.id, mu: el.mu } satisfies Role });
        this.surfaces.set(el.id, { body, base: el });
        break;
      }
      case 'platform':
      case 'conveyor': {
        const [a, b] = platformEnds(el);
        const body = this.world.createBody({ position: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, angle: rad(el.angle) });
        body.createFixture(new P.Box(inset(el.length / 2), inset(PLATFORM_THICK / 2)), { friction: el.mu, userData: { role: 'surface', id: el.id, mu: el.mu, ...(el.belt && !el.off ? { belt: el.belt } : {}) } satisfies Role });
        this.surfaces.set(el.id, { body, base: el });
        break;
      }
      case 'rope': {
        const a = this.endOf(el.a);
        const b = this.endOf(el.b);
        if (!a || !b || a.body === b.body) break;
        this.joints.set(
          el.id,
          this.world.createJoint(new P.RopeJoint({ bodyA: a.body, bodyB: b.body, localAnchorA: a.body.getLocalPoint(a.at), localAnchorB: b.body.getLocalPoint(b.at), maxLength: Math.max(0.02, el.length), collideConnected: true }))!,
        );
        break;
      }
      case 'rod': {
        const a = this.endOf(el.a);
        const b = this.endOf(el.b);
        if (!a || !b || a.body === b.body) break;
        this.joints.set(el.id, this.world.createJoint(new P.DistanceJoint({ collideConnected: true }, a.body, b.body, a.at, b.at))!);
        break;
      }
      case 'pin':
      case 'motor': {
        const body = this.bodies.get(el.body);
        const owner = this.els.get(el.body);
        if (!body || !owner || !isBody(owner)) break;
        this.joints.set(el.id, this.world.createJoint(new P.RevoluteJoint({ collideConnected: true, ...(el.kind === 'motor' ? { enableMotor: !el.off, motorSpeed: el.speed, maxMotorTorque: el.torque } : {}) }, this.ground, body, toWorld(owner, el.at)))!);
        break;
      }
      case 'pulley': {
        const a = this.endOf(el.a);
        const b = this.endOf(el.b);
        if (!a || !b || a.body === b.body) break;
        const c = { x: el.x, y: el.y };
        const aLeft = a.at.x <= b.at.x;
        const ga = pulleyTangent(c, el.r, a.at, aLeft);
        const gb = pulleyTangent(c, el.r, b.at, !aLeft);
        this.joints.set(el.id, this.world.createJoint(new P.PulleyJoint({ collideConnected: true }, a.body, b.body, ga, gb, a.at, b.at, 1))!);
        break;
      }
      default:
        break;
    }
  }

  /** Gravity now, through its law if it's been changed. */
  gravity(t = this.t): number {
    const g = this.setup.world.g;
    const law = this.laws['world:g'];
    return law ? law({ g, t }) : g;
  }

  /** A spring's length, stretch rate and ends right now. */
  private springNow(s: SpringEl) {
    const a = this.endOf(s.a);
    const b = this.endOf(s.b);
    if (!a || !b) return null;
    // The ends move with their bodies: work them out from the bodies now, not the setup.
    const qa = 'world' in s.a ? s.a.world : this.bodyPoint(s.a.body, s.a.at);
    const qb = 'world' in s.b ? s.b.world : this.bodyPoint(s.b.body, s.b.at);
    const dx = qb.x - qa.x;
    const dy = qb.y - qa.y;
    const len = Math.hypot(dx, dy) || 1e-9;
    const ux = dx / len;
    const uy = dy / len;
    const va = this.pointVelocity(a.body, qa);
    const vb = this.pointVelocity(b.body, qb);
    const rate = (vb.x - va.x) * ux + (vb.y - va.y) * uy;
    return { a, b, qa, qb, len, ux, uy, rate };
  }

  /** A point on a body (in the body's own frame) where it is now. */
  private bodyPoint(id: string, at: Vec): Vec {
    const body = this.bodies.get(id)!;
    const p = body.getWorldPoint(at);
    return { x: p.x, y: p.y };
  }

  /** How fast a point on a body moves, using true velocities. */
  private pointVelocity(body: PBody, p: Vec): Vec {
    if (!body.isDynamic()) return { x: 0, y: 0 };
    const v = this.trueVelocity(body);
    const c = body.getPosition();
    return { x: v.vx - v.w * (p.y - c.y), y: v.vy + v.w * (p.x - c.x) };
  }

  private trueVelocity(body: PBody): { vx: number; vy: number; w: number } {
    const id = this.idOf(body);
    const v = body.getLinearVelocity();
    const a = (id && this.acc.get(id)) || { x: 0, y: 0, w: 0 };
    const h = this.dt / 2;
    return { vx: v.x + a.x * h, vy: v.y + a.y * h, w: body.getAngularVelocity() + a.w * h };
  }

  private readonly ids = new Map<PBody, string>();
  private idOf(body: PBody): string | undefined {
    if (!this.ids.size) for (const [id, b] of this.bodies) this.ids.set(b, id);
    return this.ids.get(body);
  }

  /** A spring's force right now: positive pulls its ends together. */
  springForce(s: SpringEl, len: number, rate: number, t = this.t): number {
    const law = this.laws[`${s.id}:F`];
    const hooke = law ? law({ k: s.k, L_0: s.rest, x: len, t }) : s.k * (len - s.rest);
    return hooke + s.damping * rate;
  }

  /** Adds every force Planck doesn't do itself, for the step about to be taken. */
  private applyForces() {
    const t = this.t;
    const g = this.gravity(t);
    this.world.setGravity({ x: 0, y: -g });
    const air = this.setup.world.air;
    for (const el of this.setup.els) {
      if (isBody(el)) {
        const body = this.bodies.get(el.id);
        if (el.kind === 'magnet' && !el.off) this.applyMagnet(el);
        if (!body || !body.isDynamic()) continue;
        if (el.lift) body.applyForceToCenter({ x: 0, y: el.lift }, true);
        const wLaw = this.laws[`${el.id}:W`];
        if (wLaw) body.applyForceToCenter({ x: 0, y: -wLaw({ m: el.m, g, t, y: body.getPosition().y }) }, true);
        const dLaw = this.laws[`${el.id}:drag`];
        if (air > 0 || dLaw) {
          const v = this.trueVelocity(body);
          const speed = Math.hypot(v.vx, v.vy);
          if (speed > 1e-9) {
            const F = dLaw ? dLaw({ k: air, v: speed, m: el.m, t }) : air * speed * speed;
            body.applyForceToCenter({ x: (-F * v.vx) / speed, y: (-F * v.vy) / speed }, true);
          }
        }
      } else if (el.kind === 'spring') {
        const s = this.springNow(el);
        if (!s) continue;
        const F = this.springForce(el, s.len, s.rate, t);
        // Positive F pulls a toward b and b toward a.
        if (s.a.body.isDynamic()) s.a.body.applyForce({ x: F * s.ux, y: F * s.uy }, s.qa, true);
        if (s.b.body.isDynamic()) s.b.body.applyForce({ x: -F * s.ux, y: -F * s.uy }, s.qb, true);
      } else if (el.kind === 'push') {
        const body = this.bodies.get(el.body);
        if (el.off || !body || !body.isDynamic() || !pushOn(el, t, this.dt)) continue;
        const law = this.laws[`${el.id}:F`];
        const F = law ? law({ F: el.F, t }) : el.F;
        body.applyForceToCenter({ x: F * Math.cos(rad(el.angle)), y: F * Math.sin(rad(el.angle)) }, true);
      } else if (el.kind === 'thruster') {
        const body = this.bodies.get(el.body);
        if (el.off || !body || !body.isDynamic()) continue;
        const a = body.getAngle() + rad(el.angle);
        body.applyForce({ x: el.F * Math.cos(a), y: el.F * Math.sin(a) }, body.getWorldPoint(el.at), true);
      } else if (el.kind === 'fan' && !el.off) {
        const u = { x: Math.cos(rad(el.angle)), y: Math.sin(rad(el.angle)) };
        for (const [, body] of this.dynamicBodies()) {
          const p = body.getPosition();
          const d = { x: p.x - el.x, y: p.y - el.y };
          const along = d.x * u.x + d.y * u.y;
          const across = Math.abs(d.x * u.y - d.y * u.x);
          if (along > 0 && along <= el.reach && across <= FAN_WIDE / 2) body.applyForceToCenter({ x: el.F * u.x, y: el.F * u.y }, true);
        }
      }
    }
  }

  /**
   * One magnet's force on every steel thing and every other magnet: strength/d²,
   * between their middles, and as much back on the magnet (Newton's third law).
   */
  private applyMagnet(m: BodyEl) {
    const me = this.bodies.get(m.id)!;
    const p = me.getPosition();
    for (const el of this.setup.els) {
      if (el.id === m.id || !isBody(el) || !(el.kind === 'magnet' || el.mat === 'steel')) continue;
      const it = this.bodies.get(el.id)!;
      const q = it.getPosition();
      const dx = p.x - q.x;
      const dy = p.y - q.y;
      const d = Math.hypot(dx, dy);
      if (d < 1e-6) continue;
      const F = ((m.repel ? -1 : 1) * (m.strength ?? 0)) / Math.max(d, MAGNET_NEAR) ** 2;
      const f = { x: (F * dx) / d, y: (F * dy) / d };
      if (it.isDynamic()) it.applyForceToCenter(f, true);
      if (me.isDynamic()) me.applyForceToCenter({ x: -f.x, y: -f.y }, true);
    }
  }

  private isSquashed(id: string) {
    const q = this.squashed.get(id);
    return !!q && this.t - q.t < 0.1;
  }

  private dynamicBodies(): [string, PBody][] {
    return [...this.bodies].filter(([, b]) => b.isDynamic());
  }

  /**
   * Starts every velocity half a step back, so positions come out exact (see
   * the top of this file). Called when the world is built and after any edit.
   */
  prime() {
    const list = this.dynamicBodies();
    const s0 = list.map(([, b]) => ({ p: b.getPosition().clone(), a: b.getAngle(), v: b.getLinearVelocity().clone(), w: b.getAngularVelocity() }));
    for (const [id] of list) this.acc.set(id, { x: 0, y: 0, w: 0 });
    this.pushing = new Set();
    this.applyForces();
    bounceThreshold(this.P, this.gravity(), this.dt);
    this.world.step(this.dt, VEL_ITERS, POS_ITERS);
    this.unstepped.clear();
    // What was already pushing at the start isn't a hit.
    this.pushedBefore = this.pushing;
    const dt = this.dt;
    list.forEach(([id, b], i) => {
      const a = { x: (b.getLinearVelocity().x - s0[i].v.x) / dt, y: (b.getLinearVelocity().y - s0[i].v.y) / dt, w: (b.getAngularVelocity() - s0[i].w) / dt };
      this.acc.set(id, a);
      b.setTransform(s0[i].p, s0[i].a);
      b.setLinearVelocity({ x: s0[i].v.x - (a.x * dt) / 2, y: s0[i].v.y - (a.y * dt) / 2 });
      b.setAngularVelocity(s0[i].w - (a.w * dt) / 2);
    });
  }

  /**
   * Has Planck follow quick things along their whole path (a "bullet"), however
   * they got quick, so they hit what's in the way instead of skipping past it.
   */
  private watchFast(list: [string, PBody][]) {
    for (const [id, b] of list) {
      const el = this.els.get(id) as BodyEl;
      const small = isRound(el) ? el.r : Math.min(el.w, el.h) / 2;
      const reach = isRound(el) ? el.r : Math.hypot(el.w, el.h) / 2;
      const v = b.getLinearVelocity();
      const far = (Math.hypot(v.x, v.y) + Math.abs(b.getAngularVelocity()) * reach) * this.dt;
      const fast = far > Math.min(small / 3, 0.05);
      if (fast !== b.isBullet()) b.setBullet(fast);
    }
  }

  /**
   * Things squashed together hard (a tonne on a small block) need far more
   * rounds of solving than usual to hold. So when two start sinking into each
   * other, the steps after work harder on them, and ease off once it's sorted.
   */
  private watchSquashed() {
    for (const [id, q] of this.squashed) if ((q.effort *= 0.9) < 1) this.squashed.delete(id);
    for (let c = this.world.getContactList(); c; c = c.getNext()) {
      if (!c.isTouching()) continue;
      const m = c.getWorldManifold(null);
      if (!m) continue;
      let deep = 0;
      for (let i = 0; i < m.pointCount; i++) deep = Math.max(deep, -m.separations[i]);
      if (deep <= DEEP) continue;
      const [a, b] = [c.getFixtureA(), c.getFixtureB()];
      const n = { x: m.normal.x, y: m.normal.y };
      for (const [f, side] of [[a, 1], [b, -1]] as const) {
        const { id } = f.getUserData() as Role;
        this.squashed.set(id, { t: this.t, effort: Math.min(MAX_EFFORT, (this.squashed.get(id)?.effort ?? 1) * 4) });
        // Something being slid along (slide) doesn't push on into what it's squashing.
        this.slides.get(id)?.into.push({ x: n.x * side, y: n.y * side });
      }
    }
  }

  /**
   * Planck solves each cluster of touching things by itself, all with the same
   * number of rounds. This gives the clusters with something squashed in them
   * more, and leaves the rest alone. (Planck has no setting for it, so this
   * wraps its solver; `planck` is pinned in package.json.)
   */
  private solveHarder() {
    const solver = (this.world as unknown as { m_solver: { solveIsland(step: Rounds): void; m_bodies: PBody[]; m_contacts: unknown[] } }).m_solver;
    const plain = solver.solveIsland.bind(solver);
    solver.solveIsland = (step) => {
      let effort = 1;
      if (this.squashed.size) for (const b of solver.m_bodies) if (!b.isStatic()) effort = Math.max(effort, this.squashed.get(idOf(b))?.effort ?? 1);
      const { velocityIterations: v, positionIterations: p } = step;
      effort = Math.min(effort, Math.max(1, 400 / (solver.m_contacts.length + 1)));
      step.velocityIterations = v * effort;
      step.positionIterations = p * effort;
      plain(step);
      step.velocityIterations = v;
      step.positionIterations = p;
    };
  }

  /**
   * Moves a held thing or a surface to a place at a real speed, over the next
   * few steps, so it knocks things out of its way and doesn't skip past them.
   */
  private slide(el: BodyEl | SurfaceEl, to: Vec) {
    const body = this.bodies.get(el.id) ?? this.surfaces.get(el.id)?.body;
    if (!body) return;
    if (!body.isKinematic()) body.setType('kinematic');
    this.slides.set(el.id, { x: to.x, y: to.y, t: this.t, into: this.slides.get(el.id)?.into ?? [] });
  }

  /** Before a step: how fast each thing being slid goes. */
  private aimSlides() {
    for (const [id, s] of this.slides) {
      const body = this.bodies.get(id) ?? this.surfaces.get(id)!.body;
      const el = this.els.get(id) as BodyEl | SurfaceEl;
      const d = { x: s.x - el.x, y: s.y - el.y };
      const far = Math.hypot(d.x, d.y);
      // Quick to catch up with the pointer, but never so quick that it's past something in one step.
      const v = Math.min(far / this.dt, Math.max(0.1, far / 0.03), SLIDE_MAX);
      const go = far > 0 ? { x: (d.x / far) * v, y: (d.y / far) * v } : { x: 0, y: 0 };
      for (const n of s.into) {
        const push = go.x * n.x + go.y * n.y;
        if (push > 0) (go.x -= push * n.x), (go.y -= push * n.y);
      }
      s.into = [];
      body.setLinearVelocity(go);
      body.setAngularVelocity(0);
    }
  }

  /** After a step: where they've got to. Done when they're there, or when they're stuck and the pointer has stopped. */
  private endSlides() {
    if (!this.slides.size) return;
    const moved = new Map<string, El>();
    for (const [id, s] of this.slides) {
      const body = this.bodies.get(id) ?? this.surfaces.get(id)!.body;
      const el = this.els.get(id) as BodyEl | SurfaceEl;
      const v = body.getLinearVelocity();
      const now = { ...el, x: el.x + v.x * this.dt, y: el.y + v.y * this.dt } as El;
      const there = Math.hypot(s.x - (now as BodyEl).x, s.y - (now as BodyEl).y) < 1e-5;
      moved.set(id, now);
      this.els.set(id, now);
      if (there || this.t - s.t > 0.5) this.stopSlide(id);
    }
    this.setup = { ...this.setup, els: this.setup.els.map((e) => moved.get(e.id) ?? e) };
    for (const id of moved.keys()) if (!this.slides.has(id) && this.bodies.has(id)) this.refit(id);
  }

  private stopSlide(id: string) {
    if (!this.slides.delete(id)) return;
    (this.bodies.get(id) ?? this.surfaces.get(id)?.body)?.setType('static');
    this.placeStill(this.els.get(id)!);
  }

  /** One step forward. */
  step() {
    const dt = this.dt;
    const list = this.dynamicBodies();
    const before = list.map(([id, b]) => {
      const p = b.getPosition();
      const v = b.getLinearVelocity();
      return { id, x: p.x, y: p.y, vx: v.x, vy: v.y, w: b.getAngularVelocity(), a: this.acc.get(id) ?? { x: 0, y: 0, w: 0 } };
    });
    this.pushing = new Set();
    for (const [id, w] of this.turning) this.bodies.get(id)?.setAngularVelocity(w);
    this.applyForces();
    bounceThreshold(this.P, this.gravity(), this.dt);
    this.watchFast(list);
    this.aimSlides();
    this.world.step(dt, VEL_ITERS, POS_ITERS);
    this.unstepped.clear();
    this.t += dt;
    this.endSlides();
    this.watchSquashed();
    const hits = new Set<string>();
    for (const pair of this.pushing) if (!this.pushedBefore.has(pair)) for (const id of pair.split('|')) hits.add(id);
    this.pushedBefore = this.pushing;
    const info = new Map<string, StepInfo>();
    list.forEach(([id, b], i) => {
      const s = before[i];
      const v = b.getLinearVelocity();
      const stepA = { x: (v.x - s.vx) / dt, y: (v.y - s.vy) / dt, w: (b.getAngularVelocity() - s.w) / dt };
      // A new touch bends the path mid-step: keep the last smooth acceleration for it.
      const hit = hits.has(id);
      const a = hit ? s.a : stepA;
      info.set(id, { x: s.x, y: s.y, vx: s.vx + (a.x * dt) / 2, vy: s.vy + (a.y * dt) / 2, ax: a.x, ay: a.y, hit });
      this.acc.set(id, hit ? { x: s.a.x, y: s.a.y, w: s.a.w } : stepA);
    });
    this.lastStep = info;
  }

  /** Steps until the clock reaches `t` (to the nearest step). */
  runTo(t: number) {
    while (this.t < t - this.dt / 2) this.step();
  }

  /** Everything's true state now. */
  frame(): Frame {
    const bodies: Record<string, BodyState> = {};
    for (const [id, b] of this.bodies) {
      const p = b.getPosition();
      const v = b.isDynamic() ? this.trueVelocity(b) : { vx: 0, vy: 0, w: 0 };
      const a = (b.isDynamic() && this.acc.get(id)) || { x: 0, y: 0 };
      bodies[id] = { x: p.x, y: p.y, angle: b.getAngle(), vx: v.vx, vy: v.vy, w: v.w, ax: a.x, ay: a.y };
    }
    const pull: Record<string, number> = {};
    const length: Record<string, number> = {};
    for (const [id, j] of this.joints) {
      const el = this.els.get(id);
      if (el?.kind === 'pin' || el?.kind === 'motor') continue;
      pull[id] = this.unstepped.has(id) ? 0 : j.getReactionForce(1 / this.dt).length();
    }
    for (const el of this.setup.els) {
      if (el.kind !== 'spring') continue;
      const s = this.springNow(el);
      if (!s) continue;
      length[el.id] = s.len;
      pull[el.id] = this.springForce(el, s.len, s.rate);
    }
    return { t: this.t, bodies, pull, length };
  }

  snapshot(): Snapshot {
    const bodies: Snapshot['bodies'] = {};
    for (const [id, b] of this.bodies) {
      const p = b.getPosition();
      const v = b.getLinearVelocity();
      const a = this.acc.get(id) ?? { x: 0, y: 0, w: 0 };
      bodies[id] = { x: p.x, y: p.y, angle: b.getAngle(), vx: v.x, vy: v.y, w: b.getAngularVelocity(), ax: a.x, ay: a.y, alpha: a.w };
    }
    return { t: this.t, bodies, setup: this.setup };
  }

  restore(s: Snapshot) {
    this.t = s.t;
    this.letGo();
    if (s.setup && s.setup !== this.setup) {
      this.setup = s.setup;
      for (const el of s.setup.els) this.placeStill(el);
    }
    for (const [id, b] of this.bodies) {
      const q = s.bodies[id];
      if (!q) continue;
      b.setTransform({ x: q.x, y: q.y }, q.angle);
      if (b.isDynamic()) {
        b.setLinearVelocity({ x: q.vx, y: q.vy });
        b.setAngularVelocity(q.w);
        this.acc.set(id, { x: q.ax, y: q.ay, w: q.alpha });
      }
    }
    this.lastStep = new Map();
    this.pushedBefore = new Set();
  }

  // ─── Playing with it while it runs ───

  /**
   * Holds a moving body by a point on it (in its own frame) and pulls that
   * point toward `to`, like a hand: firmly, but not instantly, so it swings
   * and can be thrown. Let go and it carries on as it's moving.
   */
  grab(id: string, at: Vec, to: Vec): boolean {
    this.letGo();
    return this.hold(id, at, to, { x: 0, y: 0 });
  }

  /** Holds more bodies along with the one grabbed, each as far from the pointer as it is now. */
  grabAlso(ids: string[], to: Vec) {
    for (const id of ids) {
      const p = this.bodies.get(id)?.getPosition();
      if (!p || this.hands.some((h) => h.id === id)) continue;
      const off = { x: p.x - to.x, y: p.y - to.y };
      this.hold(id, { x: 0, y: 0 }, { x: p.x, y: p.y }, off);
    }
  }

  private hold(id: string, at: Vec, target: Vec, off: Vec): boolean {
    const body = this.bodies.get(id);
    if (!body || !body.isDynamic()) return false;
    const g = Math.max(9.8, Math.abs(this.gravity()));
    const def = { maxForce: 80 * body.getMass() * g, frequencyHz: 5, dampingRatio: 0.8, collideConnected: true };
    const joint = this.world.createJoint(new this.P.MouseJoint(def, this.ground, body, body.getWorldPoint(at))) as PlanckNS.MouseJoint;
    joint.setTarget(target);
    this.hands.push({ id, joint, off });
    return true;
  }

  /** Moves the hand holding bodies. */
  moveGrab(to: Vec) {
    for (const h of this.hands) h.joint.setTarget({ x: to.x + h.off.x, y: to.y + h.off.y });
  }

  /** Lets go of everything held. */
  letGo() {
    for (const h of this.hands) this.world.destroyJoint(h.joint);
    this.hands = [];
  }

  /** The body held right now, if any (the one pressed, when several are). */
  get holding(): string | null {
    return this.hands[0]?.id ?? null;
  }

  /** Turns a moving body steadily (rad/s) until told to stop with null, which leaves it not turning. */
  turn(id: string, w: number | null) {
    if (w === null) {
      if (this.turning.delete(id)) this.bodies.get(id)?.setAngularVelocity(0);
    } else if (this.bodies.get(id)?.isDynamic()) this.turning.set(id, w);
  }

  // ─── Changing it while it runs ───
  //
  // These change the one live world, so everything else carries on exactly as
  // it was: no rebuild, no restart. The setup is replaced, never changed in
  // place, so snapshots and React can hold on to old ones.

  /** Brings the setup up to this moment, so connectors are joined where things are now. */
  private sync() {
    this.setup = this.momentSetup();
    for (const el of this.setup.els) this.els.set(el.id, el);
  }

  /** Puts new elements in. Their ids must be free, and what they're attached to must be there (or come with them). */
  add(els: El[]) {
    this.sync();
    this.setup = { ...this.setup, els: [...this.setup.els, ...els] };
    this.readLaws();
    for (const el of els) this.els.set(el.id, el);
    for (const el of els) {
      if (!isBody(el)) continue;
      this.addBody(el);
      this.ids.clear();
      if (!el.fixed) this.setVelocity(el.id, el.v0, el.v0Angle, el.spin, { x: 0, y: -this.gravity(), w: 0 });
    }
    for (const el of els) this.addSurfaceOrJoint(el);
  }

  /** Takes elements out, with everything attached to them. Returns all that went, as they were at this moment. */
  remove(ids: string[]): El[] {
    this.sync();
    const gone = attachedTo(this.setup.els, ids);
    const out = this.setup.els.filter((e) => gone.has(e.id));
    for (const id of gone) this.dropJoint(id);
    for (const id of gone) this.slides.delete(id);
    this.hands = this.hands.filter((h) => {
      if (gone.has(h.id)) this.world.destroyJoint(h.joint);
      return !gone.has(h.id);
    });
    for (const id of gone) {
      const body = this.bodies.get(id) ?? this.surfaces.get(id)?.body;
      if (body) this.world.destroyBody(body);
      this.bodies.delete(id);
      this.surfaces.delete(id);
      this.els.delete(id);
      this.acc.delete(id);
      this.lastStep.delete(id);
      this.turning.delete(id);
    }
    this.ids.clear();
    this.setup = { ...this.setup, els: this.setup.els.filter((e) => !gone.has(e.id)) };
    this.readLaws();
    return out;
  }

  /**
   * Changes some of an element's numbers. Whatever isn't in `p` stays as it is
   * this moment: a ball made heavier keeps flying the way it was going. A body
   * that's put somewhere else takes its rods, pins and pulley ropes along at
   * their new lengths, and a rope that no longer reaches gets longer.
   *
   * With `slide`, a held thing or a surface that's only moved goes there at a
   * real speed instead of jumping, as time runs.
   */
  patch(id: string, p: Partial<El>, slide = false) {
    this.sync();
    const old = this.els.get(id);
    if (!old) return;
    if (slide && Object.keys(p).every((k) => k === 'x' || k === 'y') && ((isBody(old) && old.fixed) || isSurface(old))) {
      return this.slide(old, { x: (p as Partial<Vec>).x ?? old.x, y: (p as Partial<Vec>).y ?? old.y });
    }
    this.stopSlide(id);
    const el = { ...old, ...p } as El;
    this.els.set(id, el);
    this.setup = { ...this.setup, els: this.setup.els.map((e) => (e.id === id ? el : e)) };
    const has = (...keys: string[]) => keys.some((k) => k in p);
    if (isBody(el)) {
      const body = this.bodies.get(id)!;
      if (has('fixed')) {
        if (el.fixed) this.letGoOf(id);
        body.setType(el.fixed ? 'static' : 'dynamic');
        this.weigh(body, el);
        this.acc.set(id, { x: 0, y: 0, w: 0 });
        this.lastStep.delete(id);
      }
      if (has('r', 'w', 'h', 'm', 'e', 'mu', 'mat')) {
        for (let f = body.getFixtureList(); f; ) {
          const next = f.getNext();
          body.destroyFixture(f);
          f = next;
        }
        this.addShape(body, el);
      }
      if (has('x', 'y', 'angle')) {
        body.setTransform({ x: el.x, y: el.y }, rad(el.angle));
        this.lastStep.delete(id);
        this.refit(id);
      }
      if (!el.fixed && has('v0', 'v0Angle', 'spin', 'fixed')) this.setVelocity(id, el.v0, el.v0Angle, el.spin, this.acc.get(id));
      return;
    }
    const s = this.surfaces.get(id);
    // Only moved: slide the same body along, so what's resting on it stays in touch.
    if (s && Object.keys(p).every((k) => k === 'x' || k === 'y' || (k === 'angle' && isBar(el)))) return this.placeStill(el);
    if (s) {
      this.world.destroyBody(s.body);
      this.surfaces.delete(id);
      this.addSurfaceOrJoint(el);
      return;
    }
    if (this.joints.has(id) || isConnector(el) || el.kind === 'pin' || el.kind === 'motor') {
      this.dropJoint(id);
      this.addSurfaceOrJoint(el);
    }
  }

  /** Changes the world's settings: gravity, air, the ground, the map. */
  setWorld(p: Partial<WorldSettings>) {
    this.sync();
    const w = { ...this.setup.world, ...p };
    this.setup = { ...this.setup, world: w };
    if (!('ground' in p || 'groundMu' in p || 'map' in p)) return;
    for (let f = this.ground.getFixtureList(); f; ) {
      const next = f.getNext();
      this.ground.destroyFixture(f);
      f = next;
    }
    this.addGround(w);
  }

  /** Rewrites the laws (laws.ts), from this moment on. */
  setLaws(laws: Record<string, string> | undefined) {
    this.sync();
    const { laws: _old, ...rest } = this.setup;
    this.setup = laws && Object.keys(laws).length ? { ...rest, laws } : rest;
    this.readLaws();
  }

  private readLaws() {
    this.laws = this.setup.laws ? compileLaws(this.setup) : {};
    for (const [id, b] of this.bodies) b.setGravityScale(this.laws[`${id}:W`] ? 0 : 1);
  }

  /** Sets a body's true velocity: what Planck keeps is half a step behind it (see the top of this file). */
  private setVelocity(id: string, speed: number, angle: number, spin: number, a = { x: 0, y: 0, w: 0 }) {
    const body = this.bodies.get(id);
    if (!body) return;
    const h = this.dt / 2;
    this.acc.set(id, a);
    body.setLinearVelocity({ x: speed * Math.cos(rad(angle)) - a.x * h, y: speed * Math.sin(rad(angle)) - a.y * h });
    body.setAngularVelocity(spin - a.w * h);
  }

  private dropJoint(id: string) {
    const j = this.joints.get(id);
    if (j) this.world.destroyJoint(j);
    this.joints.delete(id);
  }

  private letGoOf(id: string) {
    this.turning.delete(id);
    this.hands = this.hands.filter((h) => {
      if (h.id === id) this.world.destroyJoint(h.joint);
      return h.id !== id;
    });
  }

  /** After a body was put somewhere else: joins its rods, ropes, pulleys and pins again from there. */
  private refit(id: string) {
    for (const el of this.setup.els) {
      const mine = el.kind === 'pin' || el.kind === 'motor' ? el.body === id : isConnector(el) && el.kind !== 'spring' && [el.a, el.b].some((e) => 'body' in e && e.body === id);
      if (!mine) continue;
      let now = el;
      if (el.kind === 'rope') {
        const a = this.endOf(el.a);
        const b = this.endOf(el.b);
        const d = a && b ? Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y) : 0;
        if (d > el.length) {
          now = { ...el, length: d };
          this.els.set(el.id, now);
          this.setup = { ...this.setup, els: this.setup.els.map((e) => (e.id === el.id ? now : e)) };
        }
      }
      this.dropJoint(el.id);
      this.addSurfaceOrJoint(now);
    }
  }

  /**
   * Moves things that don't move by themselves (held bodies, ramps,
   * platforms, gates) to where `next` has them, without stopping the run.
   * Only their places change: anything else in `next` is for a rebuild.
   */
  moveStill(next: Setup) {
    this.setup = next;
    for (const el of next.els) this.placeStill(el);
  }

  private placeStill(el: El) {
    this.els.set(el.id, el);
    if (isBody(el) && el.fixed) {
      this.bodies.get(el.id)?.setTransform({ x: el.x, y: el.y }, rad(el.angle));
      return;
    }
    const s = this.surfaces.get(el.id);
    if (!s) return;
    if (el.kind === 'ramp' && s.base.kind === 'ramp') s.body.setTransform({ x: el.x - s.base.x, y: el.y - s.base.y }, 0);
    else if (isBar(el)) {
      const [a, b] = platformEnds(el);
      s.body.setTransform({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, rad(el.angle));
    }
  }

  /**
   * This moment as a setup: every body where it is now, moving as it is now.
   * Tinkering mid-run edits this and builds a new world from it (keeping the
   * clock); "Keep this as the setup" saves it.
   */
  momentSetup(): Setup {
    const f = this.frame();
    const els = this.setup.els.map((el): El => {
      if (!isBody(el)) return el;
      const b = f.bodies[el.id];
      if (!b || el.fixed) return el;
      const speed = Math.hypot(b.vx, b.vy);
      return { ...el, x: b.x, y: b.y, angle: deg(b.angle), v0: speed, v0Angle: speed > 1e-12 ? deg(Math.atan2(b.vy, b.vx)) : el.v0Angle, spin: b.w };
    });
    return { ...this.setup, els };
  }
}

/** These elements and everything attached to them: their springs, ropes, pins, pushes and probes. */
export function attachedTo(els: El[], ids: Iterable<string>): Set<string> {
  const gone = new Set(ids);
  for (const e of els) {
    if (onBody(e) ? gone.has(e.body) : isConnector(e) && [e.a, e.b].some((x) => 'body' in x && gone.has(x.body))) gone.add(e.id);
  }
  return gone;
}

/** A ramp's shape for Planck: its slope and back a skin inside, its bottom a skin below, so its toe meets the ground. */
function rampShape(r: SurfaceEl): Vec[] {
  const [toe, top] = rampCorners(r);
  // Too small to take a skin off: as it is.
  if (Math.abs(top.x - toe.x) < 4 * SKIN || top.y - toe.y < 4 * SKIN) return rampCorners(r);
  const dir = Math.sign(top.x - toe.x);
  const a = rad(r.angle);
  const back = top.x - dir * SKIN;
  const slope = (x: number) => toe.y + Math.abs(x - toe.x) * Math.tan(a) - SKIN / Math.cos(a);
  const low = toe.y - SKIN;
  return [{ x: toe.x + (dir * SKIN * (1 / Math.cos(a) - 1)) / Math.tan(a), y: low }, { x: back, y: slope(back) }, { x: back, y: low }];
}

/** How many rounds of solving Planck does each step. */
interface Rounds {
  velocityIterations: number;
  positionIterations: number;
}

/**
 * Carts bounce off each other and off walls with their ends, not off a floor
 * (or another cart's top) with their wheels: otherwise one that's dropped
 * would bounce for ever, since carts lose nothing when they hit.
 */
function onWheels(contact: PlanckNS.Contact, a: Role, b: Role): boolean {
  const cart = (r: Role) => r.role === 'body' && r.cart;
  const n = (cart(a) || cart(b)) && contact.getWorldManifold(null)?.normal;
  if (!n) return false;
  const under = (r: Role, f: PlanckNS.Fixture) => {
    if (!cart(r)) return false;
    const up = f.getBody().getWorldVector({ x: 0, y: 1 });
    return Math.abs(up.x * n.x + up.y * n.y) > 0.7;
  };
  if (cart(a) && cart(b)) return under(a, contact.getFixtureA()) || under(b, contact.getFixtureB());
  if (a.role === 'body' && b.role === 'body') return false;
  return Math.abs(n.y) > 0.5 || under(a, contact.getFixtureA()) || under(b, contact.getFixtureB());
}

const idOf = (b: PBody) => (b.getFixtureList()?.getUserData() as Role | undefined)?.id ?? '';

/** Whether a push is acting during the step that starts at `t`. */
export function pushOn(p: { start: number; duration: number }, t: number, dt: number): boolean {
  const mid = t + dt / 2;
  return mid >= p.start && (p.duration <= 0 || mid < p.start + p.duration);
}
