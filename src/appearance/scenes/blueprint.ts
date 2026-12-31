import { alpha, layer, mix, type Scene } from './kit';
import { fbm, noiseOf } from './paint';
import { SQUARE } from '../effects/square';

/* ─── Blueprint: blue paper, white lines, the sheet's frame and title block. The lines glow a little under the mouse. ─── */

export const drafting: Scene = {
  unit: 1,
  fps: 30,
  still: 0,
  setup(w, h, c, rand) {
    const n = noiseOf(rand);
    const white = '#eaf3ff';
    // The paper: blue that took unevenly, paler along the folds.
    const [sw, sh] = [Math.ceil(w / 3), Math.ceil(h / 3)];
    const img = new ImageData(sw, sh);
    const [lo, hi] = c.dark ? [mix('#041635', c.board, 0.5), mix('#2a5fa8', c.board, 0.3)] : [mix('#1d4c93', c.board, 0.6), mix('#5f94dc', c.board, 0.6)];
    const [a, b] = [lo, hi].map((x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)));
    const folds = [w / 3, (w * 2) / 3];
    for (let y = 0; y < sh; y++)
      for (let x = 0; x < sw; x++) {
        const far = Math.hypot(x / sw - 0.5, (y / sh - 0.45) * 0.8);
        let k = 0.72 - far * 0.85 + (fbm(n, x * 0.012, y * 0.012, 4) - 0.5) * 0.42 + (n(x * 0.9, y * 0.9) - 0.5) * 0.05;
        for (const f of folds) k += Math.max(0, 1 - Math.abs(x * 3 - f) / 26) * (x * 3 < f ? 0.05 : -0.07);
        k += Math.max(0, 1 - Math.abs(y * 3 - h / 2) / 26) * (y * 3 < h / 2 ? 0.05 : -0.07);
        k = Math.max(0, Math.min(1, k));
        const o = (y * sw + x) * 4;
        for (let i = 0; i < 3; i++) img.data[o + i] = a[i] + (b[i] - a[i]) * k;
        img.data[o + 3] = 255;
      }
    const [small, sg] = layer(sw, sh);
    sg.putImageData(img, 0, 0);
    const [paper, g] = layer(w, h);
    g.imageSmoothingQuality = 'high';
    g.drawImage(small, 0, 0, sw * 3, sh * 3);
    g.fillStyle = alpha(white, 0.07);
    for (const f of folds) g.fillRect(Math.round(f), 0, 1, h);
    g.fillRect(0, Math.round(h / 2), w, 1);

    // The printed lines, once quietly on the paper and once brighter for under the mouse.
    const print = (q: CanvasRenderingContext2D, k: number) => {
      for (let i = 0; i * SQUARE <= Math.max(w, h); i++) {
        q.fillStyle = alpha(white, (i % 5 ? 0.085 : 0.2) * k);
        q.fillRect(i * SQUARE, 0, 1, h);
        q.fillRect(0, i * SQUARE, w, 1);
      }
      // The sheet's frame, on the grid, with its zones numbered along the edge.
      const m = SQUARE;
      const [r, d] = [Math.floor((w - m) / SQUARE) * SQUARE, Math.floor((h - m) / SQUARE) * SQUARE];
      q.strokeStyle = q.fillStyle = alpha(white, 0.5 * k);
      q.lineWidth = 2;
      q.strokeRect(m, m, r - m, d - m);
      q.lineWidth = 1;
      q.strokeRect(m - 9.5, m - 9.5, r - m + 19, d - m + 19);
      q.font = "600 9px 'JetBrains Mono Variable', ui-monospace, monospace";
      q.textAlign = 'center';
      q.textBaseline = 'middle';
      const zone = SQUARE * 10;
      for (let x = m, i = 1; x < r; x += zone, i++) { q.fillRect(x, m - 9, 1, 9); q.fillRect(x, d, 1, 9); if (r - x > 60) for (const y of [m - 4, d + 5]) q.fillText(String(i), x + Math.min(zone, r - x) / 2, y); }
      for (let y = m, i = 0; y < d; y += zone, i++) { q.fillRect(m - 9, y, 9, 1); q.fillRect(r, y, 9, 1); if (d - y > 60) for (const x of [m - 4, r + 5]) q.fillText('ABCDEFGHJK'[i] ?? '', x, y + Math.min(zone, d - y) / 2); }
      if (w < 760) return;
      // The title block.
      const [bw, bh] = [SQUARE * 11, SQUARE * 4];
      const [x, y] = [r - bw, d - bh];
      q.strokeStyle = alpha(white, 0.42 * k);
      q.lineWidth = 1.5;
      q.strokeRect(x, y, bw, bh);
      q.lineWidth = 1;
      q.beginPath();
      for (const [x1, y1, x2, y2] of [[x, y + SQUARE * 2, x + bw, y + SQUARE * 2], [x, y + SQUARE * 3, x + bw, y + SQUARE * 3], [x + SQUARE * 6, y + SQUARE * 2, x + SQUARE * 6, y + bh]]) { q.moveTo(x1 + 0.5, y1 + 0.5); q.lineTo(x2 + 0.5, y2 + 0.5); }
      q.stroke();
      q.textAlign = 'left';
      q.fillStyle = alpha(white, 0.6 * k);
      q.font = "600 17px 'JetBrains Mono Variable', ui-monospace, monospace";
      q.fillText('UJI DESK', x + 10, y + SQUARE + 1);
      q.font = "500 10px 'JetBrains Mono Variable', ui-monospace, monospace";
      q.fillStyle = alpha(white, 0.46 * k);
      [['GENERAL ARRANGEMENT', 0, 2], ['SCALE 1:1', 6, 2], ['ALL UNITS IN SQUARES', 0, 3], ['SHEET 1 OF 1', 6, 3]].forEach(([s, u, v]) => q.fillText(String(s), x + 10 + Number(u) * SQUARE, y + Number(v) * SQUARE + 13));
    };
    print(g, 1);
    const [bright, bg] = layer(w, h);
    print(bg, 2.1);
    const R = 185;
    const [spot, s] = layer(R * 2, R * 2);
    const soft = s.createRadialGradient(R, R, 0, R, R, R);
    soft.addColorStop(0, 'rgba(0,0,0,0.95)');
    soft.addColorStop(0.5, 'rgba(0,0,0,0.42)');
    soft.addColorStop(1, 'rgba(0,0,0,0)');
    const at = { x: 0, y: 0, k: 0 };
    let drawn = '';
    return (o, _t, m) => {
      const over = m.x > -99 && m.y > -99;
      if (over && at.k < 0.02) { at.x = m.x; at.y = m.y; }
      if (over) { at.x += (m.x - at.x) * 0.2; at.y += (m.y - at.y) * 0.2; }
      at.k += ((over ? 1 : 0) - at.k) * 0.08;
      const now = at.k < 0.02 ? 'off' : `${at.x.toFixed(1)} ${at.y.toFixed(1)} ${at.k.toFixed(2)}`;
      // Nothing moved: the picture that's there is right.
      if (now === drawn) return;
      drawn = now;
      o.drawImage(paper, 0, 0);
      if (now === 'off') return;
      const [x, y] = [Math.round(at.x) - R, Math.round(at.y) - R];
      s.globalCompositeOperation = 'source-over';
      s.clearRect(0, 0, R * 2, R * 2);
      // A faint pool of light on the paper, and the lines standing out in it.
      s.fillStyle = alpha(white, 0.1);
      s.fillRect(0, 0, R * 2, R * 2);
      s.drawImage(bright, -x, -y);
      s.globalCompositeOperation = 'destination-in';
      s.fillStyle = soft;
      s.fillRect(0, 0, R * 2, R * 2);
      o.globalAlpha = at.k;
      o.drawImage(spot, x, y);
      o.globalAlpha = 1;
    };
  },
};
