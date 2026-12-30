/**
 * The sandbox's stage: draws this moment, and turns the pointer into doing
 * things to it. It works the same whether time runs or is frozen.
 *
 * - The Hand: press a thing to pick it and drag it. While time runs, moving
 *   bodies are pulled (and can be thrown); held things and surfaces slide.
 *   Frozen, everything goes exactly where it's put.
 * - Shift adds to what's picked; Shift-drag on empty space draws a box.
 *   Dragging empty space, the middle button or two fingers look around.
 * - Joining tools: press on one end, let go on the other.
 * - Something out of the bag (`carry`) follows the pointer until a click.
 */
import { memo, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { endPoint, isBody, isRound, mapOf, onBody, toLocal, toWorld, type BodyEl, type El, type End, type Setup, type Vec } from '../../../physics/sandbox/model';
import { inside, type SandboxSession } from '../../../physics/sandbox/session';
import type { Frame } from '../../../physics/sandbox/world';
import { svgPoint } from '../physics/PhysicsStage';
import { Backdrop, GroundFace } from './Backdrop';
import { extent, gridStep, px, toWorldPt, worldTransform, zoomAt, type Camera } from './camera';
import { Overlay, WorldShapes, fmtN, lenToPush, pushLen, speedLen } from './draw';
import { addJoin, addOnBody, addPulley, bodyAt, changeOf, dragHandle, endAt, handlesOf, moveEl, reweigh, setStart, type Handle } from './edits';
import { labelOf, type ToolId } from './kinds';

export const GRID_SNAP = 0.05;
/** How near a body a tool has to be, in pixels. */
const REACH = 22;

interface Props {
  session: SandboxSession;
  setup: Setup;
  frame: Frame;
  tool: ToolId;
  /** From the bag, following the pointer. */
  carry: El | null;
  /** Something's in hand, with an outline or not: the next click puts it down. */
  carrying: boolean;
  onDropCarry: (at: Vec) => void;
  selected: ReadonlySet<string>;
  onSelect: (ids: string[]) => void;
  onCard: (id: string | null, at: { clientX: number; clientY: number }) => void;
  onEmpty: () => void;
  cam: Camera;
  onCam: (c: Camera) => void;
  onSize: (s: { w: number; h: number }) => void;
  snap: boolean;
  details: boolean;
  /** Says what to do instead, when a press couldn't do anything. */
  onHint: (text: string | null) => void;
  redraw: () => void;
}

type Gesture =
  | { k: 'pan'; s: Vec; cam: Camera; moved: boolean; clear: boolean }
  | { k: 'box'; a: Vec; b: Vec; keep: string[] }
  | { k: 'move'; id: string; start: Vec; s: Vec; base: Setup; still: string[]; hand: { id: string; at: Vec } | null; frozen: boolean; moved: boolean }
  | { k: 'handle'; id: string; h: Handle }
  | { k: 'join'; a: End; s: Vec }
  | { k: 'push'; body: string; s: Vec }
  | { k: 'measure' };

const Grid = memo(function Grid({ cx, cy, scale, w, h }: Camera & { w: number; h: number }) {
  const cam = { cx, cy, scale };
  const step = gridStep(scale);
  const tl = toWorldPt(cam, w, h, { x: 0, y: 0 });
  const br = toWorldPt(cam, w, h, { x: w, y: h });
  let d = '';
  for (let x = Math.ceil(tl.x / step) * step; x <= br.x; x += step) d += `M${px(cam, w, h, { x, y: 0 }).x.toFixed(1)} 0V${h}`;
  for (let y = Math.ceil(br.y / step) * step; y <= tl.y; y += step) d += `M0 ${px(cam, w, h, { x: 0, y }).y.toFixed(1)}H${w}`;
  return <path className="sbx-grid" d={d} aria-hidden />;
});

/** How long a grid square is. */
const Scale = memo(function Scale({ scale, w, h }: { scale: number; w: number; h: number }) {
  const step = gridStep(scale);
  return (
    <g className="sbx-scale" aria-hidden pointerEvents="none">
      <path d={`M${w - 16} ${h - 19}v5h${(-step * scale).toFixed(1)}v-5`} />
      <text x={w - 22 - step * scale} y={h - 12} textAnchor="end">
        {fmtN(step)} m
      </text>
    </g>
  );
});

export function Stage(p: Props) {
  const { session, setup, cam } = p;
  const svg = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const gesture = useRef<Gesture | null>(null);
  /** Where the pointer is, in the world and on the stage. */
  const [at, setAt] = useState<{ p: Vec; s: Vec } | null>(null);
  const [measure, setMeasure] = useState<{ a: Vec; b: Vec } | null>(null);
  const touches = useRef(new Map<number, Vec>());
  const pinch = useRef<{ d: number; mid: Vec } | null>(null);
  const { w, h } = size;

  useLayoutEffect(() => {
    const el = svg.current;
    if (!el) return;
    const fit = () => el.clientWidth > 0 && setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (size.w) p.onSize(size);
  }, [size]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setMeasure(null);
    gesture.current = null;
  }, [p.tool]);

  // Scrolling zooms round the pointer (a native listener: React's wheel events can't stop the page scrolling).
  const live = useRef(p);
  live.current = p;
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      // A pinch on a trackpad comes as small ctrl-wheel steps.
      const rate = e.deltaMode === 1 ? 0.05 : e.ctrlKey ? 0.01 : 0.0015;
      live.current.onCam(zoomAt(live.current.cam, el.clientWidth, el.clientHeight, svgPoint(el, e), Math.exp(-e.deltaY * rate)));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);

  const S = (e: { clientX: number; clientY: number }) => svgPoint(svg.current!, e);
  const W = (s: Vec) => toWorldPt(cam, w, h, s);
  const P = (q: Vec) => px(cam, w, h, q);
  const el = (id: string) => setup.els.find((x) => x.id === id);
  const movable = (id: string) => {
    const e = el(id);
    return !!e && !onBody(e);
  };
  const free = (id: string) => {
    const e = el(id);
    return !!e && isBody(e) && !e.fixed;
  };

  /** Starts dragging `id` (and whatever's picked with it) from here, the right way for running or frozen time. */
  const startMove = (id: string, ids: string[], q: Vec, s: Vec) => {
    const now = session.setup;
    const main = now.els.find((x) => x.id === id);
    const frozen = session.frozen;
    let hand: { id: string; at: Vec } | null = null;
    if (!frozen) {
      const bodies = ids.filter(free);
      const first = free(id) ? id : bodies[0];
      const b = now.els.find((x) => x.id === first);
      if (b && isBody(b)) {
        const local = first === id ? toLocal(b, q) : { x: 0, y: 0 };
        if (session.world.grab(first, local, first === id ? q : b)) {
          hand = first === id ? { id, at: local } : null;
          session.world.grabAlso(bodies, q);
        }
      }
    }
    session.seal();
    gesture.current = { k: 'move', id: main ? id : ids[0], start: q, s, base: now, still: ids.filter((x) => movable(x) && (frozen || !free(x))), hand, frozen, moved: false };
  };

  const down = (e: RPointerEvent<SVGSVGElement>) => {
    svg.current!.focus({ preventScroll: true });
    const s = S(e);
    const q = W(s);
    setAt({ p: q, s });
    if (e.pointerType === 'touch') {
      touches.current.set(e.pointerId, s);
      if (touches.current.size === 2) {
        const [a, b] = [...touches.current.values()];
        endGesture(false);
        pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
        return;
      }
    }
    if (e.button !== 0 && e.button !== 1) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pan = (clear: boolean) => (gesture.current = { k: 'pan', s, cam, moved: false, clear });
    if (e.button === 1) {
      e.preventDefault();
      return pan(false);
    }
    p.onHint(null);
    if (p.carrying) return p.onDropCarry(q);
    const target = e.target as Element;
    const id = target.closest('[data-id]')?.getAttribute('data-id') ?? null;
    const body = bodyAt(setup, q, REACH / cam.scale);

    switch (p.tool) {
      case 'measure':
        gesture.current = { k: 'measure' };
        return setMeasure({ a: q, b: q });
      case 'spring':
      case 'rope':
      case 'rod':
        gesture.current = { k: 'join', a: endAt(setup, q, snapOf(e), REACH / cam.scale), s };
        return;
      case 'pulley':
        if (!body) return pan(false), p.onHint('Start on a body: the rope’s ends hold bodies.');
        gesture.current = { k: 'join', a: endAt(setup, q, 0, REACH / cam.scale), s };
        return;
      case 'push':
        if (!body) return pan(false), p.onHint('Start on a body, then drag the way it should go.');
        gesture.current = { k: 'push', body: body.id, s };
        return;
      case 'pin':
      case 'probe': {
        if (!body) return pan(false), p.onHint(`Click a body to put the ${p.tool} on.`);
        const had = setup.els.find((x) => x.kind === p.tool && 'body' in x && x.body === body.id);
        if (had) return p.onSelect([had.id]), p.onHint(`${labelOf(body)} already has one.`);
        putOnBody(p.tool, body, q);
        return;
      }
      default:
    }

    const handle = target.closest('[data-handle]')?.getAttribute('data-handle') as Handle | undefined;
    if (id && handle) {
      session.seal();
      gesture.current = { k: 'handle', id, h: handle };
      return;
    }
    if (id) {
      if (e.shiftKey) return p.onSelect(p.selected.has(id) ? [...p.selected].filter((x) => x !== id) : [...p.selected, id]);
      const ids = p.selected.has(id) ? [...p.selected] : [id];
      p.onSelect(ids);
      startMove(id, ids, q, s);
      return;
    }
    if (e.shiftKey) {
      gesture.current = { k: 'box', a: q, b: q, keep: [...p.selected] };
      return;
    }
    pan(true);
  };

  const snapOf = (e: { altKey: boolean }) => (p.snap !== e.altKey ? GRID_SNAP : 0);

  const putOnBody = (kind: 'pin' | 'push' | 'probe', body: BodyEl, q: Vec, more: Partial<El> = {}) => {
    const r = addOnBody(session.setup, kind, body, q);
    const made = r && ({ ...r.setup.els.find((x) => x.id === r.id)!, ...more } as El);
    if (!made || !session.add([made], `Added a ${kind}`)) return p.onHint('That’s as many things as the sandbox holds.');
    p.onSelect([made.id]);
  };

  const move = (e: RPointerEvent<SVGSVGElement>) => {
    const s = S(e);
    if (touches.current.has(e.pointerId)) {
      touches.current.set(e.pointerId, s);
      if (pinch.current && touches.current.size === 2) {
        const [a, b] = [...touches.current.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const z = zoomAt(cam, w, h, pinch.current.mid, d / (pinch.current.d || 1));
        p.onCam({ ...z, cx: z.cx - (mid.x - pinch.current.mid.x) / z.scale, cy: z.cy + (mid.y - pinch.current.mid.y) / z.scale });
        pinch.current = { d, mid };
        return;
      }
    }
    const q = W(s);
    setAt({ p: q, s });
    const g = gesture.current;
    if (!g) return;
    switch (g.k) {
      case 'pan':
        if (!g.moved && Math.hypot(s.x - g.s.x, s.y - g.s.y) < 4) return;
        g.moved = true;
        return p.onCam({ ...g.cam, cx: g.cam.cx - (s.x - g.s.x) / g.cam.scale, cy: g.cam.cy + (s.y - g.s.y) / g.cam.scale });
      case 'box': {
        g.b = q;
        const [x0, x1] = [Math.min(g.a.x, q.x), Math.max(g.a.x, q.x)];
        const [y0, y1] = [Math.min(g.a.y, q.y), Math.max(g.a.y, q.y)];
        const hit = setup.els.filter((x) => {
          const pts = extent(x, setup);
          return pts.length > 0 && Math.min(...pts.map((v) => v.x)) < x1 && Math.max(...pts.map((v) => v.x)) > x0 && Math.min(...pts.map((v) => v.y)) < y1 && Math.max(...pts.map((v) => v.y)) > y0;
        });
        return p.onSelect([...new Set([...g.keep, ...hit.map((x) => x.id)])]);
      }
      case 'move': {
        // Time was frozen or let go mid-drag: carry on from here, the other way.
        if (g.frozen !== session.frozen) return startMove(g.id, [...p.selected].length ? [...p.selected] : [g.id], q, s);
        if (g.hand || !g.frozen) session.world.moveGrab(inside(setup.world, q));
        if (!g.moved && Math.hypot(s.x - g.s.x, s.y - g.s.y) < 4) return;
        g.moved = true;
        if (!g.still.length) return;
        // The one that was pressed lands on the grid; the others keep their places round it.
        const lead = g.still.includes(g.id) ? g.id : g.still[0];
        const d = { x: q.x - g.start.x, y: q.y - g.start.y };
        const first = changeOf(g.base, moveEl(g.base, lead, d.x, d.y, snapOf(e)), lead);
        const was = g.base.els.find((x) => x.id === lead)!;
        const by = 'x' in was && 'x' in first ? { x: (first.x ?? was.x) - was.x, y: was.y } : d;
        if ('y' in was) by.y = ((first as { y?: number }).y ?? was.y) - was.y;
        const patches: Record<string, Partial<El>> = {};
        for (const id of g.still) {
          const c = id === lead ? first : changeOf(g.base, moveEl(g.base, id, by.x, by.y), id);
          const e0 = g.base.els.find((x) => x.id === id)!;
          if ('x' in e0 && ('x' in c || 'y' in c)) Object.assign(c, inside(setup.world, { x: (c as Vec).x ?? e0.x, y: (c as Vec).y ?? e0.y }));
          if (Object.keys(c).length) patches[id] = c;
        }
        return session.patch(patches, g.still.length > 1 ? 'Moved things' : `Moved ${labelOf(was)}`, 'move');
      }
      case 'handle': {
        const now = session.setup;
        const x = now.els.find((v) => v.id === g.id);
        if (!x) return;
        const c = P(x as BodyEl);
        const next = g.h === 'v0' && isBody(x) ? setStart(now, g.id, Math.hypot(s.x - c.x, s.y - c.y), (Math.atan2(c.y - s.y, s.x - c.x) * 180) / Math.PI) : dragHandle(now, g.id, g.h, q, snapOf(e), cam.scale);
        return session.patch({ [g.id]: reweigh(x, changeOf(now, next, g.id)) }, `Changed ${labelOf(x)}`, `handle:${g.id}`);
      }
      case 'measure':
        return setMeasure((m) => m && { ...m, b: q });
      default:
    }
  };

  /** Ends what the pointer was doing; `finish` false drops it. */
  const endGesture = (finish: boolean, s?: Vec) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    if (g.k === 'move') session.world.letGo();
    session.seal();
    p.redraw();
    if (!finish || !s) return;
    const q = W(s);
    const far = 's' in g && Math.hypot(s.x - g.s.x, s.y - g.s.y) > 10;
    if (g.k === 'pan' && !g.moved && g.clear) return p.onEmpty();
    if (g.k === 'join') {
      if (!far) return p.onHint('Press on one thing, drag, and let go on another.');
      const now = session.setup;
      const made = (r: { setup: Setup; id: string } | null) => {
        const x = r?.setup.els.find((v) => v.id === r.id);
        if (!x || !session.add([x], `Added a ${x.kind}`)) return p.onHint('That’s as many things as the sandbox holds.');
        p.onSelect([x.id]);
      };
      if (p.tool === 'pulley') {
        const a = 'body' in g.a ? now.els.find((v) => v.id === (g.a as { body: string }).body) : undefined;
        const b = bodyAt(now, q, REACH / cam.scale);
        if (!a || !isBody(a) || !b || a.id === b.id) return p.onHint('Let go on another body: the rope’s ends hold bodies.');
        // The wheel goes above the higher one, between them.
        const top = Math.max(a.y, b.y) + Math.max(1, Math.abs(a.x - b.x) * 0.6);
        const c = inside(now.world, { x: (a.x + b.x) / 2, y: top });
        const r = addPulley(now, c, a, b);
        // As wide as the bodies are apart, within reason, so its rope hangs straight.
        if (r) r.setup.els = r.setup.els.map((v) => (v.id === r.id && v.kind === 'pulley' ? { ...v, r: Math.min(0.6, Math.max(0.12, Math.abs(a.x - b.x) / 2)) } : v));
        return made(r);
      }
      const b = endAt(now, q, 0, REACH / cam.scale);
      if (!('body' in g.a) && !('body' in b)) return p.onHint('One end has to hold a body.');
      if ('body' in g.a && 'body' in b && g.a.body === b.body) return p.onHint('Let go on something else, or on empty space.');
      if ('body' in g.a && !now.els.some((v) => v.id === (g.a as { body: string }).body)) return;
      return made(addJoin(now, p.tool as 'spring' | 'rope' | 'rod', g.a, b));
    }
    if (g.k === 'push') {
      const b = session.setup.els.find((v) => v.id === g.body);
      if (!b || !isBody(b)) return;
      const c = P(b);
      const aim = far ? { F: lenToPush(Math.hypot(s.x - c.x, s.y - c.y)), angle: Math.round((Math.atan2(c.y - s.y, s.x - c.x) * 180) / Math.PI) } : { F: 5, angle: 0 };
      putOnBody('push', b, q, { ...aim, start: session.world.t } as Partial<El>);
    }
  };

  const up = (e: RPointerEvent<SVGSVGElement>) => {
    touches.current.delete(e.pointerId);
    if (pinch.current) {
      if (touches.current.size < 2) pinch.current = null;
      return;
    }
    endGesture(e.type === 'pointerup', S(e));
  };

  const map = mapOf(setup.world).id;
  const g = gesture.current;
  const only = p.selected.size === 1 ? el([...p.selected][0]) : undefined;
  const busy = g?.k === 'move' || p.tool !== 'hand' || p.carrying;
  // On something tiny on screen, resize and turn handles would cover it: zoom in to get them.
  const tiny = only && isBody(only) && (isRound(only) ? only.r : Math.min(only.w, only.h) / 2) * cam.scale < 14;
  const handles = only && !busy ? handlesOf(setup, only).filter((x) => !(tiny && (x.h === 'size' || x.h === 'turn'))) : [];
  const joinFrom = g?.k === 'join' ? endPoint(setup, g.a) : null;
  const aimed = g?.k === 'push' ? el(g.body) : undefined;

  return (
    <svg
      ref={svg}
      className={`sbx-stage tool-${p.tool}${p.tool !== 'hand' ? ' is-aiming' : ''}${p.carrying ? ' is-carrying' : ''}${g?.k === 'move' ? ' is-holding' : ''}${g?.k === 'pan' && g.moved ? ' is-panning' : ''}`}
      viewBox={`0 0 ${w || 1} ${h || 1}`}
      role="application"
      aria-label={`The sandbox: ${setup.els.length} thing${setup.els.length === 1 ? '' : 's'}, time is ${session.frozen ? 'frozen' : 'running'}`}
      tabIndex={0}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={() => !gesture.current && setAt(null)}
      onDoubleClick={(e) => {
        const id = (e.target as Element).closest('[data-id]')?.getAttribute('data-id');
        if (id && p.tool === 'hand') p.onCard(id, e);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        endGesture(false);
        p.onCard((e.target as Element).closest('[data-id]')?.getAttribute('data-id') ?? null, e);
      }}
    >
      {w > 0 && (
        <>
          <Backdrop map={map} {...cam} w={w} h={h} />
          <Grid {...cam} w={w} h={h} />
          <g transform={worldTransform(cam, w, h)}>
            <WorldShapes setup={setup} selected={p.selected} scale={cam.scale} t={session.world.t} />
            {p.carry && at && <WorldShapes setup={{ ...setup, els: [p.carry] }} ghost scale={cam.scale} />}
          </g>
          <GroundFace map={map} {...cam} w={w} h={h} />
          <Scale scale={cam.scale} w={w} h={h} />
          <Overlay setup={setup} frame={p.frame} cam={cam} w={w} h={h} selected={p.selected} frozen={session.frozen} details={p.details} gates={session.gates} />
          <g className="sbx-handles">
            {handles.map((x) => (
              <Dot key={x.h} id={only!.id} hd={x.h} q={P(x.at)} />
            ))}
            {only?.kind === 'push' && !busy && (() => {
              const b = el(only.body);
              if (!b || !isBody(b)) return null;
              const c = P(b);
              const a = (only.angle * Math.PI) / 180;
              return <Dot id={only.id} hd="v0" q={{ x: c.x + Math.cos(a) * pushLen(only.F), y: c.y - Math.sin(a) * pushLen(only.F) }} />;
            })()}
            {/* Frozen: the tip of each velocity can be dragged; a picked body that's still has one to pull out. */}
            {session.frozen &&
              !busy &&
              setup.els.filter(isBody).map((b) => {
                if (b.fixed || (b.v0 <= 0.05 && b.id !== only?.id)) return null;
                const c = P(b);
                const a = (b.v0Angle * Math.PI) / 180;
                const len = b.v0 > 0.05 ? speedLen(b.v0) : (isRound(b) ? b.r : b.w / 2) * cam.scale + 22;
                return <Dot key={b.id} id={b.id} hd="v0" q={{ x: c.x + Math.cos(a) * len, y: c.y - Math.sin(a) * len }} />;
              })}
          </g>

          {g?.k === 'move' && g.hand && at && (() => {
            const b = el(g.hand.id);
            if (!b || !isBody(b)) return null;
            const a = P(toWorld(b, g.hand.at));
            return Math.hypot(a.x - at.s.x, a.y - at.s.y) > 6 ? <line className="sbx-hand" x1={a.x} y1={a.y} x2={at.s.x} y2={at.s.y} pointerEvents="none" /> : null;
          })()}
          {joinFrom && at && (
            <g className="sbx-rubber" pointerEvents="none">
              <line x1={P(joinFrom).x} y1={P(joinFrom).y} x2={at.s.x} y2={at.s.y} />
              <circle cx={P(joinFrom).x} cy={P(joinFrom).y} r={4} />
              <circle cx={at.s.x} cy={at.s.y} r={4} />
            </g>
          )}
          {aimed && isBody(aimed) && at && (
            <g className="sbx-rubber" pointerEvents="none">
              <line x1={P(aimed).x} y1={P(aimed).y} x2={at.s.x} y2={at.s.y} />
              <text x={at.s.x + 12} y={at.s.y - 8}>
                {fmtN(lenToPush(Math.hypot(at.s.x - P(aimed).x, at.s.y - P(aimed).y)))} N
              </text>
            </g>
          )}
          {g?.k === 'box' && <rect className="sbx-box" x={Math.min(P(g.a).x, P(g.b).x)} y={Math.min(P(g.a).y, P(g.b).y)} width={Math.abs(P(g.a).x - P(g.b).x)} height={Math.abs(P(g.a).y - P(g.b).y)} />}
          {measure && Math.hypot(measure.b.x - measure.a.x, measure.b.y - measure.a.y) * cam.scale > 3 && <Measured a={measure.a} b={measure.b} P={P} />}
        </>
      )}
    </svg>
  );
}

/** A handle to drag: `data-handle` says which. */
function Dot({ id, hd, q }: { id: string; hd: Handle; q: Vec }) {
  return (
    <g className={`sbx-handle is-${hd}`} data-id={id} data-handle={hd}>
      <circle className="sbx-handle-halo" cx={q.x} cy={q.y} r={12} />
      <circle className="sbx-handle-dot" cx={q.x} cy={q.y} r={5} />
    </g>
  );
}

/** A measured line: how long, how far across and up, and its angle from flat. */
function Measured({ a, b, P }: { a: Vec; b: Vec; P: (p: Vec) => Vec }) {
  const pa = P(a);
  const pb = P(b);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const angle = (Math.atan2(dy, Math.abs(dx)) * 180) / Math.PI;
  const side = dx < 0 ? -1 : 1;
  const r = Math.min(34, Math.abs(pb.x - pa.x) * 0.6);
  const end = { x: pa.x + side * r * Math.cos((angle * Math.PI) / 180), y: pa.y - r * Math.sin((angle * Math.PI) / 180) };
  return (
    <g className="sbx-measure" pointerEvents="none">
      <path className="is-flat" d={`M${pa.x} ${pa.y}H${pb.x}V${pb.y}`} />
      {r > 8 && <path className="is-flat" d={`M${pa.x + side * r} ${pa.y}A${r} ${r} 0 0 ${(side > 0) === (dy > 0) ? 0 : 1} ${end.x} ${end.y}`} />}
      <line x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} />
      <circle cx={pa.x} cy={pa.y} r={3} />
      <circle cx={pb.x} cy={pb.y} r={3} />
      <text x={pb.x + 10} y={pb.y - 26}>
        <tspan className="is-main">{fmtN(Math.hypot(dx, dy))} m</tspan>
        <tspan x={pb.x + 10} dy={15}>
          {fmtN(Math.abs(dx))} m across, {fmtN(Math.abs(dy))} m {dy < 0 ? 'down' : 'up'}, {fmtN(Math.abs(angle))}°
        </tspan>
      </text>
    </g>
  );
}
