import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { meetFx, meetFxFy, poiLabel, poisFx, poisFy, poisImplicit, type Poi } from '../../../math/graph/analyze';
import { formatNumber } from '../../../math/expression';
import type { Plot } from '../../../math/graph/program';
import { analyzeRational, holesOf } from '../../../math/graph/polyfit';
import { bounds, distanceTo, drawGuides, drawLayers, drawPaper, drawPois, drawTag, toPx, toWorld, sx, sy, type Frame, type Layer, type PaperOptions, type Polyline, type Theme, type View } from './render';

/**
 * The graph paper itself: draws the layers, and turns pointer input into
 * panning, zooming, picking a curve, tracing along it, labelling its points of
 * interest, and dragging points that are tied to sliders.
 */

interface Props {
  view: View;
  onView: (v: View) => void;
  layers: Layer[];
  paper: PaperOptions;
  selected: string | null;
  onSelect: (id: string | null) => void;
  /** The points labelled by clicking on them. */
  onPinned?: (points: [number, number][]) => void;
  onDragPoint: (layerId: string, drag: { x?: string; y?: string }, wx: number, wy: number, done: boolean) => void;
  label: string;
  children?: ReactNode;
}

/** Holes on curves that aren't selected never get a label. */
const NO_LABELS = new Set<number>();

export interface CanvasApi {
  canvas: () => HTMLCanvasElement | null;
  size: () => { w: number; h: number };
}

type Gesture =
  | { kind: 'pan'; start: View; cur: View; moved: boolean; dist?: number; mid?: { x: number; y: number } }
  | { kind: 'point'; layer: string; drag: { x?: string; y?: string } }
  | { kind: 'trace'; layer: string; plot: Plot; lines: Polyline[] };

const MIN_SCALE = 1e-4;
const MAX_SCALE = 1e7;

export function zoomView(base: View, factor: number, px: number, py: number, w: number, h: number): View {
  const k = Math.min(MAX_SCALE / base.scale, Math.max(MIN_SCALE / base.scale, factor));
  const scale = base.scale * k;
  const by = sy(base);
  const nsy = by * k;
  const wx = base.cx + (px - w / 2) / base.scale;
  const wy = base.cy - (py - h / 2) / by;
  const next: View = { scale, cx: wx - (px - w / 2) / scale, cy: wy + (py - h / 2) / nsy };
  if (base.sy !== undefined) next.sy = nsy;
  return next;
}

function readTheme(el: Element): Theme {
  const cs = getComputedStyle(el);
  const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    bg: v('--graph-bg', '#ffffff'),
    minor: v('--graph-minor', '#efede8'),
    major: v('--graph-major', '#e1ded6'),
    axis: v('--graph-axis', '#9b98a3'),
    label: v('--ink-2', '#57555f'),
    poi: v('--ink-4', '#b4b2bb'),
    font: v('--font-ui', 'system-ui, sans-serif'),
  };
}

export const GraphCanvas = forwardRef<CanvasApi, Props>(function GraphCanvas({ view, onView, layers, paper, selected, onSelect, onDragPoint, onPinned, label, children }, ref) {
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [live, setLive] = useState<View | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [trace, setTrace] = useState<{ x: number; y: number; color: string } | null>(null);
  const [labelled, setLabelled] = useState<Set<string>>(new Set());
  const [hoverPoi, setHoverPoi] = useState<number | null>(null);
  const [cursor, setCursor] = useState('grab');
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<Gesture | null>(null);
  const curves = useRef(new Map<string, { lines: Polyline[]; plot: Plot }[]>());
  const wheelTimer = useRef<number>();
  const v = live ?? view;
  const frame: Frame = { w: size.w, h: size.h, view: v };

  useImperativeHandle(ref, () => ({ canvas: () => cv.current, size: () => size }), [size]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The paper's colors come from the theme: redraw when it changes (including Dynamic at dusk).
  const [themeTick, setThemeTick] = useState(0);
  useEffect(() => {
    const mo = new MutationObserver(() => setThemeTick((t) => t + 1));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => mo.disconnect();
  }, []);

  // Labels a student clicked on are points linked windows can use.
  const pinned = useRef(onPinned);
  pinned.current = onPinned;
  useEffect(() => pinned.current?.([...labelled].map((k) => k.split(',').map(Number) as [number, number])), [labelled]);
  // A selected rational function's asymptotes and holes (worked out once per change, not per view).
  const rational = useMemo(() => {
    if (!selected) return null;
    const layer = layers.find((l) => l.id === selected);
    const fxs = layer?.plots.filter((p) => p.type === 'fx' && !p.fill) ?? [];
    if (!layer || fxs.length !== 1 || fxs[0].type !== 'fx') return null;
    const info = analyzeRational(fxs[0].f, fxs[0].node);
    if (!info) return null;
    const a = info.asymptote;
    return {
      holes: info.holes,
      guides: {
        xs: info.poles.map((p) => p.x),
        line: info.Q.length < 2 ? undefined : a.kind === 'horizontal' ? { m: 0, b: a.y } : a.kind === 'slant' ? { m: a.m, b: a.b } : undefined,
        color: layer.style.color,
      },
    };
  }, [selected, layers]);

  // Holes in the other curves: the function isn't defined there, so the gap shows whether or not it's selected.
  const otherHoles = useMemo(() => {
    const out: { color: string; pois: Poi[] }[] = [];
    let budget = 12;
    for (const l of layers) {
      if (l.id === selected) continue;
      for (const p of l.plots) {
        if (p.type !== 'fx' || p.fill || budget <= 0) continue;
        budget--;
        const hs = holesOf(p.f, p.node);
        if (hs.length) out.push({ color: l.style.color, pois: hs.map((h) => ({ x: h.x, y: h.y, kind: 'hole' as const })) });
      }
    }
    return out;
  }, [layers, selected]);

  // Points of interest on the selected curve: crossings, turns, and where it meets other curves.
  const pois = useMemo<Poi[]>(() => {
    if (!selected || !size.w || live) return [];
    const layer = layers.find((l) => l.id === selected);
    if (!layer) return [];
    const b = bounds(frame);
    const out: Poi[] = [];
    const others = layers.filter((l) => l.id !== selected).flatMap((l) => l.plots);
    for (const p of layer.plots.slice(0, 8)) {
      if (p.type === 'fx') {
        out.push(...poisFx(p.f, b.xmin, b.xmax));
        for (const o of others.slice(0, 12)) {
          if (o.type === 'fx') out.push(...meetFx(p.f, o.f, b.xmin, b.xmax));
          else if (o.type === 'fy') out.push(...meetFxFy(p.f, o.f, b));
        }
      } else if (p.type === 'fy') {
        out.push(...poisFy(p.f, b.ymin, b.ymax));
        for (const o of others.slice(0, 12)) if (o.type === 'fx') out.push(...meetFxFy(o.f, p.f, b));
      } else if (p.type === 'implicit') out.push(...poisImplicit(p.g, b));
    }
    for (const h of rational?.holes ?? []) out.push({ x: h.x, y: h.y, kind: 'hole' });
    return out.filter((p) => p.x >= b.xmin && p.x <= b.xmax && p.y >= b.ymin && p.y <= b.ymax).slice(0, 60);
  }, [selected, layers, rational, v.cx, v.cy, v.scale, v.sy, size.w, size.h, live]);

  const poiKey = (p: Poi) => `${p.x},${p.y}`;
  // A new selection starts with no labels, except the crossing that was clicked to make it.
  const pressed = useRef<{ x: number; y: number; r: number } | null>(null);
  useEffect(() => {
    const at = pressed.current;
    pressed.current = null;
    const near = at && pois.find((p) => Math.hypot(toPx(frame, p.x, p.y)[0] - at.x, toPx(frame, p.x, p.y)[1] - at.y) < at.r);
    setLabelled(new Set(near ? [poiKey(near)] : []));
  }, [selected]);
  const labelledIdx = useMemo(() => new Set(pois.map((p, i) => (labelled.has(poiKey(p)) ? i : -1)).filter((i) => i >= 0)), [pois, labelled]);

  // Draw. Sampling the curves is the slow part, so they're drawn once into a
  // bitmap: hovering and tracing reuse it as is, and while panning or zooming it
  // is moved along with the paper and re-sampled a few times a second.
  const scene = useRef<{ canvas: HTMLCanvasElement; view: View; layers: Layer[]; selected: string | null; w: number; h: number; dpr: number; theme: number; at: number } | null>(null);
  const resample = useRef<number>();
  const [, setRedraw] = useState(0);
  useEffect(() => () => window.clearTimeout(resample.current), []);
  useLayoutEffect(() => {
    const c = cv.current;
    if (!c || !size.w || !size.h) return;
    const dpr = window.devicePixelRatio || 1;
    const W = Math.round(size.w * dpr);
    const H = Math.round(size.h * dpr);
    if (c.width !== W || c.height !== H) {
      c.width = W;
      c.height = H;
    }
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const theme = readTheme(c);
    drawPaper(ctx, frame, theme, paper);

    let s = scene.current;
    const same = !!s && s.layers === layers && s.selected === selected && s.w === size.w && s.h === size.h && s.dpr === dpr && s.theme === themeTick;
    const sameView = same && s!.view.cx === v.cx && s!.view.cy === v.cy && s!.view.scale === v.scale && s!.view.sy === v.sy;
    const moving = live !== null && same && performance.now() - s!.at < 90;
    if (!sameView && !moving) {
      const canvas = s?.canvas ?? document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const sctx = canvas.getContext('2d')!;
      sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sctx.clearRect(0, 0, size.w, size.h);
      curves.current = drawLayers(sctx, frame, layers.map((l) => ({ ...l, selected: l.id === selected })), theme).curves;
      s = scene.current = { canvas, view: v, layers, selected, w: size.w, h: size.h, dpr, theme: themeTick, at: performance.now() };
    }
    if (s) {
      // Where the bitmap's pixels land in the current view.
      const k = sx(v) / sx(s.view);
      const ky = sy(v) / sy(s.view);
      const dx = size.w / 2 - k * (size.w / 2) + (s.view.cx - v.cx) * sx(v);
      const dy = size.h / 2 - ky * (size.h / 2) + (v.cy - s.view.cy) * sy(v);
      ctx.save();
      ctx.setTransform(dpr * k, 0, 0, dpr * ky, dpr * dx, dpr * dy);
      ctx.drawImage(s.canvas, 0, 0, size.w, size.h);
      ctx.restore();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    window.clearTimeout(resample.current);
    if (moving) resample.current = window.setTimeout(() => setRedraw((n) => n + 1), 100);
    if (rational) drawGuides(ctx, frame, rational.guides);
    for (const h of otherHoles) drawPois(ctx, frame, h.pois, NO_LABELS, null, theme, poiLabel, h.color);
    drawPois(ctx, frame, pois, labelledIdx, hoverPoi, theme, poiLabel, rational?.guides.color);
    if (trace) {
      const [px, py] = toPx(frame, trace.x, trace.y);
      ctx.beginPath();
      ctx.arc(px, py, 6, 0, Math.PI * 2);
      ctx.fillStyle = trace.color;
      ctx.fill();
      ctx.strokeStyle = theme.bg;
      ctx.lineWidth = 2;
      ctx.stroke();
      drawTag(ctx, px, py, poiLabel(trace), theme, trace.color);
    }
  });

  const local = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  /** What's under the pointer: a draggable point, a point of interest, or a curve. */
  const hit = (p: { x: number; y: number }, r = 9) => {
    for (let li = layers.length - 1; li >= 0; li--) {
      const l = layers[li];
      for (const plot of l.plots) {
        if (plot.type !== 'point' || !plot.drag) continue;
        const [px, py] = toPx(frame, plot.x, plot.y);
        if (Math.hypot(px - p.x, py - p.y) < 14) return { kind: 'point' as const, layer: l.id, drag: plot.drag };
      }
    }
    for (let i = 0; i < pois.length; i++) {
      const [px, py] = toPx(frame, pois[i].x, pois[i].y);
      if (Math.hypot(px - p.x, py - p.y) < r) return { kind: 'poi' as const, i };
    }
    let best: { layer: string; plot: Plot; lines: Polyline[]; d: number } | null = null;
    for (const l of layers) {
      for (const plot of l.plots) {
        if (plot.type !== 'point') continue;
        const [px, py] = toPx(frame, plot.x, plot.y);
        const d = Math.hypot(px - p.x, py - p.y);
        if (d < 10 && (!best || d < best.d)) best = { layer: l.id, plot, lines: [], d };
      }
      for (const c of curves.current.get(l.id) ?? []) {
        const d = distanceTo(c.lines, p.x, p.y).d;
        if (d < r && (!best || d < best.d)) best = { layer: l.id, plot: c.plot, lines: c.lines, d };
      }
    }
    return best ? { kind: 'curve' as const, ...best } : null;
  };

  /** Where a trace sits for a pointer at p. */
  const tracePoint = (g: Extract<Gesture, { kind: 'trace' }>, p: { x: number; y: number }) => {
    const [wx, wy] = toWorld(frame, p.x, p.y);
    const color = layers.find((l) => l.id === g.layer)?.style.color ?? '#888';
    if (g.plot.type === 'fx') {
      const y = g.plot.f(wx);
      return Number.isFinite(y) ? { x: wx, y, color } : null;
    }
    if (g.plot.type === 'fy') {
      const x = g.plot.f(wy);
      return Number.isFinite(x) ? { x, y: wy, color } : null;
    }
    if (g.plot.type === 'point') return { x: g.plot.x, y: g.plot.y, color };
    const near = distanceTo(g.lines, p.x, p.y);
    if (!Number.isFinite(near.d)) return null;
    const [x, y] = toWorld(frame, near.x, near.y);
    return { x, y, color };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    box.current?.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = local(e);
    pointers.current.set(e.pointerId, p);
    if (pointers.current.size === 2) {
      // Second finger: whatever was happening becomes a pinch.
      const [a, b] = [...pointers.current.values()];
      setTrace(null);
      gesture.current = { kind: 'pan', start: v, cur: v, moved: true, dist: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
      return;
    }
    // A finger covers more than a mouse pointer does.
    const reach = e.pointerType === 'touch' ? 18 : 9;
    const h = hit(p, reach);
    if (h?.kind === 'point') {
      gesture.current = { kind: 'point', layer: h.layer, drag: h.drag };
      onSelect(h.layer);
      return;
    }
    if (h?.kind === 'poi') {
      const k = poiKey(pois[h.i]);
      setLabelled((s) => {
        const n = new Set(s);
        if (n.has(k)) n.delete(k);
        else n.add(k);
        return n;
      });
      gesture.current = null;
      return;
    }
    if (h?.kind === 'curve') {
      if (h.layer !== selected) pressed.current = { ...p, r: reach };
      onSelect(h.layer);
      const g: Gesture = { kind: 'trace', layer: h.layer, plot: h.plot, lines: h.lines };
      gesture.current = g;
      setTrace(tracePoint(g, p));
      return;
    }
    gesture.current = { kind: 'pan', start: v, cur: v, moved: false };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = local(e);
    const [wx, wy] = toWorld(frame, p.x, p.y);
    setHover({ x: wx, y: wy });
    const prev = pointers.current.get(e.pointerId);
    const g = gesture.current;
    if (!prev || !g) {
      // Just hovering: show what a press would do.
      const h = hit(p);
      setHoverPoi(h?.kind === 'poi' ? h.i : null);
      setCursor(h?.kind === 'point' ? 'move' : h ? 'pointer' : 'grab');
      return;
    }
    pointers.current.set(e.pointerId, p);
    if (g.kind === 'point') {
      onDragPoint(g.layer, g.drag, wx, wy, false);
      return;
    }
    if (g.kind === 'trace') {
      setTrace(tracePoint(g, p));
      return;
    }
    if (pointers.current.size >= 2 && g.dist && g.mid) {
      const [a, b] = [...pointers.current.values()];
      g.cur = zoomView(g.start, Math.hypot(a.x - b.x, a.y - b.y) / g.dist, g.mid.x, g.mid.y, size.w, size.h);
    } else {
      const dx = p.x - prev.x;
      const dy = p.y - prev.y;
      if (Math.abs(dx) + Math.abs(dy) > 0) g.moved = true;
      g.cur = { ...g.cur, cx: g.cur.cx - dx / g.cur.scale, cy: g.cur.cy + dy / sy(g.cur) };
    }
    setLive(g.cur);
  };

  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size) return;
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    if (g.kind === 'point') {
      const q = local(e);
      const [wx, wy] = toWorld(frame, q.x, q.y);
      onDragPoint(g.layer, g.drag, wx, wy, true);
      return;
    }
    if (g.kind === 'trace') {
      setTrace(null);
      return;
    }
    if (g.moved) {
      onView(g.cur);
      setLive(null);
    } else {
      setLive(null);
      onSelect(null);
    }
  };

  // Wheel zoom needs a non-passive listener; it commits once the wheel settles.
  const liveRef = useRef<View | null>(null);
  liveRef.current = live;
  const viewRef = useRef(view);
  viewRef.current = view;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      const next = zoomView(liveRef.current ?? viewRef.current, factor, e.clientX - r.left, e.clientY - r.top, r.width, r.height);
      liveRef.current = next;
      setLive(next);
      window.clearTimeout(wheelTimer.current);
      wheelTimer.current = window.setTimeout(() => {
        onViewRef.current(next);
        setLive(null);
      }, 250);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);
  const onViewRef = useRef(onView);
  onViewRef.current = onView;

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = 40;
    let next: View | null = null;
    if (e.key === 'ArrowLeft') next = { ...v, cx: v.cx - step / v.scale };
    else if (e.key === 'ArrowRight') next = { ...v, cx: v.cx + step / v.scale };
    else if (e.key === 'ArrowUp') next = { ...v, cy: v.cy + step / sy(v) };
    else if (e.key === 'ArrowDown') next = { ...v, cy: v.cy - step / sy(v) };
    else if (e.key === '+' || e.key === '=') next = zoomView(v, 1.4, size.w / 2, size.h / 2, size.w, size.h);
    else if (e.key === '-' || e.key === '_') next = zoomView(v, 1 / 1.4, size.w / 2, size.h / 2, size.w, size.h);
    else if (e.key === 'Escape' && selected) {
      onSelect(null);
      e.stopPropagation();
      return;
    }
    if (next) {
      e.preventDefault();
      onView(next);
    }
  };

  return (
    <div
      ref={box}
      className="gp-canvas"
      style={{ cursor: gesture.current?.kind === 'pan' && live ? 'grabbing' : cursor }}
      tabIndex={0}
      role="group"
      aria-roledescription="graph"
      aria-label={`${label}. Arrow keys move the view, plus and minus zoom.`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => {
        setHover(null);
        setHoverPoi(null);
      }}
      onKeyDown={onKeyDown}
    >
      <canvas ref={cv} style={{ width: size.w, height: size.h }} aria-hidden="true" />
      {hover && !trace && (
        <div className="gp-readout" aria-hidden="true">
          x {formatNumber(+hover.x.toPrecision(4))}, y {formatNumber(+hover.y.toPrecision(4))}
        </div>
      )}
      {children}
    </div>
  );
});
