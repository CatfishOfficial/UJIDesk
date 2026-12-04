import { useEffect, useRef } from 'react';
import { useWorkspace } from '../../state/store';
import { reducedMotion } from '../../state/motion';
import type { Lewis } from '../chem/lewis';
import type { Polarity } from '../chem/polarity';
import { radiusOf, type Geometry, type Vec } from '../chem/vsepr';

/**
 * A ball-and-stick model drawn on a canvas: drag to turn it, and it turns
 * slowly on its own (slowing to a stop under the pointer, like the atom
 * model). With dipoles on, each polar bond gets an arrow toward its more
 * electronegative atom, and the molecule's overall pull a bigger one.
 * Reduced motion holds it still; dragging still turns it.
 */

/** Ball colours, the usual model-kit ones (CPK). */
const CPK: Record<string, string> = {
  H: '#f4f4f4', C: '#4a4a52', N: '#3f6ee8', O: '#e2463c', F: '#7cd36b', Cl: '#3fbf55', Br: '#a33a2a', I: '#8a3fb5',
  S: '#e8c53a', P: '#f08a2c', B: '#f2a58c', Si: '#d0b08a', Xe: '#4fb6c9', Kr: '#5bc0d6', Se: '#e0a030', As: '#b07ad6', Na: '#a463e0', K: '#8a4fd0',
};
const colorOf = (sym: string) => CPK[sym] ?? '#e07ab6';
const LIGHT = new Set(['H', 'F', 'Cl', 'S', 'B', 'Si', 'Se']);
const EASE = 0.3;

export function MoleculeCanvas({ lewis, geometry, polarity, dipoles, label }: { lewis: Lewis; geometry: Geometry; polarity: Polarity; dipoles: boolean; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const appMotion = useWorkspace((s) => s.settings.motion);
  // The turn and the spin speed outlive re-renders, so new props don't make it jump.
  const turn = useRef({ yaw: 0.6, pitch: -0.35 });
  const speed = useRef(1);

  useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const still = reducedMotion(appMotion);
    const css = getComputedStyle(c);
    const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
    let ink = { bond: v('--ink-3', '#8a8893'), accent: v('--accent', '#6d74cf'), coral: v('--coral', '#e0705a'), text: v('--ink', '#24232b'), bg: v('--surface', '#fff') };
    let W = 0;
    let H = 0;
    let raf = 0;
    let last = performance.now();
    let hovered = false;
    let drag: { x: number; y: number } | null = null;

    // Centre the molecule, and size it to fit.
    const pts = geometry.positions;
    const mid: Vec = [0, 1, 2].map((k) => pts.reduce((t, p) => t + p[k], 0) / pts.length) as Vec;
    const local = pts.map((p) => [p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]] as Vec);
    const reach = Math.max(0.8, ...local.map((p, i) => Math.hypot(...p) + radiusOf(lewis.atoms[i].el) * 0.6));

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
      const s = (Math.min(W, H) / 2 / reach) * 0.86;
      const { yaw, pitch } = turn.current;
      const cy = Math.cos(yaw);
      const sy = Math.sin(yaw);
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);
      const view = (p: Vec): Vec => {
        const x = p[0] * cy + p[2] * sy;
        const z0 = -p[0] * sy + p[2] * cy;
        const y = p[1] * cp - z0 * sp;
        const z = p[1] * sp + z0 * cp;
        return [x, y, z];
      };
      const proj = local.map((p) => {
        const [x, y, z] = view(p);
        const k = 1 + (z / reach) * 0.12;
        return { x: W / 2 + x * s * k, y: H / 2 - y * s * k, z, k };
      });
      type Item = { z: number; paint: () => void };
      const items: Item[] = [];
      const bondW = Math.max(3, s * 0.13);
      lewis.bonds.forEach((b) => {
        const p = proj[b.a];
        const q = proj[b.b];
        items.push({
          z: (p.z + q.z) / 2 - 0.01,
          paint: () => {
            const dx = q.x - p.x;
            const dy = q.y - p.y;
            const d = Math.hypot(dx, dy) || 1;
            const nx = -dy / d;
            const ny = dx / d;
            const offs = b.order === 1 ? [0] : b.order === 2 ? [-0.9, 0.9] : [-1.5, 0, 1.5];
            g.strokeStyle = ink.bond;
            g.lineCap = 'round';
            g.lineWidth = b.order === 1 ? bondW : bondW * 0.62;
            for (const o of offs) {
              g.beginPath();
              g.moveTo(p.x + nx * o * bondW, p.y + ny * o * bondW);
              g.lineTo(q.x + nx * o * bondW, q.y + ny * o * bondW);
              g.stroke();
            }
          },
        });
      });
      lewis.atoms.forEach((a, i) => {
        const p = proj[i];
        const r = Math.max(5, radiusOf(a.el) * s * 0.55 * p.k);
        items.push({
          z: p.z,
          paint: () => {
            const col = colorOf(a.el.symbol);
            const grad = g.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.1, p.x, p.y, r);
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(0.25, col);
            grad.addColorStop(1, shade(col, -0.35));
            g.beginPath();
            g.arc(p.x, p.y, r, 0, Math.PI * 2);
            g.fillStyle = grad;
            g.fill();
            g.lineWidth = 1;
            g.strokeStyle = 'rgba(0,0,0,0.25)';
            g.stroke();
            if (r >= 9) {
              g.font = `700 ${Math.round(Math.min(16, r * 0.8))}px ${css.getPropertyValue('--font-ui') || 'system-ui'}`;
              g.textAlign = 'center';
              g.textBaseline = 'middle';
              g.fillStyle = LIGHT.has(a.el.symbol) ? '#222' : '#fff';
              g.fillText(a.el.symbol, p.x, p.y + 0.5);
            }
          },
        });
      });
      items.sort((x, y) => x.z - y.z).forEach((it) => it.paint());

      if (dipoles) {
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
        const [nx, ny] = view(polarity.net);
        const nl = Math.hypot(nx, ny);
        if (polarity.polar && nl > 0.02) {
          const k = (Math.min(W, H) * 0.32) / Math.max(nl, 0.5);
          arrow(g, W / 2, H / 2, W / 2 + nx * k * Math.min(1, nl), H / 2 - ny * k * Math.min(1, nl), ink.coral, 4);
        }
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const target = hovered || drag ? 0 : 1;
      speed.current += (target - speed.current) * (1 - Math.exp(-dt / EASE));
      if (Math.abs(target - speed.current) < 0.002) speed.current = target;
      turn.current.yaw += dt * 0.5 * speed.current;
      draw();
      raf = speed.current === 0 && !drag ? 0 : requestAnimationFrame(frame);
    };
    const wake = () => {
      if (still || raf) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const down = (e: PointerEvent) => {
      drag = { x: e.clientX, y: e.clientY };
      c.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      turn.current.yaw += (e.clientX - drag.x) * 0.012;
      turn.current.pitch = Math.max(-1.45, Math.min(1.45, turn.current.pitch + (e.clientY - drag.y) * 0.012));
      drag = { x: e.clientX, y: e.clientY };
      draw();
    };
    const up = (e: PointerEvent) => {
      drag = null;
      if (c.hasPointerCapture(e.pointerId)) c.releasePointerCapture(e.pointerId);
      wake();
    };
    const enter = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      hovered = true;
      wake();
    };
    const leave = () => {
      hovered = false;
      wake();
    };
    c.addEventListener('pointerdown', down);
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('pointerenter', enter);
    c.addEventListener('pointerleave', leave);

    size();
    draw();
    if (!still && speed.current > 0) raf = requestAnimationFrame(frame);
    const ro = new ResizeObserver(() => {
      size();
      draw();
    });
    ro.observe(c);
    const mo = new MutationObserver(() => {
      const cs = getComputedStyle(c);
      const vv = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
      ink = { bond: vv('--ink-3', '#8a8893'), accent: vv('--accent', '#6d74cf'), coral: vv('--coral', '#e0705a'), text: vv('--ink', '#24232b'), bg: vv('--surface', '#fff') };
      draw();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => {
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

/** A hex colour lighter (+) or darker (−). */
function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number) => Math.round(Math.max(0, Math.min(255, k < 0 ? c * (1 + k) : c + (255 - c) * k)));
  return `rgb(${f(n >> 16)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
}
