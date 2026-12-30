import { useState } from 'react';
import type { Markup } from '../../math/markup';
import { askNum, askPick, choiceOf, eqn, fail, has, khan, n, np, num, pick, pn, stepList, type Inputs, type KitDef, type KitOk } from '../kit';
import { Plot, Row, Stack } from '../figures';
import { Liquid, Wave } from '../toys';
import { plain } from '../math/geo';
import { choice, N, rel, say, wu } from './bits';
import { fromKelvin, KELVIN, unitBox, unitIn, type Units } from './chem';
import { clamp, Scene, T } from './sci';

/** Weather: how full the air is, where clouds start, and what it feels like. */

// Worked in °C and hPa, with the Magnus formula for how much water air can hold.
const TEMP: Units = { '°C': (v) => v, '°F': (v) => ((v - 32) * 5) / 9, K: (v) => v - 273.15 };
const HIGH: Units = { m: (v) => v, km: (v) => v * 1000, ft: (v) => v * 0.3048 };
const sat = (t: number) => 6.112 * Math.exp((17.62 * t) / (243.12 + t));
const dew = (e: number) => { const q = Math.log(e / 6.112); return (243.12 * q) / (17.62 - q); };
const r1 = (v: number) => Number(v.toFixed(1)) || 0;
const deg = (i: Inputs, key: string, what: string) => { const v = TEMP[unitIn(i, key, TEMP)](num(i, key, what)); if (v < -90 || v > 65) fail('That’s outside any weather on Earth. Check the number and its unit.', key); return v; };
/** 14.2 °C, or in °F when that's what the first box uses. */
const show = (c: number, u: string): Markup => `${n(r1(u === '°C' ? c : fromKelvin(c + 273.15, u)))} "${u}"`;
const showP = (c: number, u: string) => `${np(r1(u === '°C' ? c : fromKelvin(c + 273.15, u)))} ${u}`;
const inC = (i: Inputs, keys: string[]) => keys.filter((k) => has(i, k) && unitIn(i, k, TEMP) !== '°C');
const feel = (h: number) => (h < 30 ? 'Dry air. Static shocks and chapped lips.' : h <= 60 ? 'Comfortable.' : h < 85 ? 'Humid. Sweat dries slowly.' : h < 99.5 ? 'Very humid, close to fog.' : 'Full. Fog, dew or clouds form.');

function Air({ t, td, u }: { t: number; td: number; u: string }) {
  const [at, setAt] = useState(r1(t)); const lo = Math.floor(Math.min(td, t) - 4); const hi = Math.ceil(t + 12);
  const h = Math.min(100, (100 * sat(td)) / sat(at));
  return (
    <Stack>
      <Row>
        <Liquid label="How full the air is" value={h} width={82} height={132} />
        <div className="air-say"><b>{`${Math.round(h)}%`}</b><span>{at <= td + 0.05 ? 'Full! The extra water turns into dew.' : 'Same water in it, but warm air has room for more.'}</span></div>
      </Row>
      <Wave label="Air temperature" value={at} min={lo} max={hi} step={0.5} onChange={setAt} format={(v) => showP(v, u)} />
    </Stack>
  );
}
function finish(i: Inputs, t: number, td: number, h: number, w: string, s: ReturnType<typeof stepList>, asks: KitOk['asks']): KitOk {
  const u = unitIn(i, has(i, 'T') ? 'T' : 'Td', TEMP); const answer = w === 'h' ? `${n(Math.round(h))}"%"` : show(w === 'T' ? t : td, u);
  return {
    ok: true, answer, answerPlain: w === 'h' ? `${Math.round(h)}%` : showP(w === 'T' ? t : td, u), answerSize: 'xl', steps: s.steps, label: w === 'h' ? 'Relative humidity' : w === 'T' ? 'Air temperature' : 'Dew point', caption: w === 'h' ? feel(h) : w === 'T' ? 'The air’s temperature.' : 'Cool the air to here, and dew forms.',
    details: [...(w === 'h' ? [] : [{ label: 'Relative humidity', value: `${n(Math.round(h))}"%"` }]), ...(w === 'Td' ? [] : [{ label: 'Dew point', value: show(td, u) }]), { label: 'Water in the air (vapor pressure)', value: wu(r1(sat(td)), 'hPa') }],
    figure: <Air key={JSON.stringify(i)} t={t} td={td} u={u} />, quantities: [{ key: 'h', label: 'Relative humidity', symbol: 'h', value: h, unit: '%' }, { key: 'T', label: 'Temperature', symbol: 'T', value: t, unit: '°C' }, { key: 'Td', label: 'Dew point', symbol: 'T_d', value: td, unit: '°C' }], asks,
    guide: { goal: `Find the ${w === 'h' ? 'relative humidity' : w === 'T' ? 'temperature' : 'dew point'}.`, idea: 'Think of air as a glass that gets **bigger when it’s warm**. Relative humidity is how full the glass is. Cool the air, the glass shrinks, and at the **dew point** it’s full.', plan: ['Look up (or work out) how much water fits.', 'Humidity = water in it ÷ water that fits.'], watch: ['A drop in humidity can just mean it got warmer.'], check: 'The dew point is never above the temperature.' },
  };
}
const FULL: Markup = '"most it can hold" = 6.112 · e^{17.62T/(243.12 + T)}';
function humidity(i: Inputs): KitOk {
  const gaps = ['T', 'Td', 'h'].filter((k) => !has(i, k));
  if (gaps.length !== 1) fail(gaps.length ? 'Fill in two of the three, and UJI finds the last one.' : 'Leave one box empty, and UJI will find it.', gaps[0] ?? 'h');
  const w = gaps[0]; let t = w === 'T' ? 0 : deg(i, 'T', 'the temperature'); let td = w === 'Td' ? 0 : deg(i, 'Td', 'the dew point'); let h = w === 'h' ? 0 : num(i, 'h', 'the humidity', { above: 0, max: 100 });
  if (w === 'h' && td > t + 1e-9) fail('The dew point can’t be above the temperature. That air would already be fog.', 'Td');
  const s = stepList(); const F = inC(i, ['T', 'Td']);
  if (F.length) s.add('Into °C', F.map((k) => `${n(num(i, k, ''))} "${unitIn(i, k, TEMP)}" → ${n(r1(k === 'T' ? t : td))} "°C"`).join(',   '));
  if (w === 'h') {
    h = (100 * sat(td)) / sat(t);
    s.add('How much water fits', FULL, 'Warm air has room for more. A table gives the same numbers.', 'f');
    s.add('At the temperature, and at the dew point', `${wu(sat(t), 'hPa at')} ${n(r1(t))} "°C",   ${wu(sat(td), 'hPa at')} ${n(r1(td))} "°C"`, 'The dew point says how much is really in there.', 'e');
    s.add('In it, over what fits', `{${n(sat(td), 4)}/${n(sat(t), 4)}} · 100 ≈ ${n(Math.round(h))}"%"`, undefined, 'x');
  } else {
    const full = w === 'Td' ? sat(t) : sat(td); const e = w === 'Td' ? (h / 100) * full : (full * 100) / h;
    if (w === 'Td') td = dew(e); else t = dew(e);
    s.add('How much water fits', `${FULL} ≈ ${wu(full, 'hPa')}`, w === 'Td' ? `At ${np(r1(t))} °C.` : `At the dew point it’s exactly full, so this is what’s in the air.`, 'e');
    s.add(w === 'Td' ? 'How much is in it' : 'How much would fit', w === 'Td' ? `${n(h / 100)} · ${n(full, 4)} ${eqn(e)} "hPa"` : `{${n(full, 4)}/${n(h / 100)}} ${eqn(e)} "hPa"`, undefined, 'm');
    s.add('What temperature holds just that much?', `${w === 'Td' ? 'T_{d}' : 'T'} = {243.12q/17.62 - q} ≈ ${n(r1(w === 'Td' ? td : t))} "°C",   q = ln({${n(e, 4)}/6.112})`, 'The first formula turned around. On a table, look up the number backwards.', 'x');
  }
  const val = w === 'h' ? h : w === 'T' ? t : td; const u = unitIn(i, w, TEMP);
  const asks = [
    askPick({ id: 'f', teach: 'Air holds water you can’t see. **Warm air has room for more**.', prompt: 'If air cools down and nothing else changes, what happens to its relative humidity?', options: ['It goes up', 'It goes down', 'It stays the same'], why: 'Less room, same water, so it’s fuller.', after: '"cooler" → "fuller"' }),
    askPick({ id: 'x', teach: w === 'h' ? 'Relative humidity is **what’s in it ÷ what fits**. The dew point tells you what’s in it.' : 'At the dew point the air is exactly 100% full.', prompt: w === 'h' ? `At the temperature ${n(sat(t), 3)} hPa fits, and there’s ${n(sat(td), 3)} in it. How full is that?` : w === 'Td' ? `The air is ${np(h)}% full at ${np(r1(t))} °C. Where will the dew point be?` : `Air with a dew point of ${np(r1(td))} °C is only ${np(h)}% full. How warm is it?`, options: w === 'h' ? [`${Math.round(h)}%`, `${Math.round(h > 50 ? h - 22 : h + 22)}%`, `${Math.round(100 - h) === Math.round(h) ? 65 : Math.round(100 - h)}%`] : [showP(val, u), showP(w === 'Td' ? t + 4 : td - 4, u), showP(w === 'Td' ? td - 12 : t + 15, u)], why: w === 'h' ? 'In it ÷ what fits, × 100.' : w === 'Td' ? 'It has to be below the temperature.' : 'It has to be above the dew point.', after: w === 'h' ? `${n(Math.round(h))}"%"` : show(val, u) }),
  ];
  return finish(i, t, td, h, w, s, asks);
}
function psychro(i: Inputs): KitOk {
  const [t, tw] = [deg(i, 'T', 'the dry thermometer'), deg(i, 'Tw', 'the wet thermometer')]; if (tw > t + 1e-9) fail('The wet thermometer can’t read higher. Drying cools it down.', 'Tw');
  const e = sat(tw) - 0.000662 * 1013.25 * (t - tw); if (e <= 0.05) fail('Those are too far apart, even for a desert. Check the readings.', 'Tw');
  const td = dew(e); const h = (100 * e) / sat(t); const s = stepList(); const F = inC(i, ['T', 'Tw']);
  if (F.length) s.add('Into °C', F.map((k) => `${n(num(i, k, ''))} "${unitIn(i, k, TEMP)}" → ${n(r1(k === 'T' ? t : tw))} "°C"`).join(',   '));
  s.add('How far apart are they?', `${n(r1(t))} - ${pn(r1(tw))} ${rel(r1(t) - r1(tw))} ${n(r1(t - tw))} "°C"`, 'Dry air dries the wet one faster, which cools it more.', 'd');
  s.add('Water in the air', `${n(sat(tw), 4)} - 0.671 · ${n(r1(t - tw))} ${eqn(e)} "hPa"`, 'What fits at the wet temperature, minus a bit for each degree apart.', 'e');
  s.add('Over what fits', `{${n(e, 4)}/${n(sat(t), 4)}} · 100 ≈ ${n(Math.round(h))}"%"`, 'On paper, you’d read this off a table with the dry reading and the difference.', 'x');
  return finish(i, t, td, h, 'h', s, [askNum({ id: 'd', teach: 'One thermometer has a wet cloth on it. As the cloth **dries**, it cools, just like sweat.', prompt: 'How many °C apart are they?', answer: r1(t - tw), why: 'Dry minus wet.', after: `${n(r1(t - tw))} "°C"` }), askPick({ id: 'f', teach: 'In dry air the cloth dries fast. In full air it can’t dry at all.', prompt: 'So what does a **big** difference mean?'.replace(/\*/g, ''), options: ['The air is dry', 'The air is humid', 'It’s about to rain'], why: 'Lots of drying means lots of cooling.', after: '"big gap" = "dry air"' }), askPick({ id: 'x', teach: 'Now read it off the table (or use the formula).', prompt: 'About how humid is it?', options: [`${Math.round(h)}%`, `${Math.round(h > 50 ? h - 30 : h + 30)}%`, `${Math.round(h > 50 ? h / 4 : Math.min(98, h + 55))}%`], why: `${np(r1(t - tw))} °C apart at ${np(r1(t))} °C.`, after: `${n(Math.round(h))}"%"` })]);
}

/** Air pushed over a mountain: drag it along. */
function Over({ t, H, base, u }: { t: number; H: number; base: number; u: string }) {
  const [at, setAt] = useState(50); const cloud = base < H; const top = cloud ? t - base / 100 - ((H - base) * 6) / 1000 : t - H / 100;
  const z = at <= 50 ? (at / 50) * H : ((100 - at) / 50) * H; const temp = at <= 50 ? (z <= base ? t - z / 100 : t - base / 100 - ((z - base) * 6) / 1000) : top + (H - z) / 100;
  const X = (a: number) => 14 + a * 2.92; const Y = (h: number) => 138 - (h / H) * 96; const [x, y] = [X(at), Y(z) - 13]; const yb = Y(base);
  const wet = cloud && at <= 50 && z >= base - 1e-9;
  return (
    <Stack>
      <Scene label={`At ${say(z, 3)} m the air is ${showP(temp, u)}`} w={320} h={164}>
        <path d={`M${X(0)},138 L${X(50)},${Y(H)} L${X(100)},138 Z`} className="lift-hill" /><path d={`M${X(0)},138 L${X(50)},${Y(H)} V138 Z`} className="lift-wet" />
        {cloud && <><path className="sci-line is-faint is-dash" d={`M6,${yb} H${X(50) - 4}`} /><T x={8} y={yb - 5} anchor="start" small>{`cloud base ${say(base, 3)} m`}</T><path className="lift-cloud" d={`M${X(50) - 50},${Y(H) + 6} a13,13 0 0 1 14,-20 a17,17 0 0 1 31,-5 a14,14 0 0 1 14,25 Z`} /></>}
        {wet && [0, 1, 2].map((k) => <path key={k} className="lift-rain" d={`M${x - 11 + k * 11},${y + 14} l-3,9`} />)}
        <circle cx={x} cy={y} r={10} className="lift-air" /><T x={clamp(x, 40, 280)} y={Math.max(12, y - 15)}>{showP(temp, u)}</T>
        <T x={X(12)} y={156} small>wet side</T><T x={X(88)} y={156} small>dry side</T>
      </Scene>
      <Wave label="Push the air over" value={at} min={0} max={100} onChange={setAt} format={() => `${say(z, 3)} m`} />
    </Stack>
  );
}
function lift(i: Inputs): KitOk {
  const [t, td] = [deg(i, 'T', 'the temperature'), deg(i, 'Td', 'the dew point')]; if (td > t) fail('The dew point can’t be above the temperature.', 'Td');
  const u = unitIn(i, 'T', TEMP); const H = has(i, 'H') ? HIGH[unitIn(i, 'H', HIGH)](num(i, 'H', 'the mountain’s height', { above: 0, max: 40000 })) : null;
  const base = 125 * (t - td); const { steps, add } = stepList(); const F = inC(i, ['T', 'Td']);
  if (F.length) add('Into °C', F.map((k) => `${n(num(i, k, ''))} "${unitIn(i, k, TEMP)}" → ${n(r1(k === 'T' ? t : td))} "°C"`).join(',   '));
  add('Where clouds start', `125 · (${n(r1(t))} - ${pn(r1(td))}) ${rel(base)} ${wu(base, 'm')}`, 'Rising air gets 8 °C closer to its dew point in every km, which is 125 m for each degree.', 'b');
  const cloud = H !== null && base < H; const top = H === null ? null : cloud ? t - base / 100 - ((H - base) * 6) / 1000 : t - H / 100; const far = top === null ? null : top + H! / 100;
  if (H !== null) {
    if (cloud) add('Cool it to there: 10 °C per km', `${n(r1(t))} - 10 · ${n(Number((base / 1000).toPrecision(4)))} ≈ ${n(r1(t - base / 100))} "°C"`, 'Dry air, expanding as it rises.', 'c');
    add(cloud ? 'Then only 6 °C per km' : 'Cool it 10 °C per km', cloud ? `${n(r1(t - base / 100))} - 6 · ${n(Number(((H - base) / 1000).toPrecision(4)))} ≈ ${n(r1(top!))} "°C"` : `${n(r1(t))} - 10 · ${n(H / 1000)} ≈ ${n(r1(top!))} "°C"`, cloud ? 'Making drops lets heat out, so cloudy air cools slower.' : 'It never reaches its dew point, so no cloud.', 'x');
    add('Down the other side, 10 °C per km', `${n(r1(top!))} + 10 · ${n(H / 1000)} ≈ ${n(r1(far!))} "°C"`, cloud ? 'It left its water behind, so it warms at the dry rate all the way down.' : undefined, 'f');
  }
  const answer = H === null ? wu(base, 'm') : `${show(top!, u)} "at the top"`;
  return {
    ok: true, answer, answerPlain: H === null ? `${np(Number(base.toPrecision(4)))} m` : `${showP(top!, u)} at the top`, answerSize: 'lg', steps, label: H === null ? 'Cloud base' : 'Air over a mountain', caption: H === null ? 'That’s where the bottom of the clouds will be, above the ground.' : cloud ? `It comes down the other side at ${showP(far!, u)}: ${np(r1(((far! - t) * (u === '°F' ? 9 : 5)) / 5))}° warmer than it started, and dry.` : 'No cloud: the mountain isn’t tall enough.',
    details: H === null ? [] : [{ label: 'Clouds start at', value: cloud ? wu(base, 'm') : '"none"' }, { label: 'Down the other side', value: show(far!, u) }], figure: <Over key={JSON.stringify(i)} t={t} H={H ?? Math.max(1000, base * 1.6)} base={base} u={u} />,
    quantities: [{ key: 'b', label: 'Cloud base', symbol: 'h', value: base, unit: 'm' }, ...(top !== null ? [{ key: 'top', label: 'Temperature at the top', symbol: 'T', value: top, unit: '°C' }, { key: 'far', label: 'Temperature on the other side', value: far!, unit: '°C' }] : [])],
    asks: [askNum({ id: 'b', teach: 'Rising air cools 10 °C per km, and its dew point drops 2. They meet **125 m** up for every degree between them.', prompt: 'How high do clouds start, in meters?', answer: base, why: `125 × ${np(r1(t - td))}.`, after: wu(base, 'm') }), ...(H !== null ? [askPick({ id: 'r', teach: 'Once drops form, they **give off heat**. So cloudy air cools slower.', prompt: cloud ? 'Above the cloud base, how fast does it cool?' : 'This air never makes a cloud. How fast does it cool?', options: cloud ? ['6 °C per km', '10 °C per km', 'It warms up'] : ['10 °C per km', '6 °C per km', 'It warms up'], why: cloud ? 'The wet rate is about 6.' : 'The dry rate is 10.' , after: cloud ? '6 "°C per km"' : '10 "°C per km"' }), askNum({ id: 'x', teach: cloud ? 'Dry rate up to the cloud, wet rate from there to the top.' : 'Use the dry rate all the way.', prompt: 'How cold is it at the top, in °C?', answer: r1(top!), why: 'Take off the cooling for each part.', after: show(top!, '°C') }), askNum({ id: 'f', teach: 'Coming down, it warms at the dry rate: **10 °C per km**.', prompt: 'And at the bottom of the other side, in °C?', answer: r1(far!), why: 'Its water fell as rain, so there’s none left to dry off.', after: show(far!, '°C') })] : [])],
    guide: { goal: H === null ? 'Find how high the clouds start.' : 'Follow air up and over a mountain.', idea: 'Rising air **expands and cools**. When it reaches its dew point, a cloud forms. Coming down, it warms up faster than it cooled, so one side is green and the other is a desert.', plan: ['Cloud base = 125 m × (temperature − dew point).', '10 °C per km below the cloud, 6 above it.', '10 °C per km all the way down.'], watch: ['Two rates, not one.'], check: 'If it rained, the far side ends up **warmer** than the start.' },
  };
}

const WHICH = choice('c_feel', 'Outside it’s', { cold: 'cold and windy', hot: 'hot and humid' });
const WIND: Units = { mph: (v) => v, 'km/h': (v) => v / 1.609344, 'm/s': (v) => v * 2.236936, knots: (v) => v * 1.150779 };
const chill = (f: number, v: number) => 35.74 + 0.6215 * f + (0.4275 * f - 35.75) * v ** 0.16;
/** The US weather service's recipe, corrections and all. */
function heat(f: number, h: number): number {
  const easy = 0.5 * (f + 61 + (f - 68) * 1.2 + h * 0.094); if ((easy + f) / 2 < 80) return (easy + f) / 2;
  let v = -42.379 + 2.04901523 * f + 10.14333127 * h - 0.22475541 * f * h - 0.00683783 * f * f - 0.05481717 * h * h + 0.00122874 * f * f * h + 0.00085282 * f * h * h - 0.00000199 * f * f * h * h;
  if (h < 13 && f >= 80 && f <= 112) v -= ((13 - h) / 4) * Math.sqrt((17 - Math.abs(f - 95)) / 17); else if (h > 85 && f >= 80 && f <= 87) v += ((h - 85) / 10) * ((87 - f) / 5);
  return v;
}
function feels(i: Inputs): KitOk {
  const cold = choiceOf(WHICH, i) === 'cold'; const u = unitIn(i, 'T', TEMP); const c = deg(i, 'T', 'the temperature'); const f = (c * 9) / 5 + 32;
  const v = cold ? WIND[unitIn(i, 'V', WIND)](num(i, 'V', 'the wind speed', { min: 0 })) : num(i, 'h', 'the humidity', { min: 0, max: 100 });
  if (cold && f > 50) fail('Wind chill is only for 50 °F (10 °C) and colder. Try hot and humid.', 'T'); if (cold && v < 3) fail('Under 3 mph there’s no wind chill: it feels like what the thermometer says.', 'V');
  if (!cold && f < 70) fail('The heat index is for warm days, 70 °F (21 °C) and up. Try cold and windy.', 'T');
  const out = cold ? chill(f, v) : heat(f, v); const outC = ((out - 32) * 5) / 9; const back = (x: number) => (u === '°F' ? x : u === 'K' ? ((x - 32) * 5) / 9 + 273.15 : ((x - 32) * 5) / 9); const nice = Math.round(back(out)) || 0;
  const { steps, add } = stepList(); const wu0 = unitIn(i, 'V', WIND);
  if (u !== '°F' || (cold && wu0 !== 'mph')) add('The formula wants °F and mph', [...(u !== '°F' ? [`${n(num(i, 'T', ''))} "${u}" → ${n(r1(f))} "°F"`] : []), ...(cold && wu0 !== 'mph' ? [`${n(num(i, 'V', ''))} "${wu0}" → ${n(r1(v))} "mph"`] : [])].join(',   '));
  if (cold) { const W = v ** 0.16; add('How much the wind counts', `W = ${n(r1(v))}^{0.16} ${eqn(W)}`, 'A small power: going from 5 to 10 mph matters more than from 35 to 40.', 'w'); add('Wind chill', `35.74 + 0.6215T - 35.75W + 0.4275TW ≈ ${n(Math.round(out))} "°F"`, `With T = ${np(r1(f))}.`, 'x'); }
  else add('Heat index', `"feels like" ≈ ${n(Math.round(out))} "°F"`, 'The weather service’s formula has nine pieces, so people read it off a chart. UJI uses the full formula.', 'x');
  if (u !== '°F') add('Back again', `${n(Math.round(out))} "°F" → ${n(nice)} "${u}"`);
  const warn = cold ? (out <= -48 ? 'Bare skin can freeze in 5 minutes.' : out <= -32 ? 'Bare skin can freeze in 10 minutes.' : out <= -18 ? 'Bare skin can freeze in 30 minutes.' : out < 32 ? 'Cold, but not frostbite cold. Bundle up.' : 'Chilly.') : out >= 125 ? 'Extreme danger: heat stroke is likely.' : out >= 103 ? 'Danger: heat cramps and exhaustion are likely.' : out >= 90 ? 'Take breaks and drink water: heat exhaustion is possible.' : out >= 80 ? 'Take it easy if you’re outside for long.' : 'Comfortable.';
  const top = cold ? Math.max(40, v * 1.3) : 100; const curve = (x: number) => back(cold ? (x < 3 ? f : chill(f, x)) : heat(f, x)); const answer: Markup = `${n(nice)} "${u}"`;
  return {
    ok: true, answer, answerPlain: plain(answer), answerSize: 'xl', steps, label: cold ? 'Wind chill' : 'Heat index', caption: `What it feels like. ${warn}`, details: [{ label: 'Next to the real temperature', value: `${n(Math.round(back(out) - back(f)))} "${u === 'K' ? 'K' : u}"` }],
    figure: <Plot label="How it feels" x={[-top * 0.02, top]} curves={[{ f: curve, from: cold ? 3 : 0, tone: cold ? 'accent' : 'coral' }]} hlines={[{ y: back(f), label: 'thermometer' }]} points={[{ x: v, y: back(out), label: `${np(nice)}°`, tone: 'coral' }]} xName={cold ? 'wind, mph' : 'humidity, %'} yName={u} />, quantities: [{ key: 'f', label: 'Feels like', symbol: 'T_f', value: outC, unit: '°C' }],
    asks: [askPick({ id: 'w', teach: cold ? 'Your body warms a thin layer of air around you. Wind **blows it away**.' : 'You cool off when sweat **dries**. Humid air won’t take it.', prompt: cold ? 'Does wind chill make a parked car colder than the air?' : 'So at the same temperature, which feels hotter?', options: cold ? ['No, it just cools faster', 'Yes, much colder'] : ['Humid air', 'Dry air', 'They feel the same'], why: cold ? 'Nothing gets colder than the air itself.' : 'Sweat can’t dry, so you can’t cool off.', after: cold ? '"wind" → "faster cooling"' : '"humid" → "feels hotter"' }), askPick({ id: 'x', teach: 'Now read the chart (or use the formula).', prompt: 'About what does it feel like?', options: [plain(answer), `${np(nice + (cold ? 12 : -14))} ${u}`, `${np(nice + (cold ? -20 : 20))} ${u}`], why: cold ? `At ${np(r1(f))} °F with ${np(r1(v))} mph.` : `At ${np(r1(f))} °F and ${np(v)}%.`, after: answer })],
    guide: { goal: cold ? 'Find how cold the wind makes it feel.' : 'Find how hot the humidity makes it feel.', idea: cold ? 'Wind strips away the warm air around you, so you lose heat **as if it were colder**.' : 'Sweat cools you by drying. When the air is nearly full, it can’t, so you feel **hotter**.', plan: ['Get °F' + (cold ? ' and mph.' : ' and the humidity.'), 'Use the chart or the formula.'], watch: [cold ? 'It’s about skin. Water still freezes at 32 °F, not at a wind chill of 32.' : 'These numbers are for shade. In the sun, add up to 15 °F.'], check: cold ? 'It should feel colder than the thermometer.' : 'Over 40% humidity, it should feel hotter.' },
  };
}
const kit: KitDef = {
  modes: [
    { id: 'rh', label: 'Humidity', title: 'Humidity and dew point', solve: humidity, fields: [unitBox('T', 'Temperature', TEMP), unitBox('Td', 'Dew point', TEMP), N('h', 'Relative humidity', '%', true)], examples: [{ T: '25', Td: '15' }, { T: '86', TU: '°F', h: '70' }, { T: '30', h: '40' }], make: (r): Inputs => { const T0 = pick(r, [15, 20, 25, 30, 35]); return r() < 0.6 ? { T: String(T0), TU: '°C', Td: String(T0 - pick(r, [0, 3, 5, 8, 12])), TdU: '°C' } : { T: String(T0), TU: '°C', h: String(pick(r, [30, 45, 60, 80])) }; } },
    { id: 'psy', label: 'Wet & dry', title: 'Two thermometers', solve: psychro, fields: [unitBox('T', 'Dry thermometer', TEMP), unitBox('Tw', 'Wet thermometer', TEMP)], examples: [{ T: '20', Tw: '14' }], make: (r) => { const T0 = pick(r, [12, 16, 20, 24, 28]); return { T: String(T0), TU: '°C', Tw: String(T0 - pick(r, [1, 2, 4, 6, 7])), TwU: '°C' }; } },
    { id: 'lift', label: 'Rising air', title: 'Clouds and mountains', solve: lift, fields: [unitBox('T', 'Temperature', TEMP), unitBox('Td', 'Dew point', TEMP), unitBox('H', 'Mountain (if any)', HIGH)], examples: [{ T: '25', Td: '17', H: '3000' }, { T: '28', Td: '12' }], make: (r) => { const T0 = pick(r, [18, 22, 25, 30]); return { T: String(T0), TU: '°C', Td: String(T0 - pick(r, [4, 8, 12])), TdU: '°C', H: String(pick(r, [2000, 2500, 3000, 4000])), HU: 'm' }; } },
    { id: 'feels', label: 'Feels like', title: 'Wind chill and heat index', solve: feels, fields: (i) => [WHICH, { ...unitBox('T', 'Temperature', { '°F': KELVIN['°F'], '°C': KELVIN['°C'] }) }, choiceOf(WHICH, i) === 'cold' ? unitBox('V', 'Wind', WIND) : N('h', 'Humidity', '%')], examples: [{ T: '20', TU: '°F', V: '15', VU: 'mph', c_feel: 'cold' }, { T: '92', TU: '°F', h: '65', c_feel: 'hot' }], make: (r, c): Inputs => (choiceOf(WHICH, c) === 'cold' ? { T: String(pick(r, [-10, 0, 10, 20, 30])), TU: '°F', V: String(pick(r, [10, 15, 25, 40])), VU: 'mph' } : { T: String(pick(r, [84, 88, 92, 96, 100])), TU: '°F', h: String(pick(r, [40, 50, 60, 70])) }) },
  ],
  khan: [khan('unit', 'Weather and climate', 'https://www.khanacademy.org/science/middle-school-earth-and-space-science/x87d03b443efbea0a:weather-and-climate')],
};
export default kit;
