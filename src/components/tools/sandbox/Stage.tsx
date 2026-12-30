/**
 * The sandbox's stage: draws a setup (or a moment of a run), and turns
 * pointer input into edits.
 *
 * - Press a thing to select it; drag it to move it (while time is paused).
 * - While time runs: grab a moving body and pull or throw it; drag held
 *   things (fixed bodies, ramps, platforms, gates) and the run carries on.
 * - Drag a selected thing's handles to resize, turn or re-attach it, or drag a
 *   body's arrow to set how fast it starts.
 * - Drag empty space to look around; scroll (or the buttons) to zoom.
 * - While placing a connector, presses pick its ends instead.
 * - The ruler and protractor measure with a drag.
 */
import { useEffect, useLayoutEffect, useRef, useState, type DragEvent, type PointerEvent as RPointerEvent } from 'react';
import { isBody, toLocal, toWorld, type BodyEl, type Kind, type Setup, type Vec } from '../../../physics/sandbox/model';
import { svgPoint } from '../physics/PhysicsStage';
import { gridStep, px, toWorldPt, worldTransform, zoomAt, type Camera } from './camera';
import { Overlay, WorldShapes, fmtN, startLen } from './draw';
import { bodyAt, dragHandle, handlesOf, moveEl, setStart, type Handle } from './edits';
import { bottomDrop } from '../../../physics/sandbox/probes';

export const DRAG_KIND = 'application/x-uji-sandbox';

export type Tool = 'ruler' | 'protractor' | null;

interface Props {
  setup: Setup;
  /** Paused: things can be moved and changed. */
  editable: boolean;
  /** Time is running: presses grab moving bodies and drag held things. */
  live?: boolean;
  /** Grabs a moving body by a point on it (in its own frame); false if it can't be. */
  onGrab?: (id: string, at: Vec, to: Vec) => boolean;
  onGrabMove?: (to: Vec) => void;
  onGrabEnd?: () => void;
  /** Drags a held thing while time runs, by this much since the last move. */
  onLiveMove?: (id: string, dx: number, dy: number) => void;
  /** At the start: bodies show the arrow for how fast they start. */
  showStart: boolean;
  selected: string | null;
  onSelect: (id: string | null) => void;
  cam: Camera;
  onCam: (c: Camera) => void;
  onSize: (s: { w: number; h: number }) => void;
  /** Placing something: presses go to `onPlace`. `from` is the first end picked, for the rubber band. */
  placing: { from?: Vec } | null;
  onPlace: (p: Vec, body: BodyEl | null) => void;
  onDraft: (next: Setup | null) => void;
  onCommit: (next: Setup) => void;
  onContext: (x: number, y: number, id: string | null) => void;
  onDropKind: (kind: Kind, p: Vec) => void;
  /** Faint paths of where things will go. */
  ghosts: Vec[][];
  gateTimes: Record<string, string>;
  tool: Tool;
  snap: number;
  label: string;
  marker: string;
  /** Lit up from a linked Formula window. */
  glow?: string | null;
  /** Elements whose law was rewritten. */
  lawMarks?: Set<string>;
}

type Drag =
  | { kind: 'pan'; start: Vec; cam: Camera; moved: boolean }
  | { kind: 'move'; id: string; start: Vec; base: Setup; moved: boolean }
  | { kind: 'handle'; id: string; h: Handle; base: Setup; moved: boolean }
  | { kind: 'measure'; a: Vec }
  | { kind: 'grab'; id: string }
  | { kind: 'live'; id: string; last: Vec; moved: boolean };

/** What can be dragged while time runs without rebuilding the world. */
const LIVE_MOVABLE = new Set(['ramp', 'platform', 'gate']);

export function Stage(p: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 800, h: 460 });
  const drag = useRef<Drag | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [hover, setHover] = useState<Vec | null>(null);
  const [measure, setMeasure] = useState<{ a: Vec; b: Vec } | null>(null);
  /** A body held while running: the point held (its own frame) and where the pointer is. */
  const [held, setHeld] = useState<{ id: string; at: Vec; to: Vec } | null>(null);

  useLayoutEffect(() => {
    const el = svg.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 0 && h > 0) setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => p.onSize(size), [size]); // eslint-disable-line react-hooks/exhaustive-deps

  // Scrolling zooms round the pointer (a native listener: React's wheel events can't stop the page scrolling).
  const camRef = useRef(p.cam);
  camRef.current = p.cam;
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const at = svgPoint(el, e);
      p.onCam(zoomAt(camRef.current, el.clientWidth, el.clientHeight, at, Math.exp(-e.deltaY * 0.0015)));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [p.onCam]); // eslint-disable-line react-hooks/exhaustive-deps

  const { w, h } = size;
  const W = (e: { clientX: number; clientY: number }) => toWorldPt(p.cam, w, h, svgPoint(svg.current!, e));
  const P = (q: Vec) => px(p.cam, w, h, q);

  /** What was pressed: a handle, an element, or nothing. */
  const hit = (e: RPointerEvent<SVGSVGElement>) => {
    const t = e.target as Element;
    const handle = t.closest('[data-handle]');
    if (handle) return { id: handle.getAttribute('data-id')!, h: handle.getAttribute('data-handle') as Handle };
    const id = t.closest('[data-id]')?.getAttribute('data-id');
    return { id: id && id !== 'ground' ? id : null, h: null };
  };

  const down = (e: RPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    svg.current?.focus({ preventScroll: true });
    const at = W(e);
    if (p.tool) {
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { kind: 'measure', a: at };
      setMeasure({ a: at, b: at });
      return;
    }
    if (p.placing) {
      p.onPlace(at, bodyAt(p.setup, at));
      return;
    }
    const { id, h: handle } = hit(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (p.live && id) {
      p.onSelect(id);
      const el = p.setup.els.find((x) => x.id === id);
      if (el && isBody(el) && !el.fixed) {
        const local = toLocal(el, at);
        if (p.onGrab?.(id, local, at)) {
          drag.current = { kind: 'grab', id };
          setHeld({ id, at: local, to: at });
        }
        return;
      }
      if (el && ((isBody(el) && el.fixed) || LIVE_MOVABLE.has(el.kind))) drag.current = { kind: 'live', id, last: at, moved: false };
      return;
    }
    if (id && handle && p.editable) {
      drag.current = { kind: 'handle', id, h: handle, base: p.setup, moved: false };
      return;
    }
    if (id) {
      p.onSelect(id);
      const el = p.setup.els.find((x) => x.id === id);
      const movable = el && el.kind !== 'pin' && el.kind !== 'push' && el.kind !== 'probe';
      if (p.editable && movable) drag.current = { kind: 'move', id, start: at, base: p.setup, moved: false };
      return;
    }
    drag.current = { kind: 'pan', start: svgPoint(svg.current!, e), cam: p.cam, moved: false };
  };

  const move = (e: RPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    const at = W(e);
    if (p.placing) setHover(at);
    if (!d) return;
    if (d.kind === 'measure') return setMeasure({ a: d.a, b: at });
    if (d.kind === 'grab') {
      p.onGrabMove?.(at);
      setHeld((g) => g && { ...g, to: at });
      return;
    }
    if (d.kind === 'live') {
      if (!d.moved) {
        d.moved = true;
        setDragging(d.id);
      }
      p.onLiveMove?.(d.id, at.x - d.last.x, at.y - d.last.y);
      d.last = at;
      return;
    }
    if (d.kind === 'pan') {
      const s = svgPoint(svg.current!, e);
      if (!d.moved && Math.hypot(s.x - d.start.x, s.y - d.start.y) < 3) return;
      d.moved = true;
      p.onCam({ ...d.cam, cx: d.cam.cx - (s.x - d.start.x) / d.cam.scale, cy: d.cam.cy + (s.y - d.start.y) / d.cam.scale });
      return;
    }
    if (!d.moved) {
      d.moved = true;
      setDragging(d.id);
    }
    if (d.kind === 'move') return p.onDraft(moveEl(d.base, d.id, at.x - d.start.x, at.y - d.start.y, p.snap));
    const el = d.base.els.find((x) => x.id === d.id);
    if (d.h === 'v0' && el && isBody(el)) {
      const c = P(el);
      const s = svgPoint(svg.current!, e);
      return p.onDraft(setStart(d.base, d.id, Math.hypot(s.x - c.x, s.y - c.y), (Math.atan2(c.y - s.y, s.x - c.x) * 180) / Math.PI));
    }
    p.onDraft(dragHandle(d.base, d.id, d.h, at, p.snap));
  };

  const up = () => {
    const d = drag.current;
    drag.current = null;
    setDragging(null);
    if (!d) return;
    if (d.kind === 'measure') return;
    if (d.kind === 'grab') {
      p.onGrabEnd?.();
      setHeld(null);
      return;
    }
    if (d.kind === 'live') return;
    if (d.kind === 'pan') {
      if (!d.moved) p.onSelect(null);
      return;
    }
    if (d.moved) p.onCommit(p.setup);
    else p.onDraft(null);
  };

  const onDrop = (e: DragEvent<SVGSVGElement>) => {
    const kind = e.dataTransfer.getData(DRAG_KIND) as Kind;
    if (!kind) return;
    e.preventDefault();
    p.onDropKind(kind, W(e));
  };

  // ─── Grid ───
  const step = gridStep(p.cam.scale);
  const tl = toWorldPt(p.cam, w, h, { x: 0, y: 0 });
  const br = toWorldPt(p.cam, w, h, { x: w, y: h });
  const xs: number[] = [];
  const ys: number[] = [];
  for (let x = Math.ceil(tl.x / step) * step; x <= br.x; x += step) xs.push(x);
  for (let y = Math.ceil(br.y / step) * step; y <= tl.y; y += step) ys.push(y);

  const sel = p.selected ? p.setup.els.find((e) => e.id === p.selected) : undefined;
  // On something tiny on screen, resize and turn handles would cover it: zoom in to get them.
  const tiny = sel && isBody(sel) && (sel.kind === 'ball' ? sel.r : Math.min(sel.w, sel.h) / 2) * p.cam.scale < 14;
  const handles = sel && p.editable && !p.live ? handlesOf(p.setup, sel).filter((x) => !(tiny && (x.h === 'size' || x.h === 'turn'))) : [];
  const dragged = dragging ? p.setup.els.find((e) => e.id === dragging) : undefined;
  const from = p.placing?.from;

  return (
    <svg
      ref={svg}
      className={`sbx-stage${p.tool || p.placing ? ' is-aiming' : ''}${p.live ? ' is-live' : ''}${held ? ' is-holding' : ''}${drag.current?.kind === 'pan' ? ' is-panning' : ''}`}
      viewBox={`0 0 ${w} ${h}`}
      role="application"
      aria-label={p.label}
      tabIndex={0}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={() => setHover(null)}
      onContextMenu={(e) => {
        e.preventDefault();
        const id = (e.target as Element).closest('[data-id]')?.getAttribute('data-id');
        p.onContext(e.clientX, e.clientY, id && id !== 'ground' ? id : null);
      }}
      onDragOver={(e) => e.dataTransfer.types.includes(DRAG_KIND) && e.preventDefault()}
      onDrop={onDrop}
    >
      <defs>
        {['push', 'v'].map((k) => (
          <marker key={k} id={`${p.marker}-${k}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" className={`sbx-head is-${k}`} />
          </marker>
        ))}
      </defs>
      <g className="sbx-grid" aria-hidden>
        {xs.map((x) => (
          <line key={`x${x}`} x1={P({ x, y: 0 }).x} y1={0} x2={P({ x, y: 0 }).x} y2={h} />
        ))}
        {ys.map((y) => (
          <line key={`y${y}`} x1={0} y1={P({ x: 0, y }).y} x2={w} y2={P({ x: 0, y }).y} />
        ))}
      </g>
      <g transform={worldTransform(p.cam, w, h)}>
        {p.ghosts.map((path, i) => (
          <polyline key={i} className="sbx-ghost" points={path.map((q) => `${q.x},${q.y}`).join(' ')} />
        ))}
        <WorldShapes setup={p.setup} selected={p.selected} scale={p.cam.scale} glow={p.glow} />
      </g>
      <Overlay setup={p.setup} cam={p.cam} w={w} h={h} selected={p.selected} showStart={p.showStart} gateTimes={p.gateTimes} marker={p.marker} glow={p.glow} lawMarks={p.lawMarks} />

      {/* Handles for the selected thing, and the starting-velocity arrow tips. */}
      {p.editable && !p.live && (
        <g className="sbx-handles">
          {handles.map(({ h: hd, at }) => {
            const q = P(at);
            return (
              <g key={hd} className={`sbx-handle is-${hd}`} data-id={sel!.id} data-handle={hd}>
                <circle className="sbx-handle-halo" cx={q.x} cy={q.y} r={11} />
                <circle className="sbx-handle-dot" cx={q.x} cy={q.y} r={hd === 'turn' ? 4.5 : 5} />
              </g>
            );
          })}
          {p.showStart &&
            p.setup.els.filter(isBody).map((b) => {
              if (b.fixed || (b.id !== p.selected && b.v0 <= 0)) return null;
              const c = P(b);
              const len = b.v0 > 0 ? startLen(b.v0) : (b.kind === 'ball' ? b.r : b.w / 2) * p.cam.scale + 22;
              const a = (b.v0Angle * Math.PI) / 180;
              const q = { x: c.x + Math.cos(a) * len, y: c.y - Math.sin(a) * len };
              return (
                <g key={`v0-${b.id}`} className={`sbx-handle is-v0${b.v0 <= 0 ? ' is-idle' : ''}`} data-id={b.id} data-handle="v0">
                  <title>Drag to set how fast it starts</title>
                  <circle className="sbx-handle-halo" cx={q.x} cy={q.y} r={11} />
                  <circle className="sbx-handle-dot" cx={q.x} cy={q.y} r={4.5} />
                </g>
              );
            })}
          {sel?.kind === 'push' &&
            (() => {
              const b = p.setup.els.find((x) => x.id === sel.body);
              if (!b || !isBody(b)) return null;
              const c = P(b);
              const len = Math.min(96, 26 + 14 * Math.log2(1 + sel.F));
              const a = (sel.angle * Math.PI) / 180;
              return (
                <g className="sbx-handle is-push" data-id={sel.id} data-handle="v0">
                  <circle className="sbx-handle-halo" cx={c.x + Math.cos(a) * len} cy={c.y - Math.sin(a) * len} r={11} />
                  <circle className="sbx-handle-dot" cx={c.x + Math.cos(a) * len} cy={c.y - Math.sin(a) * len} r={4.5} />
                </g>
              );
            })()}
        </g>
      )}

      {/* While dragging a body: its height, and how fast it starts. */}
      {dragged && isBody(dragged) && (
        <g className="sbx-tag" pointerEvents="none">
          {(() => {
            const c = P(dragged);
            const bottom = dragged.y - bottomDrop(dragged, (dragged.angle * Math.PI) / 180);
            const text = drag.current?.kind === 'handle' && (drag.current as { h: Handle }).h === 'v0' ? `v₀ = ${fmtN(dragged.v0)} m/s at ${fmtN(dragged.v0Angle)}°` : `height ${fmtN(Math.max(0, bottom))} m`;
            return (
              <text x={c.x} y={c.y + (dragged.kind === 'ball' ? dragged.r : dragged.h / 2) * p.cam.scale + 18} textAnchor="middle">
                {text}
              </text>
            );
          })()}
        </g>
      )}

      {/* A held body: a line from the point held to the pointer. */}
      {held &&
        (() => {
          const el = p.setup.els.find((x) => x.id === held.id);
          if (!el || !isBody(el)) return null;
          const a = P(toWorld(el, held.at));
          const b = P(held.to);
          return (
            <g className="sbx-hand" pointerEvents="none">
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
              <circle cx={a.x} cy={a.y} r={3.5} />
              <circle className="is-to" cx={b.x} cy={b.y} r={5} />
            </g>
          );
        })()}

      {from && hover && <line className="sbx-rubber" x1={P(from).x} y1={P(from).y} x2={P(hover).x} y2={P(hover).y} pointerEvents="none" />}

      {measure && Math.hypot(measure.b.x - measure.a.x, measure.b.y - measure.a.y) > 1e-6 && (
        <g className="sbx-measure" pointerEvents="none">
          <line x1={P(measure.a).x} y1={P(measure.a).y} x2={P(measure.b).x} y2={P(measure.b).y} />
          {p.tool === 'protractor' && <line className="is-flat" x1={P(measure.a).x} y1={P(measure.a).y} x2={P(measure.a).x + Math.max(40, Math.abs(P(measure.b).x - P(measure.a).x))} y2={P(measure.a).y} />}
          <circle cx={P(measure.a).x} cy={P(measure.a).y} r={3} />
          <circle cx={P(measure.b).x} cy={P(measure.b).y} r={3} />
          <text x={P(measure.b).x + 8} y={P(measure.b).y - 8}>
            {p.tool === 'protractor'
              ? `${fmtN((Math.atan2(measure.b.y - measure.a.y, Math.abs(measure.b.x - measure.a.x)) * 180) / Math.PI)}° from flat`
              : `${fmtN(Math.hypot(measure.b.x - measure.a.x, measure.b.y - measure.a.y))} m (across ${fmtN(Math.abs(measure.b.x - measure.a.x))} m, up ${fmtN(measure.b.y - measure.a.y)} m)`}
          </text>
        </g>
      )}

      <text className="sbx-scale" x={w - 10} y={h - 10} textAnchor="end">
        squares: {fmtN(step)} m
      </text>
    </svg>
  );
}
