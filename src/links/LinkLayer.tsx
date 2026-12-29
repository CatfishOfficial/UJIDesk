import { useEffect, useRef, useState } from 'react';
import { Unlink } from 'lucide-react';
import { useWorkspace } from '../state/store';
import { useUI } from '../state/ui';
import { useFeed } from './feed';
import { useLinkPairs, unlinkWindows, type LinkPair } from './links';
import { toDesk, useLinkDrag, windowRect, type Rect } from './drag';
import { useGraphSync } from './sync';
import { useSmooth } from '../components/ui/Smooth';

/**
 * The cords between linked windows, from edge to edge with a little sag.
 * A cord is drawn above the windows (so their shadows don't dim it) with every
 * window's body cut out of it, so it still looks like it runs behind them.
 * Its hover target stays behind the windows, so it never steals a click.
 * Hovering a cord offers to unlink. While a chain is being dragged, the loose
 * cord follows the pointer above everything.
 */

type Pt = { x: number; y: number };
interface Cord {
  key: string;
  a: string;
  b: string;
  d: string;
  p: Pt;
  q: Pt;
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

/** A hanging cord from p to q: both handles pulled down, more for longer cords. */
export function cordPath(p: Pt, q: Pt): { d: string; mid: Pt } {
  const dist = Math.hypot(q.x - p.x, q.y - p.y);
  const sag = Math.min(90, Math.max(14, dist * 0.2));
  const c1 = { x: p.x + (q.x - p.x) / 3, y: p.y + (q.y - p.y) / 3 + sag };
  const c2 = { x: p.x + ((q.x - p.x) * 2) / 3, y: p.y + ((q.y - p.y) * 2) / 3 + sag };
  const mid = { x: 0.125 * p.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * q.x, y: 0.125 * p.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * q.y };
  const f = (n: number) => n.toFixed(1);
  return { d: `M${f(p.x)} ${f(p.y)} C${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(q.x)} ${f(q.y)}`, mid };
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

function measure(pairs: LinkPair[]): Cord[] {
  const out: Cord[] = [];
  for (const l of pairs) {
    const ra = windowRect(l.a);
    const rb = windowRect(l.b);
    if (!ra || !rb) continue;
    const p = edgeToward(ra, center(rb));
    const q = edgeToward(rb, center(ra));
    out.push({ ...l, p, q, ...cordPath(p, q) });
  }
  return out;
}

export function LinkLayer({ compact }: { compact: boolean }) {
  useGraphSync();
  const pairs = useLinkPairs();
  const [cords, setCords] = useState<Cord[]>([]);
  const [holes, setHoles] = useState<Hole[]>([]);
  const [hover, setHover] = useState<string | null>(null);
  const leave = useRef(0);
  const smooth = useSmooth();
  const pairsRef = useRef(pairs);
  pairsRef.current = pairs;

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
    const tick = () => {
      frame = 0;
      const next = pairsRef.current.length ? measure(pairsRef.current) : [];
      const cut = next.length ? measureHoles() : [];
      const f = (n: number) => n.toFixed(1);
      const sig = `${next.map((c) => c.d).join('|')}#${cut.map((h) => `${f(h.x)},${f(h.y)},${f(h.w)},${f(h.h)}`).join('|')}`;
      if (sig !== last) {
        last = sig;
        setCords(next);
        setHoles(cut);
      }
      if (held || performance.now() < until) frame = requestAnimationFrame(tick);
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
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up, true);
    window.addEventListener('pointercancel', up, true);
    window.addEventListener('resize', resized);
    kick();
    return () => {
      offWs();
      offFocus();
      offFeed();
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
            <g key={c.key} className={`link-cord ${hover === c.key ? 'is-hover' : ''}`}>
              <path className="link-cord-line" d={c.d} pathLength={1} />
              <circle className="link-cord-end" cx={c.p.x} cy={c.p.y} r={3.5} />
              <circle className="link-cord-end" cx={c.q.x} cy={c.q.y} r={3.5} />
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
