import { alpha, layer, mix, type Frame, type Scene } from './kit';

/* ─── Transit: a map of a city that runs on math, with its trains ─── */

const STOPS = ['Origin', 'Sine St', 'Pi Square', 'Root 2', 'Tangent Ave', 'Vertex', 'Slope Hill', 'Prime Park', 'Axis Mundi', 'Mean St', 'Median Way', 'Secant Row', 'Euler Bridge', 'Zero', 'Delta', 'Hypotenuse', 'Cosine Ct', 'Remainder', 'Imaginary Yard', 'Limit', 'Factor Falls', 'Unit Circle', 'Theta Dock', 'Newton'];

export const transit: Scene = {
  unit: 1,
  fps: 30,
  still: 4,
  setup(w, h, c, rand) {
    const [map, g] = layer(w, h);
    g.fillStyle = c.board;
    g.fillRect(0, 0, w, h);
    const cell = Math.max(64, Math.min(96, w / 16));
    const [cols, rows] = [Math.ceil(w / cell) + 1, Math.ceil(h / cell) + 1];
    g.lineJoin = g.lineCap = 'round';
    // The river, with the same 45° corners as everything else.
    const river = c.dark ? mix('#2f6f9f', c.board, 0.32) : mix('#8fd0ee', c.board, 0.55);
    g.strokeStyle = river;
    g.lineWidth = cell * 0.75;
    const ry = rows * 0.62;
    g.beginPath();
    g.moveTo(-cell, ry * cell);
    g.lineTo(w * 0.28, ry * cell);
    g.lineTo(w * 0.28 + cell * 2, (ry - 2) * cell);
    g.lineTo(w * 0.66, (ry - 2) * cell);
    g.lineTo(w * 0.66 + cell * 3, (ry + 1) * cell);
    g.lineTo(w + cell, (ry + 1) * cell);
    g.stroke();
    // A park or two.
    g.fillStyle = c.dark ? mix('#3f8f5a', c.board, 0.26) : mix('#a9dca0', c.board, 0.6);
    for (const [x, y, a, b] of [[0.12, 0.14, 2.2, 1.5], [0.76, 0.12, 2.6, 1.8], [0.44, 0.78, 2, 1.4]]) {
      g.beginPath();
      g.roundRect(x * w, y * h, a * cell, b * cell, 14);
      g.fill();
    }
    const paint = c.dark ? ['#ff6b5e', '#4fa3ff', '#ffc93d', '#4fd08a', '#c58bff', '#ff9a4a'] : ['#e03c31', '#0a6fd6', '#f2b200', '#0c9a55', '#8a3fc7', '#f07818'];
    const lane = Math.max(7, cell * 0.11);
    // Lines cross the map left to right or top to bottom, turning only at 45°.
    const lines = paint.map((color, i) => {
      const flat = i % 3 !== 2;
      const [long, wide] = flat ? [cols, rows] : [rows, cols];
      let v = flat ? 1 + ((i * 2.35) % Math.max(1, rows - 2)) : 2 + ((i * 3.7) % Math.max(1, cols - 4));
      v = Math.round(v);
      const pts: [number, number][] = [[-1, v]];
      let u = 1 + Math.floor(rand() * 2);
      while (u < long) {
        pts.push([u, v]);
        const step = (rand() < 0.5 ? -1 : 1) * (1 + Math.floor(rand() * 2));
        const to = Math.max(1, Math.min(wide - 2, v + step));
        const run = Math.abs(to - v);
        u += run;
        v = to;
        pts.push([u, v]);
        u += 2 + Math.floor(rand() * 3);
      }
      pts.push([long + 1, v]);
      return { color, pts: pts.map(([a, b]): [number, number] => (flat ? [a * cell, b * cell] : [b * cell, a * cell])).filter((p, k, all) => !k || p[0] !== all[k - 1][0] || p[1] !== all[k - 1][1]) };
    });
    g.lineWidth = lane;
    for (const l of lines) {
      g.strokeStyle = l.color;
      g.beginPath();
      l.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    }
    // Stations sit on the grid; where lines meet, the dot grows.
    const stops = new Map<string, { x: number; y: number; n: Set<number>; turn: boolean }>();
    lines.forEach((l, li) => {
      for (let i = 1; i < l.pts.length; i++) {
        const [a, b] = [l.pts[i - 1], l.pts[i]];
        const n = Math.round(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / cell);
        for (let k = 0; k <= n; k++) {
          const [x, y] = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n];
          const key = `${Math.round(x)},${Math.round(y)}`;
          const s = stops.get(key) ?? { x, y, n: new Set<number>(), turn: false };
          s.n.add(li);
          stops.set(key, s);
        }
      }
    });
    const kept = [...stops.values()].filter((s) => s.n.size > 1 || rand() < 0.42);
    const [fill, edge] = c.dark ? [c.board, '#f4f2ee'] : ['#ffffff', '#1c1b1a'];
    let name = Math.floor(rand() * STOPS.length);
    g.font = `600 ${Math.round(cell * 0.155 + 1)}px 'UJI Officebent', system-ui, sans-serif`;
    g.textBaseline = 'middle';
    const taken: [number, number, number, number][] = [];
    for (const s of kept.sort((a, b) => b.n.size - a.n.size)) {
      const big = s.n.size > 1;
      g.beginPath();
      g.arc(s.x, s.y, big ? lane * 1.05 : lane * 0.62, 0, 7);
      g.fillStyle = fill;
      g.fill();
      g.lineWidth = big ? 3 : 2;
      g.strokeStyle = edge;
      g.stroke();
      const label = STOPS[name % STOPS.length];
      const width = g.measureText(label).width;
      const [lx, ly] = [s.x + lane * 1.4, s.y - lane * 1.9];
      const clash = taken.some(([a, b, d, e]) => lx < a + d && lx + width > a && Math.abs(ly - b) < e);
      if (clash || lx + width > w - 6 || ly < 10 || (!big && rand() < 0.35)) continue;
      taken.push([lx, ly, width, cell * 0.3]);
      name++;
      g.lineWidth = 4;
      g.strokeStyle = c.board;
      g.strokeText(label, lx, ly);
      g.fillStyle = alpha(c.ink, 0.72);
      g.fillText(label, lx, ly);
    }
    const tracks = lines.map((l) => {
      const at = [0];
      for (let i = 1; i < l.pts.length; i++) at.push(at[i - 1] + Math.hypot(l.pts[i][0] - l.pts[i - 1][0], l.pts[i][1] - l.pts[i - 1][1]));
      return { ...l, at, total: at[at.length - 1] };
    });
    const where = (l: (typeof tracks)[number], d: number): [number, number] => {
      let i = 1;
      while (i < l.at.length - 1 && l.at[i] < d) i++;
      const k = (d - l.at[i - 1]) / (l.at[i] - l.at[i - 1] || 1);
      return [l.pts[i - 1][0] + (l.pts[i][0] - l.pts[i - 1][0]) * k, l.pts[i - 1][1] + (l.pts[i][1] - l.pts[i - 1][1]) * k];
    };
    return (o, t) => {
      o.drawImage(map, 0, 0);
      o.lineCap = o.lineJoin = 'round';
      tracks.forEach((l, li) => {
        for (const n of [0, 1]) {
          const back = (li + n) % 2 === 1;
          // Two seconds between stops, one of them standing still.
          const hop = t / 2.6 + li * 1.7 + n * (l.total / cell / 2);
          const step = Math.floor(hop);
          const f = Math.max(0, Math.min(1, (hop - step - 0.3) / 0.7));
          const along = ((step + f * f * (3 - 2 * f)) * cell) % l.total;
          const len = cell * 0.62;
          const head = back ? l.total - along : along;
          o.beginPath();
          for (let k = 0; k <= 6; k++) {
            const d = Math.max(0, Math.min(l.total, head - (back ? -1 : 1) * (len * k) / 6));
            const [x, y] = where(l, d);
            if (k) o.lineTo(x, y);
            else o.moveTo(x, y);
          }
          o.strokeStyle = edge;
          o.lineWidth = lane * 1.7;
          o.stroke();
          o.strokeStyle = mix(l.color, '#ffffff', 0.72);
          o.lineWidth = lane * 1.7 - 4;
          o.stroke();
          const [x, y] = where(l, head);
          o.fillStyle = '#fff6cf';
          o.beginPath();
          o.arc(x, y, lane * 0.32, 0, 7);
          o.fill();
        }
      });
    };
  },
};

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

/* ─── Sand: a raked garden. The mouse is a rake; the wind smooths it over again. ─── */

export const sand: Scene = {
  unit: 1,
  fps: 30,
  still: 2,
  setup(w, h, c, rand) {
    const [bed, g] = layer(w, h);
    const base = c.board;
    const [low, high] = c.dark ? ['rgba(0,0,0,0.3)', 'rgba(214,224,255,0.085)'] : ['rgba(120,92,48,0.17)', 'rgba(255,255,255,0.85)'];
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    const stones = [
      { x: 0.17 * w, y: 0.7 * h, r: Math.min(w, h) * 0.085, f: 0.8 },
      { x: 0.17 * w + Math.min(w, h) * 0.13, y: 0.75 * h, r: Math.min(w, h) * 0.045, f: 0.85 },
      { x: 0.8 * w, y: 0.24 * h, r: Math.min(w, h) * 0.07, f: 0.75 },
      { x: 0.63 * w, y: 0.84 * h, r: Math.min(w, h) * 0.036, f: 0.9 },
    ];
    const gap = 11;
    const reach = 5.2 * gap;
    // Straight furrows with a slow swell, parting around the stones.
    const furrow = (ctx: CanvasRenderingContext2D, path: () => void) => {
      ctx.save();
      ctx.lineWidth = 3;
      ctx.strokeStyle = low;
      ctx.beginPath();
      path();
      ctx.stroke();
      ctx.translate(0, 2.4);
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = high;
      ctx.beginPath();
      path();
      ctx.stroke();
      ctx.restore();
    };
    for (let y = -gap * 6; y < h + gap * 6; y += gap)
      furrow(g, () => {
        for (let x = -10; x <= w + 10; x += 12) {
          const yy = y + Math.sin(x / 210 + y / 460) * 16 + Math.sin(x / 90) * 2;
          if (x < 0) g.moveTo(x, yy);
          else g.lineTo(x, yy);
        }
      });
    for (const s of stones) {
      g.fillStyle = base;
      g.beginPath();
      g.ellipse(s.x, s.y, s.r + reach, (s.r + reach) * 0.86, 0, 0, 7);
      g.fill();
    }
    for (const s of stones)
      for (let r = s.r + gap * 0.7; r < s.r + reach; r += gap)
        if (!stones.some((q) => q !== s && q.r > s.r && Math.hypot(q.x - s.x, q.y - s.y) < q.r + reach && r > s.r + gap * 3)) furrow(g, () => g.ellipse(s.x, s.y, r, r * 0.86, 0, 0, 7));
    for (const s of stones) {
      const edge = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; const r = s.r * (0.88 + rand() * 0.2); return [s.x + Math.cos(a) * r, s.y + Math.sin(a) * r * s.f] as const; });
      const outline = (dx = 0, dy = 0) => {
        g.beginPath();
        edge.forEach((p, i) => {
          const n = edge[(i + 1) % edge.length];
          const [mx, my] = [(p[0] + n[0]) / 2 + dx, (p[1] + n[1]) / 2 + dy];
          if (i) g.quadraticCurveTo(p[0] + dx, p[1] + dy, mx, my);
          else g.moveTo(mx, my);
        });
        const [p, n] = [edge[0], edge[1]];
        g.quadraticCurveTo(p[0] + dx, p[1] + dy, (p[0] + n[0]) / 2 + dx, (p[1] + n[1]) / 2 + dy);
      };
      g.fillStyle = c.dark ? 'rgba(0,0,0,0.45)' : 'rgba(80,60,30,0.28)';
      outline(s.r * 0.12, s.r * 0.16);
      g.fill();
      const light = g.createRadialGradient(s.x - s.r * 0.35, s.y - s.r * 0.45, s.r * 0.1, s.x, s.y, s.r * 1.15);
      const [a, b] = c.dark ? ['#6d7488', '#2b2f3c'] : ['#a7a59c', '#5f5f5c'];
      light.addColorStop(0, a);
      light.addColorStop(1, b);
      g.fillStyle = light;
      outline();
      g.fill();
      g.save();
      outline();
      g.clip();
      // Moss on the shady side, and a few specks.
      for (let i = 0; i < s.r * 7; i++) {
        const q = rand();
        g.fillStyle = q < 0.6 ? alpha(c.dark ? '#4d7a58' : '#7fa05a', 0.5) : 'rgba(255,255,255,0.12)';
        const at = q < 0.6 ? [s.x + (rand() - 0.1) * s.r * 1.1, s.y + (0.15 + rand() * 0.8) * s.r * s.f] : [s.x + (rand() - 0.5) * s.r * 2, s.y + (rand() - 0.5) * s.r * 2];
        g.fillRect(at[0], at[1], 2 + rand() * 3, 2 + rand() * 2);
      }
      g.restore();
    }
    // Leaves that drift across now and then.
    const leaves = Array.from({ length: Math.max(3, Math.round(w / 420)) }, (_, i) => ({ x: rand(), y: rand(), s: 0.6 + rand() * 0.6, o: rand() * 40, c: i % 2 ? c.pop : c.accent }));
    let trail: { x: number; y: number; a: number; t: number }[] = [];
    return (o, t, p) => {
      o.drawImage(bed, 0, 0);
      const end = trail[trail.length - 1];
      if (p.x > 0 && (!end || Math.hypot(p.x - end.x, p.y - end.y) > 9)) trail.push({ x: p.x, y: p.y, a: end && t - end.t < 0.4 ? Math.atan2(p.y - end.y, p.x - end.x) : NaN, t });
      trail = trail.filter((q) => t - q.t < 7).slice(-240);
      // Five tines, each a furrow, filling in as the wind takes them.
      if (trail.length > 1)
        for (const [style, dy, lw] of [[low, 0, 3], [high, 2.2, 1.6]] as const) {
          o.strokeStyle = style;
          o.lineWidth = lw;
          for (let k = -2; k <= 2; k++)
            for (let i = 1; i < trail.length; i++) {
              const [a, b] = [trail[i - 1], trail[i]];
              if (Number.isNaN(b.a)) continue;
              const from = Number.isNaN(a.a) ? b.a : a.a;
              o.globalAlpha = Math.max(0, 1 - (t - b.t) / 7);
              o.beginPath();
              o.moveTo(a.x - Math.sin(from) * k * 8, a.y + Math.cos(from) * k * 8 + dy);
              o.lineTo(b.x - Math.sin(b.a) * k * 8, b.y + Math.cos(b.a) * k * 8 + dy);
              o.stroke();
            }
        }
      o.globalAlpha = 1;
      for (const l of leaves) {
        const k = ((t + l.o) / 46) % 1;
        const [x, y] = [(l.x * 0.5 + k * 1.3 - 0.3) * w, (l.y * 0.9 + Math.sin(k * 9 + l.o) * 0.06 + k * 0.1) * h];
        const lift = 10 + Math.sin(t * 0.9 + l.o) * 7;
        const leaf = (dx: number, dy: number, color: string) => {
          o.save();
          o.translate(x + dx, y + dy);
          o.rotate(Math.sin(t * 0.7 + l.o) * 1.4 + l.o);
          o.scale(l.s, l.s * (0.55 + Math.abs(Math.cos(t * 0.8 + l.o)) * 0.45));
          o.fillStyle = color;
          o.beginPath();
          o.moveTo(-14, 0);
          o.quadraticCurveTo(0, -11, 15, 0);
          o.quadraticCurveTo(0, 11, -14, 0);
          o.fill();
          o.restore();
        };
        leaf(lift * 0.7, lift, c.dark ? 'rgba(0,0,0,0.35)' : 'rgba(90,66,30,0.2)');
        leaf(0, 0, l.c);
      }
    };
  },
};
