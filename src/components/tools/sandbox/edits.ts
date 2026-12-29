/**
 * Edits the stage makes to a setup: moving things, dragging their handles,
 * joining connectors. Pure functions (setup in, setup out), so the stage's
 * drags are just "this edit, from where the drag began, to the pointer".
 */
import {
  isBody,
  isConnector,
  makeEl,
  newId,
  onBody,
  platformEnds,
  rampCorners,
  restHeight,
  toLocal,
  toWorld,
  MAX_ELS,
  type BodyEl,
  type El,
  type End,
  type Kind,
  type Setup,
  type Vec,
} from '../../../physics/sandbox/model';
import { lenToSpeed } from './draw';

/** A handle on a selected element. */
export type Handle = 'size' | 'turn' | 'v0' | 'top' | 'endA' | 'endB';

const deg = (r: number) => (r * 180) / Math.PI;
const rad = (d: number) => (d * Math.PI) / 180;
const round = (v: number, step: number) => (step > 0 ? Math.round(v / step) * step : v);
const tidy = (v: number) => +v.toFixed(4);

const replace = (s: Setup, id: string, f: (e: El) => El): Setup => ({ ...s, els: s.els.map((e) => (e.id === id ? f(e) : e)) });

/** Moves an element by (dx, dy), its reference point landing on the snap grid. World ends of connectors move along. */
export function moveEl(s: Setup, id: string, dx: number, dy: number, snap = 0): Setup {
  const el = s.els.find((e) => e.id === id);
  if (!el) return s;
  const shift = (p: Vec): Vec => ({ x: tidy(round(p.x + dx, snap)), y: tidy(round(p.y + dy, snap)) });
  const shiftEnd = (end: End): End => ('world' in end ? { world: { x: tidy(end.world.x + dx), y: tidy(end.world.y + dy) } } : end);
  return replace(s, id, (e) => {
    if (isBody(e) || e.kind === 'ramp' || e.kind === 'platform' || e.kind === 'gate' || e.kind === 'pulley') {
      const p = shift(e);
      if (e.kind === 'pulley') {
        const ddx = p.x - e.x;
        const ddy = p.y - e.y;
        return { ...e, ...p, a: 'world' in e.a ? { world: { x: e.a.world.x + ddx, y: e.a.world.y + ddy } } : e.a, b: 'world' in e.b ? { world: { x: e.b.world.x + ddx, y: e.b.world.y + ddy } } : e.b };
      }
      return { ...e, ...p };
    }
    if (e.kind === 'spring' || e.kind === 'rope' || e.kind === 'rod') return { ...e, a: shiftEnd(e.a), b: shiftEnd(e.b) };
    return e;
  });
}

/** The topmost body under a world point, if any (for attaching ends and placing things on bodies). */
export function bodyAt(s: Setup, p: Vec, skip?: string): BodyEl | null {
  for (let i = s.els.length - 1; i >= 0; i--) {
    const b = s.els[i];
    if (!isBody(b) || b.id === skip) continue;
    const q = toLocal(b, p);
    const inside = b.kind === 'ball' ? Math.hypot(q.x, q.y) <= b.r * 1.15 : Math.abs(q.x) <= b.w / 2 + 0.03 && Math.abs(q.y) <= b.h / 2 + 0.03;
    if (inside) return b;
  }
  return null;
}

/** A connector end at a world point: on the body there (at its middle if near it, else that spot), or fixed in the world. */
export function endAt(s: Setup, p: Vec, snap = 0, skip?: string): End {
  const b = bodyAt(s, p, skip);
  if (!b) return { world: { x: tidy(round(p.x, snap)), y: tidy(round(p.y, snap)) } };
  const q = toLocal(b, p);
  const size = b.kind === 'ball' ? b.r : Math.min(b.w, b.h) / 2;
  if (Math.hypot(q.x, q.y) < size * 0.45) return { body: b.id, at: { x: 0, y: 0 } };
  return { body: b.id, at: { x: tidy(q.x), y: tidy(q.y) } };
}

/** Dragging a handle of element `id` to world point `p`. */
export function dragHandle(s: Setup, id: string, h: Handle, p: Vec, snap = 0): Setup {
  return replace(s, id, (e) => {
    if (isBody(e)) {
      const q = toLocal(e, p);
      if (h === 'size') {
        if (e.kind === 'ball') return { ...e, r: tidy(Math.min(5, Math.max(0.03, round(Math.hypot(q.x, q.y), snap / 2)))) };
        return { ...e, w: tidy(Math.min(20, Math.max(0.06, round(Math.abs(q.x) * 2, snap)))), h: tidy(Math.min(20, Math.max(0.06, round(Math.abs(q.y) * 2, snap)))) };
      }
      if (h === 'turn') {
        const a = deg(Math.atan2(p.y - e.y, p.x - e.x)) - 90;
        return { ...e, angle: Math.round(a) };
      }
      return e;
    }
    if (e.kind === 'ramp' && h === 'top') {
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const len = Math.max(0.2, Math.hypot(dx, dy));
      const angle = Math.min(85, Math.max(1, Math.round(deg(Math.atan2(Math.max(0.001, dy), Math.abs(dx))))));
      return { ...e, length: tidy(round(len, snap)), angle, ...(dx > 0 ? { flip: true } : { flip: undefined }) };
    }
    if ((e.kind === 'platform' || e.kind === 'gate') && (h === 'endA' || h === 'endB')) {
      const [a, b] = e.kind === 'platform' ? platformEnds(e) : gateEnds(e);
      const fixedEnd = h === 'endA' ? b : a;
      const moved = { x: round(p.x, snap), y: round(p.y, snap) };
      const len = Math.max(0.1, Math.hypot(moved.x - fixedEnd.x, moved.y - fixedEnd.y));
      const angle = h === 'endA' ? deg(Math.atan2(fixedEnd.y - moved.y, fixedEnd.x - moved.x)) : deg(Math.atan2(moved.y - fixedEnd.y, moved.x - fixedEnd.x));
      return { ...e, x: tidy((moved.x + fixedEnd.x) / 2), y: tidy((moved.y + fixedEnd.y) / 2), length: tidy(len), angle: Math.round(angle) };
    }
    if (e.kind === 'pulley' && h === 'size') return { ...e, r: tidy(Math.min(2, Math.max(0.05, Math.hypot(p.x - e.x, p.y - e.y)))) };
    if ((e.kind === 'spring' || e.kind === 'rope' || e.kind === 'rod' || e.kind === 'pulley') && (h === 'endA' || h === 'endB')) {
      const end = endAt(s, p, snap);
      // A pulley's rope ends hold bodies only.
      if (e.kind === 'pulley' && !('body' in end)) return e;
      const other = h === 'endA' ? e.b : e.a;
      if ('body' in end && 'body' in other && end.body === other.body) return e;
      return h === 'endA' ? { ...e, a: end } : { ...e, b: end };
    }
    if (e.kind === 'push' && h === 'v0') {
      const b = s.els.find((x) => x.id === e.body);
      if (!b || !isBody(b)) return e;
      return { ...e, angle: Math.round(deg(Math.atan2(p.y - b.y, p.x - b.x))) };
    }
    return e;
  });
}

/** Dragging a body's starting-velocity arrow tip, `len` pixels from its middle at `angle` degrees. */
export function setStart(s: Setup, id: string, lenPx: number, angle: number): Setup {
  return replace(s, id, (e) => (isBody(e) ? { ...e, v0: lenPx < 8 ? 0 : tidy(Math.round(lenToSpeed(lenPx) * 2) / 2), v0Angle: Math.round(angle) } : e));
}

export function gateEnds(g: { x: number; y: number; angle: number; length: number }): [Vec, Vec] {
  const u = { x: Math.cos(rad(g.angle)) * (g.length / 2), y: Math.sin(rad(g.angle)) * (g.length / 2) };
  return [
    { x: g.x - u.x, y: g.y - u.y },
    { x: g.x + u.x, y: g.y + u.y },
  ];
}

/** Where each handle of an element sits in the world. */
export function handlesOf(s: Setup, el: El): { h: Handle; at: Vec }[] {
  if (isBody(el)) {
    const out: { h: Handle; at: Vec }[] = [{ h: 'size', at: el.kind === 'ball' ? toWorld(el, { x: el.r, y: 0 }) : toWorld(el, { x: el.w / 2, y: el.h / 2 }) }];
    if (el.kind !== 'ball') out.push({ h: 'turn', at: toWorld(el, { x: 0, y: el.h / 2 + Math.max(0.15, el.h * 0.4) }) });
    return out;
  }
  if (el.kind === 'ramp') return [{ h: 'top', at: rampCorners(el)[1] }];
  if (el.kind === 'platform') {
    const [a, b] = platformEnds(el);
    return [
      { h: 'endA', at: a },
      { h: 'endB', at: b },
    ];
  }
  if (el.kind === 'gate') {
    const [a, b] = gateEnds(el);
    return [
      { h: 'endA', at: a },
      { h: 'endB', at: b },
    ];
  }
  if (el.kind === 'spring' || el.kind === 'rope' || el.kind === 'rod' || el.kind === 'pulley') {
    const pt = (end: End) => ('world' in end ? end.world : (() => {
      const b = s.els.find((x) => x.id === end.body);
      return b && isBody(b) ? toWorld(b, end.at) : null;
    })());
    const out: { h: Handle; at: Vec }[] = [];
    const a = pt(el.a);
    const b = pt(el.b);
    if (a) out.push({ h: 'endA', at: a });
    if (b) out.push({ h: 'endB', at: b });
    if (el.kind === 'pulley') out.push({ h: 'size', at: { x: el.x + el.r, y: el.y } });
    return out;
  }
  return [];
}

/** Adds a new element dropped at a point (bodies sit on the ground if dropped below it). */
export function addAt(s: Setup, kind: Kind, p: Vec, snap = 0): { setup: Setup; id: string } | null {
  if (s.els.length >= MAX_ELS) return null;
  const at = { x: tidy(round(p.x, snap)), y: tidy(round(p.y, snap)) };
  const el = makeEl(kind, at, s.els);
  if (isBody(el) && s.world.ground) el.y = Math.max(el.y, tidy(restHeight(el)));
  // Clicked in twice? Step aside from whatever's already there.
  const taken = (x: number, y: number) => s.els.some((o) => (isBody(o) || o.kind === 'gate') && Math.hypot(o.x - x, o.y - y) < 0.3);
  if (isBody(el) || el.kind === 'gate') for (let i = 0; i < 20 && taken(el.x, el.y); i++) el.x = tidy(el.x + 0.45);
  if (el.kind === 'ramp' && s.world.ground && el.y < 0.2) el.y = 0;
  return { setup: { ...s, els: [...s.els, el] }, id: el.id };
}

/** Joins two ends with a new spring, rope or rod, at its natural length. */
export function addJoin(s: Setup, kind: 'spring' | 'rope' | 'rod', a: End, b: End): { setup: Setup; id: string } | null {
  if (s.els.length >= MAX_ELS) return null;
  const pa = 'world' in a ? a.world : toWorld(s.els.find((e) => e.id === a.body) as BodyEl, a.at);
  const pb = 'world' in b ? b.world : toWorld(s.els.find((e) => e.id === b.body) as BodyEl, b.at);
  const len = tidy(Math.max(0.05, Math.hypot(pb.x - pa.x, pb.y - pa.y)));
  const base = makeEl(kind, pa, s.els);
  const el: El = base.kind === 'spring' ? { ...base, a, b, rest: len } : base.kind === 'rope' ? { ...base, a, b, length: len } : { ...(base as El & { kind: 'rod' }), a, b };
  return { setup: { ...s, els: [...s.els, el] }, id: el.id };
}

/** A pin, push or probe on a body (a pin at the clicked spot). */
export function addOnBody(s: Setup, kind: 'pin' | 'push' | 'probe', body: BodyEl, p: Vec): { setup: Setup; id: string } | null {
  if (s.els.length >= MAX_ELS) return null;
  const base = makeEl(kind, p, s.els);
  const q = toLocal(body, p);
  const el: El =
    base.kind === 'pin'
      ? { ...base, body: body.id, at: Math.hypot(q.x, q.y) < 0.05 ? { x: 0, y: 0 } : { x: tidy(q.x), y: tidy(q.y) } }
      : base.kind === 'push'
        ? { ...base, body: body.id }
        : { ...(base as El & { kind: 'probe' }), body: body.id };
  return { setup: { ...s, els: [...s.els, el] }, id: el.id };
}

/** A pulley at `c` whose rope holds bodies a and b. */
export function addPulley(s: Setup, c: Vec, a: BodyEl, b: BodyEl): { setup: Setup; id: string } | null {
  if (s.els.length >= MAX_ELS || a.id === b.id) return null;
  const base = makeEl('pulley', c, s.els);
  if (base.kind !== 'pulley') return null;
  const top = (x: BodyEl): End => ({ body: x.id, at: { x: 0, y: x.kind === 'ball' ? x.r : x.h / 2 } });
  const el: El = { ...base, a: top(a), b: top(b) };
  return { setup: { ...s, els: [...s.els, el] }, id: el.id };
}

/** A copy of a body, surface or gate, a little to the right (connectors and things on bodies aren't copied). */
export function duplicate(s: Setup, id: string): { setup: Setup; id: string } | null {
  const el = s.els.find((e) => e.id === id);
  if (!el || onBody(el) || isConnector(el) || s.els.length >= MAX_ELS) return null;
  const copy = { ...structuredClone(el), id: newId(el.kind, s.els) } as El;
  const next = moveEl({ ...s, els: [...s.els, copy] }, copy.id, 0.5, 0);
  return { setup: next, id: copy.id };
}
