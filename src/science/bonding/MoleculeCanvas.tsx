import { useEffect, useRef } from 'react';
import { useWorkspace } from '../../state/store';
import { reducedMotion } from '../../state/motion';
import { watchOnScreen } from '../../components/ui/onScreen';
import type { Lewis } from '../chem/lewis';
import type { Polarity } from '../chem/polarity';
import { radiusOf, type Geometry, type Vec } from '../chem/vsepr';
import { applyMat, dragTurn, fromYawPitch, orthonormalize, sideOf, turnBy, type Mat3 } from './turn';
import { wordTable } from '../../state/wordTable';

/**
 * A ball-and-stick model drawn on a canvas: drag to tumble it any way, flick
 * it and it coasts, and it turns slowly on its own (slowing to a stop under
 * the pointer, like the atom model). Solid pastel balls in the periodic
 * table's colours, bonds soft grey tubes leaning toward each atom's colour;
 * far parts sit a little smaller and in shade. With dipoles on, each polar
 * bond gets an arrow toward its more electronegative atom, and the
 * molecule's overall pull a bigger one. Reduced motion holds it still, with
 * no coasting; dragging still turns it.
 */

type RGB = [number, number, number];

/**
 * Ball colours: the usual model-kit hues (O red, N blue, S yellow…), taken
 * from the periodic table's own category colours and lightened to solid
 * pastels, the same in light and dark themes.
 */
const HUE = wordTable<string>({
  H: '#ececf2', C: '#7f7d8c', N: '#8fb2ee', O: '#ef8f7a', F: '#b9dca0', Cl: '#9fcf8f', Br: '#d39a7c', I: '#c3a2ea',
  S: '#efd06a', P: '#f4b26a', B: '#f0b8aa', Si: '#dcc4a4', Xe: '#78c4ba', Kr: '#78c4ba', Se: '#efb36a', As: '#c3a2ea', Na: '#b9a0ea', K: '#b9a0ea',
});
const colorOf = (sym: string): RGB => hexRgb(HUE[sym] ?? '#ef9fc2')!;
const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];
/** Dark ink on a light ball, white on a dark one (carbon). */
const letterOn = (c: RGB) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] > 150 ? '#2a2932' : '#ffffff');

/** Seconds for the auto-spin to ease most of the way to stopped (or back up). */
const EASE = 0.3;
/** Seconds for a flick's coasting to die away. */
const COAST = 0.35;
/** Seconds for a new molecule to grow in. */
const GROW = 0.25;
/** How much nearer parts swell and farther ones shrink. */
const PERSP = 0.28;
/** At most this much of the background colour on the farthest parts. */
const FOG = 0.18;
/** A single bond's thickness, in the model's units. */
const BOND = 0.13;
/** A ball's radius, as a share of the atom's covalent radius. */
const BALL = 0.55;
/** Radians a second: the auto-spin, and the fastest a flick can send it. */
const SPIN = 0.5;
const MAX_FLING = 12;

export function MoleculeCanvas({ lewis, geometry, polarity, dipoles, label }: { lewis: Lewis; geometry: Geometry; polarity: Polarity; dipoles: boolean; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const appMotion = useWorkspace((s) => s.settings.motion);
  // The turn, spin speed, coasting and fit outlive re-renders, so new props don't make it jump.
  const rot = useRef<Mat3>(fromYawPitch(0.6, -0.35));
  const speed = useRef(1);
  const fling = useRef<Vec>([0, 0, 0]);
  const shown = useRef<{ key: string; reach: number } | null>(null);

  useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const still = reducedMotion(appMotion);
    if (still) {
      speed.current = 0;
      fling.current = [0, 0, 0];
    }
    const css = getComputedStyle(c);
    const readInk = (cs: CSSStyleDeclaration) => {
      const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
      return { accent: v('--accent', '#6d74cf'), coral: v('--coral', '#e0705a') };
    };
    let ink = readInk(css);
    let W = 0;
    let H = 0;
    let raf = 0;
    let seen = true;
    let last = performance.now();
    let hovered = false;
    let drag: { x: number; y: number } | null = null;
    let pending: Vec = [0, 0, 0];

    // Centre the molecule, and size it to fit.
    const pts = geometry.positions;
    const mid: Vec = [0, 1, 2].map((k) => pts.reduce((t, p) => t + p[k], 0) / pts.length) as Vec;
    const local = pts.map((p) => [p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]] as Vec);
    const balls = lewis.atoms.map((a) => radiusOf(a.el) * BALL);
    const targetReach = Math.max(0.8, ...local.map((p, i) => Math.hypot(...p) + balls[i] * 1.1));

    // A new molecule grows in from where the last one's fit left off; the same one (dipoles toggled, say) just carries on.
    const key = lewis.atoms.map((a) => a.el.symbol).join(',') + '|' + pts.map((p) => p.map((n) => n.toFixed(2)).join(',')).join(';');
    const fresh = shown.current?.key !== key;
    let reach = still || !shown.current ? targetReach : shown.current.reach;
    let grow = fresh && !still ? 0 : 1;
    shown.current = { key, reach };

    // Each bond's tubes: one for a single bond, two or three side by side (in 3D, so they turn with it) for more.
    const tubes = lewis.bonds.flatMap((b) => {
      const offs = b.order === 1 ? [0] : b.order === 2 ? [-0.9, 0.9] : [-1.5, 0, 1.5];
      const side = b.order > 1 ? sideOf(local, lewis.bonds, b.a, b.b) : ([0, 0, 0] as Vec);
      const w = b.order === 1 ? BOND : BOND * 0.62;
      return offs.map((o) => ({ a: b.a, b: b.b, off: [side[0] * o * BOND, side[1] * o * BOND, side[2] * o * BOND] as Vec, w }));
    });
    const atomRgb = lewis.atoms.map((a) => colorOf(a.el.symbol));

    const size = () => {
      const r = c.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = r.width;
      H = r.height;
      c.width = Math.max(1, Math.round(W * dpr));
      c.height = Math.max(1, Math.round(H * dpr));
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      g.clearRect(0, 0, W, H);
      const eased = 1 - (1 - grow) ** 3;
      const s = (Math.min(W, H) / 2 / reach) * 0.83 * (0.85 + 0.15 * eased);
      const m = rot.current;
      const project = (p: Vec) => {
        const [x, y, z] = applyMat(m, p);
        const k = 1 + (z / reach) * PERSP;
        return { x: W / 2 + x * s * k, y: H / 2 - y * s * k, z, k };
      };
      /** 0 at the front, up to FOG at the back: how much the far side sinks into shade (solid, never see-through). */
      const fogAt = (z: number) => FOG * Math.max(0, Math.min(1, (reach - z) / (2 * reach)));
      const tint = (col: RGB, z: number) => mix(col, BLACK, fogAt(z));
      const proj = local.map(project);
      const radii = proj.map((p, i) => Math.max(4, balls[i] * s * p.k));

      type Item = { z: number; paint: () => void };
      const items: Item[] = [];
      /** Per atom: its bond halves' stretch over its own ball, faded in as the bond turns toward the viewer. */
      const overlays: { facing: number; paint: () => void }[][] = lewis.atoms.map(() => []);

      // Each tube in two halves, so a bond running front to back layers right against both balls.
      for (const t of tubes) {
        const A = local[t.a];
        const B = local[t.b];
        const ab: Vec = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
        const L = Math.hypot(...ab) || 1;
        // How much the bond points at the viewer, going from a to b (−1 to 1).
        const toward = applyMat(m, [ab[0] / L, ab[1] / L, ab[2] / L])[2];
        for (const [from, dir] of [
          [t.a, 1],
          [t.b, -1],
        ] as const) {
          // From where the tube leaves the ball's surface to the middle (a hair past it on screen, so the halves meet).
          const off2 = t.off[0] ** 2 + t.off[1] ** 2 + t.off[2] ** 2;
          const inset = Math.sqrt(Math.max(0, balls[from] ** 2 - off2)) * 0.9;
          const along = (d: number): Vec => {
            const f = dir === 1 ? d / L : 1 - d / L;
            return [A[0] + ab[0] * f + t.off[0], A[1] + ab[1] * f + t.off[1], A[2] + ab[2] * f + t.off[2]];
          };
          const startD = inset;
          const endD = L * 0.5;
          if (endD <= startD) continue;
          const P = project(along(startD));
          const Q = project(along(endD));
          const z = (P.z + Q.z) / 2 - 0.01;
          // Soft grey, leaning a little toward its atom's colour, like the Lewis diagram's lines with a hint of the ball.
          const col = tint(mix(atomRgb[from], [176, 174, 186], 0.55), z);
          const paint = () => tube(g, P, Q, Math.max(2, t.w * s * P.k), Math.max(2, t.w * s * Q.k), col, 0.75);
          const own = proj[from];
          const ownR = Math.max(0, radii[from] - 0.75);
          // The part off its own ball layers by depth as usual; the part over it is the ball's to fade (no pop as the bond swings past side-on).
          items.push({
            z,
            paint: () => {
              g.save();
              g.beginPath();
              g.rect(0, 0, W, H);
              g.arc(own.x, own.y, ownR, 0, Math.PI * 2);
              g.clip('evenodd');
              paint();
              g.restore();
            },
          });
          overlays[from].push({ facing: toward * dir, paint });
        }
      }

      lewis.atoms.forEach((a, i) => {
        const p = proj[i];
        const r = radii[i];
        items.push({
          z: p.z,
          paint: () => {
            const f = fogAt(p.z);
            const fill = tint(atomRgb[i], p.z);
            // A solid pastel ball, like a ceramic model-kit piece: lit from the upper left with a soft
            // (not glassy) highlight, rolling into shade toward the lower right, with a quiet darker edge.
            const grad = g.createRadialGradient(p.x - r * 0.38, p.y - r * 0.42, r * 0.04, p.x - r * 0.12, p.y - r * 0.14, r * 1.12);
            grad.addColorStop(0, rgb(mix(fill, WHITE, 0.5)));
            grad.addColorStop(0.18, rgb(mix(fill, WHITE, 0.2)));
            grad.addColorStop(0.55, rgb(fill));
            grad.addColorStop(0.88, rgb(mix(fill, BLACK, 0.2)));
            grad.addColorStop(1, rgb(mix(fill, BLACK, 0.28)));
            g.beginPath();
            g.arc(p.x, p.y, r, 0, Math.PI * 2);
            g.fillStyle = grad;
            g.fill();
            g.lineWidth = 1;
            g.strokeStyle = rgb(mix(fill, BLACK, 0.4), 0.55);
            g.stroke();
            // Its bonds that point toward the viewer, over the ball, fading through side-on.
            const before = g.globalAlpha;
            for (const o of overlays[i]) {
              const k = smoothstep(-0.12, 0.22, o.facing);
              if (k <= 0) continue;
              g.save();
              g.beginPath();
              g.arc(p.x, p.y, r, 0, Math.PI * 2);
              g.clip();
              g.globalAlpha = before * k;
              o.paint();
              g.restore();
            }
            // The letter fades in as the ball gets big enough to hold it, instead of popping.
            const show = Math.max(0, Math.min(1, (r - 8) / 3));
            if (show > 0) {
              // Letters in the Lewis diagram's font, dark on light balls, a little softer at the back.
              g.globalAlpha = before * show * (1 - f);
              g.font = `700 ${Math.round(Math.min(17, r * 0.85))}px ${css.getPropertyValue('--font-math').trim() || css.getPropertyValue('--font-ui').trim() || 'serif'}`;
              g.textAlign = 'center';
              g.textBaseline = 'middle';
              g.fillStyle = letterOn(atomRgb[i]);
              g.fillText(a.el.symbol, p.x, p.y + 1);
              g.globalAlpha = before;
            }
          },
        });
      });

      g.globalAlpha = 0.25 + 0.75 * eased;
      items.sort((x, y) => x.z - y.z).forEach((it) => it.paint());

      if (dipoles) {
        const bondW = BOND * s;
        // Each polar bond: an arrow beside it, pointing at the more electronegative atom, with a + at its tail.
        for (const d of polarity.dipoles) {
          if (d.kind !== 'polar') continue;
          const p = proj[d.from];
          const q = proj[d.to];
          const dx = q.x - p.x;
          const dy = q.y - p.y;
          const len = Math.hypot(dx, dy);
          if (len < 12) continue;
          const ux = dx / len;
          const uy = dy / len;
          const off = bondW * 2.4;
          const x0 = p.x + ux * len * 0.2 - uy * off;
          const y0 = p.y + uy * len * 0.2 + ux * off;
          const x1 = p.x + ux * len * 0.8 - uy * off;
          const y1 = p.y + uy * len * 0.8 + ux * off;
          arrow(g, x0, y0, x1, y1, ink.accent, 2);
          // The crossed tail: the positive end.
          g.beginPath();
          g.moveTo(x0 + ux * 6 - uy * 4, y0 + uy * 6 + ux * 4);
          g.lineTo(x0 + ux * 6 + uy * 4, y0 + uy * 6 - ux * 4);
          g.stroke();
        }
        // The whole molecule's pull, from the middle.
        const [nx, ny] = applyMat(m, polarity.net);
        const nl = Math.hypot(nx, ny);
        if (polarity.polar && nl > 0.02) {
          const k = (Math.min(W, H) * 0.32) / Math.max(nl, 0.5);
          arrow(g, W / 2, H / 2, W / 2 + nx * k * Math.min(1, nl), H / 2 - ny * k * Math.min(1, nl), ink.coral, 4);
        }
      }
      g.globalAlpha = 1;
    };

    const frame = (now: number) => {
      // (The first frame's timestamp can be a hair before the wake-up's.)
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      let m = rot.current;
      if (drag) {
        // Turn by what the pointer did since the last frame, and keep a smoothed speed for the flick.
        m = turnBy(m, pending);
        if (!still && dt > 0) {
          const k = 1 - Math.exp(-dt / 0.05);
          const f = fling.current;
          fling.current = [0, 1, 2].map((i) => f[i] + (pending[i] / dt - f[i]) * k) as Vec;
          const n = Math.hypot(...fling.current);
          if (n > MAX_FLING) fling.current = fling.current.map((v) => (v * MAX_FLING) / n) as Vec;
        }
        pending = [0, 0, 0];
      } else {
        const f = fling.current;
        if (f[0] || f[1] || f[2]) {
          m = turnBy(m, [f[0] * dt, f[1] * dt, f[2] * dt]);
          const k = Math.exp(-dt / COAST);
          fling.current = Math.hypot(...f) * k < 0.02 ? [0, 0, 0] : ([f[0] * k, f[1] * k, f[2] * k] as Vec);
        }
      }
      const target = hovered || drag || still ? 0 : 1;
      speed.current += (target - speed.current) * (1 - Math.exp(-dt / EASE));
      if (Math.abs(target - speed.current) < 0.002) speed.current = target;
      if (speed.current) m = turnBy(m, [0, dt * SPIN * speed.current, 0]);
      rot.current = orthonormalize(m);
      if (grow < 1) grow = Math.min(1, grow + dt / GROW);
      reach += (targetReach - reach) * (1 - Math.exp(-dt / 0.12));
      if (Math.abs(targetReach - reach) < 1e-3) reach = targetReach;
      shown.current = { key, reach };
      draw();
      const f = fling.current;
      const busy = drag || f[0] || f[1] || f[2] || speed.current || grow < 1 || reach !== targetReach;
      raf = busy ? requestAnimationFrame(frame) : 0;
    };
    const wake = () => {
      if (raf || !seen) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const down = (e: PointerEvent) => {
      drag = { x: e.clientX, y: e.clientY };
      pending = [0, 0, 0];
      // Grabbing it catches any coasting.
      fling.current = [0, 0, 0];
      c.setPointerCapture(e.pointerId);
      wake();
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      const t = dragTurn(e.clientX - drag.x, e.clientY - drag.y);
      pending = [pending[0] + t[0], pending[1] + t[1], pending[2] + t[2]];
      drag = { x: e.clientX, y: e.clientY };
    };
    const up = (e: PointerEvent) => {
      if (!drag) return;
      drag = null;
      if (c.hasPointerCapture(e.pointerId)) c.releasePointerCapture(e.pointerId);
      if (still) fling.current = [0, 0, 0];
      wake();
    };
    const enter = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      hovered = true;
      if (!still) wake();
    };
    const leave = () => {
      hovered = false;
      if (!still) wake();
    };
    c.addEventListener('pointerdown', down);
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('pointerenter', enter);
    c.addEventListener('pointerleave', leave);

    size();
    draw();
    if (!still) wake();
    const ro = new ResizeObserver(() => {
      size();
      draw();
    });
    ro.observe(c);
    const mo = new MutationObserver(() => {
      ink = readInk(getComputedStyle(c));
      draw();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    // Rest while nobody can see it.
    const unwatch = watchOnScreen(c, (on) => {
      seen = on;
      if (on) {
        if (!still) wake();
      } else {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    });
    return () => {
      unwatch();
      cancelAnimationFrame(raf);
      c.removeEventListener('pointerdown', down);
      c.removeEventListener('pointermove', move);
      c.removeEventListener('pointerup', up);
      c.removeEventListener('pointercancel', up);
      c.removeEventListener('pointerenter', enter);
      c.removeEventListener('pointerleave', leave);
      ro.disconnect();
      mo.disconnect();
    };
  }, [lewis, geometry, polarity, dipoles, appMotion]);

  return <canvas ref={canvas} className="mol-canvas" role="img" aria-label={label} />;
}

/** 0 below e0, 1 above e1, an S-curve between. */
function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** A tapered, shaded tube from P to Q (lit from the upper left), rounded at P where it leaves its ball, and run `ext` pixels past Q. */
function tube(g: CanvasRenderingContext2D, P: { x: number; y: number }, Q0: { x: number; y: number }, wP: number, wQ: number, col: RGB, ext = 0) {
  const d0 = Math.hypot(Q0.x - P.x, Q0.y - P.y);
  const Q = d0 > 0.5 ? { x: Q0.x + ((Q0.x - P.x) / d0) * ext, y: Q0.y + ((Q0.y - P.y) / d0) * ext } : Q0;
  const dx = Q.x - P.x;
  const dy = Q.y - P.y;
  const d = Math.hypot(dx, dy);
  const w = Math.max(wP, wQ);
  if (d < 0.5) {
    // Pointing straight at the viewer: just its round end.
    const grad = g.createRadialGradient(P.x - w * 0.15, P.y - w * 0.15, 0, P.x, P.y, w / 2);
    grad.addColorStop(0, rgb(mix(col, WHITE, 0.3)));
    grad.addColorStop(1, rgb(mix(col, BLACK, 0.25)));
    g.beginPath();
    g.arc(P.x, P.y, w / 2, 0, Math.PI * 2);
    g.fillStyle = grad;
    g.fill();
    return;
  }
  // The side facing up-left catches the light.
  let nx = -dy / d;
  let ny = dx / d;
  if (nx + ny > 0) {
    nx = -nx;
    ny = -ny;
  }
  const mx = (P.x + Q.x) / 2;
  const my = (P.y + Q.y) / 2;
  const half = (wP + wQ) / 4;
  const grad = g.createLinearGradient(mx + nx * half, my + ny * half, mx - nx * half, my - ny * half);
  // Rounded like the balls: a soft lit band, rolling into shade on the far side.
  grad.addColorStop(0, rgb(mix(col, BLACK, 0.06)));
  grad.addColorStop(0.3, rgb(mix(col, WHITE, 0.3)));
  grad.addColorStop(1, rgb(mix(col, BLACK, 0.3)));
  g.fillStyle = grad;
  g.beginPath();
  g.moveTo(P.x + nx * (wP / 2), P.y + ny * (wP / 2));
  g.lineTo(Q.x + nx * (wQ / 2), Q.y + ny * (wQ / 2));
  g.lineTo(Q.x - nx * (wQ / 2), Q.y - ny * (wQ / 2));
  g.lineTo(P.x - nx * (wP / 2), P.y - ny * (wP / 2));
  g.closePath();
  g.fill();
  g.beginPath();
  g.arc(P.x, P.y, wP / 2, 0, Math.PI * 2);
  g.fill();
}

function arrow(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, w: number) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  const head = 5 + w * 1.5;
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = w;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1 - Math.cos(a) * head * 0.6, y1 - Math.sin(a) * head * 0.6);
  g.stroke();
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x1 - Math.cos(a - 0.45) * head, y1 - Math.sin(a - 0.45) * head);
  g.lineTo(x1 - Math.cos(a + 0.45) * head, y1 - Math.sin(a + 0.45) * head);
  g.closePath();
  g.fill();
}

/** "#abc" or "#aabbcc" as numbers; anything else (a colour the theme wrote another way) is null. */
function hexRgb(hex: string): RGB | null {
  const h = hex.trim().replace(/^#/, '');
  const full = h.length === 3 ? h.replace(/./g, (ch) => ch + ch) : h;
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  const n = parseInt(full, 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}

/** a, moved t of the way toward b. */
function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function rgb(c: RGB, alpha = 1): string {
  const [r, g, b] = c.map((v) => Math.round(Math.max(0, Math.min(255, v))));
  return alpha < 1 ? `rgba(${r}, ${g}, ${b}, ${alpha})` : `rgb(${r}, ${g}, ${b})`;
}
