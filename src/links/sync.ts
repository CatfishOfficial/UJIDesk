import type { LookAt } from '../math/graph/lookAt';
import { useEffect } from 'react';
import { useWorkspace, uid } from '../state/store';
import { useUI } from '../state/ui';
import { GRAPH_COLORS, type GraphEquation } from '../components/tools/bridge';
import { useFeed } from './feed';
import { drawsOnGraph } from './ports';
import { linkFlow } from './fx';
import { linksOf, linkWindows, sourcesOf } from './links';
import type { Feed, Series } from './types';
import { num } from './series';
import { drawnRow, tableOf } from './things';

/**
 * Keeps linked graphs in step with the windows they're linked to: each giver
 * gets a "From ‹tool›" folder, with its curve and any series picked for
 * "Graph over time", redrawn every time it solves again.
 *
 * A student can still edit or delete those rows; they're redrawn on the next
 * solve. After unlinking they simply stay, as ordinary rows.
 */

type GraphData = { equations?: GraphEquation[]; fitTo?: FitBox | LookAt | null; axisTitles?: { x?: string; y?: string } };
export interface FitBox {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}

const plottable = (e: GraphEquation) => (e.kind ?? 'expr') === 'expr' || e.kind === 'table';
const colorFor = (eqs: GraphEquation[]) => GRAPH_COLORS[eqs.filter(plottable).length % GRAPH_COLORS.length];
const isRow = (from: string, key: string) => (e: GraphEquation) => e.link?.from === from && e.link.key === key;

export const seriesText = (s: Series) => `(t, ${s.expr})`;
export const seriesLabel = (s: Series) => (s.unit ? `${s.label} (${s.unit})` : s.label);

/** Puts a row in the giver's folder (making the folder if needed), or updates it in place. */
function upsert(eqs: GraphEquation[], from: string, title: string, key: string, patch: Partial<GraphEquation>): GraphEquation[] {
  const at = eqs.findIndex(isRow(from, key));
  if (at >= 0) {
    const cur = eqs[at];
    const next = { ...cur, ...patch };
    if (JSON.stringify(next) === JSON.stringify(cur)) return eqs;
    return eqs.map((e, i) => (i === at ? next : e));
  }
  let out = eqs;
  let folder = out.find(isRow(from, 'folder'));
  if (!folder) {
    folder = { id: uid('eq'), kind: 'folder', text: `From ${title}`, color: GRAPH_COLORS[0], visible: true, link: { from, key: 'folder' } };
    out = [...out, folder];
  }
  const row: GraphEquation = { id: uid('eq'), text: '', color: colorFor(out), visible: true, folder: folder.id, link: { from, key }, ...patch };
  // Right after the folder's last row.
  let last = out.findIndex((e) => e.id === folder!.id);
  out.forEach((e, i) => e.folder === folder!.id && (last = i));
  return [...out.slice(0, last + 1), row, ...out.slice(last + 1)];
}

/** Which series each giver had on a graph before its last "Next problem". */
const lastPicks = new Map<string, string[]>();

/** Redraws everything a graph shows for one giver. */
export function applyFeed(eqs: GraphEquation[], from: string, feed: Feed): GraphEquation[] {
  let out = eqs;
  // The solver moved on to a new problem: clear what it drew, but remember
  // which values were picked, so the next problem draws the same ones.
  if (feed.empty) {
    const picks = out.filter((e) => e.link?.from === from && (DRAWN.test(e.link.key) || e.link.key.startsWith('series:'))).map((e) => (DRAWN.test(e.link!.key) ? 'graph' : e.link!.key.slice(7)));
    if (picks.length) lastPicks.set(from, picks);
    return out.some((e) => e.link?.from === from) ? out.filter((e) => e.link?.from !== from) : out;
  }
  const folder = out.find(isRow(from, 'folder'));
  const title = `From ${feed.title}`;
  if (folder && folder.text !== title) out = out.map((e) => (e === folder ? { ...e, text: title } : e));
  // A new link to a tool that moves starts with its main values over time;
  // other tools start with their curve.
  if (!folder && feed.series.length) {
    // Linking says "show me": draw straight away, the picks from last time or the tool's main values.
    const remembered = feed.series.filter((s) => lastPicks.get(from)?.includes(s.key));
    const main = feed.series.filter((s) => s.first);
    // Its path was sent with "Graph it": that again, not values over time.
    const path = canDraw(feed) && !!lastPicks.get(from)?.includes('graph');
    if (path) out = drawCurve(out, from, feed);
    for (const s of path ? remembered : remembered.length ? remembered : main.length ? main : [feed.series[0]]) out = upsert(out, from, feed.title, `series:${s.key}`, seriesPatch(s, out, from));
  }
  else if (canDraw(feed) ? !feed.series.length || out.some((e) => e.link?.from === from && DRAWN.test(e.link.key)) : out.some((e) => e.link?.from === from && DRAWN.test(e.link.key))) out = drawCurve(out, from, feed);
  // Only the series already picked are redrawn; picking happens in "Graph over time".
  for (const s of feed.series) {
    if (out.some(isRow(from, `series:${s.key}`))) out = upsert(out, from, feed.title, `series:${s.key}`, seriesPatch(s, out, from));
  }
  return out;
}

/** Whether a tool's answer has something for a graph besides values over time. */
export const canDraw = (feed: Pick<Feed, 'graph' | 'things'>) => !!feed.graph || !!feed.things?.some((t) => drawnRow(t) || tableOf(t));

/** The keys of the rows drawCurve makes. */
const DRAWN = /^(graph$|more:|thing:)/;

/** The tool's main curve, its other curves, its shapes and its points. */
function drawCurve(eqs: GraphEquation[], from: string, feed: Feed, patch: Partial<GraphEquation> = {}): GraphEquation[] {
  const g = feed.graph;
  let out = eqs;
  const now = new Set<string>();
  const row = (key: string, p: Partial<GraphEquation>) => {
    now.add(key);
    // A shape's look is only set when it's first drawn, so a student's own colors stay.
    const { style, ...rest } = p;
    out = upsert(out, from, feed.title, key, { ...rest, ...patch, ...(style && !out.some(isRow(from, key)) ? { style } : {}) });
  };
  if (g) row('graph', { text: g.text, points: g.points, domain: g.domain });
  (g?.more ?? []).forEach((t, i) => row(`more:${i}`, { text: t }));
  for (const t of feed.things ?? []) {
    const data = tableOf(t);
    // A table that came from this graph is on it already.
    const here = (c: string) => Number(c.replace(/−/g, '-'));
    if (data && !out.some((e) => !e.link && e.kind === 'table' && data.cols.every((c) => e.table?.cols.some((o) => { const cells = o.cells.filter((x) => x.trim()); return cells.length === c.values.length && c.values.every((v, i) => here(cells[i]) === v); })))) {
      const cur = out.find(isRow(from, `thing:${t.key}`))?.table?.cols.map((c) => c.name);
      const names = cur?.length === data.cols.length ? cur : freeNames(out, data.cols.map((c, i) => c.symbol ?? (i ? 'y' : 'x')));
      row(`thing:${t.key}`, { kind: 'table', text: '', label: t.label, table: { cols: data.cols.map((c, i) => ({ name: names[i], cells: c.values.map(num) })) } });
    }
    const d = drawnRow(t);
    if (d) row(`thing:${d.key}`, { text: d.text, points: d.points, pointNames: d.pointNames, ...(d.dashed ? { style: { dash: 'dashed', fill: 0.06 } } : {}) });
  }
  // What the last answer had and this one doesn't.
  const old = (e: GraphEquation) => e.link?.from === from && DRAWN.test(e.link.key) && !now.has(e.link.key);
  return out.some(old) ? out.filter((e) => !old(e)) : out;
}

/** Where a graph should look to see what drawCurve made. */
export const lookFor = (feed: Pick<Feed, 'graph' | 'things'>): LookAt => {
  const rows = (feed.things ?? []).flatMap((t) => drawnRow(t) ?? []);
  return {
    look: [...(feed.graph ? [feed.graph.text, ...(feed.graph.more ?? [])] : []), ...rows.map((r) => r.text)],
    points: [...(feed.graph?.points ?? []), ...rows.flatMap((r) => r.points ?? []), ...(feed.things ?? []).flatMap((t) => { const d = tableOf(t); return d ? d.cols.slice(1).flatMap((c) => c.values.map((y, i): [number, number] => [d.cols[0].values[i], y])) : []; })],
    // Circles and shapes shouldn't come out squashed. Loose points (a sequence) may.
    square: !!feed.graph?.around || !!feed.things?.some((t) => t.kind === 'shape' && !t.stretch),
    around: feed.graph?.around,
  };
};

/**
 * "Graph it": links the graph (a new one when none is given) and draws the
 * answer on it, framed. From then on it redraws whenever the tool solves.
 */
export function graphIt(from: string, graph: string | null) {
  const feed = useFeed.getState().feeds[from];
  if (!feed || !canDraw(feed)) return;
  const ws = useWorkspace.getState();
  const g = linkGraph(from, graph);
  const eqs = ((ws.windows[g] ?? useWorkspace.getState().windows[g]).data as GraphData).equations ?? [];
  ws.updateData(g, { equations: drawCurve(eqs, from, feed, { visible: true }), fitTo: lookFor(feed) });
  showGraph(from, g);
  linkFlow(from, g);
}

/** Links a window to the graph picked for it, or to a new one beside it. */
export function linkGraph(from: string, graph: string | null): string {
  const ws = useWorkspace.getState();
  const g = graph ?? ws.openWindow('graph', { near: from, focus: false });
  if (ws.windows[g]?.minimized) ws.restore(g);
  linkWindows(from, g);
  return g;
}

/** Brings a graph up where it can be seen, leaving the keyboard with the student's work. */
export function showGraph(from: string, graph: string) {
  useWorkspace.getState().focusWindow(graph);
  useUI.getState().setFocused(from);
  useUI.getState().pulseWindow(graph);
}

function seriesPatch(s: Series, eqs: GraphEquation[], from: string): Partial<GraphEquation> {
  if (s.points) {
    // Measured: a table of t and the value. Its columns keep their names on every redraw.
    const cur = eqs.find(isRow(from, `series:${s.key}`));
    const [tn, vn] = cur?.table?.cols.length === 2 ? cur.table.cols.map((c) => c.name) : tableNames(eqs, s);
    return {
      kind: 'table',
      text: '',
      label: seriesLabel(s),
      table: { cols: [{ name: tn, cells: s.points.map((p) => num(p[0])) }, { name: vn, cells: s.points.map((p) => num(p[1])) }] },
    };
  }
  return { text: seriesText(s), domain: { min: num(s.tmin), max: num(s.tmax) }, label: seriesLabel(s) };
}

/**
 * Column names for a new table of measurements, like t_2 and y_2: the
 * letter the value is written with, and the first number no other row uses.
 */
export function tableNames(eqs: GraphEquation[], s: Pick<Series, 'symbol' | 'key'>): [string, string] {
  const first = (s.symbol ?? s.key).match(/[A-Za-zα-ω]/)?.[0] ?? 'y';
  const [t, v] = freeNames(eqs, ['t', first === 't' ? 'T' : first]);
  return [t, v];
}
/** x_2 and y_2: each letter, and the first number none of them is used with yet. */
function freeNames(eqs: GraphEquation[], letters: string[]): string[] {
  const taken = new Set<string>();
  const strip = (n: string) => n.replace(/[\s{}]/g, '');
  for (const e of eqs) {
    for (const c of e.table?.cols ?? []) taken.add(strip(c.name));
    const left = strip(e.text).split('=')[0];
    if (left) taken.add(left);
  }
  for (let n = 1; ; n++) if (letters.every((l) => !taken.has(`${l}_${n}`))) return letters.map((l) => `${l}_${n}`);
}

/**
 * After a solve redraws series, frame them again, so a new answer is never
 * off the edge of the graph. Rows that didn't change keep the student's view.
 */
function refit(graph: string, eqs: GraphEquation[], before: GraphEquation[]): Partial<GraphData> {
  const same = (a: GraphEquation, b: GraphEquation) => a.id === b.id && a.text === b.text && a.domain?.max === b.domain?.max && JSON.stringify(a.table) === JSON.stringify(b.table);
  const changed = eqs.filter((e) => e.link?.key.startsWith('series:') && !before.some((b) => same(b, e)));
  if (!changed.length) {
    // A new curve (a bell curve around 100, say) shouldn't draw itself off the paper.
    const drawn = eqs.find((e) => e.link && DRAWN.test(e.link.key) && !before.some((b) => same(b, e)));
    const feed = drawn && useFeed.getState().feeds[drawn.link!.from];
    return feed ? { fitTo: lookFor(feed) } : {};
  }
  const feeds = useFeed.getState().feeds;
  const shown = eqs.flatMap((e) => {
    const s = e.link?.key.startsWith('series:') && feeds[e.link.from]?.series.find((x) => `series:${x.key}` === e.link!.key);
    return s ? [s] : [];
  });
  if (!shown.length) return {};
  const frame = frameFor(shown);
  // Readings coming in don't move the view while they still fit in it.
  const now = JSON.stringify(frame);
  const stay = shown.every((s) => s.points) && framed.get(graph) === now;
  framed.set(graph, now);
  return stay ? {} : frame;
}

/** The last frame made for each graph's measured readings. */
const framed = new Map<string, string>();
/** The readings each sandbox has had for a graph, so a new probe's are drawn, and a row taken off stays off. */
const offered = new Map<string, Set<string>>();

/** Adds what a sandbox started reading since last time: a probe put on, or another value picked for one. */
function addNewReadings(eqs: GraphEquation[], pair: string, from: string, feed: Feed): GraphEquation[] {
  const had = offered.get(pair);
  offered.set(pair, new Set([...(had ?? []), ...feed.series.map((s) => s.key)]));
  if (!had) return eqs;
  return feed.series.filter((s) => s.first && !had.has(s.key)).reduce((out, s) => upsert(out, from, feed.title, `series:${s.key}`, seriesPatch(s, out, from)), eqs);
}

/** Which giver/graph pairs are drawn up to which publish. */
const synced = new Map<string, number>();

export function syncGraphs() {
  const ws = useWorkspace.getState();
  const { feeds } = useFeed.getState();
  const live = new Set<string>();
  for (const g of Object.values(ws.windows)) {
    if (g.type !== 'graph') continue;
    const data = g.data as GraphData;
    let eqs = data.equations ?? [];
    const before = eqs;
    for (const p of sourcesOf(g.id, ws.windows)) {
      // Only solvers (and the simulation) draw on a graph; a calculator or scratchpad linked to it just shares values.
      if (!ws.windows[p] || !drawsOnGraph(ws.windows[p].type)) continue;
      const f = feeds[p];
      const k = `${g.id}~${p}`;
      live.add(k);
      if (!f || synced.get(k) === f.at) continue;
      synced.set(k, f.at);
      const lab = ws.windows[p].type === 'simulation';
      const there = eqs.some(isRow(p, 'folder'));
      // Its rows were all deleted: they stay away until there's something new to show.
      const gone = lab && !there && f.series.every((s) => offered.get(k)?.has(s.key));
      const drawn = gone ? eqs : lab ? addNewReadings(applyFeed(eqs, p, f), k, p, f) : applyFeed(eqs, p, f);
      // The solver's work just went onto the graph. (A sandbox's readings come in all the time.)
      if (drawn !== eqs && !(lab && there)) linkFlow(p, g.id);
      eqs = drawn;
    }
    if (eqs !== before) {
      // Nothing over time left on it: drop the axis names too.
      const timeLeft = eqs.some((e) => e.link?.key.startsWith('series:'));
      ws.updateData(g.id, { equations: eqs, ...refit(g.id, eqs, before), ...(timeLeft ? {} : { axisTitles: {} }) }, { record: false });
    }
  }
  // Forget pairs that came apart, so linking again draws afresh.
  for (const k of [...synced.keys()]) if (!live.has(k)) (synced.delete(k), offered.delete(k));
}

/** Mounted once (in the link layer): redraws linked graphs as feeds and links change. */
export function useGraphSync() {
  useEffect(() => {
    let frame = 0;
    const soon = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        syncGraphs();
      });
    };
    const offFeed = useFeed.subscribe(soon);
    const offWs = useWorkspace.subscribe((s, prev) => s.windows !== prev.windows && soon());
    soon();
    return () => {
      offFeed();
      offWs();
      cancelAnimationFrame(frame);
    };
  }, []);
}

/** The front-most graph linked to this window, if any. */
export function linkedGraph(from: string): string | null {
  const ws = useWorkspace.getState().windows;
  const graphs = linksOf(from, ws)
    .map((id) => ws[id])
    .filter((w) => w.type === 'graph')
    .sort((a, b) => b.z - a.z);
  return graphs[0]?.id ?? null;
}

/** Links a graph (the front-most open one, else a new one beside the window) and returns it. */
export function ensureLinkedGraph(from: string): string {
  const have = linkedGraph(from);
  const ws = useWorkspace.getState();
  if (have) {
    if (ws.windows[have].minimized) ws.restore(have);
    return have;
  }
  const open = Object.values(ws.windows)
    .filter((w) => w.type === 'graph')
    .sort((a, b) => b.z - a.z)[0];
  const id = open?.id ?? ws.openWindow('graph', { near: from, focus: false });
  if (open?.minimized) ws.restore(open.id);
  linkWindows(from, id);
  return id;
}

/** Which of a window's series are on its linked graph now. */
export function pickedSeries(from: string): Set<string> {
  const g = linkedGraph(from);
  if (!g) return new Set();
  const eqs = ((useWorkspace.getState().windows[g]?.data as GraphData).equations ?? []) as GraphEquation[];
  return new Set(eqs.filter((e) => e.link?.from === from && e.link.key.startsWith('series:')).map((e) => e.link!.key.slice(7)));
}

/**
 * "Graph over time": shows or hides one series on the linked graph (linking
 * one first if needed), then frames the view on what's picked.
 */
export function toggleSeries(from: string, s: Series, on: boolean) {
  const feed = useFeed.getState().feeds[from];
  if (!feed) return;
  const g = ensureLinkedGraph(from);
  const ws = useWorkspace.getState();
  const data = ws.windows[g].data as GraphData;
  let eqs = data.equations ?? [];
  const key = `series:${s.key}`;
  if (on) eqs = upsert(eqs, from, feed.title, key, seriesPatch(s, eqs, from));
  else eqs = eqs.filter((e) => !isRow(from, key)(e));
  const picked = feed.series.filter((x) => eqs.some(isRow(from, `series:${x.key}`)));
  ws.updateData(g, { equations: eqs, ...(picked.length ? frameFor(picked) : {}) });
  useUI.getState().setFocused(from);
  useUI.getState().pulseWindow(g);
}

/** The frame and axis names for some series: time across, and their values (named when they share a unit). */
function frameFor(picked: Series[]): Partial<GraphData> {
  const units = [...new Set(picked.map((x) => x.unit ?? ''))];
  const y = picked.length === 1 ? seriesLabel(picked[0]) : units.length === 1 && units[0] ? units[0] : '';
  return { fitTo: fitSeries(picked), axisTitles: { x: 't (s)', y } };
}

/** A box around the picked series: their time span, and every value they reach. */
export function fitSeries(list: Series[]): FitBox {
  let xmin = Infinity;
  let xmax = -Infinity;
  let ymin = 0;
  let ymax = 0;
  for (const s of list) {
    xmin = Math.min(xmin, s.tmin);
    xmax = Math.max(xmax, s.tmax);
    if (s.range) {
      ymin = Math.min(ymin, s.range[0]);
      ymax = Math.max(ymax, s.range[1]);
    }
  }
  if (!Number.isFinite(xmin)) [xmin, xmax] = [0, 10];
  if (ymax - ymin < 1e-9) [ymin, ymax] = [ymin - 1, ymax + 1];
  return { xmin: Math.min(0, xmin), xmax, ymin, ymax };
}
