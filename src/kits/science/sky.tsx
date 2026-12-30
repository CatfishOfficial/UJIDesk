import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, eqn, fail, has, khan, n, np, num, pick, stepList, type Inputs, type KitDef, type KitOk } from '../kit';
import { Stack } from '../figures';
import { Chips, Wave } from '../toys';
import { plain } from '../math/geo';
import { choice, N, s4, say, wu } from './bits';
import { take, unitBox, unitIn, type Units } from './chem';
import { Scene, T, sci } from './sci';

/** Space: orbits, how bright and how far stars are, and models you could build. */

const AU = 149597870.7; // km
const LY = 9.4607304725808e12; const PC = 3.0856775814914e13; const SUN = 3.828e26;
const FAR: Units = { AU: (v) => v, 'million km': (v) => (v * 1e6) / AU, km: (v) => v / AU };
const TIME: Units = { years: (v) => v, days: (v) => v / 365.25 };
/** Scientific for the huge and the tiny, plain in between. */
const big = (v: number): Markup => (v !== 0 && (Math.abs(v) >= 1e7 || Math.abs(v) < 0.001) ? sci(v, 4) : n(s4(v)));
const bigP = (v: number) => plain(big(v));

/** An orbit with equal wedges: the planet sweeps the same area in the same time. */
function Orbit({ a, e, years }: { a: number; e: number; years: number }) {
  const [f, setF] = useState(0.1);
  const place = (frac: number): [number, number] => { const M = 2 * Math.PI * frac; let E = M; for (let j = 0; j < 40; j++) E = M + e * Math.sin(E); return [A * (Math.cos(E) - e), B * Math.sin(E)]; };
  const A = 118; const B = A * Math.sqrt(1 - e * e); const [cx, cy] = [160 + A * e, 84]; const k = Math.min(1, 74 / B);
  const wedge = (from: number, to: number) => `M${cx},${cy} ${Array.from({ length: 25 }, (_, j) => { const [x, y] = place(from + ((to - from) * j) / 24); return `L${(cx + x * k).toFixed(1)},${(cy - y * k).toFixed(1)}`; }).join(' ')} Z`;
  const [px, py] = place(f); const r = Math.hypot(px, py) / A; const earth = (A / a) * k;
  return (
    <Stack>
      <Scene label={`${say(r * a, 3)} AU from the star`} w={320} h={168}>
        {earth > 6 && earth < 400 && <><circle cx={cx} cy={cy} r={earth} className="sci-line is-faint is-dash" />{earth < 72 && earth > 14 && <T x={cx} y={cy + earth + 11} small>Earth</T>}</>}
        <path d={wedge(f - 0.08, f)} className="sci-fill" data-tone="accent" />
        <ellipse cx={cx - A * e * k} cy={cy} rx={A * k} ry={B * k} className="sci-line" />
        <circle cx={cx} cy={cy} r={8} className="sky-star" /><circle cx={cx + px * k} cy={cy - py * k} r={6} className="sci-fill-solid" data-tone="coral" />
        <T x={312} y={14} anchor="end">{`${say(r * a, 3)} AU away`}</T>
      </Scene>
      <Wave label="Time" value={f} min={0} max={1} step={0.01} onChange={setF} format={(v) => (years >= 1 ? `${say(v * years, 3)} years` : `${say(v * years * 365.25, 3)} days`)} />
    </Stack>
  );
}
function kepler(i: Inputs): KitOk {
  if (has(i, 'a') === has(i, 'T')) fail(has(i, 'a') ? 'Leave one box empty, and UJI will find it.' : 'Type the distance or the time for one orbit.', 'a');
  const M = has(i, 'M') ? num(i, 'M', 'the star’s mass', { above: 0 }) : 1; const e = has(i, 'e') ? num(i, 'e', 'the eccentricity', { min: 0, max: 0.97 }) : 0;
  const findT = has(i, 'a'); let a = take(i, 'a', FAR, 'the distance', { above: 0 }) ?? 0; let t = take(i, 'T', TIME, 'the time', { above: 0 }) ?? 0;
  const { steps, add } = stepList(); const law: Markup = M === 1 ? 'T^{2} = a^{3}' : 'T^{2} = {a^{3}/M}';
  add('Kepler’s third law', law, `T in years, a in AU (1 AU is how far Earth is from the sun)${M === 1 ? '' : ', M in suns'}.`, 'law');
  if (findT ? unitIn(i, 'a', FAR) !== 'AU' : unitIn(i, 'T', TIME) !== 'years') add('Get the units right', findT ? `${n(num(i, 'a', ''))} "${unitIn(i, 'a', FAR)}" ${eqn(a)} "AU"` : `${n(num(i, 'T', ''))} "days" ${eqn(t)} "years"`, findT ? '1 AU is 149.6 million km.' : '365.25 days in a year.');
  const mid = findT ? a ** 3 / M : t * t * M; if (findT) t = Math.sqrt(mid); else a = Math.cbrt(mid);
  add(findT ? 'Cube it' : 'Square it', findT ? `T^{2} = ${M === 1 ? `${n(s4(a))}^{3}` : `{${n(s4(a))}^{3}/${n(M)}}`} ${eqn(mid)}` : `a^{3} = ${M === 1 ? '' : `${n(M)} · `}${n(s4(t))}^{2} ${eqn(mid)}`, undefined, 'm');
  add(findT ? 'Then the square root' : 'Then the cube root', findT ? `T = √{${n(s4(mid))}} ${eqn(t)} "years"` : `a = ${n(s4(mid))}^{1/3} ${eqn(a)} "AU"`, findT ? undefined : 'The power 1/3 is a cube root.', 'x');
  const days = findT && t < 1.5; const answer = findT ? (days ? wu(t * 365.25, 'days') : wu(t, 'years')) : wu(a, 'AU'); const speed = 29.7847 * Math.sqrt(M / a);
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: findT ? 'Time for one orbit' : 'Size of an orbit', caption: findT ? `One trip around, ${say(a)} AU from ${M === 1 ? 'the sun' : 'its star'}.` : `${a > 1 ? `${say(a, 3)} times as far as Earth is from the sun.` : `${say(a * 100, 3)}% of Earth’s distance.`}`,
    details: [{ label: 'Distance', value: wu((a * AU) / 1e6, 'million km') }, { label: 'Average speed', value: wu(speed, 'km/s') }, ...(e ? [{ label: 'Closest', value: wu(a * (1 - e), 'AU') }, { label: 'Farthest', value: wu(a * (1 + e), 'AU') }] : [])],
    figure: <Orbit key={JSON.stringify(i)} a={a} e={e} years={t} />, quantities: [{ key: 'T', label: 'Time for one orbit', symbol: 'T', value: t * 31557600, unit: 's' }, { key: 'a', label: 'Distance', symbol: 'a', value: a * AU * 1000, unit: 'm' }],
    asks: [askPick({ id: 'law', teach: 'Kepler found one rule for every planet: the time **squared** equals the distance **cubed** (in years and AU).', prompt: 'So a planet farther out takes…', options: ['Longer, by more than you’d think', 'Longer, by the same factor', 'Less time'], why: 'It has farther to go, and it moves slower too.', after: law }), askNum({ id: 'm', teach: findT ? 'Put the distance in AU, and cube it.' : 'Put the time in years, and square it.', prompt: `What’s ${findT ? 'T²' : 'a³'}?`, answer: mid, why: findT ? `${np(s4(a))} cubed${M === 1 ? '' : `, over ${np(M)}`}.` : `${np(s4(t))} squared${M === 1 ? '' : `, times ${np(M)}`}.`, after: `${findT ? 'T^{2}' : 'a^{3}'} ${eqn(mid)}` }), askNum({ id: 'x', teach: findT ? 'Undo the square with a **square root**.' : 'Undo the cube with a **cube root**.', prompt: findT ? 'How many years is one orbit?' : 'How far out is it, in AU?', answer: findT ? t : a, slip: findT ? [[Math.cbrt(mid), 'That’s a cube root. T is squared, so use a square root.']] : [[Math.sqrt(mid), 'That’s a square root. a is cubed, so use a cube root.']], why: findT ? `√${np(s4(mid))}.` : `∛${np(s4(mid))}.`, after: answer })],
    guide: { goal: findT ? 'Find how long an orbit takes.' : 'Find how big an orbit is.', idea: 'Planets farther out go slower **and** have farther to go. Jupiter is 5 times as far as Earth, and its year is almost 12 times as long.', plan: ['Years and AU.', 'T² = a³.', findT ? 'Cube, then square root.' : 'Square, then cube root.'], watch: ['It only works this simply in **years and AU**, around something like our sun.'], check: 'Farther than Earth means more than a year.' },
  };
}

const WATT: Units = { suns: (v) => v, W: (v) => v / SUN };
const DEEP: Units = { ly: (v) => v, pc: (v) => (v * PC) / LY, AU: (v) => (v * AU) / LY, km: (v) => v / LY };
/** The same light over more and more squares. */
function Spread() {
  const [k, setK] = useState('3'); const m = Number(k); const s = 26;
  const at = (j: number) => 30 + j * 62;
  return (
    <Stack>
      <Scene label={`${m} times as far, 1/${m * m} as bright`} w={320} h={150}>
        <circle cx={18} cy={75} r={10} className="sky-star" />
        <path d={`M18,75 L${at(m)},${75 - (s * m) / 2} V${75 + (s * m) / 2} Z`} className="sky-beam" />
        {[1, 2, 3, 4].filter((j) => j <= m).map((j) => <g key={j} opacity={j === m ? 1 : 0.35}>{Array.from({ length: j * j }, (_, q) => <rect key={q} x={at(j) + (q % j) * s * 0.36} y={75 - (s * j) / 2 + Math.floor(q / j) * s + (q % j) * -3} width={s * 0.36} height={s} className="sky-cell" style={{ fillOpacity: j === m ? 0.85 / Math.sqrt(m * m) + 0.12 : 0.2 }} />)}</g>)}
        <T x={at(m) + s * 0.18 * m} y={145}>{m === 1 ? 'all of it on 1 square' : `spread over ${m * m} squares`}</T>
      </Scene>
      <Chips label="How many times as far" value={k} options={['1', '2', '3', '4'].map((id) => ({ id, label: `${id}×` }))} onChange={setK} />
    </Stack>
  );
}
function bright(i: Inputs): KitOk {
  const gaps = ['L', 'd', 'b'].filter((k) => !has(i, k)); if (gaps.length !== 1) fail(gaps.length ? 'Fill in two of the three, and UJI finds the last one.' : 'Leave one box empty, and UJI will find it.', gaps[0] ?? 'b');
  const w = gaps[0]; let L = (take(i, 'L', WATT, 'the luminosity', { above: 0 }) ?? 0) * SUN; let d = (take(i, 'd', DEEP, 'the distance', { above: 0 }) ?? 0) * LY * 1000; let b = w === 'b' ? 0 : num(i, 'b', 'the brightness', { above: 0 });
  if (w === 'b') b = L / (4 * Math.PI * d * d); else if (w === 'L') L = b * 4 * Math.PI * d * d; else d = Math.sqrt(L / (4 * Math.PI * b));
  const { steps, add } = stepList();
  add('The light spreads over a sphere', 'b = {L/4πd^{2}}', 'All of it crosses a giant ball, 4πd² big, by the time it gets here.', 'set');
  const conv = [...(w !== 'L' && unitIn(i, 'L', WATT) === 'suns' ? [`L = ${n(num(i, 'L', ''))} · 3.828 · 10^{26} ≈ ${big(L)} "W"`] : []), ...(w !== 'd' ? [`d = ${big(num(i, 'd', ''))} "${unitIn(i, 'd', DEEP)}" ≈ ${big(d)} "m"`] : [])];
  if (conv.length) add('Watts and meters', conv.join(',   '), undefined, 'u');
  const X: Markup = w === 'b' ? `b = {${big(L)}/4π(${big(d)})^{2}} ≈ ${big(b)} "W/m²"` : w === 'L' ? `L = 4π(${big(d)})^{2}(${big(b)}) ≈ ${big(L)} "W"` : `d = √{${big(L)}/4π(${big(b)})} ≈ ${big(d)} "m"`; add('Work it out', X, undefined, 'x');
  const ud = unitIn(i, 'd', DEEP); const dv = d / 1000 / LY / DEEP[ud](1); const inSuns = unitIn(i, 'L', WATT) === 'suns';
  if (w === 'd') add('In light-years', `${big(d)} "m" ≈ ${big(d / 1000 / LY)} "ly"`); if (w === 'L') add('In suns', `${big(L)} "W" ≈ ${big(L / SUN)} "suns"`);
  const answer: Markup = w === 'b' ? `${big(b)} "W/m²"` : w === 'L' ? `${big(inSuns ? L / SUN : L)} "${inSuns ? 'suns' : 'W'}"` : `${big(dv)} "${ud}"`; const vs = b / 1361;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: w === 'b' ? 'How bright it looks' : w === 'L' ? 'Luminosity' : 'Distance from brightness', caption: w === 'b' ? (vs > 0.001 ? `Sunlight at Earth is 1361 W/m², so that’s ${say(vs, 3)} times as bright.` : 'That’s how much of its light lands on each square meter here.') : w === 'L' ? 'All the light it gives off, in every direction.' : 'How far away it has to be to look that bright.',
    details: [{ label: 'Twice as far away, it’d be', value: `${big(b / 4)} "W/m²"` }], figure: <Spread />, quantities: [{ key: 'b', label: 'Brightness', symbol: 'b', value: b, unit: 'W/m^2' }, { key: 'L', label: 'Luminosity', symbol: 'L', value: L, unit: 'W' }, { key: 'd', label: 'Distance', symbol: 'd', value: d, unit: 'm' }],
    asks: [askPick({ id: 'sq', teach: 'Light spreads out as it goes. Twice as far, it has to cover **4 times** the area.', prompt: 'Move 3 times as far from a star. How bright is it?', options: ['1/9 as bright', '1/3 as bright', '1/6 as bright'], why: '3 squared is 9.', after: 'b = {L/4πd^{2}}' }), askPick({ id: 'x', teach: 'Watts and meters, then put them in. Watch the powers of ten.', prompt: w === 'b' ? 'How bright does it look, in W/m²?' : w === 'L' ? 'How much light does it give off, in watts?' : 'How far is it, in meters?', options: [w === 'b' ? b : w === 'L' ? L : d].flatMap((v) => [bigP(v), bigP(v * 12.566), bigP(v / 1000)]), why: plain(X), after: X })],
    guide: { goal: `Find ${w === 'b' ? 'how bright a star looks' : w === 'L' ? 'how much light a star gives off' : 'how far a star is'}.`, idea: 'Luminosity is how much light it **makes**. Brightness is how much **reaches you**. Double the distance and it’s a quarter as bright.', plan: ['Luminosity in watts, distance in meters.', 'b = L ÷ 4πd².'], watch: ['Square the distance.', 'A light-year is a **distance**: 9.46 × 10¹⁵ m.'], check: 'The sun is 1 sun at 1 AU, and gives about 1361 W/m².' },
  };
}

const ANY: Units = { ly: (v) => v * LY, pc: (v) => v * PC, AU: (v) => v * AU, km: (v) => v, 'million km': (v) => v * 1e6, mi: (v) => v * 1.609344 };
function lightTime(km: number): string {
  const s = km / 299792.458; if (s < 60) return `${say(s, 3)} seconds`; if (s < 3600) return `${Math.floor(Math.round(s) / 60)} min ${Math.round(s) % 60} s`; if (s < 86400) return `${say(s / 3600, 3)} hours`; if (s < 31557600) return `${say(s / 86400, 3)} days`; const y = s / 31557600; return y >= 1e9 ? `${say(y / 1e9, 3)} billion years` : y >= 1e6 ? `${say(y / 1e6, 3)} million years` : `${say(y, 4)} years`;
}
function far(i: Inputs): KitOk {
  const par = has(i, 'p'); if (par === has(i, 'd')) fail(par ? 'Type a distance or a parallax, not both.' : 'Type a distance, or a parallax angle.', 'd');
  const p0 = par ? num(i, 'p', 'the parallax', { above: 0, max: 5 }) : 0; const km = par ? PC / p0 : ANY[unitIn(i, 'd', ANY)](num(i, 'd', 'the distance', { above: 0 })); const u = unitIn(i, 'd', ANY);
  const [ly, pc, au] = [km / LY, km / PC, km / AU]; const { steps, add } = stepList(); const near = ly < 0.05;
  if (par) add('Distance from parallax', `d = {1/p} = {1/${n(p0)}} ${eqn(1 / p0)} "pc"`, 'Look at a star in January and in July. The closer it is, the more it seems to shift.', 'pc');
  const main = par || (u !== 'ly' && !near) ? 'ly' : u === 'ly' ? 'km' : u === 'AU' ? 'km' : 'AU'; const val = main === 'ly' ? ly : main === 'km' ? km : au; const typed = par ? 1 / p0 : num(i, 'd', '');
  const from = par ? 'pc' : u; const fac = val / typed; const EX: Record<string, string> = { 'pc>ly': '3.262', 'ly>km': '9.461 · 10^{12}', 'AU>km': '1.496 · 10^{8}' };
  add(`Into ${main === 'ly' ? 'light-years' : main}`, EX[`${from}>${main}`] ? `${big(typed)} · ${EX[`${from}>${main}`]} ≈ ${big(val)} "${main}"` : `{${big(typed)} "${from}"/${big(1 / fac)} "${from} in each ${main}"} ≈ ${big(val)} "${main}"`, main === 'ly' ? 'A light-year is how far light goes in a year: 9.461 trillion km.' : undefined, 'x');
  add('How long light takes', `{${big(km)} "km"/3 · 10^{5} "km/s"} ≈ "${lightTime(km)}"`, 'You see it as it was that long ago.', 't');
  const answer: Markup = `${big(val)} "${main === 'ly' ? 'light-years' : main}"`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'lg', steps, label: 'Distance in space', caption: `Its light takes ${lightTime(km)} to get here.`, details: ([['Light-years', ly], ['Parsecs', pc], ['AU', au], ['Kilometers', km]] as [string, number][]).filter(([l]) => !(near && (l === 'Parsecs' || l === 'Light-years'))).map(([label, v]) => ({ label, value: big(v) })),
    quantities: [{ key: 'd', label: 'Distance', symbol: 'd', value: km * 1000, unit: 'm' }],
    asks: [askPick({ id: 'l', teach: 'Space is so big that we measure it by **how long light takes**.', prompt: 'So what is a light-year?', options: ['A distance', 'A time', 'A speed'], why: 'It’s how far light goes in one year.', after: '1 "ly" ≈ 9.461 · 10^{12} "km"' }), ...(par ? [askNum({ id: 'pc', teach: 'Hold up a finger and blink each eye: it jumps. That jump is **parallax**. In parsecs, the distance is just **1 ÷ the angle**.', prompt: 'How far is it, in parsecs?', answer: 1 / p0, slip: [[p0, 'Flip it: 1 over the angle.']], why: `1 ÷ ${np(p0)}.`, after: `${n(s4(1 / p0))} "pc"` })] : []), askPick({ id: 'x', teach: `Now turn it into ${main === 'ly' ? 'light-years' : main}.`, prompt: 'How far is that?', options: [val, val * 1000, val / 1000].map((v) => `${bigP(v)} ${main}`), why: `${np(s4(typed))} ${from} is ${bigP(val)} ${main}.`, after: answer })],
    guide: { goal: 'Make sense of a distance in space.', idea: 'Use a ruler that fits: **AU** for the solar system, **light-years** or parsecs for stars.', plan: ['Know the unit you have.', 'Multiply or divide by how many fit.', 'Parallax: distance in parsecs = 1 ÷ angle.'], watch: ['A smaller parallax means **farther**.'], check: 'Every star but the sun is more than 4 light-years away.' },
  };
}

// Widths and distances from the sun or Earth, in km.
const BODIES: Record<string, [string, number]> = { sun: ['the sun', 1392700], jupiter: ['Jupiter', 139820], saturn: ['Saturn', 116460], neptune: ['Neptune', 49244], earth: ['Earth', 12742], mars: ['Mars', 6779], moon: ['the moon', 3474.8] };
const GAPS: Record<string, [string, number]> = { moonD: ['Earth to the moon', 384400], earthD: ['the sun to Earth', AU], jupD: ['the sun to Jupiter', 5.2 * AU], nepD: ['the sun to Neptune', 30.1 * AU], starD: ['the sun to the nearest star', 4.246 * LY] };
const CMS: Units = { cm: (v) => v, m: (v) => v * 100, mm: (v) => v / 10, in: (v) => v * 2.54, ft: (v) => v * 30.48 };
const KNOWN = choice('c_a', 'If this', Object.fromEntries(Object.entries(BODIES).map(([k, [l]]) => [k, l])));
const WANT = choice('c_b', 'Then how big is', { earth: 'Earth', ...Object.fromEntries([...Object.entries(BODIES).filter(([k]) => k !== 'earth'), ...Object.entries(GAPS)].map(([k, [l]]) => [k, l])) });
/** A length you can picture: 0.27 mm, 3.2 m, 8.6 km. */
function nice(cm: number): { m: Markup; p: string } { const [v, u] = cm < 0.01 ? [cm * 10000, 'µm'] : cm < 1 ? [cm * 10, 'mm'] : cm < 100 ? [cm, 'cm'] : cm < 1e5 ? [cm / 100, 'm'] : [cm / 1e5, 'km']; const x = Number(v.toPrecision(3)); return { m: `${n(x)} "${u}"`, p: `${say(x)} ${u}` }; }
const thing = (cm: number) => (cm < 0.01 ? 'a speck of dust' : cm < 0.08 ? 'a grain of sand' : cm < 0.25 ? 'a pinhead' : cm < 0.7 ? 'a peppercorn' : cm < 1.6 ? 'a blueberry' : cm < 3 ? 'a grape' : cm < 5.5 ? 'a golf ball' : cm < 9 ? 'a tennis ball' : cm < 18 ? 'a grapefruit' : cm < 32 ? 'a basketball' : cm < 100 ? 'a beach ball' : cm < 300 ? 'a car' : 'a house');
function model(i: Inputs): KitOk {
  const [ka, kb] = [choiceOf(KNOWN, i), choiceOf(WANT, i)]; const [la, A] = BODIES[ka]; const gapB = kb in GAPS; const [lb, B] = GAPS[kb] ?? BODIES[kb]; const cm = CMS[unitIn(i, 's', CMS)](num(i, 's', 'the model’s size', { above: 0 }));
  const S = (A * 1e5) / cm; const out = (B * 1e5) / S; const { steps, add } = stepList(); const each = A / cm;
  add('What each cm stands for', `{${big(A)} "km"/${n(s4(cm))} "cm"} ≈ ${big(each)} "km for each cm"`, `${la.charAt(0).toUpperCase() + la.slice(1)} is really ${say(A)} km across.`, 'e');
  add('Shrink the other one the same way', `{${big(B)}/${big(each)}} ≈ ${nice(out).m}`, `${gapB ? 'From ' : ''}${gapB ? lb : `${lb.charAt(0).toUpperCase() + lb.slice(1)}`} is really ${bigP(B)} km${gapB ? '' : ' across'}.`, 'x');
  const rows = ['sun', 'jupiter', 'earth', 'moon'].filter((k) => k !== ka && k !== kb).map((k) => ({ label: BODIES[k][0].replace(/^t/, 'T'), value: nice((BODIES[k][1] * 1e5) / S).m })); const gaps = ['moonD', 'earthD', 'nepD', 'starD'].filter((k) => k !== kb).map((k) => ({ label: GAPS[k][0].replace(/^t/, 'T'), value: nice((GAPS[k][1] * 1e5) / S).m }));
  const k = 52 / 71492; const R = (b: string) => (BODIES[b][1] / 2) * k;
  return {
    ok: true, answer: nice(out).m, answerPlain: nice(out).p, answerSize: 'xl', steps, label: 'Scale model', caption: gapB ? `From ${lb}, if ${la} is ${nice(cm).p} wide.` : `${lb.charAt(0).toUpperCase() + lb.slice(1)} would be about the size of ${thing(out)}.`, details: [...rows, ...gaps],
    figure: <Scene label="The sun’s edge, Jupiter, Saturn, Neptune, Earth, Mars and the moon, to scale" w={320} h={132}><defs><clipPath id="sky-edge"><rect x={0} y={4} width={40} height={110} rx={6} /></clipPath></defs><circle cx={-R('sun') + 34} cy={62} r={R('sun')} className="sky-star" clipPath="url(#sky-edge)" />{([['jupiter', 100, 'coral'], ['saturn', 202, 'green'], ['neptune', 268, 'accent'], ['earth', 297, 'accent'], ['moon', 312, 'ink']] as const).map(([b, x, tone]) => <g key={b}><circle cx={x} cy={62} r={R(b)} className="sci-fill-solid" data-tone={tone} stroke={b === ka || b === kb ? 'var(--ink)' : 'none'} strokeWidth={2} /></g>)}<T x={16} y={128} small>sun</T><T x={100} y={128} small>Jupiter</T><T x={202} y={128} small>Saturn</T><T x={264} y={128} small>Neptune</T><T x={300} y={128} small>Earth</T></Scene>,
    quantities: [{ key: 's', label: 'Size in the model', symbol: 's', value: out / 100, unit: 'm' }],
    asks: [askPick({ id: 's', teach: 'In a good model, everything shrinks by the **same factor**.', prompt: 'So if you made the model twice as big, what happens to every distance?', options: ['It doubles too', 'It stays the same', 'It’s halved'], why: 'One factor for everything.', after: '"model" = {"real"/"scale"}' }), askPick({ id: 'x', teach: 'Find how many km each cm stands for. Then divide.', prompt: `How ${gapB ? 'far' : 'big'} is ${gapB ? `it from ${lb}` : lb} in the model?`, options: [nice(out).p, nice(out * 25).p, nice(out / 20).p], why: `Everything is ${bigP(S)} times smaller.`, after: nice(out).m })],
    guide: { goal: 'Shrink the solar system to something you can build.', idea: 'Space is **mostly empty**. With the sun as a basketball, Earth is a pinhead 26 meters away, and the next star is across an ocean.', plan: ['Real size ÷ model size = the scale.', 'Divide every other real size by it.'], watch: ['Sizes and distances use the same scale. That’s why posters never do.'], check: 'The sun is about 109 Earths wide.' },
  };
}
const kit: KitDef = {
  modes: [
    { id: 'kepler', label: 'Orbits', title: 'T² = a³', solve: kepler, fields: [unitBox('a', 'Distance (average)', FAR), unitBox('T', 'Time for one orbit', TIME), N('M', 'Star’s mass', 'suns', true, '1'), N('e', 'Eccentricity', undefined, true, '0')], examples: [{ a: '5.2' }, { T: '687', TU: 'days', e: '0.093' }, { a: '17.8', e: '0.967' }, { a: '0.05', M: '0.12' }], make: (r): Inputs => (r() < 0.5 ? { a: String(pick(r, [0.39, 0.72, 1.52, 4, 9.5, 19.2, 30.1])), aU: 'AU' } : { T: String(pick(r, [8, 27, 64, 11.86, 29.5, 0.24])), TU: 'years' }) },
    { id: 'bright', label: 'Brightness', title: 'Light spreading out', solve: bright, fields: [unitBox('L', 'Luminosity', WATT), unitBox('d', 'Distance', DEEP), N('b', 'Brightness', 'W/m²', true)], examples: [{ L: '25', d: '8.6' }, { b: '1361', d: '1', dU: 'AU' }, { L: '1', b: '1e-9' }], make: (r) => ({ L: String(pick(r, [1, 10, 25, 40, 120])), LU: 'suns', d: String(pick(r, [4.2, 8.6, 11, 25, 37])), dU: 'ly' }) },
    { id: 'far', label: 'How far?', title: 'Light-years and parallax', solve: far, fields: [unitBox('d', 'Distance', ANY), N('p', 'Or its parallax', '″', true)], examples: [{ p: '0.768' }, { d: '1', dU: 'AU' }, { d: '4.246' }, { d: '134', dU: 'pc' }], make: (r): Inputs => (r() < 0.5 ? { p: String(pick(r, [0.5, 0.25, 0.1, 0.04, 0.379, 0.13])) } : { d: String(pick(r, [4.2, 8.6, 25, 700])), dU: 'ly' }) },
    { id: 'model', label: 'Scale model', title: 'If the sun were a basketball…', solve: model, fields: [KNOWN, unitBox('s', 'Is this wide', CMS), WANT], examples: [{ s: '24' }, { s: '24', c_b: 'earthD' }, { s: '1', c_a: 'earth', c_b: 'moonD' }], make: (r) => ({ s: String(pick(r, [10, 15, 24, 30, 50, 100])), sU: 'cm' }) },
  ],
  khan: [khan('unit', 'Cosmology and astronomy', 'https://www.khanacademy.org/science/cosmology-and-astronomy')],
};
export default kit;
