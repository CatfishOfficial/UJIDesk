/**
 * Edits the stage makes to a setup: moving things, dragging their handles,
 * joining connectors. Pure functions (setup in, setup out), so the stage's
 * drags are just "this edit, from where the drag began, to the pointer".
 */
import {
  endPoint,
  isBar,
  isSurface,
  massOf,
  isBody, isRound,
  makeEl,
  platformEnds,
  rampCorners,
  keptIn,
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
import { lenToPush, lenToSpeed } from './draw';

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
    if (isBody(e) || isSurface(e) || e.kind === 'gate' || e.kind === 'pulley' || e.kind === 'fan') {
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

/**
 * The topmost body under a world point, or else the nearest one within `reach`
 * metres of it: things move, so tools don't need a perfect aim.
 */
export function bodyAt(s: Setup, p: Vec, reach = 0): BodyEl | null {
  for (let i = s.els.length - 1; i >= 0; i--) {
    const b = s.els[i];
    if (!isBody(b)) continue;
    const q = toLocal(b, p);
    const inside = isRound(b) ? Math.hypot(q.x, q.y) <= b.r * 1.15 : Math.abs(q.x) <= b.w / 2 + 0.03 && Math.abs(q.y) <= b.h / 2 + 0.03;
    if (inside) return b;
  }
  let near: BodyEl | null = null;
  let best = reach;
  for (const b of s.els) {
    if (!isBody(b)) continue;
    const q = toLocal(b, p);
    const d = isRound(b) ? Math.hypot(q.x, q.y) - b.r : Math.hypot(Math.max(0, Math.abs(q.x) - b.w / 2), Math.max(0, Math.abs(q.y) - b.h / 2));
    if (d < best) {
      best = d;
      near = b;
    }
  }
  return near;
}

/** A connector end at a world point: on the body there (at its middle if near it, else that spot), or fixed in the world. */
export function endAt(s: Setup, p: Vec, snap = 0, reach = 0): End {
  const b = bodyAt(s, p, reach);
  if (!b) return { world: { x: tidy(round(p.x, snap)), y: tidy(round(p.y, snap)) } };
  const q = toLocal(b, p);
  const size = isRound(b) ? b.r : Math.min(b.w, b.h) / 2;
  // Near its middle, or not quite on it: its middle.
  if (Math.hypot(q.x, q.y) < size * 0.45 || bodyAt(s, p) !== b) return { body: b.id, at: { x: 0, y: 0 } };
  return { body: b.id, at: { x: tidy(q.x), y: tidy(q.y) } };
}

/** Dragging a handle of element `id` to world point `p` (`scale`: pixels per metre, for a push's arrow). */
export function dragHandle(s: Setup, id: string, h: Handle, p: Vec, snap = 0, scale = 100): Setup {
  return replace(s, id, (e) => {
    if (isBody(e)) {
      const q = toLocal(e, p);
      if (h === 'size') {
        if (isRound(e)) return { ...e, r: tidy(Math.min(5, Math.max(0.03, round(Math.hypot(q.x, q.y), snap / 2)))) };
        return { ...e, w: tidy(Math.min(20, Math.max(0.06, round(Math.abs(q.x) * 2, snap)))), h: tidy(Math.min(20, Math.max(0.06, round(Math.abs(q.y) * 2, snap)))) };
      }
      if (h === 'turn') {
        const a = deg(Math.atan2(p.y - e.y, p.x - e.x)) - 90;
        return { ...e, angle: snap ? Math.round(a / 15) * 15 : Math.round(a) };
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
    if ((isBar(e) || e.kind === 'gate') && (h === 'endA' || h === 'endB')) {
      const [a, b] = isBar(e) ? platformEnds(e) : gateEnds(e);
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
      const now = h === 'endA' ? { ...e, a: end } : { ...e, b: end };
      // A rope is as long as the drag made it.
      if (now.kind === 'rope') {
        const pa = endPoint(s, now.a);
        const pb = endPoint(s, now.b);
        if (pa && pb) now.length = tidy(Math.max(0.05, Math.hypot(pa.x - pb.x, pa.y - pb.y)));
      }
      return now;
    }
    if (e.kind === 'fan' && h === 'turn') {
      const a = deg(Math.atan2(p.y - e.y, p.x - e.x));
      return { ...e, angle: snap ? Math.round(a / 15) * 15 : Math.round(a), reach: tidy(Math.max(0.5, round(Math.hypot(p.x - e.x, p.y - e.y), snap))) };
    }
    if (e.kind === 'push' && h === 'v0') {
      const b = s.els.find((x) => x.id === e.body);
      if (!b || !isBody(b)) return e;
      return { ...e, angle: Math.round(deg(Math.atan2(p.y - b.y, p.x - b.x))), F: lenToPush(Math.hypot(p.x - b.x, p.y - b.y) * scale) };
    }
    return e;
  });
}

/** Dragging a body's starting-velocity arrow tip, `len` pixels from its middle at `angle` degrees. */
export function setStart(s: Setup, id: string, lenPx: number, angle: number): Setup {
  return replace(s, id, (e) => (isBody(e) ? { ...e, v0: tidy(Math.round(lenToSpeed(lenPx) * 2) / 2), v0Angle: Math.round(angle) } : e));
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
    const out: { h: Handle; at: Vec }[] = [{ h: 'size', at: isRound(el) ? toWorld(el, { x: el.r, y: 0 }) : toWorld(el, { x: el.w / 2, y: el.h / 2 }) }];
    if (el.kind !== 'ball') out.push({ h: 'turn', at: toWorld(el, { x: 0, y: el.h / 2 + Math.max(0.15, el.h * 0.4) }) });
    return out;
  }
  if (el.kind === 'ramp') return [{ h: 'top', at: rampCorners(el)[1] }];
  if (el.kind === 'fan') return [{ h: 'turn', at: { x: el.x + Math.cos(rad(el.angle)) * el.reach, y: el.y + Math.sin(rad(el.angle)) * el.reach } }];
  if (isBar(el)) {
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

/** A new element with its middle at a point, sitting on the ground if that's lower than it can go. `flip` mirrors it (a ramp). */
export function spawnEl(s: Setup, kind: Kind, p: Vec, opts: { snap?: number; flip?: boolean } = {}): El {
  const at = { x: tidy(round(p.x, opts.snap ?? 0)), y: tidy(round(p.y, opts.snap ?? 0)) };
  const el = makeEl(kind, at, s.els);
  if (el.kind === 'ramp') {
    // Its x and y are its bottom corner: put its middle at the point, and stand it on the ground when that's close.
    const [bottom, top] = rampCorners(el);
    if (opts.flip) el.flip = true;
    el.x = tidy(el.x + ((opts.flip ? -1 : 1) * (bottom.x - top.x)) / 2);
    el.y = tidy(el.y - (top.y - bottom.y) / 2);
    if (s.world.ground && el.y < 0.25) el.y = 0;
  }
  // On the floor, not in it.
  const kept = keptIn(s.world, el, 0);
  if (kept) Object.assign(el, { x: tidy(kept.x), y: tidy(kept.y) });
  return el;
}

/** Resizing something made of a material changes what it weighs. */
export function reweigh(el: El, p: Partial<El>): Partial<El> {
  if (!isBody(el) || !el.mat || !('r' in p || 'w' in p || 'h' in p)) return p;
  return { ...p, m: massOf({ ...el, ...(p as Partial<BodyEl>) }, el.mat) } as Partial<El>;
}

/** What `after` changed about an element of `before`: only the numbers that differ. */
export function changeOf(before: Setup, after: Setup, id: string): Partial<El> {
  const a = before.els.find((e) => e.id === id) as Record<string, unknown> | undefined;
  const b = after.els.find((e) => e.id === id) as Record<string, unknown> | undefined;
  if (!a || !b) return {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return Object.fromEntries([...keys].filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => [k, b[k]])) as Partial<El>;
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

/** A pin, push, probe, thruster or motor on a body (at the clicked spot, or its middle if that's close). */
export function addOnBody(s: Setup, kind: 'pin' | 'push' | 'probe' | 'thruster' | 'motor', body: BodyEl, p: Vec): { setup: Setup; id: string } | null {
  if (s.els.length >= MAX_ELS) return null;
  const base = makeEl(kind, p, s.els);
  const q = bodyAt(s, p) === body ? toLocal(body, p) : { x: 0, y: 0 };
  const near = Math.hypot(q.x, q.y) < Math.max(0.05, (isRound(body) ? body.r : Math.min(body.w, body.h) / 2) * 0.35);
  const at = near ? { x: 0, y: 0 } : { x: tidy(q.x), y: tidy(q.y) };
  const el = { ...base, body: body.id, ...('at' in base ? { at } : {}) } as El;
  // A thruster starts out pushing up, however its body is turned.
  if (el.kind === 'thruster') el.angle = tidy(90 - (body.angle % 360));
  return { setup: { ...s, els: [...s.els, el] }, id: el.id };
}

/** A pulley at `c` whose rope holds bodies a and b. */
export function addPulley(s: Setup, c: Vec, a: BodyEl, b: BodyEl): { setup: Setup; id: string } | null {
  if (s.els.length >= MAX_ELS || a.id === b.id) return null;
  const base = makeEl('pulley', c, s.els);
  if (base.kind !== 'pulley') return null;
  const top = (x: BodyEl): End => ({ body: x.id, at: { x: 0, y: isRound(x) ? x.r : x.h / 2 } });
  const el: El = { ...base, a: top(a), b: top(b) };
  return { setup: { ...s, els: [...s.els, el] }, id: el.id };
}
