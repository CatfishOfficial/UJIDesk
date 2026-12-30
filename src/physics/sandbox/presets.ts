/**
 * Starter experiments: ready-made setups that act out a solver's problem.
 *
 * Each starter builds a setup from a few numbers, runs it headless (at the
 * exact step, DT_EXACT) to measure what the solver works out, and puts the two
 * side by side. The "Solver" column always comes from calling the solver
 * itself (solveKinematics, solveTopic), never from a formula written again
 * here, so they can't drift apart. While a starter follows a solver it makes
 * the solver's assumptions: its g, no air, from rest, one friction μ, and a
 * small pendulum swing.
 *
 * consistency.test.ts runs every starter against its solver across many
 * inputs.
 */
import { KIN_EMPTY, solveKinematics } from '../kinematics';
import { solveTopic } from '../topic';
import type { KinMode } from '../kinematics';
import { TOPIC_DEFS, TOPIC_EMPTY } from '../topics';
import type { FeedSheet, Quantity } from '../../links/types';
import { sheetFromRun } from '../../links/sheet';
import { kinematicsMeanings } from '../kinematicsFeed';
import { topicMeanings } from '../topic';
import { EMPTY_SETUP, normalizeSetup, restHeight, PLATFORM_THICK, SETTLE, type BodyEl, type El, type Setup } from './model';
import { SandboxWorld, DT_EXACT, type Planck } from './world';
import { at, crossing, peakIn, turnIn } from './probes';

export type StarterId = 'projectile' | 'fall' | 'ramp' | 'spring' | 'pendulum' | 'atwood' | 'collision';
export const STARTER_IDS: StarterId[] = ['projectile', 'fall', 'ramp', 'spring', 'pendulum', 'atwood', 'collision'];
export const isStarterId = (v: unknown): v is StarterId => STARTER_IDS.includes(v as StarterId);

export type Params = Record<string, number>;

export interface ParamDef {
  key: string;
  label: string;
  symbol: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  def: number;
  /** Shown as a two-way switch (0 or 1) with these labels. */
  toggle?: [string, string];
}

/** One measured value next to the solver's. Numbers are SI; texts are as the solver shows them. */
export interface Check {
  key: string;
  label: string;
  symbol: string;
  measured: number | null;
  formula: number | null;
  /** The measured value, in the solver's unit and to as many digits as the solver shows. */
  measuredText: string | null;
  formulaText: string | null;
  note?: string;
}

export interface StarterDef {
  id: StarterId;
  label: string;
  blurb: string;
  /** The solver it acts out. */
  solver: { type: 'kinematics' | 'forces' | 'oscillations' | 'momentum'; mode: string; title: string };
  params: ParamDef[];
  build: (p: Params, follow: boolean) => Setup;
  /** Runs the setup and measures. Keys are the solver's letters. */
  measure: (P: Planck, setup: Setup, p: Params) => Record<string, number | null>;
  /** The solver's answers for these numbers, by letter. */
  solve: (p: Params) => Answers;
  /** What's compared, in order: the solver's letter, a label and a symbol. */
  rows: (p: Params, answers: Answers) => { key: string; label: string; symbol: string }[];
  /** A note under the table, when the formula leaves something out. */
  note?: (p: Params, follow: boolean) => string | undefined;
}

/** A solver's answers: each letter's SI value and how the solver wrote it ("35.3 m"). Null if it refused. */
export type Answers = { values: Record<string, { si: number; text: string }>; verdict?: string | null; sheet?: FeedSheet } | { error: string };

const BALL_R = 0.1;
const rad = (d: number) => (d * Math.PI) / 180;

function ball(id: string, x: number, y: number, extra: Partial<BodyEl> = {}): BodyEl {
  return { id, kind: 'ball', x, y, angle: 0, r: BALL_R, w: 0.2, h: 0.2, m: 1, e: 0.5, mu: 0.3, fixed: false, v0: 0, v0Angle: 0, spin: 0, ...extra };
}
function block(id: string, kind: 'block' | 'cart', x: number, y: number, extra: Partial<BodyEl> = {}): BodyEl {
  return { id, kind, x, y, angle: 0, r: 0.15, w: 0.3, h: 0.3, m: 1, e: 0, mu: 0.3, fixed: false, v0: 0, v0Angle: 0, spin: 0, ...extra };
}
const world = (g: number, extra: Partial<Setup['world']> = {}): Setup['world'] => ({ ...EMPTY_SETUP.world, g, ...extra });
const withStarter = (id: StarterId, p: Params, w: Setup['world'], els: El[]): Setup => ({ v: 1, world: w, els, starter: { id, params: { ...p } } });

/** A cliff to launch from: a block held in place, ending a little short of the ball so it never touches, even falling straight down past it. */
function ledge(h: number): El[] {
  if (h <= 0) return [];
  const w = 1.2;
  const end = -BALL_R - 0.05;
  return [block('cliff1', 'block', end - w / 2, h / 2, { w, h, fixed: true, mu: 0.3, e: 0.3 })];
}

/**
 * The step for measuring things whose force changes all the time (springs and
 * swings): a quarter of DT_EXACT keeps their small leftover error (it shrinks
 * with the step squared) well under what the solver shows.
 */
const DT_SWING = DT_EXACT / 4;

// ─── Calling the solvers ──────────────────────────────────────────────

const str = (v: number) => String(+v.toPrecision(12));

function fromKin(inputs: Record<string, string>): Answers {
  const r = solveKinematics({ ...KIN_EMPTY, ...inputs });
  if (!r.ok) return { error: r.error };
  return { values: Object.fromEntries(r.answers.map((a) => [a.name, { si: a.si, text: a.text }])), sheet: sheetFromRun(r.run, kinematicsMeanings(inputs.mode as KinMode)) };
}

function fromTopic(type: 'forces' | 'oscillations' | 'momentum', inputs: Record<string, string>): Answers {
  const r = solveTopic(TOPIC_DEFS[type], { ...TOPIC_EMPTY[type], ...inputs });
  if (!r.ok) return { error: r.error };
  return { values: Object.fromEntries(r.answers.map((a) => [a.name, { si: a.si, text: a.text }])), verdict: r.verdict, sheet: sheetFromRun(r.run, topicMeanings(r)) };
}

const merge = (...all: Answers[]): Answers => {
  const err = all.find((a) => 'error' in a);
  if (err) return err;
  const sheets = all.flatMap((a) => ('sheet' in a && a.sheet ? [a.sheet] : []));
  return { values: Object.assign({}, ...all.map((a) => ('values' in a ? a.values : {}))), ...(sheets.length ? { sheet: mergeSheets(sheets) } : {}) };
};

/** Two runs of one solver (finding t, then v) as one sheet: every formula once, every letter to find. */
function mergeSheets(all: FeedSheet[]): FeedSheet {
  const lines = [...new Set(all.flatMap((s) => s.lines.split('\n')))].join('\n');
  const values: FeedSheet['values'] = {};
  for (const s of all) for (const [k, v] of Object.entries(s.values)) if (!values[k]?.value) values[k] = v;
  const find = [...new Set(all.flatMap((s) => s.find))];
  for (const k of find) values[k] = { value: '', unit: all.find((s) => s.find.includes(k))!.values[k]?.unit ?? '' };
  const meanings = Object.assign({}, ...all.map((s) => s.meanings ?? {}));
  return { lines, values, find, ...(Object.keys(meanings).length ? { meanings } : {}) };
}

/** The formulas the starter's solver used for these numbers, as a Formula window loads them (null if it couldn't work them out). */
export function starterSheet(id: StarterId, p: Params): FeedSheet | null {
  const a = STARTERS[id].solve(p);
  return 'sheet' in a && a.sheet ? a.sheet : null;
}

/**
 * A measured number written the way the solver wrote its answer: in the same
 * unit, to the same number of digits. "35.3 m" and 35.2981 give "35.3 m".
 */
export function likeSolver(solverText: string, solverSI: number, measuredSI: number): string {
  const m = /^\s*([−-]?\d+(?:\.(\d+))?)(?:\s*×\s*10([⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+))?\s*(.*)$/.exec(solverText);
  if (!m) return String(measuredSI);
  const SUPS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const exp = m[3] ? Number([...m[3]].map((c) => (c === '⁻' ? '-' : String(SUPS.indexOf(c)))).join('')) : 0;
  const shown = Number(m[1].replace('−', '-')) * 10 ** exp;
  const factor = solverSI !== 0 && shown !== 0 ? shown / solverSI : 1;
  const v = measuredSI * factor;
  const unit = m[4] ? ` ${m[4]}` : '';
  let text: string;
  if (m[3]) {
    const digits = (m[2] ?? '').length;
    const [mant, e] = v.toExponential(digits).split('e');
    text = `${mant} × 10${[...String(Number(e))].map((c) => (c === '-' ? '⁻' : SUPS[Number(c)])).join('')}`;
  } else {
    text = v.toFixed((m[2] ?? '').length);
    if (Number(text) === 0) text = text.replace('-', '');
  }
  return text.replace('-', '−') + unit;
}

/** Puts the measured values beside the solver's answers. */
export function checksFor(def: StarterDef, p: Params, answers: Answers, measured: Record<string, number | null>): Check[] {
  if ('error' in answers) return [];
  return def.rows(p, answers).map((row) => {
    const a = answers.values[row.key];
    const m = measured[row.key] ?? null;
    return {
      ...row,
      measured: m,
      formula: a ? a.si : null,
      formulaText: a ? a.text : null,
      // Equal to nine digits is equal: show the solver's own text, so a rounding tie (1.125) can't come out as 1.12 against 1.13.
      measuredText: m === null || !Number.isFinite(m) ? null : a ? (Math.abs(m - a.si) <= 1e-9 * Math.max(Math.abs(a.si), 1e-9) ? a.text : likeSolver(a.text, a.si, m)) : String(+m.toPrecision(4)),
    };
  });
}

// ─── Running headless ─────────────────────────────────────────────────

/** Steps a world until `done` says stop or the time runs out. */
function run(w: SandboxWorld, tmax: number, done: () => boolean) {
  const steps = Math.ceil(tmax / w.dt);
  for (let i = 0; i < steps; i++) {
    w.step();
    if (done()) return;
  }
}

/** Where the moment `tau` into the latest step falls on the clock. */
const when = (w: SandboxWorld, tau: number) => w.t - w.dt + tau;

/** Measures a flight: when the ball's bottom first comes down to the ground, how far it went, its highest point and its landing speed. */
function measureFlight(w: SandboxWorld, id: string, tmax: number) {
  const r = BALL_R;
  const x0 = w.frame().bodies[id].x;
  let top = w.frame().bodies[id].y;
  let T: number | null = null;
  let R: number | null = null;
  let vf: number | null = null;
  run(w, tmax, () => {
    const pk = peakIn(w, id);
    if (pk) top = Math.max(top, pk.y);
    const info = w.lastStep.get(id);
    if (!info) return true;
    const tau = crossing(w, id, { x: 0, y: 1 }, r, -1);
    if (tau !== null && (info.vy + info.ay * tau < 0)) {
      const p = at(info, tau);
      T = when(w, tau);
      R = p.x - x0;
      vf = Math.hypot(p.vx, p.vy);
      return true;
    }
    if (!info.hit) top = Math.max(top, w.frame().bodies[id].y);
    return false;
  });
  return { T, R, H: top - r, vf };
}

/** Upward crossings of a line (the middle of a swing), with exact times: the period from several swings, and the speed at the crossings. */
function measureSwing(w: SandboxWorld, id: string, n: { x: number; y: number }, c: number, swings: number, tmax: number) {
  const ups: number[] = [];
  let vMid = 0;
  let aEnd = 0;
  const a0 = w.frame().bodies[id];
  aEnd = Math.abs(n.x * a0.ax + n.y * a0.ay);
  run(w, tmax, () => {
    const tau = crossing(w, id, n, c, 1);
    const info = w.lastStep.get(id)!;
    if (tau !== null) {
      ups.push(when(w, tau));
      const p = at(info, tau);
      vMid = Math.max(vMid, Math.hypot(p.vx, p.vy));
    }
    if (turnIn(w, id, n) !== null) aEnd = Math.max(aEnd, Math.abs(n.x * info.ax + n.y * info.ay));
    return ups.length > swings;
  });
  return { T: ups.length > 1 ? (ups[ups.length - 1] - ups[0]) / (ups.length - 1) : null, vMid, aEnd };
}

// ─── The starters ─────────────────────────────────────────────────────

const G: ParamDef = { key: 'g', label: 'Gravity', symbol: 'g', unit: 'm/s²', min: 0.5, max: 30, step: 0.1, def: 9.8 };
const MASS = (def: number, key = 'm', label = 'Mass', symbol = 'm'): ParamDef => ({ key, label, symbol, unit: 'kg', min: 0.05, max: 50, step: 0.05, def });

const projectile: StarterDef = {
  id: 'projectile',
  label: 'Throw a ball',
  blurb: 'Launch a ball at an angle and see where it lands.',
  solver: { type: 'kinematics', mode: 'projectile', title: 'Kinematics' },
  params: [
    { key: 'v0', label: 'Launch speed', symbol: 'v₀', unit: 'm/s', min: 0.5, max: 80, step: 0.5, def: 15 },
    { key: 'angle', label: 'Launch angle', symbol: 'θ', unit: '°', min: 0, max: 85, step: 1, def: 40 },
    { key: 'h', label: 'Launch height', symbol: 'y₀', unit: 'm', min: 0, max: 200, step: 0.5, def: 0 },
    G,
    MASS(0.5),
    { key: 'drag', label: 'Air drag', symbol: 'k', unit: 'kg/m', min: 0, max: 0.2, step: 0.002, def: 0 },
  ],
  build: (p, follow) =>
    withStarter('projectile', p, world(p.g, { air: follow ? 0 : p.drag }), [
      ...ledge(p.h),
      ball('ball1', 0, p.h + BALL_R, { m: p.m, v0: p.v0, v0Angle: p.angle }),
      { id: 'probe1', kind: 'probe', body: 'ball1', ref: 'bottom' },
    ]),
  measure: (P, setup) => {
    const f = measureFlight(new SandboxWorld(P, setup, { dt: DT_EXACT }), 'ball1', 60);
    return { T: f.T, R: f.R, H: f.H, v_f: f.vf };
  },
  solve: (p) => fromKin({ mode: 'projectile', g: str(p.g), v0: str(p.v0), angle: str(p.angle), y0: str(p.h) }),
  rows: () => [
    { key: 'T', label: 'Time in the air', symbol: 'T' },
    { key: 'R', label: 'Range', symbol: 'R' },
    { key: 'H', label: 'Highest point', symbol: 'H' },
    { key: 'v_f', label: 'Landing speed', symbol: 'v_f' },
  ],
  note: (p, follow) => (!follow && p.drag > 0 ? 'The solver leaves out air, so the ball falls short of it.' : undefined),
};

const fall: StarterDef = {
  id: 'fall',
  label: 'Drop a ball',
  blurb: 'Let a ball fall from a height, or throw it straight down.',
  solver: { type: 'kinematics', mode: 'fall', title: 'Kinematics' },
  params: [
    { key: 'h', label: 'Height', symbol: 'h', unit: 'm', min: 0.2, max: 200, step: 0.5, def: 20 },
    { key: 'v0', label: 'Thrown down at', symbol: 'v₀', unit: 'm/s', min: 0, max: 50, step: 0.5, def: 0 },
    G,
    MASS(0.5),
  ],
  build: (p) =>
    withStarter('fall', p, world(p.g), [...ledge(p.h), ball('ball1', 0, p.h + BALL_R, { m: p.m, v0: p.v0, v0Angle: -90 }), { id: 'probe1', kind: 'probe', body: 'ball1', ref: 'bottom' }]),
  measure: (P, setup) => {
    const f = measureFlight(new SandboxWorld(P, setup, { dt: DT_EXACT }), 'ball1', 60);
    return { t: f.T, v: f.vf };
  },
  solve: (p) => {
    const base = { mode: 'fall', g: str(p.g), h: str(p.h), v0: str(p.v0) };
    return merge(fromKin({ ...base, find: 't', t: '' }), fromKin({ ...base, find: 'v', v: '' }));
  },
  rows: () => [
    { key: 't', label: 'Time to fall', symbol: 't' },
    { key: 'v', label: 'Speed at the bottom', symbol: 'v' },
  ],
};

/** The ramp starter's block: its size, and where its middle starts (a block's length up the slope from the bottom of its run). */
const RAMP_BLOCK = 0.3;

const ramp: StarterDef = {
  id: 'ramp',
  label: 'Block on a ramp',
  blurb: 'Slide a block down a ramp, with or without friction.',
  solver: { type: 'forces', mode: 'incline', title: 'Forces' },
  params: [
    { key: 'angle', label: 'Ramp angle', symbol: 'θ', unit: '°', min: 1, max: 85, step: 1, def: 30 },
    { key: 'mu', label: 'Friction', symbol: 'μ', unit: '', min: 0, max: 1.5, step: 0.01, def: 0.2 },
    { key: 'L', label: 'Slide length', symbol: 'L', unit: 'm', min: 0.5, max: 50, step: 0.5, def: 4 },
    MASS(2),
    G,
  ],
  build: (p) => {
    const s = RAMP_BLOCK;
    const th = rad(p.angle);
    const len = p.L + s;
    // The ramp's bottom corner is at the origin and it rises to the left; the block sits at the top, tilted with it.
    const up = { x: -Math.cos(th), y: Math.sin(th) };
    const n = { x: Math.sin(th), y: Math.cos(th) };
    const d = len - s / 2;
    return withStarter('ramp', p, world(p.g, { groundMu: p.mu }), [
      { id: 'ramp1', kind: 'ramp', x: 0, y: 0, angle: p.angle, length: len, mu: p.mu },
      block('block1', 'block', up.x * d + n.x * (s / 2 - SETTLE), up.y * d + n.y * (s / 2 - SETTLE), { w: s, h: s, m: p.m, angle: -p.angle, mu: p.mu }),
      { id: 'probe1', kind: 'probe', body: 'block1', ref: 'center' },
    ]);
  },
  measure: (P, setup, p) => {
    const w = new SandboxWorld(P, setup, { dt: DT_EXACT });
    const th = rad(p.angle);
    const down = { x: Math.cos(th), y: -Math.sin(th) };
    const s0 = w.frame().bodies.block1;
    const start = down.x * s0.x + down.y * s0.y;
    let t: number | null = null;
    let v: number | null = null;
    run(w, 60, () => {
      const tau = crossing(w, 'block1', down, start + p.L, 1);
      if (tau === null) {
        // Still for two seconds: friction holds it.
        const b = w.frame().bodies.block1;
        return w.t >= 2 && Math.hypot(b.vx, b.vy) < 1e-6;
      }
      const q = at(w.lastStep.get('block1')!, tau);
      t = when(w, tau);
      v = Math.hypot(q.vx, q.vy);
      return true;
    });
    if (t !== null && v !== null) return { a: v / t, t, v, moved: p.L };
    const e = w.frame().bodies.block1;
    return { a: 0, t: null, v: null, moved: down.x * e.x + down.y * e.y - start };
  },
  solve: (p) => fromTopic('forces', { mode: 'incline', g: str(p.g), m: str(p.m), angle: str(p.angle), mu: str(p.mu), L: str(p.L) }),
  rows: (_p, ans) =>
    'values' in ans && ans.values.a
      ? [
          { key: 'a', label: 'Acceleration', symbol: 'a' },
          { key: 't', label: 'Time to the bottom', symbol: 't' },
          { key: 'v', label: 'Speed at the bottom', symbol: 'v' },
        ]
      : [],
};

const spring: StarterDef = {
  id: 'spring',
  label: 'Mass on a spring',
  blurb: 'Pull a cart on a spring and let it bounce.',
  solver: { type: 'oscillations', mode: 'spring', title: 'Oscillations' },
  params: [
    MASS(1),
    { key: 'k', label: 'Spring constant', symbol: 'k', unit: 'N/m', min: 1, max: 500, step: 1, def: 20 },
    { key: 'A', label: 'Pulled out by', symbol: 'A', unit: 'm', min: 0.02, max: 1, step: 0.01, def: 0.3 },
  ],
  build: (p) => {
    const cart = block('cart1', 'cart', p.A, 0, { w: 0.4, h: 0.25, m: p.m, e: 0, mu: 0 });
    cart.y = restHeight(cart);
    // Long enough that the cart never reaches the wall, pulled out as far as it goes.
    const rest = 1.6;
    const wallX = -rest - cart.w / 2;
    return withStarter('spring', p, world(9.8, { groundMu: 0 }), [
      { id: 'platform1', kind: 'platform', x: wallX - PLATFORM_THICK / 2, y: 0.6, angle: 90, length: 1.2, mu: 0 },
      cart,
      { id: 'spring1', kind: 'spring', a: { world: { x: wallX, y: cart.y } }, b: { body: 'cart1', at: { x: -cart.w / 2, y: 0 } }, k: p.k, rest, damping: 0 },
      { id: 'probe1', kind: 'probe', body: 'cart1', ref: 'center' },
    ]);
  },
  measure: (P, setup, p) => {
    const w = new SandboxWorld(P, setup, { dt: DT_SWING });
    const T0 = 2 * Math.PI * Math.sqrt(p.m / p.k);
    const s = measureSwing(w, 'cart1', { x: 1, y: 0 }, 0, 3, T0 * 4);
    return { T: s.T, f: s.T ? 1 / s.T : null, ω: s.T ? (2 * Math.PI) / s.T : null, v_max: s.vMid, a_max: s.aEnd, E: 0.5 * p.m * s.vMid * s.vMid };
  },
  solve: (p) => fromTopic('oscillations', { mode: 'spring', find: 'T', T: '', m: str(p.m), k: str(p.k), A: str(p.A) }),
  rows: () => [
    { key: 'T', label: 'Period', symbol: 'T' },
    { key: 'v_max', label: 'Top speed', symbol: 'v_max' },
    { key: 'a_max', label: 'Biggest acceleration', symbol: 'a_max' },
    { key: 'E', label: 'Energy', symbol: 'E' },
  ],
};

/** How far a pendulum is pulled back while it follows a solver: the solver's formula is for small swings. */
export const FOLLOW_SWING = 2;
const BOB_R = 0.05;

const pendulum: StarterDef = {
  id: 'pendulum',
  label: 'Pendulum',
  blurb: 'Pull a pendulum back and time its swing.',
  solver: { type: 'oscillations', mode: 'pendulum', title: 'Oscillations' },
  params: [
    { key: 'L', label: 'Length', symbol: 'L', unit: 'm', min: 0.1, max: 20, step: 0.1, def: 1 },
    { key: 'angle', label: 'Pulled back', symbol: 'θ₀', unit: '°', min: 1, max: 80, step: 1, def: 15 },
    G,
    MASS(1),
  ],
  build: (p, follow) => {
    const th = rad(follow ? FOLLOW_SWING : p.angle);
    const pivot = { x: 0, y: p.L + BOB_R + 0.4 };
    return withStarter('pendulum', p, world(p.g), [
      ball('ball1', pivot.x + p.L * Math.sin(th), pivot.y - p.L * Math.cos(th), { r: BOB_R, m: p.m }),
      { id: 'rod1', kind: 'rod', a: { world: pivot }, b: { body: 'ball1', at: { x: 0, y: 0 } } },
      { id: 'probe1', kind: 'probe', body: 'ball1', ref: 'center' },
    ]);
  },
  measure: (P, setup, p) => {
    const w = new SandboxWorld(P, setup, { dt: DT_SWING });
    const s = measureSwing(w, 'ball1', { x: 1, y: 0 }, 0, 3, 4 * 2 * Math.PI * Math.sqrt(p.L / p.g) * 1.5);
    return { T: s.T, f: s.T ? 1 / s.T : null };
  },
  solve: (p) => fromTopic('oscillations', { mode: 'pendulum', find: 'T', T: '', g: str(p.g), L: str(p.L) }),
  rows: () => [
    { key: 'T', label: 'Period', symbol: 'T' },
    { key: 'f', label: 'Frequency', symbol: 'f' },
  ],
  note: (p, follow) => {
    const a = follow ? FOLLOW_SWING : p.angle;
    return a > 3 ? `The solver's formula is for small swings. Pulled back ${a}°, a real pendulum takes a little longer.` : undefined;
  },
};

const atwood: StarterDef = {
  id: 'atwood',
  label: 'Pulley (Atwood)',
  blurb: 'Two masses on a rope over a pulley: the heavier side goes down.',
  solver: { type: 'forces', mode: 'atwood', title: 'Forces' },
  params: [MASS(3, 'm1', 'Left mass', 'm₁'), MASS(5, 'm2', 'Right mass', 'm₂'), G],
  build: (p) => {
    const r = 0.25;
    const top = 4.5;
    const y = 2.2;
    const s = 0.3;
    return withStarter('atwood', p, world(p.g), [
      block('block1', 'block', -r, y, { w: s, h: s, m: p.m1 }),
      block('block2', 'block', r, y, { w: s, h: s, m: p.m2 }),
      { id: 'pulley1', kind: 'pulley', x: 0, y: top, r, a: { body: 'block1', at: { x: 0, y: s / 2 } }, b: { body: 'block2', at: { x: 0, y: s / 2 } } },
      { id: 'probe1', kind: 'probe', body: 'block2', ref: 'center' },
    ]);
  },
  measure: (P, setup) => {
    const w = new SandboxWorld(P, setup, { dt: DT_EXACT });
    w.runTo(0.25);
    const f = w.frame();
    return { a: -f.bodies.block2.ay, T: f.pull.pulley1 ?? null };
  },
  solve: (p) => fromTopic('forces', { mode: 'atwood', g: str(p.g), m1: str(p.m1), m2: str(p.m2) }),
  rows: () => [
    { key: 'a', label: 'Acceleration (right side down)', symbol: 'a' },
    { key: 'T', label: 'Rope tension', symbol: 'T' },
  ],
};

const collision: StarterDef = {
  id: 'collision',
  label: 'Cart crash',
  blurb: 'Two carts on a track run into each other, and stick or bounce.',
  solver: { type: 'momentum', mode: 'collision', title: 'Momentum' },
  params: [
    MASS(1, 'm1', 'Cart 1 mass', 'm₁'),
    { key: 'v1', label: 'Cart 1 velocity', symbol: 'v₁', unit: 'm/s', min: -10, max: 10, step: 0.1, def: 2 },
    MASS(1, 'm2', 'Cart 2 mass', 'm₂'),
    { key: 'v2', label: 'Cart 2 velocity', symbol: 'v₂', unit: 'm/s', min: -10, max: 10, step: 0.1, def: 0 },
    { key: 'bounce', label: 'When they meet', symbol: 'e', unit: '', min: 0, max: 1, step: 1, def: 0, toggle: ['They stick', 'They bounce'] },
  ],
  build: (p) => {
    const e = p.bounce >= 0.5 ? 1 : 0;
    const c1 = block('cart1', 'cart', -1.2, 0, { w: 0.5, h: 0.25, m: p.m1, e, mu: 0, v0: Math.abs(p.v1), v0Angle: p.v1 < 0 ? 180 : 0 });
    const c2 = block('cart2', 'cart', 0.2, 0, { w: 0.5, h: 0.25, m: p.m2, e, mu: 0, v0: Math.abs(p.v2), v0Angle: p.v2 < 0 ? 180 : 0 });
    c1.y = c2.y = restHeight(c1);
    return withStarter('collision', p, world(9.8, { groundMu: 0 }), [c1, c2, { id: 'probe1', kind: 'probe', body: 'cart1', ref: 'center' }, { id: 'probe2', kind: 'probe', body: 'cart2', ref: 'center' }]);
  },
  measure: (P, setup, p) => {
    const w = new SandboxWorld(P, setup, { dt: DT_EXACT });
    const KE = () => {
      const f = w.frame();
      return 0.5 * p.m1 * f.bodies.cart1.vx ** 2 + 0.5 * p.m2 * f.bodies.cart2.vx ** 2;
    };
    const KE_i = KE();
    const gap = 1.4 - 0.5;
    const closing = p.v1 - p.v2;
    if (closing <= 0) return { KE_i };
    // Run until well after they meet.
    w.runTo(gap / closing + 0.2);
    const f = w.frame();
    const out: Record<string, number | null> = { KE_i, KE_f: KE() };
    if (p.bounce >= 0.5) {
      out.v_1f = f.bodies.cart1.vx;
      out.v_2f = f.bodies.cart2.vx;
    } else out.v_f = (p.m1 * f.bodies.cart1.vx + p.m2 * f.bodies.cart2.vx) / (p.m1 + p.m2);
    return out;
  },
  solve: (p) => fromTopic('momentum', { mode: 'collision', m1: str(p.m1), v1: str(p.v1), m2: str(p.m2), v2: str(p.v2), kind: p.bounce >= 0.5 ? 'elastic' : 'sticky' }),
  rows: (p) => [
    ...(p.bounce >= 0.5
      ? [
          { key: 'v_1f', label: 'Cart 1 after', symbol: 'v₁f' },
          { key: 'v_2f', label: 'Cart 2 after', symbol: 'v₂f' },
        ]
      : [{ key: 'v_f', label: 'Velocity together', symbol: 'v_f' }]),
    { key: 'KE_i', label: 'Kinetic energy before', symbol: 'KE_i' },
    { key: 'KE_f', label: 'Kinetic energy after', symbol: 'KE_f' },
  ],
};

export const STARTERS: Record<StarterId, StarterDef> = { projectile, fall, ramp, spring, pendulum, atwood, collision };

/** A starter's numbers with every missing one at its default, and each held in range. */
export function paramsWithDefaults(def: StarterDef, p: Partial<Params> = {}): Params {
  const out: Params = {};
  for (const d of def.params) {
    const v = p[d.key];
    out[d.key] = typeof v === 'number' && Number.isFinite(v) ? Math.min(d.max, Math.max(d.min, v)) : d.def;
  }
  return out;
}

/** Builds a starter, measures it and asks its solver: everything the comparison table needs. */
export function runStarter(P: Planck, id: StarterId, raw: Partial<Params>, follow = false) {
  const def = STARTERS[id];
  const p = paramsWithDefaults(def, raw);
  const setup = def.build(p, follow);
  const answers = def.solve(p);
  const measured = def.measure(P, setup, p);
  return { def, p, setup, answers, measured, checks: checksFor(def, p, answers, measured), note: def.note?.(p, follow) };
}

// ─── Links with solvers ───────────────────────────────────────────────

/** Which starter acts out a solver's mode, if any. */
export function starterFor(type: string, mode: unknown): StarterId | null {
  if (type === 'kinematics') return mode === 'projectile' ? 'projectile' : mode === 'fall' ? 'fall' : null;
  if (type === 'forces') return mode === 'incline' ? 'ramp' : mode === 'atwood' ? 'atwood' : null;
  if (type === 'oscillations') return mode === 'spring' ? 'spring' : mode === 'pendulum' ? 'pendulum' : null;
  if (type === 'momentum') return mode === 'collision' ? 'collision' : null;
  return null;
}

/** For each starter number, the keys solvers share it under (Kinematics' keys, then the topic solvers' letters). */
export const TAKES: Record<StarterId, Record<string, string[]>> = {
  projectile: { v0: ['v0'], angle: ['angle', 'θ'], h: ['y0', 'h'], g: ['g'], m: ['m'] },
  fall: { h: ['h'], v0: ['v0'], g: ['g'], m: ['m'] },
  ramp: { angle: ['θ', 'angle'], mu: ['μ', 'mu'], L: ['L'], m: ['m'], g: ['g'] },
  spring: { m: ['m'], k: ['k'], A: ['A'] },
  pendulum: { L: ['L'], g: ['g'], m: ['m'] },
  atwood: { m1: ['m_1', 'm1'], m2: ['m_2', 'm2'], g: ['g'] },
  collision: { m1: ['m_1', 'm1'], v1: ['v_1', 'v1'], m2: ['m_2', 'm2'], v2: ['v_2', 'v2'] },
};

/** The starter numbers a solver's quantities give (SI, angles in degrees, as solvers share them). Out-of-range ones are left out. */
export function paramsFrom(id: StarterId, quantities: Quantity[]): Params {
  const out: Params = {};
  const defs = STARTERS[id].params;
  for (const [param, keys] of Object.entries(TAKES[id])) {
    const q = keys.map((k) => quantities.find((x) => x.key === k)).find((x) => x && Number.isFinite(x.value));
    const d = defs.find((x) => x.key === param);
    if (!q || !d || q.value < d.min || q.value > d.max) continue;
    out[param] = q.value;
  }
  return out;
}

/** The old Simulation window's scenes, and the starter each became. */
const OLD_SCENES: Record<string, StarterId> = { projectile: 'projectile', ramp: 'ramp', spring: 'spring', pendulum: 'pendulum' };

/**
 * The setup a sandbox window's saved data describes. A window saved by the old
 * Simulation (a scene and its numbers) opens as the matching starter.
 */
export function setupFromData(data: Record<string, unknown> | undefined): Setup {
  if (data?.setup) return normalizeSetup(data.setup);
  const old = typeof data?.scene === 'string' ? OLD_SCENES[data.scene] : undefined;
  if (old) {
    const raw = (data?.params ?? {}) as Partial<Params>;
    const p = paramsWithDefaults(STARTERS[old], raw);
    // The old projectile's drag was per kilogram; the sandbox's is a force.
    if (old === 'projectile' && typeof raw.drag === 'number') p.drag = Math.min(0.2, raw.drag * p.m);
    return STARTERS[old].build(p, false);
  }
  return normalizeSetup(undefined);
}

const DIMS: Record<string, string> = { m: 'length', 'm/s': 'velocity', 'm/s²': 'acceleration', s: 'time', '°': 'angle', kg: 'mass', J: 'energy', 'N/m': 'spring', N: 'force', Hz: 'frequency' };
const qUnit = (u: string) => u.replace(/²/g, '^2') || undefined;

/** What a starter shares with linked windows: its numbers (under the keys solvers use), then what it measured. */
export function starterQuantities(id: StarterId, p: Params, checks: Check[]): Quantity[] {
  const def = STARTERS[id];
  const out: Quantity[] = def.params
    .filter((d) => !d.toggle)
    .map((d) => ({ key: TAKES[id][d.key]?.[0] ?? d.key, label: d.label, symbol: d.symbol, value: p[d.key], unit: qUnit(d.unit), dim: DIMS[d.unit] }));
  for (const c of checks) {
    if (c.measured === null || !Number.isFinite(c.measured) || out.some((q) => q.key === c.key)) continue;
    const unit = c.formulaText?.replace(/^[−-]?[\d.]+(?:\s*×\s*10[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+)?\s*/, '') ?? '';
    // Shared in SI, which is what the measured number is.
    out.push({ key: c.key, label: `${c.label} (measured)`, symbol: c.symbol, value: c.measured, unit: unit === '°' ? undefined : qUnit(unit), dim: DIMS[unit.replace('^2', '²')] });
  }
  return out;
}
