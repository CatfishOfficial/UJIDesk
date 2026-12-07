import { useEffect, useRef, useState } from 'react';
import type { Palette } from './pixel';
import { reducedMotion } from '../state/motion';

/**
 * The 4D Fish, built the way a tesseract is. A tesseract is a square pulled
 * out into a cube (along z), and that cube pulled out again into a fourth
 * direction (along w). Here the square is the fish's outline, so there are
 * four copies of it: front and back (z), and "here" and "over there" (w), all
 * joined by struts.
 *
 * It turns in the x–w plane, which is a turn no 3D thing can do: the far
 * copies grow and slide through the near ones, the fish turns inside out and
 * comes back facing the other way. It wobbles in z–w as well, so the front and
 * back copies swap too. Then it's drawn in perspective twice (4D down to 3D,
 * 3D down to the page), tipped a little so the thickness shows.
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
/** The struts join the copies at the nose, the fin, both tail tips and the belly. */
const STRUTS = [0, 2, 6, 8, 11];

const CENTER: Pt = [10, 7.5];
/** Half its length, in sprite pixels: coordinates are divided by this before turning. */
const R = 9;
/** Half the gap between the copies: along z (its thickness) and along w. */
const Z = 0.32;
const W = 0.55;
/** Camera distances for the two perspective steps. */
const DIST_W = 2.4;
const DIST_Z = 4;
/** The fixed 3D view: tipped forward and turned a little, so the front and back copies don't line up. */
const TILT = 0.42;
const YAW = 0.38;

export type Copy = {
  /** Which way along z (front/back) and w (here/over there) this copy was pulled. */
  z: 1 | -1;
  w: 1 | -1;
  pts: Pt[];
  eye: Pt;
  /** Where it is along w after turning: 1 all the way "here", -1 all the way over. Sets its colour. */
  along: number;
  /** Nearer is bigger. Copies are drawn far to near. */
  near: number;
};

/** One point, pulled out to (z, w), turned by theta, and flattened (before fitting it to the picture). */
function raw([x, y]: Pt, z: number, w: number, theta: number): { at: Pt; wr: number; near: number } {
  let xn = (x - CENTER[0]) / R;
  let yn = (y - CENTER[1]) / R;
  let zn = z;
  let wn = w;
  // The 4D turns: x–w all the way round, and a wobble in z–w.
  [xn, wn] = [xn * Math.cos(theta) - wn * Math.sin(theta), xn * Math.sin(theta) + wn * Math.cos(theta)];
  const phi = 0.7 * Math.sin(theta);
  [zn, wn] = [zn * Math.cos(phi) - wn * Math.sin(phi), zn * Math.sin(phi) + wn * Math.cos(phi)];
  // 4D to 3D: the further along w, the smaller.
  const s4 = DIST_W / (DIST_W - wn);
  xn *= s4;
  yn *= s4;
  zn *= s4;
  // The 3D view.
  [yn, zn] = [yn * Math.cos(TILT) - zn * Math.sin(TILT), yn * Math.sin(TILT) + zn * Math.cos(TILT)];
  [xn, zn] = [xn * Math.cos(YAW) - zn * Math.sin(YAW), xn * Math.sin(YAW) + zn * Math.cos(YAW)];
  const s3 = DIST_Z / (DIST_Z - zn);
  return { at: [xn * s3, yn * s3], wr: wn, near: zn + wn };
}

/** Scaled and centred once, from a whole turn, so every angle stays inside the 20×15 picture with a little room. */
const FIT = (() => {
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < 240; i++) {
    for (const z of [Z, -Z]) {
      for (const w of [W, -W]) {
        for (const p of OUTLINE) {
          const [x, y] = raw(p, z, w, (i / 240) * Math.PI * 2).at;
          [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
        }
      }
    }
  }
  const k = Math.min(19 / (x1 - x0), 14 / (y1 - y0));
  return { k, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
})();

/** One point, pulled out to (z, w), turned by theta, and flattened onto the sprite grid. */
export function project(p: Pt, z: number, w: number, theta: number): { at: Pt; wr: number; near: number } {
  const r = raw(p, z, w, theta);
  return { ...r, at: [CENTER[0] + (r.at[0] - FIT.cx) * FIT.k, CENTER[1] + (r.at[1] - FIT.cy) * FIT.k] };
}

const SIGNS = [1, -1] as const;

/** All four copies and the struts between them, at an angle. */
export function fourDView(theta: number) {
  const copies: Copy[] = [];
  for (const w of SIGNS) {
    for (const z of SIGNS) {
      const ps = OUTLINE.map((p) => project(p, z * Z, w * W, theta));
      copies.push({
        z,
        w,
        pts: ps.map((p) => p.at),
        eye: project(EYE, z * Z, w * W, theta).at,
        along: ps.reduce((n, p) => n + p.wr, 0) / ps.length / W,
        near: ps.reduce((n, p) => n + p.near, 0) / ps.length,
      });
    }
  }
  const find = (z: number, w: number) => copies.find((c) => c.z === z && c.w === w)!;
  // Struts along z (its thickness) join front to back; struts along w join here to over there.
  const struts: { from: Pt; to: Pt; along: 'z' | 'w' }[] = [];
  for (const i of STRUTS) {
    for (const s of SIGNS) {
      struts.push({ from: find(1, s).pts[i], to: find(-1, s).pts[i], along: 'z' });
      struts.push({ from: find(s, 1).pts[i], to: find(s, -1).pts[i], along: 'w' });
    }
  }
  return { copies: [...copies].sort((a, b) => a.near - b.near), struts };
}

/** The angle it rests at in pictures: turned a little, so it's clearly not flat. */
export const REST_ANGLE = 0.5;
/** One full turn, in ms, at its usual speed. */
export const TURN_MS = 9000;

const pts = (list: Pt[]) => list.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');

/** Between two #rrggbb colours (t 0 is a, 1 is b). Anything else just picks the nearer one. */
function mix(a: string, b: string, t: number): string {
  const hex = /^#[0-9a-f]{6}$/i;
  if (!hex.test(a) || !hex.test(b)) return t < 0.5 ? a : b;
  const ch = (c: string, i: number) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * The 4D Fish at one angle. palette: o for a copy all the way "here" along w,
 * b for one all the way over (it fades between them as it turns), f for the
 * struts along w. Struts along z are the copies' own colours.
 */
export function FourDArt({ palette, theta = REST_ANGLE }: { palette: Palette; theta?: number }) {
  const v = fourDView(theta);
  const tint = (along: number) => mix(palette.b, palette.o, Math.max(0, Math.min(1, (along + 1) / 2)));
  const nears = v.copies.map((c) => c.near);
  const lo = Math.min(...nears);
  const hi = Math.max(...nears);
  const depth = (near: number) => (hi > lo ? (near - lo) / (hi - lo) : 1);
  return (
    <g className="fourd" strokeLinejoin="round" strokeLinecap="round" shapeRendering="geometricPrecision">
      {v.struts.map((s, i) => (
        <line
          key={i}
          x1={s.from[0]}
          y1={s.from[1]}
          x2={s.to[0]}
          y2={s.to[1]}
          stroke={s.along === 'w' ? palette.f : palette.o}
          strokeWidth={s.along === 'w' ? 0.3 : 0.25}
          strokeOpacity={s.along === 'w' ? 0.75 : 0.5}
          strokeDasharray={s.along === 'w' ? '0.6 0.4' : undefined}
        />
      ))}
      {v.copies.map((c) => {
        const d = depth(c.near);
        const color = tint(c.along);
        return (
          <g key={`${c.z}${c.w}`}>
            <polygon points={pts(c.pts)} stroke={color} strokeWidth={0.3 + d * 0.35} strokeOpacity={0.45 + d * 0.55} fill={color} fillOpacity={0.05 + d * 0.12} />
            <circle cx={c.eye[0]} cy={c.eye[1]} r={0.3 + d * 0.3} fill={palette.e} opacity={0.35 + d * 0.65} />
          </g>
        );
      })}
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
    let last = -1;
    let drawn = 0;
    let angle = REST_ANGLE;
    const tick = (t: number) => {
      // Keeps turning at the right rate even when frames are skipped, but redraws at most about 30 times a second.
      if (last >= 0) angle += (Math.max(0, t - last) / TURN_MS) * Math.PI * 2 * speedRef.current;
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
