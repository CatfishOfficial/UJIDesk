/**
 * Draws a worksheet figure as SVG: lettered points, segments with their
 * values, tick marks, arcs, right-angle squares, dashed heights, arrows for
 * parallel sides. Figures are given in plain coordinates (y up); this fits them
 * to the page, turned and mirrored as asked, and puts each label where it's
 * clearest of the lines and of the other labels.
 */

export type Pt = [number, number];

export interface Scene {
  pts: Record<string, Pt>;
  /** Letters to print beside their points (an unlabelled figure prints none). */
  letters: string[];
  /** Text to print for a letter instead of the letter itself ("A(3, 8)"). */
  labels?: Record<string, string>;
  /** Points drawn as dots (midpoints, centroids). */
  dots?: string[];
  segs: { a: string; b: string; label?: string; dashed?: boolean; ticks?: number; arrows?: number; at?: number }[];
  angles?: { at: string; a: string; b: string; label?: string; arcs?: number; right?: boolean }[];
  circles?: { c: string; r: number }[];
}

export interface Style {
  font: 'serif' | 'hand' | 'sans';
  /** Degrees to turn the figure, and whether to mirror it. */
  turn: number;
  mirror: boolean;
  ink: string;
  stroke: number;
  /** Label size, in CSS px (the page is 1000 px wide). */
  size: number;
}

const FONTS: Record<Style['font'], string> = {
  serif: "'STIX Two Text', 'Times New Roman', serif",
  hand: "'Caveat', cursive",
  sans: "'Inter Variable', Arial, sans-serif",
};
export const fontFamily = (f: Style['font']) => FONTS[f];

const sub = (p: Pt, q: Pt): Pt => [p[0] - q[0], p[1] - q[1]];
const add = (p: Pt, q: Pt): Pt => [p[0] + q[0], p[1] + q[1]];
const mul = (p: Pt, k: number): Pt => [p[0] * k, p[1] * k];
const dot = (p: Pt, q: Pt) => p[0] * q[0] + p[1] * q[1];
const len = (p: Pt) => Math.hypot(p[0], p[1]) || 1;
const unit = (p: Pt): Pt => mul(p, 1 / len(p));
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const f1 = (x: number) => x.toFixed(1);

/** Distance from p to segment ab. */
function toSegment(p: Pt, a: Pt, b: Pt): number {
  const ab = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / len(ab) ** 2));
  return len(sub(p, add(a, mul(ab, t))));
}

const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
/** Whether segments pq and ab cross. */
const crosses = (p: Pt, q: Pt, a: Pt, b: Pt) => cross(p, q, a) * cross(p, q, b) < 0 && cross(a, b, p) * cross(a, b, q) < 0;

/** Distance from segment ab to the box centred at c with half-sizes hw, hh (0 if it touches or crosses it). */
function segmentToBox(a: Pt, b: Pt, c: Pt, hw: number, hh: number): number {
  const inside = (p: Pt) => Math.abs(p[0] - c[0]) <= hw && Math.abs(p[1] - c[1]) <= hh;
  if (inside(a) || inside(b)) return 0;
  const corners: Pt[] = [
    [c[0] - hw, c[1] - hh],
    [c[0] + hw, c[1] - hh],
    [c[0] + hw, c[1] + hh],
    [c[0] - hw, c[1] + hh],
  ];
  for (let i = 0; i < 4; i++) if (crosses(a, b, corners[i], corners[(i + 1) % 4])) return 0;
  const toBox = (p: Pt) => Math.hypot(Math.max(Math.abs(p[0] - c[0]) - hw, 0), Math.max(Math.abs(p[1] - c[1]) - hh, 0));
  return Math.min(toBox(a), toBox(b), ...corners.map((k) => toSegment(k, a, b)));
}

/** The figure as an SVG element `w` by `h` pixels. */
export function drawScene(scene: Scene, style: Style, w: number, h: number): string {
  // Turn and mirror, then fit (y flips: SVG's y runs down).
  const th = (style.turn * Math.PI) / 180;
  const moved: Record<string, Pt> = {};
  for (const [k, [x0, y0]] of Object.entries(scene.pts)) {
    const x = style.mirror ? -x0 : x0;
    moved[k] = [x * Math.cos(th) - y0 * Math.sin(th), x * Math.sin(th) + y0 * Math.cos(th)];
  }
  const all = Object.values(moved);
  for (const c of scene.circles ?? []) {
    const o = moved[c.c];
    all.push([o[0] - c.r, o[1] - c.r], [o[0] + c.r, o[1] + c.r]);
  }
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const fs = style.size * 0.85;
  const sw = style.stroke * 0.85;
  // Room around the figure for letters and the labels outside it.
  const pad = Math.max(fs * 2.6, Math.min(w, h) * 0.12);
  const k = Math.min((w - 2 * pad) / (maxX - minX || 1), (h - 2 * pad) / (maxY - minY || 1));
  const P: Record<string, Pt> = {};
  for (const [name, p] of Object.entries(moved)) P[name] = [pad + (p[0] - minX) * k + (w - 2 * pad - (maxX - minX) * k) / 2, h - pad - (p[1] - minY) * k - (h - 2 * pad - (maxY - minY) * k) / 2];
  const centre: Pt = mul(Object.values(P).reduce((s, p) => add(s, p), [0, 0] as Pt), 1 / Math.max(1, Object.keys(P).length));

  const out: string[] = [];
  const line = (a: Pt, b: Pt, extra = '') => out.push(`<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke="${style.ink}" stroke-width="${sw}" stroke-linecap="round" ${extra}/>`);
  const text = (p: Pt, s: string, size = fs) =>
    out.push(`<text x="${f1(p[0])}" y="${f1(p[1])}" font-size="${f1(size)}" fill="${style.ink}" text-anchor="middle" dominant-baseline="central" font-family="${FONTS[style.font]}">${esc(s)}</text>`);

  // ── Lines and marks ──
  for (const c of scene.circles ?? []) out.push(`<circle cx="${f1(P[c.c][0])}" cy="${f1(P[c.c][1])}" r="${f1(c.r * k)}" fill="none" stroke="${style.ink}" stroke-width="${sw}"/>`);
  for (const s of scene.segs) {
    const [a, b] = [P[s.a], P[s.b]];
    line(a, b, s.dashed ? `stroke-dasharray="${f1(sw * 4)} ${f1(sw * 3)}"` : '');
    const d = unit(sub(b, a));
    const nrm: Pt = [-d[1], d[0]];
    const mid = add(a, mul(sub(b, a), 0.5));
    for (let i = 0; i < (s.ticks ?? 0); i++) {
      const at = add(mid, mul(d, (i - ((s.ticks ?? 1) - 1) / 2) * sw * 3));
      line(add(at, mul(nrm, fs * 0.35)), add(at, mul(nrm, -fs * 0.35)));
    }
    for (let i = 0; i < (s.arrows ?? 0); i++) {
      const at = add(mid, mul(d, i * fs * 0.45));
      line(at, add(add(at, mul(d, -fs * 0.4)), mul(nrm, fs * 0.3)));
      line(at, add(add(at, mul(d, -fs * 0.4)), mul(nrm, -fs * 0.3)));
    }
  }
  for (const g of scene.angles ?? []) {
    const o = P[g.at];
    const u = unit(sub(P[g.a], o));
    const v = unit(sub(P[g.b], o));
    if (g.right) {
      const r = fs * 0.75;
      const [c1, c2] = [add(o, mul(u, r)), add(o, mul(v, r))];
      const c3 = add(c1, mul(v, r));
      out.push(`<polyline points="${c1.map(f1).join(',')} ${c3.map(f1).join(',')} ${c2.map(f1).join(',')}" fill="none" stroke="${style.ink}" stroke-width="${sw * 0.8}"/>`);
    }
    for (let i = 0; i < (g.arcs ?? 0); i++) {
      const r = fs * (1.1 + i * 0.32);
      const [p1, p2] = [add(o, mul(u, r)), add(o, mul(v, r))];
      const cross = u[0] * v[1] - u[1] * v[0];
      out.push(`<path d="M ${f1(p1[0])} ${f1(p1[1])} A ${f1(r)} ${f1(r)} 0 0 ${cross > 0 ? 1 : 0} ${f1(p2[0])} ${f1(p2[1])}" fill="none" stroke="${style.ink}" stroke-width="${sw * 0.8}"/>`);
    }
  }
  for (const d of scene.dots ?? []) out.push(`<circle cx="${f1(P[d][0])}" cy="${f1(P[d][1])}" r="${f1(sw * 1.8)}" fill="${style.ink}"/>`);

  // ── Labels: angles first (they belong at their corner), then lengths, then letters ──
  // Each placed label's centre and half-size, so later ones keep clear of it.
  const placed: { c: Pt; hw: number; hh: number }[] = [];
  const halfSize = (s: string, size: number): [number, number] => [s.length * size * 0.27, size * 0.5];
  /** How far a label box at c stays from every line (but `skip`) and every placed label: more is better. */
  const clearance = (c: Pt, hw: number, hh: number, skip?: Scene['segs'][number]) => {
    let m = Infinity;
    for (const s of scene.segs) if (s !== skip) m = Math.min(m, segmentToBox(P[s.a], P[s.b], c, hw, hh));
    const probes: Pt[] = [c, [c[0] - hw, c[1] - hh], [c[0] + hw, c[1] - hh], [c[0] - hw, c[1] + hh], [c[0] + hw, c[1] + hh]];
    for (const c2 of scene.circles ?? []) for (const p of probes) m = Math.min(m, Math.abs(len(sub(p, P[c2.c])) - c2.r * k));
    for (const q of placed) m = Math.min(m, Math.max(Math.abs(q.c[0] - c[0]) - q.hw - hw, Math.abs(q.c[1] - c[1]) - q.hh - hh));
    return m;
  };

  for (const g of scene.angles ?? []) {
    if (!g.label) continue;
    const o = P[g.at];
    const u = unit(sub(P[g.a], o));
    const v = unit(sub(P[g.b], o));
    const bis = unit(add(u, v));
    const spread = Math.acos(Math.max(-1, Math.min(1, dot(u, v))));
    const room = Math.min(len(sub(P[g.a], o)), len(sub(P[g.b], o))) * 0.6;
    // Along the corner's bisector, far enough in that the whole label clears both sides (further for a long
    // label or a narrow corner) and the labels already placed, a little smaller if it must be; but near its
    // corner above all, so it's plain which angle it belongs to.
    let best: { at: Pt; size: number; hw: number; hh: number; score: number } | null = null;
    for (const scale of [0.92, 0.78]) {
      const size = fs * scale;
      const [hw, hh] = halfSize(g.label, size);
      const reach = Math.max(hw, size * 0.6) + fs * 0.3;
      const start = Math.max(fs * 1.5, reach / Math.max(0.12, Math.sin(spread / 2))) + (g.arcs ? fs * 0.3 : 0);
      for (let i = 0; i < 4; i++) {
        const dist = Math.min(room, start * (1 + i * 0.15));
        const at = add(o, mul(bis, dist));
        const score = Math.min(clearance(at, hw, hh), fs * 0.3) - i * fs * 0.1 - (scale < 0.9 ? fs * 0.12 : 0);
        if (!best || score > best.score) best = { at, size, hw, hh, score };
      }
    }
    placed.push({ c: best!.at, hw: best!.hw, hh: best!.hh });
    text(best!.at, g.label, best!.size);
  }

  for (const s of scene.segs) {
    if (!s.label) continue;
    const [a, b] = [P[s.a], P[s.b]];
    const d = unit(sub(b, a));
    let outward: Pt = [-d[1], d[0]];
    const mid = add(a, mul(sub(b, a), s.at ?? 0.5));
    if (dot(sub(mid, centre), outward) < 0) outward = mul(outward, -1);
    // A dashed height's label belongs inside the shape; other labels outside, unless there's more room in.
    const preferred = s.dashed ? mul(outward, -1) : outward;
    const [hw, hh] = halfSize(s.label, fs);
    let best: { at: Pt; score: number } | null = null;
    for (const side of [preferred, mul(preferred, -1)])
      for (const t of s.at !== undefined ? [s.at] : [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8]) {
        // Clear of the line by the label's own size in that direction: a wide label beside a steep line sits further out.
        const at = add(add(a, mul(sub(b, a), t)), mul(side, fs * 0.4 + hw * Math.abs(side[0]) + hh * Math.abs(side[1])));
        const score = Math.min(clearance(at, hw, hh, s), fs * 1.2) + (side === preferred ? fs * 0.35 : 0) - Math.abs(t - 0.5) * fs * 0.6;
        if (!best || score > best.score) best = { at, score };
      }
    placed.push({ c: best!.at, hw, hh });
    text(best!.at, s.label);
  }

  /** The directions lines leave a point in: its own segments, and any segment it sits on. */
  const linesAt = (name: string): Pt[] => {
    const p = P[name];
    const dirs: Pt[] = [];
    for (const s of scene.segs) {
      const [a, b] = [P[s.a], P[s.b]];
      if (s.a === name || s.b === name) {
        const q = s.a === name ? b : a;
        if (len(sub(q, p)) > 1) dirs.push(unit(sub(q, p)));
      } else if (toSegment(p, a, b) < 2 && len(sub(p, a)) > 2 && len(sub(p, b)) > 2) dirs.push(unit(sub(a, p)), unit(sub(b, p)));
    }
    return dirs;
  };
  for (const name of scene.letters) {
    const p = P[name];
    if (!p) continue;
    const label = scene.labels?.[name];
    const size = label ? fs : fs * 1.05;
    const [hw, hh] = halfSize(label ?? name, size);
    // A longer label (a point's coordinates) is pushed out by its own width, so it doesn't sit on its point.
    const offset = (c: Pt) => (label ? fs * 0.6 + hw * Math.abs(c[0]) + hh * Math.abs(c[1]) : fs * 1.05);
    // The clearest of 16 directions: well away from the point's lines and from labels, and outward if possible.
    const outward = len(sub(p, centre)) < 1 ? ([0, -1] as Pt) : unit(sub(p, centre));
    const lines = linesAt(name);
    let away = outward;
    let best = -Infinity;
    for (let i = 0; i < 16; i++) {
      const c: Pt = [Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)];
      const spread = lines.length ? Math.min(...lines.map((d) => Math.acos(Math.max(-1, Math.min(1, dot(c, d)))))) : Math.PI;
      const at = add(p, mul(c, offset(c)));
      const crowded = placed.some((q) => Math.abs(q.c[0] - at[0]) < q.hw + hw && Math.abs(q.c[1] - at[1]) < q.hh + hh);
      const score = Math.min(spread, 1.2) + 0.5 * dot(c, outward) - (crowded ? 1.5 : 0);
      if (score > best) [best, away] = [score, c];
    }
    const at = add(p, mul(away, offset(away)));
    placed.push({ c: at, hw, hh });
    text(at, label ?? name, size);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="overflow: visible">${out.join('')}</svg>`;
}
