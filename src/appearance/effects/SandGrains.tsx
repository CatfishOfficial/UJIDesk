import { useEffect, useRef } from 'react';

interface Grain { x: number; y: number; vx: number; vy: number; life: number; full: number; size: number; color: string }

/**
 * Raked sand's cursor: grains kicked up by the mouse, carried a little way by the wind, and gone. The
 * raked lines underneath are never touched. Runs only while there are grains in the air.
 */
export default function SandGrains({ colors }: { colors: string[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = colors.join();
  useEffect(() => {
    const canvas = ref.current;
    const g = canvas?.getContext('2d');
    if (!canvas || !g) return;
    const paints = key.split(',');
    let grains: Grain[] = [];
    let raf = 0;
    let last = 0;
    let was: { x: number; y: number } | null = null;
    const size = () => {
      canvas.width = canvas.clientWidth;
      canvas.height = canvas.clientHeight;
    };
    size();
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      g.clearRect(0, 0, canvas.width, canvas.height);
      grains = grains.filter((q) => (q.life -= dt) > 0);
      for (const q of grains) {
        const drag = Math.exp(-2.6 * dt);
        q.vx = q.vx * drag + 16 * dt;
        q.vy = q.vy * drag + 5 * dt;
        q.x += q.vx * dt;
        q.y += q.vy * dt;
        const k = q.life / q.full;
        g.globalAlpha = Math.min(1, k * 1.8) * 0.85;
        g.fillStyle = q.color;
        g.fillRect(q.x, q.y, q.size, q.size);
      }
      g.globalAlpha = 1;
      raf = grains.length ? requestAnimationFrame(tick) : 0;
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      if ((e.target as Element | null)?.closest?.('.win, .bare, .backpack-panel')) { was = null; return; }
      const r = canvas.getBoundingClientRect();
      const [x, y] = [e.clientX - r.left, e.clientY - r.top];
      if (was) {
        const [dx, dy] = [x - was.x, y - was.y];
        const far = Math.hypot(dx, dy);
        const n = Math.min(26, Math.round(far / 3));
        for (let i = 0; i < n && grains.length < 700; i++) {
          const k = Math.random();
          const a = Math.random() * Math.PI * 2;
          const out = Math.random() ** 2 * 60;
          const life = 0.7 + Math.random() * 1.3;
          grains.push({ x: was.x + dx * k + Math.cos(a) * 9 * Math.random(), y: was.y + dy * k + Math.sin(a) * 9 * Math.random(), vx: dx * (1.5 + Math.random() * 3) + Math.cos(a) * out, vy: dy * (1.5 + Math.random() * 3) + Math.sin(a) * out, life, full: life, size: 1 + Math.random() * 1.6, color: paints[Math.floor(Math.random() * paints.length)] });
        }
        if (n && !raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
      }
      was = { x, y };
    };
    window.addEventListener('pointermove', move, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', move);
    };
  }, [key]);
  return <canvas ref={ref} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />;
}
