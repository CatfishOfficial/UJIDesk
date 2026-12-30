/**
 * What the Physics Sandbox shares with the windows it's linked to:
 *
 * - each probe's readings over the last stretch of motion, as measured points
 *   for a Graph (t = 0 is when it started moving, or ten seconds ago);
 * - what its probes read, while time is frozen. While it runs those change all
 *   the time, so there's no number to hand on;
 * - a photogate's latest speed, and the time since the gate before it;
 * - the stopwatch, once it's stopped.
 */
import { labelOf } from '../components/tools/sandbox/kinds';
import { isBody, type Setup } from '../physics/sandbox/model';
import { CHANNELS, SAMPLE, type ChannelKey } from '../physics/sandbox/probes';
import type { GatePass, Reading } from '../physics/sandbox/session';
import type { Feed, Quantity, Series } from './types';

/** The most of a motion that's drawn, in seconds, and about how many points. */
const SPAN = 10;
const POINTS = 120;
/** Slower than this (m/s) for this long (s) is standing still. */
const STILL = 0.01;
const REST = 0.4;

export const PROBE_READS: ChannelKey[] = ['speed', 'y'];
const channel = (k: ChannelKey) => CHANNELS.find((c) => c.key === k)!;
const unitOf = (u: string) => u.replace('²', '^2');
const tidy = (v: number) => (Math.abs(v) < 5e-3 ? 0 : Number(v.toPrecision(5)));

/** The last stretch of motion in a probe's readings: from when it set off to when it came to rest, or to now. */
export function lastMotion(list: Reading[]): Reading[] {
  let end = list.length - 1;
  while (end >= 0 && list[end].r.speed < STILL) end--;
  if (end < 0) return [];
  // Back to where it had been still for a moment. A swing stops at each end too, but only for an instant.
  let start = end;
  let still = 0;
  while (start > 0) {
    start--;
    if (list[start].r.speed >= STILL) still = 0;
    else if (++still * SAMPLE >= REST) {
      start += still - 1;
      break;
    }
  }
  // And a moment of the rest it came to.
  return list.slice(start, end + 1 + Math.round(REST / 2 / SAMPLE));
}

/** Points for a graph, spread evenly: the whole motion, or its last SPAN seconds. */
function points(list: Reading[], k: ChannelKey): [number, number][] {
  const most = Math.round(SPAN / SAMPLE);
  let every = 1;
  while (Math.min(most, list.length - 1) / every > POINTS) every++;
  // The same moments are kept from one time to the next, so points don't shimmer.
  const from = Math.ceil(Math.max(0, list.length - 1 - most) / every) * every;
  const out: [number, number][] = [];
  for (let i = from; i < list.length; i += every) out.push([Number((list[i].t - list[from].t).toFixed(3)), tidy(list[i].r[k])]);
  return out;
}

/** The next round number of seconds, so the graph isn't reframed for every reading. */
const roundTime = (t: number) => [1, 2, 5].find((x) => t <= x) ?? SPAN;
/** Out to round numbers, for the same reason. */
function roundRange(lo: number, hi: number): [number, number] {
  const p = 10 ** Math.floor(Math.log10(Math.max(1e-3, Math.abs(lo), Math.abs(hi))));
  const step = p / 2;
  return [Math.floor(lo / step - 1e-9) * step, Math.ceil(hi / step + 1e-9) * step];
}

export interface SandboxNow {
  setup: Setup;
  frozen: boolean;
  readings: ReadonlyMap<string, Reading[]>;
  gates: ReadonlyMap<string, GatePass>;
  reading: (probe: string) => Record<ChannelKey, number> | null;
  /** A stopped stopwatch, in seconds. */
  watch?: number | null;
}

export function sandboxFeed(s: SandboxNow): Omit<Feed, 'at'> {
  const { els } = s.setup;
  const quantities: Quantity[] = [];
  const series: Series[] = [];
  const probes = els.flatMap((e) => {
    const body = e.kind === 'probe' && els.find((b) => b.id === e.body);
    return e.kind === 'probe' && body && isBody(body) ? [{ probe: e, body }] : [];
  });
  const alone = probes.length === 1;
  for (const { probe, body } of probes) {
    const shown = probe.show ?? PROBE_READS;
    const all = [...new Set([...(probe.graph ? [probe.graph] : []), ...shown])];
    const name = labelOf(body);
    const now = s.frozen ? s.reading(probe.id) : null;
    const motion = lastMotion(s.readings.get(probe.id) ?? []);
    for (const k of all) {
      const c = channel(k);
      const label = alone ? c.label : `${name}: ${c.label.toLowerCase()}`;
      // What it's speeding up by isn't known until time has run.
      if (now && (k !== 'a' || s.readings.get(probe.id)?.length)) quantities.push({ key: `${probe.id}:${k}`, label, ...(alone ? { symbol: c.symbol } : {}), value: tidy(now[k]), unit: unitOf(c.unit) });
      const pts = motion.length > 1 ? points(motion, k) : [];
      if (pts.length < 2) continue;
      const ys = pts.map((p) => p[1]);
      series.push({ key: `${probe.id}:${k}`, label, expr: '', tmin: 0, tmax: roundTime(pts[pts.length - 1][0]), unit: c.unit, symbol: c.symbol, first: k === all[0], range: roundRange(Math.min(...ys), Math.max(...ys)), points: pts });
    }
    if (now && !quantities.some((q) => q.key === `${body.id}:m`)) quantities.push({ key: `${body.id}:m`, label: alone ? 'Mass' : `${name}: mass`, ...(alone ? { symbol: 'm' } : {}), value: body.m, unit: 'kg' });
  }
  for (const g of els) {
    const pass = g.kind === 'gate' && s.gates.get(g.id);
    if (!pass) continue;
    quantities.push({ key: `${g.id}:speed`, label: `Speed at ${labelOf(g)}`, value: Number(pass.speed.toPrecision(5)), unit: 'm/s' });
    const before = pass.since && els.find((e) => e.id === pass.since!.gate);
    if (before) quantities.push({ key: `${g.id}:dt`, label: `Time from ${labelOf(before)} to ${labelOf(g)}`, value: Number(pass.since!.dt.toPrecision(5)), unit: 's' });
  }
  if (s.watch) quantities.push({ key: 'watch', label: 'Stopwatch', value: Number(s.watch.toFixed(2)), unit: 's' });
  return { title: 'Physics Sandbox', quantities, series };
}
