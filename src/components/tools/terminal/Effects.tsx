import { useEffect, useRef } from 'react';
import { useWorkspace } from '../../../state/store';

/*
 * UJI Core's other animations (UJIFrame, MIT License, © CatfishOfficial):
 * the purge fire that creeps in from the edges and the lively-mode fireworks.
 * Like the matrix rain, each is drawn over the terminal's output until any
 * key or click, and with reduced motion on it's one still frame instead.
 */

/** Any key or click ends the effect, and that key does nothing else. */
function useEndOnInput(onDone: () => void) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const end = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      done.current();
    };
    // A beat before listening, so the Enter that started it doesn't end it.
    const t = setTimeout(() => {
      window.addEventListener('keydown', end, true);
      window.addEventListener('pointerdown', end, true);
    }, 150);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', end, true);
      window.removeEventListener('pointerdown', end, true);
    };
  }, []);
}

type Painter = {
  /** Size changed (and at the start): reset what depends on it. */
  size(W: number, H: number): void;
  /** One frame. */
  frame(g: CanvasRenderingContext2D, W: number, H: number): void;
  /** What reduced motion shows: one finished-looking frame. */
  still(g: CanvasRenderingContext2D, W: number, H: number): void;
};

/** The shared canvas plumbing: DPR, resizing, the frame loop, the label. */
function useEffectCanvas(make: () => Painter, label: string) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const appMotion = useWorkspace((s) => s.settings.motion);
  useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const still = appMotion === 'reduced' || !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const p = make();
    let W = 0;
    let H = 0;
    let raf = 0;
    const drawLabel = () => {
      g.save();
      g.shadowBlur = 0;
      g.globalAlpha = 1;
      g.font = 'bold 12px "JetBrains Mono Variable", ui-monospace, monospace';
      const tw = g.measureText(label).width + 28;
      const tx = (W - tw) / 2;
      const ty = H / 2 - 13;
      g.fillStyle = 'rgba(20,10,4,0.82)';
      g.fillRect(tx, ty, tw, 26);
      g.strokeStyle = '#ffb347';
      g.lineWidth = 1;
      g.strokeRect(tx + 0.5, ty + 0.5, tw - 1, 25);
      g.fillStyle = '#ffd08a';
      g.textAlign = 'center';
      g.fillText(label, W / 2, ty + 17);
      g.restore();
    };
    const size = () => {
      const r = c.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      c.width = W * dpr;
      c.height = H * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      p.size(W, H);
    };
    const paintStill = () => {
      g.clearRect(0, 0, W, H);
      p.still(g, W, H);
      drawLabel();
    };
    size();
    if (still) paintStill();
    else {
      const loop = () => {
        p.frame(g, W, H);
        drawLabel();
        raf = requestAnimationFrame(loop);
      };
      loop();
    }
    const ro = new ResizeObserver(() => {
      size();
      if (still) paintStill();
    });
    ro.observe(c);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [label, appMotion]);
  return canvas;
}

// ─── Fire ──────────────────────────────────────────────────────────

const FS = 13;
const FIRE_CHARS = ['█', '█', '▓', '▓', '▒', '░', '░'];
const FIRE_COLORS = ['#ffdd00', '#ffaa00', '#ff8800', '#ff5500', '#ff2200', '#bb0000', '#660000'];
const MAX = 8;

/** UJI Core's purge fire: a spark runs round the edge, lighting flames that rise inward. */
function firePainter(): Painter {
  type Lane = { h: number[]; t: number[] };
  const mk = (n: number): Lane => ({ h: new Array(n).fill(0), t: new Array(n).fill(0) });
  let bot = mk(0);
  let top = mk(0);
  let lft = mk(0);
  let rgt = mk(0);
  let perim: { lane: Lane; idx: number; x: number; y: number }[] = [];
  let phase: 'lighting' | 'rising' = 'lighting';
  let spark = 0;
  let hCols = 0;
  let vRows = 0;

  const drawChar = (g: CanvasRenderingContext2D, x: number, y: number, depth: number) => {
    const ratio = depth / (MAX - 1);
    const jitter = Math.random() < 0.5 ? (Math.random() < 0.5 ? -1 : 1) : 0;
    const idx = Math.min(FIRE_COLORS.length - 1, Math.max(0, Math.round(ratio * (FIRE_COLORS.length - 1)) + jitter));
    g.fillStyle = FIRE_COLORS[idx];
    g.globalAlpha = Math.max(0.1, 1 - ratio * 0.8);
    g.fillText(FIRE_CHARS[Math.min(FIRE_CHARS.length - 1, idx)], x, y);
  };
  const tick = (lane: Lane) => {
    for (let i = 0; i < lane.h.length; i++) {
      if (phase === 'rising' && Math.random() < 0.05) lane.t[i] = 2 + Math.random() * (MAX - 2);
      lane.h[i] += (lane.t[i] - lane.h[i]) * 0.025 + (Math.random() - 0.48) * 0.5;
      lane.h[i] = Math.max(0, Math.min(MAX, lane.h[i]));
    }
  };
  const flames = (g: CanvasRenderingContext2D, W: number, H: number) => {
    for (let i = 0; i < hCols; i++) {
      for (let d = 0; d < Math.round(bot.h[i]); d++) if (Math.random() > 0.18) drawChar(g, i * FS, H - d * FS, d);
      for (let d = 0; d < Math.round(top.h[i]); d++) if (Math.random() > 0.18) drawChar(g, i * FS, (d + 1) * FS, d);
    }
    for (let i = 0; i < vRows; i++) {
      for (let d = 0; d < Math.round(lft.h[i]); d++) if (Math.random() > 0.18) drawChar(g, d * FS, (i + 1) * FS, d);
      for (let d = 0; d < Math.round(rgt.h[i]); d++) if (Math.random() > 0.18) drawChar(g, W - (d + 1) * FS, (i + 1) * FS, d);
    }
    g.globalAlpha = 1;
  };
  return {
    size(W, H) {
      hCols = Math.floor(W / FS);
      vRows = Math.floor(H / FS);
      bot = mk(hCols);
      top = mk(hCols);
      lft = mk(vRows);
      rgt = mk(vRows);
      perim = [];
      for (let i = 0; i < hCols; i++) perim.push({ lane: bot, idx: i, x: i * FS, y: H - FS });
      for (let i = 0; i < vRows; i++) perim.push({ lane: rgt, idx: i, x: W - FS, y: i * FS });
      for (let i = hCols - 1; i >= 0; i--) perim.push({ lane: top, idx: i, x: i * FS, y: 0 });
      for (let i = vRows - 1; i >= 0; i--) perim.push({ lane: lft, idx: i, x: 0, y: i * FS });
      phase = 'lighting';
      spark = 0;
    },
    frame(g, W, H) {
      g.clearRect(0, 0, W, H);
      g.font = `bold ${FS}px "JetBrains Mono Variable", ui-monospace, monospace`;
      if (phase === 'lighting') {
        spark += perim.length / 40;
        const lit = Math.floor(spark);
        for (let p = 0; p < Math.min(lit, perim.length); p++) {
          const e = perim[p];
          if (e.lane.t[e.idx] === 0) e.lane.t[e.idx] = 2 + Math.random() * (MAX - 2);
        }
        const TRAIL = ['#ffffff', '#ffee44', '#ffaa00', '#ff4400'];
        TRAIL.forEach((color, t) => {
          const e = perim[Math.max(0, Math.min(perim.length - 1, lit - t))];
          if (!e) return;
          g.fillStyle = color;
          g.globalAlpha = 1 - t * 0.22;
          g.fillText(t === 0 ? '✦' : '·', e.x, e.y + FS);
        });
        g.globalAlpha = 1;
        if (spark >= perim.length) phase = 'rising';
      }
      [bot, top, lft, rgt].forEach(tick);
      flames(g, W, H);
    },
    still(g, W, H) {
      g.font = `bold ${FS}px "JetBrains Mono Variable", ui-monospace, monospace`;
      for (const lane of [bot, top, lft, rgt]) for (let i = 0; i < lane.h.length; i++) lane.h[i] = 2 + Math.random() * (MAX - 3);
      flames(g, W, H);
    },
  };
}

// ─── Fireworks ─────────────────────────────────────────────────────

/** UJI Core's lively-mode preview: rockets climb, burst into coloured sparks, and fall. */
function fireworksPainter(): Painter {
  type Rocket = { x: number; y: number; vy: number; targetY: number; hue: number };
  type Spark = { x: number; y: number; vx: number; vy: number; hue: number; life: number };
  let rockets: Rocket[] = [];
  let sparks: Spark[] = [];
  let frames = 0;
  let next = 0;
  const burst = (r: Rocket) => {
    const n = 12 + Math.floor(Math.random() * 8);
    for (let k = 0; k < n; k++) {
      const ang = (Math.PI * 2 * k) / n + Math.random() * 0.3;
      const speed = 1.5 + Math.random() * 2.4;
      sparks.push({ x: r.x, y: r.y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, hue: (r.hue + Math.random() * 40 - 20 + 360) % 360, life: 1 });
    }
  };
  const drawSparks = (g: CanvasRenderingContext2D) => {
    for (const p of sparks) {
      g.globalAlpha = Math.max(0, p.life);
      g.shadowColor = `hsl(${p.hue},100%,82%)`;
      g.fillStyle = `hsl(${p.hue},100%,82%)`;
      g.fillText('*', p.x, p.y);
    }
    g.globalAlpha = 1;
  };
  const prep = (g: CanvasRenderingContext2D) => {
    g.font = 'bold 15px "JetBrains Mono Variable", ui-monospace, monospace';
    g.textAlign = 'center';
    g.shadowBlur = 8;
  };
  return {
    size() {
      rockets = [];
      sparks = [];
    },
    frame(g, W, H) {
      g.clearRect(0, 0, W, H);
      prep(g);
      if (frames >= next) {
        rockets.push({ x: W * (0.15 + Math.random() * 0.7), y: H, vy: -(H / 60 + Math.random() * 3), targetY: H * (0.2 + Math.random() * 0.3), hue: Math.random() * 360 });
        next = frames + 9 + Math.floor(Math.random() * 6);
      }
      rockets = rockets.filter((r) => {
        r.y += r.vy;
        g.shadowColor = `hsl(${r.hue},100%,85%)`;
        g.fillStyle = `hsl(${r.hue},100%,85%)`;
        g.fillText('*', r.x, r.y);
        if (r.y > r.targetY) return true;
        burst(r);
        return false;
      });
      for (const p of sparks) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.08;
        p.life -= 0.035;
      }
      sparks = sparks.filter((p) => p.life > 0);
      drawSparks(g);
      g.shadowBlur = 0;
      g.textAlign = 'left';
      frames++;
    },
    still(g, W, H) {
      prep(g);
      // Three bursts caught mid-air.
      for (let k = 0; k < 3; k++) {
        const r = { x: W * (0.25 + 0.25 * k), y: H * (0.3 + 0.08 * (k % 2)), vy: 0, targetY: 0, hue: (k * 120 + 20) % 360 };
        burst(r);
      }
      for (const p of sparks) {
        p.x += p.vx * 8;
        p.y += p.vy * 8 + 2;
        p.life = 0.85;
      }
      drawSparks(g);
      g.shadowBlur = 0;
      g.textAlign = 'left';
      sparks = [];
    },
  };
}

export function FireEffect({ label, onDone }: { label: string; onDone: () => void }) {
  useEndOnInput(onDone);
  const canvas = useEffectCanvas(firePainter, label);
  return <canvas ref={canvas} className="tty-matrix tty-overlay" aria-label={`Fire around the terminal. ${label}.`} role="img" />;
}

export function FireworksEffect({ label, onDone }: { label: string; onDone: () => void }) {
  useEndOnInput(onDone);
  const canvas = useEffectCanvas(fireworksPainter, label);
  return <canvas ref={canvas} className="tty-matrix tty-overlay" aria-label={`Fireworks. ${label}.`} role="img" />;
}
