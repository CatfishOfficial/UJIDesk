import { useEffect, useRef, useState } from 'react';
import { Unlink } from 'lucide-react';
import { useWorkspace } from '../state/store';
import { useUI } from '../state/ui';
import { useFeed } from './feed';
import { mountOf, useLinkPairs, tidyLinks, unlinkWindows, type LinkPair } from './links';
import { toDesk, useLinkDrag, windowRect, type Rect } from './drag';
import { listenForAns } from './ans';
import { useGraphSync } from './sync';
import { useSmooth } from '../components/ui/Smooth';
import { linkBurstAt, onLinkFlow, popChains } from './fx';

/**
 * The cords between linked windows, from edge to edge with a little sag.
 * A cord is drawn above the windows (so their shadows don't dim it) with every
 * window's body cut out of it, so it still looks like it runs behind them.
 * Its hover target stays behind the windows, so it never steals a click.
 * Hovering a cord offers to unlink. While a chain is being dragged, the loose
 * cord follows the pointer above everything.
 *
 * The fun parts (off for Lite and reduced motion): a new cord wobbles like a
 * plucked string while a comet of light runs along it from the window it was
 * pulled out of, with stars at both ends; a dot runs along a cord the way
 * values travel each time they're pulled or pushed (fx.ts linkFlow); an
 * unlinked cord stays plugged into the window it was dropped on and swings
 * down from it, fading as it falls; one cut with its own Unlink button snaps
 * in the middle and both halves drop.
 */

type Pt = { x: number; y: number };
interface Cord {
  key: string;
  a: string;
  b: string;
  d: string;
  p: Pt;
  q: Pt;
  c1: Pt;
  c2: Pt;
  mid: Pt;
}

const center = (r: Rect): Pt => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** Where the line from the box's centre toward `to` leaves the box. */
function edgeToward(r: Rect, to: Pt): Pt {
  const c = center(r);
  const dx = to.x - c.x;
  const dy = to.y - c.y;
  if (!dx && !dy) return c;
  const sx = dx ? r.w / 2 / Math.abs(dx) : Infinity;
  const sy = dy ? r.h / 2 / Math.abs(dy) : Infinity;
  const s = Math.min(sx, sy);
  return { x: c.x + dx * s, y: c.y + dy * s };
}

/** A hanging cord from p to q: both handles pulled down, more for longer cords. `pluck` scales the sag (a wobbling new cord). */
export function cordPath(p: Pt, q: Pt, pluck = 1): { d: string; mid: Pt; c1: Pt; c2: Pt } {
  const dist = Math.hypot(q.x - p.x, q.y - p.y);
  const sag = Math.min(90, Math.max(14, dist * 0.2)) * pluck;
  const c1 = { x: p.x + (q.x - p.x) / 3, y: p.y + (q.y - p.y) / 3 + sag };
  const c2 = { x: p.x + ((q.x - p.x) * 2) / 3, y: p.y + ((q.y - p.y) * 2) / 3 + sag };
  const mid = { x: 0.125 * p.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * q.x, y: 0.125 * p.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * q.y };
  const f = (n: number) => n.toFixed(1);
  return { d: `M${f(p.x)} ${f(p.y)} C${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(q.x)} ${f(q.y)}`, mid, c1, c2 };
}

/** The point a fraction u of the way along a cord. */
function along(c: Pick<Cord, 'p' | 'q' | 'c1' | 'c2'>, u: number): Pt {
  const v = 1 - u;
  const a = v * v * v;
  const b = 3 * v * v * u;
  const d = 3 * v * u * u;
  const e = u * u * u;
  return { x: a * c.p.x + b * c.c1.x + d * c.c2.x + e * c.q.x, y: a * c.p.y + b * c.c1.y + d * c.c2.y + e * c.q.y };
}

/** A cord cut in the middle (its Unlink button): two halves, each still hanging from its own end. */
function halves(c: Cord): { left: string; right: string; m: Pt } {
  const mid = (a: Pt, b: Pt) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const ab = mid(c.p, c.c1);
  const bc = mid(c.c1, c.c2);
  const cd = mid(c.c2, c.q);
  const abc = mid(ab, bc);
  const bcd = mid(bc, cd);
  const m = mid(abc, bcd);
  const f = (n: number) => n.toFixed(1);
  const seg = (s: Pt, k1: Pt, k2: Pt) => `M${f(s.x)} ${f(s.y)} C${f(k1.x)} ${f(k1.y)} ${f(k2.x)} ${f(k2.y)} ${f(m.x)} ${f(m.y)}`;
  return { left: seg(c.p, ab, abc), right: seg(c.q, cd, bcd), m };
}

/** Cords cut with their own Unlink button: these snap in the middle instead of letting go of one end. */
const cutInMiddle = new Set<string>();

/** A broken cord: hangs from its mount, its loose end swinging down like a pendulum that settles. */
const FALL_MS = 1300;
function fallAt(anchor: Pt, loose: Pt, t: number): { d: string; end: Pt; opacity: number } {
  let a0 = Math.atan2(loose.y - anchor.y, loose.x - anchor.x);
  if (a0 < -Math.PI / 2) a0 += 2 * Math.PI; // swing the short way round to straight down
  const down = Math.PI / 2;
  // Lets go slowly at first (gravity takes a moment), then swings past and settles.
  const ease = Math.min(1, t / 260);
  const a = down + (a0 - down) * (1 - ease * ease * (1 - Math.exp(-t / 700) * Math.cos(t / 230)));
  const len = Math.hypot(loose.x - anchor.x, loose.y - anchor.y) * (1 + 0.08 * (t / FALL_MS));
  const end = { x: anchor.x + len * Math.cos(a), y: anchor.y + len * Math.sin(a) };
  const u = t / FALL_MS;
  return { d: cordPath(anchor, end, 0.5 * Math.abs(Math.cos(a))).d, end, opacity: u < 0.55 ? 1 : Math.max(0, 1 - (u - 0.55) / 0.45) };
}

/** How long a new cord wobbles, and how long a dot takes to run along a cord. */
const PLUCK_MS = 1100;
const RUN_MS = 620;

/** A new cord's sag over time: overshoots, then rings down like a plucked string. */
const pluckAt = (t: number) => 1 + 1.25 * Math.exp(-t / 260) * Math.cos(t / 62);

interface Run {
  key: string;
  /** Runs from end a to end b (else b to a). */
  fromA: boolean;
  start: number;
  /** The comet of a new link: bigger, with stars when it lands. */
  comet?: boolean;
}

interface Hole extends Rect {
  r: number;
}

/** Every window's body on the desk, to cut out of the cords. */
function measureHoles(): Hole[] {
  const out: Hole[] = [];
  for (const el of document.querySelectorAll<HTMLElement>('.window-layer > [data-window-id]')) {
    const r = windowRect(el.dataset.windowId!);
    if (!r) continue;
    out.push({ ...r, r: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 });
  }
  // The linked-values drawer sticks out of its window: cords go behind it too.
  for (const el of document.querySelectorAll<HTMLElement>('.window-layer .link-tray:not(.is-inline)')) {
    const b = el.getBoundingClientRect();
    const p = toDesk(b.left, b.top);
    const q = toDesk(b.right, b.bottom);
    out.push({ x: p.x, y: p.y, w: q.x - p.x, h: q.y - p.y, r: 10 });
  }
  return out;
}

function measure(pairs: LinkPair[], born?: Map<string, number>, now = 0): Cord[] {
  const out: Cord[] = [];
  for (const l of pairs) {
    const ra = windowRect(l.a);
    const rb = windowRect(l.b);
    if (!ra || !rb) continue;
    const p = edgeToward(ra, center(rb));
    const q = edgeToward(rb, center(ra));
    const t = born?.has(l.key) ? now - born.get(l.key)! : Infinity;
    out.push({ ...l, p, q, ...cordPath(p, q, t < PLUCK_MS ? pluckAt(t) : 1) });
  }
  return out;
}

export function LinkLayer({ compact }: { compact: boolean }) {
  useEffect(tidyLinks, []);
  useGraphSync();
  useEffect(listenForAns, []);
  const pairs = useLinkPairs();
  const [cords, setCords] = useState<Cord[]>([]);
  const [holes, setHoles] = useState<Hole[]>([]);
  const [hover, setHover] = useState<string | null>(null);
  const leave = useRef(0);
  const smooth = useSmooth();
  const pairsRef = useRef(pairs);
  pairsRef.current = pairs;
  // The fun parts: when each new cord was made, the dots running along cords, and cords snapping apart.
  const born = useRef(new Map<string, number>());
  const runs = useRef<Run[]>([]);
  const [dots, setDots] = useState<{ id: string; x: number; y: number; comet?: boolean }[]>([]);
  // Broken cords falling: which end each hangs from, and how it's drawn this frame.
  const falls = useRef<{ id: string; anchor: Pt; loose: Pt; start: number }[]>([]);
  const snapping = useRef(false);
  const [snaps, setSnaps] = useState<{ id: string; left: string; right: string; p: Pt; q: Pt; swingL: number; swingR: number }[]>([]);
  const [fallen, setFallen] = useState<{ id: string; d: string; anchor: Pt; end: Pt; opacity: number }[]>([]);
  // Which window each cord was pulled out of, remembered while it's linked (unlinking forgets it).
  const mounts = useRef(new Map<string, string>());
  const shown = useRef<Cord[]>([]);
  shown.current = cords;
  const smoothRef = useRef(smooth);
  smoothRef.current = smooth;

  // A link made: wobble, comet and stars. A link undone: the cord snaps.
  const before = useRef<LinkPair[] | null>(null);
  useEffect(() => {
    const prev = before.current;
    before.current = pairs;
    const animate = !!prev && !compact && smooth;
    const now = performance.now();
    if (animate) {
      for (const l of pairs) {
        if (prev.some((o) => o.key === l.key)) continue;
        // The comet leaves from the window the cord was pulled out of.
        const fromA = mountOf(l.a, l.b) === l.a;
        born.current.set(l.key, now);
        runs.current.push({ key: l.key, fromA, start: now + 60, comet: true });
        popChains(l.a, l.b);
        const c = measure([l])[0];
        if (c) linkBurstAt(fromA ? c.p : c.q);
      }
      for (const l of prev) {
        if (pairs.some((o) => o.key === l.key)) continue;
        const c = shown.current.find((x) => x.key === l.key);
        if (!c) continue;
        if (cutInMiddle.delete(l.key)) {
          // Cut with its Unlink button: it snaps in the middle and each half drops from its own end.
          const h = halves(c);
          const id = `${l.key}:${now}`;
          snapping.current = true;
          setSnaps((s) => [...s, { id, left: h.left, right: h.right, p: c.p, q: c.q, swingL: h.m.x >= c.p.x ? 38 : -38, swingR: h.m.x >= c.q.x ? 38 : -38 }]);
          window.setTimeout(() => {
            setSnaps((s) => {
              const left = s.filter((x) => x.id !== id);
              snapping.current = left.length > 0;
              return left;
            });
          }, 760);
          continue;
        }
        // Otherwise it stays plugged into the window it was dropped on, and the end it was pulled from falls loose;
        // when a window closed, it hangs from the one that's still there.
        const open = useWorkspace.getState().windows;
        const hangFromB = !open[l.a] ? true : !open[l.b] ? false : (mounts.current.get(l.key) ?? l.b) === l.a;
        falls.current.push({ id: `${l.key}:${now}`, anchor: hangFromB ? c.q : c.p, loose: hangFromB ? c.p : c.q, start: now });
      }
    }
    // (Nothing to celebrate on the first look, with links restored with the desk, on a phone, or with motion turned down.)
    mounts.current = new Map(pairs.map((l) => [l.key, mountOf(l.a, l.b)]));
    // The frame loop (below) restarts with the new pairs and keeps going while anything is moving.
  }, [pairs, compact, smooth]);

  // Re-measure every frame while something might be moving (a drag, a resize,
  // a maximize settling), and stop once things are still.
  useEffect(() => {
    if (compact) {
      setCords([]);
      setHoles([]);
      return;
    }
    let frame = 0;
    let until = 0;
    let held = false;
    // null, not '': with no links left the new picture is '' too, and it still has to be drawn (the old cords cleared).
    let last: string | null = null;
    let hadDots = false;
    let hadFalls = false;
    const tick = () => {
      frame = 0;
      const now = performance.now();
      for (const [k, t] of born.current) if (now - t > PLUCK_MS) born.current.delete(k);
      const next = pairsRef.current.length ? measure(pairsRef.current, born.current, now) : [];
      // (A falling cord still needs the windows cut out, even with no links left.)
      const cut = next.length || falls.current.length || snapping.current ? measureHoles() : [];
      const f = (n: number) => n.toFixed(1);
      const sig = `${next.map((c) => c.d).join('|')}#${cut.map((h) => `${f(h.x)},${f(h.y)},${f(h.w)},${f(h.h)}`).join('|')}`;
      if (sig !== last) {
        last = sig;
        setCords(next);
        setHoles(cut);
      }
      // Dots running along the cords; a comet lands in a burst of stars.
      const live: { id: string; x: number; y: number; comet?: boolean }[] = [];
      runs.current = runs.current.filter((r) => {
        const c = next.find((x) => x.key === r.key);
        if (!c) return false;
        const u = (now - r.start) / (r.comet ? RUN_MS * 1.15 : RUN_MS);
        if (u < 0) return true;
        if (u >= 1) {
          if (r.comet) linkBurstAt(r.fromA ? c.q : c.p);
          return false;
        }
        const e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
        live.push({ id: `${r.key}:${r.start}`, comet: r.comet, ...along(c, r.fromA ? e : 1 - e) });
        return true;
      });
      if (live.length || hadDots) setDots(live);
      hadDots = live.length > 0;
      // Broken cords swinging down from their mounts.
      falls.current = falls.current.filter((f) => now - f.start < FALL_MS);
      const drop = falls.current.map((f) => ({ id: f.id, anchor: f.anchor, ...fallAt(f.anchor, f.loose, now - f.start) }));
      if (drop.length || hadFalls) setFallen(drop);
      hadFalls = drop.length > 0;
      const busy = born.current.size > 0 || runs.current.length > 0 || falls.current.length > 0;
      if (held || busy || now < until) frame = requestAnimationFrame(tick);
    };
    const kick = (ms = 450) => {
      until = Math.max(until, performance.now() + ms);
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const down = () => {
      held = true;
      kick();
    };
    const up = () => {
      held = false;
      kick();
    };
    const resized = () => kick();
    const offWs = useWorkspace.subscribe((s, prev) => s.windows !== prev.windows && kick());
    // A window gaining focus slides its linked-values drawer out, and new values can grow it.
    const offFocus = useUI.subscribe((s, prev) => s.focusedId !== prev.focusedId && kick(600));
    const offFeed = useFeed.subscribe(() => kick(400));
    // Values pulled or pushed between two windows: a dot runs along their cord the way they went.
    // (Quiet for a moment at the start, while restored windows share their work for the first time.)
    const quietUntil = performance.now() + 1500;
    const offFlow = onLinkFlow((from, to) => {
      if (!smoothRef.current || performance.now() < quietUntil) return;
      const l = pairsRef.current.find((x) => (x.a === from && x.b === to) || (x.a === to && x.b === from));
      if (!l) return;
      const fromA = l.a === from;
      // One dot at a time each way along a cord.
      if (runs.current.some((r) => r.key === l.key && r.fromA === fromA && !r.comet)) return;
      runs.current.push({ key: l.key, fromA, start: performance.now() });
      kick(RUN_MS + 100);
    });
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    window.addEventListener('resize', resized);
    kick();
    return () => {
      offWs();
      offFocus();
      offFeed();
      offFlow();
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up, true);
      window.removeEventListener('pointercancel', up, true);
      window.removeEventListener('resize', resized);
      cancelAnimationFrame(frame);
    };
  }, [compact, pairs]);

  const enter = (k: string) => {
    window.clearTimeout(leave.current);
    setHover(k);
  };
  const out = () => {
    window.clearTimeout(leave.current);
    leave.current = window.setTimeout(() => setHover(null), 260);
  };
  const hovered = cords.find((c) => c.key === hover);

  return (
    <>
      <svg className="link-cords-hits" aria-hidden="true">
        {cords.map((c) => (
          <path key={c.key} className="link-cord-hit" d={c.d} onPointerEnter={() => enter(c.key)} onPointerLeave={out} />
        ))}
      </svg>
      <svg className={`link-cords ${smooth ? 'is-smooth' : ''}`} aria-hidden="true">

        <defs>
          <mask id="link-cord-cut" maskUnits="userSpaceOnUse" x={-1e5} y={-1e5} width={2e5} height={2e5}>
            <rect x={-1e5} y={-1e5} width={2e5} height={2e5} fill="#fff" />
            {holes.map((h, i) => (
              <rect key={i} x={h.x} y={h.y} width={h.w} height={h.h} rx={h.r} fill="#000" />
            ))}
          </mask>
        </defs>
        <g mask="url(#link-cord-cut)">
          {cords.map((c) => (
            // A new cord draws itself in from the window it was pulled out of.
            <g key={c.key} className={`link-cord ${hover === c.key ? 'is-hover' : ''} ${mountOf(c.a, c.b) === c.b ? 'is-from-end' : ''}`}>
              <path className="link-cord-line" d={c.d} pathLength={1} />
              <circle className="link-cord-end" cx={c.p.x} cy={c.p.y} r={3.5} />
              <circle className="link-cord-end" cx={c.q.x} cy={c.q.y} r={3.5} />
            </g>
          ))}
          {snaps.map((s) => (
            <g key={s.id} className="link-snap">
              <path className="link-cord-line link-snap-half" d={s.left} style={{ transformOrigin: `${s.p.x}px ${s.p.y}px`, '--swing': `${s.swingL}deg` } as React.CSSProperties} />
              <path className="link-cord-line link-snap-half" d={s.right} style={{ transformOrigin: `${s.q.x}px ${s.q.y}px`, '--swing': `${s.swingR}deg` } as React.CSSProperties} />
            </g>
          ))}
          {/* A broken cord hangs behind the windows too. */}
          {fallen.map((f) => (
            <g key={f.id} className="link-fall" style={{ opacity: f.opacity }}>
              <path className="link-cord-line" d={f.d} />
              <circle className="link-cord-end" cx={f.anchor.x} cy={f.anchor.y} r={3.5} />
              <circle className="link-fall-plug" cx={f.end.x} cy={f.end.y} r={3} />
            </g>
          ))}
          {/* Inside the cut-outs too: a dot slips behind a window like the cord does. */}
          {dots.map((d) => (
            <g key={d.id} className={`link-dot ${d.comet ? 'is-comet' : ''}`} transform={`translate(${d.x.toFixed(1)} ${d.y.toFixed(1)})`}>
              <circle className="link-dot-glow" r={d.comet ? 9 : 6} />
              <circle className="link-dot-core" r={d.comet ? 3.6 : 2.6} />
            </g>
          ))}
        </g>
      </svg>
      {hovered && (
        <button
          type="button"
          className="link-unlink btn btn-sm"
          style={{ left: hovered.mid.x, top: hovered.mid.y }}
          onPointerEnter={() => enter(hovered.key)}
          onPointerLeave={out}
          onClick={() => {
            cutInMiddle.add(hovered.key);
            unlinkWindows(hovered.a, hovered.b);
            setHover(null);
          }}
        >
          <Unlink size={13} /> Unlink
        </button>
      )}
      <DragCord />
    </>
  );
}

/** The cord being pulled out of a chain button, from the button to the pointer. */
function DragCord() {
  const from = useLinkDrag((s) => s.from);
  const x = useLinkDrag((s) => s.x);
  const y = useLinkDrag((s) => s.y);
  const over = useLinkDrag((s) => s.over);
  const [start, setStart] = useState<Pt | null>(null);
  useEffect(() => {
    if (!from) return setStart(null);
    const btn = document.querySelector(`.window-layer > [data-window-id="${CSS.escape(from)}"] .win-link`);
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const desk = document.querySelector('.desk')!;
    const dr = desk.getBoundingClientRect();
    const scale = (desk as HTMLElement).offsetWidth ? dr.width / (desk as HTMLElement).offsetWidth : 1;
    setStart({ x: (r.left + r.width / 2 - dr.left) / scale, y: (r.top + r.height / 2 - dr.top) / scale });
  }, [from]);
  if (!from || !start) return null;
  const target = over ? windowRect(over) : null;
  const end = target ? edgeToward(target, start) : { x, y };
  const { d } = cordPath(start, end);
  return (
    <svg className={`link-drag ${over ? 'is-over' : ''}`} aria-hidden="true">
      <path className="link-cord-line" d={d} />
      <circle className="link-cord-end" cx={start.x} cy={start.y} r={4} />
      <circle className="link-drag-tip" cx={end.x} cy={end.y} r={over ? 6 : 5} />
    </svg>
  );
}
