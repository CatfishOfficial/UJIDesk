/**
 * The formulas that make the sandbox run, element by element, and the ones a
 * student can rewrite.
 *
 * - `lawsOf(setup, frame)` lists every element's formulas with their numbers
 *   right now, for a linked Formula window to show (Feed.laws).
 * - The forces the sandbox adds itself each step (weight, air drag, a spring,
 *   a push, and gravity) can be rewritten. The new right side is kept in
 *   `setup.laws` (`{ spring1:F: 'k (x - L_0)^3' }`), read with the Formula
 *   window's own grammar (math/formula/parse) and worked out as plain numbers
 *   by `compileLaw`. Nothing typed is ever run as code.
 * - Friction, ropes and bumps are worked out inside the physics engine, so
 *   they're shown but can't be changed.
 *
 * world.ts calls the compiled laws through its one `Laws` hook, so a rewritten
 * law changes the same path every run uses.
 */
import { FormulaSyntaxError, parseExpr, varsOf, type Node } from '../../math/formula/parse';
import { isBody, isSurface, type BodyEl, type El, type Setup } from './model';
import type { LawFn, Laws } from './world';

/** A letter a law uses: what it stands for, its unit, and its value now (null when it changes as it runs and isn't known yet). */
export interface LawLetter {
  name: string;
  meaning: string;
  unit: string;
  value: number | null;
  /** Changes as it runs (t, x, v, y), so a rewritten law can follow it. */
  live?: boolean;
}

export interface Law {
  /** `ball1:W`, `world:g`; read-only ones too (`ramp1:f`). */
  key: string;
  /** The element it belongs to, or 'world'. */
  el: string;
  title: string;
  /** The left side: the letter it works out. */
  lhs: string;
  /** '≤' for a rope (it can go slack). */
  rel?: '=' | '≤';
  /** The right side now: the student's, when they've rewritten it. */
  rhs: string;
  /** The right side the sandbox starts with. */
  base: string;
  unit: string;
  letters: LawLetter[];
  editable: boolean;
  changed: boolean;
  /** What it does, or why it can't be changed. Short. */
  note?: string;
  /** The rewritten right side doesn't read (it isn't used: the usual law is). */
  error?: string;
  /** Its value right now, when it can be worked out. */
  now?: number;
}

export interface LawGroup {
  /** The element, or 'world'. */
  id: string;
  label: string;
  laws: Law[];
}

/** What the laws read from a run in progress (world.frame()). */
export interface LawFrame {
  t: number;
  bodies: Record<string, { y: number; vx: number; vy: number } | undefined>;
  length?: Record<string, number | undefined>;
}

// ─── Reading a rewritten law ──────────────────────────────────────────

/** The letters each changeable law may use, and what it is. */
export const CHANGEABLE: Record<string, { lhs: string; letters: string[]; unit: string; limit: number }> = {
  g: { lhs: 'g', letters: ['t'], unit: 'm/s²', limit: 1000 },
  W: { lhs: 'W', letters: ['m', 'g', 'y', 't'], unit: 'N', limit: 1e6 },
  drag: { lhs: 'F_d', letters: ['k', 'v', 'm', 't'], unit: 'N', limit: 1e6 },
  springF: { lhs: 'F', letters: ['k', 'L_0', 'x', 't'], unit: 'N', limit: 1e6 },
  pushF: { lhs: 'F', letters: ['t'], unit: 'N', limit: 1e6 },
};

/** Which entry of CHANGEABLE a law key uses ('ball1:W' → 'W'), or null if it can't be changed. */
export function changeableOf(setup: Setup, key: string): keyof typeof CHANGEABLE | null {
  const [id, law] = key.split(':');
  if (id === 'world') return law === 'g' ? 'g' : null;
  const el = setup.els.find((e) => e.id === id);
  if (!el) return null;
  if (isBody(el)) return law === 'W' || law === 'drag' ? law : null;
  if (el.kind === 'spring' && law === 'F') return 'springF';
  if (el.kind === 'push' && law === 'F') return 'pushF';
  return null;
}

const FN: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  ln: Math.log,
  log: Math.log10,
  exp: Math.exp,
};

function evalNode(n: Node, s: Record<string, number>): number {
  switch (n.t) {
    case 'num':
      return n.v;
    case 'var':
      return s[n.name] ?? NaN;
    case 'const':
      return n.name === 'π' ? Math.PI : Math.E;
    case 'neg':
      return -evalNode(n.a, s);
    case 'fn':
      return FN[n.name](evalNode(n.a, s));
    case 'bin': {
      const a = evalNode(n.a, s);
      const b = evalNode(n.b, s);
      switch (n.op) {
        case '+':
          return a + b;
        case '-':
          return a - b;
        case '*':
          return a * b;
        case '/':
          return a / b;
        case '^':
          return a ** b;
      }
    }
  }
}

const plain = (name: string) => name.replace(/_(\w+)/, (_, s: string) => [...s].map((c) => '₀₁₂₃₄₅₆₇₈₉'[Number(c)] ?? c).join(''));

/**
 * A rewritten right side as a law, or why it can't be one. It may use only
 * `letters` (and numbers, π, e and the usual functions; angles in sin and cos
 * are radians, since t is in seconds). Its answer is kept within ±limit, and
 * anything that isn't a number (like √ of a negative) counts as 0.
 */
export function compileLaw(text: string, letters: string[], limit = 1e6): { fn: LawFn } | { error: string } {
  const src = text.trim();
  if (!src) return { error: 'Write the right side of the formula.' };
  if (src.includes('=')) return { error: 'Only the right side: leave out "… =".' };
  let node: Node;
  try {
    node = parseExpr(src, new Set(letters)).node;
  } catch (e) {
    return { error: e instanceof FormulaSyntaxError ? e.message : 'That doesn’t read as a formula.' };
  }
  const extra = [...varsOf(node)].filter((v) => !letters.includes(v));
  if (extra.length) {
    const can = letters.map(plain).join(', ');
    return { error: `${plain(extra[0])} isn’t one of its letters. It can use ${can}.` };
  }
  return {
    fn: (scope) => {
      const v = evalNode(node, scope);
      return Number.isFinite(v) ? Math.max(-limit, Math.min(limit, v)) : 0;
    },
  };
}

/** Every rewritten law of a setup that reads, as world.ts's Laws (the rest are left out, so the usual law runs). */
export function compileLaws(setup: Setup): Laws {
  const out: Laws = {};
  for (const [key, text] of Object.entries(setup.laws ?? {})) {
    const c = changeableOf(setup, key);
    if (!c) continue;
    const def = CHANGEABLE[c];
    const r = compileLaw(text, def.letters, def.limit);
    if ('fn' in r) out[key] = r.fn;
  }
  return out;
}

/** A setup with one law rewritten (or put back, with null or the usual text). */
export function withLaw(setup: Setup, key: string, text: string | null): Setup {
  const laws = { ...(setup.laws ?? {}) };
  if (text === null || !text.trim()) delete laws[key];
  else laws[key] = text.trim();
  const { laws: _old, ...rest } = setup;
  return { ...rest, ...(Object.keys(laws).length ? { laws } : {}) };
}

/** Whether any law that reads has been rewritten. */
export const lawsChanged = (setup: Setup) => Object.keys(compileLaws(setup)).length > 0;

// ─── The list ─────────────────────────────────────────────────────────

const tidy = (n: number) => String(+n.toPrecision(4));

const L = (name: string, meaning: string, unit: string, value: number | null, live = false): LawLetter => ({ name, meaning, unit, value, ...(live ? { live } : {}) });

function nameOf(el: El, setup: Setup): string {
  const n = /(\d+)$/.exec(el.id)?.[1] ?? '';
  const KIND: Record<string, string> = { ball: 'Ball', block: 'Block', cart: 'Cart', ramp: 'Ramp', platform: 'Platform', spring: 'Spring', rope: 'Rope', rod: 'Rod', pulley: 'Pulley', push: 'Push', probe: 'Probe' };
  const base = KIND[el.kind] ?? el.kind;
  if (el.kind === 'push' || el.kind === 'probe') {
    const on = setup.els.find((e) => e.id === el.body);
    return on ? `${base} on ${nameOf(on, setup)}` : base;
  }
  return n ? `${base} ${n}` : base;
}

/**
 * Every element's formulas, with their numbers now. With a frame, the letters
 * that change as it runs (t, v, y, a spring's length) show their values at that
 * moment, and each law its value now.
 */
export function lawsOf(setup: Setup, frame?: LawFrame | null): LawGroup[] {
  const t = frame?.t ?? 0;
  const g0 = setup.world.g;
  const edits = setup.laws ?? {};
  const groups: LawGroup[] = [];

  /** A changeable law, with the student's text if they've rewritten it. */
  const changeable = (key: string, el: string, title: string, base: string, letters: LawLetter[], note?: string): Law => {
    const c = changeableOf(setup, key)!;
    const def = CHANGEABLE[c];
    const text = edits[key];
    const r = text !== undefined ? compileLaw(text, def.letters, def.limit) : compileLaw(base, def.letters, def.limit);
    const scope = Object.fromEntries(letters.filter((l) => l.value !== null).map((l) => [l.name, l.value!]));
    const now = 'fn' in r && def.letters.every((n) => n in scope) ? r.fn(scope) : undefined;
    return {
      key,
      el,
      title,
      lhs: def.lhs,
      rhs: text ?? base,
      base,
      unit: def.unit,
      letters,
      editable: true,
      changed: text !== undefined && text.trim() !== base,
      ...(note ? { note } : {}),
      ...('error' in r && text !== undefined ? { error: r.error } : {}),
      ...(now !== undefined ? { now } : {}),
    };
  };
  const fixed = (key: string, el: string, title: string, lhs: string, rhs: string, unit: string, letters: LawLetter[], note: string, extra: Partial<Law> = {}): Law => ({
    key,
    el,
    title,
    lhs,
    rhs,
    base: rhs,
    unit,
    letters,
    editable: false,
    changed: false,
    note,
    ...extra,
  });

  // Gravity here, through its law if it's been rewritten (what the bodies feel).
  const gLaw = compileLaws(setup)['world:g'];
  const gNow = gLaw ? gLaw({ g: g0, t }) : g0;

  // ─── The world ───
  const world: Law[] = [
    changeable('world:g', 'world', 'Gravity', tidy(g0), [L('t', 'Time', 's', t, true)], 'How hard everything is pulled down. Set it in The world, or write your own, like 9.8 + t.'),
    fixed('world:N2', 'world', 'Newton’s second law', 'a', 'F/m', 'm/s²', [L('F', 'Total force', 'N', null), L('m', 'Mass', 'kg', null)], 'Each step, the sandbox adds up every force on a body and moves it this way.'),
  ];
  if (setup.world.ground) world.push(fixed('world:f', 'world', 'Friction on the ground', 'f', 'μ N', 'N', [L('μ', 'Friction coefficient', '', setup.world.groundMu), L('N', 'Normal force', 'N', null)], 'The physics engine works out friction itself, so this one can’t be changed.'));
  groups.push({ id: 'world', label: 'The world', laws: world });

  for (const el of setup.els) {
    const laws: Law[] = [];
    if (isBody(el) && !el.fixed) {
      const b = frame?.bodies[el.id];
      const v = b ? Math.hypot(b.vx, b.vy) : el.v0;
      const y = b ? b.y : el.y;
      laws.push(changeable(`${el.id}:W`, el.id, 'Weight', 'm g', [L('m', 'Mass', 'kg', el.m), L('g', 'Gravity', 'm/s²', gNow), L('y', 'Height', 'm', y, true), L('t', 'Time', 's', t, true)], 'Pulls it down.'));
      laws.push(
        changeable(
          `${el.id}:drag`,
          el.id,
          'Air drag',
          'k v^2',
          [L('k', 'Air drag', 'kg/m', setup.world.air), L('v', 'Speed', 'm/s', v, true), L('m', 'Mass', 'kg', el.m), L('t', 'Time', 's', t, true)],
          setup.world.air > 0 ? 'Pushes against the way it moves.' : 'Air drag is off (k = 0). Turn it up in The world, or write your own, like 0.5 v.',
        ),
      );
      laws.push(fixed(`${el.id}:e`, el.id, 'Bounce', 'v_2', 'e v_1', 'm/s', [L('e', 'Bounciness', '', el.e), L('v_1', 'Speed into a bump', 'm/s', null)], 'Speed after a bump. The physics engine does bumps itself, so this one can’t be changed.'));
      if (el.kind !== 'cart') laws.push(fixed(`${el.id}:f`, el.id, 'Friction', 'f', 'μ N', 'N', [L('μ', 'Friction coefficient', '', el.mu), L('N', 'Normal force', 'N', null)], 'Against something it touches, the friction uses that thing’s μ. The physics engine works it out, so it can’t be changed.'));
    } else if (isSurface(el)) {
      laws.push(fixed(`${el.id}:f`, el.id, 'Friction', 'f', 'μ N', 'N', [L('μ', 'Friction coefficient', '', el.mu), L('N', 'Normal force', 'N', null)], 'The physics engine works out friction itself, so this one can’t be changed.'));
    } else if (el.kind === 'spring') {
      const x = frame?.length?.[el.id] ?? null;
      laws.push(changeable(`${el.id}:F`, el.id, 'Hooke’s law', 'k (x - L_0)', [L('k', 'Spring constant', 'N/m', el.k), L('L_0', 'Rest length', 'm', el.rest), L('x', 'Length now', 'm', x, true), L('t', 'Time', 's', t, true)], 'Pulls its ends together when stretched, apart when squashed.'));
      if (el.damping > 0) laws.push(fixed(`${el.id}:b`, el.id, 'Damping', 'F_b', 'b v', 'N', [L('b', 'Damping', 'N·s/m', el.damping), L('v', 'How fast it stretches', 'm/s', null)], 'Added to the spring’s pull, so it slows down. It can’t be changed.'));
    } else if (el.kind === 'rope') {
      laws.push(fixed(`${el.id}:L`, el.id, 'Rope', 'd', 'L', 'm', [L('L', 'Length', 'm', el.length)], 'The distance between its ends never goes past its length. It can go slack.', { rel: '≤' }));
    } else if (el.kind === 'rod') {
      const len = frame?.length?.[el.id] ?? null;
      laws.push(fixed(`${el.id}:L`, el.id, 'Rod', 'd', 'L', 'm', [L('L', 'Length', 'm', len)], 'The distance between its ends stays the same.'));
    } else if (el.kind === 'pulley') {
      laws.push(fixed(`${el.id}:L`, el.id, 'Pulley', 'L_1 + L_2', 'L', 'm', [L('L', 'Rope length', 'm', null)], 'One side’s rope gets longer by as much as the other’s gets shorter.'));
    } else if (el.kind === 'push') {
      const when = el.duration > 0 ? `From ${tidy(el.start)} s for ${tidy(el.duration)} s.` : el.start > 0 ? `From ${tidy(el.start)} s on.` : 'All the time.';
      laws.push(changeable(`${el.id}:F`, el.id, 'Push', tidy(el.F), [L('t', 'Time', 's', t, true)], `${when} Write your own, like 20 sin(t).`));
    } else if (el.kind === 'probe') {
      const on = setup.els.find((e): e is BodyEl => e.id === el.body && isBody(e));
      if (on) {
        const b = frame?.bodies[on.id];
        const v = b ? Math.hypot(b.vx, b.vy) : on.v0;
        const y = b ? b.y : on.y;
        laws.push(fixed(`${el.id}:KE`, el.id, 'Kinetic energy', 'KE', '(1/2) m v^2', 'J', [L('m', 'Mass', 'kg', on.m), L('v', 'Speed', 'm/s', v, true)], 'What the probe reads as KE.', { now: 0.5 * on.m * v * v }));
        laws.push(fixed(`${el.id}:PE`, el.id, 'Potential energy', 'PE', 'm g y', 'J', [L('m', 'Mass', 'kg', on.m), L('g', 'Gravity', 'm/s²', gNow), L('y', 'Height', 'm', y, true)], 'What the probe reads as PE, from y = 0.', { now: on.m * gNow * y }));
      }
    }
    if (laws.length) groups.push({ id: el.id, label: nameOf(el, setup), laws });
  }
  return groups;
}
