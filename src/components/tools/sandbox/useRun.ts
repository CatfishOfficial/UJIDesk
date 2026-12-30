/**
 * Running a sandbox setup: Planck loaded on first use, the clock, the history
 * the time slider scrubs through, and tinkering mid-run.
 *
 * Two ways to edit (Solomon's "both"):
 * - At the start (t = 0, nothing changed), edits change the setup itself; the
 *   window saves those.
 * - Paused mid-run, edits change only this moment: the world is rebuilt from
 *   "this moment as a setup" (world.momentSetup) with the edit, keeping the
 *   clock, and the run carries on from there. Reset goes back to the setup;
 *   "Keep this as the setup" saves this moment as the new start.
 *
 * Each history entry remembers its own world, so scrubbing back past an edit
 * and pressing Play carries on from that world.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isBody, type El, type ProbeEl, type Setup, type Vec } from '../../../physics/sandbox/model';
import { SandboxWorld, DT_PLAY, type Frame, type Laws, type Planck, type Snapshot } from '../../../physics/sandbox/world';
import { Recorder, SAMPLE, gateHits, type GateHit } from '../../../physics/sandbox/probes';

let planck: Planck | null = null;
let loading: Promise<Planck> | null = null;
/** Planck is only fetched when a sandbox opens. */
export function loadPlanck(): Promise<Planck> {
  if (planck) return Promise.resolve(planck);
  loading ??= import('planck').then((m) => (planck = m as unknown as Planck));
  return loading;
}

/** The longest run kept (for the time slider and graphs). */
export const MAX_T = 120;

interface Entry {
  t: number;
  world: SandboxWorld;
  snap: Snapshot;
  frame: Frame;
  /** Whether the run had been tinkered with by then. */
  changed: boolean;
}

export type Status = 'setup' | 'playing' | 'paused';

/** A setup with every body where a frame has it (for drawing a moment). */
export function posed(base: Setup, frame: Frame | null): Setup {
  if (!frame) return base;
  return {
    ...base,
    els: base.els.map((el): El => {
      const b = isBody(el) ? frame.bodies[el.id] : undefined;
      return b && isBody(el) ? { ...el, x: b.x, y: b.y, angle: (b.angle * 180) / Math.PI } : el;
    }),
  };
}

export function useRun(setup: Setup, opts: { dt?: number; laws?: Laws } = {}) {
  const dt = opts.dt ?? DT_PLAY;
  const [P, setP] = useState<Planck | null>(planck);
  useEffect(() => {
    if (!P) loadPlanck().then(setP);
  }, [P]);

  const world = useRef<SandboxWorld | null>(null);
  const history = useRef<Entry[]>([]);
  const at = useRef(-1);
  const recorder = useRef(new Recorder());
  const gates = useRef<GateHit[]>([]);
  const [status, setStatus] = useState<Status>('setup');
  const [changed, setChanged] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [ended, setEnded] = useState<string | null>(null);
  // Bumped whenever the picture should redraw.
  const [tick, setTick] = useState(0);
  const statusRef = useRef(status);
  statusRef.current = status;
  /** Played with while running (a grab, a move, an edit): what's recorded from now on is a changed run. */
  const dirty = useRef(false);
  const redraw = () => setTick((n) => n + 1);

  const probesOf = (s: Setup) => s.els.filter((e): e is ProbeEl => e.kind === 'probe');

  const record = (w: SandboxWorld, isChanged: boolean) => {
    const frame = w.frame();
    history.current.push({ t: w.t, world: w, snap: w.snapshot(), frame, changed: isChanged });
    at.current = history.current.length - 1;
    recorder.current.take(w, frame, probesOf(w.setup), true);
  };

  const build = useCallback(
    (s: Setup, t0 = 0) => (P ? new SandboxWorld(P, s, { dt, laws: opts.laws, t0 }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [P, dt, opts.laws],
  );

  /** Back to the setup at t = 0. */
  const reset = useCallback(() => {
    const w = build(setup);
    world.current = w;
    history.current = [];
    recorder.current = new Recorder();
    gates.current = [];
    dirty.current = false;
    setChanged(false);
    setEnded(null);
    setStatus('setup');
    if (w) record(w, false);
    redraw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [build, setup]);

  // A new setup (an edit at the start, undo, a starter, a linked solver) starts over.
  const setupKey = useMemo(() => JSON.stringify(setup), [setup]);
  useEffect(() => {
    reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setupKey, build]);

  /** Throws away everything after the moment being shown, so the run can go on from it. */
  const cutFuture = () => {
    const i = at.current;
    const e = history.current[i];
    if (!e) return;
    if (i < history.current.length - 1) {
      history.current.length = i + 1;
      e.world.restore(e.snap);
      recorder.current.cut(e.t);
      gates.current = gates.current.filter((g) => g.t <= e.t + 1e-9);
      setChanged(e.changed);
      dirty.current = false;
    }
    world.current = e.world;
    setEnded(null);
  };

  // ─── The clock ───
  useEffect(() => {
    if (status !== 'playing') return;
    let last = performance.now();
    let budget = 0;
    let frame = requestAnimationFrame(function go(now) {
      const w = world.current;
      if (!w) return;
      // Simulated seconds this frame, held to 0.1 s so a slow frame doesn't jump ahead.
      budget += Math.min(0.1, ((now - last) / 1000) * speed);
      last = now;
      while (budget >= w.dt) {
        const isChanged = dirty.current || (history.current[at.current]?.changed ?? false);
        w.step();
        budget -= w.dt;
        gates.current.push(...gateHits(w));
        if (w.t >= (history.current[history.current.length - 1]?.t ?? 0) + SAMPLE - 1e-9) record(w, isChanged);
        if (w.t >= MAX_T) {
          setEnded(`The run stops at ${MAX_T} s.`);
          setStatus('paused');
          redraw();
          return;
        }
      }
      redraw();
      frame = requestAnimationFrame(go);
    });
    return () => cancelAnimationFrame(frame);
  }, [status, speed]);
  // A hand lets go when the run stops.
  useEffect(() => {
    if (status !== 'playing') world.current?.letGo();
  }, [status]);

  const play = () => {
    if (!world.current) return;
    if (ended) return;
    cutFuture();
    setStatus('playing');
  };
  const pause = () => setStatus((s) => (s === 'playing' ? 'paused' : s));
  /** Moves on a short way (0.05 s) and pauses there. */
  const step = (by = 0.05) => {
    const w = world.current;
    if (!w || ended) return;
    cutFuture();
    const isChanged = history.current[at.current]?.changed ?? false;
    const until = w.t + by;
    while (w.t < until - w.dt / 2) {
      w.step();
      gates.current.push(...gateHits(w));
      if (w.t >= history.current[history.current.length - 1].t + SAMPLE - 1e-9) record(w, isChanged);
    }
    record(w, isChanged);
    setStatus('paused');
    redraw();
  };
  /** Shows the moment nearest `t` from the run so far, paused. */
  const scrub = (t: number) => {
    const h = history.current;
    if (!h.length) return;
    let lo = 0;
    let hi = h.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (h[mid].t < t) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0 && Math.abs(h[lo - 1].t - t) < Math.abs(h[lo].t - t)) lo--;
    at.current = lo;
    setStatus(lo === 0 && !h[0].changed ? 'setup' : 'paused');
    redraw();
  };

  const shown = history.current[at.current];
  const t = shown?.t ?? 0;
  const atStart = at.current <= 0 && !shown?.changed;

  /** This moment as a setup (bodies where they are now, moving as they are now). */
  const moment = (): Setup | null => {
    // Running: the world as it is this instant.
    if (statusRef.current === 'playing' && world.current) return world.current.momentSetup();
    const e = history.current[at.current];
    if (!e) return null;
    e.world.restore(e.snap);
    return e.world.momentSetup();
  };

  /** Marks the run as played with. */
  const touched = () => {
    dirty.current = true;
    setChanged(true);
  };

  /** Tinkering mid-run: the run carries on from this moment with `next` in place of it. */
  const editMoment = (next: Setup) => {
    // Running: swap the world for one built from `next` at this instant, and keep going.
    if (statusRef.current === 'playing' && world.current) {
      const held = world.current.holding;
      world.current.letGo();
      const w = build(next, world.current.t);
      if (!w) return;
      world.current = w;
      if (held) w.grab(held, { x: 0, y: 0 }, w.frame().bodies[held] ?? { x: 0, y: 0 });
      touched();
      redraw();
      return;
    }
    const e = history.current[at.current];
    if (!e) return;
    cutFuture();
    const w = build(next, e.t);
    if (!w) return;
    world.current = w;
    // The edited moment replaces the shown one.
    history.current.length = at.current;
    recorder.current.cut(e.t - 1e-6);
    record(w, true);
    setChanged(true);
    setStatus('paused');
    redraw();
  };

  /** Grabs a moving body while it runs (`at` in the body's own frame). */
  const grab = (id: string, at: Vec, to: Vec): boolean => {
    const w = world.current;
    if (!w || statusRef.current !== 'playing' || !w.grab(id, at, to)) return false;
    touched();
    return true;
  };
  /** Moves held things (fixed bodies, ramps, platforms, gates) while it runs. */
  const moveLive = (next: Setup) => {
    const w = world.current;
    if (!w || statusRef.current !== 'playing') return;
    w.moveStill(next);
    touched();
  };

  return {
    ready: !!P,
    P,
    status,
    t,
    /** The latest time run so far (the slider's end). */
    end: history.current.length ? history.current[history.current.length - 1].t : 0,
    atStart,
    changed,
    ended,
    speed,
    setSpeed,
    /** The world and frame being shown (for readings). */
    world: shown?.world ?? world.current,
    frame: shown?.frame ?? null,
    /** What to draw: the setup at the start, else this moment. */
    view: shown && !atStart ? posed(shown.snap.setup ?? shown.world.setup, shown.frame) : setup,
    recorder: recorder.current,
    gates: gates.current,
    tick,
    play,
    pause,
    toggle: () => (status === 'playing' ? pause() : play()),
    step,
    scrub,
    reset,
    moment,
    editMoment,
    grab,
    moveGrab: (to: Vec) => world.current?.moveGrab(to),
    letGo: () => world.current?.letGo(),
    moveLive,
  };
}

export type Run = ReturnType<typeof useRun>;
