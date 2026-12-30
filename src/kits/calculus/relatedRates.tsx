import { useState, type ReactNode } from 'react';
import type { Markup } from '../../math/markup';
import { askNum, askPick, fail, int, khan, n, np, num, pick, pn, stepList, type Inputs, type KitDef, type KitField, type KitOk } from '../kit';
import { Arrow } from '../figures';
import { Wave } from '../toys';
import { plain } from '../math/geo';
import { eqv, val } from './calc';
import { Scene, T } from '../science/sci';

/** Related rates: ladders, tanks, growing shapes, shadows, and two things moving apart. */

const D = (v: string): Markup => `{d${v}/dt}`;
const short = (v: number) => np(Number(v.toPrecision(3)));
const rate = (key: string, label: string): KitField => ({ kind: 'num', key, label });
const PLAN = ['Write one equation that joins the two things.', 'Differentiate both sides with respect to time.', 'Put the numbers in, only now.', 'Solve for the rate you want.'];
const EARLY = 'Don’t put the changing lengths in before you differentiate. They’d turn into plain numbers, and their rates would vanish.';
const UNITS = 'Any units work, as long as they all match.';
const wordy = (v: number, up: string, down: string) => (Math.abs(v) < 1e-12 ? 'It isn’t changing at that moment.' : v > 0 ? up : down);

function Moving({ label, start, lo, hi, say, note, children }: { label: string; start: number; lo: number; hi: number; say: (v: number) => string; note: (v: number) => string; children: (v: number) => ReactNode }) {
  const [v, set] = useState(start);
  const step = Number(((hi - lo) / 120).toPrecision(1));
  return (
    <div className="kit-live">
      {children(v)}
      <Wave label={label} value={v} min={lo} max={hi} step={step} onChange={(q) => set(Number(q.toFixed(8)))} format={say} tone="coral" />
      <p className="kit-note">{note(v)}</p>
    </div>
  );
}

// ─── Ladder ────────────────────────────────────────────────────────────

function ladder(i: Inputs): KitOk {
  const L = num(i, 'L', 'the ladder’s length', { above: 0 });
  const x = num(i, 'x', 'how far the bottom is from the wall', { above: 0 });
  const dx = num(i, 'dx', 'how fast the bottom slides');
  if (x >= L) fail('The bottom can’t be farther out than the ladder is long.', 'x');
  if (dx === 0) fail('The bottom has to be moving. Use a negative number for sliding in.', 'dx');
  const y = Math.sqrt(L * L - x * x);
  const [Y, dy, da] = [val(y), val((-x * dx) / y), val(-dx / y)];
  const { steps, add } = stepList();
  add('Join them with Pythagoras', `x^2 + y^2 = ${n(L)}^2`, 'The wall, the ground and the ladder make a right triangle.', 'eq');
  add('Differentiate with respect to time', `2x ${D('x')} + 2y ${D('y')} = 0`, 'Both x and y change, so each one brings its rate along. The ladder’s length never changes, so that side is 0.', 'diff');
  add('How high is the top right now?', `y = √{${n(L)}^2 - ${n(x)}^2} ${eqv(Y)}`, undefined, 'y');
  add('Get dy/dt alone', `${D('y')} = -{x/y} ${D('x')} = -{${n(x)}/${Y.m}}(${n(dx)})`);
  add('Work it out', `${D('y')} ${eqv(dy)}`, wordy(dy.v, 'Positive: the top is sliding up.', 'Negative: the top is sliding down.'), 'ans');
  return {
    ok: true, answer: `${D('y')} ${eqv(dy)}`, answerPlain: `dy/dt ${plain(eqv(dy))}`, answerSize: 'lg', steps, label: `Ladder ${np(L)} long, ${np(x)} from the wall`, caption: dy.v < 0 ? `The top is sliding down at ${short(-dy.v)} per unit of time.` : `The top is sliding up at ${short(dy.v)} per unit of time.`,
    details: [{ label: 'Height right now', value: Y.exact ? Y.m : n(y) }, { label: 'Angle with the ground changes at', value: `${n(da.v)} "rad per unit of time"` }],
    figure: (
      <Moving key={`${L},${x},${dx}`} label="Slide the bottom" start={x} lo={L * 0.05} hi={L * 0.98} say={(v) => `x = ${short(v)}`} note={(v) => { const h = Math.sqrt(L * L - v * v); return `The top is at ${short(h)}, moving ${dx > 0 ? 'down' : 'up'} at ${short(Math.abs((v * dx) / h))}. ${v > L * 0.9 ? 'Near the ground it really speeds up.' : ''}`.trim(); }}>
        {(v) => {
          const k = 130 / L;
          const h = Math.sqrt(L * L - v * v);
          const [X, Y0] = [70 + v * k, 152 - h * k];
          const s = Math.min(34, 9 + (14 * v) / h);
          return (
            <Scene label={`A ladder ${np(L)} long, ${short(v)} from the wall`} w={300} h={176}>
              <rect className="sci-body" x={56} y={10} width={14} height={142} />
              <path className="sci-line" d="M40,152 H270" />
              <path className="kit-curve" d={`M${X},152 L70,${Y0}`} style={{ strokeWidth: 4 }} />
              <Arrow x1={X + 4} y1={145} x2={X + 4 + 26 * Math.sign(dx)} y2={145} tone="coral" />
              <Arrow x1={82} y1={Y0} x2={82} y2={Y0 + s * Math.sign(dx)} tone="green" />
              <T x={70 + (v * k) / 2} y={169}>{`x = ${short(v)}`}</T>
              <T x={50} y={152 - (h * k) / 2} anchor="end">{`y = ${short(h)}`}</T>
              <T x={80 + (v * k) / 2} y={146 - (h * k) / 2} anchor="start">{np(L)}</T>
            </Scene>
          );
        }}
      </Moving>
    ),
    asks: [
      askPick({ id: 'eq', teach: 'First, find something that’s **always true** in the picture. The wall and the ground meet at a right angle.', prompt: 'Which equation joins x and y?', options: ['x² + y² = L²', 'x + y = L', 'xy = L'], why: 'Pythagoras: the ladder is the long side.', after: `x^2 + y^2 = ${n(L)}^2` }),
      askPick({ id: 'diff', teach: 'Now let time run. x and y are both changing, so by the chain rule each one brings a rate: the derivative of x² is **2x · dx/dt**.', prompt: 'What’s the derivative of L²?', options: ['0', '2L', '2L · dL/dt'], why: 'The ladder doesn’t stretch, so its length is just a number.', after: `2x ${D('x')} + 2y ${D('y')} = 0` }),
      askNum({ id: 'y', teach: 'You know x at this moment, but the equation needs y too.', prompt: 'How high is the top right now?', context: `y = √{${n(L)}^2 - ${n(x)}^2}`, answer: y, why: 'Pythagoras again.', after: `y ${eqv(Y)}` }),
      askNum({ id: 'ans', teach: 'Everything but dy/dt is known now.', prompt: 'What’s dy/dt?', context: `2(${n(x)})(${n(dx)}) + 2(${Y.m})${D('y')} = 0`, answer: dy.v, why: 'Move the first part over, then divide.', after: `${D('y')} ${eqv(dy)}` }),
    ],
    guide: { goal: 'How fast is the top moving, if the bottom slides?', idea: 'Two lengths joined by an equation have joined **rates** too. Differentiate the equation, and the rates fall out.', plan: PLAN, watch: [EARLY, 'Down is negative.'], check: `${UNITS} If the bottom slides out, the top has to come down.` },
  };
}

// ─── Cone tank ─────────────────────────────────────────────────────────

function cone(i: Inputs): KitOk {
  const R = num(i, 'R', 'the tank’s radius', { above: 0 });
  const H = num(i, 'H', 'the tank’s height', { above: 0 });
  const h = num(i, 'h', 'how deep the water is', { above: 0 });
  if (h > H) fail('The water can’t be deeper than the tank.', 'h');
  const back = i.c_cone === 'V';
  const given = back ? num(i, 'dh', 'how fast the level changes') : num(i, 'dV', 'how fast it fills');
  if (given === 0) fail('Something has to be changing. Use a negative number for draining.', back ? 'dh' : 'dV');
  const q = R / H;
  const r = q * h;
  const area = Math.PI * r * r;
  const ans = val(back ? given * area : given / area);
  const [Q, C, A] = [val(q), val((Math.PI * q * q) / 3), val(area)];
  const { steps, add } = stepList();
  add('Volume of the water', 'V = {1/3}πr^2 h', 'The water is a smaller cone inside the tank.', 'eq');
  add('Swap r for h', `{r/h} = {${n(R)}/${n(H)}}  →  r = ${Q.m === '1' ? '' : Q.m}h`, 'Similar triangles: the water has the same shape as the tank.', 'sim');
  add('Now it’s all in h', `V = ${C.exact ? C.m : n(C.v)} h^3`, 'One letter left, so there’s only one rate to deal with.');
  const three = val(Math.PI * q * q);
  add('Differentiate with respect to time', `${D('V')} = ${three.exact ? (three.m === 'π' ? 'π' : three.m) : n(three.v)} h^2 ${D('h')}`, undefined, 'diff');
  add('Put the numbers in', back ? `${D('V')} = (${A.exact ? A.m : n(A.v)})(${n(given)})` : `${n(given)} = (${A.exact ? A.m : n(A.v)}) ${D('h')}`, 'h² times the number in front is just the area of the water’s surface.', 'put');
  add('Work it out', `${D(back ? 'V' : 'h')} ${eqv(ans)}`, undefined, 'ans');
  const what = back ? 'dV/dt' : 'dh/dt';
  return {
    ok: true, answer: `${D(back ? 'V' : 'h')} ${eqv(ans)}`, answerPlain: `${what} ${plain(eqv(ans))}`, answerSize: 'lg', steps, label: `Cone tank, radius ${np(R)}, height ${np(H)}, water ${np(h)} deep`, caption: back ? `That’s how fast water is going ${ans.v > 0 ? 'in' : 'out'}.` : `The level is ${ans.v > 0 ? 'rising' : 'dropping'}.`,
    details: [{ label: 'Radius of the water’s surface', value: val(r).m }, { label: 'Water in it now', value: n((area * h) / 3) }],
    figure: (
      <Moving key={`${R},${H},${h},${given}`} label="Water depth" start={h} lo={H * 0.08} hi={H} say={(v) => `h = ${short(v)}`} note={(v) => { const a = Math.PI * (q * v) ** 2; const dv = back ? given * area : given; return `With the same flow, the level moves at ${short(Math.abs(dv / a))} here. ${v < H * 0.35 ? 'Narrow, so it moves fast.' : v > H * 0.8 ? 'Wide, so it moves slowly.' : ''}`.trim(); }}>
        {(v) => {
          const k = Math.min(132 / H, 105 / R);
          const [top, tip] = [166 - H * k, 166];
          const W = R * k;
          const w = q * v * k;
          const yw = tip - v * k;
          return (
            <Scene label={`Water ${short(v)} deep in a cone`} w={300} h={180}>
              <path className="sci-fill" d={`M${150 - w},${yw} L150,${tip} L${150 + w},${yw} A${w},${w * 0.17} 0 0 1 ${150 - w},${yw}`} />
              <ellipse className="sci-fill" cx={150} cy={yw} rx={w} ry={w * 0.17} />
              <path className="sci-line" fill="none" d={`M${150 - W},${top} L150,${tip} L${150 + W},${top}`} />
              <ellipse className="sci-line" fill="none" cx={150} cy={top} rx={W} ry={W * 0.17} />
              <Arrow x1={150} y1={yw} x2={150 + w} y2={yw} tone="coral" thin />
              <T x={150 + w / 2} y={yw - 6}>{`r = ${short(q * v)}`}</T>
              <T x={150 + W + 8} y={(top + tip) / 2} anchor="start">{np(H)}</T>
              <path className="kit-guide" data-tone="green" d={`M${150 - W - 10},${tip} V${yw}`} />
              <T x={150 - W - 16} y={(yw + tip) / 2 + 4} anchor="end">{`h = ${short(v)}`}</T>
            </Scene>
          );
        }}
      </Moving>
    ),
    asks: [
      askPick({ id: 'eq', teach: 'The water makes a **cone**, point down, inside the tank.', prompt: 'What’s its volume?', options: ['⅓πr²h', 'πr²h', '⁴⁄₃πr³'], why: 'A cone is a third of the cylinder around it.', after: 'V = {1/3}πr^2 h' }),
      askNum({ id: 'sim', teach: 'Two letters are changing, r and h. Get rid of one. The water is the **same shape** as the tank, so r ÷ h never changes.', prompt: 'What’s r ÷ h?', answer: q, why: `The tank’s radius over its height: ${np(R)} ÷ ${np(H)}.`, after: `r = ${Q.m === '1' ? '' : Q.m}h` }),
      askPick({ id: 'diff', teach: 'Now V is just a number times h³.', prompt: 'What’s the derivative of h³ with respect to time?', options: ['3h² · dh/dt', '3h²', 'dh/dt³'], why: 'Power rule, then the chain rule: h is changing too.', after: `${D('V')} = ${three.exact ? three.m : n(three.v)} h^2 ${D('h')}` }),
      askNum({ id: 'ans', teach: 'Only now do the numbers go in.', prompt: `What’s ${what}?`, context: back ? `${D('V')} = (${A.exact ? A.m : n(A.v)})(${n(given)})` : `${n(given)} = (${A.exact ? A.m : n(A.v)}) ${D('h')}`, answer: ans.v, why: back ? 'Multiply.' : 'Divide by the surface area.', after: `${D(back ? 'V' : 'h')} ${eqv(ans)}` }),
    ],
    guide: { goal: back ? 'How fast is water going in?' : 'How fast is the water level changing?', idea: 'Pour water into a cone at a steady rate, and the level shoots up at first, then slows down as the cone gets **wider**.', plan: ['Volume of the water.', 'Similar triangles, so only h is left.', 'Differentiate.', 'Numbers in, last.'], watch: [EARLY, 'Use the **water’s** radius, not the tank’s.'], check: 'Rate of volume = area of the surface × rate of the level. That works for any tank.' },
  };
}

// ─── Growing shapes ────────────────────────────────────────────────────

const SHAPES = {
  circle: { name: 'circle', r: 'r', big: 'A', what: 'area', f: 'πr^2', d: '2πr', D: (r: number) => 2 * Math.PI * r, V: (r: number) => Math.PI * r * r, wrong: ['πr · dr/dt', '2πr'] },
  sphere: { name: 'sphere', r: 'r', big: 'V', what: 'volume', f: '{4/3}πr^3', d: '4πr^2', D: (r: number) => 4 * Math.PI * r * r, V: (r: number) => (4 / 3) * Math.PI * r ** 3, wrong: ['4πr²', '⁴⁄₃πr² · dr/dt'] },
  square: { name: 'square', r: 's', big: 'A', what: 'area', f: 's^2', d: '2s', D: (r: number) => 2 * r, V: (r: number) => r * r, wrong: ['2s', 's · ds/dt'] },
  cube: { name: 'cube', r: 's', big: 'V', what: 'volume', f: 's^3', d: '3s^2', D: (r: number) => 3 * r * r, V: (r: number) => r ** 3, wrong: ['3s²', 's² · ds/dt'] },
} as const;
type Shape = keyof typeof SHAPES;

function grow(i: Inputs): KitOk {
  const id = (i.c_shape in SHAPES ? i.c_shape : 'circle') as Shape;
  const S = SHAPES[id];
  const side = S.r === 's';
  const r = num(i, 'r', side ? 'the side right now' : 'the radius right now', { above: 0 });
  const back = i.c_grow === 'r';
  const given = back ? num(i, 'dB', `how fast the ${S.what} changes`) : num(i, 'dr', `how fast the ${side ? 'side' : 'radius'} changes`);
  if (given === 0) fail('Something has to be changing. Use a negative number for shrinking.', back ? 'dB' : 'dr');
  const slope = val(S.D(r));
  const ans = val(back ? given / slope.v : given * slope.v);
  const { steps, add } = stepList();
  add('What joins them', `${S.big} = ${S.f}`, `The ${S.what} of a ${S.name}.`, 'eq');
  add('Differentiate with respect to time', `${D(S.big)} = ${S.d} ${D(S.r)}`, `The derivative, times ${side ? 'ds/dt' : 'dr/dt'}, because ${S.r} is changing too.`, 'diff');
  add(`At ${S.r} = ${n(r)}`, back ? `${n(given)} = (${slope.exact ? slope.m : n(slope.v)}) ${D(S.r)}` : `${D(S.big)} = (${slope.exact ? slope.m : n(slope.v)})(${n(given)})`, undefined, 'put');
  add('Work it out', `${D(back ? S.r : S.big)} ${eqv(ans)}`, undefined, 'ans');
  const w = back ? S.r : S.big;
  const spec = plain(S.d);
  return {
    ok: true, answer: `${D(w)} ${eqv(ans)}`, answerPlain: `d${w}/dt ${plain(eqv(ans))}`, answerSize: 'lg', steps, label: `A ${S.name} changing size, ${S.r} = ${np(r)}`, caption: back ? `The ${side ? 'side' : 'radius'} is ${ans.v > 0 ? 'growing' : 'shrinking'}.` : `The ${S.what} is ${ans.v > 0 ? 'growing' : 'shrinking'}.`,
    details: [{ label: `${S.what[0].toUpperCase()}${S.what.slice(1)} right now`, value: (() => { const v = val(S.V(r)); return v.exact && /π/.test(v.m) ? `${v.m} ≈ ${n(v.v)}` : v.m; })() }, ...(id === 'sphere' ? [{ label: 'Surface area changes at', value: n(8 * Math.PI * r * (back ? ans.v : given)) }] : [])],
    figure: (
      <Moving key={`${id}${r},${given}`} label={side ? 'Side' : 'Radius'} start={r} lo={r * 0.2} hi={r * 2} say={(v) => `${S.r} = ${short(v)}`} note={(v) => (back ? `At ${S.r} = ${short(v)}, the same ${short(Math.abs(given))} spreads over more edge: ${S.r} changes at ${short(Math.abs(given / S.D(v)))}.` : `At ${S.r} = ${short(v)}, the ${S.what} changes at ${short(Math.abs(given * S.D(v)))}.`)}>
        {(v) => {
          const k = 34 / r;
          const a = v * k;
          const grown = given > 0 ? 1 : -1;
          return (
            <Scene label={`A ${S.name} with ${S.r} = ${short(v)}`} w={300} h={156}>
              {side ? <><rect className="sci-fill" x={150 - a} y={78 - a} width={2 * a} height={2 * a} /><rect className="kit-curve" x={150 - a} y={78 - a} width={2 * a} height={2 * a} />{id === 'cube' && <path className="kit-curve" d={`M${150 - a},${78 - a} l${a * 0.35},${-a * 0.3} h${2 * a} l${-a * 0.35},${a * 0.3} m${a * 0.35},${-a * 0.3} v${2 * a} l${-a * 0.35},${a * 0.3}`} style={{ strokeWidth: 1.6 }} />}</> : <><circle className="sci-fill" cx={150} cy={78} r={a} /><circle className="kit-curve" cx={150} cy={78} r={a} />{id === 'sphere' && <ellipse className="kit-curve is-dash" cx={150} cy={78} rx={a} ry={a * 0.28} style={{ strokeWidth: 1.4 }} />}</>}
              {side ? <Arrow x1={150 - a} y1={78 + a * 0.55} x2={150 + a} y2={78 + a * 0.55} tone="ink" thin /> : <Arrow x1={150} y1={78} x2={150 + a} y2={78} tone="ink" thin />}
              <T x={side ? 150 : 150 + a / 2} y={side ? 78 + a * 0.55 - 6 : 72}>{`${S.r} = ${short(v)}`}</T>
              {[-1, 1].map((d) => <Arrow key={d} x1={150 + d * (a + (id === 'cube' && d > 0 ? a * 0.35 : 0) + (grown > 0 ? 5 : 25))} y1={40} x2={150 + d * (a + (id === 'cube' && d > 0 ? a * 0.35 : 0) + (grown > 0 ? 25 : 5))} y2={40} tone="coral" />)}
            </Scene>
          );
        }}
      </Moving>
    ),
    asks: [
      askPick({ id: 'eq', teach: `Start with the formula that joins the ${S.what} to ${S.r}.`, prompt: `What’s the ${S.what} of a ${S.name}?`, options: [plain(S.f), ...(side ? ['4s', '6s²'] : ['2πr', '4πr²'])], why: 'That’s the one to differentiate.', after: `${S.big} = ${S.f}` }),
      askPick({ id: 'diff', teach: 'Differentiate both sides **with respect to time**.', prompt: `What’s d${S.big}/dt?`, options: [`${spec} · d${S.r}/dt`, ...S.wrong], why: 'The usual derivative, times how fast the inside is changing.', after: `${D(S.big)} = ${S.d} ${D(S.r)}` }),
      askNum({ id: 'put', teach: 'Put today’s size in.', prompt: `What’s ${spec} when ${S.r} = ${np(r)}?`, answer: slope.v, why: 'Just work it out.', after: `${S.d} ${eqv(slope)}` }),
      askNum({ id: 'ans', teach: back ? 'You know the left side, so divide.' : 'Multiply by the rate you know.', prompt: `So what’s d${w}/dt?`, answer: ans.v, why: back ? 'Divide both sides.' : 'Multiply.', after: `${D(w)} ${eqv(ans)}` }),
    ],
    guide: { goal: `How fast does the ${back ? (side ? 'side' : 'radius') : S.what} change?`, idea: `A bigger ${S.name} has more edge to grow from. So the **same** change in ${S.r} makes a **bigger** change in ${S.what}.`, plan: ['The formula.', 'Differentiate with respect to time.', 'Put the numbers in.', 'Solve.'], watch: ['The rate changes as it grows: this answer is for this moment only.'], check: UNITS },
  };
}

// ─── Shadow ────────────────────────────────────────────────────────────

function shadow(i: Inputs): KitOk {
  const L = num(i, 'lamp', 'the light’s height', { above: 0 });
  const p = num(i, 'p', 'the person’s height', { above: 0 });
  const v = num(i, 'v', 'the walking speed');
  if (p >= L) fail('The light has to be higher than the person.', 'lamp');
  if (v === 0) fail('They have to be walking. Use a negative number for walking towards the light.', 'v');
  const k = p / (L - p);
  const [K, ds, tip] = [val(k), val(k * v), val(v + k * v)];
  const { steps, add } = stepList();
  add('Two similar triangles', `{${n(p)}/s} = {${n(L)}/x + s}`, 'x is how far they’ve walked, s is the shadow. The small triangle fits inside the big one.', 'eq');
  add('Solve for s', `${n(p)}(x + s) = ${n(L)}s  →  s = ${K.m === '1' ? '' : K.exact ? K.m : n(k)}x`, 'Cross-multiply and collect the s’s.', 'k');
  add('Differentiate with respect to time', K.m === '1' ? `${D('s')} = ${D('x')} = ${n(v)}` : `${D('s')} = ${K.exact ? K.m : n(k)} ${D('x')} = ${K.exact ? K.m : n(k)}(${n(v)})`);
  add('The shadow’s length', `${D('s')} ${eqv(ds)}`, 'How fast the shadow itself gets longer.', 'ds');
  add('The tip of the shadow', `${D('x')} + ${D('s')} = ${n(v)} + ${pn(ds.v)} ${eqv(tip)}`, 'The tip moves along with the person, and the shadow grows on top of that.', 'tip');
  return {
    ok: true, answer: `${D('s')} ${eqv(ds)},  "tip" ${eqv(tip)}`, answerPlain: `ds/dt ${plain(eqv(ds))}, tip ${plain(eqv(tip))}`, answerSize: 'lg', steps, label: `Shadow of someone ${np(p)} tall under a light ${np(L)} high`, caption: `The shadow ${v > 0 ? 'grows' : 'shrinks'} at ${short(Math.abs(ds.v))}, and its tip moves at ${short(Math.abs(tip.v))}. It doesn’t matter where they are.`,
    details: [],
    figure: (
      <Moving key={`${L},${p},${v}`} label="Walk" start={L * 0.8} lo={L * 0.1} hi={L * 1.8} say={(q) => `x = ${short(q)}`} note={(q) => `The shadow is ${short(k * q)} long. The speeds stay the same the whole way.`}>
        {(q) => {
          const u = Math.min(130 / L, 236 / (L * 1.8 * (1 + k)));
          const g = 156;
          const [px, sx] = [30 + q * u, 30 + q * (1 + k) * u];
          const head = Math.max(2.5, p * u * 0.11);
          return (
            <Scene label={`Someone ${short(q)} from the light, with a shadow ${short(k * q)} long`} w={300} h={178}>
              <path className="sci-line" d="M14,156 H292" />
              <path className="sci-line" d={`M30,${g} V${g - L * u}`} style={{ strokeWidth: 3 }} />
              <circle cx={30} cy={g - L * u} r={6} className="kit-dot" data-tone="coral" />
              <path className="kit-guide" data-tone="coral" d={`M30,${g - L * u} L${sx},${g}`} />
              <path className="kit-curve" data-tone="ink" d={`M${px},${g} H${sx}`} style={{ strokeWidth: 6 }} />
              <g className="sci-person"><circle cx={px} cy={g - p * u + head} r={head} /><path d={`M${px - head},${g} V${g - p * u + 2.4 * head + head} a${head},${head} 0 0 1 ${2 * head},0 V${g} Z`} /></g>
              <T x={(30 + px) / 2} y={172}>{`x = ${short(q)}`}</T>
              <T x={(px + sx) / 2} y={172}>{`s = ${short(k * q)}`}</T>
              <T x={42} y={g - L * u + 4} anchor="start">{np(L)}</T>
            </Scene>
          );
        }}
      </Moving>
    ),
    asks: [
      askPick({ id: 'eq', teach: 'The light, the head and the tip of the shadow are on **one straight line**. That makes a small triangle inside a big one, with the same angles.', prompt: `The person is ${np(p)} tall with shadow s. The light is ${np(L)} tall. What’s its triangle’s base?`, options: ['x + s', 'x', 's'], why: 'From the lamp post all the way to the tip.', after: `{${n(p)}/s} = {${n(L)}/x + s}` }),
      askNum({ id: 'k', teach: `Cross-multiply, and get s alone: ${np(p)}x = ${np(L - p)}s.`, prompt: 's is what number times x?', answer: k, why: `${np(p)} ÷ ${np(L - p)}`, after: `s = ${K.exact ? K.m : n(k)}x` }),
      askNum({ id: 'ds', teach: 'Differentiate: ds/dt is that same number times dx/dt.', prompt: 'How fast does the shadow’s length change?', answer: ds.v, slip: [[tip.v, 'That’s how fast the tip moves. The question is about the shadow’s length.']], why: 'That number, times the walking speed.', after: `${D('s')} ${eqv(ds)}` }),
      askNum({ id: 'tip', teach: 'The tip is at x + s, so add both rates.', prompt: 'How fast does the tip move along the ground?', answer: tip.v, slip: [[ds.v, 'That’s only the shadow getting longer. The person is moving too.']], why: 'Walking speed plus the shadow’s growth.', after: `"tip" ${eqv(tip)}` }),
    ],
    guide: { goal: 'How fast does the shadow grow, and how fast does its tip move?', idea: 'The light, the head and the shadow’s tip always line up. That gives two **similar triangles**, one inside the other.', plan: ['Similar triangles.', 'Get s alone.', 'Differentiate.', 'For the tip, add the walking speed.'], watch: ['The shadow’s length and its **tip** are two different questions.'], check: 'The tip always moves faster than the person.' },
  };
}

// ─── Two movers ────────────────────────────────────────────────────────

function apart(i: Inputs): KitOk {
  const [a, b] = [num(i, 'a', 'how far east the first one is', { min: 0 }), num(i, 'b', 'how far north the second one is', { min: 0 })];
  const [da, db] = [num(i, 'da', 'the first one’s speed'), num(i, 'db', 'the second one’s speed')];
  if (a === 0 && b === 0) fail('They’re both at the corner. Give at least one a distance.', 'a');
  const z = Math.hypot(a, b);
  const [Z, dz] = [val(z), val((a * da + b * db) / z)];
  const { steps, add } = stepList();
  add('Join them with Pythagoras', 'z^2 = x^2 + y^2', 'One goes along x, the other along y, and z is straight between them.', 'eq');
  add('Differentiate with respect to time', `2z ${D('z')} = 2x ${D('x')} + 2y ${D('y')}`, 'The 2s cancel, so you can drop them.', 'diff');
  add('How far apart right now?', `z = √{${n(a)}^2 + ${n(b)}^2} ${eqv(Z)}`, undefined, 'z');
  add('Put the numbers in', `${D('z')} = {${n(a)}(${n(da)}) + ${n(b)}(${n(db)})/${Z.exact && !/[{√]/.test(Z.m) ? Z.m : n(z)}}`);
  add('Work it out', `${D('z')} ${eqv(dz)}`, wordy(dz.v, 'Positive: they’re getting farther apart.', 'Negative: they’re getting closer.'), 'ans');
  return {
    ok: true, answer: `${D('z')} ${eqv(dz)}`, answerPlain: `dz/dt ${plain(eqv(dz))}`, answerSize: 'lg', steps, label: `Two movers, ${np(a)} and ${np(b)} from the corner`, caption: wordy(dz.v, 'They’re getting farther apart.', 'They’re getting closer.'),
    details: [{ label: 'Distance apart now', value: Z.exact && /√/.test(Z.m) ? `${Z.m} ≈ ${n(z)}` : n(z) }],
    figure: (() => {
      const speed = Math.max(Math.abs(da), Math.abs(db), 1e-9);
      const span = (z * 0.8) / speed;
      return (
        <Moving key={`${a},${b},${da},${db}`} label="Time" start={0} lo={-span / 2} hi={span} say={(t) => (Math.abs(t) < span / 300 ? 'now' : `${t > 0 ? '+' : '−'}${short(Math.abs(t))}`)} note={(t) => { const [X, Y] = [a + da * t, b + db * t]; const w = Math.hypot(X, Y); return `${short(w)} apart, changing at ${w > 1e-9 ? short((X * da + Y * db) / w) : '0'}.`; }}>
          {(t) => {
            const all = [0, a, a + da * span, a - (da * span) / 2];
            const ally = [0, b, b + db * span, b - (db * span) / 2];
            const [x0, x1, y0, y1] = [Math.min(...all), Math.max(...all), Math.min(...ally), Math.max(...ally)];
            const u = Math.min(230 / Math.max(x1 - x0, 1e-9), 132 / Math.max(y1 - y0, 1e-9));
            const ox = 150 - ((x0 + x1) / 2) * u;
            const oy = 86 + ((y0 + y1) / 2) * u;
            const [X, Y] = [ox + (a + da * t) * u, oy - (b + db * t) * u];
            const arrow = (d: number) => (Math.abs(d) / speed) * 30 * Math.sign(d);
            return (
              <Scene label="Two movers and the line between them" w={300} h={172}>
                <path className="sci-line" d={`M8,${oy} H292 M${ox},6 V166`} style={{ opacity: 0.5 }} />
                <path className="kit-guide" data-tone="accent" d={`M${X},${oy} L${ox},${Y}`} />
                <T x={(X + ox) / 2 + 10} y={(oy + Y) / 2 - 6} anchor="start">{`z = ${short(Math.hypot(a + da * t, b + db * t))}`}</T>
                {da !== 0 && <Arrow x1={X} y1={oy} x2={X + arrow(da)} y2={oy} tone="coral" />}
                {db !== 0 && <Arrow x1={ox} y1={Y} x2={ox} y2={Y - arrow(db)} tone="green" />}
                <circle className="kit-dot" data-tone="coral" cx={X} cy={oy} r={6} />
                <circle className="kit-dot" data-tone="green" cx={ox} cy={Y} r={6} />
              </Scene>
            );
          }}
        </Moving>
      );
    })(),
    asks: [
      askPick({ id: 'eq', teach: 'One goes east, the other north. The line between them is the long side of a **right triangle**.', prompt: 'What joins x, y and z?', options: ['z² = x² + y²', 'z = x + y', 'z = xy'], why: 'Pythagoras.', after: 'z^2 = x^2 + y^2' }),
      askPick({ id: 'diff', teach: 'All three lengths are changing.', prompt: 'What’s the derivative of z² with respect to time?', options: ['2z · dz/dt', '2z', '0'], why: 'z is changing, so its rate comes along.', after: `z ${D('z')} = x ${D('x')} + y ${D('y')}` }),
      askNum({ id: 'z', teach: 'You need z at this moment.', prompt: 'How far apart are they right now?', answer: z, why: 'Pythagoras with today’s numbers.', after: `z ${eqv(Z)}` }),
      askNum({ id: 'ans', teach: 'Now only dz/dt is left.', prompt: 'What’s dz/dt?', context: `${n(z)} ${D('z')} = ${n(a)}(${n(da)}) + ${n(b)}(${n(db)})`, answer: dz.v, slip: [[Math.hypot(da, db), 'Speeds don’t join up like that unless they both started at the corner. Use the equation.']], why: 'Work out the right side, then divide by z.', after: `${D('z')} ${eqv(dz)}` }),
    ],
    guide: { goal: 'How fast is the distance between them changing?', idea: 'The two paths meet at a right angle, so the gap between them is a **hypotenuse** that keeps changing.', plan: PLAN, watch: ['Moving **towards** the corner is a negative rate.', EARLY], check: `${UNITS} The gap can’t change faster than the two speeds added together.` },
  };
}

const kit: KitDef = {
  modes: [
    { id: 'ladder', label: 'Ladder', title: 'A ladder sliding down a wall', solve: ladder, fields: [{ kind: 'num', key: 'L', label: 'Ladder length' }, { kind: 'num', key: 'x', label: 'Bottom to wall' }, rate('dx', 'Bottom slides at')], examples: [{ L: '10', x: '6', dx: '2' }, { L: '13', x: '5', dx: '3' }, { L: '25', x: '7', dx: '-2' }], make: (r) => { const [a, b, c] = pick(r, [[3, 4, 5], [5, 12, 13], [8, 15, 17], [7, 24, 25]] as const); const k = c > 13 ? 1 : int(r, 1, 3); return { L: String(c * k), x: String((r() < 0.5 ? a : b) * k), dx: String(int(r, 1, 4)) }; } },
    { id: 'cone', label: 'Tank', title: 'Water in a cone', solve: cone, fields: (i) => [{ kind: 'choice', key: 'c_cone', label: 'Find', options: [{ id: 'h', label: 'how fast the level moves' }, { id: 'V', label: 'how fast it fills' }] }, { kind: 'num', key: 'R', label: 'Tank radius' }, { kind: 'num', key: 'H', label: 'Tank height' }, { kind: 'num', key: 'h', label: 'Water depth now' }, i.c_cone === 'V' ? rate('dh', 'Level moves at') : rate('dV', 'Fills at')], examples: [{ R: '4', H: '10', h: '5', dV: '2' }, { R: '3', H: '9', h: '6', dV: '-5' }, { R: '2', H: '6', h: '3', dh: '0.5', c_cone: 'V' }], make: (r, c) => { const [R, k] = [int(r, 2, 6), int(r, 2, 3)]; const H = R * k; return { R: String(R), H: String(H), h: String(int(r, 2, H - 1)), ...(c.c_cone === 'V' ? { dh: pick(r, ['0.5', '0.2', '1']) } : { dV: String(int(r, 2, 12)) }) }; } },
    { id: 'grow', label: 'Growing shape', title: 'Circles, balloons, squares and cubes', solve: grow, fields: (i) => { const S = SHAPES[(i.c_shape in SHAPES ? i.c_shape : 'circle') as Shape]; const side = S.r === 's'; return [{ kind: 'choice', key: 'c_shape', label: 'Shape', options: [{ id: 'circle', label: 'circle' }, { id: 'sphere', label: 'sphere' }, { id: 'square', label: 'square' }, { id: 'cube', label: 'cube' }] }, { kind: 'choice', key: 'c_grow', label: 'Find the rate of', options: [{ id: 'B', label: 'area or volume' }, { id: 'r', label: 'radius or side' }] }, { kind: 'num', key: 'r', label: side ? 'Side now' : 'Radius now' }, i.c_grow === 'r' ? rate('dB', `${S.what === 'area' ? 'Area' : 'Volume'} changes at`) : rate('dr', `${side ? 'Side' : 'Radius'} changes at`)]; }, examples: [{ r: '10', dr: '3', c_shape: 'circle' }, { r: '5', dB: '100', c_shape: 'sphere', c_grow: 'r' }, { r: '4', dr: '-0.5', c_shape: 'cube' }], make: (r, c) => ({ r: String(int(r, 2, 12)), ...(c.c_grow === 'r' ? { dB: String(5 * int(r, 2, 20)) } : { dr: String(int(r, 1, 5)) }) }) },
    { id: 'shadow', label: 'Shadow', title: 'Walking away from a light', solve: shadow, fields: [{ kind: 'num', key: 'lamp', label: 'Light height' }, { kind: 'num', key: 'p', label: 'Person height' }, rate('v', 'Walks at')], examples: [{ lamp: '15', p: '6', v: '5' }, { lamp: '18', p: '6', v: '3' }, { lamp: '4', p: '1.6', v: '-1.2' }], make: (r) => ({ lamp: String(int(r, 12, 20)), p: String(int(r, 4, 6)), v: String(int(r, 2, 6)) }) },
    { id: 'apart', label: 'Two movers', title: 'Moving at right angles', solve: apart, fields: [{ kind: 'num', key: 'a', label: 'First is x =' }, { kind: 'num', key: 'da', label: 'x changes at' }, { kind: 'num', key: 'b', label: 'Second is y =' }, { kind: 'num', key: 'db', label: 'y changes at' }], examples: [{ a: '30', da: '60', b: '40', db: '50' }, { a: '6', da: '-50', b: '8', db: '-60' }, { a: '5', da: '0', b: '12', db: '3' }], make: (r) => { const [a, b] = pick(r, [[3, 4], [6, 8], [5, 12], [8, 15], [9, 12]] as const); return { a: String(a), b: String(b), da: String(10 * nzInt(r)), db: String(10 * nzInt(r)) }; } },
  ],
  khan: [khan('unit', 'AP Calculus AB', 'https://www.khanacademy.org/math/ap-calculus-ab')],
};
const nzInt = (r: () => number) => { const v = int(r, 2, 7); return r() < 0.3 ? -v : v; };
export default kit;
