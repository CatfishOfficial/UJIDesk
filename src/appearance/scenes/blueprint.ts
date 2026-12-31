import { alpha, layer, mix, type Scene } from './kit';
import { fbm, noiseOf } from './paint';
import { sheetOf } from '../effects/sheet';

/* ─── Blueprint: blue paper, white lines, the sheet's frame and title block. The mouse tugs at the lines as it goes by. ─── */

/** How far round the mouse the lines are caught, and how far they can be pulled, in screen pixels. */
const REACH = 70;
const PULL = 9;

export const drafting: Scene = {
  unit: 1,
  fps: 60,
  still: 0,
  setup(w, h, c, rand) {
    const n = noiseOf(rand);
    const white = '#eaf3ff';
    // The paper: blue that took a little unevenly.
    const [sw, sh] = [Math.ceil(w / 3), Math.ceil(h / 3)];
    const img = new ImageData(sw, sh);
    const [lo, hi] = c.dark ? [mix('#041635', c.board, 0.5), mix('#2a5fa8', c.board, 0.3)] : [mix('#1d4c93', c.board, 0.6), mix('#5f94dc', c.board, 0.6)];
    const [a, b] = [lo, hi].map((x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)));
    for (let y = 0; y < sh; y++)
      for (let x = 0; x < sw; x++) {
        const far = Math.hypot(x / sw - 0.5, (y / sh - 0.45) * 0.8);
        const k = Math.max(0, Math.min(1, 0.72 - far * 0.85 + (fbm(n, x * 0.012, y * 0.012, 4) - 0.5) * 0.42 + (n(x * 0.9, y * 0.9) - 0.5) * 0.05));
        const o = (y * sw + x) * 4;
        for (let i = 0; i < 3; i++) img.data[o + i] = a[i] + (b[i] - a[i]) * k;
        img.data[o + 3] = 255;
      }
    const [small, sg] = layer(sw, sh);
    sg.putImageData(img, 0, 0);
    const [plain, pg] = layer(w, h);
    pg.imageSmoothingQuality = 'high';
    pg.drawImage(small, 0, 0, sw * 3, sh * 3);

    const { s, x: left, y: top, cols, rows } = sheetOf(w, h);
    const [right, foot] = [left + cols * s, top + rows * s];
    // The title block takes ten squares by five in the corner, and no grid runs through it.
    const titled = w >= 760 && rows >= 20;
    const [bx, by] = [right - s * 10, foot - s * 5];
    const thin = 0.1, heavy = 0.23;

    const [paper, g] = layer(w, h);
    g.drawImage(plain, 0, 0);
    /** Everything inside the frame except the title block: where the grid is. */
    const grid = (q: CanvasRenderingContext2D) => {
      q.beginPath();
      q.rect(left + 1, top + 1, right - left - 1, foot - top - 1);
      if (titled) q.rect(bx, by, right - bx, foot - by);
      q.clip('evenodd');
    };
    g.save();
    grid(g);
    for (let i = 1; i < cols; i++) { g.fillStyle = alpha(white, i % 5 ? thin : heavy); g.fillRect(left + i * s, top, 1, foot - top); }
    for (let i = 1; i < rows; i++) { g.fillStyle = alpha(white, i % 5 ? thin : heavy); g.fillRect(left, top + i * s, right - left, 1); }
    g.restore();

    // The frame, with its zones marked along the edge: one every ten squares.
    g.strokeStyle = g.fillStyle = alpha(white, 0.5);
    g.lineWidth = 1;
    g.strokeRect(left + 0.5, top + 0.5, right - left, foot - top);
    g.font = "600 9px 'JetBrains Mono Variable', ui-monospace, monospace";
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < cols; i += 10) for (const y of [top - 9, foot + 10]) {
      if (i) g.fillRect(left + i * s, y < top ? top - 6 : foot + 1, 1, 6);
      if (cols - i >= 5) g.fillText(String(i / 10 + 1), left + (i + Math.min(10, cols - i) / 2) * s, y);
    }
    for (let i = 0; i < rows; i += 10) for (const x of [left - 9, right + 10]) {
      if (i) g.fillRect(x < left ? left - 6 : right + 1, top + i * s, 6, 1);
      if (rows - i >= 5) g.fillText('ABCDEFGHJK'[i / 10] ?? '', x, top + (i + Math.min(10, rows - i) / 2) * s);
    }
    if (titled) {
      g.fillStyle = alpha(white, 0.42);
      g.fillRect(bx, by, right - bx, 1);
      g.fillRect(bx, by, 1, foot - by);
      for (const k of [3, 4]) g.fillRect(bx, by + s * k, right - bx, 1);
      g.fillRect(bx + s * 6, by + s * 3, 1, s * 2);
      g.textAlign = 'left';
      g.fillStyle = alpha(white, 0.62);
      g.font = "600 18px 'JetBrains Mono Variable', ui-monospace, monospace";
      g.fillText('UJI DESK', bx + 12, by + s * 1.5 + 1);
      g.font = "500 10px 'JetBrains Mono Variable', ui-monospace, monospace";
      g.fillStyle = alpha(white, 0.48);
      for (const [text, u, v] of [['PLAN VIEW', 0, 3], ['SCALE 1:1', 6, 3], ['UNITS: SQUARES', 0, 4], ['SHEET 1', 6, 4]] as const) g.fillText(text, bx + 12 + u * s, by + (v + 0.5) * s + 1);
    }

    const at = { x: 0, y: 0, k: 0 };
    // How far the lines are pulled right now, and how fast they're moving: a loose spring.
    const pull = { x: 0, y: 0, vx: 0, vy: 0 };
    let was: { x: number; y: number } | null = null;
    let drawn = '';
    /** Lines near the mouse are all pulled the same way, most right under it and not at all at the edge. */
    const bent = (o: CanvasRenderingContext2D, across: boolean, many: number, from: number, weight: (i: number) => boolean) => {
      const [mx, my] = across ? [at.y, at.x] : [at.x, at.y];
      const [px, py] = across ? [pull.y, pull.x] : [pull.x, pull.y];
      o.beginPath();
      for (let i = Math.max(1, Math.ceil((mx - REACH - from) / s)); i < many && from + i * s < mx + REACH; i++) {
        if (!weight(i)) continue;
        const p = from + i * s + 0.5;
        const half = Math.sqrt(Math.max(0, REACH * REACH - (p - mx) ** 2));
        for (let j = 0; j <= 40; j++) {
          const q = my - half + (half * j) / 20;
          const u = Math.hypot(p - mx, q - my) / REACH;
          const f = Math.max(0, 1 - u * u) ** 2;
          const [x, y] = [p + px * f, q + py * f];
          if (across) { if (j) o.lineTo(y, x); else o.moveTo(y, x); } else if (j) o.lineTo(x, y); else o.moveTo(x, y);
        }
      }
      o.stroke();
    };
    return (o, _t, m) => {
      // Flat while something is being measured, so the ruler sits on the lines.
      const over = m.x > -99 && m.y > -99 && !m.held;
      if (over && at.k < 0.02) { at.x = m.x; at.y = m.y; }
      if (over) { at.x += (m.x - at.x) * 0.4; at.y += (m.y - at.y) * 0.4; }
      at.k += ((over ? 1 : 0) - at.k) * 0.09;
      if (over && was) { pull.vx += (m.x - was.x) * 0.1; pull.vy += (m.y - was.y) * 0.1; }
      was = over ? { x: m.x, y: m.y } : null;
      pull.vx = (pull.vx - pull.x * 0.11) * 0.83;
      pull.vy = (pull.vy - pull.y * 0.11) * 0.83;
      pull.x += pull.vx;
      pull.y += pull.vy;
      const far = Math.hypot(pull.x, pull.y);
      if (far > PULL) { pull.x *= PULL / far; pull.y *= PULL / far; }
      const now = at.k < 0.02 ? 'off' : `${at.x.toFixed(1)} ${at.y.toFixed(1)} ${at.k.toFixed(2)} ${pull.x.toFixed(1)} ${pull.y.toFixed(1)}`;
      // Nothing moved: the picture that's there is right.
      if (now === drawn) return;
      drawn = now;
      o.drawImage(paper, 0, 0);
      if (now === 'off') return;
      o.save();
      grid(o);
      o.beginPath();
      o.arc(at.x, at.y, REACH, 0, 7);
      o.clip();
      o.drawImage(plain, 0, 0);
      const light = (edge: number, mid: number) => {
        const l = o.createRadialGradient(at.x, at.y, 0, at.x, at.y, REACH);
        l.addColorStop(0, alpha(white, edge + (mid - edge) * at.k));
        l.addColorStop(1, alpha(white, edge));
        return l;
      };
      // A hair over 1: at exactly 1 the browser draws each short piece on its own, and they show as specks where they meet.
      o.lineWidth = 1.05;
      for (const [five, edge, mid] of [[false, thin, 0.24], [true, heavy, 0.44]] as const) {
        o.strokeStyle = light(edge, mid);
        bent(o, false, cols, left, (i) => (i % 5 === 0) === five);
        bent(o, true, rows, top, (i) => (i % 5 === 0) === five);
      }
      o.restore();
    };
  },
};
