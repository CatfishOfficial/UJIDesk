import { useTidyLabels } from './tidyLabels';
import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { Rational } from '../../math/rational';
import { round } from '../../math/surd';
import { OfferChips, figureOffers, fillOf, useOffers } from '../../links/offers';
import { BoxLinks, useBox } from '../../links/BoxLinks';

/**
 * Small, quiet diagrams for the geometry and data tools. Drawn with theme
 * tokens, so they follow light and dark mode. Unknowns are marked in the accent.
 *
 * In a solver, a label can be edited right where it's drawn: give it `edit` and
 * it becomes a real input on top of the drawing (see Fig and FigInput). The same
 * figures without `edit` (with an answer, in lessons, in Challenge) stay plain text.
 */

/** A value typed straight onto the figure, where its label would be drawn. */
export interface FigEdit {
  /** Its input key, so the window remembers what a link put in it. */
  name?: string;
  value: string;
  onChange: (v: string) => void;
  /** What the input is, for screen readers ("Leg a"). */
  ariaLabel: string;
  /** Shown while it's empty: "?", "x", the letter it stands for. */
  placeholder?: string;
  /** Written before and after the box: "a =", "°", "cm". */
  prefix?: string;
  suffix?: string;
  invalid?: boolean;
  inputRef?: RefObject<HTMLInputElement>;
  /** A corner or midpoint letter: one capital letter. */
  letter?: boolean;
  /** Not needed to solve (a perimeter's extra side): drawn dimmer while empty. */
  optional?: boolean;
}

export interface Label {
  text: string;
  unknown?: boolean;
  edit?: FigEdit;
}

type Anchor = 'start' | 'middle' | 'end';

/** Where an input sits over a W×H drawing, in percent so it stays put at any size. */
export function figPlace(x: number, y: number, W: number, H: number, anchor: Anchor) {
  return {
    left: `${Math.round((x / W) * 10000) / 100}%`,
    top: `${Math.round((y / H) * 10000) / 100}%`,
    transform: `translate(${anchor === 'start' ? '0' : anchor === 'end' ? '-100%' : '-50%'}, -50%)`,
  };
}

const FigCtx = createContext<{ W: number; H: number; layer: HTMLDivElement | null } | null>(null);

/**
 * A figure's frame: the drawing, with a layer of HTML on top for the labels that
 * can be edited. Plain inputs over the SVG rather than inside it (foreignObject),
 * which some browsers misplace under the desk's scale transform. `className` sizes
 * the whole frame (fig-mid, fig-iso), so the layer always matches the drawing.
 */
export function Fig({ W, H, className = '', label, children }: { W: number; H: number; className?: string; label: string; children: ReactNode }) {
  const [layer, setLayer] = useState<HTMLDivElement | null>(null);
  return (
    <div className={`fig-wrap ${className}`}>
      <svg className="fig" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <FigCtx.Provider value={{ W, H, layer }}>{children}</FigCtx.Provider>
      </svg>
      <div className="fig-layer" ref={setLayer} />
    </div>
  );
}

function FigInput({ edit, unknown, x, y, W, H, anchor }: { edit: FigEdit; unknown?: boolean; x: number; y: number; W: number; H: number; anchor: Anchor }) {
  const empty = !edit.value.trim();
  // Values linked windows share, offered while the box has focus (corner letters take none).
  const [focus, setFocus] = useState(false);
  const all = useOffers();
  const offers = focus && !edit.letter ? figureOffers(all, edit.suffix === '°', edit.ariaLabel ?? '', 3) : [];
  const box = useBox({ name: edit.name, value: edit.value, unit: edit.suffix === '°' ? '°' : null, label: edit.ariaLabel ?? '', figure: true, onChange: edit.onChange });
  const now = box.now;
  // An empty placeholder leaves a quiet slot to type in, unless this is the one being asked for.
  const placeholder = edit.placeholder === '' ? (unknown ? '?' : '') : (edit.placeholder ?? '?');
  const shown = edit.value || placeholder || '?';
  return (
    <label
      className={`fig-in ${empty ? 'is-empty' : ''} ${unknown && empty ? 'is-unknown' : ''} ${edit.optional ? 'is-optional' : ''} ${edit.invalid ? 'is-invalid' : ''} ${offers.length || now ? 'has-offers' : ''} ${box.live ? 'is-linked' : ''}`}
      style={figPlace(x, y, W, H, anchor)}
      onFocus={() => setFocus(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setFocus(false)}
    >
      {edit.prefix && <span className="fig-in-fix">{edit.prefix}</span>}
      <input
        ref={edit.inputRef}
        className="fig-in-box"
        value={edit.value}
        readOnly={box.live}
        onChange={(e) => edit.onChange(edit.letter ? e.target.value.replace(/[^A-Za-z]/g, '').slice(-1).toUpperCase() : e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        placeholder={placeholder}
        aria-label={edit.ariaLabel}
        aria-invalid={edit.invalid || undefined}
        autoComplete="off"
        spellCheck={false}
        // Room for the text plus the chip's padding and border.
        style={{ width: `calc(${Math.max(edit.letter ? 1 : 1.5, [...shown].length) + 0.4}ch + 8px)` }}
      />
      {edit.suffix && <span className="fig-in-fix">{edit.suffix}</span>}
      {!edit.letter && (
        <span className="fig-in-offers">
          <BoxLinks box={box} focus={focus}>
            <OfferChips items={offers.filter((o) => o.text !== edit.value.trim() && o.text !== now?.text)} onPick={(_, i) => box.put(fillOf(i, edit.suffix === '°' ? '°' : null))} />
          </BoxLinks>
        </span>
      )}
    </label>
  );
}

/** A label on a figure: plain text, or a box to type in when it has `edit`. */
export function Tag({ x, y, label, anchor = 'middle' }: { x: number; y: number; label: Label; anchor?: Anchor }) {
  const fig = useContext(FigCtx);
  if (label.edit && fig) return fig.layer ? createPortal(<FigInput edit={label.edit} unknown={label.unknown} x={x} y={y} W={fig.W} H={fig.H} anchor={anchor} />, fig.layer) : null;
  return (
    <text x={x} y={y} textAnchor={anchor} dominantBaseline="middle" className={`fig-label ${label.unknown ? 'is-unknown' : ''}`}>
      {label.text}
    </text>
  );
}

/**
 * A right triangle with the right angle at the bottom right: the base runs
 * left to right, the height goes up the right side, the hypotenuse is the slope.
 */
export function RightTriangle({
  base,
  height,
  baseLabel,
  heightLabel,
  hypLabel,
  angleLabel,
  topLabel,
}: {
  base: number;
  height: number;
  baseLabel: Label;
  heightLabel: Label;
  hypLabel: Label;
  /** Shown at the bottom-left corner (angle A for trig). */
  angleLabel?: Label;
  /** Shown above the top corner. */
  topLabel?: Label;
}) {
  const W = 260;
  const H = 150;
  // Keep extreme triangles readable: squash the ratio into a friendly range.
  const ratio = Math.min(2.2, Math.max(0.28, height / base || 0.75));
  const bw = ratio > 0.6 ? Math.min(150, 110 / ratio) : 170;
  const bh = Math.min(110, bw * ratio);
  const x0 = (W - bw) / 2 - 10;
  const y0 = H - 22;
  const x1 = x0 + bw;
  const y1 = y0 - bh;
  const angle = Math.atan2(bh, bw);
  return (
    <Fig W={W} H={H} label="Right triangle diagram">
      <polygon points={`${x0},${y0} ${x1},${y0} ${x1},${y1}`} className="fig-shape" />
      <polyline points={`${x1 - 11},${y0} ${x1 - 11},${y0 - 11} ${x1},${y0 - 11}`} className="fig-mark" />
      {angleLabel && (
        <>
          <path d={`M ${x0 + 24} ${y0} A 24 24 0 0 0 ${x0 + 24 * Math.cos(angle)} ${y0 - 24 * Math.sin(angle)}`} className={`fig-arc ${angleLabel.unknown ? 'is-unknown' : ''}`} />
          <Tag x={x0 + 36 * Math.cos(angle / 2) + 8} y={y0 - 36 * Math.sin(angle / 2) + 1} label={angleLabel} anchor="start" />
        </>
      )}
      {topLabel && <Tag x={x1} y={y1 - 10} label={topLabel} />}
      <Tag x={(x0 + x1) / 2} y={y0 + 13} label={baseLabel} />
      <Tag x={x1 + 8} y={(y0 + y1) / 2} label={heightLabel} anchor="start" />
      <Tag x={(x0 + x1) / 2 - 10 * Math.sin(angle) - 4} y={(y0 + y1) / 2 - 10 * Math.cos(angle) - 4} label={hypLabel} anchor="end" />
    </Fig>
  );
}

// ─── Multi-step Pythagorean figures ──────────────────────────────────

type Pt = [number, number];
const sub = (p: Pt, q: Pt): Pt => [p[0] - q[0], p[1] - q[1]];
const add = (p: Pt, q: Pt): Pt => [p[0] + q[0], p[1] + q[1]];
const mul = (p: Pt, k: number): Pt => [p[0] * k, p[1] * k];
const len = (p: Pt) => Math.hypot(p[0], p[1]) || 1;
const unit = (p: Pt): Pt => mul(p, 1 / len(p));
const centroid = (ps: Pt[]): Pt => mul(ps.reduce(add, [0, 0]), 1 / ps.length);
/** Keep a drawing readable: no side under 18% of the longest. */
const sane = (v: number, longest: number) => Math.max(v, longest * 0.18);

/**
 * Fits world points (y up) into a W×H box with room for labels, and draws a
 * right-angle mark, an edge label pushed away from a shape's middle, and so on.
 */
function fitter(all: Pt[], W: number, H: number, pad = 28) {
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min((W - 2 * pad) / (x1 - x0 || 1), (H - 2 * pad) / (y1 - y0 || 1));
  const ox = (W - (x1 - x0) * k) / 2;
  const oy = (H - (y1 - y0) * k) / 2;
  const at = (p: Pt): Pt => [ox + (p[0] - x0) * k, H - oy - (p[1] - y0) * k];
  const pts = (ps: Pt[]) => ps.map((p) => at(p).join(',')).join(' ');
  /** The little square in the corner at `c`, between the edges toward p and q. */
  const corner = (c: Pt, p: Pt, q: Pt) => {
    const [C, P, Q] = [at(c), at(p), at(q)];
    const u = mul(unit(sub(P, C)), 10);
    const v = mul(unit(sub(Q, C)), 10);
    return <polyline points={[add(C, u), add(add(C, u), v), add(C, v)].map((p) => p.join(',')).join(' ')} className="fig-mark" />;
  };
  /** A label at the middle of edge p–q, pushed away from `inside`. */
  const edge = (p: Pt, q: Pt, inside: Pt, label: Label, key: string) => {
    const [P, Q, I] = [at(p), at(q), at(inside)];
    const m = mul(add(P, Q), 0.5);
    const d = sub(Q, P);
    let n = unit([-d[1], d[0]]);
    if ((m[0] + n[0] - I[0]) ** 2 + (m[1] + n[1] - I[1]) ** 2 < (m[0] - n[0] - I[0]) ** 2 + (m[1] - n[1] - I[1]) ** 2) n = mul(n, -1);
    const t = add(m, mul(n, 12));
    const anchor = Math.abs(n[0]) < 0.35 ? 'middle' : n[0] > 0 ? 'start' : 'end';
    return <Tag key={key} x={t[0]} y={t[1]} label={label} anchor={anchor} />;
  };
  return { at, pts, corner, edge };
}

/**
 * Two right triangles sharing a side s. Triangle 1 has its right angle at the
 * origin, leg a up and leg b across. Triangle 2 is built on the shared side,
 * on the far side from triangle 1: with s as a leg, its right angle sits at the
 * end of s away from triangle 1's right angle; with s as its hypotenuse, the
 * third corner is where its legs meet.
 */
export function TwoTriangleFigure({ t1, t2, shared, link, labels1, labels2 }: { t1: Record<'a' | 'b' | 'c', number>; t2: Record<'a' | 'b' | 'c', number>; shared: 'a' | 'b' | 'c'; link: 'a' | 'b' | 'c'; labels1: Record<string, Label>; labels2: Record<string, Label> }) {
  const W = 270;
  const H = 180;
  const longest = Math.max(t1.c, t2.c);
  const O: Pt = [0, 0];
  const A: Pt = [0, sane(t1.a, longest)];
  const B: Pt = [sane(t1.b, longest), 0];
  const ends: Record<'a' | 'b' | 'c', [Pt, Pt, Pt]> = { a: [O, A, B], b: [O, B, A], c: [A, B, O] };
  // P → Q is the shared side; T is triangle 1's other corner.
  const [P, Q, T] = ends[shared];
  const along = sub(Q, P);
  const s = len(along);
  let n = unit([-along[1], along[0]]);
  const mid = mul(add(P, Q), 0.5);
  if (len(sub(add(mid, n), T)) < len(sub(sub(mid, n), T))) n = mul(n, -1);
  let R: Pt;
  let right: [Pt, Pt, Pt];
  if (link === 'c') {
    // s is triangle 2's hypotenuse: legs a2 (from P) and b2 (from Q), in proportion.
    const k = s / (t2.c || 1);
    const a2 = t2.a * k;
    const b2 = t2.b * k;
    R = add(add(P, mul(unit(along), (a2 * a2) / s)), mul(n, (a2 * b2) / s));
    right = [R, P, Q];
  } else {
    const other = (link === 'a' ? t2.b : t2.a) * (s / (t2[link] || 1));
    R = add(Q, mul(n, sane(other, longest)));
    right = [Q, P, R];
  }
  const f = fitter([O, A, B, R], W, H);
  const in1 = centroid([O, A, B]);
  const in2 = centroid([P, Q, R]);
  // Triangle 2's edges other than the shared one, named by its own sides.
  const t2Edges: { key: string; p: Pt; q: Pt }[] =
    link === 'c'
      ? [
          { key: 'a', p: P, q: R },
          { key: 'b', p: Q, q: R },
        ]
      : [
          { key: link === 'a' ? 'b' : 'a', p: Q, q: R },
          { key: 'c', p: P, q: R },
        ];
  const t1Edges: { key: 'a' | 'b' | 'c'; p: Pt; q: Pt }[] = [
    { key: 'a', p: O, q: A },
    { key: 'b', p: O, q: B },
    { key: 'c', p: A, q: B },
  ];
  return (
    <Fig W={W} H={H} label="Two right triangles sharing a side">
      <polygon points={f.pts([O, A, B])} className="fig-shape" />
      <polygon points={f.pts([P, Q, R])} className="fig-shape fig-shape-2" />
      {f.corner(O, A, B)}
      {f.corner(...right)}
      {t1Edges.map((e) => f.edge(e.p, e.q, e.key === shared ? in2 : in1, labels1[e.key], `1${e.key}`))}
      {t2Edges.map((e) => f.edge(e.p, e.q, in2, labels2[e.key], `2${e.key}`))}
    </Fig>
  );
}

/**
 * A right trapezoid like the worksheets draw it: right angles at the bottom,
 * parallel sides h1 (left) and h2 (right) standing up, the slanted side across
 * the top. A dashed line from the shorter side's top cuts off the right triangle.
 */
export function RightTrapezoidFigure({ h1, h2, w, labels }: { h1: number; h2: number; w: number; labels: Record<'h1' | 'h2' | 'w' | 's' | 'gap', Label | undefined> }) {
  const W = 260;
  const H = 170;
  const longest = Math.max(h1, h2, w);
  const [L, R, Wd] = [sane(h1, longest), sane(h2, longest), sane(w, longest)];
  const BL: Pt = [0, 0];
  const BR: Pt = [Wd, 0];
  const TR: Pt = [Wd, R];
  const TL: Pt = [0, L];
  const f = fitter([BL, BR, TR, TL], W, H);
  const inside = centroid([BL, BR, TR, TL]);
  const low = Math.min(L, R);
  const [D1, D2]: Pt[] = [
    [0, low],
    [Wd, low],
  ];
  const [d1, d2] = [f.at(D1), f.at(D2)];
  const gapSide: [Pt, Pt] = L > R ? [D1, TL] : [D2, TR];
  return (
    <Fig W={W} H={H} label="Right trapezoid diagram">
      <polygon points={f.pts([BL, BR, TR, TL])} className="fig-shape" />
      {L !== R && <line x1={d1[0]} y1={d1[1]} x2={d2[0]} y2={d2[1]} className="fig-dash" />}
      {f.corner(BL, TL, BR)}
      {f.corner(BR, BL, TR)}
      {labels.h1 && f.edge(BL, TL, inside, labels.h1, 'h1')}
      {labels.h2 && f.edge(BR, TR, inside, labels.h2, 'h2')}
      {labels.w && f.edge(BL, BR, inside, labels.w, 'w')}
      {labels.s && f.edge(TL, TR, inside, labels.s, 's')}
      {labels.gap && L !== R && f.edge(gapSide[0], gapSide[1], [inside[0] + (L > R ? -1e3 : 1e3), inside[1]], labels.gap, 'gap')}
    </Fig>
  );
}

export type ShapeKind = 'rectangle' | 'square' | 'triangle' | 'parallelogram' | 'trapezoid' | 'circle';

/** The area tool's shape, with its measurements written on. */
export function ShapeFigure({ shape, labels, edits }: { shape: ShapeKind; labels: Record<string, string>; edits?: Record<string, FigEdit> }) {
  const W = 260;
  const H = 150;
  const L = (k: string): Label => ({ text: labels[k] || '?', unknown: !labels[k], edit: edits?.[k] });
  /** Optional sides show once typed, or always when they can be typed here. */
  const has = (k: string) => !!labels[k] || !!edits?.[k];
  let body: ReactNode;
  switch (shape) {
    case 'rectangle':
      body = (
        <>
          <rect x={55} y={30} width={150} height={88} className="fig-shape" />
          <Tag x={130} y={130} label={L('l')} />
          <Tag x={213} y={74} label={L('w')} anchor="start" />
        </>
      );
      break;
    case 'square':
      body = (
        <>
          <rect x={86} y={25} width={92} height={92} className="fig-shape" />
          <Tag x={132} y={130} label={L('s')} />
          {/* Once is enough to type it; the second is just the reminder that all sides match. */}
          {!edits?.s && <Tag x={186} y={71} label={L('s')} anchor="start" />}
        </>
      );
      break;
    case 'triangle':
      body = (
        <>
          <polygon points="50,118 210,118 150,26" className="fig-shape" />
          <line x1={150} y1={26} x2={150} y2={118} className="fig-dash" />
          <polyline points="150,108 160,108 160,118" className="fig-mark" />
          <Tag x={130} y={131} label={L('b')} />
          {/* Low and to the left of its line, clear of both slanted sides' boxes. */}
          <Tag x={144} y={94} label={L('h')} anchor="end" />
          {has('s1') && <Tag x={92} y={66} label={L('s1')} anchor="end" />}
          {has('s2') && <Tag x={188} y={66} label={L('s2')} anchor="start" />}
        </>
      );
      break;
    case 'parallelogram':
      body = (
        <>
          <polygon points="45,118 185,118 220,30 80,30" className="fig-shape" />
          <line x1={80} y1={30} x2={80} y2={118} className="fig-dash" />
          <polyline points="80,108 90,108 90,118" className="fig-mark" />
          <Tag x={115} y={131} label={L('b')} />
          <Tag x={86} y={74} label={L('h')} anchor="start" />
          {has('s1') && <Tag x={210} y={74} label={L('s1')} anchor="start" />}
        </>
      );
      break;
    case 'trapezoid':
      body = (
        <>
          <polygon points="40,118 220,118 175,32 85,32" className="fig-shape" />
          <line x1={85} y1={32} x2={85} y2={118} className="fig-dash" />
          <polyline points="85,108 95,108 95,118" className="fig-mark" />
          <Tag x={130} y={21} label={L('b1')} />
          <Tag x={130} y={131} label={L('b2')} />
          <Tag x={91} y={76} label={L('h')} anchor="start" />
          {has('s1') && <Tag x={56} y={68} label={L('s1')} anchor="end" />}
          {has('s2') && <Tag x={204} y={68} label={L('s2')} anchor="start" />}
        </>
      );
      break;
    case 'circle': {
      if (edits?.r || edits?.d) {
        // Both can be typed: the radius across to the right, the diameter dashed straight down.
        body = (
          <>
            <circle cx={130} cy={72} r={55} className="fig-shape" />
            <line x1={130} y1={17} x2={130} y2={127} className="fig-dash" />
            <line x1={130} y1={72} x2={185} y2={72} className="fig-line" />
            <circle cx={130} cy={72} r={2.5} className="fig-dot" />
            <Tag x={160} y={61} label={L('r')} />
            <Tag x={124} y={104} label={L('d')} anchor="end" />
          </>
        );
        break;
      }
      const byD = !labels.r && !!labels.d;
      body = (
        <>
          <circle cx={130} cy={72} r={55} className="fig-shape" />
          <circle cx={130} cy={72} r={2.5} className="fig-dot" />
          {byD ? <line x1={75} y1={72} x2={185} y2={72} className="fig-line" /> : <line x1={130} y1={72} x2={185} y2={72} className="fig-line" />}
          <Tag x={byD ? 130 : 157} y={62} label={byD ? L('d') : L('r')} />
        </>
      );
      break;
    }
  }
  return (
    <Fig W={W} H={H} label={`${shape} diagram`}>
      {body}
    </Fig>
  );
}

/** Dots stacked over a number line, with the mean (▲) and median (|) marked when given. */
export function DotPlot({ values, mean, median }: { values: Rational[]; mean?: number; median?: number }) {
  const marked = mean != null && median != null;
  const W = 280;
  const nums = values.map((v) => v.toNumber());
  const many = values.length > 40;
  const r = many ? 2.6 : 4.2;
  const tallest = Math.max(...[...nums.reduce((m, v) => m.set(v, (m.get(v) ?? 0) + 1), new Map<number, number>()).values()]);
  const H = Math.min(150, Math.max(70, 52 + tallest * (r * 2 + 1.5)));
  let lo = Math.min(...nums);
  let hi = Math.max(...nums);
  if (lo === hi) {
    lo -= 1;
    hi += 1;
  }
  const pad = (hi - lo) * 0.06;
  lo -= pad;
  hi += pad;
  const X = (v: number) => 18 + ((v - lo) / (hi - lo)) * (W - 36);
  const axisY = H - (marked ? 34 : 22);
  const stacks = new Map<string, number>();
  const dots = nums.map((v) => {
    const k = String(v);
    const i = stacks.get(k) ?? 0;
    stacks.set(k, i + 1);
    return { x: X(v), y: axisY - r - 2 - i * (r * 2 + 1.5) };
  });
  const ticks = ticksOver(lo, hi, 5);
  return (
    <svg className="fig fig-dotplot" viewBox={`0 0 ${W} ${marked ? H : H - 12}`} role="img" aria-label={marked ? 'Dot plot with mean and median' : 'Dot plot of the data'}>
      <line x1={10} y1={axisY} x2={W - 10} y2={axisY} className="fig-axis" />
      {ticks.map((t) => (
        <g key={t}>
          <line x1={X(t)} y1={axisY} x2={X(t)} y2={axisY + 4} className="fig-axis" />
          <text x={X(t)} y={axisY + 14} textAnchor="middle" className="fig-tick">
            {tickText(t, ticks)}
          </text>
        </g>
      ))}
      {dots.map((d, i) => (
        <circle key={i} cx={d.x} cy={Math.max(6, d.y)} r={r} className="fig-dot" />
      ))}
      {marked && (
        <>
          <line x1={X(median)} y1={axisY - 2} x2={X(median)} y2={axisY + 22} className="fig-median" />
          <polygon points={`${X(mean)},${axisY + 18} ${X(mean) - 5},${axisY + 27} ${X(mean) + 5},${axisY + 27}`} className="fig-mean" />
          <text x={W - 10} y={H - 4} textAnchor="end" className="fig-key">
            <tspan className="fig-key-mean">▲ mean</tspan>
            <tspan dx={10} className="fig-key-median">
              | median
            </tspan>
          </text>
        </>
      )}
    </svg>
  );
}

export function niceStep(raw: number): number {
  const p = 10 ** Math.floor(Math.log10(raw || 1));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

/** Round numbers from `lo` to `hi`, in about `n` steps, however small or large they are. */
export function ticksOver(lo: number, hi: number, n: number): number[] {
  const step = niceStep((hi - lo || 1) / n);
  const out: number[] = [];
  for (let k = Math.ceil(lo / step - 1e-9); k <= hi / step + 1e-9 && out.length < 60; k++) out.push(Number((k * step).toPrecision(12)) || 0);
  return out;
}

/** A tick's number, with enough places to tell it from the next one. */
export function tickText(v: number, ticks: number[]): string {
  const step = ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : Math.abs(v);
  if (!v || step >= 0.001 || !step) return round(v, 3);
  if (step >= 1e-5) return round(v, Math.ceil(-Math.log10(step) - 1e-9));
  const [m, e] = Number(v.toPrecision(6)).toExponential().split('e');
  return `${m.replace('-', '−')}×10${[...String(Number(e))].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(c)] ?? '⁻').join('')}`;
}

/**
 * Terms in a row with the step between each pair, then the next term ghosted
 * in. Without `op` the steps stay hidden (for practice); `skip` puts a gap
 * before the last box, for "term n = ?".
 */
export function TermStrip({ terms, op, next, skip }: { terms: string[]; op?: string | string[]; next: string; skip?: boolean }) {
  const shown = terms.length > 6 ? [...terms.slice(0, 5), '…'] : terms;
  const sep = (key: string, j: number) => (op ? <span className="term-op">{typeof op === 'string' ? op : op[j]}</span> : <span key={key} className="term-op is-comma">,</span>);
  return (
    <div className="term-strip" aria-label={`Terms ${terms.join(', ')}, then ${next}`}>
      {shown.map((t, i) => (
        <span key={i} className="term-wrap">
          {i > 0 && t !== '…' && sep(`s${i}`, i - 1)}
          <span className={`term ${t === '…' ? 'is-gap' : ''}`}>{t}</span>
        </span>
      ))}
      <span className="term-wrap">
        {skip ? <span className="term-op is-skip">…</span> : sep('last', terms.length - 1)}
        <span className="term is-next">{next}</span>
      </span>
    </div>
  );
}

/** A small coordinate grid with labelled points, for slope problems. */
export function PointPlot({ points, note }: { points: [number, number][]; note?: string }) {
  const tidy = useTidyLabels();
  const W = 240;
  const H = 170;
  const xs = [0, ...points.map((p) => p[0])];
  const ys = [0, ...points.map((p) => p[1])];
  // A square-ish window around the points (and the origin), in whole units.
  let x0 = Math.floor(Math.min(...xs)) - 1;
  let x1 = Math.ceil(Math.max(...xs)) + 1;
  let y0 = Math.floor(Math.min(...ys)) - 1;
  let y1 = Math.ceil(Math.max(...ys)) + 1;
  const span = Math.max(x1 - x0, ((y1 - y0) * (W - 24)) / (H - 24));
  const cx = (x0 + x1) / 2;
  x0 = cx - span / 2;
  x1 = cx + span / 2;
  const unit = (W - 24) / span;
  const spanY = (H - 24) / unit;
  const cy = (y0 + y1) / 2;
  y0 = cy - spanY / 2;
  y1 = cy + spanY / 2;
  const X = (x: number) => 12 + (x - x0) * unit;
  const Y = (y: number) => 12 + (y1 - y) * unit;
  const step = niceStep(span / 8) || 1;
  const grid: number[] = [];
  for (let t = Math.ceil(x0 / step) * step; t <= x1 && grid.length < 200; t += step) grid.push(t);
  const gridY: number[] = [];
  for (let t = Math.ceil(y0 / step) * step; t <= y1 && gridY.length < 200; t += step) gridY.push(t);
  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : round(v, 2)).replace('-', '−');
  return (
    <svg ref={tidy} className="fig fig-plot" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Points ${points.map((p) => `(${fmt(p[0])}, ${fmt(p[1])})`).join(' and ')}`}>
      {grid.map((t) => (
        <line key={`x${t}`} x1={X(t)} y1={12} x2={X(t)} y2={H - 12} className="fig-grid" />
      ))}
      {gridY.map((t) => (
        <line key={`y${t}`} x1={12} y1={Y(t)} x2={W - 12} y2={Y(t)} className="fig-grid" />
      ))}
      {x0 <= 0 && x1 >= 0 && <line x1={X(0)} y1={12} x2={X(0)} y2={H - 12} className="fig-axis" />}
      {y0 <= 0 && y1 >= 0 && <line x1={12} y1={Y(0)} x2={W - 12} y2={Y(0)} className="fig-axis" />}
      {points.map(([x, y], i) => (
        <g key={i}>
          <circle cx={X(x)} cy={Y(y)} r={4} className="fig-dot" />
          <text x={X(x) + (X(x) > W - 70 ? -7 : 7)} y={Y(y) + (Y(y) < 24 ? 14 : -7)} textAnchor={X(x) > W - 70 ? 'end' : 'start'} className="fig-label">
            ({fmt(x)}, {fmt(y)})
          </text>
        </g>
      ))}
      {note && (
        <text x={W - 14} y={H - 16} textAnchor="end" className="fig-label is-unknown">
          {note}
        </text>
      )}
    </svg>
  );
}

/** A line as Ax + By = C. */
export interface PlotLine {
  A: number;
  B: number;
  C: number;
}

/** The line through two points, or null when they're the same point. */
export function lineThrough([x1, y1]: [number, number], [x2, y2]: [number, number]): PlotLine | null {
  if (x1 === x2 && y1 === y2) return null;
  const A = y2 - y1;
  const B = x1 - x2;
  return { A, B, C: A * x1 + B * y1 };
}

/** Where two lines cross, when they cross once. */
export function crossing(l: PlotLine, m: PlotLine): [number, number] | null {
  const d = l.A * m.B - m.A * l.B;
  if (Math.abs(d) < 1e-12) return null;
  return [(l.C * m.B - m.C * l.B) / d, (l.A * m.C - m.A * l.C) / d];
}

/** The plot's window: the origin, every point and each line's intercepts (within reason), padded, at least −5 to 5. */
export function plotWindow(points: [number, number][], lines: PlotLine[]) {
  const xs = [-5, 5, ...points.map((p) => p[0])];
  const ys = [-5, 5, ...points.map((p) => p[1])];
  for (const l of lines) {
    if (l.B !== 0 && Math.abs(l.C / l.B) <= 100) ys.push(l.C / l.B);
    if (l.A !== 0 && Math.abs(l.C / l.A) <= 100) xs.push(l.C / l.A);
  }
  const pad = (lo: number, hi: number) => Math.max(1, (hi - lo) * 0.1);
  const [xl, xh] = [Math.min(...xs), Math.max(...xs)];
  const [yl, yh] = [Math.min(...ys), Math.max(...ys)];
  return { x0: xl - pad(xl, xh), x1: xh + pad(xl, xh), y0: yl - pad(yl, yh), y1: yh + pad(yl, yh) };
}

/**
 * A live graph of what's been typed so far: points, and lines given as
 * Ax + By = C. Same units across and up, so slopes look like themselves.
 */
export function LinePlot({ points = [], lines = [], label }: { points?: [number, number][]; lines?: PlotLine[]; label: string }) {
  // useId has colons, which don't belong in a url(#…) reference.
  const tidy = useTidyLabels();
  const clip = `plot${useId().replace(/[^\w-]/g, '')}`;
  const W = 260;
  const H = 150;
  const P = 8;
  const win = plotWindow(points, lines);
  // Square units: widen whichever way is short.
  const unit = Math.min((W - 2 * P) / (win.x1 - win.x0), (H - 2 * P) / (win.y1 - win.y0));
  const cx = (win.x0 + win.x1) / 2;
  const cy = (win.y0 + win.y1) / 2;
  const x0 = cx - (W - 2 * P) / unit / 2;
  const x1 = cx + (W - 2 * P) / unit / 2;
  const y0 = cy - (H - 2 * P) / unit / 2;
  const y1 = cy + (H - 2 * P) / unit / 2;
  const X = (x: number) => P + (x - x0) * unit;
  const Y = (y: number) => P + (y1 - y) * unit;
  const step = niceStep((x1 - x0) / 10) || 1;
  const ticks = (lo: number, hi: number) => {
    const out: number[] = [];
    for (let t = Math.ceil(lo / step) * step; t <= hi && out.length < 200; t += step) out.push(Math.round(t / step) * step);
    return out;
  };
  const fmt = (v: number) => (Number.isInteger(v) ? String(v) : round(v, 2)).replace('-', '−');
  // Each line drawn well past the window; the clip trims it.
  const seg = (l: PlotLine) => {
    if (Math.abs(l.B) >= Math.abs(l.A)) {
      const [a, b] = [x0 - 1, x1 + 1];
      return [X(a), Y((l.C - l.A * a) / l.B), X(b), Y((l.C - l.A * b) / l.B)];
    }
    const [a, b] = [y0 - 1, y1 + 1];
    return [X((l.C - l.B * a) / l.A), Y(a), X((l.C - l.B * b) / l.A), Y(b)];
  };
  const axisY = Math.min(Math.max(Y(0), P), H - P);
  const axisX = Math.min(Math.max(X(0), P), W - P);
  return (
    <svg ref={tidy} className="fig fig-plot fig-live" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <defs>
        <clipPath id={clip}>
          <rect x={P} y={P} width={W - 2 * P} height={H - 2 * P} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        {ticks(x0, x1).map((t) => (
          <line key={`x${t}`} x1={X(t)} y1={P} x2={X(t)} y2={H - P} className="fig-grid" />
        ))}
        {ticks(y0, y1).map((t) => (
          <line key={`y${t}`} x1={P} y1={Y(t)} x2={W - P} y2={Y(t)} className="fig-grid" />
        ))}
        <line x1={P} y1={axisY} x2={W - P} y2={axisY} className="fig-axis" />
        <line x1={axisX} y1={P} x2={axisX} y2={H - P} className="fig-axis" />
        {lines.map((l, i) => {
          const [ax, ay, bx, by] = seg(l);
          return <line key={`l${i}`} x1={ax} y1={ay} x2={bx} y2={by} className={`fig-plot-line ${i ? 'is-second' : ''}`} />;
        })}
      </g>
      {/* A few numbers along the axes, so the scale can be read. */}
      {ticks(x0, x1)
        .filter((t, i) => t !== 0 && i % 2 === 0)
        .map((t) => (
          <text key={`tx${t}`} x={X(t)} y={Math.min(axisY + 10, H - 1)} textAnchor="middle" className="fig-tick-label">
            {fmt(t)}
          </text>
        ))}
      {ticks(y0, y1)
        .filter((t, i) => t !== 0 && i % 2 === 0)
        .map((t) => (
          <text key={`ty${t}`} x={Math.max(axisX - 3, 9)} y={Y(t) + 3} textAnchor="end" className="fig-tick-label">
            {fmt(t)}
          </text>
        ))}
      {points.map(([x, y], i) => (
        <g key={`p${i}`}>
          <circle cx={X(x)} cy={Y(y)} r={3.5} className="fig-dot" />
          <text x={X(x) + (X(x) > W - 70 ? -7 : 7)} y={Y(y) + (Y(y) < 24 ? 14 : -7)} textAnchor={X(x) > W - 70 ? 'end' : 'start'} className="fig-label">
            ({fmt(x)}, {fmt(y)})
          </text>
        </g>
      ))}
    </svg>
  );
}

/**
 * A live graph above a solver's boxes. It can't be typed on, so a click sends
 * the student to the boxes instead: the first empty one gets the cursor and a
 * glow, with a short note pointing down.
 */
export function LivePlot(props: { points?: [number, number][]; lines?: PlotLine[]; label: string }) {
  const [told, setTold] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const sendDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const form = e.currentTarget.closest('form');
    const boxes = [...(form?.querySelectorAll<HTMLInputElement>('input:not([type="hidden"]):not([disabled])') ?? [])];
    const target = boxes.find((b) => !b.value.trim()) ?? boxes[0];
    if (target) {
      target.focus();
      target.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      target.classList.remove('is-nudged');
      void target.offsetWidth; // restart the glow
      target.classList.add('is-nudged');
      setTimeout(() => target.classList.remove('is-nudged'), 1000);
    }
    setTold(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setTold(false), 2200);
  };
  return (
    <div className="live-plot" onClick={sendDown}>
      <LinePlot {...props} />
      <p className={`live-plot-note ${told ? 'is-shown' : ''}`} aria-live="polite">
        {told ? 'Type it in the boxes below ↓' : ''}
      </p>
    </div>
  );
}

type Pt2 = [number, number];
const sub2 =(a: Pt2, b: Pt2): Pt2 => [a[0] - b[0], a[1] - b[1]];
const unit2 = (a: Pt2): Pt2 => {
  const l = Math.hypot(a[0], a[1]) || 1;
  return [a[0] / l, a[1] / l];
};
const along = (p: Pt2, dir: Pt2, d: number): Pt2 => {
  const u = unit2(dir);
  return [p[0] + u[0] * d, p[1] + u[1] * d];
};

/**
 * A triangle with its three midpoints joined, lettered the way the problem
 * letters it. Mid i sits on the side across from corner i. Drawn from the real
 * angles when they're known (so a 98° corner looks like one), and the angle or
 * segment being asked for is marked in the accent.
 */
export function MidsegmentFigure({
  v,
  m,
  angles,
  angleLabels = [],
  sideLabels = [],
  segLabels = [],
  vertexLabels,
  midLabels,
  ask,
  shade,
}: {
  v: [string, string, string];
  m: [string, string, string];
  /** Angles in degrees at each corner, for the shape. */
  angles: [number, number, number];
  angleLabels?: (Label | null)[];
  /** Side lengths, drawn as dimension lines spanning the whole side so a value can't look like it belongs to half of it. */
  sideLabels?: (Label | null)[];
  segLabels?: (Label | null)[];
  /** The corner and midpoint letters, when they can be typed on the figure (otherwise v and m, as text). */
  vertexLabels?: Label[];
  midLabels?: Label[];
  /** An angle (one or three letters) or a segment (two letters) to mark. */
  ask?: string;
  /** A triangle (three letters) to highlight, like the one whose perimeter is asked for. */
  shade?: string;
}) {
  const W = 280;
  const H = 190;
  // Dimension lines sit outside the triangle, so leave them room.
  const PAD = sideLabels.some(Boolean) ? 44 : 26;
  // A value like 5x − 4 is wide, so on a slanted side it needs more room to stay off the midpoint's letter.
  const shownOf = (l: Label) => (l.edit ? l.edit.value || l.edit.placeholder || '?' : l.text);
  const halfOf = (l: Label) => Math.max(1.5, shownOf(l).length) * 3.8 + 7;
  const PADX = Math.max(PAD, ...sideLabels.map((l) => (l ? 30 + halfOf(l) : 0)));
  const rad = (d: number) => (d * Math.PI) / 180;
  // Corner 0 and 1 on a level base, corner 2 above (law of sines for its distance from corner 0).
  const b = Math.sin(rad(angles[1])) / Math.sin(rad(angles[2]));
  const raw: Pt2[] = [
    [0, 0],
    [1, 0],
    [b * Math.cos(rad(angles[0])), -b * Math.sin(rad(angles[0]))],
  ];
  const xs = raw.map((p) => p[0]);
  const ys = raw.map((p) => p[1]);
  const scale = Math.min((W - 2 * PADX) / (Math.max(...xs) - Math.min(...xs)), (H - 2 * PAD) / (Math.max(...ys) - Math.min(...ys)));
  const ox = (W - (Math.max(...xs) - Math.min(...xs)) * scale) / 2 - Math.min(...xs) * scale;
  const oy = (H - (Math.max(...ys) - Math.min(...ys)) * scale) / 2 - Math.min(...ys) * scale;
  const P = raw.map(([x, y]) => [ox + x * scale, oy + y * scale] as Pt2);
  const ends = (i: number): [number, number] => (i === 0 ? [1, 2] : i === 1 ? [0, 2] : [0, 1]);
  const M = [0, 1, 2].map((i) => {
    const [a, c] = ends(i);
    return [(P[a][0] + P[c][0]) / 2, (P[a][1] + P[c][1]) / 2] as Pt2;
  });
  const G: Pt2 = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];
  const at = (c: string): Pt2 | null => {
    const vi = v.indexOf(c);
    if (vi >= 0) return P[vi];
    const mi = m.indexOf(c);
    return mi >= 0 ? M[mi] : null;
  };

  const shadeLetters = (shade ?? '').toUpperCase().replace(/[^A-Z]/g, '');
  const shadePts = shadeLetters.length === 3 ? [...shadeLetters].map(at) : null;
  const shaded = shadePts?.every(Boolean) ? (shadePts as Pt2[]) : null;

  let mark: ReactNode = null;
  const letters = (ask ?? '').toUpperCase().replace(/[^A-Z]/g, '');
  if (letters.length === 2) {
    const [a, c] = [at(letters[0]), at(letters[1])];
    if (a && c) mark = <line x1={a[0]} y1={a[1]} x2={c[0]} y2={c[1]} className="fig-ask" />;
  } else if (letters.length === 1 || letters.length === 3) {
    let rays: [string, string, string] | null = null;
    if (letters.length === 3) rays = [letters[0], letters[1], letters[2]];
    else {
      const vi = v.indexOf(letters);
      const mi = m.indexOf(letters);
      if (vi >= 0) rays = [v[(vi + 1) % 3], letters, v[(vi + 2) % 3]];
      else if (mi >= 0) rays = [m[(mi + 1) % 3], letters, m[(mi + 2) % 3]];
    }
    const pts = rays?.map(at);
    if (pts && pts.every(Boolean)) {
      const [X, Y, Z] = pts as Pt2[];
      const t1 = Math.atan2(X[1] - Y[1], X[0] - Y[0]);
      let diff = Math.atan2(Z[1] - Y[1], Z[0] - Y[0]) - t1;
      while (diff <= -Math.PI) diff += 2 * Math.PI;
      while (diff > Math.PI) diff -= 2 * Math.PI;
      // A straight angle opens away from the triangle's middle.
      if (Math.abs(Math.abs(diff) - Math.PI) < 1e-6) {
        const toward = Math.atan2(G[1] - Y[1], G[0] - Y[0]) - t1;
        diff = Math.sin(toward) > 0 ? -Math.PI : Math.PI;
      }
      const r = 15;
      const t2 = t1 + diff;
      const mid = t1 + diff / 2;
      mark = (
        <>
          <path d={`M ${Y[0] + r * Math.cos(t1)} ${Y[1] + r * Math.sin(t1)} A ${r} ${r} 0 0 ${diff > 0 ? 1 : 0} ${Y[0] + r * Math.cos(t2)} ${Y[1] + r * Math.sin(t2)}`} className="fig-arc is-unknown" />
          <Tag x={Y[0] + 26 * Math.cos(mid)} y={Y[1] + 26 * Math.sin(mid)} label={{ text: '?', unknown: true }} />
        </>
      );
    }
  }

  return (
    <Fig W={W} H={H} className="fig-mid" label={`Triangle ${v.join('')} with midpoints ${m.join(', ')} joined`}>
      <polygon points={P.map((p) => p.join(',')).join(' ')} className="fig-shape" />
      <polygon points={M.map((p) => p.join(',')).join(' ')} className="fig-medial" />
      {shaded && <polygon points={shaded.map((p) => p.join(',')).join(' ')} className="fig-shade" />}
      {mark}
      {M.map((p, i) => (
        <circle key={`d${i}`} cx={p[0]} cy={p[1]} r={3} className="fig-dot" />
      ))}
      {P.map((p, i) => {
        const q = along(p, sub2(p, G), 12);
        return <Tag key={`v${i}`} x={q[0]} y={q[1]} label={vertexLabels?.[i] ?? { text: v[i] }} />;
      })}
      {M.map((p, i) => {
        const q = along(p, sub2(p, G), 12);
        return <Tag key={`m${i}`} x={q[0]} y={q[1]} label={midLabels?.[i] ?? { text: m[i] }} />;
      })}
      {angleLabels.map((l, i) => {
        if (!l) return null;
        const q = along(P[i], sub2(G, P[i]), 27);
        return <Tag key={`a${i}`} x={q[0]} y={q[1]} label={l} />;
      })}
      {sideLabels.map((l, i) => {
        if (!l) return null;
        // A dimension line: parallel to the side, outside it, corner to corner, the value in a gap in the middle.
        const [a, c] = ends(i);
        const d = unit2(sub2(P[c], P[a]));
        let nrm: Pt2 = [-d[1], d[0]];
        if ((M[i][0] - G[0]) * nrm[0] + (M[i][1] - G[1]) * nrm[1] < 0) nrm = [-nrm[0], -nrm[1]];
        const out = Math.max(30, 16 + 8 * Math.abs(nrm[0]) + 18 * Math.abs(nrm[1]) + halfOf(l) * Math.abs(nrm[0]));
        const A = along(P[a], nrm, out);
        const C = along(P[c], nrm, out);
        const mid: Pt2 = [(A[0] + C[0]) / 2, (A[1] + C[1]) / 2];
        const half = Math.min(Math.hypot(C[0] - A[0], C[1] - A[1]) / 2 - 8, halfOf(l));
        const g1 = along(mid, [-d[0], -d[1]], half);
        const g2 = along(mid, d, half);
        const tick = (p: Pt2) => <line x1={p[0] - nrm[0] * 5} y1={p[1] - nrm[1] * 5} x2={p[0] + nrm[0] * 5} y2={p[1] + nrm[1] * 5} className="fig-dim" />;
        return (
          <g key={`s${i}`}>
            <line x1={A[0]} y1={A[1]} x2={g1[0]} y2={g1[1]} className="fig-dim" />
            <line x1={g2[0]} y1={g2[1]} x2={C[0]} y2={C[1]} className="fig-dim" />
            {tick(A)}
            {tick(C)}
            <Tag x={mid[0]} y={mid[1]} label={l} />
          </g>
        );
      })}
      {segLabels.map((l, i) => {
        if (!l) return null;
        const [a, c] = ends(i);
        const p: Pt2 = [(M[a][0] + M[c][0]) / 2, (M[a][1] + M[c][1]) / 2];
        const q = along(p, sub2(P[i], p), 11);
        return <Tag key={`g${i}`} x={q[0]} y={q[1]} label={l} />;
      })}
    </Fig>
  );
}

/**
 * An isosceles triangle, vertex on top, marked the way the problem marks it:
 * matching arcs on the two marked angles, matching ticks on the two marked
 * sides (all three for equilateral). The letters are the problem's own, the
 * shape follows the base angle when it's known, and the side or angle being
 * asked for is drawn in the accent.
 */
export function IsoscelesFigure({
  v,
  apex,
  base,
  marked,
  pair,
  angleLabels = [],
  sideLabels = [],
  vertexLabels,
  ask,
}: {
  v: [string, string, string];
  /** The corner letters, when they can be typed on the figure (otherwise v, as text). */
  vertexLabels?: Label[];
  /** The corner on top: where the legs meet. */
  apex: number;
  /** Base angle in degrees, for the shape. */
  base: number;
  marked: 'angles' | 'sides' | 'all';
  /** The marked pair (corners, or sides by the corner across from them); null until picked. */
  pair: [number, number] | null;
  angleLabels?: (Label | null)[];
  sideLabels?: (Label | null)[];
  ask?: { kind: 'side' | 'angle'; i: number };
}) {
  const W = 280;
  const H = 190;
  const PAD = 30;
  const [left, right] = [0, 1, 2].filter((i) => i !== apex);
  const h = Math.tan((base * Math.PI) / 180);
  const scale = Math.min((W - 2 * PAD) / 2, (H - 2 * PAD) / h);
  const oy = (H + h * scale) / 2;
  const P: Pt2[] = [];
  P[left] = [W / 2 - scale, oy];
  P[right] = [W / 2 + scale, oy];
  P[apex] = [W / 2, oy - h * scale];
  const G: Pt2 = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];
  const ends = (i: number): [number, number] => (i === 0 ? [1, 2] : i === 1 ? [0, 2] : [0, 1]);
  const mid = (i: number): Pt2 => {
    const [a, c] = ends(i);
    return [(P[a][0] + P[c][0]) / 2, (P[a][1] + P[c][1]) / 2];
  };
  /** The way out of the triangle from side i. */
  const outward = (i: number): Pt2 => {
    const [a, c] = ends(i);
    const d = unit2(sub2(P[c], P[a]));
    const n: Pt2 = [-d[1], d[0]];
    const m = mid(i);
    return (m[0] - G[0]) * n[0] + (m[1] - G[1]) * n[1] < 0 ? [-n[0], -n[1]] : n;
  };
  const arc = (i: number, r: number, cls: string, key: string) => {
    const [a, c] = ends(i);
    const Y = P[i];
    const t1 = Math.atan2(P[a][1] - Y[1], P[a][0] - Y[0]);
    let diff = Math.atan2(P[c][1] - Y[1], P[c][0] - Y[0]) - t1;
    while (diff <= -Math.PI) diff += 2 * Math.PI;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    const t2 = t1 + diff;
    return <path key={key} d={`M ${Y[0] + r * Math.cos(t1)} ${Y[1] + r * Math.sin(t1)} A ${r} ${r} 0 0 ${diff > 0 ? 1 : 0} ${Y[0] + r * Math.cos(t2)} ${Y[1] + r * Math.sin(t2)}`} className={cls} />;
  };
  const tick = (i: number) => {
    const m = mid(i);
    const n = outward(i);
    return <line key={`t${i}`} x1={m[0] - n[0] * 6} y1={m[1] - n[1] * 6} x2={m[0] + n[0] * 6} y2={m[1] + n[1] * 6} className="fig-tick" />;
  };
  const markedAngles: number[] = marked === 'angles' && pair ? pair : [];
  const markedSides: number[] = marked === 'all' ? [0, 1, 2] : marked === 'sides' && pair ? pair : [];
  const askSide = ask?.kind === 'side' ? ask.i : -1;
  const askAngle = ask?.kind === 'angle' ? ask.i : -1;
  const angleLabel = (i: number): Label | null => (angleLabels[i] ? { ...angleLabels[i]!, unknown: i === askAngle } : i === askAngle ? { text: '?', unknown: true } : null);
  const sideLabel = (i: number): Label | null => (sideLabels[i] ? { ...sideLabels[i]!, unknown: i === askSide } : i === askSide ? { text: '?', unknown: true } : null);
  const what = marked === 'all' ? 'all three sides marked congruent' : pair ? (marked === 'angles' ? `angles ${v[pair[0]]} and ${v[pair[1]]} marked congruent` : 'two sides marked congruent') : 'isosceles';
  return (
    <Fig W={W} H={H} className="fig-iso" label={`Triangle ${v.join('')}, ${what}`}>
      <polygon points={P.map((p) => p.join(',')).join(' ')} className="fig-shape" />
      {askSide >= 0 && (() => {
        const [a, c] = ends(askSide);
        return <line x1={P[a][0]} y1={P[a][1]} x2={P[c][0]} y2={P[c][1]} className="fig-ask" />;
      })()}
      {markedAngles.map((i) => arc(i, 15, 'fig-arc', `m${i}`))}
      {askAngle >= 0 && arc(askAngle, markedAngles.includes(askAngle) ? 21 : 15, 'fig-arc is-unknown', 'ask')}
      {markedSides.map(tick)}
      {P.map((p, i) => {
        const q = along(p, sub2(p, G), 12);
        return <Tag key={`v${i}`} x={q[0]} y={q[1]} label={vertexLabels?.[i] ?? { text: v[i] }} />;
      })}
      {[0, 1, 2].map((i) => {
        const l = angleLabel(i);
        if (!l) return null;
        const q = along(P[i], sub2(G, P[i]), i === apex ? 34 : 36);
        return <Tag key={`a${i}`} x={q[0]} y={q[1]} label={l} />;
      })}
      {[0, 1, 2].map((i) => {
        const l = sideLabel(i);
        if (!l) return null;
        const m = mid(i);
        const n = outward(i);
        const q: Pt2 = [m[0] + n[0] * 15, m[1] + n[1] * 15];
        return <Tag key={`s${i}`} x={q[0]} y={q[1]} label={l} anchor={Math.abs(n[0]) < 0.3 ? 'middle' : n[0] > 0 ? 'start' : 'end'} />;
      })}
    </Fig>
  );
}

/**
 * Any triangle, drawn from its angles (corner 0 bottom left, 1 bottom right,
 * 2 on top), with each angle's value inside its corner. With `exterior`, the
 * base carries on past corner 1 and the exterior angle there gets an arc and
 * its value. The angle being asked for is drawn in the accent.
 */
export function AngleSumFigure({
  v,
  angles,
  angleLabels = [],
  vertexLabels,
  exterior,
  ask,
}: {
  v: [string, string, string];
  /** Degrees at each corner, for the shape. */
  angles: [number, number, number];
  angleLabels?: (Label | null)[];
  vertexLabels?: Label[];
  /** The exterior angle at corner 1: its label (null for an unlabeled one), or undefined for none. */
  exterior?: Label | null;
  ask?: number | 'ext';
}) {
  const W = 280;
  const H = 190;
  const PAD = 26;
  const rad = (d: number) => (d * Math.PI) / 180;
  const b = Math.sin(rad(angles[1])) / Math.sin(rad(angles[2]));
  const raw: Pt2[] = [
    [0, 0],
    [1, 0],
    [b * Math.cos(rad(angles[0])), -b * Math.sin(rad(angles[0]))],
  ];
  const withExt = exterior !== undefined;
  // The base carried on past corner 1, a little over a third of its length.
  const extRaw: Pt2 = [1.42, 0];
  const pts = withExt ? [...raw, extRaw] : raw;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const spanX = Math.max(...xs) - Math.min(...xs);
  const spanY = Math.max(...ys) - Math.min(...ys) || 1;
  const scale = Math.min((W - 2 * PAD) / spanX, (H - 2 * PAD) / spanY);
  const ox = (W - spanX * scale) / 2 - Math.min(...xs) * scale;
  const oy = (H - spanY * scale) / 2 - Math.min(...ys) * scale;
  const to = ([x, y]: Pt2): Pt2 => [ox + x * scale, oy + y * scale];
  const P = raw.map(to);
  const E = to(extRaw);
  const G: Pt2 = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];
  const arcPath = (Y: Pt2, A: Pt2, C: Pt2, r: number) => {
    const t1 = Math.atan2(A[1] - Y[1], A[0] - Y[0]);
    let diff = Math.atan2(C[1] - Y[1], C[0] - Y[0]) - t1;
    while (diff <= -Math.PI) diff += 2 * Math.PI;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    const t2 = t1 + diff;
    return { d: `M ${Y[0] + r * Math.cos(t1)} ${Y[1] + r * Math.sin(t1)} A ${r} ${r} 0 0 ${diff > 0 ? 1 : 0} ${Y[0] + r * Math.cos(t2)} ${Y[1] + r * Math.sin(t2)}`, mid: t1 + diff / 2 };
  };
  const others = (i: number) => [0, 1, 2].filter((k) => k !== i).map((k) => P[k]) as [Pt2, Pt2];
  const label = (i: number): Label | null => {
    const l = angleLabels[i];
    if (l) return { ...l, unknown: ask === i };
    return ask === i ? { text: '?', unknown: true } : null;
  };
  const extArc = withExt ? arcPath(P[1], E, P[2], 16) : null;
  const extLabel: Label | null = exterior ? { ...exterior, unknown: ask === 'ext' } : ask === 'ext' ? { text: '?', unknown: true } : null;
  const what = withExt ? `Triangle ${v.join('')} with an exterior angle at ${v[1]}` : `Triangle ${v.join('')}`;
  return (
    <Fig W={W} H={H} className="fig-tri" label={what}>
      {withExt && <line x1={P[1][0]} y1={P[1][1]} x2={E[0]} y2={E[1]} className="fig-shape" />}
      <polygon points={P.map((p) => p.join(',')).join(' ')} className="fig-shape" />
      {[0, 1, 2].map((i) => {
        const [A, C] = others(i);
        return <path key={`arc${i}`} d={arcPath(P[i], A, C, 13).d} className={`fig-arc ${ask === i ? 'is-unknown' : ''}`} />;
      })}
      {extArc && <path d={extArc.d} className={`fig-arc ${ask === 'ext' ? 'is-unknown' : ''}`} />}
      {P.map((p, i) => {
        const q = along(p, sub2(p, G), 12);
        return <Tag key={`v${i}`} x={q[0]} y={q[1]} label={vertexLabels?.[i] ?? { text: v[i] }} />;
      })}
      {[0, 1, 2].map((i) => {
        const l = label(i);
        if (!l) return null;
        const q = along(P[i], sub2(G, P[i]), 32);
        return <Tag key={`a${i}`} x={q[0]} y={q[1]} label={l} />;
      })}
      {extArc && extLabel && <Tag x={P[1][0] + 36 * Math.cos(extArc.mid)} y={P[1][1] + 36 * Math.sin(extArc.mid)} label={extLabel} />}
    </Fig>
  );
}

/**
 * A triangle on a coordinate grid with its three medians and the centroid
 * where they cross. Draws whatever is known so far: with fewer than three
 * corners, just the points. Same units across and up, so it looks like itself.
 */
export function CentroidPlot({
  v,
  g,
  corners,
  centroid,
  ask,
}: {
  v: [string, string, string];
  g: string;
  corners: ([number, number] | null)[];
  centroid: [number, number] | null;
  /** The point being found: the centroid, or a corner. */
  ask?: 'g' | number;
}) {
  const tidy = useTidyLabels();
  const W = 290;
  const H = 210;
  const PAD = 30;
  const known = [...corners, centroid].filter((p): p is [number, number] => !!p);
  const xs = known.length ? known.map((p) => p[0]) : [-5, 5];
  const ys = known.length ? known.map((p) => p[1]) : [-5, 5];
  let x0 = Math.min(...xs, 0) - 1;
  let x1 = Math.max(...xs, 0) + 1;
  let y0 = Math.min(...ys, 0) - 1;
  let y1 = Math.max(...ys, 0) + 1;
  const unit = Math.min((W - 2 * PAD) / (x1 - x0), (H - 2 * PAD) / (y1 - y0));
  // Centre the window, widening the short way so a unit is the same across and up.
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  x0 = cx - (W - 2 * PAD) / unit / 2;
  x1 = cx + (W - 2 * PAD) / unit / 2;
  y0 = cy - (H - 2 * PAD) / unit / 2;
  y1 = cy + (H - 2 * PAD) / unit / 2;
  const X = (x: number) => PAD + (x - x0) * unit;
  const Y = (y: number) => PAD + (y1 - y) * unit;
  const step = niceStep((x1 - x0) / 10) || 1;
  const lines = (lo: number, hi: number) => {
    const out: number[] = [];
    for (let t = Math.ceil(lo / step) * step; t <= hi && out.length < 200; t += step) out.push(Math.round(t * 1e6) / 1e6);
    return out;
  };
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : round(n, 2)).replace('-', '−');
  const full = corners.every(Boolean) ? (corners as [number, number][]) : null;
  const mid = (a: [number, number], b: [number, number]): [number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const mids = full ? [mid(full[1], full[2]), mid(full[0], full[2]), mid(full[0], full[1])] : [];
  const center: Pt2 = full ? [X((full[0][0] + full[1][0] + full[2][0]) / 3), Y((full[0][1] + full[1][1] + full[2][1]) / 3)] : [W / 2, H / 2];
  const label = (p: [number, number], name: string, unknown: boolean, away: Pt2) => {
    const P: Pt2 = [X(p[0]), Y(p[1])];
    const q = along(P, away, 15);
    const anchor: Anchor = q[0] < P[0] - 4 ? 'end' : q[0] > P[0] + 4 ? 'start' : 'middle';
    return (
      <text x={Math.min(W - 4, Math.max(4, q[0]))} y={Math.min(H - 6, Math.max(10, q[1]))} textAnchor={anchor} dominantBaseline="middle" className={`fig-label ${unknown ? 'is-unknown' : ''}`}>
        {name}({fmt(p[0])}, {fmt(p[1])})
      </text>
    );
  };
  const what = full ? `Triangle ${v.join('')} with its medians${centroid ? ` meeting at ${g}` : ''}` : 'A grid with the points typed so far';
  return (
    <svg ref={tidy} className="fig fig-plot fig-cen" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={what}>
      {lines(x0, x1).map((t) => (
        <line key={`x${t}`} x1={X(t)} y1={4} x2={X(t)} y2={H - 4} className={t === 0 ? 'fig-axis' : 'fig-grid'} />
      ))}
      {lines(y0, y1).map((t) => (
        <line key={`y${t}`} x1={4} y1={Y(t)} x2={W - 4} y2={Y(t)} className={t === 0 ? 'fig-axis' : 'fig-grid'} />
      ))}
      {full && <polygon points={full.map((p) => `${X(p[0])},${Y(p[1])}`).join(' ')} className="fig-shape" />}
      {full &&
        full.map((p, i) => (
          <g key={`m${i}`}>
            <line x1={X(p[0])} y1={Y(p[1])} x2={X(mids[i][0])} y2={Y(mids[i][1])} className="fig-dash" />
            <circle cx={X(mids[i][0])} cy={Y(mids[i][1])} r={2.2} className="fig-pt" />
          </g>
        ))}
      {corners.map((p, i) =>
        p ? (
          <g key={`c${i}`}>
            <circle cx={X(p[0])} cy={Y(p[1])} r={3.4} className={ask === i ? 'fig-dot' : 'fig-pt'} />
            {label(p, v[i], ask === i, sub2([X(p[0]), Y(p[1])], center))}
          </g>
        ) : null,
      )}
      {centroid && (
        <g>
          <circle cx={X(centroid[0])} cy={Y(centroid[1])} r={4} className="fig-dot" />
          {label(centroid, g, ask === 'g', [1, -0.9])}
        </g>
      )}
    </svg>
  );
}

/**
 * A triangle with its three medians crossing at the centroid, one of them
 * lettered: from corner 0 at the top down to the midpoint of the base. Its two
 * pieces are labelled on the left, the whole median on the right; the piece
 * being asked for is marked in the accent.
 */
export function MedianFigure({
  v,
  g,
  m,
  parts,
  vertexLabels,
  centroidLabel,
  midLabel,
  ask = [],
}: {
  v: [string, string, string];
  g: string;
  m: string;
  /** Corner to centroid, centroid to midpoint, the whole median: a label each (null for none). */
  parts: Record<'vg' | 'gm' | 'vm', Label | null>;
  vertexLabels?: Label[];
  centroidLabel?: Label;
  midLabel?: Label;
  ask?: ('vg' | 'gm' | 'vm')[];
}) {
  const W = 300;
  const H = 216;
  const P: [Pt2, Pt2, Pt2] = [
    [124, 26],
    [30, 184],
    [272, 184],
  ];
  const mid = (a: Pt2, b: Pt2): Pt2 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const M = mid(P[1], P[2]);
  const others = [mid(P[0], P[2]), mid(P[0], P[1])];
  const G: Pt2 = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];
  // Left of the median, going down it.
  const dir = unit2(sub2(M, P[0]));
  const left: Pt2 = [dir[1], -dir[0]];
  const off = (p: Pt2, d: number): Pt2 => [p[0] + left[0] * d, p[1] + left[1] * d];
  const vg = off(mid(P[0], G), 16);
  const gm = off(mid(G, M), 16);
  const vm = off(mid(P[0], M), -18);
  const tick = (a: Pt2, b: Pt2) => {
    const c = mid(a, b);
    return <line x1={c[0]} y1={c[1] - 5} x2={c[0]} y2={c[1] + 5} className="fig-mark" />;
  };
  const part = (k: 'vg' | 'gm' | 'vm') => (parts[k] ? { ...parts[k]!, unknown: ask.includes(k) || parts[k]!.unknown } : ask.includes(k) ? { text: '?', unknown: true } : null);
  const seg = (k: 'vg' | 'gm' | 'vm'): [Pt2, Pt2] => (k === 'vg' ? [P[0], G] : k === 'gm' ? [G, M] : [P[0], M]);
  return (
    <Fig W={W} H={H} className="fig-med" label={`Triangle ${v.join('')}: the median ${v[0]}${m} through the centroid ${g}`}>
      <polygon points={P.map((p) => p.join(',')).join(' ')} className="fig-shape" />
      {[1, 2].map((i) => (
        <line key={`o${i}`} x1={P[i][0]} y1={P[i][1]} x2={others[i - 1][0]} y2={others[i - 1][1]} className="fig-dash" />
      ))}
      <line x1={P[0][0]} y1={P[0][1]} x2={M[0]} y2={M[1]} className="fig-line" />
      {ask.filter((k) => k !== 'vm').map((k) => {
        const [a, b] = seg(k);
        return <line key={`ask${k}`} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className="fig-ask" />;
      })}
      {tick(P[1], M)}
      {tick(M, P[2])}
      <circle cx={M[0]} cy={M[1]} r={2.6} className="fig-pt" />
      <circle cx={G[0]} cy={G[1]} r={4} className="fig-dot" />
      {P.map((p, i) => {
        const q = along(p, sub2(p, G), 13);
        return <Tag key={`v${i}`} x={q[0]} y={q[1]} label={vertexLabels?.[i] ?? { text: v[i] }} />;
      })}
      <Tag x={G[0] - left[0] * 14 + 2} y={G[1] - left[1] * 14 - 6} label={centroidLabel ?? { text: g }} anchor="start" />
      <Tag x={M[0]} y={M[1] + 16} label={midLabel ?? { text: m }} />
      {(['vg', 'gm', 'vm'] as const).map((k) => {
        const l = part(k);
        const at = k === 'vg' ? vg : k === 'gm' ? gm : vm;
        return l ? <Tag key={k} x={at[0]} y={at[1]} label={l} anchor={k === 'vm' ? 'start' : 'end'} /> : null;
      })}
    </Fig>
  );
}
