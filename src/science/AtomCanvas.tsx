import { useEffect, useRef } from 'react';
import { useWorkspace } from '../state/store';
import { reducedMotion } from '../state/motion';
import { watchOnScreen } from '../components/ui/onScreen';
import { ionFacts } from './bohr';

/**
 * A Bohr model of one atom: the nucleus (protons and neutrons) in the middle
 * and each shell's electrons circling it, inner shells faster. The outermost
 * shell is picked out, since that's where the chemistry happens. With reduced
 * motion (or paused) it holds still. Pointing at it slows it smoothly to a
 * stop, so it's easy to count the electrons; moving away starts it again.
 */

/** Seconds for the spin to ease most of the way to stopped (or back up to speed). */
const EASE = 0.3;

interface Colors {
  ink: string;
  ink3: string;
  line: string;
  proton: string;
  neutron: string;
  electron: string;
  outer: string;
  bg: string;
  font: string;
}

function readColors(el: Element): Colors {
  const cs = getComputedStyle(el);
  const v = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    ink: v('--ink', '#24232b'),
    ink3: v('--ink-3', '#8a8893'),
    line: v('--line-strong', '#cfcbc1'),
    proton: v('--coral', '#e0705a'),
    neutron: v('--ink-4', '#b4b2bb'),
    electron: v('--ink-2', '#57555f'),
    outer: v('--accent', '#6d74cf'),
    bg: v('--surface', '#ffffff'),
    font: v('--font-ui', 'system-ui, sans-serif'),
  };
}

/** `charge` draws an ion: a cation's outer electrons gone, an anion's extra ones added to its outer shell. */
export function AtomCanvas({ z, charge = 0, paused = false, compact = false, className = '' }: { z: number; charge?: number; paused?: boolean; compact?: boolean; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const appMotion = useWorkspace((s) => s.settings.motion);
  const facts = ionFacts(z, charge) ?? ionFacts(z, 0);
  // The angle each shell has turned through, kept across re-renders so pausing doesn't jump.
  const turned = useRef<number[]>([]);
  // How fast it's spinning (1 = full speed, 0 = stopped), and whether the pointer is on it.
  const speed = useRef(1);
  const hovered = useRef(false);

  useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    if (!c || !g || !facts) return;
    const still = paused || reducedMotion(appMotion);
    let colors = readColors(c);
    let W = 0;
    let H = 0;
    let raf = 0;
    let seen = true;
    let last = performance.now();
    const shells = facts.shells;
    turned.current = shells.map((_, k) => turned.current[k] ?? k * 0.7);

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
      const cx = W / 2;
      const cy = H / 2;
      const R = Math.max(10, Math.min(W, H) / 2 - (compact ? 4 : 10));
      const n = shells.length;
      const core = Math.max(compact ? 7 : 14, Math.min(R * 0.24, (compact ? 10 : 22) + Math.cbrt(facts.protons + facts.neutrons) * (compact ? 0.6 : 1.6)));
      const gap = n ? (R - core) / n : 0;
      // Shells.
      g.lineWidth = 1;
      g.strokeStyle = colors.line;
      for (let k = 0; k < n; k++) {
        g.beginPath();
        g.arc(cx, cy, core + gap * (k + 0.75), 0, Math.PI * 2);
        g.stroke();
      }
      // The nucleus: a little cluster of protons and neutrons, with the counts on top.
      const balls = Math.min(facts.protons + facts.neutrons, compact ? 12 : 40);
      const pFrac = facts.protons / (facts.protons + facts.neutrons || 1);
      const br = Math.max(2, core / (compact ? 2.6 : Math.sqrt(balls) * 0.95 + 0.6));
      for (let i = 0; i < balls; i++) {
        // A sunflower spiral packs them into a disc.
        const rr = (core - br) * Math.sqrt((i + 0.5) / balls);
        const a = i * 2.39996;
        g.beginPath();
        g.arc(cx + rr * Math.cos(a), cy + rr * Math.sin(a), br, 0, Math.PI * 2);
        g.fillStyle = (i * pFrac) % 1 < pFrac ? colors.proton : colors.neutron;
        g.fill();
        g.lineWidth = 1;
        g.strokeStyle = colors.bg;
        g.stroke();
      }
      if (!compact) {
        g.font = `700 ${Math.max(11, Math.min(15, core * 0.5))}px ${colors.font}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineWidth = 3;
        g.strokeStyle = colors.bg;
        const label = facts.label;
        g.strokeText(label, cx, cy);
        g.fillStyle = colors.ink;
        g.fillText(label, cx, cy);
      }
      // Electrons.
      for (let k = 0; k < n; k++) {
        const count = shells[k];
        const r = core + gap * (k + 0.75);
        const outer = k === n - 1;
        const er = compact ? (count > 18 ? 1.4 : 2) : Math.max(2.2, Math.min(5, (2 * Math.PI * r) / Math.max(count, 1) / 3.2));
        for (let j = 0; j < count; j++) {
          const a = turned.current[k] + (j / count) * Math.PI * 2;
          g.beginPath();
          g.arc(cx + r * Math.cos(a), cy + r * Math.sin(a), er, 0, Math.PI * 2);
          g.fillStyle = outer ? colors.outer : colors.electron;
          g.fill();
        }
      }
    };

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      // Ease toward stopped while pointed at, and back up to speed after.
      const target = hovered.current ? 0 : 1;
      speed.current += (target - speed.current) * (1 - Math.exp(-dt / EASE));
      if (Math.abs(target - speed.current) < 0.002) speed.current = target;
      // Inner shells go round faster, like the real (much faster) thing.
      turned.current = turned.current.map((a, k) => a + dt * speed.current * (1.1 / (k + 1) ** 0.9));
      draw();
      // Fully stopped: rest until the pointer leaves.
      raf = speed.current === 0 ? 0 : requestAnimationFrame(frame);
    };
    const wake = () => {
      if (still || raf || !seen) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    // Mouse and pen only: a finger has no hover, and a tap shouldn't stop it.
    const enter = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      hovered.current = true;
      wake();
    };
    const leave = () => {
      hovered.current = false;
      wake();
    };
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
    // Theme changes repaint in the new colours.
    const mo = new MutationObserver(() => {
      colors = readColors(c);
      draw();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    // Rest while nobody can see it.
    const unwatch = watchOnScreen(c, (on) => {
      seen = on;
      if (on && speed.current > 0) wake();
      else if (!on) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    });
    return () => {
      unwatch();
      cancelAnimationFrame(raf);
      c.removeEventListener('pointerenter', enter);
      c.removeEventListener('pointerleave', leave);
      ro.disconnect();
      mo.disconnect();
    };
  }, [z, charge, paused, appMotion, compact]);

  if (!facts) return null;
  return <canvas ref={canvas} className={`atom-canvas ${className}`} role="img" aria-label={`Bohr model of ${facts.charge ? `the ${facts.label} ion` : facts.el.name}: ${facts.protons} protons and ${facts.neutrons} neutrons in the nucleus, electrons in shells of ${facts.shells.join(', ')}`} />;
}
