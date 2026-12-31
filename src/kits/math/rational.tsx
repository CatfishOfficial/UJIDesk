import { Rational } from '../../math/rational';
import { fmtR, type Markup } from '../../math/markup';
import { addPoly, coef, degree, evalPoly, evalPolyExact, fmtPoly, gcdBig, lcmDenominators, mulPoly, polyEquals, scalePoly, subPoly, type Poly } from '../../math/poly';
import { askNum, askPick, fail, int, khan, np, nz, pick, stepList, text, type Inputs, type KitDef, type KitOk } from '../kit';
import { Plot } from '../figures';
import { at, exact, graphText, read, show, type Node } from './expr';
import { plain, R } from './geo';
import { wholeBottom } from './like';
import { splitMode } from './partial';
import { factorInto } from './factorHigh';
import { dividePoly } from './polynomials';
import { realRoots, rootIs, type Root } from './roots';

/** Rational expressions: simplify and combine, solve equations with x underneath, and read off a graph's features. */

const ONE: Poly = [R(1)];
const M1 = R(-1);
interface Frac { n: Poly; d: Poly }
interface Fac { k: Rational; fs: { p: Poly; t: number }[] }

/** Works an expression out as one fraction, noting everything it divides by. */
function toFrac(e: Node, ban: Poly[], field: string): Frac {
  const go = (m: Node): Frac => {
    const c = exact(m);
    if (c) return { n: [c], d: ONE };
    if (m.t === 'var') return { n: [R(0), R(1)], d: ONE };
    if (m.t === 'neg') { const a = go(m.a); return { n: scalePoly(a.n, M1), d: a.d }; }
    if (m.t === 'bin') {
      if (m.op === '^') {
        const k = exact(m.b);
        if (!k || !k.isInteger() || Math.abs(k.toNumber()) > 6) return fail('Powers need to be whole numbers here, up to 6.', field);
        let a = go(m.a);
        if (k.isNegative()) { ban.push(a.n); a = { n: a.d, d: a.n }; }
        let out: Frac = { n: ONE, d: ONE };
        for (let j = 0; j < Math.abs(k.toNumber()); j++) out = { n: mulPoly(out.n, a.n), d: mulPoly(out.d, a.d) };
        return out;
      }
      const [a, b] = [go(m.a), go(m.b)];
      if (m.op === '*') return { n: mulPoly(a.n, b.n), d: mulPoly(a.d, b.d) };
      if (m.op === '/') {
        if (degree(b.n) < 0) return fail('That divides by 0.', field);
        ban.push(b.n);
        return { n: mulPoly(a.n, b.d), d: mulPoly(a.d, b.n) };
      }
      const s = m.op === '-' ? subPoly : addPoly;
      if (polyEquals(a.d, b.d)) return { n: s(a.n, b.n), d: a.d };
      return { n: s(mulPoly(a.n, b.d), mulPoly(b.n, a.d)), d: mulPoly(a.d, b.d) };
    }
    return fail('Only x, numbers, powers and fractions here: no roots or functions.', field);
  };
  const f = go(e);
  if (degree(f.n) > 12 || degree(f.d) > 12) fail('That one gets too big: the powers go past 12.', field);
  return f;
}

/** A number and factors with whole-number coefficients, as far as whole-number roots go. */
export function factor(p0: Poly): Fac {
  if (degree(p0) < 0) return { k: R(0), fs: [] };
  const L = lcmDenominators(p0);
  let p = scalePoly(p0, R(L));
  let g = 0n;
  for (const c of p) g = gcdBig(g, c.n);
  if (coef(p, degree(p)).isNegative()) g = -g;
  p = scalePoly(p, R(1, g));
  const fs: Fac['fs'] = [];
  if (degree(p) > 0) {
    for (const r of realRoots(p)) if (r.r) {
      const f: Poly = [R(-r.r.n), R(r.r.d)];
      fs.push({ p: f, t: r.times });
      for (let j = 0; j < r.times; j++) p = dividePoly(p, f).q;
    }
    if (degree(p) > 0) fs.push({ p, t: 1 });
  }
  return { k: R(g, L), fs };
}
const mulFac = (a: Fac, b: Fac): Fac => {
  const fs = a.fs.map((f) => ({ ...f }));
  for (const f of b.fs) { const was = fs.find((q) => polyEquals(q.p, f.p)); if (was) was.t += f.t; else fs.push({ ...f }); }
  return { k: a.k.mul(b.k), fs };
};
const polyOfFac = (f: Fac): Poly => f.fs.reduce((q, { p, t }) => { for (let j = 0; j < t; j++) q = mulPoly(q, p); return q; }, [f.k] as Poly);
function gcdPoly(a: Poly, b: Poly): Poly {
  while (degree(b) >= 0) [a, b] = [b, degree(b) === 0 ? [R(0)] : dividePoly(a, b).r];
  return scalePoly(a, R(1).div(coef(a, degree(a))));
}
/** 3(x + 2)(x − 3)²; on its own a single factor needs no brackets. */
export function facM({ k, fs }: Fac, v = 'x'): Markup {
  if (!fs.length) return fmtR(k);
  const lead = k.isOne() ? '' : k.neg().isOne() ? '-' : fmtR(k);
  const order = [...fs].sort((a, b) => Number(degree(b.p) === 1 && b.p[0].isZero()) - Number(degree(a.p) === 1 && a.p[0].isZero()));
  if (!lead && fs.length === 1 && fs[0].t === 1) return fmtPoly(fs[0].p, v);
  return lead + order.map(({ p, t }) => `${p.filter((c) => !c.isZero()).length === 1 && coef(p, degree(p)).isOne() ? fmtPoly(p, v) : `(${fmtPoly(p, v)})`}${t > 1 ? `^${t}` : ''}`).join('');
}
const overM = (a: Fac, b: Fac): Markup => {
  const k = a.k.div(b.k);
  const [A, B] = [{ k: R(k.n), fs: a.fs }, { k: R(k.d), fs: b.fs }];
  const [n, d] = [facM(A), facM(B)];
  if (d === '1') return n;
  return n.startsWith('-') ? `-{${n.slice(1)}/${d}}` : `{${n}/${d}}`;
};
/** Cancels what the top and bottom share. */
function reduce({ n, d }: Frac) {
  if (degree(n) < 0) return { top: { k: R(0), fs: [] } as Fac, bot: { k: R(1), fs: [] } as Fac, shared: { k: R(1), fs: [] } as Fac };
  const g = gcdPoly(n, d);
  const [top, bot, shared] = [factor(dividePoly(n, g).q), factor(dividePoly(d, g).q), factor(g)];
  return { top, bot, shared: { k: R(1), fs: shared.fs } };
}
const uniq = (rs: Root[]) => rs.filter((r, i) => rs.findIndex((q) => Math.abs(q.v - r.v) < 1e-9) === i).sort((a, b) => a.v - b.v);
const banned = (ban: Poly[]) => uniq(ban.filter((p) => degree(p) > 0).flatMap(realRoots));
const notM = (rs: Root[], v = 'x'): Markup => (rs.length ? rs.map((r) => `${v} ≠ ${r.m}`).join(',  ') : '"every number is fine"');
const inOne = (src: string, field: string): { src: string; v: string } => {
  const v = (src.match(/[a-z]/gi) ?? ['x'])[0].toLowerCase();
  if (new Set((src.toLowerCase().match(/[a-z]/g) ?? [])).size > 1) fail('Use just one letter, like x.', field);
  return { src: v === 'x' ? src.toLowerCase() : src.toLowerCase().replace(new RegExp(v, 'g'), 'x'), v };
};
const sums = (e: Node, s: 1 | -1 = 1): { s: 1 | -1; e: Node }[] => (e.t === 'neg' && e.a.t === 'bin' && '+-'.includes(e.a.op) ? sums(e.a, -s as 1 | -1) : e.t === 'neg' ? [{ s: -s as 1 | -1, e: e.a }] : e.t === 'bin' && (e.op === '+' || e.op === '-') ? [...sums(e.a, s), ...sums(e.b, (e.op === '-' ? -s : s) as 1 | -1)] : [{ s, e }]);
const lcdOf = (ds: Fac[]): Fac => {
  let k = 1n;
  const fs: Fac['fs'] = [];
  for (const d of ds) {
    const c = d.k.n < 0n ? -d.k.n : d.k.n;
    k = (k * c) / gcdBig(k, c);
    for (const f of d.fs) { const was = fs.find((q) => polyEquals(q.p, f.p)); if (was) was.t = Math.max(was.t, f.t); else fs.push({ ...f }); }
  }
  return { k: R(k), fs };
};
/** Whole-number coefficients on both floors, and a positive bottom. */
const whole = ({ n, d }: Frac): Frac => { const r = R(lcmDenominators(n)); const t = R(lcmDenominators(d)); const s = coef(d, degree(d)).isNegative() ? M1 : R(1); return { n: scalePoly(n, r.mul(t).mul(s)), d: scalePoly(d, r.mul(t).mul(s)) }; };
const bracket = (p: Poly) => (p.filter((c) => !c.isZero()).length > 1 || p[degree(p)]?.isNegative() ? `(${fmtPoly(p)})` : fmtPoly(p));
/** Two pieces multiplied: x · x, 3(x − 2), (x + 1)(x − 2). */
const mulM = (a: Poly, b: Poly): Markup => (polyEquals(b, ONE) ? fmtPoly(a) : polyEquals(a, ONE) ? fmtPoly(b) : `${bracket(a)}${/^\d/.test(bracket(b)) || (/[a-z]$/.test(bracket(a)) && /^[a-z]/.test(bracket(b))) ? ' · ' : ''}${bracket(b)}`);
const joinM = (ts: { s: 1 | -1; m: Markup }[]) => ts.map((t, i) => (i ? ` ${t.s < 0 ? '-' : '+'} ${t.m}` : `${t.s < 0 ? '-' : ''}${t.m}`)).join('');

/** The same fraction with nothing in brackets and whole numbers throughout. */
function openM(n: Poly, d: Poly): Markup {
  const f = whole({ n, d });
  let g = 0n;
  for (const c of [...f.n, ...f.d]) g = gcdBig(g, c.n);
  const [a, b] = [scalePoly(f.n, R(1, g || 1n)), scalePoly(f.d, R(1, g || 1n))];
  return polyEquals(b, ONE) ? fmtPoly(a) : `{${fmtPoly(a)}/${fmtPoly(b)}}`;
}

// ─── Simplify ──────────────────────────────────────────────────────────

function simplifyOne(i: Inputs): KitOk {
  const raw = wholeBottom(text(i, 'e', 'Type a fraction with x in it, like (x² − 9)/(x² + 5x + 6).'));
  if (raw.includes('=')) fail('That’s an equation: use the Solve tab.', 'e');
  const { src, v } = inOne(raw, 'e');
  const e = read(src, 'e');
  const ban: Poly[] = [];
  const total = toFrac(e, ban, 'e');
  const V = (m: Markup) => (v === 'x' ? m : m.replace(/x/g, v));
  if (!ban.some((p) => degree(p) > 0)) fail('There’s no letter on the bottom there. To tidy a polynomial, use Polynomials.', 'e');
  const { steps, add } = stepList();
  const asks: KitOk['asks'] = [];
  const terms = sums(e);
  const { top, bot, shared } = reduce(total);
  const answer = V(overM(top, bot));
  const holes = banned(ban);
  const adding = terms.length > 1;
  if (adding) {
    const fr = terms.map((t) => ({ s: t.s, ...whole(toFrac(t.e, [], 'e')) }));
    const ds = fr.map((f) => factor(f.d));
    const lcd = lcdOf(ds);
    if (ds.some((d) => d.fs.length > 1 || d.fs.some((f) => f.t > 1))) add('Factor the bottoms', ds.filter((d) => d.fs.length).map((d) => V(facM(d))).join(',   '), undefined, 'lcd');
    add('Least common bottom: every factor, as many times as it’s needed', V(facM(lcd)), undefined, 'lcd');
    const mult = fr.map((_, j) => dividePoly(polyOfFac(lcd), polyOfFac(ds[j])).q);
    const tops = fr.map((f, j) => mulPoly(f.n, mult[j]));
    add('Give each one that bottom', V(joinM(fr.map((f, j) => ({ s: f.s, m: `{${mulM(f.n, mult[j])}/${facM(lcd)}}` })))), 'Whatever the bottom is missing, multiply the top by it too.', 'tops');
    const sum = fr.reduce((p, f, j) => (f.s < 0 ? subPoly : addPoly)(p, tops[j]), [R(0)] as Poly);
    add('Join the tops', V(degree(sum) < 0 ? '0' : `{${fmtPoly(sum)}/${facM(lcd)}}`), fr.some((f) => f.s < 0) ? 'Taking away a top flips all of its signs.' : undefined, 'join');
    const fSum = factor(sum);
    const red = facM(fSum);
    if (red !== fmtPoly(sum) && degree(sum) > 0) add('Factor the top, in case something cancels', V(`{${red}/${facM(lcd)}}`));
    const L = polyOfFac(lcd);
    if (!polyEquals(polyOfFac(bot), L) && degree(sum) >= 0) add('Cancel what’s on both floors', answer, undefined, 'cancel');
    const wrongLcd = { k: lcd.k, fs: [...lcd.fs.map((f) => ({ ...f, t: f.t + 1 }))] };
    asks.push(askPick({ id: 'lcd', teach: 'To add fractions they need the **same bottom**. Take every different factor, as many times as it shows up in any one bottom.', prompt: 'What’s the least common bottom?', context: V(show(e)), options: [plain(V(facM(lcd))), plain(V(facM(wrongLcd))), plain(V(fmtPoly(ds.reduce((p, d) => addPoly(p, polyOfFac(d)), [R(0)] as Poly)))), plain(V(facM(ds[0].fs.length ? ds[0] : ds[1])))].filter((o, j, a) => a.indexOf(o) === j), why: 'Each bottom goes into it, and nothing is there that isn’t needed.', after: V(facM(lcd)) }));
    asks.push(askNum({ id: 'join', teach: 'Multiply each top by whatever its bottom was missing, then join the tops over the one bottom.', prompt: `What’s the plain number (no ${v}) in the joined top?`, context: V(joinM(fr.map((f, j) => ({ s: f.s, m: `{${mulM(f.n, mult[j])}/${facM(lcd)}}` })))), answer: coef(sum, 0).toNumber(), why: `The top is ${plain(V(fmtPoly(sum)))}.`, after: V(degree(sum) < 0 ? '0' : `{${fmtPoly(sum)}/${facM(lcd)}}`) }));
  } else {
    // Products and quotients: gather every top and bottom.
    const [ups, downs]: [Frac[], Frac[]] = [[], []];
    let flipped = false;
    const gather = (m: Node, inv: boolean) => {
      if (m.t === 'neg') { gather(m.a, inv); ups.push({ n: [M1], d: ONE }); return; }
      if (m.t === 'bin' && m.op === '*') { gather(m.a, inv); gather(m.b, inv); return; }
      if (m.t === 'bin' && m.op === '/' ) { if (inv) flipped = true; gather(m.a, inv); gather(m.b, !inv); return; }
      const f = toFrac(m, [], 'e');
      if (degree(f.d) > 0) { (inv ? downs : ups).push({ n: f.n, d: ONE }); (inv ? ups : downs).push({ n: f.d, d: ONE }); if (inv) flipped = true; return; }
      (inv ? downs : ups).push({ n: scalePoly(f.n, R(1).div(coef(f.d, 0))), d: ONE });
    };
    gather(e, false);
    const [nf, df] = [ups, downs].map((fs) => fs.map((f) => factor(f.n)));
    const line = (ps: Frac[]) => { const real = ps.filter((p) => !polyEquals(p.n, ONE)); return real.length > 1 ? real.map((p) => bracket(p.n)).join(' · ').replace(/\) · \(/g, ')(') : real.length ? fmtPoly(real[0].n) : '1'; };
    if (flipped) { add('Dividing by a fraction: flip it and multiply', V(`{${line(ups)}/${line(downs)}}`), undefined, 'flip'); asks.push(askPick({ id: 'flip', teach: 'Dividing by a fraction is the same as multiplying by it upside down.', prompt: 'What do you do with the one you’re dividing by?', options: ['Flip it and multiply', 'Leave it and multiply', 'Flip the first one instead'], why: 'Same rule as with plain numbers: ÷ ½ is × 2.', after: V(`{${line(ups)}/${line(downs)}}`) })); }
    const [N, D] = [nf.reduce(mulFac, { k: R(1), fs: [] }), df.reduce(mulFac, { k: R(1), fs: [] })];
    const factored = V(`{${facM(N)}/${facM(D)}}`);
    add('Factor the top and the bottom', factored, undefined, 'fac');
    const best = [...N.fs, ...D.fs].find((f) => shared.fs.some((s) => polyEquals(s.p, f.p))) ?? N.fs[0] ?? D.fs[0];
    if (shared.fs.length) {
      add(`Cancel ${plain(V(shared.fs.map((f) => facM({ k: R(1), fs: [f] })).join(' and ')))}`, answer, 'Only whole factors cancel, never bits of a sum.', 'cancel');
    } else add(answer === factored ? 'Nothing cancels, so that’s as simple as it gets' : 'Tidy up', answer);
    const wrongs = [...(shared.fs.length ? [plain(V(fmtPoly(addPoly(best.p, ONE)))), plain(V(fmtPoly([coef(best.p, 0).neg(), ...best.p.slice(1)])))] : []), 'Nothing cancels', plain(V(`${v}^2`))].filter(Boolean);
    asks.push(askPick({ id: 'cancel', teach: 'Factor both floors. Anything that’s a **factor of both** cancels, because it’s just dividing something by itself.', prompt: 'What’s on both the top and the bottom?', context: factored, options: [shared.fs.length ? plain(V(facM({ k: R(1), fs: shared.fs }))) : 'Nothing cancels', ...wrongs.filter((w) => w !== (shared.fs.length ? plain(V(facM({ k: R(1), fs: shared.fs }))) : 'Nothing cancels'))].filter((o, j, a) => a.indexOf(o) === j), why: shared.fs.length ? 'It cancels, top and bottom.' : 'No factor is shared.', after: answer }));
  }
  add('Values that aren’t allowed', V(notM(holes)), 'Anything that made a bottom 0 in the original stays out, even if it canceled.', 'ban');
  if (holes.length) asks.push(askPick({ id: 'ban', teach: 'Dividing by 0 is never allowed. Check the bottoms you **started** with, not the simplified one.', prompt: `Which values can’t ${v} be?`, options: [plain(holes.map((h) => h.m).join(', ')), plain(holes.map((h) => (h.v === 0 ? '1' : h.m.startsWith('-') ? h.m.slice(1) : `-${h.m}`)).join(', ')), 'Any value is fine'].filter((o, j, a) => a.indexOf(o) === j), why: 'Set each bottom equal to 0 and solve.', after: V(notM(holes)) }));
  const probe = [...Array(41)].map((_, j) => (j - 20) * 0.37 + 0.011).filter((t) => Number.isFinite(at(e, t)));
  if (probe.some((t) => Math.abs(at(e, t) - evalPoly(polyOfFac(top), t) / evalPoly(polyOfFac(bot), t)) > 1e-6 * Math.max(1, Math.abs(at(e, t))))) fail('UJI got tangled up in that one. Try it in smaller pieces.', 'e');
  const open = V(openM(polyOfFac(top), polyOfFac(bot)));
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: answer.length > 30 ? 'lg' : 'xl', steps, label: plain(V(show(e))), caption: holes.length ? `As long as ${plain(V(notM(holes)))}.` : undefined,
    details: open && open !== answer ? [{ label: 'Multiplied out', value: open }] : undefined,
    graph: v === 'x' ? { text: `y = ${graphText(e)}` } : undefined, asks,
    guide: { goal: adding ? 'Join the fractions into one.' : 'Make the fraction as simple as it can be.', idea: 'These work exactly like number fractions. $6/8$ becomes $3/4$ because a **factor** of 2 cancels, and $1/2 + 1/3$ needs a common bottom first.', plan: adding ? ['Factor the bottoms.', 'Build the least common bottom.', 'Fix each top.', 'Join the tops and simplify.'] : ['Factor the top and the bottom.', 'Cancel factors they share.', `Say which values of ${v} aren’t allowed.`], watch: adding ? ['A minus in front of a fraction hits its whole top.'] : ['In (x + 3)/3 the 3’s don’t cancel: 3 isn’t a factor of the top.'], check: `Put in ${v} = ${[1, 2, 5, 7].find((t) => holes.every((h) => Math.abs(h.v - t) > 1e-9))} before and after: you should get the same number.` },
  };
}

// ─── Equations ─────────────────────────────────────────────────────────

function solveEq(i: Inputs): KitOk {
  const raw = text(i, 'eq', 'Type an equation, like 3/(x − 1) = 2/x + 1.');
  const { src, v } = inOne(raw, 'eq');
  const V = (m: Markup) => (v === 'x' ? m : m.replace(/x/g, v));
  const sides = src.split('=');
  if (sides.length !== 2 || !sides[0].trim() || !sides[1].trim()) fail('Type an equation with one equals sign.', 'eq');
  const [L, Rt] = sides.map((s) => read(s, 'eq'));
  const ban: Poly[] = [];
  for (const e of [L, Rt]) toFrac(e, ban, 'eq');
  if (!ban.some((p) => degree(p) > 0)) fail('There’s no letter on the bottom of a fraction, so Solve for x or Quadratics can do this one.', 'eq');
  const holes = banned(ban);
  const { steps, add } = stepList();
  const side = [L, Rt].map((e) => sums(e).map((t) => ({ s: t.s, ...whole(toFrac(t.e, [], 'eq')) })));
  const all = side.flat();
  const lcd = lcdOf(all.map((f) => factor(f.d)));
  const Lp = polyOfFac(lcd);
  const eqM = V(`${show(L)} = ${show(Rt)}`);
  add('Which values aren’t allowed?', V(notM(holes)), 'Each one would make a bottom 0. Keep them for the end.', 'ban');
  add('Least common bottom', V(facM(lcd)), undefined, 'lcd');
  const cleared = side.map((ts) => ts.map((f) => { const m = dividePoly(Lp, f.d); return { s: f.s, n: f.n, m: m.q, p: mulPoly(f.n, m.q) }; }));
  add('Multiply every term by it: the bottoms cancel', V(cleared.map((ts) => joinM(ts.map((t) => ({ s: t.s, m: polyEquals(t.n, ONE) ? (t.s < 0 ? bracket(t.m) : fmtPoly(t.m)) : polyEquals(t.m, ONE) ? (t.s < 0 ? bracket(t.n) : fmtPoly(t.n)) : mulM(t.n, t.m) })))).join(' = ')), 'Every term, even the ones that weren’t fractions.', 'clear');
  const sum = cleared.map((ts) => ts.reduce((p, t) => (t.s < 0 ? subPoly : addPoly)(p, t.p), [R(0)] as Poly));
  add('Multiply out', V(`${fmtPoly(sum[0])} = ${fmtPoly(sum[1])}`));
  let p = subPoly(sum[0], sum[1]);
  const asks: KitOk['asks'] = [
    askPick({ id: 'ban', teach: 'Before anything else: which values would make a bottom **0**? Those can never be answers.', prompt: `What can’t ${v} be?`, context: eqM, options: [plain(holes.map((h) => h.m).join(', ') || 'Anything is fine'), plain(holes.map((h) => (h.v === 0 ? '1' : h.m.startsWith('-') ? h.m.slice(1) : `-${h.m}`)).join(', ')), holes.length ? 'Anything is fine' : '0'].filter((o, j, a) => o && a.indexOf(o) === j), why: 'Set each bottom to 0 and solve.', after: V(notM(holes)) }),
    askPick({ id: 'lcd', teach: 'Multiply both sides by something **every** bottom divides into, and all the fractions disappear at once.', prompt: 'What’s the least common bottom?', options: [plain(V(facM(lcd))), plain(V(facM({ k: lcd.k.add(R(1)), fs: lcd.fs }))), plain(V(facM({ k: lcd.k, fs: lcd.fs.map((f) => ({ ...f, t: f.t + 1 })) }))), ...(lcd.fs.length > 1 ? [plain(V(facM({ k: lcd.k, fs: lcd.fs.slice(1) })))] : [])].filter((o, j, a) => a.indexOf(o) === j), why: 'It has every factor, just enough times.', after: V(`${fmtPoly(sum[0])} = ${fmtPoly(sum[1])}`) }),
  ];
  const deg = degree(p);
  let good: Root[] = [];
  let bad: Root[] = [];
  let answer: Markup;
  if (deg <= 0) {
    const always = deg < 0;
    add('The letter cancels out', always ? '0 = 0' : V(`${fmtR(coef(p, 0))} = 0`), always ? 'Always true.' : 'Never true.', 'end');
    answer = always ? V(holes.length ? `"Every number except " ${holes.map((h) => h.m).join(', ')}` : '"Every number"') : '"No solution"';
    asks.push(askPick({ id: 'end', teach: 'When the letter vanishes, look at what’s left. If it’s **true**, everything (that’s allowed) works. If it’s false, nothing does.', prompt: 'So how many solutions are there?', options: always ? ['Every allowed number works', 'None', 'Just one'] : ['None', 'Every allowed number works', 'Just one'], why: always ? 'Both sides are the same thing.' : 'The two sides can never match.', after: answer }));
  } else {
    if (coef(p, deg).isNegative()) p = scalePoly(p, M1);
    const f = factor(p);
    const roots = uniq(realRoots(p));
    if (deg === 1) add(`Get ${v} on its own`, V(`x = ${roots[0].m}`), undefined, 'solve');
    else {
      add('Move everything to one side', V(`${fmtPoly(p)} = 0`), undefined, 'solve');
      if (roots.every((r) => r.r) && roots.length) add('Factor and solve', V(`${facM(f)} = 0  →  ${roots.map((r) => `x = ${r.m}`).join(',  ')}`), undefined, 'solve');
      else add(deg === 2 ? 'Quadratic formula' : 'Find the roots', roots.length ? V(roots.map((r) => rootIs(r)).join(',  ')) : '"no real roots"', undefined, 'solve');
    }
    bad = roots.filter((r) => holes.some((h) => Math.abs(h.v - r.v) < 1e-9));
    good = roots.filter((r) => !bad.includes(r));
    add('Check them against the values that aren’t allowed', V(roots.map((r) => (bad.includes(r) ? `x = ${r.m}  "✗ makes a bottom 0"` : `x = ${r.m}  "✓"`)).join(',   ')) || '"nothing to check"', bad.length ? 'Multiplying by the common bottom let a false answer in. It’s called **extraneous**.'.replace(/\*/g, '') : undefined, 'check');
    answer = good.length ? V(good.map((r) => rootIs(r)).join('  "or"  ')) : '"No solution"';
    if (roots.length) asks.push(askNum({ id: 'solve', teach: 'With no fractions left it’s an ordinary equation. Solve it like any other.', prompt: roots.length > 1 ? 'What’s the biggest value you get (before checking)?' : 'What do you get (before checking)?', context: V(deg === 1 ? `${fmtPoly(sum[0])} = ${fmtPoly(sum[1])}` : `${fmtPoly(p)} = 0`), label: v, answer: roots[roots.length - 1].v, places: 2, why: `${plain(V(roots.map((r) => `x = ${r.m}`).join(' or ')))}.`, after: V(roots.map((r) => `x = ${r.m}`).join(',  ')) }));
    if (roots.length) asks.push(askPick({ id: 'check', teach: 'Multiplying by the common bottom can let **extraneous** answers in: ones that make a bottom 0. Check each one.', prompt: 'Which answers survive?', options: [good.length ? plain(good.map((r) => r.m).join(' and ')) : 'None of them', ...(bad.length && good.length ? [plain(roots.map((r) => r.m).join(' and ')), 'None of them'] : bad.length ? [plain(roots.map((r) => r.m).join(' and '))] : ['None of them', ...(roots.length > 1 ? [plain(roots[0].m)] : [])])].filter((o, j, a) => a.indexOf(o) === j), why: bad.length ? `${plain(bad.map((r) => r.m).join(' and '))} would divide by 0.` : 'None of them makes a bottom 0.', after: answer }));
  }
  const xs = [...good, ...bad, ...holes].map((r) => r.v);
  const [lo, hi] = xs.length ? [Math.min(...xs), Math.max(...xs)] : [-3, 3];
  const pad = Math.max(2, (hi - lo) * 0.6);
  const ys = good.map((r) => at(L, r.v)).filter(Number.isFinite);
  const [yl, yh] = ys.length ? [Math.min(0, ...ys), Math.max(0, ...ys)] : [-3, 3];
  const py = Math.max(2, (yh - yl) * 0.7);
  return {
    ok: true, answer, answerPlain: plain(answer).replace(/"/g, ''), answerSize: 'lg', steps, label: plain(eqM),
    caption: bad.length ? `${plain(V(bad.map((r) => `x = ${r.m}`).join(' and ')))} came up too, but ${bad.length > 1 ? 'they’re' : 'it’s'} not allowed: a bottom would be 0.` : undefined,
    details: [{ label: 'Not allowed', value: holes.length ? holes.map((h) => h.m).join(',  ') : '"none"' }],
    figure: <Plot label="Both sides as curves: they meet at the solutions" x={[lo - pad, hi + pad]} y={[yl - py, yh + py]} curves={[{ f: (t) => at(L, t) }, { f: (t) => at(Rt, t), tone: 'coral' }]} vlines={holes.map((h) => ({ x: h.v }))} points={good.map((r, j) => ({ x: r.v, y: ys[j] ?? 0, label: plain(r.m) }))} />,
    graph: { text: `y = ${graphText(L)}`, more: [`y = ${graphText(Rt)}`], points: good.map((r): [number, number] => [r.v, at(L, r.v)]).filter((p) => Number.isFinite(p[1])) },
    quantities: good.slice(0, 2).map((r, j) => ({ key: `x${j + 1}`, label: good.length > 1 ? `Solution ${j + 1}` : 'Solution', symbol: v, value: r.v })),
    asks,
    guide: { goal: `Find every ${v} that makes both sides equal.`, idea: 'Fractions are the hard part, so get rid of them first: multiply **everything** by the common bottom. But that step can let in false answers, so check at the end.', plan: ['Note the values that make a bottom 0.', 'Multiply every term by the common bottom.', 'Solve what’s left.', 'Throw out any answer that wasn’t allowed.'], watch: ['Multiply the terms without fractions too.', 'A tidy-looking answer can still be **extraneous**.'], check: 'Put your answer into the original equation: both sides should match.' },
  };
}

// ─── The graph ─────────────────────────────────────────────────────────

function features(i: Inputs): KitOk {
  const raw = text(i, 'f', 'Type a function, like (x² − 4)/(x² − x − 2).');
  const f = read(raw.toLowerCase(), 'f');
  const ban: Poly[] = [];
  const fr = toFrac(f, ban, 'f');
  if (!ban.some((p) => degree(p) > 0)) fail('There’s no x on the bottom, so there are no asymptotes to find.', 'f');
  if (degree(fr.n) < 0) fail('That’s 0 everywhere.', 'f');
  const { top, bot, shared } = reduce(fr);
  const [N, D] = [polyOfFac(top), polyOfFac(bot)];
  const val = (r: Root): Markup => { if (!r.r) return np(evalPoly(N, r.v) / evalPoly(D, r.v)); return fmtR(evalPolyExact(N, r.r).div(evalPolyExact(D, r.r))); };
  const va = uniq(degree(D) > 0 ? realRoots(D) : []);
  const holes = banned(ban).filter((h) => !va.some((a) => Math.abs(a.v - h.v) < 1e-9));
  const zeros = uniq(degree(N) > 0 ? realRoots(N) : []).filter((z) => !holes.some((h) => Math.abs(h.v - z.v) < 1e-9));
  const [dn, dd] = [degree(N), degree(D)];
  const { steps, add } = stepList();
  const [bigTop, bigBot] = [mulFac({ k: R(top.k.div(bot.k).n), fs: top.fs }, shared), mulFac({ k: R(top.k.div(bot.k).d), fs: bot.fs }, shared)];
  add('Factor the top and the bottom', `f(x) = {${facM(bigTop)}/${facM(bigBot)}}`, undefined, 'hole');
  if (holes.length) add('A factor on both floors cancels and leaves a hole', holes.map((h) => `"hole at" (${h.m}, ${val(h)})`).join(',  '), 'Its height comes from the simplified version.', 'hole');
  add('Vertical asymptotes: the bottom is 0 after canceling', va.length ? va.map((a) => `x = ${a.m}`).join(',  ') : '"none"', undefined, 'va');
  const end = dn < dd ? [R(0)] : dn === dd ? [coef(N, dn).div(coef(D, dd))] : dividePoly(N, D).q;
  const endName = dn <= dd ? 'Horizontal asymptote' : dn === dd + 1 ? 'Slant asymptote' : 'End behavior';
  const flat = dd === 0;
  if (!flat) add(dn < dd ? 'The bottom has the bigger power, so it flattens to 0' : dn === dd ? 'Same power on both floors: divide the numbers in front' : `The top’s power is bigger${dn === dd + 1 ? ' by 1' : ''}: divide, and ignore the remainder`, `y = ${fmtPoly(end)}`, undefined, 'ha');
  add('Where it crosses the x-axis: the top is 0', zeros.length ? zeros.map((z) => `(${z.m}, 0)`).join(',  ') : '"it doesn’t"', undefined, 'zero');
  const y0 = coef(D, 0).isZero() || holes.some((h) => h.v === 0) ? null : coef(N, 0).div(coef(D, 0));
  add('Where it crosses the y-axis: put x = 0', y0 ? `(0, ${fmtR(y0)})` : '"it doesn’t: x can’t be 0"');
  const answer = [va.length ? va.map((a) => `x = ${a.m}`).join(',  ') : '', flat ? '' : `y = ${fmtPoly(end)}`].filter(Boolean).join(',  ') || holes.map((h) => `"hole at" (${h.m}, ${val(h)})`).join(',  ') || '"No asymptotes"';
  const xs = [...va, ...holes, ...zeros].map((r) => r.v);
  const [lo, hi] = [Math.min(0, ...xs), Math.max(0, ...xs)];
  const pad = Math.max(3, (hi - lo) * 0.7);
  const g = (x: number) => evalPoly(N, x) / evalPoly(D, x);
  const seen = [...holes.map((h) => g(h.v)), 0, ...(y0 ? [y0.toNumber()] : []), ...(dn <= dd ? [end[0].toNumber()] : [])].filter(Number.isFinite);
  const [yl, yh] = [Math.min(...seen), Math.max(...seen)];
  const py = Math.max(4, (yh - yl) * 0.8);
  const line = dn > dd && !flat;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: `Graph of ${plain(show(f))}`, caption: 'The lines it gets close to.',
    details: [{ label: 'Holes', value: holes.length ? holes.map((h) => `(${h.m}, ${val(h)})`).join(',  ') : '"none"' }, { label: 'Vertical asymptotes', value: va.length ? va.map((a) => `x = ${a.m}`).join(',  ') : '"none"' }, ...(flat ? [] : [{ label: endName, value: `y = ${fmtPoly(end)}` }]), { label: 'x-intercepts', value: zeros.length ? zeros.map((z) => z.m).join(',  ') : '"none"' }, { label: 'y-intercept', value: y0 ? fmtR(y0) : '"none"' }],
    figure: <Plot label="The curve with its asymptotes" x={[lo - pad, hi + pad]} y={[yl - py, yh + py]} curves={[{ f: g }, ...(line ? [{ f: (x: number) => evalPoly(end, x), dash: true, tone: 'coral' as const }] : [])]} vlines={va.map((a) => ({ x: a.v, tone: 'coral' as const }))} hlines={!line && !flat ? [{ y: end[0].toNumber(), tone: 'coral' as const }] : []} points={[...holes.map((h) => ({ x: h.v, y: g(h.v), open: true, label: 'hole' })), ...zeros.map((z) => ({ x: z.v, y: 0 }))]} />,
    graph: { text: `y = ${graphText(f)}` },
    asks: [
      askPick({ id: 'hole', teach: 'Factor first. A factor that **cancels** leaves a **hole**: one missing point. One that stays on the bottom makes an **asymptote**.', prompt: 'Does this one have a hole?', context: `f(x) = {${facM(bigTop)}/${facM(bigBot)}}`, options: holes.length ? [`Yes, at x = ${plain(holes.map((h) => h.m).join(' and '))}`, 'No, nothing cancels'] : ['No, nothing cancels', `Yes, at x = ${plain(va[0]?.m ?? '0')}`], why: holes.length ? 'That factor is on both floors.' : 'The top and bottom share no factor.', after: holes.length ? holes.map((h) => `"hole at" x = ${h.m}`).join(',  ') : '"no holes"' }),
      ...(va.length ? [askNum({ id: 'va', teach: 'After canceling, wherever the **bottom is 0** the curve shoots up or down beside a vertical line.', prompt: va.length > 1 ? 'Where’s the vertical asymptote furthest to the right?' : 'Where’s the vertical asymptote?', label: 'x', answer: va[va.length - 1].v, why: 'Set what’s left of the bottom equal to 0.', after: va.map((a) => `x = ${a.m}`).join(',  ') })] : []),
      ...(flat ? [] : [dn <= dd ? askNum({ id: 'ha', teach: 'Far out to the sides only the **biggest powers** matter. Bigger power underneath: it flattens to 0. Same power: divide the numbers in front.', prompt: 'What height does it level off at?', label: 'y', answer: end[0].toNumber(), why: dn < dd ? 'The bottom grows faster, so it shrinks to 0.' : `${np(coef(N, dn).toNumber())} over ${np(coef(D, dd).toNumber())}.`, after: `y = ${fmtPoly(end)}` }) : askPick({ id: 'ha', teach: 'The top has a bigger power, so it never levels off. Divide top by bottom: the curve follows the **quotient**.', prompt: 'What does it follow far out?', options: [`y = ${plain(fmtPoly(end))}`, 'y = 0', `y = ${plain(fmtR(coef(N, dn).div(coef(D, dd))))}`].filter((o, j, a) => a.indexOf(o) === j), why: 'The remainder shrinks to nothing.', after: `y = ${fmtPoly(end)}` })]),
      ...(zeros.length ? [askNum({ id: 'zero', teach: 'A fraction is 0 only when its **top** is 0 (and its bottom isn’t).', prompt: zeros.length > 1 ? 'What’s the x-intercept furthest to the right?' : 'Where does it cross the x-axis?', label: 'x', answer: zeros[zeros.length - 1].v, why: 'Set the simplified top equal to 0.', after: zeros.map((z) => `(${z.m}, 0)`).join(',  ') })] : []),
    ],
    guide: { goal: 'Find the holes, asymptotes and crossings.', idea: 'The **bottom** says where the curve breaks, the **top** says where it touches the x-axis, and the **biggest powers** say what it does far away.', plan: ['Factor and cancel: canceled factors are holes.', 'What’s left on the bottom: vertical asymptotes.', 'Compare the biggest powers: horizontal or slant asymptote.', 'Find the crossings.'], watch: ['Cancel first. Not every 0 on the bottom is an asymptote.', 'A curve can cross its horizontal asymptote.'], check: 'Try x = 1000 on a calculator: it should be close to the asymptote.' },
  };
}

const s = (k: number, t = '') => (k === 0 ? '' : k < 0 ? ` − ${k === -1 && t ? '' : -k}${t}` : ` + ${k === 1 && t ? '' : k}${t}`);
const quad = (a: number, b: number) => `x²${s(a + b, 'x')}${s(a * b)}`;
const lin = (a: number) => `x${s(a)}`;
const reads = (v: string): Markup | null => { try { return show(read(v.toLowerCase(), 'e')); } catch { return null; } };
const readsEq = (v: string): Markup | null => { const p = v.split('='); const [a, b] = p.map(reads); return p.length === 2 && a && b ? `${a} = ${b}` : null; };
const diff = (r: () => number, not: number[]): number => { for (;;) { const v = nz(r, -7, 7); if (!not.includes(v)) return v; } };
/** One fraction to split up: read, reduced, and with whole numbers top and bottom. */
export const SPLIT_HELP = {
  readFraction: (raw: string) => {
    if (raw.includes('=')) fail('Leave out the = here: just the fraction.', 'e');
    const { src, v } = inOne(wholeBottom(raw), 'e');
    const total = toFrac(read(src, 'e'), [], 'e');
    if (degree(total.d) < 1) fail('There’s no letter on the bottom, so there’s nothing to split.', 'e');
    const { top, bot } = reduce(total);
    if (degree(polyOfFac(bot)) < 1) fail('The bottom cancels away completely, so there’s nothing to split.', 'e');
    return { ...whole({ n: polyOfFac(top), d: polyOfFac(bot) }), v };
  },
  // Two quadratics stuck together, like x⁴ + 5x² + 4, come apart too.
  factor: (p: Poly): Fac => {
    const f = factor(p);
    return f.fs.reduce((all: Fac, q) => { if (degree(q.p) < 3) return mulFac(all, { k: R(1), fs: [q] });
      // Only even powers: x² stands in for x, and each piece found is a quadratic.
      if (q.p.every((c, j) => j % 2 === 0 || c.isZero())) {
        const half = factor(q.p.filter((_, j) => j % 2 === 0));
        if (half.fs.every((x) => degree(x.p) === 1)) return mulFac(all, { k: R(1), fs: half.fs.map((x) => ({ p: [x.p[0], R(0), x.p[1]], t: x.t * q.t })) });
      }
      const got = factorInto(q.p); return mulFac(all, { k: got.front, fs: got.parts.map((x) => ({ p: x.q, t: x.times * q.t })) }); }, { k: f.k, fs: [] });
  },
  facM, dividePoly,
};
const kit: KitDef = {
  modes: [
    { id: 'simp', label: 'Simplify', title: 'Cancel, multiply, divide, add and subtract', fields: [{ kind: 'expr', key: 'e', label: 'Expression', wants: 'function', placeholder: '(x² − 9)/(x² + 5x + 6)', hint: 'One fraction, or several with + − × ÷ between them.', reads }], solve: simplifyOne, examples: [{ e: '(x² − 9)/(x² + 5x + 6)' }, { e: '3/(x + 1) + 2/(x − 2)' }, { e: '(x² − 4)/(x + 5) ÷ ((x + 2)/(x² + 5x))' }, { e: 'x/(x² − 1) − 1/(x + 1)' }], make: (r, cur): Inputs => { const a = diff(r, []); const b = diff(r, [a]); const c = diff(r, [a, b]); return { e: /[+−-]\s*\d*x?\//.test((cur.e ?? '').replace(/\([^()]*\)/g, '')) ? `${int(r, 1, 6)}/(${lin(a)}) ${pick(r, ['+', '−'])} ${int(r, 1, 6)}/(${lin(b)})` : `(${quad(a, b)})/(${quad(a, c)})` }; } },
    { id: 'solve', label: 'Solve', title: 'Equations with x on the bottom', fields: [{ kind: 'expr', key: 'eq', label: 'Equation', wants: 'equation', placeholder: '3/(x − 1) = 2/x + 1', reads: readsEq }], solve: solveEq, examples: [{ eq: '6/x + 1 = x' }, { eq: 'x/(x − 3) = 3/(x − 3) + 4' }, { eq: '2/(x + 1) + 3/(x − 1) = 7/(x² − 1)' }], make: (r): Inputs => { const [p, q] = [nz(r, -6, 6), nz(r, -6, 6)]; const a = diff(r, []); return r() < 0.5 ? { eq: `x${s(-(p + q))} = ${-p * q < 0 ? '−' : ''}${Math.abs(p * q)}/x` } : { eq: `${int(r, 2, 9)}/(${lin(a)}) = ${int(r, 2, 9)}/(${lin(diff(r, [a]))})` }; } },
    splitMode(SPLIT_HELP),
    { id: 'graph', label: 'Asymptotes', title: 'Holes, asymptotes and intercepts', fields: [{ kind: 'expr', key: 'f', label: 'f(x) =', wants: 'function', placeholder: '(x² − 4)/(x² − x − 2)', reads }], solve: features, examples: [{ f: '(x² − 4)/(x² − x − 2)' }, { f: '(2x + 1)/(x − 3)' }, { f: '(x² + 1)/(x − 1)' }, { f: '5/(x² − 9)' }], make: (r): Inputs => { const a = diff(r, []); const b = diff(r, [a]); const c = diff(r, [a, b]); const k = pick(r, [1, 2, 3]); return { f: pick(r, [`(${quad(a, b)})/(${quad(a, c)})`, `(${k === 1 ? '' : k}x${s(b)})/(${lin(a)})`, `(${quad(b, c)})/(${lin(a)})`]) }; } },
  ],
  khan: [khan('unit', 'Rational functions', 'https://www.khanacademy.org/math/algebra2/x2ec2f6f830c9fb89:rational'), khan('unit', 'Rational equations and functions', 'https://www.khanacademy.org/math/algebra2/x2ec2f6f830c9fb89:rational-functions')],
};
export default kit;
