import { useMemo } from 'react';
import { Play, Search } from 'lucide-react';
import { useWindowData, useWorkspace } from '../../state/store';
import { MathView } from '../ui/MathView';
import { LIBRARY, sheetFromDef } from '../../math/formula/library';
import { EMPTY_SHEET, equationMarkup, type FormulaSheet } from '../../math/formula/sheet';

interface Formula {
  name: string;
  m: string;
  note?: string;
  keywords?: string;
  /** The formula as the Formula window reads it, one line each, for "Use it". */
  run?: string[];
  /** Or a built-in library formula, with its units and assumptions. */
  def?: string;
}

/** The library's physics formulas, as formula sheet entries. */
const PHYSICS: Formula[] = LIBRARY.map((d) => ({
  name: d.name,
  m: d.equations.map((e) => equationMarkup(e, Object.keys(d.vars)) ?? e).join(',   '),
  note: d.assumptions.join(' ') || undefined,
  keywords: `${d.topic} physics ${Object.values(d.vars)
    .map((v) => v.meaning)
    .join(' ')}`,
  def: d.id,
}));

const TOPICS: { id: string; name: string; items: Formula[] }[] = [
  {
    id: 'lines',
    name: 'Lines',
    items: [
      { name: 'Slope', m: 'm = {y_2 - y_1/x_2 - x_1}', note: 'Rise over run. Undefined when x₁ = x₂.', keywords: 'gradient rise run', run: ['m = (y_2 - y_1)/(x_2 - x_1)'] },
      { name: 'Slope-intercept form', m: 'y = mx + b', note: 'm is the slope, b is where it crosses the y-axis.' },
      { name: 'Point-slope form', m: 'y - y_1 = m(x - x_1)' },
      { name: 'Standard form', m: 'Ax + By = C', note: 'Slope is −A/B; y-intercept is C/B.' },
      { name: 'Horizontal line', m: 'y = b', note: 'Slope 0.' },
      { name: 'Vertical line', m: 'x = a', note: 'Slope undefined.' },
      { name: 'Parallel and perpendicular', m: 'm_1 = m_2,   m_1 · m_2 = -1', note: 'Perpendicular slopes are negative reciprocals.' },
    ],
  },
  {
    id: 'coordinates',
    name: 'Coordinates',
    items: [
      { name: 'Distance', m: 'd = √{(x_2 - x_1)^2 + (y_2 - y_1)^2}', keywords: 'length between points', run: ['d = sqrt((x_2 - x_1)^2 + (y_2 - y_1)^2)'] },
      { name: 'Midpoint', m: 'M = ({x_1 + x_2/2}, {y_1 + y_2/2})' },
    ],
  },
  {
    id: 'algebra',
    name: 'Algebra',
    items: [
      { name: 'Distributive property', m: 'a(b + c) = ab + ac' },
      { name: 'Solving an equation', m: 'ax + b = cx + d  ⇒  x = {d - b/a - c}', note: 'Same move on both sides: x terms to one side, numbers to the other, then divide.', keywords: 'solve linear equation variables both sides balance' },
      { name: 'Difference of squares', m: 'a² - b² = (a + b)(a - b)' },
      { name: 'Exponent rules', m: 'aᵐ · aⁿ = aᵐ⁺ⁿ,   (aᵐ)ⁿ = aᵐⁿ', keywords: 'powers' },
      { name: 'Quadratic formula', m: 'x = {-b ± √{b^2 - 4ac}/2a}', keywords: 'roots quadratics' },
      { name: 'Discriminant', m: 'D = b^2 - 4ac', note: 'Positive: two real roots. Zero: one. Negative: none.', keywords: 'roots quadratics', run: ['D = b^2 - 4ac'] },
      { name: 'Vertex of a parabola', m: 'x = -{b/2a}' },
      { name: 'Perfect square', m: 'a^2 + 2ab + b^2 = (a + b)^2', keywords: 'factoring trinomial' },
      { name: 'AC method', m: 'pq = ac,   p + q = b', note: 'Split bx into px + qx, then group.', keywords: 'factoring trinomial' },
    ],
  },
  {
    id: 'stats',
    name: 'Statistics',
    items: [
      { name: 'Mean', m: 'mean = {"sum of the values"/"how many there are"}', keywords: 'average' },
      { name: 'Median', m: '"the middle value, once sorted"', note: 'With an even count, average the two middle values.' },
      { name: 'Mode', m: '"the value that shows up most"', note: 'There can be more than one, or none.' },
      { name: 'Range', m: 'range = max - min', keywords: 'spread' },
    ],
  },
  {
    id: 'sequences',
    name: 'Sequences',
    items: [
      { name: 'Arithmetic term', m: 'a_n = a_1 + (n - 1)d', keywords: 'common difference', run: ['a_n = a_1 + (n - 1)d'] },
      { name: 'Arithmetic sum', m: 'S_n = {n(a_1 + a_n)/2}', keywords: 'series' },
      { name: 'Geometric term', m: 'a_n = a_1 · r^{n-1}', keywords: 'common ratio', run: ['a_n = a_1 r^(n - 1)'] },
      { name: 'Geometric sum', m: 'S_n = {a_1(1 - r^n)/1 - r}', keywords: 'series' },
      { name: 'Infinite geometric sum', m: 'S = {a_1/1 - r}', note: 'Only when |r| < 1.', keywords: 'series converge' },
    ],
  },
  {
    id: 'geometry',
    name: 'Geometry',
    items: [
      { name: 'Pythagorean theorem', m: 'a^2 + b^2 = c^2', keywords: 'right triangle hypotenuse', run: ['a^2 + b^2 = c^2', 'a > 0', 'b > 0', 'c > 0'] },
      { name: 'Rectangle', m: 'A = lw,   P = 2l + 2w', keywords: 'area perimeter', run: ['A = l w', 'P = 2l + 2w'] },
      { name: 'Parallelogram', m: 'A = bh', keywords: 'area', run: ['A = b h'] },
      { name: 'Circle', m: 'A = πr^2,   C = 2πr', keywords: 'area circumference', run: ['A = π r^2', 'C = 2π r', 'r > 0'] },
      { name: 'Triangle area', m: 'A = {1/2}bh', run: ['A = 1/2 b h'] },
      { name: 'Trapezoid area', m: 'A = {1/2}(b_1 + b_2)h', run: ['A = 1/2 (b_1 + b_2) h'] },
      { name: 'SOH CAH TOA', m: 'sin θ = {opp/hyp},  cos θ = {adj/hyp},  tan θ = {opp/adj}', keywords: 'trig trigonometry' },
      { name: 'Midsegment theorem', m: 'DE ∥ BC,   DE = {1/2}BC', note: 'D and E are the midpoints of AB and AC.', keywords: 'midpoint midsegment medial triangle parallel' },
      { name: 'Triangle angle sum', m: '∠A + ∠B + ∠C = 180°', keywords: 'angles interior' },
      { name: 'Centroid', m: 'G = ({x_1 + x_2 + x_3/3}, {y_1 + y_2 + y_3/3})', note: 'Where the three medians cross: the average of the corners.', keywords: 'centroid medians balance point average vertices coordinates' },
      { name: 'Centroid on a median', m: 'AG = {2/3}AD,   AG = 2 · GD', note: 'The centroid is two-thirds of the way from the corner A to the midpoint D of the side across.', keywords: 'centroid median 2:1 ratio two thirds' },
      { name: 'Exterior angle theorem', m: '"exterior" ∠ = ∠A + ∠C', note: 'An exterior angle at B equals the two interior angles away from it, and makes 180° with ∠B.', keywords: 'exterior remote interior angles' },
      { name: 'Base angles theorem', m: 'AB = AC  ⇔  ∠B = ∠C', note: 'In an isosceles triangle, the angles across from the congruent sides are congruent, and the other way around.', keywords: 'isosceles base angles legs vertex congruent' },
      { name: 'Equilateral triangle', m: 'AB = BC = CA,   ∠A = ∠B = ∠C = 60°', keywords: 'equilateral equiangular' },
    ],
  },
  {
    id: 'physics',
    name: 'Physics',
    items: PHYSICS,
  },
];

/** Opens a formula in the Formula window, ready for values. */
function useIt(f: Formula, near: string) {
  const def = f.def ? LIBRARY.find((d) => d.id === f.def) : undefined;
  const sheet: FormulaSheet = def ? sheetFromDef(def) : { ...EMPTY_SHEET, lines: (f.run ?? []).join('\n') };
  useWorkspace.getState().openWindow('formula', { data: { ...sheet, ran: null, showWork: true, formulaId: null, ...(def?.assumptions.length ? { assumptions: def.assumptions } : {}) }, near });
}

export function ReferenceTool({ winId }: { winId: string }) {
  const [data, update] = useWindowData<{ topic: string; q: string }>(winId);
  const q = (data.q ?? '').trim().toLowerCase();
  const topic = data.topic ?? 'lines';

  const shown = useMemo(() => {
    if (q) {
      return TOPICS.flatMap((t) => t.items.filter((f) => `${f.name} ${f.note ?? ''} ${f.keywords ?? ''} ${t.name}`.toLowerCase().includes(q)));
    }
    return TOPICS.find((t) => t.id === topic)?.items ?? [];
  }, [q, topic]);

  return (
    <div className="ref">
      <label className="inv-search ref-search">
        <Search size={15} aria-hidden="true" />
        <span className="sr-only">Search formulas</span>
        <input type="search" value={data.q ?? ''} onChange={(e) => update({ q: e.target.value })} placeholder="Search formulas" />
      </label>
      {!q && (
        <div className="inv-chips" role="group" aria-label="Topics">
          {TOPICS.map((t) => (
            <button key={t.id} type="button" className="chip" aria-pressed={topic === t.id} onClick={() => update({ topic: t.id })}>
              {t.name}
            </button>
          ))}
        </div>
      )}
      <dl className="ref-list">
        {shown.map((f) => (
          <div key={f.name} className="ref-item">
            <dt>
              {f.name}
              {(f.run || f.def) && (
                <button type="button" className="btn btn-quiet btn-sm ref-use" onClick={() => useIt(f, winId)} title="Open it in the Formula window to plug in values">
                  <Play size={11} /> Use it
                </button>
              )}
            </dt>
            <dd>
              <MathView m={f.m} size="lg" />
              {f.note && <p className="muted small">{f.note}</p>}
            </dd>
          </div>
        ))}
        {shown.length === 0 && <p className="muted">No formula by that name. Perhaps you invented a new one.</p>}
      </dl>
    </div>
  );
}
