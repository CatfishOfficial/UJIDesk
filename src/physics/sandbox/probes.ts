/**
 * Measuring in the sandbox: what a probe on a body reads, the exact moments
 * things cross lines inside a step, photogates, and recordings for graphs.
 *
 * Between two steps a body moves as p₀ + v₀τ + ½aτ² (world.ts makes that exact
 * when the forces hold steady), so a crossing is found by solving that
 * quadratic, not by waiting for the next step. That's what lets a measured
 * landing time match a solver to every digit it shows.
 */
import { isBody, type BodyEl, type GateEl, type ProbeEl, type Setup, type Vec } from './model';
import type { Frame, SandboxWorld, StepInfo } from './world';

export type ChannelKey = 'x' | 'y' | 'vx' | 'vy' | 'speed' | 'a' | 'KE' | 'PE' | 'angle';

export interface ChannelDef {
  key: ChannelKey;
  label: string;
  symbol: string;
  unit: string;
}

export const CHANNELS: ChannelDef[] = [
  { key: 'x', label: 'Across', symbol: 'x', unit: 'm' },
  { key: 'y', label: 'Height', symbol: 'y', unit: 'm' },
  { key: 'vx', label: 'Sideways velocity', symbol: 'vₓ', unit: 'm/s' },
  { key: 'vy', label: 'Upward velocity', symbol: 'vᵧ', unit: 'm/s' },
  { key: 'speed', label: 'Speed', symbol: 'v', unit: 'm/s' },
  { key: 'a', label: 'Acceleration', symbol: 'a', unit: 'm/s²' },
  { key: 'KE', label: 'Kinetic energy', symbol: 'KE', unit: 'J' },
  { key: 'PE', label: 'Potential energy', symbol: 'PE', unit: 'J' },
  { key: 'angle', label: 'Turned', symbol: 'φ', unit: '°' },
];

/** How far a body's lowest point is below its middle, as it's turned now. */
export function bottomDrop(b: BodyEl, angle: number): number {
  if (b.kind === 'ball') return b.r;
  return Math.abs((b.w / 2) * Math.sin(angle)) + Math.abs((b.h / 2) * Math.cos(angle));
}

/** Everything a probe reads, now. Heights are from the ground line (y = 0). */
export function read(world: SandboxWorld, frame: Frame, probe: Pick<ProbeEl, 'body' | 'ref'>): Record<ChannelKey, number> | null {
  const el = world.setup.els.find((e) => e.id === probe.body);
  const s = frame.bodies[probe.body];
  const body = world.bodies.get(probe.body);
  if (!el || !isBody(el) || !s || !body) return null;
  const y = probe.ref === 'bottom' ? s.y - bottomDrop(el, s.angle) : s.y;
  const v2 = s.vx * s.vx + s.vy * s.vy;
  const m = el.fixed ? el.m : body.getMass();
  const I = el.fixed ? 0 : body.getInertia();
  return {
    x: s.x,
    y,
    vx: s.vx,
    vy: s.vy,
    speed: Math.sqrt(v2),
    a: Math.hypot(s.ax, s.ay),
    KE: 0.5 * m * v2 + 0.5 * I * s.w * s.w,
    PE: m * world.gravity(frame.t) * y,
    angle: (s.angle * 180) / Math.PI,
  };
}

/** Where a body is τ seconds into the latest step, and how fast it's going. */
export function at(info: StepInfo, tau: number): { x: number; y: number; vx: number; vy: number } {
  return {
    x: info.x + info.vx * tau + 0.5 * info.ax * tau * tau,
    y: info.y + info.vy * tau + 0.5 * info.ay * tau * tau,
    vx: info.vx + info.ax * tau,
    vy: info.vy + info.ay * tau,
  };
}

/** The first τ in [0, limit] where n·p(τ) = c, or null. */
function firstRoot(info: StepInfo, n: Vec, c: number, limit: number): number | null {
  const A = 0.5 * (n.x * info.ax + n.y * info.ay);
  const B = n.x * info.vx + n.y * info.vy;
  const C = n.x * info.x + n.y * info.y - c;
  const roots: number[] = [];
  if (Math.abs(A) < 1e-14) {
    if (Math.abs(B) > 1e-14) roots.push(-C / B);
  } else {
    const disc = B * B - 4 * A * C;
    if (disc >= 0) {
      const q = -0.5 * (B + Math.sign(B || 1) * Math.sqrt(disc));
      roots.push(q / A);
      if (q !== 0) roots.push(C / q);
    }
  }
  const ok = roots.filter((r) => r >= -1e-12 && r <= limit + 1e-12).sort((a, b) => a - b);
  return ok.length ? Math.max(0, ok[0]) : null;
}

/**
 * When, inside the latest step, a body's middle crossed the line n·p = c, going
 * the way `dir` says (+1: n·p rising). Null if it didn't. If the body hit
 * something this step, its path bent, so this also looks a little past the
 * step: that's how a landing is timed when the ground stops the ball just short
 * of the line.
 */
export function crossing(world: SandboxWorld, id: string, n: Vec, c: number, dir: 1 | -1 | 0 = 0): number | null {
  const info = world.lastStep.get(id);
  if (!info) return null;
  const start = n.x * info.x + n.y * info.y;
  const side = Math.sign(start - c);
  if (side === 0) return null;
  if (dir !== 0 && side !== -dir) return null;
  const limit = info.hit ? world.dt * 64 : world.dt;
  return firstRoot(info, n, c, limit);
}

/** When, inside the latest step, a body's upward velocity reached zero (its highest point), and how high it was. */
export function peakIn(world: SandboxWorld, id: string): { tau: number; y: number } | null {
  const info = world.lastStep.get(id);
  if (!info || info.hit || info.vy <= 0 || info.ay >= 0) return null;
  const tau = -info.vy / info.ay;
  if (tau > world.dt) return null;
  return { tau, y: at(info, tau).y };
}

/** When a value of a body's motion turned around inside the latest step (velocity along n reached zero). */
export function turnIn(world: SandboxWorld, id: string, n: Vec): number | null {
  const info = world.lastStep.get(id);
  if (!info || info.hit) return null;
  const v = n.x * info.vx + n.y * info.vy;
  const a = n.x * info.ax + n.y * info.ay;
  if (Math.abs(a) < 1e-14 || Math.sign(v) === Math.sign(a)) return null;
  const tau = -v / a;
  return tau >= 0 && tau <= world.dt ? tau : null;
}

// ─── Photogates ───────────────────────────────────────────────────────

export interface GateHit {
  gate: string;
  body: string;
  /** The moment its middle crossed. */
  t: number;
  /** Its speed then. */
  speed: number;
}

/** Each gate's line: its unit normal, the value n·p takes on it, its middle and half its length along it. */
function gateLine(g: GateEl) {
  const a = (g.angle * Math.PI) / 180;
  const along = { x: Math.cos(a), y: Math.sin(a) };
  const n = { x: -along.y, y: along.x };
  return { n, along, c: n.x * g.x + n.y * g.y, mid: { x: g.x, y: g.y }, half: g.length / 2 };
}

/** Bodies whose middles crossed a gate during the latest step, with exact times. */
export function gateHits(world: SandboxWorld, setup: Setup = world.setup): GateHit[] {
  const out: GateHit[] = [];
  const t0 = world.t - world.dt;
  for (const g of setup.els) {
    if (g.kind !== 'gate') continue;
    const L = gateLine(g);
    for (const [id, info] of world.lastStep) {
      const s0 = L.n.x * info.x + L.n.y * info.y - L.c;
      const p1 = at(info, world.dt);
      const s1 = L.n.x * p1.x + L.n.y * p1.y - L.c;
      if (s0 === 0 || Math.sign(s0) === Math.sign(s1)) continue;
      const tau = firstRoot(info, L.n, L.c, world.dt);
      if (tau === null) continue;
      const p = at(info, tau);
      const off = (p.x - L.mid.x) * L.along.x + (p.y - L.mid.y) * L.along.y;
      if (Math.abs(off) > L.half) continue;
      out.push({ gate: g.id, body: id, t: t0 + tau, speed: Math.hypot(p.vx, p.vy) });
    }
  }
  return out;
}

// ─── Recordings ───────────────────────────────────────────────────────

/** Seconds between recorded readings: plenty for graphs and the time slider. */
export const SAMPLE = 1 / 60;

/**
 * Every probe's readings, saved every SAMPLE seconds of simulated time, for
 * graphs and the data panel.
 */
export class Recorder {
  readonly t: number[] = [];
  readonly rows = new Map<string, Record<ChannelKey, number>[]>();
  private next = 0;

  /** Record now if a sample is due. `probes` are the setup's probes (or any body/ref pairs). */
  take(world: SandboxWorld, frame: Frame, probes: Pick<ProbeEl, 'id' | 'body' | 'ref'>[], force = false) {
    if (!force && frame.t < this.next - 1e-9) return;
    this.next = frame.t + SAMPLE;
    this.t.push(frame.t);
    for (const p of probes) {
      const r = read(world, frame, p);
      if (!r) continue;
      let list = this.rows.get(p.id);
      if (!list) this.rows.set(p.id, (list = []));
      // A probe added mid-run has nothing before: pad so rows line up with t.
      while (list.length < this.t.length - 1) list.push(r);
      list.push(r);
    }
  }

  /** Forgets everything after `t` (the run goes on differently from there). */
  cut(t: number) {
    let n = this.t.length;
    while (n > 0 && this.t[n - 1] > t + 1e-9) n--;
    this.t.length = n;
    for (const rows of this.rows.values()) if (rows.length > n) rows.length = n;
    this.next = n ? this.t[n - 1] + SAMPLE : 0;
  }

  /** One channel of one probe, as (t, value) points; thinned to about `count` points if asked. */
  series(probe: string, key: ChannelKey, count?: number): [number, number][] {
    const rows = this.rows.get(probe);
    if (!rows) return [];
    const pts = rows.map((r, i) => [this.t[i], r[key]] as [number, number]);
    if (!count || pts.length <= count) return pts;
    const out: [number, number][] = [];
    for (let i = 0; i < count; i++) out.push(pts[Math.round((i * (pts.length - 1)) / (count - 1))]);
    return out;
  }
}
