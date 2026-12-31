import { useEffect, useRef } from 'react';
import { sheetOf } from './sheet';

/**
 * Blueprint paper's quiet extra: drag across a bare bit of desk and it draws a dimension line, marked
 * with its length in squares. It fades a moment after you let go.
 */
const WHITE = '#eaf3ff';

export default function DragRuler({ paper, still }: { paper: string; still: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    let from: [number, number] | null = null;
    let to: [number, number] = [0, 0];
    let sheet = sheetOf(canvas.clientWidth, canvas.clientHeight);
    let raf = 0;
    let timer = 0;
    const clear = () => g.clearRect(0, 0, canvas.width, canvas.height);
    const size = () => {
      const k = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = canvas.clientWidth * k;
      canvas.height = canvas.clientHeight * k;
      g.setTransform(k, 0, 0, k, 0, 0);
      sheet = sheetOf(canvas.clientWidth, canvas.clientHeight);
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    const say = (n: number) => String(Math.round(n * 10) / 10);
    const label = (text: string, x: number, y: number) => {
      const w = g.measureText(text).width + 10;
      g.fillStyle = paper;
      g.fillRect(x - w / 2, y - 9, w, 18);
      g.fillStyle = WHITE;
      g.fillText(text, x, y + 0.5);
    };
    const draw = (a: [number, number], alpha: number) => {
      clear();
      const spot = (v: [number, number]) => [sheet.x + v[0] * sheet.s + 0.5, sheet.y + v[1] * sheet.s + 0.5];
      const [x, y] = spot(a);
      const [x2, y2] = spot(to);
      const [dx, dy] = [to[0] - a[0], to[1] - a[1]];
      if (!dx && !dy) return;
      g.globalAlpha = alpha * 0.85;
      g.strokeStyle = WHITE;
      g.font = "600 11px 'JetBrains Mono Variable', ui-monospace, monospace";
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 1;
      const d = Math.atan2(y2 - y, x2 - x);
      const [ux, uy] = [Math.cos(d), Math.sin(d)];
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x2, y2);
      // A short line across each end.
      for (const [px, py] of [[x, y], [x2, y2]]) {
        g.moveTo(px - uy * 7, py + ux * 7);
        g.lineTo(px + uy * 7, py - ux * 7);
      }
      g.stroke();
      label(say(Math.hypot(dx, dy)), (x + x2) / 2, (y + y2) / 2);
      g.globalAlpha = 1;
    };
    // Both ends sit on the corners of the squares.
    const at = (e: PointerEvent): [number, number] => {
      const r = canvas.getBoundingClientRect();
      const k = canvas.clientWidth / (r.width || 1);
      return [Math.round(((e.clientX - r.left) * k - sheet.x) / sheet.s), Math.round(((e.clientY - r.top) * k - sheet.y) / sheet.s)];
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || e.pointerType !== 'mouse' || !(e.target as Element | null)?.classList?.contains('board')) return;
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      clear();
      from = at(e);
      to = from;
    };
    const move = (e: PointerEvent) => {
      if (!from) return;
      to = at(e);
      draw(from, 1);
    };
    const up = () => {
      if (!from) return;
      const a = from;
      from = null;
      timer = window.setTimeout(() => {
        if (still) return clear();
        const start = performance.now();
        const fade = (now: number) => {
          const k = 1 - (now - start) / 500;
          if (k <= 0) return clear();
          draw(a, k);
          raf = requestAnimationFrame(fade);
        };
        raf = requestAnimationFrame(fade);
      }, 1800);
    };
    window.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move, { passive: true });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      ro.disconnect();
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [paper, still]);
  return <canvas ref={ref} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />;
}
