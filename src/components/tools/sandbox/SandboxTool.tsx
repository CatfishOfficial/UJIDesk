/**
 * The Physics Sandbox window. Bring things in from the palette, set them up
 * while time is paused, then run the experiment, measure, and run it again.
 *
 * - physics/sandbox has the physics (model, Planck world, probes, starters);
 *   this folder has the window: the stage, palette, inspector and data panel.
 * - At the start, edits change the setup (saved in the window, undoable).
 *   Paused mid-run, they change only that moment (useRun.ts).
 * - Starters act out solver problems and compare with the solver itself.
 *   Linked to Kinematics, Forces, Oscillations or Momentum, the sandbox loads
 *   the matching starter with their numbers and follows them.
 * - Linked graphs get the probes' recordings; linked windows get the probes'
 *   readings and a starter's measured values.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Compass, FlaskConical, Table, Link2, Maximize, Minus, Pause, Play, Plus, RotateCcw, Ruler, SkipForward, Timer, X, Grid3x3, Spline } from 'lucide-react';
import { useWindowData, useWorkspace } from '../../../state/store';
import { useUI } from '../../../state/ui';
import { svgPoint } from '../physics/PhysicsStage';
import { setSandboxActions } from './bridge';
import { useSandboxPrefs } from './prefs';

/** Linked windows (graphs, solvers) become small panels inside the sandbox; off until those exist. */
const SHOW_PANELS = false;
import { useSmooth } from '../../ui/Smooth';
import { Select } from '../../ui/controls/Select';
import { ContextMenu, MenuItem, MenuSeparator } from '../../ui/ContextMenu';
import { isBody, removeEl, type BodyEl, type End, type Kind, type Setup, type Vec } from '../../../physics/sandbox/model';
import { DT_EXACT, DT_PLAY, SandboxWorld, type Planck } from '../../../physics/sandbox/world';
import { CHANNELS, read } from '../../../physics/sandbox/probes';
import { STARTERS, STARTER_IDS, isStarterId, paramsFrom, paramsWithDefaults, runStarter, setupFromData, starterFor, starterQuantities, starterSheet, type StarterId } from '../../../physics/sandbox/presets';
import { compileLaws, lawsOf, withLaw } from '../../../physics/sandbox/laws';
import { useLawHover } from '../../../links/sandboxLaws';
import { useFeed } from '../../../links/feed';
import { useLinksOf } from '../../../links/links';
import { linkFlow } from '../../../links/fx';
import { OverTime } from '../../../links/OverTime';
import type { FeedLaws, Quantity, Series } from '../../../links/types';
import { fitCamera, include, toWorldPt, zoomAt, type Camera, type Insets } from './camera';
import { fmtN } from './draw';
import { addAt, addJoin, addOnBody, addPulley, duplicate, endAt, moveEl } from './edits';
import { infoOf, labelOf } from './kinds';
import { DEFAULT_HOTBAR, Hotbar } from './Hotbar';
import { Inspector } from './Inspector';
import { DataPanel, type StarterTable } from './DataPanel';
import { Stage, type Tool } from './Stage';
import { useRun } from './useRun';

type Data = {
  setup?: Setup;
  /** Takes linked solvers' numbers as they solve (on unless the student stops it). */
  follow?: boolean;
  /** The old Simulation window's data, read once into a setup. */
  scene?: string;
  params?: unknown;
};

type Placing = { kind: Kind; from?: Vec; a?: End; c?: Vec; bodyA?: string };

const SPEEDS = [0.1, 0.25, 0.5, 1, 2];
const speedLabel = (s: number) => (s === 1 ? 'Real time' : s === 0.5 ? '½× slow' : s === 0.25 ? '¼× slow' : s < 1 ? `${s}× slow` : `${s}× fast`);
const SUBS = '₀₁₂₃₄₅₆₇₈₉';
const sub = (id: string) => [...(/(\d+)$/.exec(id)?.[1] ?? '')].map((d) => SUBS[Number(d)]).join('');
const sameEls = (a: Setup, b: Setup) => JSON.stringify(a.els) === JSON.stringify(b.els) && JSON.stringify(a.world) === JSON.stringify(b.world);

/**
 * Faint paths showing where each moving body will go, worked out ahead: up to
 * six seconds, and for each body only until its second bump (a ball's first
 * bounce shows; it rolling away doesn't).
 */
function preview(P: Planck, setup: Setup): Vec[][] {
  const moving = setup.els.filter((e): e is BodyEl => isBody(e) && !e.fixed);
  if (!moving.length) return [];
  const w = new SandboxWorld(P, setup, { dt: DT_PLAY });
  const paths: Vec[][] = moving.map((b) => [{ x: b.x, y: b.y }]);
  const bumps = moving.map(() => 0);
  let still = 0;
  for (let i = 1; i <= 240 * 6 && still < 120 && bumps.some((n) => n < 2); i++) {
    w.step();
    moving.forEach((b, j) => {
      if (w.lastStep.get(b.id)?.hit) bumps[j]++;
    });
    if (i % 8) continue;
    const f = w.frame();
    let fast = false;
    moving.forEach((b, j) => {
      const s = f.bodies[b.id];
      if (!s || bumps[j] >= 2) return;
      paths[j].push({ x: s.x, y: s.y });
      if (Math.hypot(s.vx, s.vy) > 0.02) fast = true;
    });
    still = fast ? 0 : still + 8;
  }
  return paths.filter((p) => p.length > 2 && Math.hypot(p[p.length - 1].x - p[0].x, p[p.length - 1].y - p[0].y) > 0.02);
}

export function SandboxTool({ winId }: { winId: string }) {
  const [data, update] = useWindowData<Data>(winId);
  const smooth = useSmooth();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const setup = useMemo(() => setupFromData(data as Record<string, unknown>), [data.setup, data.scene, data.params]);
  const save = useCallback(
    (next: Setup, opts?: { merge?: string | false; record?: boolean }) => update({ setup: next, scene: undefined, params: undefined }, opts),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [winId],
  );

  // ─── Is this an untouched starter? Then it runs at the exact step and compares with its solver. ───
  const starterId = setup.starter && isStarterId(setup.starter.id) ? (setup.starter.id as StarterId) : null;
  const starterP = starterId ? paramsWithDefaults(STARTERS[starterId], setup.starter!.params) : null;
  const builtAs = useMemo(() => {
    if (!starterId || !starterP) return null;
    for (const f of [false, true]) if (sameEls(STARTERS[starterId].build(starterP, f), setup)) return { follow: f };
    return null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setup]);

  const run = useRun(setup, { dt: builtAs ? DT_EXACT : DT_PLAY });

  // ─── Laws rewritten in a linked Formula window (physics/sandbox/laws.ts) ───
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rewritten = useMemo(() => Object.keys(compileLaws(setup)), [JSON.stringify(setup.laws ?? {}), setup.els.length]);
  const lawMarks = useMemo(() => new Set(rewritten.map((k) => k.split(':')[0])), [rewritten]);
  const glow = useLawHover((s) => (s.at?.win === winId ? s.at.el : null));
  const putBack = (key: string) => save(withLaw(setup, key, null), { merge: false });

  // ─── Selection, placing, tools ───
  const [selected, setSelected] = useState<string | null>(null);
  const [placing, setPlacing] = useState<Placing | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>(null);
  const { snap, paths, setSnap, setPaths } = useSandboxPrefs();
  const [draft, setDraft] = useState<Setup | null>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; id: string | null } | null>(null);
  const [experiments, setExperiments] = useState<{ x: number; y: number } | null>(null);
  const [confirm, setConfirm] = useState<StarterId | 'empty' | null>(null);
  const bagOpen = useUI((s) => s.backpackOpen);
  const root = useRef<HTMLDivElement>(null);
  /** Keys go to the sandbox again after a menu closes. */
  const focusStage = () => window.requestAnimationFrame(() => root.current?.querySelector<SVGElement>('.sbx-stage')?.focus({ preventScroll: true }));
  const closeMenu = () => {
    setMenu(null);
    focusStage();
  };

  const playing = run.status === 'playing';
  // Things can be changed any time: at the start (the setup), paused mid-run, or while it runs.
  const editable = run.ready;
  // Mid-run, the moment is what's edited (bodies where they are, moving as they are), live while it runs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const moment = useMemo(() => (run.status !== 'setup' && !run.atStart ? run.moment() : null), [run.status, run.atStart, run.t, run.tick]);
  const shown = draft ?? (playing ? run.view : (moment ?? run.view));
  /** What an edit starts from: the setup, or this moment (right now, while it runs). */
  const base = (): Setup => (playing ? run.moment() : moment) ?? shown;
  const snapStep = snap ? 0.05 : 0;

  /** An edit: to the setup at the start, or to this moment mid-run (and it keeps running). */
  const apply = (next: Setup, merge?: string) => {
    if (run.atStart && !playing) save(next, merge ? { merge } : undefined);
    else run.editMoment(next);
  };

  // ─── Camera ───
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [cam, setCam] = useState<Camera | null>(null);
  const fitNext = useRef(true);
  // The stage fills the screen under floating panels: fitting keeps things in the open part.
  const [dataOpen, setDataOpen] = useState(() => !!setup.starter);
  const narrow = size.w > 0 && size.w < 760;
  const insets: Insets = { top: 64, right: narrow ? 12 : 316, bottom: 156 + (dataOpen ? 214 : 0), left: 12 };
  const ghosts = useMemo(() => (paths && run.P && run.atStart ? preview(run.P, shown) : []), [paths, run.P, run.atStart, shown]);
  const fit = () => size.w > 0 && setCam(fitCamera(setup, size.w, size.h, ghosts.flat(), insets));
  /** Play, first zooming out if what's about to happen would leave the stage. */
  const play = () => {
    if (run.atStart && cam && ghosts.length) setCam(include(cam, size.w, size.h, ghosts.flat(), insets));
    run.toggle();
  };
  useEffect(() => {
    if (!fitNext.current || !size.w || (paths && !run.P)) return;
    fitNext.current = false;
    fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.w, size.h, setup, run.P]);

  // ─── Starters ───
  const loadStarter = (id: StarterId | 'empty', p?: Record<string, number>, follow = false, record = true) => {
    const next = id === 'empty' ? { v: 1 as const, world: { ...setup.world, ground: true }, els: [] } : STARTERS[id].build(paramsWithDefaults(STARTERS[id], p), follow);
    setSelected(null);
    setPlacing(null);
    fitNext.current = true;
    save(next, { record });
  };
  const pickExperiment = (id: StarterId | 'empty') => {
    setExperiments(null);
    const builtByHand = setup.els.length > 0 && !builtAs;
    if (builtByHand) setConfirm(id);
    else loadStarter(id);
  };

  // The comparison table: run headless at the exact step, a moment after the numbers settle.
  const [table, setTable] = useState<StarterTable | null>(null);
  useEffect(() => {
    if (!starterId || !starterP) return setTable(null);
    const def = STARTERS[starterId];
    const base = { title: def.label, solver: def.solver.title, checks: [] as StarterTable['checks'] };
    if (!builtAs) {
      setTable({ ...base, off: 'You changed the setup by hand, so this is your own experiment now. Pick the starter again from Experiments to compare with the solver.' });
      return;
    }
    if (rewritten.length) {
      setTable({ ...base, off: 'You changed a law, so the solver’s answer no longer applies. Put the usual law back to compare again.' });
      return;
    }
    if (!run.P) return;
    setTable((t) => (t && t.title === base.title ? { ...t, busy: true } : { ...base, busy: true }));
    const id = window.setTimeout(() => {
      const r = runStarter(run.P!, starterId, starterP, builtAs.follow);
      setTable({ ...base, checks: r.checks, note: r.note, error: 'error' in r.answers ? r.answers.error : undefined });
    }, 120);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setup, builtAs, run.P, rewritten.length]);

  // ─── Acting out a linked solver ───
  const partners = useLinksOf(winId);
  const follow = data.follow !== false;
  const [source, setSource] = useState<{ id: string; title: string } | null>(null);
  const seen = useRef(new Map<string, number>());
  const feedSig = useFeed((s) => partners.map((id) => `${id}:${s.feeds[id]?.at ?? ''}`).join(','));
  const modeOf = (id: string) => {
    const w = useWorkspace.getState().windows[id];
    return w ? starterFor(w.type, (w.data.inputs as { mode?: unknown } | undefined)?.mode) : null;
  };
  const actable = useWorkspace((s) => partners.filter((id) => s.windows[id] && starterFor(s.windows[id].type, (s.windows[id].data.inputs as { mode?: unknown } | undefined)?.mode)).join(','));
  const pull = (id: string, force = false) => {
    const to = modeOf(id);
    const f = useFeed.getState().feeds[id];
    if (!to || !f || f.empty) return false;
    if (!force && seen.current.get(id) === f.at) return false;
    seen.current.set(id, f.at);
    const got = paramsFrom(to, f.quantities);
    if (!Object.keys(got).length) return false;
    const keep = starterId === to && starterP ? starterP : {};
    loadStarter(to, { ...keep, ...got }, true, false);
    setSource({ id, title: f.title });
    linkFlow(id, winId);
    if (smooth) window.setTimeout(() => run.play(), 350);
    return true;
  };
  useEffect(() => {
    if (!follow) return;
    for (const id of partners) pull(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedSig, follow]);
  useEffect(() => {
    if (source && !partners.includes(source.id)) setSource(null);
  }, [partners, source]);
  const offer = !follow || !source ? actable.split(',').filter(Boolean)[0] : null;
  const offerTitle = useFeed((s) => (offer ? s.feeds[offer]?.title : undefined));

  // ─── What it shares ───
  // The starter's own solver formulas, while it's still the starter (built by it, laws as usual).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const solverSheet = useMemo(() => (starterId && starterP && builtAs && !rewritten.length ? starterSheet(starterId, starterP) : null), [setup, builtAs, rewritten.length]);
  const probes = setup.els.filter((e) => e.kind === 'probe');
  const series = useMemo((): Series[] => {
    const out: Series[] = [];
    const rec = run.recorder;
    if (!rec.t.length || run.end <= 0) return out;
    for (const pr of run.world?.setup.els.filter((e) => e.kind === 'probe') ?? []) {
      if (pr.kind !== 'probe') continue;
      const body = run.world!.setup.els.find((e) => e.id === pr.body);
      const name = body ? labelOf(body) : labelOf(pr);
      for (const c of CHANNELS) {
        if (c.key === 'angle') continue;
        const points = rec.series(pr.id, c.key, 60);
        if (points.length < 2) continue;
        const vals = points.map((q) => q[1]);
        out.push({ key: `${pr.id}.${c.key}`, label: `${name}: ${c.label.toLowerCase()}`, expr: '', points, symbol: `${c.symbol}${sub(pr.body)}`, tmin: 0, tmax: run.end, unit: c.unit || undefined, first: c.key === 'y' || c.key === 'speed', range: [Math.min(...vals), Math.max(...vals)] });
      }
    }
    return out;
    // Recordings grow as it runs: share them once a simulated second, and when it stops, not sixty times a second.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run.status === 'playing' ? `playing:${Math.floor(run.end)}` : `${run.status}:${run.end}`, probes.length]);
  useEffect(() => {
    const q: Quantity[] = [];
    if (starterId && starterP && builtAs && !rewritten.length && table && !table.off) q.push(...starterQuantities(starterId, starterP, table.checks));
    const w = run.world;
    const f = run.frame;
    if (w && f)
      for (const pr of w.setup.els) {
        if (pr.kind !== 'probe') continue;
        const r = read(w, f, pr);
        const body = w.setup.els.find((e) => e.id === pr.body);
        if (!r || !body) continue;
        for (const c of CHANNELS) {
          if (c.key === 'angle' || c.key === 'x') continue;
          q.push({ key: `${pr.body}.${c.key}`, label: `${labelOf(body)} ${c.label.toLowerCase()}`, symbol: `${c.symbol}${sub(pr.body)}`, value: +r[c.key].toPrecision(6), unit: c.unit.replace('²', '^2') || undefined });
        }
      }
    const laws: FeedLaws = {
      groups: lawsOf(w?.setup ?? setup, f),
      running: !run.atStart,
      ...(solverSheet && starterId ? { starter: { title: STARTERS[starterId].label, solver: STARTERS[starterId].solver.title, sheet: solverSheet } } : {}),
    };
    useFeed.getState().publish(winId, { title: 'Physics Sandbox', quantities: q, series, laws });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [winId, series, table, playing ? 'playing' : run.t, solverSheet, run.world]);
  useEffect(() => () => useFeed.getState().clear(winId), [winId]);
  // Linked graphs put a dot at this moment on each recording.
  useEffect(() => void useFeed.getState().setCursor(winId, run.t), [winId, run.t]);
  useEffect(() => () => void useFeed.getState().setCursor(winId, null), [winId]);

  // ─── Stopwatch: simulated time between two presses ───
  const [watch, setWatch] = useState<{ from: number; to: number | null } | null>(null);
  const watchTime = watch ? (watch.to ?? run.t) - watch.from : 0;
  const pressWatch = () => {
    if (!watch) setWatch({ from: run.t, to: null });
    else if (watch.to === null) setWatch({ ...watch, to: run.t });
    else setWatch(null);
  };

  // ─── Placing things ───
  const pick = (kind: Kind) => {
    setTool(null);
    const info = infoOf(kind);
    if (placing?.kind === kind) return stopPlacing();
    // Joining things takes a few clicks: time waits. A body or surface just drops in, even while it runs.
    if (info.place !== 'drop') run.pause();
    if (info.place === 'drop') {
      // Clicked in: bodies and gates are set down on the ground (dragged in, they go where they're let go).
      // The middle of the open part of the stage (not under the panels).
      const c = cam ? toWorldPt(cam, size.w, size.h, { x: (insets.left + size.w - insets.right) / 2, y: (insets.top + size.h - insets.bottom) / 2 }) : { x: 0, y: 1 };
      const onGround = shown.world.ground && (info.group === 'Bodies' || kind === 'gate' || kind === 'ramp');
      if (onGround) c.y = kind === 'gate' ? 0.35 : 0;
      const done = addAt(base(), kind, c, snapStep);
      if (!done) return setHint('That’s as many things as the stage holds.');
      apply(done.setup);
      setSelected(done.id);
      return;
    }
    setPlacing({ kind });
    setHint(info.place === 'join' ? `${info.name}: click the first end, on a body or empty space.` : info.place === 'pulley' ? 'Pulley: click where its wheel goes.' : `${info.name}: click the body it goes on.`);
  };
  const stopPlacing = () => {
    setPlacing(null);
    setHint(null);
  };
  const place = (p: Vec, body: BodyEl | null) => {
    if (!placing) return;
    const info = infoOf(placing.kind);
    const finish = (r: { setup: Setup; id: string } | null) => {
      if (!r) return setHint('That’s as many things as the stage holds.');
      apply(r.setup);
      setSelected(r.id);
      stopPlacing();
    };
    if (info.place === 'onBody') {
      if (!body) return setHint(`Click a body to put the ${info.name.toLowerCase()} on.`);
      return finish(addOnBody(base(), placing.kind as 'pin' | 'push' | 'probe', body, p));
    }
    if (info.place === 'join') {
      const end = endAt(base(), p, snapStep);
      if (!placing.a) {
        setPlacing({ ...placing, a: end, from: 'world' in end ? end.world : p });
        return setHint(`${info.name}: now click the other end.`);
      }
      if ('body' in end && 'body' in placing.a && end.body === placing.a.body) return setHint('Pick a different body, or empty space, for the other end.');
      return finish(addJoin(base(), placing.kind as 'spring' | 'rope' | 'rod', placing.a, end));
    }
    // A pulley: the wheel, then the two bodies its rope holds.
    if (!placing.c) {
      const r = (v: number) => (snapStep ? +(Math.round(v / snapStep) * snapStep).toFixed(4) : +v.toFixed(4));
      setPlacing({ ...placing, c: { x: r(p.x), y: r(p.y) } });
      return setHint('Pulley: now click the first body its rope holds.');
    }
    if (!body) return setHint('Click a body: the rope’s ends hold bodies.');
    if (!placing.bodyA) {
      setPlacing({ ...placing, bodyA: body.id, from: p });
      return setHint('Pulley: now click the other body.');
    }
    const a = shown.els.find((e) => e.id === placing.bodyA);
    if (!a || !isBody(a) || a.id === body.id) return setHint('Pick a different body for the other end.');
    finish(addPulley(base(), placing.c, a, body));
  };

  const remove = (id: string) => {
    apply(removeEl(base(), id));
    setSelected(null);
  };

  // ─── Keys ───
  const onKey = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest('input, textarea, select, [contenteditable]')) return;
    // 1–9: the hotbar.
    if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const k = DEFAULT_HOTBAR[Number(e.key) - 1];
      if (k) {
        e.preventDefault();
        pick(k);
      }
      return;
    }
    if (e.key === 'Escape') {
      if (placing) stopPlacing();
      else if (tool) setTool(null);
      else setSelected(null);
      return;
    }
    if (e.key === ' ' && (t.closest('.sbx-stage') || t === document.body)) {
      e.preventDefault();
      play();
      return;
    }
    if (!editable || !selected) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      remove(selected);
    } else if ((e.key === 'd' || e.key === 'D') && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      const r = duplicate(base(), selected);
      if (r) {
        apply(r.setup);
        setSelected(r.id);
      }
    } else if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      const d = e.shiftKey ? 0.01 : 0.1;
      const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0;
      const dy = e.key === 'ArrowDown' ? -d : e.key === 'ArrowUp' ? d : 0;
      apply(moveEl(base(), selected, dx, dy), `sbx-nudge:${selected}`);
    }
  };

  // The sandbox is the whole screen: its keys work wherever focus is, except in its panels and the backpack.
  const keyRef = useRef(onKey);
  keyRef.current = onKey;
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t === document.body || root.current?.contains(t)) keyRef.current(e);
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  }, []);
  // The backpack is the inventory: it brings things in through here (BagViews.tsx).
  const actRef = useRef({ pick, dropAt: (_k: Kind, _at: Vec) => {}, experiment: pickExperiment });
  actRef.current = {
    pick,
    dropAt: (k: Kind, at: Vec) => {
      // Springs, ropes, pushes… ask where they go, wherever they were let go.
      if (infoOf(k).place !== 'drop') return pick(k);
      const el = root.current?.querySelector<SVGSVGElement>('.sbx-stage');
      if (!el || !cam || !editable) return;
      const p = toWorldPt(cam, size.w, size.h, svgPoint(el, { clientX: at.x, clientY: at.y }));
      const done = addAt(base(), k, p, snapStep);
      if (!done) return setHint('That’s as many things as the stage holds.');
      apply(done.setup);
      setSelected(done.id);
    },
    experiment: pickExperiment,
  };
  useEffect(() => {
    setSandboxActions({
      pick: (k) => actRef.current.pick(k),
      dropAt: (k, at) => actRef.current.dropAt(k, at),
      experiment: (id) => actRef.current.experiment(id),
      get current() {
        return currentStarter.current;
      },
    });
    return () => setSandboxActions(null);
  }, []);
  const currentStarter = useRef<StarterId | null>(null);
  currentStarter.current = starterId && builtAs ? starterId : null;

  // A starter opens the data drawer: its table is the point.
  useEffect(() => {
    if (starterId) setDataOpen(true);
  }, [starterId]);

  // A selection that's gone (taken away, undone) is dropped.
  useEffect(() => {
    if (selected && !shown.els.some((e) => e.id === selected)) setSelected(null);
  }, [shown, selected]);

  const gateTimes = useMemo(() => {
    const out: Record<string, string> = {};
    for (const g of run.gates) out[g.gate] = `${fmtN(g.t)} s`;
    return out;
  }, [run.gates.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const status = !run.ready
    ? 'Getting the physics ready…'
    : run.ended
      ? run.ended
      : run.atStart && !playing
        ? 'Setting up: time is paused. Press Play to run it.'
        : run.changed
          ? 'You changed this run.'
          : playing
            ? 'Running. Grab a moving thing to pull or throw it, or drag a held one.'
            : 'Paused. Change anything, then play on from here.';
  const selEl = selected ? shown.els.find((e) => e.id === selected) : undefined;
  const menuEl = menu?.id ? shown.els.find((e) => e.id === menu.id) : undefined;

  return (
    <div className={`sbx${selEl ? ' has-sel' : ''}`} ref={root}>
      <div className="sbx-bar sbx-float">
        <button type="button" className="btn btn-sm" onClick={() => useWorkspace.getState().leaveSandbox()} title="Back to the desk (the sandbox keeps everything)">
          <ArrowLeft size={14} /> Desk
        </button>
        <span className="sbx-sep" />
        <button type="button" className="btn btn-sm sbx-experiments" onClick={(e) => setExperiments({ x: e.clientX, y: e.clientY })} aria-haspopup="menu">
          <FlaskConical size={14} /> Experiments
        </button>
        {starterId && builtAs && <span className="sbx-badge-name">{STARTERS[starterId].label}</span>}
        <span className="sbx-bar-gap" />
        <div className="sbx-tools" role="toolbar" aria-label="Measuring">
          <button type="button" className={`btn btn-quiet btn-sm${tool === 'ruler' ? ' is-on' : ''}`} aria-pressed={tool === 'ruler'} onClick={() => (stopPlacing(), setTool(tool === 'ruler' ? null : 'ruler'))} title="Ruler: drag on the stage to measure a distance">
            <Ruler size={14} /> <span className="rt-label">Ruler</span>
          </button>
          <button type="button" className={`btn btn-quiet btn-sm${tool === 'protractor' ? ' is-on' : ''}`} aria-pressed={tool === 'protractor'} onClick={() => (stopPlacing(), setTool(tool === 'protractor' ? null : 'protractor'))} title="Protractor: drag from a corner to read an angle from flat">
            <Compass size={14} /> <span className="rt-label">Protractor</span>
          </button>
          <button type="button" className={`btn btn-quiet btn-sm sbx-watch${watch ? ' is-on' : ''}`} onClick={pressWatch} title={!watch ? 'Stopwatch: start' : watch.to === null ? 'Stopwatch: stop' : 'Stopwatch: clear'}>
            <Timer size={14} /> <span className="rt-label">{watch ? `${fmtN(watchTime)} s` : 'Stopwatch'}</span>
          </button>
          <span className="sbx-sep" />
          <button type="button" className={`btn btn-quiet btn-sm btn-icon${snap ? ' is-on' : ''}`} aria-pressed={snap} onClick={() => setSnap(!snap)} title="Snap to the grid (5 cm)">
            <Grid3x3 size={14} />
          </button>
          <button type="button" className={`btn btn-quiet btn-sm btn-icon${paths ? ' is-on' : ''}`} aria-pressed={paths} onClick={() => setPaths(!paths)} title="Show where things will go">
            <Spline size={14} />
          </button>
          <span className="sbx-sep" />
          <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => cam && setCam(zoomAt(cam, size.w, size.h, { x: size.w / 2, y: size.h / 2 }, 1 / 1.25))} aria-label="Zoom out" title="Zoom out">
            <Minus size={14} />
          </button>
          <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => cam && setCam(zoomAt(cam, size.w, size.h, { x: size.w / 2, y: size.h / 2 }, 1.25))} aria-label="Zoom in" title="Zoom in">
            <Plus size={14} />
          </button>
          <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={fit} aria-label="Fit everything in" title="Fit everything in">
            <Maximize size={14} />
          </button>
          {/* Graphs over time come back as a sandbox panel (they'd open on the hidden board now). */}
          {SHOW_PANELS && (
            <>
              <span className="sbx-sep" />
              <OverTime winId={winId} series={series} />
            </>
          )}
        </div>
      </div>

      {(source && follow) || offer ? (
        <div className="sbx-follow">
          <Link2 size={13} />
          {source && follow ? (
            <>
              <span>
                Acting out <b>{source.title}</b>'s problem.
              </span>
              <button type="button" className="btn btn-quiet btn-sm" onClick={() => update({ follow: false })} title="Keep these numbers and stop following">
                <X size={12} /> Stop
              </button>
            </>
          ) : (
            <>
              <span>
                <b>{offerTitle ?? 'A linked solver'}</b> is linked.
              </span>
              <button
                type="button"
                className="btn btn-quiet btn-sm"
                onClick={() => {
                  update({ follow: true });
                  pull(offer!, true);
                }}
              >
                Act out its problem
              </button>
            </>
          )}
        </div>
      ) : null}

      {confirm && (
        <div className="sbx-follow sbx-confirm" role="alert">
          <span>{confirm === 'empty' ? 'Clear the stage?' : `Swap your setup for ${STARTERS[confirm].label}?`} You can undo it.</span>
          <button type="button" className="btn btn-sm" onClick={() => (loadStarter(confirm), setConfirm(null))}>
            {confirm === 'empty' ? 'Clear it' : 'Swap'}
          </button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={() => setConfirm(null)}>
            Keep mine
          </button>
        </div>
      )}

      <div className="sbx-stage-wrap">
        {cam && (
          <Stage
            setup={shown}
            editable={editable && !playing}
            live={playing}
            onGrab={run.grab}
            onGrabMove={run.moveGrab}
            onGrabEnd={run.letGo}
            onLiveMove={(id, dx, dy) => {
              const m = run.moment();
              if (m) run.moveLive(moveEl(m, id, dx, dy));
            }}
            showStart={run.atStart && !playing}
            selected={selected}
            onSelect={setSelected}
            cam={cam}
            onCam={setCam}
            onSize={setSize}
            placing={placing}
            onPlace={place}
            onDraft={setDraft}
            onCommit={(next) => {
              setDraft(null);
              apply(next);
            }}
            onContext={(x, y, id) => {
              if (id) setSelected(id);
              setMenu({ x, y, id });
            }}
            onDropKind={(kind, p) => {
              if (!editable) return;
              const done = addAt(base(), kind, p, snapStep);
              if (done) {
                apply(done.setup);
                setSelected(done.id);
              }
            }}
            ghosts={ghosts}
            gateTimes={gateTimes}
            tool={tool}
            snap={snapStep}
            label={`Physics Sandbox stage, at ${fmtN(run.t)} s`}
            marker={`sbx-${winId}`}
            glow={glow}
            lawMarks={lawMarks}
          />
        )}
        {!cam && <SizeProbe onSize={(s) => (setSize(s), setCam(fitCamera(setup, s.w, s.h, [], insets)))} />}
        {hint && (
          <div className="sbx-hintbar" role="status">
            {hint}
            {placing && (
              <button type="button" className="btn btn-quiet btn-sm" onClick={stopPlacing}>
                Stop
              </button>
            )}
          </div>
        )}
        {setup.els.length === 0 && !placing && run.ready && (
          <p className="sbx-empty">
            Bring things in from the bar below or the backpack, or pick one of the <b>Experiments</b>.
          </p>
        )}
      </div>

      <div className="sbx-side">
        <Inspector
          setup={playing ? (moment ?? shown) : shown}
          selected={selEl ? selected : null}
          editable={editable}
          atStart={run.atStart}
          onChange={(next, merge) => apply(next, merge)}
          onStarter={(p) => starterId && loadStarter(starterId, p, builtAs?.follow ?? false)}
          onDelete={remove}
          rewritten={rewritten}
          onPutBack={putBack}
        />
      </div>

      <div className="sbx-dock">
        {dataOpen && (
          <div className="sbx-drawer sbx-float">
            <DataPanel setup={run.world?.setup ?? setup} world={run.world} frame={run.frame} gates={run.gates} table={table} selected={selected} onSelect={setSelected} />
          </div>
        )}
        <div className="sbx-status" aria-live="polite">
          <span>{status}</span>
          {!run.atStart && !playing && run.ready && (
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              onClick={() => {
                const m = run.moment();
                if (!m) return;
                const { starter: _drop, ...rest } = m;
                save(rest);
              }}
              title="Make this moment the new start: everything where it is, moving as it is"
            >
              Keep this as the setup
            </button>
          )}
        </div>
        <div className="pstage-bar sbx-transport">
          <button type="button" className="btn btn-sm btn-icon sbx-play" onClick={play} disabled={!run.ready || !!run.ended} aria-label={playing ? 'Pause' : 'Play'} title={playing ? 'Pause (Space)' : 'Play (Space)'}>
            {playing ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <button type="button" className="btn btn-quiet btn-sm btn-icon" onClick={() => run.step()} disabled={!run.ready || playing || !!run.ended} aria-label="Step forward 0.05 s" title="Step forward 0.05 s">
            <SkipForward size={14} />
          </button>
          <button type="button" className="btn btn-quiet btn-sm" onClick={run.reset} disabled={!run.ready || (run.atStart && run.end === 0)} title="Back to the setup, at t = 0">
            <RotateCcw size={14} /> Reset
          </button>
          <input
            type="range"
            className="pstage-scrub"
            min={0}
            max={Math.max(run.end, 1e-6)}
            step={1 / 60}
            value={run.t}
            disabled={run.end <= 0}
            onChange={(e) => {
              run.pause();
              run.scrub(Number(e.target.value));
            }}
            aria-label="Time so far"
            aria-valuetext={`${fmtN(run.t)} s`}
            style={{ '--p': `${run.end > 0 ? (run.t / run.end) * 100 : 0}%` } as React.CSSProperties}
          />
          <span className="pstage-time">
            <i>t</i> = {run.t.toFixed(2)} s
          </span>
          <Select className="pstage-speed" label="Playback speed" value={String(run.speed)} options={SPEEDS.map((x) => ({ id: String(x), label: speedLabel(x) }))} onChange={(v) => run.setSpeed(Number(v))} />
        <button type="button" className={`btn btn-quiet btn-sm${dataOpen ? ' is-on' : ''}`} aria-pressed={dataOpen} onClick={() => setDataOpen(!dataOpen)} title="Probes, photogates, and a starter beside its solver">
          <Table size={14} /> Data
        </button>
        </div>
        <Hotbar slots={DEFAULT_HOTBAR} onPick={pick} placing={placing?.kind ?? null} disabled={!run.ready} onMore={() => useUI.getState().setBackpack(!bagOpen, 'sbx-inventory')} moreOpen={bagOpen} />
      </div>

      {experiments && (
        <ContextMenu x={experiments.x} y={experiments.y} label="Experiments" onClose={() => setExperiments(null)}>
          {STARTER_IDS.map((id) => (
            <MenuItem key={id} onSelect={() => pickExperiment(id)} hint={STARTERS[id].solver.title}>
              {STARTERS[id].label}
            </MenuItem>
          ))}
          <MenuSeparator />
          <MenuItem onSelect={() => pickExperiment('empty')}>Empty stage</MenuItem>
        </ContextMenu>
      )}
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} label={menuEl ? labelOf(menuEl) : 'Stage'} onClose={closeMenu}>
          {menuEl && isBody(menuEl) && editable && (
            <>
              <MenuItem onSelect={() => (closeMenu(), (() => {
                const b = base();
                apply({ ...b, els: b.els.map((e) => (e.id === menuEl.id && isBody(e) ? { ...e, fixed: !e.fixed } : e)) });
              })())}>{menuEl.fixed ? 'Let it move' : 'Hold it in place'}</MenuItem>
              <MenuItem
                onSelect={() => {
                  closeMenu();
                  const r = addOnBody(base(), 'probe', menuEl, menuEl);
                  if (r) apply(r.setup);
                }}
              >
                Add a probe
              </MenuItem>
              <MenuItem
                onSelect={() => {
                  closeMenu();
                  const r = addOnBody(base(), 'push', menuEl, menuEl);
                  if (r) (apply(r.setup), setSelected(r.id));
                }}
              >
                Add a push
              </MenuItem>
              {(() => {
                const pin = shown.els.find((e) => e.kind === 'pin' && e.body === menuEl.id);
                return pin ? (
                  <MenuItem onSelect={() => (closeMenu(), remove(pin.id))}>Unpin it</MenuItem>
                ) : (
                  <MenuItem
                    onSelect={() => {
                      closeMenu();
                      const r = addOnBody(base(), 'pin', menuEl, menuEl);
                      if (r) apply(r.setup);
                    }}
                  >
                    Pin it at its middle
                  </MenuItem>
                );
              })()}
            </>
          )}
          {menuEl && editable && duplicate(shown, menuEl.id) && (
            <MenuItem
              hint="Ctrl D"
              onSelect={() => {
                closeMenu();
                const r = duplicate(base(), menuEl.id);
                if (r) (apply(r.setup), setSelected(r.id));
              }}
            >
              Make a copy
            </MenuItem>
          )}
          {menuEl && editable && (
            <MenuItem hint="Delete" onSelect={() => (closeMenu(), remove(menuEl.id))}>
              Take it away
            </MenuItem>
          )}
          {menuEl && editable && <MenuSeparator />}
          <MenuItem onSelect={() => (closeMenu(), fit())}>Fit everything in</MenuItem>
        </ContextMenu>
      )}
    </div>
  );
}

/** Measures the stage's box before the camera exists (the first fit needs its size). */
function SizeProbe({ onSize }: { onSize: (s: { w: number; h: number }) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && el.clientWidth > 0) onSize({ w: el.clientWidth, h: el.clientHeight });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={ref} className="sbx-stage sbx-sizer" />;
}
