import type { Element } from '../elements';
import type { Lewis } from '../chem/lewis';
import type { IonicResult } from '../chem/ionic';

/**
 * Lewis diagrams as SVG: a covalent molecule laid out on a grid (bonds as
 * lines, lone pairs as dots), and an ionic compound as before and after the
 * electrons move (the metal's electrons, in the accent colour, end up on the
 * nonmetal).
 */

type Dir = [number, number];
const E: Dir = [1, 0];
const W: Dir = [-1, 0];
const N: Dir = [0, -1];
const S: Dir = [0, 1];
const DIAG: Dir[] = [
  [1, -1],
  [-1, 1],
  [-1, -1],
  [1, 1],
];
const CARD: Dir[] = [E, W, N, S];

const UNIT = 58;
const R = 13;

interface Placed {
  x: number;
  y: number;
}

/** Grid spots for each atom: the backbone runs across, outer atoms go up, down and to the free sides. */
function layout(l: Lewis): Placed[] {
  const n = l.atoms.length;
  const nbrs = l.atoms.map((_, i) => l.bonds.flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : [])));
  const pos: (Placed | null)[] = new Array(n).fill(null);
  const taken = new Set<string>();
  const key = (p: Placed) => `${p.x},${p.y}`;
  const root = nbrs.reduce((best, nb, i) => (nb.length > nbrs[best].length ? i : best), 0);
  pos[root] = { x: 0, y: 0 };
  taken.add('0,0');
  const queue: [number, Dir | null][] = [[root, null]];
  while (queue.length) {
    const [i, din] = queue.shift()!;
    const here = pos[i]!;
    // Inner atoms first (they continue the chain straight on), outer ones after.
    const kids = nbrs[i].filter((j) => !pos[j]).sort((a, b) => nbrs[b].length - nbrs[a].length);
    const order: Dir[] = din
      ? [din, ...CARD.filter((d) => d !== din && !(d[0] === -din[0] && d[1] === -din[1])), ...DIAG]
      : [E, W, N, S, ...DIAG];
    const chain = kids.some((j) => nbrs[j].length > 1);
    for (const j of kids) {
      const inner = nbrs[j].length > 1;
      // Outer atoms go up and down off a chain, so the chain itself stays straight; a lone centre (water) has them across.
      const dirs = !inner && din ? [...order.slice(1, 3), order[0], ...order.slice(3)] : !inner && chain ? [N, S, W, E, ...DIAG] : order;
      for (let step = 1; step < 4; step++) {
        const d = dirs.find((dd) => !taken.has(key({ x: here.x + dd[0] * step, y: here.y + dd[1] * step })));
        if (d) {
          const p = { x: here.x + d[0] * step, y: here.y + d[1] * step };
          pos[j] = p;
          taken.add(key(p));
          queue.push([j, d]);
          break;
        }
      }
      if (!pos[j]) {
        pos[j] = { x: here.x + 4, y: here.y + j };
        queue.push([j, E]);
      }
    }
  }
  return pos.map((p) => p ?? { x: 0, y: 0 });
}

/** Where an atom's lone pairs go: the free sides, opposite its bonds first. */
function loneSpots(i: number, pos: Placed[], l: Lewis, count: number): Dir[] {
  const used = l.bonds
    .flatMap((b) => (b.a === i ? [b.b] : b.b === i ? [b.a] : []))
    .map((j) => [Math.sign(pos[j].x - pos[i].x), Math.sign(pos[j].y - pos[i].y)] as Dir);
  const isUsed = (d: Dir) => used.some((u) => u[0] === d[0] && u[1] === d[1]);
  const opposite = used.length === 1 ? ([-used[0][0], -used[0][1]] as Dir) : null;
  const free = [...(opposite ? [opposite] : []), N, S, E, W, ...DIAG].filter((d, k, all) => !isUsed(d) && all.findIndex((x) => x[0] === d[0] && x[1] === d[1]) === k);
  return free.slice(0, count);
}

const fcText = (fc: number) => (fc === 0 ? '' : fc > 0 ? (fc === 1 ? '+' : `${fc}+`) : fc === -1 ? '−' : `${-fc}−`);

/** Two dots side by side, across the direction they sit in (or one, for a radical's lone electron). */
function Dots({ cx, cy, d, n }: { cx: number; cy: number; d: Dir; n: number }) {
  const len = Math.hypot(d[0], d[1]);
  const ux = d[0] / len;
  const uy = d[1] / len;
  const px = cx + ux * (R + 6);
  const py = cy + uy * (R + 6);
  const offs = n === 1 ? [0] : [-4, 4];
  return (
    <>
      {offs.map((o, k) => (
        <circle key={k} cx={px - uy * o} cy={py + ux * o} r={2.3} className="lw-dot" />
      ))}
    </>
  );
}

export function CovalentLewis({ lewis, label }: { lewis: Lewis; label: string }) {
  const pos = layout(lewis);
  const xs = pos.map((p) => p.x);
  const ys = pos.map((p) => p.y);
  const pad = 30;
  const minX = Math.min(...xs) * UNIT - pad;
  const minY = Math.min(...ys) * UNIT - pad;
  const w = (Math.max(...xs) - Math.min(...xs)) * UNIT + pad * 2;
  const h = (Math.max(...ys) - Math.min(...ys)) * UNIT + pad * 2;
  const at = (i: number) => ({ x: pos[i].x * UNIT, y: pos[i].y * UNIT });
  return (
    <svg className="lewis" viewBox={`${minX} ${minY} ${w} ${h}`} role="img" aria-label={label} style={{ maxWidth: w * 1.15 }}>
      {lewis.bonds.map((b, k) => {
        const p = at(b.a);
        const q = at(b.b);
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const d = Math.hypot(dx, dy);
        const ux = dx / d;
        const uy = dy / d;
        const offs = b.order === 1 ? [0] : b.order === 2 ? [-3.5, 3.5] : [-6, 0, 6];
        return offs.map((o, m) => <line key={`${k}-${m}`} className="lw-bond" x1={p.x + ux * R - uy * o} y1={p.y + uy * R + ux * o} x2={q.x - ux * R - uy * o} y2={q.y - uy * R + ux * o} />);
      })}
      {lewis.atoms.map((a, i) => {
        const { x, y } = at(i);
        const pairs = Math.floor(a.lone / 2);
        const single = a.lone % 2;
        const spots = loneSpots(i, pos, lewis, pairs + single);
        return (
          <g key={i}>
            <text x={x} y={y} className={`lw-sym ${a.el.z === 1 ? 'is-h' : ''}`} textAnchor="middle" dominantBaseline="central">
              {a.el.symbol}
            </text>
            {spots.map((d, k) => (
              <Dots key={k} cx={x} cy={y} d={d} n={k < pairs ? 2 : 1} />
            ))}
            {a.fc !== 0 && (
              <text x={x + R + 3} y={y - R + 2} className="lw-fc">
                {fcText(a.fc)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

/** Up to 8 dots around a symbol, one per side before pairing up (the way they're drawn in class). */
function DotAtom({ x, y, el, dots, moved = 0, bracket, charge }: { x: number; y: number; el: Element; dots: number; moved?: number; bracket?: boolean; charge?: string }) {
  const sides: Dir[] = [N, E, S, W];
  const per = sides.map((_, k) => (dots > k ? 1 : 0) + (dots > k + 4 ? 1 : 0));
  return (
    <g>
      {bracket && (
        <>
          <path className="lw-bracket" d={`M ${x - 24} ${y - 26} h -5 v 52 h 5`} />
          <path className="lw-bracket" d={`M ${x + 24} ${y - 26} h 5 v 52 h -5`} />
        </>
      )}
      <text x={x} y={y} className="lw-sym" textAnchor="middle" dominantBaseline="central">
        {el.symbol}
      </text>
      {sides.map((d, k) => (per[k] ? <Dots key={k} cx={x} cy={y} d={d} n={per[k]} /> : null))}
      {/* The electrons that moved (the metal's), redrawn in the accent colour on top. */}
      {moved > 0 && <MovedDots x={x} y={y} dots={dots} moved={moved} />}
      {charge && (
        <text x={x + (bracket ? 34 : 20)} y={y - 22} className="lw-charge">
          {charge}
        </text>
      )}
    </g>
  );
}

/**
 * One atom on its own, before bonding: its symbol and valence dots. Helium's two
 * sit together as a pair, since its one shell is full.
 */
export function AtomLewis({ el, dots, className = '' }: { el: Element; dots: number; className?: string }) {
  const n = Math.max(0, Math.min(dots, 8));
  return (
    <svg className={`lewis lewis-atom ${className}`} viewBox="0 0 64 64" role="img" aria-label={`Lewis dot structure of ${el.name.toLowerCase()}: ${n} valence electron${n === 1 ? '' : 's'}`}>
      {el.z === 2 ? (
        <>
          <text x={32} y={32} className="lw-sym" textAnchor="middle" dominantBaseline="central">
            {el.symbol}
          </text>
          <Dots cx={32} cy={32} d={E} n={2} />
        </>
      ) : (
        <DotAtom x={32} y={32} el={el} dots={n} />
      )}
    </svg>
  );
}

/** Marks which of an anion's dots came from the metal. */
function MovedDots({ x, y, dots, moved }: { x: number; y: number; dots: number; moved: number }) {
  // Dots go round N, E, S, W once, then again: the k-th dot's side and slot.
  const spots: { d: Dir; slot: number }[] = [];
  for (let k = 0; k < dots; k++) spots.push({ d: [N, E, S, W][k % 4], slot: k < 4 ? 0 : 1 });
  return (
    <>
      {spots.slice(dots - moved).map(({ d, slot }, k) => {
        const len = Math.hypot(d[0], d[1]);
        const ux = d[0] / len;
        const uy = d[1] / len;
        const both = dots > 4 + [N, E, S, W].indexOf(d);
        const o = both ? (slot === 0 ? -4 : 4) : 0;
        return <circle key={k} cx={x + ux * (R + 6) - uy * o} cy={y + uy * (R + 6) + ux * o} r={2.6} className="lw-dot is-moved" />;
      })}
    </>
  );
}

const sup = (n: number) => String(n).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
const chargeText = (c: number) => `${Math.abs(c) === 1 ? '' : sup(Math.abs(c))}${c > 0 ? '⁺' : '⁻'}`;

/** Before: neutral atoms with their valence dots. After: the ions, the metal's electrons now on the nonmetal. */
export function IonicLewis({ r, label }: { r: IonicResult; label: string }) {
  const atoms: { el: Element; metal: boolean }[] = [...Array.from({ length: r.cationCount }, () => ({ el: r.cation, metal: true })), ...Array.from({ length: r.anionCount }, () => ({ el: r.anion, metal: false }))];
  const gap = 78;
  const w = atoms.length * gap + 40;
  const full = r.anion.z === 1 ? 2 : 8;
  const takes = -r.anionCharge;
  return (
    <svg className="lewis is-ionic" viewBox={`0 0 ${w} 200`} role="img" aria-label={label} style={{ maxWidth: w * 1.1 }}>
      <text x={8} y={18} className="lw-caption">
        Before: atoms
      </text>
      {atoms.map((a, k) => (
        <DotAtom key={`b${k}`} x={40 + k * gap} y={58} el={a.el} dots={a.metal ? Math.min(r.cationCharge, 8) : full - takes} moved={a.metal ? Math.min(r.cationCharge, 8) : 0} />
      ))}
      <text x={8} y={118} className="lw-caption">
        After: ions
      </text>
      {atoms.map((a, k) => (
        <DotAtom
          key={`a${k}`}
          x={40 + k * gap}
          y={158}
          el={a.el}
          dots={a.metal ? 0 : full}
          moved={a.metal ? 0 : takes}
          bracket={!a.metal}
          charge={chargeText(a.metal ? r.cationCharge : r.anionCharge)}
        />
      ))}
    </svg>
  );
}
