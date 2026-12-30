/**
 * One sandbox, going on for as long as it's open. There's no start to go back
 * to: time runs or it's frozen, and everything can be changed either way.
 *
 * - `advance` moves time on by real seconds, at the chosen speed.
 * - Every change goes through `run`, as a small command whose result is the
 *   command that takes it back. That goes in the app's undo history, so Ctrl Z
 *   undoes the last thing you did (not the last thing that moved).
 * - `save()` is this moment as plain data; a session opened from it carries on.
 */
import { lastId, record, type Lane } from '../../state/history';
import { ROOM, isBody, keptIn, isConnector, newId, onBody, type El, type End, type Setup, type Vec, type WorldSettings } from './model';
import { SAMPLE, gateHits, read, type ChannelKey } from './probes';
import { DT_PLAY, SandboxWorld, attachedTo, type Planck } from './world';

/** Does something to the world and returns how to take it back (null: nothing to do). */
type Cmd = () => Cmd;
type Patches = Record<string, Partial<El>>;

export interface Reading {
  t: number;
  r: Record<ChannelKey, number>;
}

/** The latest pass through a photogate. */
export interface GatePass {
  t: number;
  body: string;
  speed: number;
  /** Seconds since the same body went through another gate, and which. */
  since?: { gate: string; dt: number };
}

export interface Saved {
  setup: Setup;
  frozen: boolean;
  /** The clock, so timed pushes carry on where they were. */
  t: number;
}

/** Seconds of readings kept for each probe. */
export const KEEP = 60;
/** How fast A and D turn things: rad/s. */
const TURN = 3;

const deg = (r: number) => (r * 180) / Math.PI;
/** What changes where something's edges are. */
const SHAPE_KEYS = ['x', 'y', 'angle', 'r', 'w', 'h', 'length', 'flip'];

export class SandboxSession {
  /** Real milliseconds of physics allowed in one frame: past it, time slows down rather than the page. (Tests, which may run on a busy computer, lift it.) */
  static budget = 12;
  readonly world: SandboxWorld;
  frozen: boolean;
  speed = 1;
  /** Every probe's last minute. */
  readonly readings = new Map<string, Reading[]>();
  readonly gates = new Map<string, GatePass>();
  /** True once disposed: undo steps left over do nothing. */
  closed = false;
  /** Something changed since the last save. */
  dirty = false;
  /** Called after every change (not after every step). */
  onChange?: () => void;
  /** Called when time is frozen or let go. */
  onFreeze?: () => void;
  private left = 0;
  private lastGate = new Map<string, { gate: string; t: number }>();
  private open: { merge: string; id: number | null; at: number; undo: () => void; redo: () => void } | null = null;
  private seq = 0;
  private turnIds: string[] = [];
  private turnDir = 0;

  constructor(
    P: Planck,
    saved: Saved,
    private readonly lane: Lane = 'desk',
  ) {
    const { starter: _starter, ...setup } = saved.setup;
    this.world = new SandboxWorld(P, setup, { dt: DT_PLAY, t0: saved.t });
    this.frozen = saved.frozen;
  }

  /** Everything as it is now. */
  get setup(): Setup {
    return this.world.momentSetup();
  }
  el(id: string): El | undefined {
    return this.setup.els.find((e) => e.id === id);
  }

  // ─── Time ───

  /** Moves on by `real` seconds of the clock on the wall. Returns whether anything moved. */
  advance(real: number): boolean {
    this.turnStill(real);
    if (this.frozen) return this.turnDir !== 0;
    // Held to 0.1 s, so a slow frame or a hidden tab doesn't jump ahead.
    this.left += Math.min(0.1, real) * this.speed;
    const until = performance.now() + SandboxSession.budget;
    while (this.left >= this.world.dt) {
      this.step();
      this.left -= this.world.dt;
      if (performance.now() > until) this.left = 0;
    }
    this.keepIn();
    this.dirty = true;
    return true;
  }

  /** While frozen: a short way on (0.05 s), and still frozen. */
  nudge(by = 0.05) {
    for (let i = Math.round(by / this.world.dt); i > 0; i--) this.step();
    this.keepIn();
    this.changed();
  }

  freeze(on: boolean) {
    if (on === this.frozen) return;
    this.frozen = on;
    this.left = 0;
    this.dirty = true;
    this.world.letGo();
    if (this.turnDir) this.turn(this.turnIds, this.turnDir as 1 | -1);
    this.onChange?.();
    this.onFreeze?.();
  }

  private step() {
    const w = this.world;
    w.step();
    for (const h of gateHits(w)) {
      const prev = this.lastGate.get(h.body);
      this.gates.set(h.gate, { t: h.t, body: h.body, speed: h.speed, ...(prev && prev.gate !== h.gate ? { since: { gate: prev.gate, dt: h.t - prev.t } } : {}) });
      this.lastGate.set(h.body, { gate: h.gate, t: h.t });
    }
    let frame: ReturnType<SandboxWorld['frame']> | null = null;
    for (const p of w.setup.els) {
      if (p.kind !== 'probe') continue;
      const list = this.readings.get(p.id) ?? [];
      if (list.length && w.t < list[list.length - 1].t + SAMPLE - 1e-9) continue;
      const r = read(w, (frame ??= w.frame()), p);
      if (!r) continue;
      list.push({ t: w.t, r });
      // Trimmed now and then, not one at a time.
      if (list.length > 600 && list[0].t < w.t - KEEP * 1.2) list.splice(0, list.findIndex((x) => x.t >= w.t - KEEP));
      this.readings.set(p.id, list);
    }
  }

  /** What a probe reads this moment. */
  reading(probe: string): Record<ChannelKey, number> | null {
    const p = this.world.setup.els.find((e) => e.id === probe);
    return p?.kind === 'probe' ? read(this.world, this.world.frame(), p) : null;
  }

  /** Nothing should end up inside the ground or outside the Room, but a hard enough shove might: put it back. */
  private keepIn() {
    const w = this.world.setup.world;
    for (const [id, p] of this.strays(w)) this.world.patch(id, p);
    if (!w.ground && w.map !== 'room') return;
    for (const el of this.setup.els) {
      const at = isBody(el) && !el.fixed && keptIn(w, el, 0.03);
      if (at) this.world.patch(el.id, at);
    }
  }
  private strays(w: WorldSettings): [string, Partial<El>][] {
    const out: [string, Partial<El>][] = [];
    for (const [id, b] of this.world.bodies) {
      const p = b.getPosition();
      const q = inside(w, { x: p.x, y: p.y });
      if (q.x !== p.x || q.y !== p.y) out.push([id, q]);
    }
    return out;
  }

  // ─── Changes ───

  /** Puts elements in. Returns false when there was nothing to put in. */
  add(els: El[], label: string): boolean {
    if (!els.length) return false;
    const w = this.world.setup.world;
    this.run(this.adding(els.map((e) => ({ ...e, ...keptIn(w, e) }))), label);
    return true;
  }

  /** Puts a whole scene in, with the world settings it needs: one undo step for all of it. */
  bring(els: El[], world: Partial<WorldSettings>, label: string) {
    this.run(chain([...(Object.keys(world).length ? [this.settling(world)] : []), this.adding(els)]), label);
  }

  /** Takes elements out, and what's attached to them. */
  remove(ids: string[], label: string) {
    const here = ids.filter((id) => this.world.setup.els.some((e) => e.id === id));
    if (here.length) this.run(this.removing(here), label);
  }

  /** Changes some numbers of some elements. Changes with the same `merge` in a row are one undo step. */
  patch(p: Patches, label: string, merge?: string) {
    const now = this.setup;
    const here: Patches = {};
    for (const [id, q] of Object.entries(p)) {
      const el = now.els.find((e) => e.id === id);
      if (!el) continue;
      // Moved, turned or resized into the floor or a wall: it stops there.
      const shaped = SHAPE_KEYS.some((k) => k in q);
      here[id] = shaped ? { ...q, ...keptIn(now.world, { ...el, ...q } as El) } : q;
    }
    // Dragged while time runs: held things slide there, knocking into what's in the way.
    if (Object.keys(here).length) this.run(this.patching(here, merge === 'move' && !this.frozen), label, merge);
  }

  setWorld(p: Partial<WorldSettings>, label: string, merge?: string) {
    this.run(this.settling(p), label, merge);
  }

  /** Copies of elements (as `copyOf` took them), their middle at `at`. Returns the new ids. */
  paste(els: El[], at: Vec, label = 'Pasted'): string[] {
    const made = placed(els, at, this.world.setup.els);
    return this.add(made, label) ? made.map((e) => e.id) : [];
  }

  private adding =
    (els: El[]): Cmd =>
    () => {
      for (const e of els) {
        this.readings.delete(e.id);
        this.gates.delete(e.id);
      }
      this.world.add(els);
      return this.removing(els.map((e) => e.id));
    };
  private removing =
    (ids: string[]): Cmd =>
    () =>
      this.adding(this.world.remove(ids));
  private patching =
    (p: Patches, slide = false): Cmd =>
    () => {
      const before = this.setup.els;
      const back: Patches = {};
      for (const [id, q] of Object.entries(p)) {
        const el = before.find((e) => e.id === id) as Record<string, unknown> | undefined;
        if (!el) continue;
        back[id] = Object.fromEntries(Object.keys(q).map((k) => [k, el[k]])) as Partial<El>;
        this.world.patch(id, q, slide);
      }
      // A rope that had to get longer to reach gets its own length back too.
      for (const e of before) {
        const now = this.world.setup.els.find((x) => x.id === e.id);
        if (e.kind === 'rope' && now?.kind === 'rope' && now.length !== e.length && !back[e.id]) back[e.id] = { length: e.length };
      }
      return this.patching(back);
    };
  private settling =
    (p: Partial<WorldSettings>): Cmd =>
    () => {
      const w = this.world.setup.world;
      const back = Object.fromEntries(Object.keys(p).map((k) => [k, w[k as keyof WorldSettings]]));
      this.world.setWorld(p);
      return this.settling(back);
    };

  private run(cmd: Cmd, label: string, merge?: string) {
    let back = cmd();
    this.changed();
    const o = this.open;
    // The same field or drag again, straight after: part of the same step, whose first `back` is the one to keep.
    if (merge && o?.merge === merge && o.id !== null && o.id === lastId() && Date.now() - o.at < 1300) {
      o.at = Date.now();
      return;
    }
    let forth: Cmd | null = null;
    const undo = () => {
      if (this.closed) return;
      forth = back();
      this.open = null;
      this.changed();
    };
    const redo = () => {
      if (this.closed || !forth) return;
      back = forth();
      this.changed();
    };
    const id = record({ lane: this.lane, label, undo, redo, ok: () => !this.closed, merge: merge && `${merge}#${this.seq++}` });
    this.open = merge ? { merge, id, at: Date.now(), undo, redo } : null;
  }

  private changed() {
    this.dirty = true;
    this.onChange?.();
  }

  /** The next change starts a new undo step, even with the same merge key. */
  seal() {
    this.open = null;
  }

  // ─── Hands ───

  /** Turns things while a key is held: 1 is counter-clockwise, 0 stops. */
  turn(ids: string[], dir: 1 | -1 | 0) {
    for (const id of this.turnIds) this.world.turn(id, null);
    if (!dir && this.turnDir) this.seal();
    this.turnIds = dir ? ids : [];
    this.turnDir = dir;
    if (dir && !this.frozen) for (const id of ids) this.world.turn(id, dir * TURN);
  }

  /** Turns things by some degrees, to the nearest whole turn of that size. */
  turnBy(ids: string[], by: number) {
    const p: Patches = {};
    for (const id of ids) {
      const el = this.el(id);
      if (el && 'angle' in el) p[id] = turned({ ...el, angle: Math.round(el.angle / by) * by } as El, by);
    }
    this.patch(p, 'Turned');
  }

  /** What physics isn't turning (everything while frozen; held things and surfaces always) turns by itself. */
  private turnStill(real: number) {
    if (!this.turnDir) return;
    const p: Patches = {};
    for (const id of this.turnIds) {
      const el = this.el(id);
      if (el && 'angle' in el && (this.frozen || !isBody(el) || el.fixed)) p[id] = turned(el, this.turnDir * deg(TURN) * 0.6 * Math.min(0.1, real));
    }
    if (Object.keys(p).length) this.patch(p, 'Turned', 'turn');
  }

  save(): Saved {
    this.dirty = false;
    return { setup: this.setup, frozen: this.frozen, t: this.world.t };
  }

  dispose() {
    this.world.letGo();
    this.closed = true;
  }
}

/** Runs commands in order; taking them back runs theirs in reverse. */
const chain =
  (cmds: Cmd[]): Cmd =>
  () =>
    chain(cmds.map((c) => c()).reverse());

/** A point brought back above the ground and into the Room, if it's outside. (For a whole thing with its edges, see keptIn.) */
export function inside(w: WorldSettings, p: Vec): Vec {
  const y = w.ground ? Math.max(0.02, p.y) : p.y;
  if (w.map !== 'room') return { x: p.x, y };
  return { x: Math.min(ROOM.half - 0.05, Math.max(-ROOM.half + 0.05, p.x)), y: Math.min(ROOM.height - 0.05, y) };
}

/** A saved setup, with everything in the Room: what was outside its walls comes in. */
export function intoRoom(setup: Setup): Setup {
  const world: WorldSettings = { ...setup.world, map: 'room', ground: true };
  const els = setup.els.map((el) => {
    if (!('x' in el)) return el;
    const at = { ...el, ...inside(world, el) } as El;
    return { ...at, ...keptIn(world, at) } as El;
  });
  return { ...setup, world, els };
}

/** An element turned by some degrees, kept to the angles it can have. */
export function turned(el: El, by: number): Partial<El> {
  if (!('angle' in el)) return {};
  if (el.kind === 'ramp') return { angle: Math.min(85, Math.max(1, el.angle + (el.flip ? by : -by))) };
  let a = el.angle + by;
  while (a > 180) a -= 360;
  while (a < -180) a += 360;
  return { angle: a };
}

/** What a copy of these takes: them, what's on them, and what joins them to each other. */
export function copyOf(setup: Setup, ids: string[]): El[] {
  const main = new Set(ids);
  const has = (e: End) => 'world' in e || main.has(e.body);
  const near = attachedTo(setup.els, ids);
  return structuredClone(
    setup.els.filter((e) => {
      if (onBody(e)) return main.has(e.body) && near.has(e.id);
      if (isConnector(e)) return has(e.a) && has(e.b) && ('body' in e.a || 'body' in e.b || main.has(e.id));
      return main.has(e.id);
    }),
  );
}

/** The middle of some elements, going by where they're put (null for things only on bodies). */
export function middleOf(els: El[]): Vec | null {
  const pts = els.flatMap((e): Vec[] => ('x' in e ? [e] : isConnector(e) ? [e.a, e.b].flatMap((x) => ('world' in x ? [x.world] : [])) : []));
  if (!pts.length) return null;
  const mid = (k: 'x' | 'y') => (Math.min(...pts.map((p) => p[k])) + Math.max(...pts.map((p) => p[k]))) / 2;
  return { x: mid('x'), y: mid('y') };
}

/** Copied elements with new ids, moved so their middle is at `at`. */
export function placed(els: El[], at: Vec, others: El[]): El[] {
  const mid = middleOf(els);
  if (!mid) return [];
  const d = { x: at.x - mid.x, y: at.y - mid.y };
  const move = (p: Vec): Vec => ({ x: p.x + d.x, y: p.y + d.y });
  const ids = new Map<string, string>();
  const all = [...others];
  const out: El[] = [];
  for (const e of els) {
    const id = newId(e.kind, all);
    ids.set(e.id, id);
    all.push({ ...e, id });
  }
  const end = (e: End): End => ('world' in e ? { world: move(e.world) } : { body: ids.get(e.body)!, at: e.at });
  for (const e of els) {
    const id = ids.get(e.id)!;
    const c = { ...structuredClone(e), id } as El;
    if ('x' in c) Object.assign(c, move(c));
    if (isConnector(c)) Object.assign(c, { a: end(c.a), b: end(c.b) });
    if (onBody(c)) c.body = ids.get(c.body)!;
    out.push(c);
  }
  return out;
}
