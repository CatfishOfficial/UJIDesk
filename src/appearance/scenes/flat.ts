import { layer, mix, type Frame, type Scene } from './kit';

/* ─── Shapes: a wall of tiles that turn ─── */

export const shapes: Scene = {
  unit: 1,
  fps: 30,
  still: 0,
  setup(w, h, c, rand) {
    const S = Math.max(84, Math.min(132, Math.round(w / 13)));
    const [cols, rows] = [Math.ceil(w / S), Math.ceil(h / S)];
    // The paint, a little sunk into the wall so windows stay in front.
    const soft = c.dark ? 0.44 : 0.64;
    const paint = [c.accent, c.pop, c.tints[1], c.tints[2], c.ink].map((x) => mix(x, c.board, x === c.ink ? soft * 0.8 : soft));
    const ground = [c.board, c.board, mix(c.tints[0], c.board, 0.5), mix(c.tints[3], c.board, 0.45)];
    const any = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
    const fresh = () => {
      const a = any(paint);
      return { kind: Math.floor(rand() * 10), a, b: any(paint.filter((x) => x !== a)), bg: any(ground), turn: Math.floor(rand() * 4), from: 0, at: -9 };
    };
    const tiles = Array.from({ length: cols * rows }, fresh);
    const paintTile = (g: CanvasRenderingContext2D, i: number, turn: number) => {
      const q = tiles[i];
      const [x, y, r] = [(i % cols) * S, Math.floor(i / cols) * S, S / 2];
      g.save();
      g.beginPath();
      g.rect(x, y, S, S);
      g.clip();
      g.fillStyle = q.bg;
      g.fillRect(x, y, S, S);
      g.translate(x + r, y + r);
      g.rotate((turn * Math.PI) / 2);
      g.fillStyle = q.a;
      g.beginPath();
      if (q.kind === 0) g.moveTo(-r, -r), g.arc(-r, -r, S, 0, Math.PI / 2);
      else if (q.kind === 1) g.arc(0, -r, r, 0, Math.PI);
      else if (q.kind === 2) g.arc(0, 0, r * 0.62, 0, 7);
      else if (q.kind === 3) g.moveTo(-r, -r), g.lineTo(r, -r), g.lineTo(-r, r);
      else if (q.kind === 4) for (let k = 0; k < 4; k++) g.rect(-r, -r + (k * S) / 4, S, S / 8);
      else if (q.kind === 5) g.moveTo(-r, -r), g.arc(-r, -r, r, 0, Math.PI / 2), g.moveTo(r, r), g.arc(r, r, r, Math.PI, Math.PI * 1.5);
      else if (q.kind === 6) g.rect(-r, -r, r, S);
      g.fill();
      g.fillStyle = q.b;
      g.beginPath();
      if (q.kind === 0) g.moveTo(-r, -r), g.arc(-r, -r, r * 0.9, 0, Math.PI / 2);
      else if (q.kind === 1) g.arc(0, r, r, Math.PI, Math.PI * 2);
      else if (q.kind === 2) g.arc(0, 0, r * 0.26, 0, 7);
      else if (q.kind === 6) g.arc(0, 0, r * 0.5, 0, 7);
      g.fill();
      g.restore();
    };
    const [wall, g] = layer(w, h);
    tiles.forEach((q, i) => paintTile(g, i, q.turn));
    let next = 1.2;
    let last = -1;
    const spin = (i: number, t: number) => {
      const q = tiles[i];
      if (!q || t - q.at < 1.2) return;
      q.from = q.turn;
      q.turn += 1;
      q.at = t;
    };
    const draw: Frame = (o, t, p) => {
      if (t > next) {
        next = t + 0.5 + Math.random() * 0.7;
        spin(Math.floor(Math.random() * tiles.length), t);
      }
      const over = p.x >= 0 && p.y >= 0 && p.x < w && p.y < h ? Math.floor(p.x / S) + Math.floor(p.y / S) * cols : -1;
      if (over !== last) {
        last = over;
        if (over >= 0) spin(over, t);
      }
      const moving: number[] = [];
      tiles.forEach((q, i) => {
        const k = (t - q.at) / 0.7;
        if (k < 1) moving.push(i);
        else if (q.from !== q.turn && q.at > 0) {
          q.turn %= 4;
          q.from = q.turn;
          paintTile(g, i, q.turn);
        }
      });
      o.drawImage(wall, 0, 0);
      for (const i of moving) {
        const q = tiles[i];
        const k = Math.max(0, (t - q.at) / 0.7);
        // A little past the mark, and back.
        const e = 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;
        paintTile(o, i, q.from + (q.turn - q.from) * e);
      }
    };
    return draw;
  },
};
