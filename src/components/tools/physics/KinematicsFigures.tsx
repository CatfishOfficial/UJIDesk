import { niceStep } from '../figures';
import { round } from '../../../math/surd';
import { useSmooth } from '../../ui/Smooth';

/**
 * Kinematics figures, drawn to scale from the solved numbers: the same scale
 * across and up, so a flat shot looks flat.
 */

const ticksFor = (max: number) => {
  const step = niceStep(max / 4);
  const out: number[] = [];
  for (let t = 0; t <= max + 1e-9; t += step) out.push(+t.toFixed(10));
  return out;
};

/** The path of a projectile, sampled from its equations (physics/kinematics.ts projectilePath), with labelled axes. */
export function ProjectileFigure({ path, range, top, unit, toUnit }: { path: { x: number; y: number }[]; range: string; top: string; unit: string; toUnit: (si: number) => number }) {
  const smooth = useSmooth();
  if (path.length < 2) return null;
  const pts = path.map((p) => ({ x: toUnit(p.x), y: toUnit(p.y) }));
  const maxX = Math.max(...pts.map((p) => p.x), 1e-9);
  const maxY = Math.max(...pts.map((p) => p.y), 1e-9);
  const W = 300;
  const left = 34;
  const right = 14;
  const plotW = W - left - right;
  // One scale for both axes, capped so a lob doesn't run off the top.
  const s = Math.min(plotW / maxX, 170 / maxY);
  const plotH = Math.max(maxY * s, 24);
  const top0 = 22;
  const H = top0 + plotH + 34;
  const X = (x: number) => left + x * s;
  const Y = (y: number) => top0 + plotH - y * s;
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join(' ');
  const peak = pts.reduce((a, b) => (b.y > a.y ? b : a));
  const xt = ticksFor(maxX);
  const yt = maxY * s > 40 ? ticksFor(maxY) : [0];
  const end = pts[pts.length - 1];
  // The samples are evenly spaced in time, so moving through them evenly is the real motion:
  // steady across, slowing at the top. The flight is replayed in about a second and a half.
  const along = pts.map((p) => `${(X(p.x) - X(pts[0].x)).toFixed(1)},${(Y(p.y) - Y(pts[0].y)).toFixed(1)}`).join(';');
  return (
    <svg key={d} className="fig fig-projectile" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Path of the projectile: lands ${range} away, ${top} at the highest point`}>
      <line x1={left} y1={Y(0)} x2={W - right + 6} y2={Y(0)} className="fig-axis" />
      <line x1={left} y1={Y(0)} x2={left} y2={top0 - 6} className="fig-axis" />
      {xt.map((t) => (
        <g key={`x${t}`}>
          <line x1={X(t)} y1={Y(0)} x2={X(t)} y2={Y(0) + 4} className="fig-axis" />
          <text x={X(t)} y={Y(0) + 14} textAnchor="middle" className="fig-tick">
            {round(t, 3)}
          </text>
        </g>
      ))}
      {yt.map((t) => (
        <text key={`y${t}`} x={left - 5} y={Y(t) + 3} textAnchor="end" className="fig-tick">
          {round(t, 3)}
        </text>
      ))}
      <text x={W - right + 4} y={H - 4} textAnchor="end" className="fig-tick">
        distance ({unit})
      </text>
      <text x={4} y={12} className="fig-tick">
        height ({unit})
      </text>
      <line x1={X(peak.x)} y1={Y(peak.y)} x2={X(peak.x)} y2={Y(0)} className="fig-guide" />
      <path d={d} className={`fig-path ${smooth ? 'fig-path-draw' : ''}`} pathLength={1} />
      <circle cx={X(pts[0].x)} cy={Y(pts[0].y)} r={3} className="fig-dot" />
      <circle cx={X(end.x)} cy={Y(end.y)} r={3} className="fig-dot" />
      {smooth && (
        <circle cx={X(pts[0].x)} cy={Y(pts[0].y)} r={4.5} className="fig-ball" opacity={0} aria-hidden="true">
          <set attributeName="opacity" to="1" begin="0.55s" />
          <animateMotion values={along} dur="1.5s" begin="0.55s" fill="freeze" calcMode="linear" />
          <animate attributeName="opacity" from="1" to="0" begin="2.25s" dur="0.4s" fill="freeze" />
        </circle>
      )}
      <text x={X(peak.x)} y={Math.max(12, Y(peak.y) - 7)} textAnchor="middle" className="fig-label">
        H = {top}
      </text>
      <text x={Math.min(X(end.x), W - right)} y={Y(0) - 6} textAnchor="end" className="fig-label">
        R = {range}
      </text>
    </svg>
  );
}

/** A boat aimed straight across: the path it takes is the same shape as its velocity triangle, so one triangle shows both. */
export function RiverFigure({ width, drift, labels }: { width: number; drift: number; labels: { across: string; down: string; speed: string; angle: string } }) {
  if (!(width > 0) || !(drift >= 0)) return null;
  const W = 300;
  const s = Math.min(150 / width, 200 / Math.max(drift, 1e-9));
  const h = width * s;
  const top0 = 26;
  const H = top0 + h + 30;
  const x0 = 46;
  const yBank = top0 + h;
  const x1 = x0 + drift * s;
  return (
    <svg className="fig fig-river" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`River crossing: ${labels.across} across, carried ${labels.down} downstream at ${labels.speed}`}>
      <rect x={8} y={top0} width={W - 16} height={h} className="fig-water" />
      <line x1={8} y1={top0} x2={W - 8} y2={top0} className="fig-axis" />
      <line x1={8} y1={yBank} x2={W - 8} y2={yBank} className="fig-axis" />
      <text x={W - 10} y={top0 + h / 2 + 4} textAnchor="end" className="fig-tick">
        current →
      </text>
      <line x1={x0} y1={yBank} x2={x0} y2={top0} className="fig-guide" />
      <line x1={x0} y1={top0} x2={x1} y2={top0} className="fig-line" />
      <line x1={x0} y1={yBank} x2={x1} y2={top0} className="fig-path" />
      <circle cx={x0} cy={yBank} r={3} className="fig-dot" />
      <circle cx={x1} cy={top0} r={3} className="fig-dot" />
      <text x={x0 - 6} y={top0 + h / 2 + 4} textAnchor="end" className="fig-label">
        {labels.across}
      </text>
      <text x={(x0 + x1) / 2} y={top0 - 8} textAnchor="middle" className="fig-label">
        {labels.down}
      </text>
      <text x={(x0 + x1) / 2 + 8} y={top0 + h / 2 + 18} className="fig-label is-unknown">
        {labels.speed}
      </text>
      <text x={x0 + 12} y={yBank - 4} className="fig-tick">
        {labels.angle}
      </text>
    </svg>
  );
}
