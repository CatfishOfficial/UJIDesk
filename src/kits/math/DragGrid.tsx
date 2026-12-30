import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

/**
 * A square grid with corners to drag (they snap to whole numbers). Used above
 * the boxes, so a shape can be pulled into place instead of typed.
 */
export function DragGrid({ pts, onMove, label, names = 'ABCD', caption }: { pts: [number, number][]; onMove: (k: number, p: [number, number]) => void; label: string; names?: string; caption?: string }) {
  const svg = useRef<SVGSVGElement>(null);
  const [held, setHeld] = useState<{ k: number; box: [number, number, number, number] } | null>(null);
  const [W, H] = [300, 216];
  // The view holds still while a corner is being dragged.
  const fresh = (): [number, number, number, number] => {
    const all = [...pts, [0, 0]];
    let [x0, x1] = [Math.min(...all.map((p) => p[0])) - 2, Math.max(...all.map((p) => p[0])) + 2];
    let [y0, y1] = [Math.min(...all.map((p) => p[1])) - 2, Math.max(...all.map((p) => p[1])) + 2];
    const u = Math.max((x1 - x0) / W, (y1 - y0) / H, 12 / W);
    const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
    [x0, x1, y0, y1] = [cx - (u * W) / 2, cx + (u * W) / 2, cy - (u * H) / 2, cy + (u * H) / 2];
    return [x0, x1, y0, y1];
  };
  const [x0, x1, y0, y1] = held?.box ?? fresh();
  const X = (v: number) => ((v - x0) / (x1 - x0)) * W;
  const Y = (v: number) => ((y1 - v) / (y1 - y0)) * H;
  const unit = W / (x1 - x0);
  const every = unit < 6 ? Math.ceil(9 / unit) : 1;
  const lines = (lo: number, hi: number) => { const out: number[] = []; for (let v = Math.ceil(lo / every) * every; v <= hi && out.length < 80; v += every) out.push(v); return out; };
  const spot = (e: PointerEvent): [number, number] => {
    const m = svg.current!.getScreenCTM()!.inverse();
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
    const clamp = (v: number, lo: number, hi: number) => Math.min(Math.floor(hi), Math.max(Math.ceil(lo), Math.round(v))) || 0;
    return [clamp(x0 + (p.x / W) * (x1 - x0), x0, x1), clamp(y1 - (p.y / H) * (y1 - y0), y0, y1)];
  };
  const keys = (k: number) => (e: KeyboardEvent) => {
    const by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, [number, number]>)[e.key];
    if (!by) return;
    e.preventDefault();
    e.stopPropagation();
    onMove(k, [pts[k][0] + by[0], pts[k][1] + by[1]]);
  };
  const mid = [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
  return (
    <div className="kit-live">
      <svg
        ref={svg}
        className="fig drag-grid"
        viewBox={`0 0 ${W} ${H}`}
        role="group"
        aria-label={label}
        onPointerMove={(e) => {
          if (!held) return;
          const { k } = held;
          const p = spot(e);
          if (p[0] !== pts[k][0] || p[1] !== pts[k][1]) onMove(k, p);
        }}
        onPointerUp={() => setHeld(null)}
        onPointerCancel={() => setHeld(null)}
      >
        {lines(x0, x1).map((v) => <line key={`x${v}`} x1={X(v)} x2={X(v)} y1={0} y2={H} className={v === 0 ? 'fig-axis' : 'fig-grid'} />)}
        {lines(y0, y1).map((v) => <line key={`y${v}`} y1={Y(v)} y2={Y(v)} x1={0} x2={W} className={v === 0 ? 'fig-axis' : 'fig-grid'} />)}
        <path d={`M${pts.map((p) => `${X(p[0])},${Y(p[1])}`).join(' L')} Z`} className="fig-shape" />
        {pts.map((p, k) => {
          const [ox, oy] = [p[0] - mid[0], p[1] - mid[1]];
          const d = Math.hypot(ox, oy) || 1;
          return (
            <g
              key={k}
              className="drag-dot"
              role="button"
              tabIndex={0}
              aria-label={`Corner ${names[k]} at (${p[0]}, ${p[1]}). Drag it, or use the arrow keys.`}
              onKeyDown={keys(k)}
              onPointerDown={(e) => {
                setHeld({ k, box: [x0, x1, y0, y1] });
                svg.current?.setPointerCapture(e.pointerId);
                e.stopPropagation();
              }}
            >
              <circle cx={X(p[0])} cy={Y(p[1])} r={16} className="cong-hit-dot" />
              <circle cx={X(p[0])} cy={Y(p[1])} r={5.5} className="kit-dot" data-tone="accent" />
              <text x={X(p[0]) + (ox / d) * 15} y={Y(p[1]) - (oy / d) * 15 + 4} textAnchor="middle" className="fig-label kit-point-label">{names[k]}</text>
            </g>
          );
        })}
      </svg>
      {caption && <p className="kit-note">{caption}</p>}
    </div>
  );
}
