import type { DetectedProblem } from '../math/detect';
import { evaluate, parseExpression } from '../math/expression';
import { amounts, GIVEN_Z, type Amount } from './detect';
import { twoStory } from './algebraStory';
import { cardsOdds, diceOdds } from './odds';
import { easier } from './units';

/**
 * Short word problems, told the way homework tells them: "a ball is thrown
 * straight up at 20 m/s, how high does it go". These run before every other
 * check, so each one asks for its own story words and every number it needs.
 * When something is missing or could mean two things, it stays null and the
 * problem goes on to the other checks, and to Ask UJI after that.
 */

type Inputs = Record<string, string>;
type Story = (s: string, raw: string, list: Amount[]) => DetectedProblem | null;
const hit = (type: DetectedProblem['type'], inputs: Inputs): DetectedProblem => ({ type, inputs });

const MASS = ['kg', 'g', 'lb', 'mg'];
const SPEED = ['m/s', 'km/h', 'mph', 'ft/s', 'km/s'];
const LENGTH = ['m', 'cm', 'km', 'ft', 'mm', 'mi', 'in'];
const TIME = ['s', 'min', 'h', 'ms'];
const of = (list: Amount[], units: string[]) => list.filter((a) => units.includes(a.u));
const box = (key: string, a?: Amount): Inputs => (a ? { [key]: a.v, [`${key}U`]: a.u } : {});
const WORDS: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', twelve: '12', twenty: '20' };
const digits = (s: string) => s.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty)\b/g, (w) => WORDS[w]);
const NUM = String.raw`(-?\d+(?:\.\d+)?|-?\.\d+)`;
const REST = /\bat rest\b|\bparked\b|\bstationary\b|\bnot moving\b|\bmotionless\b/;

const MOTION: Story = (s, _raw, list) => {
  // Falling for so many seconds.
  if (/\b(?:dropp\w*|fall\w*|fell|free ?fall)\b/.test(s) && !/thrown|rate|slope|°|parachut|terminal/.test(s) && of(list, TIME).length === 1 && !of(list, [...LENGTH, ...SPEED]).length) return hit('kinematics', { mode: 'fall', find: /how fast|speed|velocity/.test(s) ? 'v' : 'h', ...box('t', of(list, TIME)[0]) });
  const [v, d, t] = [of(list, SPEED), of(list, LENGTH), of(list, TIME)];
  // "How fast is it moving after falling 20 m"
  if (/\b(?:dropp\w*|fall\w*|fell)\b/.test(s) && /how fast|speed|velocity/.test(s) && !/thrown|rate|slope|°|parachut|terminal|water/.test(s) && d.length === 1 && !v.length && !t.length && list.every((a) => a === d[0] || MASS.includes(a.u))) return hit('kinematics', { mode: 'fall', find: 'v', ...box('h', d[0]) });
  if (v.length !== 1 || /°|deg|\bangle\b|spring|ramp/.test(s)) return null;
  // Thrown down from somewhere high: gravity helps, so down is the plus way.
  if (/\b(?:throw\w*|toss\w*)\b/.test(s) && /downwards?\b|straight down/.test(s) && !/upward/.test(s) && d.length === 1 && !t.length) {
    const feet = v[0].u === 'ft/s';
    const down: Inputs = { mode: 'suvat', ...box('v0', v[0]), a: feet ? '32.2' : '9.8', aU: feet ? 'ft/s^2' : 'm/s^2', ...box('d', d[0]) };
    const ask = s.slice(Math.max(0, s.search(/\b(?:how|what|find|when)\b/)));
    if (/how long|\btime\b|when\b/.test(ask) !== /how fast|speed|velocity/.test(ask)) return hit('kinematics', { ...down, find: /how fast|speed|velocity/.test(ask) ? 'v' : 't' });
    return null;
  }
  if (!/\b(?:throw\w*|toss\w*|launch\w*|shot|shoots?|fire[ds]?|kick\w*|hits?|jump\w*|projected)\b/.test(s) || !/straight up|upwards?\b|vertically|into the air|\b(?:thrown?|throws|tossed|kicked|jumps?|shot|hit) (?:it )?up\b/.test(s) || /downward/.test(s)) return null;
  const metric = v[0].u !== 'ft/s' && v[0].u !== 'mph';
  const up: Inputs = { mode: 'suvat', ...box('v0', v[0]), a: metric ? '-9.8' : '-32.2', aU: metric ? 'm/s^2' : 'ft/s^2' };
  const top: Inputs = { v: '0', vU: v[0].u };
  const tall: Inputs = metric ? {} : { dU: 'ft' };
  // From a roof: it lands that far below where it started.
  // How fast it's going as it passes some height.
  if (/how fast|speed|velocity/.test(s) && d.length === 1 && !t.length && /\b(?:when|at)\b[^.?]*(?:\bhigh\b|\babove\b|\bheight\b|\bup\b)/.test(s) && !/\b(?:from|off)\b/.test(s)) return hit('kinematics', { ...up, ...box('d', d[0]), find: 'v' });
  const roof = /\b(?:from|off|top of|above)\b[^.?]*\b(?:building|roof|cliff|platform|bridge|tower|balcony|ground)\b/.test(s) || /\bheight of\b/.test(s);
  if (d.length > 1 || t.length > 1) return null;
  if (/how high|(?:maximum|max|greatest|highest) (?:height|point)|peak/.test(s) && !/how long|\btime\b|when\b/.test(s) && !t.length) return d.length ? null : hit('kinematics', { ...up, ...top, ...tall, find: 'd' });
  if (/how long|\btime\b|when\b/.test(s) && !t.length) {
    if (/(?:reach|to|at)\s+(?:the|its|it's)\s+(?:top|maximum|max|highest|peak|greatest)/.test(s)) return hit('kinematics', { ...up, ...top, find: 't' });
    if (/ground|land|back|come down|in the air|return|hits?/.test(s)) {
      if (!d.length) return hit('kinematics', { mode: 'suvat', ...box('v0', v[0]), v: `-${v[0].v}`, vU: v[0].u, a: up.a, aU: up.aU, find: 't' });
      return roof ? hit('kinematics', { ...up, d: `-${d[0].v}`, dU: d[0].u, find: 't' }) : null;
    }
  }
  if (t.length === 1 && !d.length) {
    if (/how fast|velocity|speed/.test(s.slice(s.search(/how|what|find/)))) return hit('kinematics', { ...up, ...box('t', t[0]), find: 'v' });
    if (/how high|height|where|position/.test(s)) return hit('kinematics', { ...up, ...box('t', t[0]), ...tall, find: 'd' });
  }
  return null;
};

const FORCES: Story = (s, _raw, list) => {
  const m = of(list, MASS);
  const acc = of(list, ['m/s^2', 'ft/s^2']);
  if (/elevator|\blift\b/.test(s) && m.length === 1 && acc.length === 1 && /scale|tension|normal|apparent|weigh|force/.test(s)) return hit('forces', { mode: 'elevator', ...box('m', m[0]), ...box('a', acc[0]), ...(/downward|going down|\bdown at\b/.test(s) && !/slow|decelerat/.test(s) && !acc[0].v.startsWith('-') ? { a: `-${acc[0].v}` } : {}) });
  if (/pulley|atwood/.test(s) && m.length === 2 && !/table|ramp|incline|friction|surface|°/.test(s)) return hit('forces', { mode: 'atwood', ...box('m1', m[0]), ...box('m2', m[1]) });
  const deg = /(\d+(?:\.\d+)?)\s*(?:°|-?\s*deg)/.exec(s)?.[1];
  const mu = /(?:coefficient\b[^.?\d]*|[μµ]\s*(?:_?[ks])?\s*(?:=|is|of)?\s*|\bmu\s*=?\s*)(\d*\.\d+|\d+)/.exec(s)?.[1];
  if (m.length !== 1 || of(list, SPEED).length || /pulley|collid|spring/.test(s)) return null;
  if (deg && /\b(?:ramp|incline\w*|slope|hill|inclined)\b/.test(s) && !/roll|pull|push|\bup the\b/.test(s) && (mu || !/friction/.test(s) || /frictionless|no friction|without friction|ignor\w+ friction/.test(s)) && /accelerat|force|how fast|slide/.test(s)) {
    const L = of(list, LENGTH);
    return L.length > 1 ? null : hit('forces', { mode: 'incline', ...box('m', m[0]), angle: deg, mu: mu ?? '0', ...box('L', L[0]) });
  }
  const F = of(list, ['N', 'kN', 'lbf']);
  if (!deg && mu && F.length === 1 && /friction/.test(s) && !of(list, LENGTH).length) return hit('forces', { mode: 'friction', ...box('F', F[0]), ...box('m', m[0]), mu });
  return null;
};

const WORK: Story = (s, _raw, list) => {
  const [m, d] = [of(list, MASS), of(list, LENGTH)];
  const [v, t] = [of(list, SPEED), of(list, TIME)];
  // From a height with nothing lost: a roller coaster, a sled, a swing.
  if (/coaster|sled|skier|skateboard|slides? down|swing|frictionless|cart|bottom/.test(s) && /how fast|speed|velocity/.test(s) && /height|tall|high|hill/.test(s) && d.length === 1 && v.length < 2 && !t.length && !/°|deg|coefficient|spring|loop|roll(?:s|ing) without/.test(s) && (v.length || /rest/.test(s))) return hit('energy', { mode: 'drop', find: 'v', ...box('h', d[0]), ...(v[0] ? box('v0', v[0]) : { v0: '0', v0U: 'm/s' }), ...box('m', m[0]) });
  // Work done against gravity.
  if (/\b(?:lift|rais|hoist|carr(?:y|ies|ied)|climb)\w*/.test(s) && /\bwork\b|\benergy\b/.test(s) && m.length === 1 && d.length === 1 && !of(list, [...SPEED, ...TIME, 'N', 'W']).length && !/°|deg/.test(s)) return hit('energy', { mode: 'pe', find: 'PE', ...box('m', m[0]), ...box('h', d[0]) });
  const k = list.filter((a) => /^N\/(?:m|cm)$/.test(a.u));
  if (/spring/.test(s) && k.length === 1 && k[0].u === 'N/m') {
    if (/energy|\bwork\b/.test(s) && d.length === 1 && !m.length) return hit('energy', { mode: 'spring', find: 'PE', k: k[0].v, kU: 'N/m', ...box('x', d[0]) });
    if (/period|oscillat|frequency|vibrat|bounc/.test(s) && m.length === 1 && d.length < 2) return hit('oscillations', { mode: 'spring', find: 'T', ...box('m', m[0]), k: k[0].v, kU: 'N/m', ...box('A', d[0]) });
  }
  if (/pendulum/.test(s) && !/ballistic|energy|speed|height|physical/.test(s)) {
    const t = of(list, TIME);
    if (d.length === 1 && !t.length) return hit('oscillations', { mode: 'pendulum', find: 'T', ...box('L', d[0]) });
    if (t.length === 1 && !d.length && /length|how long/.test(s)) return hit('oscillations', { mode: 'pendulum', find: 'L', ...box('T', t[0]) });
  }
  return null;
};

/** A force that stops or starts something, and two things pushing apart. */
const PUSH: Story = (s, _raw, list) => {
  const [m, v, t, F] = [of(list, MASS), of(list, SPEED), of(list, TIME), of(list, ['N', 'kN'])];
  if (/force/.test(s) && m.length === 1 && t.length === 1 && v.length && v.length < 3 && !F.length && !of(list, LENGTH).length && !/friction|°|circle|curve/.test(s)) {
    const stops = /\bstops?\b|to rest|to a (?:complete )?(?:stop|halt)/.test(s);
    const starts = /from rest|initially at rest/.test(s);
    if (v.length === 1 && stops === starts) return null;
    const zero = (k: string): Inputs => ({ [k]: '0', [`${k}U`]: v[0].u });
    // Hit back, bounced off: it leaves the other way.
    const back = v.length === 2 && !v[1].v.startsWith('-') && /\bback\b|opposite|rebound|bounce|return|revers/.test(s) ? '-' : '';
    return hit('momentum', { mode: 'impulse', find: 'F', ...box('t', t[0]), ...box('m', m[0]), ...(v.length === 2 ? { ...box('v0', v[0]), v: `${back}${v[1].v}`, vU: v[1].u } : stops ? { ...box('v0', v[0]), ...zero('v') } : { ...zero('v0'), ...box('v', v[0]) }) });
  }
  if (/push(?:es)? (?:off|away)|recoil|explo|breaks? apart|fires?\b|shoots?/.test(s) && m.length === 2 && v.length === 1 && !/collid|°|height/.test(s)) {
    // The one that's moving is the mass said last before the speed.
    const mover = m[1].at < v[0].at ? m[1] : m[0];
    const other = mover === m[0] ? m[1] : m[0];
    return hit('momentum', { mode: 'explosion', ...box('m1', mover), ...box('v1', v[0]), ...box('m2', other) });
  }
  return null;
};

/** Two things meeting: which speed belongs to which mass goes by what's said right after each mass. */
const COLLISION: Story = (s, _raw, list) => {
  const m = of(list, MASS);
  if (m.length !== 2 || !/collid|collision|\bhits?\b|strikes?|bumps?|crash|catch|runs? into|stick|couple|embed|lodge|\block/.test(s) || /°|deg|height|spring|friction|bullet[^.]*block[^.]*(?:swing|rise)/.test(s)) return null;
  const sticky = /stick|together|couple|\block|embed|lodge|(?:perfectly |completely |totally )inelastic/.test(s);
  const bouncy = !sticky && /(?<!in)elastic/.test(s);
  if (sticky === bouncy) return null;
  const low = easier(_raw).toLowerCase();
  const parts = [low.slice(m[0].end, m[1].at), low.slice(m[1].end)];
  const speedIn = (from: number, to: number) => list.filter((a) => SPEED.includes(a.u) && a.at >= from && a.at < to);
  const v = [speedIn(m[0].end, m[1].at), speedIn(m[1].end, Infinity)];
  const early = speedIn(0, m[0].at);
  if (early.length || v[0].length > 1 || v[1].length > 1 || !(v[0].length || v[1].length)) return null;
  // "Hits a stationary 1 kg block": said just before the mass.
  const before = [low.slice(0, m[0].at), low.slice(m[0].end, m[1].at)].map((p) => /\b(?:stationary|motionless|resting|parked)\s*$/.test(p));
  // "Hits a parked 1500 kg car at 20 m/s": the speed is the one that's moving.
  if (!v[0].length && v[1].length === 1 && (before[1] || REST.test(parts[1])) && !REST.test(parts[0].replace(/\b(?:stationary|motionless|resting|parked)\s*$/, ''))) v.splice(0, 2, v[1], []);
  const still = parts.map((p, j) => !v[j].length && (before[j] || (REST.test(j ? p : p.replace(/\b(?:stationary|motionless|resting|parked)\s*$/, '')))));
  if (v.some((x, j) => !x.length && !still[j])) return null;
  const back = v[0].length && v[1].length && /opposite|toward|head[- ]on|\bleft\b[^.]*\bright\b|\bright\b[^.]*\bleft\b|west[^.]*east|east[^.]*west/.test(low);
  return hit('momentum', { mode: 'collision', kind: sticky ? 'sticky' : 'elastic', ...box('m1', m[0]), ...(v[0][0] ? box('v1', v[0][0]) : { v1: '0', v1U: 'm/s' }), ...box('m2', m[1]), ...(v[1][0] ? { v2: `${back && !v[1][0].v.startsWith('-') ? '-' : ''}${v[1][0].v}`, v2U: v[1][0].u } : { v2: '0', v2U: 'm/s' }) });
};

const TURNING: Story = (s, _raw, list) => {
  const [m, v, d, t] = [of(list, MASS), of(list, SPEED), of(list, LENGTH), of(list, TIME)];
  if (/centripetal|\bcurve\b|circular|in a circle|around a (?:circle|track)|roundabout/.test(s) && !/bank|friction|°|loop|vertical|charge|magnetic|orbit/.test(s) && m.length === 1 && v.length === 1 && d.length === 1 && /force/.test(s)) {
    const r = /diameter/.test(s) ? { r: String(Number(d[0].v) / 2), rU: d[0].u } : box('r', d[0]);
    return hit('circular', { mode: 'centripetal', find: 'F', ...box('m', m[0]), ...box('v', v[0]), ...r });
  }
  if (/tension/.test(s) && /circle|whirl|swung|swing/.test(s) && !/vertical|bottom|top|°|pendulum/.test(s) && m.length === 1 && v.length === 1 && d.length === 1) return hit('circular', { mode: 'centripetal', find: 'F', ...box('m', m[0]), ...box('v', v[0]), ...box('r', d[0]) });
  // Something going around Earth: its height is measured from the ground, its orbit from the middle.
  if (/satellite|space station|\biss\b|orbit/.test(s) && /earth/.test(s) && /speed|fast|velocity|period|how long/.test(s) && d.length === 1 && ['km', 'm'].includes(d[0].u) && !m.length && !v.length) {
    const km = Number(d[0].v) / (d[0].u === 'm' ? 1000 : 1);
    const high = /above|altitude|height|surface/.test(s);
    return hit('circular', { mode: 'orbit', M: '5.972e24', rOrbit: String(Number((km + (high ? 6371 : 0)).toPrecision(10))), rOrbitU: 'km' });
  }
  if (/see-?saw|teeter|balance/.test(s) && /pivot|fulcrum|see-?saw|center|centre|middle/.test(s) && m.length === 2 && d.length === 1) {
    const first = Math.abs(d[0].at - m[0].end) <= Math.abs(d[0].at - m[1].end) ? 0 : 1;
    return hit('rotation', { mode: 'seesaw', find: 'd2', ...box('m1', m[first]), ...box('d1', d[0]), ...box('m2', m[1 - first]) });
  }
  // The pull between two things in space.
  if (/gravitational (?:force|attraction|pull)|force of gravity between/.test(s)) {
    const SKY: Record<string, string> = { earth: '5.972e24', moon: '7.348e22', sun: '1.989e30', mars: '6.417e23', jupiter: '1.898e27' };
    const APART: Record<string, string> = { 'earth,moon': '3.844e8', 'earth,sun': '1.496e11' };
    const named = Object.keys(SKY).filter((k) => new RegExp(`\\b${k}\\b`).test(s));
    const kg = list.filter((a) => a.u === 'kg');
    if (named.length === 2 && !kg.length) {
      const r = d.length === 1 ? box('r', d[0]) : APART[named.join(',')] ? { r: APART[named.join(',')], rU: 'm' } : null;
      return r && hit('circular', { mode: 'gravity', find: 'F', m1: SKY[named[0]], m2: SKY[named[1]], ...r });
    }
    const twin = kg.length === 1 && /\b(?:two|2)\s+(?:identical\s+|equal\s+)?\d[\d.]*\s*-?kg|\beach\b/.test(s) ? kg[0] : kg[1];
    if (kg.length && twin && kg.length < 3 && d.length === 1) return hit('circular', { mode: 'gravity', find: 'F', m1: kg[0].v, m2: twin.v, ...box('r', d[0]) });
  }
  // Something spinning up or down: any three of ω₀, ω, α, t and the turn.
  const w = of(list, ['rad/s', 'rpm']);
  const al = list.filter((a) => /^rad\/s(?:\^2|²)$/.test(a.u));
  const turn = of(list, ['rad', 'rev']);
  if ((w.length || al.length) && /angular|spin|rotat|wheel|turn|revol|disk|fan|flywheel/.test(s) && !m.length && !d.length && w.length < 3 && t.length < 2 && al.length < 2 && turn.length < 2) {
    const got: Inputs = {};
    if (/from rest|starts? at rest/.test(s)) Object.assign(got, { w0: '0', w0U: 'rad/s' }, box('w', w[0]));
    else if (/to rest|to a stop|\bstops?\b/.test(s)) Object.assign(got, box('w0', w[0]), { w: '0', wU: 'rad/s' });
    else Object.assign(got, box('w0', w[0]), box('w', w[1]));
    if (al[0]) Object.assign(got, { alpha: `${/slow|decelerat/.test(s) && !al[0].v.startsWith('-') ? '-' : ''}${al[0].v}`, alphaU: 'rad/s^2' });
    Object.assign(got, box('t', t[0]), box('turn', turn[0]));
    const has = Object.keys(got).filter((k) => !k.endsWith('U'));
    if (has.length !== 3) return null;
    const ask = s.slice(Math.max(0, s.search(/\b(?:what|how|find|calculate|determine)\b/)));
    const want = /angular acceleration/.test(ask) ? 'alpha' : /how long|\btime\b/.test(ask) ? 't' : /how many (?:turns|rev\w*|radians|rotations)|how far|angular displacement|through what angle/.test(ask) ? 'turn' : /how fast|angular (?:speed|velocity)/.test(ask) ? 'w' : '';
    const free = ['alpha', 't', 'turn', 'w', 'w0'].filter((k) => !has.includes(k));
    return hit('rotation', { mode: 'spin', find: free.includes(want) ? want : free[0], ...got });
  }
  if (/torque/.test(s) && !m.length) {
    const F = of(list, ['N', 'kN', 'lbf']);
    const deg = /(\d+(?:\.\d+)?)\s*(?:°|deg)/.exec(s)?.[1];
    if (F.length === 1 && d.length === 1) return hit('rotation', { mode: 'torque', find: 'tau', ...box('F', F[0]), ...box('r', d[0]), ...(deg ? { angle: deg } : {}) });
  }
  return null;
};

const FLUIDS: Story = (s, _raw, list) => {
  const d = of(list, LENGTH);
  const [mass, vol] = [of(list, MASS), of(list, ['m^3', 'L', 'cm^3', 'mL'])];
  // A pipe that narrows, or opens out: the speed goes with the size said first.
  const flow = of(list, SPEED);
  if (/\b(?:pipe|hose|tube|nozzle)\b/.test(s) && /narrow|widens?|nozzle|constrict|expands? to/.test(s) && !/pressure|\bpa\b/.test(s) && flow.length === 1 && d.length === 2 && list.length === 3) {
    const wide = d.map((a) => ({ v: /radius|radii/.test(s) ? String(Number(a.v) * 2) : a.v, u: a.u, at: 0, end: 0 }));
    return Number(wide[0].v) > Number(wide[1].v) || wide[0].u !== wide[1].u ? hit('fluids', { mode: 'continuity', find: 'v2', ...box('v1', flow[0]), ...box('d1', wide[0]), ...box('d2', wide[1]) }) : hit('fluids', { mode: 'continuity', find: 'v1', ...box('v2', flow[0]), ...box('d2', wide[0]), ...box('d1', wide[1]) });
  }
  if (/float|sink|buoyan/.test(s) && !/apparent/.test(s) && (/water|\bsea|ocean|lake|pool/.test(s) || !/densit|\boil\b|mercury|alcohol|liquid|fluid|\bair\b|helium|balloon|honey|syrup|\bmilk\b|gasoline/.test(s)) && vol.length === 1 && mass.length === 1) return hit('fluids', { mode: 'buoyancy', ...box('V', vol[0]), ...box('m', mass[0]), rhoF: /\bsea|ocean|salt/.test(s) ? '1025' : '1000', rhoFU: 'kg/m^3' });
  if (/\bpressure\b/.test(s) && /under\s?water|\bdeep\b|depth|below the surface|bottom of|\bdive|submer|down in/.test(s) && /water|\bsea|ocean|lake|pool|dive|submar|tank/.test(s) && d.length === 1 && !of(list, ['Pa', 'kPa', 'atm', 'N']).length)
    return hit('fluids', { mode: 'pressure', find: 'P', rho: /\bsea|ocean|salt/.test(s) ? '1025' : '1000', rhoU: 'kg/m^3', ...box('h', d[0]), kind: /absolute|total/.test(s) ? 'abs' : 'gauge' });
  return null;
};

const CHEM: Story = (s, raw, list) => {
  // "What is the pOH if the pH is 4"
  const ph = /\b(poh|ph)\b\s*(?:is|of|=|:)?\s*(\d+(?:\.\d+)?)\b(?!\.?\d|\s*(?:m|mm|mol|molar)\b)/.exec(s);
  if (ph && /what|find|calculate/.test(s) && !/buffer|titrat|\bk[ab]\b|pk[ab]|ml\b|dilut/.test(s)) return hit('acids', { mode: 'ph', c_have: ph[1] === 'ph' ? 'pH' : 'pOH', x: ph[2] });
  // "25 mL of 0.1 M HCl is neutralized by 20 mL of NaOH"
  if (/neutrali[sz]|titrat/.test(s) && /\bhcl\b|hno3|hbr\b/.test(s) && /naoh|koh/.test(s)) {
    const [c, v] = [of(list, ['M']), of(list, ['mL', 'L'])];
    if (c.length === 1 && v.length === 2 && v[0].u === v[1].u) {
      const near = Math.abs(v[0].end - c[0].at) + Math.abs(v[0].at - c[0].end) < Math.abs(v[1].end - c[0].at) + Math.abs(v[1].at - c[0].end) ? 0 : 1;
      const acidFirst = s.search(/hcl|hno3|hbr/) < s.search(/naoh|koh/);
      const [acid, base] = acidFirst ? [0, 1] : [1, 0];
      if (near === base) return hit('acids', { mode: 'titration', c_acid: 'strong', Ca: near === acid ? c[0].v : '', ...box('Va', v[acid]), Cb: near === base ? c[0].v : '', Ve: v[base].v });
    }
  }
  // "How many grams of CO2 are made from burning 16 g of CH4": burning always means + O₂ → CO₂ + H₂O.
  if (/\bburn\w*|combust/.test(s) && !/->|→|=|\bkj\b|heat|energy/.test(s)) {
    const fuel = /\b(C\d*H\d*(?:O\d*|OH)?)\b/.exec(raw.replace(/[₀-₉]/g, (c) => String('₀₁₂₃₄₅₆₇₈₉'.indexOf(c))).replace(/\bCO2\b|\bH2O\b|\bO2\b/g, ' '))?.[1];
    const g = list.filter((a) => a.u === 'g' || a.u === 'mol');
    const product = /\bco2|co₂|carbon dioxide/.test(s) ? 'CO2' : /\bh2o|h₂o|water/.test(s) ? 'H2O' : /\bo2\b|o₂|oxygen/.test(s) ? 'O2' : '';
    if (fuel && g.length === 1 && product) return hit('stoich', { mode: 'amounts', eq: `${fuel} + O2 -> CO2 + H2O`, c_a: fuel, c_b: product, c_ub: /\bstp\b/.test(s) && /lit(?:er|re)|volume/.test(s) && !/moles of (?:co|h2|h₂|o)/.test(s) ? 'L' : /how many moles|moles of (?:co|h2|h₂|o)/.test(s) ? 'mol' : 'g', amt: g[0].v, amtU: g[0].u });
  }
  if (/\bstp\b|standard temperature and pressure/.test(s) && !/density|molar mass/.test(s)) {
    const [n, V] = [list.filter((a) => a.u === 'mol'), of(list, ['L', 'mL'])];
    const stp: Inputs = { mode: 'ideal', P: '1', PU: 'atm', T: '273.15', TU: 'K' };
    if (n.length === 1 && !V.length) return hit('gases', { ...stp, n: n[0].v, nU: 'mol' });
    if (V.length === 1 && !n.length && /how many mol/.test(s)) return hit('gases', { ...stp, ...box('V', V[0]) });
  }
  // Watering down a strong solution: C₁V₁ = C₂V₂.
  const C = of(list, ['M', 'mM']);
  const V = of(list, ['L', 'mL']);
  if (C.length === 2 && V.length === 1 && C[0].u === C[1].u && /\bfrom\b|dilut|stock|prepare|make/.test(s) && !/titrat|neutrali|ph\b/.test(s)) {
    const [hi, lo] = Number(C[0].v) > Number(C[1].v) ? [C[0], C[1]] : [C[1], C[0]];
    // The volume belongs to the concentration it's said next to.
    const nearHi = Math.min(Math.abs(V[0].at - hi.end), Math.abs(hi.at - V[0].end)) < Math.min(Math.abs(V[0].at - lo.end), Math.abs(lo.at - V[0].end));
    return hit('solutions', { mode: 'dilute', ...box('C1', hi), ...box('C2', lo), ...box(nearHi ? 'V1' : 'V2', V[0]) });
  }
  return null;
};

const CHANCE: Story = (raw0) => {
  const s = digits(raw0);
  // Two dice, or one card: count the ways out of 36 or 52.
  const ways = /probab|chance|likely|odds/.test(s) ? (diceOdds(s) ?? cardsOdds(s)) : null;
  if (ways) return hit('probability', { mode: 'one', k: String(ways[0]), n: String(ways[1]) });
  // A few cards at once, all of one kind.
  if (/\bdeck\b|\bcards?\b|\baces?\b/.test(s) && /probab|chance|likely|odds/.test(s) && /draw|pick|pull|get|deal/.test(s) && !/\bor\b|given|\bthen\b|not\b/.test(s)) {
    const ranks = /\b(aces|kings|queens|jacks)\b/.test(s) ? 1 : /face cards/.test(s) ? 3 : 13;
    const suits = /\b(hearts|spades|clubs|diamonds)\b/.test(s) ? 1 : /\b(red|black)\b/.test(s) ? 2 : 4;
    const many = /(\d+)\s+(?:red |black )?(?:aces|kings|queens|jacks|face cards|hearts|spades|clubs|diamonds|red cards|black cards)\b/.exec(s)?.[1] ?? (/\bboth\b/.test(s) ? '2' : '');
    if (!many || many === '1' || ranks * suits === 52) return null;
    return /at least/.test(s) ? null : hit('probability', { mode: 'draw', c_back: /(?<!without )(?:with replac|replaced)/.test(s) ? 'yes' : 'no', k: String(ranks * suits), n: '52', t: /(\d+)\s+cards\b/.exec(s)?.[1] ?? many, x: many });
  }
  // Two or three taken out of a bag together, all the same color.
  const bag = [...s.matchAll(/(\d+)\s+([a-z]+)(?=\s*(?:,|and\b|marbles?|balls?|socks?|cand\w+|tiles?|pens?|beads?|chips?|counters?|sweets?|boys?|girls?|[.?]))/g)].map((q) => [Number(q[1]), q[2].replace(/s$/, '')] as const).filter(([, c]) => !/^(?:marble|ball|sock|tile|pen|bead|chip|counter|sweet|are|is|cand\w*)$/.test(c));
  if (bag.length > 1 && /probab|chance|likely|odds/.test(s) && /replac|\bboth\b|at (?:once|the same time)/.test(s) && !/\bor\b|at least|given|\bthen\b|different|not\b|neither|followed|first/.test(s.replace(/without|not replac\w*/g, ''))) {
    const taken = /(\d+)\s+(?:marbles?|balls?|socks?|tiles?|pens?|beads?|chips?|counters?|cand\w+|sweets?|people|students|kids)?\s*(?:are|is)?\s*(?:randomly |chosen at random |both )?(?:drawn|picked|chosen|taken|selected|pulled)|(?:draw|pick|choose|take|select|pull)s?\s+(?:out\s+)?(\d+)/.exec(s);
    const t = taken?.[1] ?? taken?.[2] ?? (/\bboth\b/.test(s) ? '2' : '');
    const ask = s.slice(s.search(/probab|chance|likely|odds/));
    const pick = bag.filter(([, c]) => new RegExp(`\\b${c}`).test(ask));
    const x = /\b(?:both|all)\b/.test(ask) ? t : new RegExp(`(\\d+)\\s+${pick[0]?.[1]}`).exec(ask)?.[1] ?? '';
    if (t && x && pick.length === 1) return hit('probability', { mode: 'draw', c_back: /(?<!without )(?:with replac|\breplaced)|put(?:ting)? (?:it|them) back/.test(s) && !/not replaced|n't replaced/.test(s) ? 'yes' : 'no', k: String(pick[0][0]), n: String(bag.reduce((a, [k]) => a + k, 0)), t, x });
  }
  // Codes and passwords: a choice for every place.
  const code = /(\d+)[- ]?(?:letter|digit|character|number)\w*\s+(?:passwords?|codes?|pins?|words?|plates?|combinations?)/.exec(s);
  if (code && /how many/.test(s) && /repeat|reus/.test(s)) {
    const named = /\b(?:letters?|digits?|numbers?)\s+((?:[a-z0-9]\b\s*,?\s*(?:and\s+)?){3,})/.exec(s)?.[1].match(/\b[a-z0-9]\b/g);
    const pool = named ? String(new Set(named).size) : /(\d+)\s+letters/.exec(s.replace(code[0], ' '))?.[1] ?? (/letter/.test(code[0]) ? '26' : /digit|pin/.test(code[0]) ? '10' : '');
    if (pool) return hit('counting', { mode: 'pick', c_order: 'yes', c_again: /no repeat|not repeat|without repeat|can(?:'|’)?t repeat|cannot repeat|(?:not|n't) (?:be )?repeat|repeats? (?:is|are) not/.test(s) ? 'no' : 'yes', n: pool, r: code[1] });
  }
  // The same thing every time: "3 heads in a row", "rolling a 6 twice in a row".
  const COUNT: Record<string, string> = { twice: '2', two: '2', three: '3', four: '4', five: '5', six: '6' };
  if (/in a row|consecutive|both times|every time/.test(s) && /probab|chance|likely|odds/.test(s) && !/at least|biased|weighted|unfair|given|children|kids|\bnot\b|without|\bthen\b|followed by|\bafter\b|\bin\s+\d+\s+(?:flips|tosses|rolls|tries)|(?:heads.*tails|tails.*heads)/.test(s)) {
    const k = /(?:(\d+)|(twice|two|three|four|five|six))\s+(?:times\s+)?(?:(?:heads?|tails?|six(?:es)?|\d+s)\s+)?(?:in a row|consecutive)/.exec(s) ?? /(?:(\d+)|(two|three|four|five|six))\s+consecutive/.exec(s);
    const times = k && (k[1] ?? COUNT[k[2]]);
    const face = /\b(?:heads?|tails?)\b/.test(s) ? '0.5' : /\b(?:die|dice|roll\w*)\b/.test(s) && /(?:\ba|\ban|\bthe number)\s+(?:[1-6]|one|two|three|four|five|six)\b|six(?:es)?\b/.test(s) && !/sum|even|odd|greater|less|sided/.test(s) ? '1/6' : '';
    if (times && face && Number(times) >= 2 && Number(times) <= 50) return hit('distributions', { mode: 'bin', c_how: 'eq', n: times, p: face, k: times });
  }
  // Coins flipped n times, k of them heads.
  if (/\b(?:flip|toss)\w*/.test(s) && /coins?\b|heads|tails/.test(s) && /probab|chance|likely/.test(s) && !/biased|weighted|unfair|given|in a row|first/.test(s)) {
    const n = /(\d+)\s+times/.exec(s)?.[1] ?? /(\d+)\s+(?:coin )?(?:flips|tosses)/.exec(s)?.[1] ?? /(\d+)\s+(?:fair\s+)?coins/.exec(s)?.[1];
    if (!n) return null;
    const m = /(exactly|at least|at most|more than|fewer than|less than|all|no|\bget(?:ting)?)?\s*(\d+)?\s*(?:of them\s+)?(?:are\s+|be\s+|land(?:ing)?\s+(?:on\s+)?)?(heads?|tails?)/.exec(s.slice(s.search(/probab|chance|likely/)));
    if (!m) return null;
    const how = m[1] ?? '';
    const k = how === 'all' ? n : how === 'no' ? '0' : m[2];
    if (!k || Number(k) > Number(n)) return null;
    const [c_how, kk] = how === 'at least' ? ['ge', k] : how === 'at most' ? ['le', k] : how === 'more than' ? ['ge', String(Number(k) + 1)] : /fewer|less/.test(how) ? ['le', String(Number(k) - 1)] : ['eq', k];
    return hit('distributions', { mode: 'bin', c_how, n, p: '0.5', k: kk });
  }
  // A z-score, or how much of a normal curve is past a number.
  const m = new RegExp(String.raw`\bmean\b\s*(?:is|of|=|:|μ\s*=)?\s*${NUM}|μ\s*=\s*${NUM}`).exec(s);
  const sd = new RegExp(String.raw`(?:standard deviation|std\.? ?dev\.?|\bs\.?d\.?|\bσ)\s*(?:is|of|=|:)?\s*${NUM}`).exec(s);
  if (!m || !sd) return null;
  const base = { mode: 'area', m: m[1] ?? m[2], s: sd[1] };
  // A z-score that's given, not asked for, is the Formula window's.
  if (GIVEN_Z.test(s)) return null;
  const tail = /\b(top|highest|upper|bottom|lowest|lower)\s+(\d+(?:\.\d+)?)\s*(?:%|percent)/.exec(s);
  if (tail) return hit('distributions', { mode: 'inv', m: base.m, s: base.s, c_tail: /top|high|upper/.test(tail[1]) ? 'top' : 'low', p: tail[2] });
  const p = new RegExp(String.raw`p\s*\(\s*(?:${NUM}\s*(?:<|≤|<=)\s*)?x\s*(<=|>=|<|>|≤|≥)\s*${NUM}\s*\)`).exec(s);
  if (p) return p[1] ? hit('distributions', { ...base, c_side: 'between', x: p[1], y: p[3] }) : hit('distributions', { ...base, c_side: /[>≥]/.test(p[2]) ? 'above' : 'below', x: p[3] });
  return null;
};

const TRIANGLES: Story = (s, _raw, list) => {
  // A ladder leaning at an angle: its length is the long side.
  if (/\bladder\b/.test(s) && /lean|against|wall|reach/.test(s) && !/slid|slip|rate/.test(s)) {
    const deg = /(\d+(?:\.\d+)?)\s*(?:°|-?\s*deg)/.exec(s)?.[1];
    const d = of(list, LENGTH);
    if (deg && d.length === 1 && Number(deg) < 90) return hit('trig', /(?:foot|base|bottom)[^.?]*\bfrom\b/.test(s) ? { angle: deg, opp: '', adj: d[0].v, hyp: '' } : { angle: deg, opp: '', adj: '', hyp: d[0].v });
  }
  if (/triangle/.test(s) && /\bsides?\b/.test(s) && !/right|isosceles|equilateral|similar|base|height|altitude/.test(s)) {
    const deg = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(?:°|-?\s*deg)/g)].map((m) => m[1]);
    const plain = s.replace(/(\d+(?:\.\d+)?)\s*(?:°|-?\s*deg\w*)/g, ' ');
    const l = [...plain.matchAll(/(?<![\w.])\d+(?:\.\d+)?/g)].map((m) => m[0]);
    if (/\barea\b/.test(s) && !/perimeter/.test(s)) {
      if (l.length === 3 && !deg.length) return hit('triArea', { mode: 'area', a: l[0], b: l[1], c: l[2] });
      if (l.length === 2 && deg.length === 1 && /included|between/.test(s)) return hit('triArea', { mode: 'area', a: l[0], b: l[1], cA: deg[0] });
    } else if (l.length === 2 && deg.length === 1 && /included|between/.test(s)) return hit('anyTriangle', { mode: 'any', a: l[0], b: l[1], cA: deg[0] });
  }
  return null;
};

const NUMBERS: Story = (s0, raw, list) => {
  const s = digits(s0);
  // The same price or recipe, for a different amount: 3 cups for 24 cookies, how much for 40?
  const same = /(\d+(?:\.\d+)?)\s+(?:([a-z]+)\s+(?:of\s+[a-z]+\s+)?)(?:for|makes?|serves?|per|to make)\s+(?:every\s+)?(\d+(?:\.\d+)?)\s+([a-z]+)[^\d]+(?:for|to make|makes?|serves?|need\w*)\s+(\d+(?:\.\d+)?)\s+([a-z]+)$/.exec(s.replace(/[?.\s]+$/, ''));
  if (same && same[4].replace(/s$/, '') === same[6].replace(/s$/, '') && /how (?:much|many)/.test(s)) return hit('percent', { mode: 'prop', a: same[1], b: same[3], d: same[5] });
  // Shadows at the same time of day: height over shadow is the same for both.
  if (/shadow/.test(s) && !/walk|rate|lamp|street ?light|°|deg/.test(s)) {
    const l = of(list, LENGTH);
    const low = easier(raw).toLowerCase();
    const cast = l.filter((a) => /^[\s-]*(?:long\s+)?shadow/.test(low.slice(a.end)) || /shadow (?:is|of|that is|that's)?\s*$/.test(low.slice(0, a.at)));
    const tall = l.filter((a) => !cast.includes(a));
    if (l.length === 3 && cast.length === 2 && tall.length === 1) {
      // The shadow that belongs to the known height is in the same part of the sentence.
      const apart = (a: Amount) => /\b(?:when|while|and|if|at the same time)\b|[,.;]/.test(low.slice(Math.min(a.end, tall[0].end), Math.max(a.at, tall[0].at)));
      const own = cast.filter((a) => !apart(a));
      const other = cast.find((a) => a !== own[0])!;
      if (own.length === 1 && own[0].u === other.u) return hit('similar', { mode: 'sides', a: own[0].v, a2: other.v, b: tall[0].v });
    }
  }
  // Worked back from the price after: $64 is 80% of what it was.
  const last = s.slice(Math.max(0, s.search(/\b(?:what|find|how much)\b(?!.*\b(?:what|find|how much)\b)/)));
  const [dollars, pct] = [[...s.matchAll(/\$\s?(\d+(?:\.\d+)?)/g)].map((m) => m[1]), [...s.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|percent)/g)].map((m) => m[1])];
  if (dollars.length === 1 && pct.length === 1 && /\b(?:original|originally|regular|full|list|starting|old|before)\b/.test(last) && !/\bnew\b|sale price|final|\btip\b/.test(last)) {
    const down = /discount|\boff\b|sale|marked down|reduc|decreas|\b(?:drop|fell|lost|loses)/.test(s);
    const up = /increas|marked up|markup|\btax|went up|\brose\b|raise/.test(s);
    if (down !== up) return hit('percent', { mode: 'of', part: dollars[0], pct: String(Number((down ? 100 - Number(pct[0]) : 100 + Number(pct[0])).toPrecision(10))) });
  }
  if (/percent (?:increase|decrease|change|discount|markup)|percentage (?:increase|decrease|change)/.test(s)) {
    const m = /from\s+\$?(\d+(?:\.\d+)?)\D{0,14}?\s+to\s+\$?(\d+(?:\.\d+)?)/.exec(s);
    if (m) return hit('percent', { mode: 'chg', old: m[1], new: m[2] });
  }
  const dia = /diagonal of (?:a|the) square\D*(\d+(?:\.\d+)?)|square\D*diagonal\D*(\d+(?:\.\d+)?)/.exec(s);
  if (dia && !/\barea\b|\bperimeter\b/.test(s)) return hit('specialRight', { mode: '45', c_45: 'hyp', v: dia[1] ?? dia[2] });
  // "The sum of two numbers is 25 and one is twice the other", or a rectangle's sides from its perimeter.
  const pair = twoStory(raw);
  if (pair) return hit('wordProblems', { mode: 'two', ...pair });
  // Numbers in order, added up: 1 to 100, the first 20 odd ones, the first 12 multiples of 5.
  if (/\b(?:sum|add|total)\b/.test(s) && !/consecutive|square|cube|prime|digits/.test(s)) {
    const kind = /\bodd\b/.test(s) ? [1, 2] : /\beven\b/.test(s) ? [2, 2] : [1, 1];
    const some = /first (\d+) (?:positive |whole |natural |counting |odd |even )*(?:integers|numbers)\b/.exec(s)?.[1];
    const mult = /first (\d+) (?:positive )?multiples of (\d+)/.exec(s);
    const span = /(?:integers|numbers|everything)\s+(?:from|between)\s+(\d+)\s+(?:to|through|and)\s+(\d+)\s*[?.]?$/.exec(s);
    const list = (from: number, step: number, many: number) => (many > 3 && Number.isInteger(many) ? hit('sequences', { terms: [0, 1, 2].map((j) => String(from + j * step)).join(', '), n: String(many) }) : null);
    if (mult) return list(Number(mult[2]), Number(mult[2]), Number(mult[1]));
    if (some) return list(kind[0], kind[1], Number(some));
    if (span) return list(Number(span[1]), kind[1], (Number(span[2]) - Number(span[1])) / kind[1] + 1);
  }
  // Adding up a list that never ends.
  const forever = /(?:infinite|to infinity|never[- ]ending)[^\d-]*(-?\d[\d./]*(?:\s*[,+]\s*-?\d[\d./]*){2,})/.exec(s);
  if (forever && /sum|series|add|converge/.test(s)) return hit('sequences', { terms: forever[1].replace(/\s*\+\s*/g, ', ').replace(/[.\s]+$/, ''), n: '' });
  // Adding up the start of a list.
  const first = /(?:sum|add)[^\d]*first\s+(\d+)\s+terms?\s+(?:of|in)\s+(?:the\s+)?(?:arithmetic |geometric )?(?:sequence|series|pattern|list)?\s*:?\s*(-?\d[\d.,/\s-]*\d)/.exec(s);
  if (first && first[2].split(',').length >= 3) return hit('sequences', { terms: first[2].trim(), n: first[1] });
  return null;
};

/** "In a population, q² = 0.09": the share that's aa, or the allele itself. */
const GENES: Story = (s) => {
  if (!/population|allele|hardy|genotype|heterozygotes|carriers/.test(s)) return null;
  const m = /\b([pq])\s*(\^\s*2|²)?\s*(?:=|is)\s*(0?\.\d+)/.exec(s);
  if (!m) return null;
  return hit('hardyWeinberg', { mode: 'freq', ...(!m[2] ? { c_know: m[1], x: m[3] } : m[1] === 'q' ? { c_know: 'aff', x: m[3] } : { c_know: 'p', x: String(Number(Math.sqrt(Number(m[3])).toPrecision(8))) }) });
};

/** How steep a curve is on average between two x's: the slope between those two points. */
const AVERAGE: Story = (s, raw) => {
  const m = /average rate of change\s+(?:of|for)\s+(?:the function\s+)?(?:[fgh]\s*\(\s*x\s*\)\s*=\s*|y\s*=\s*)?(.+?)\s*,?\s+(?:from|between|on|over)\s+(?:the interval\s+)?\[?\s*(?:x\s*=\s*)?(-?[\d.]+)\s*(?:to|and|,)\s*(?:x\s*=\s*)?(-?[\d.]+)\s*\]?\s*$/i.exec(raw.replace(/[−–]/g, '-').replace(/[?.\s]+$/, ''));
  if (!m || !/x/i.test(m[1]) || !s) return null;
  try {
    const f = parseExpression(m[1], { allowX: true });
    const [y1, y2] = [evaluate(f, Number(m[2])), evaluate(f, Number(m[3]))].map((v) => Number(v.toPrecision(12)));
    const short = (v: number) => Number.isFinite(v) && String(v).length < 9;
    return short(y1) && short(y2) ? hit('slopeFromPoints', { x1: m[2], y1: String(y1), x2: m[3], y2: String(y2) }) : null;
  } catch {
    return null;
  }
};

/** Balloons and puddles: how fast the size grows when you know how fast the edge moves, or the other way around. */
const GROWING: Story = (s) => {
  if (!/how fast|what rate|rate of change|at what rate/.test(s) || !/balloon|sphere|snowball|bubble|circle|circular|ripple|puddle|oil/.test(s)) return null;
  const ball = /balloon|sphere|snowball|bubble/.test(s);
  const rate = /(-?\d+(?:\.\d+)?)\s*(?:cm|m|in|ft|inches|feet|cubic\s+\w+|square\s+\w+)?\s*(?:\^?[23²³])?\s*(?:\/|per|a|each)\s*(?:s|sec|second|min|minute|hour|h)\b/.exec(s);
  const at = /(?:when|if|at the (?:moment|instant))[^.?]*?(?:radius|\br\b)\s*(?:is|=|of|reaches)?\s*(\d+(?:\.\d+)?)/.exec(s)?.[1];
  if (!rate || !at || rate.index === s.search(new RegExp(`${at}\\s*(?:cm|m)?$`))) return null;
  const asked = s.slice(s.search(/how fast|what rate|at what rate|rate of change/));
  const wantsR = /^[^.?]*?\bradius\b[^.?]*?(?:grow|increas|chang|expand)/.test(asked) && !/^[^.?]*?\b(?:volume|area)\b/.test(asked);
  return hit('relatedRates', { mode: 'grow', c_shape: ball ? 'sphere' : 'circle', c_grow: wantsR ? 'r' : 'B', r: at, [wantsR ? 'dB' : 'dr']: `${/shrink|melt|decreas|leak|deflat/.test(s) && !rate[1].startsWith('-') ? '-' : ''}${rate[1]}` });
};

const STORIES: Story[] = [MOTION, FORCES, WORK, PUSH, COLLISION, TURNING, FLUIDS, CHEM, CHANCE, TRIANGLES, GROWING, GENES, AVERAGE, NUMBERS];

export function detectStory(raw: string): DetectedProblem | null {
  // A story has words in it. Everything shorter is left to the other checks.
  if ((raw.match(/[A-Za-z]{2,}/g) ?? []).length < 3) return null;
  const s = raw.toLowerCase().replace(/[−–]/g, '-').replace(/(\d),(?=\d{3}(?!\d))/g, '$1');
  const list = amounts(easier(raw));
  for (const story of STORIES) {
    const got = story(s, raw, list);
    if (got) return got;
  }
  return null;
}
