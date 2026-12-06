import { useEffect, useRef, useState } from 'react';
import type { Palette } from './pixel';
import { reducedMotion } from '../state/motion';

/**
 * The 4D Fish. Its outline is pulled out into a fourth dimension (two copies,
 * a step apart along w), turned in the x–w plane and drawn in perspective,
 * the way a tesseract is drawn. As it turns, one copy grows while the other
 * shrinks, it flattens to a line, and it comes back facing the other way.
 */
export type Pt = [number, number];

/** Its outline on the 20×15 sprite grid, nose first. */
const OUTLINE: Pt[] = [
  [19, 7.5],
  [16.5, 5],
  [12.5, 2.5],
  [8.5, 2.5],
  [5.5, 5],
  [4.5, 6.5],
  [1, 4],
  [2.5, 7.5],
  [1, 11],
  [4.5, 8.5],
  [5.5, 10],
  [8.5, 12.5],
  [13, 12],
  [16.5, 10.5],
];
const EYE: Pt = [15, 6.5];
/** The struts join the two copies at the nose, the fin, both tail tips and the belly. */
const STRUTS = [0, 2, 6, 8, 11];

const CENTER: Pt = [10, 7.5];
/** Half its length, in sprite pixels: coordinates are divided by this before turning. */
const R = 9;
/** How far apart the two copies are along w. */
const W = 0.6;
/** Distance to the "camera" along w, and an overall size so the near copy is about fish-sized. */
const DIST = 2.2;
const SIZE = 1.5;

/** One point of the outline, at w, after turning by theta, flattened back onto the sprite grid. */
export function project([x, y]: Pt, w: number, theta: number): Pt {
  const xn = (x - CENTER[0]) / R;
  const yn = (y - CENTER[1]) / R;
  const xr = xn * Math.cos(theta) - w * Math.sin(theta);
  const wr = xn * Math.sin(theta) + w * Math.cos(theta);
  const s = SIZE / (DIST - wr);
  return [CENTER[0] + xr * s * R, CENTER[1] + yn * s * R];
}

/** Both copies of the outline, their eyes and the struts between them, at an angle. */
export function fourDView(theta: number) {
  const a = OUTLINE.map((p) => project(p, W, theta));
  const b = OUTLINE.map((p) => project(p, -W, theta));
  return { a, b, eyeA: project(EYE, W, theta), eyeB: project(EYE, -W, theta), struts: STRUTS.map((i) => [a[i], b[i]] as [Pt, Pt]) };
}

/** The angle it rests at in pictures: turned a little, so it's clearly not flat. */
export const REST_ANGLE = 0.5;
/** One full turn, in ms, at its usual speed. */
export const TURN_MS = 9000;

const pts = (list: Pt[]) => list.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');

/** The 4D Fish at one angle. palette: o for one copy, b for the other, f for the struts. */
export function FourDArt({ palette, theta = REST_ANGLE }: { palette: Palette; theta?: number }) {
  const v = fourDView(theta);
  return (
    <g className="fourd" strokeLinejoin="round" strokeLinecap="round" shapeRendering="geometricPrecision">
      <polygon points={pts(v.b)} stroke={palette.b} strokeWidth={0.55} fill={palette.b} fillOpacity={0.12} />
      {v.struts.map(([p, q], i) => (
        <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} stroke={palette.f} strokeWidth={0.4} strokeOpacity={0.85} />
      ))}
      <polygon points={pts(v.a)} stroke={palette.o} strokeWidth={0.65} fill={palette.o} fillOpacity={0.16} />
      <circle cx={v.eyeB[0]} cy={v.eyeB[1]} r={0.45} fill={palette.e} opacity={0.6} />
      <circle cx={v.eyeA[0]} cy={v.eyeA[1]} r={0.6} fill={palette.e} />
    </g>
  );
}

/** The 4D Fish turning. speed: turns per TURN_MS (it speeds up when clicked). Still with reduced motion. */
export function FourDSpin({ palette, speed = 1 }: { palette: Palette; speed?: number }) {
  const [theta, setTheta] = useState(REST_ANGLE);
  const speedRef = useRef(speed);
  speedRef.current = speed;
  useEffect(() => {
    if (reducedMotion()) return;
    let raf = 0;
    let last = performance.now();
    let drawn = last;
    let angle = REST_ANGLE;
    const tick = (t: number) => {
      // Keeps turning at the right rate even when frames are skipped, but redraws at most about 30 times a second.
      angle += ((t - last) / TURN_MS) * Math.PI * 2 * speedRef.current;
      last = t;
      if (t - drawn > 33) {
        drawn = t;
        setTheta(angle % (Math.PI * 2));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <FourDArt palette={palette} theta={theta} />;
}
