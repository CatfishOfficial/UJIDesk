/**
 * A solved problem as a scene for the sandbox: the ramp, block and friction
 * from Forces, or Kinematics' throw, with a probe already on it. presets.ts
 * builds the things; this reads the solver's numbers, checks it all fits in the
 * Room (the whole throw, not just the ball), and finds a clear spot for it
 * among what's already there. Nothing in the sandbox is moved or replaced.
 *
 * Which solver tabs have one is also listed in links/scenes.ts, which doesn't
 * load any physics.
 */
import type { Quantity } from '../../links/types';
import { linkUnit } from '../../links/units';
import { toSI } from '../../math/formula/units';
import { ROOM, isConnector, outline, type ChannelKey, type El, type Setup, type Vec } from './model';
import { STARTERS, TAKES, paramsWithDefaults, starterFor, type Params, type StarterId } from './presets';
import { middleOf, placed } from './session';

export interface Scene {
  id: StarterId;
  /** "a block on a ramp" */
  says: string;
  els: El[];
  g: number;
  /** Everywhere its things get to, besides where they start. */
  reach: Vec[];
  /** The same numbers again give the same one. */
  sig: string;
}

const SAYS: Record<StarterId, string> = {
  projectile: 'a ball to throw',
  fall: 'a ball to drop',
  ramp: 'a block on a ramp',
  spring: 'a cart on a spring',
  pendulum: 'a pendulum',
  atwood: 'two masses on a pulley',
  collision: 'two carts',
};
/** The numbers there's no scene without. The rest have an everyday value, or none (no friction, no throw). */
const NEEDS: Record<StarterId, string[]> = { projectile: ['v0', 'angle'], fall: ['h'], ramp: ['angle'], spring: ['m', 'k'], pendulum: ['L'], atwood: ['m1', 'm2'], collision: ['m1', 'v1', 'm2'] };
/** A small swing, like the solver's formula is for, but one that can be seen. */
const START: Partial<Params> = { mu: 0, h: 0, v0: 0, v2: 0, angle: 10 };
/** What its probe reads. */
const READS: Record<StarterId, ChannelKey[]> = { projectile: ['y', 'speed'], fall: ['y', 'speed'], ramp: ['speed', 'a'], spring: ['x', 'vx'], pendulum: ['x', 'speed'], atwood: ['speed', 'a'], collision: ['vx'] };
/** Past this many radians a second a spring is a blur, and too stiff for the clock. */
const FASTEST = 60;

/** The numbers a scene starts from. Null when one's missing, 'no' when one is past what the sandbox can show. */
function numbersFor(id: StarterId, inputs: Record<string, string>, quantities: Quantity[]): Params | null | 'no' {
  const given: Partial<Params> = {};
  for (const d of STARTERS[id].params) {
    const q = (TAKES[id][d.key] ?? []).map((k) => quantities.find((x) => x.key === k)).find((x) => x && Number.isFinite(x.value));
    if (!q) continue;
    const u = q.unit && q.unit !== '°' ? linkUnit(q.unit) : null;
    const v = u ? toSI(q.value, u).v : q.value;
    // How heavy something is doesn't change its size here, so almost any mass will do.
    const [min, max] = d.unit === 'kg' ? [0.001, 10000] : d.key === 'k' ? [0.1, 100000] : [d.min, d.max];
    if (v < min || v > max) return 'no';
    given[d.key] = v;
  }
  if (NEEDS[id].some((k) => given[k] === undefined)) return null;
  const p = { ...paramsWithDefaults(STARTERS[id]), ...START, ...given } as Params;
  if (id === 'collision') p.bounce = inputs.kind === 'elastic' ? 1 : 0;
  if (id === 'spring' && Math.sqrt(p.k / p.m) > FASTEST) return 'no';
  return Object.fromEntries(STARTERS[id].params.map((d) => [d.key, p[d.key]]));
}

/** Where a scene's things go once time runs, for making sure there's room. */
function reachOf(id: StarterId, p: Params): Vec[] {
  const th = (p.angle * Math.PI) / 180;
  if (id === 'projectile') {
    const [vx, vy] = [p.v0 * Math.cos(th), p.v0 * Math.sin(th)];
    const up = p.h + (vy * vy) / (2 * p.g);
    return [
      { x: (vx * vy) / p.g, y: up + 0.2 },
      { x: vx * (vy / p.g + Math.sqrt((2 * up) / p.g)) + 0.2, y: 0 },
    ];
  }
  // It slides a little way out on the floor.
  if (id === 'ramp') return [{ x: 1.5, y: 0 }];
  if (id === 'pendulum') return [{ x: -p.L * Math.sin(th) - 0.05, y: 0.5 }];
  if (id === 'collision') {
    const t = 0.9 / Math.max(1e-6, p.v1 - p.v2);
    return [-0.95 + p.v1 * t, -0.05 + p.v2 * t].flatMap((x) => [{ x: x - 0.7, y: 0 }, { x: x + 0.7, y: 0 }]);
  }
  return [];
}

const pointsOf = (els: El[]): Vec[] => els.flatMap((e) => (isConnector(e) ? [e.a, e.b].flatMap((x) => ('world' in x ? [x.world] : [])).concat(outline(e)) : outline(e)));
const wide = (pts: Vec[]): [number, number] => [Math.min(...pts.map((p) => p.x)), Math.max(...pts.map((p) => p.x))];

/** A solved problem's scene. Null when this kind has none; 'big' when it has, but not one that fits in the Room. */
export function sceneFrom(type: string, inputs: Record<string, string>, quantities: Quantity[]): Scene | 'big' | null {
  const id = starterFor(type, inputs.mode);
  const p = id && numbersFor(id, inputs, quantities);
  if (!id || !p) return null;
  if (p === 'no') return 'big';
  const els = STARTERS[id].build(p, false).els.map((e) => (e.kind === 'probe' ? { ...e, show: READS[id] } : e));
  const reach = reachOf(id, p);
  const pts = [...pointsOf(els), ...reach];
  const [x0, x1] = wide(pts);
  if (x1 - x0 > ROOM.half * 2 - 0.1 || Math.max(...pts.map((q) => q.y)) > ROOM.height) return 'big';
  return { id, says: SAYS[id], els, g: p.g ?? 9.8, reach, sig: JSON.stringify([id, ...Object.values(p).map((v) => Number(v.toPrecision(6)))]) };
}

/** The scene with ids of its own, standing in the clear spot nearest the middle of the Room. Null when there isn't one. */
export function placeScene(scene: Scene, setup: Setup): { els: El[]; reach: Vec[] } | null {
  const GAP = 0.3;
  const [x0, x1] = wide([...pointsOf(scene.els), ...scene.reach]);
  const taken = setup.els.map((e) => pointsOf([e])).filter((p) => p.length).map(wide);
  const middle = -(x0 + x1) / 2;
  const free = (dx: number) => x0 + dx >= -ROOM.half && x1 + dx <= ROOM.half && taken.every(([a, b]) => x1 + dx + GAP <= a || x0 + dx - GAP >= b);
  for (let n = 0; n * 0.25 <= ROOM.half * 2; n++)
    for (const dx of [middle + n * 0.25, middle - n * 0.25])
      if (free(dx)) {
        const mid = middleOf(scene.els)!;
        return { els: placed(scene.els, { x: mid.x + dx, y: mid.y }, setup.els), reach: scene.reach.map((p) => ({ x: p.x + dx, y: p.y })) };
      }
  return null;
}
