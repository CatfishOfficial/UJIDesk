import { useEffect, useRef } from 'react';
import { useWorkspace } from '../../../state/store';

/*
 * UJI Core's matrix rain (UJIFrame, MIT License, © CatfishOfficial): the same
 * characters, 13px columns, fading trail and boxed label, drawn over the
 * terminal's output until any key or click. With reduced motion on (the app's
 * setting or the system's), it's one still frame instead of falling rain.
 */

interface Palette {
  lead: string;
  trail: string;
  glow: string;
  bg: string;
}

/** UJI Core's palettes, plus one in UJI's periwinkle for the default look. */
const PALETTE: Record<string, Palette> = {
  uji: { lead: '#e2e4ff', trail: '#6d74cf', glow: '#8f95ea', bg: 'rgba(8,8,22,0.82)' },
  green: { lead: '#c8ffc8', trail: '#00bb00', glow: '#00ff41', bg: 'rgba(0,12,0,0.82)' },
  amber: { lead: '#ffe9b3', trail: '#cc8b00', glow: '#ffb300', bg: 'rgba(18,12,0,0.82)' },
  blue: { lead: '#cfe8ff', trail: '#2f7fd1', glow: '#64b5f6', bg: 'rgba(0,10,22,0.82)' },
  purple: { lead: '#eccdf2', trail: '#8e3f9e', glow: '#ba68c8', bg: 'rgba(16,0,20,0.82)' },
};

const CHARS = 'アイウエオカキクケコサシスセソタチツテトナニヌネノ0123456789ABCDEF><|/';
const FS = 13;
const pick = () => CHARS[Math.floor(Math.random() * CHARS.length)];

function paletteFor(color: string): Palette {
  if (PALETTE[color]) return PALETTE[color];
  // A custom hex from sudoconfig: that colour for the trail and glow.
  if (/^#[0-9a-f]{6}$/i.test(color)) return { lead: '#ffffff', trail: color, glow: color, bg: 'rgba(0,0,0,0.82)' };
  return PALETTE.uji;
}

/** `rainbow` is UJI Core's glitter: the same rain, every column a moving hue. */
export function MatrixRain({ color, label, onDone, rainbow = false }: { color: string; label: string; onDone: () => void; rainbow?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const appMotion = useWorkspace((s) => s.settings.motion);
  const done = useRef(onDone);
  done.current = onDone;

  // Any key or click ends it, and that key does nothing else.
  useEffect(() => {
    const end = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      done.current();
    };
    // A beat before listening, so the Enter that ran "matrix" doesn't end it straight away.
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

  useEffect(() => {
    const c = canvas.current;
    const g = c?.getContext('2d');
    if (!c || !g) return;
    const theme = paletteFor(color);
    const still = appMotion === 'reduced' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let hue = 0;
    let drops: number[] = [];
    let W = 0;
    let H = 0;

    const size = () => {
      const r = c.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.max(1, Math.round(r.width));
      H = Math.max(1, Math.round(r.height));
      c.width = W * dpr;
      c.height = H * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      const cols = Math.floor(W / FS);
      drops = Array.from({ length: cols }, (_, i) => drops[i] ?? Math.random() * -(H / FS));
    };

    const drawLabel = () => {
      g.font = 'bold 12px "JetBrains Mono Variable", ui-monospace, monospace';
      const tw = g.measureText(label).width + 28;
      const tx = (W - tw) / 2;
      const ty = H / 2 - 13;
      const glow = rainbow ? `hsl(${hue},100%,60%)` : theme.glow;
      g.fillStyle = theme.bg;
      g.fillRect(tx, ty, tw, 26);
      g.strokeStyle = glow;
      g.lineWidth = 1;
      g.strokeRect(tx + 0.5, ty + 0.5, tw - 1, 25);
      g.fillStyle = glow;
      g.textAlign = 'center';
      g.fillText(label, W / 2, ty + 17);
      g.textAlign = 'left';
    };

    const step = () => {
      g.fillStyle = 'rgba(0,0,0,0.055)';
      g.fillRect(0, 0, W, H);
      g.font = `${FS}px "JetBrains Mono Variable", ui-monospace, monospace`;
      if (rainbow) hue = (hue + 3) % 360;
      drops.forEach((y, i) => {
        g.fillStyle = rainbow ? `hsl(${(hue + i * 14) % 360},100%,72%)` : theme.lead;
        g.fillText(pick(), i * FS, y * FS);
        g.fillStyle = rainbow ? `hsl(${(hue + i * 14 + 30) % 360},100%,45%)` : theme.trail;
        if (y > 1) g.fillText(pick(), i * FS, (y - 1) * FS);
        if (y * FS > H && Math.random() > 0.97) drops[i] = 0;
        drops[i] += 0.55;
      });
    };

    /** One frame of rain already falling, then the label (reduced motion). */
    const paintStill = () => {
      drops = drops.map(() => Math.random() * (H / FS));
      for (let i = 0; i < 40; i++) step();
      drawLabel();
    };

    size();
    if (still) paintStill();
    else {
      const frame = () => {
        step();
        drawLabel();
        raf = requestAnimationFrame(frame);
      };
      frame();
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
  }, [color, label, appMotion, rainbow]);

  return <canvas ref={canvas} className="tty-matrix" aria-label={`${rainbow ? 'Rainbow matrix rain' : 'Matrix rain'}. ${label}.`} role="img" />;
}
