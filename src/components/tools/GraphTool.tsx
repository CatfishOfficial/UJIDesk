import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calculator,
  FolderPlus,
  Home,
  ImageDown,
  Keyboard,
  Minus,
  Plus,
  Redo2,
  Scan,
  Settings2,
  StickyNote,
  Table2,
  Undo2,
  X,
} from "lucide-react";
import { useWindowData, useWorkspace, uid } from "../../state/store";
import { lastId, peekRedo, peekUndo, undoEntry, useHistory } from "../../state/history";
import { runUndo } from "../../state/undo";
import { useUI } from "../../state/ui";
import { runProgram, type LineSpec, type Plot } from "../../math/graph/program";
import { explainPlot, type SolverOffer } from "../../math/graph/explain";
import { regressionText, type RegModelId } from "../../math/graph/regModels";
import { areaBounds, calculusFor } from "../../math/graph/calculusLines";
import { findFunctionNames } from "../../math/graph/parse";
import { GRAPH_COLORS, type GraphEquation } from "./bridge";
import { useFeed } from "../../links/feed";
import type { FitBox } from "../../links/sync";
import { boxFor, type LookAt } from "../../math/graph/lookAt";
import { graphLists, graphPoints, graphQuantities } from "../../links/quantities";
import { linesOf } from "../../links/equations";
import { useLinkOffers } from "../../links/offers";
import { graphNames, linkedValue } from "../../links/linkedNames";
import { LinkNote } from "../../links/LinkNote";
import { shownValue } from "../../links/NameSuggest";
import { GraphCanvas, zoomView, type CanvasApi } from "./graph/GraphCanvas";
import { ExpressionRow, sliderRange, sliderText } from "./graph/ExpressionRow";
import { CurveCard } from "./graph/CurveCard";
import { UJI_BOX, isUjiEgg } from "../../math/graph/ujiEgg";
import { Keypad } from "./graph/mathfield/Keypad";
import type { FieldApi } from "./graph/mathfield/MathField";
import { bounds, niceStep, sy, type Layer, type View } from "./graph/render";
import {
  DEFAULT_SETTINGS,
  DEFAULT_STYLE,
  DEFAULT_VIEW,
  type GraphSettings,
} from "./graph/types";

/**
 * Graph paper that does what a graphing calculator does, and then some:
 * equations typed as real math, circles and inequalities, sliders, tables and
 * regressions, points of interest, and a plain-words explanation of any curve.
 */

interface GraphData extends Record<string, unknown> {
  equations: GraphEquation[];
  view: View;
  settings?: Partial<GraphSettings>;
  /** Set by a linked window ("Graph over time"): frame this box once, then clear it. */
  fitTo?: FitBox | LookAt | null;
  /** Axis names with units, set when series are graphed over time. */
  axisTitles?: { x?: string; y?: string };
}

const plottable = (e: GraphEquation) =>
  (e.kind ?? "expr") === "expr" || e.kind === "table";

export function GraphTool({ winId }: { winId: string }) {
  const [data, update] = useWindowData<GraphData>(winId);
  const equations = data.equations ?? [];
  // (Graphs saved after being framed while hidden have a scale of 0.)
  const view = data.view && data.view.scale > 0 ? data.view : DEFAULT_VIEW;
  const settings: GraphSettings = { ...DEFAULT_SETTINGS, ...data.settings };
  const toast = useUI((s) => s.toast);
  const challenge = useWorkspace((s) =>
    Object.values(s.windows).some(
      (w) => w.type === "challenge" && w.data.phase === "playing",
    ),
  );

  const [live, setLive] = useState<GraphEquation[] | null>(null);
  const eqs = live ?? equations;
  const [selected, setSelected] = useState<string | null>(null);
  const [cardFor, setCardFor] = useState<string | null>(null);
  const [playing, setPlaying] = useState<Set<string>>(new Set());
  const [panel, setPanel] = useState<"settings" | "add" | null>(null);
  const [drop, setDrop] = useState<{ id: string; at: number } | null>(null);
  const fields = useRef(new Map<string, FieldApi>());
  const ghostId = useRef(uid("eq"));
  const pendingFocus = useRef<string | null>(null);
  const canvas = useRef<CanvasApi>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // ─── History ───
  // Undo lives in the app's history: Ctrl+Z (handled app-wide) and these buttons share it.
  // Typing into one row folds into one step (mergeKey); anything else is a step of its own.
  const commit = (next: GraphEquation[], mergeKey?: string) => {
    setLive(null);
    update(
      { equations: next },
      { merge: mergeKey ? `graph:${mergeKey}` : false },
    );
  };
  const mine = { win: winId, contentOnly: true };
  // Re-render only when these flip, not on every step anywhere in the app.
  const canUndo = useHistory(() => !!peekUndo(mine));
  const canRedo = useHistory(() => !!peekRedo(mine));
  const undo = () => runUndo("undo", mine);
  const redo = () => runUndo("redo", mine);

  // ─── The math ───
  const lines = useMemo<LineSpec[]>(
    () =>
      eqs.map((e) => ({
        id: e.id,
        text: e.text,
        kind: e.kind,
        table: e.table,
        domain: e.domain,
        egg: e.egg,
      })),
    [eqs],
  );
  // Values linked windows share can be used by name (v_0 from Kinematics), unless a row defines the same letter.
  const offers = useLinkOffers(winId);
  const linkedOffers = useMemo(() => graphNames(offers), [offers]);
  const linkedSig = [...linkedOffers].map(([n, o]) => `${n}=${o.value}${o.unit ?? ""}`).join(";");
  const linked = useMemo(
    () => Object.fromEntries([...linkedOffers].map(([n, o]) => [n, linkedValue(o, settings.deg ? "deg" : "rad")])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [linkedSig, settings.deg],
  );
  const results = useMemo(
    () => runProgram(lines, { deg: settings.deg, linked }),
    [lines, settings.deg, linked],
  );
  /** "v₀ = 12 m/s from Kinematics" for each linked letter a row uses. */
  const linkedNote = (r?: { linked?: string[] }) =>
    r?.linked?.map((n) => {
      const o = linkedOffers.get(n)!;
      return { name: o.symbol ?? n, text: shownValue(o), from: o.title };
    });
  const resultOf = useMemo(
    () => new Map(eqs.map((e, i) => [e.id, results[i]])),
    [eqs, results],
  );
  // Share the sliders, fitted values and named numbers with linked windows (src/links).
  const shared = useMemo(() => graphQuantities(results), [results]);
  // And its points: the ones clicked on, then the student's own rows that are points.
  const [pinned, setPinned] = useState<[number, number][]>([]);
  const points = useMemo(() => [...graphPoints(eqs, results, pinned), ...graphLists(eqs, results), ...linesOf(eqs.flatMap((e, i) => (plottable(e) && results[i]?.status === "ok" && results[i].plots.length ? [{ id: e.id, text: e.text, link: e.link, name: results[i].defines }] : [])), "On the graph")], [eqs, results, pinned]);
  useEffect(() => {
    useFeed.getState().publish(winId, { title: "Graph", quantities: shared, things: points, series: [] });
  }, [shared, points, winId]);
  useEffect(() => () => useFeed.getState().clear(winId), [winId]);
  const folders = useMemo(
    () => new Map(eqs.filter((e) => e.kind === "folder").map((f) => [f.id, f])),
    [eqs],
  );
  const hiddenByFolder = (e: GraphEquation) =>
    !!e.folder && folders.get(e.folder)?.visible === false;

  const layers = useMemo<Layer[]>(
    () =>
      eqs.flatMap((e, i) => {
        if (!plottable(e) || !e.visible || hiddenByFolder(e)) return [];
        const plots: Plot[] = [
          // Points sent with their names stand in for the same dots drawn by the row itself.
          ...(results[i]?.plots ?? []).filter((p) => !e.pointNames || p.type !== "point"),
          ...(e.points ?? []).map(
            ([x, y], k) => ({ type: "point", x, y, name: e.pointNames?.[k] || undefined }) as Plot,
          ),
        ];
        if (!plots.length) return [];
        const s = { ...DEFAULT_STYLE, ...e.style };
        return [
          {
            id: e.id,
            plots,
            style: {
              color: e.color,
              width: s.width,
              dash: s.dash,
              opacity: s.opacity,
              fillOpacity: s.fill,
              point: s.point,
              // A linked table of measurements has dozens of points: its name stays in the list, not beside each one.
              label: e.kind === "table" && e.link ? undefined : e.label,
              coords: s.coords || !!e.points?.length,
            },
          },
        ];
      }),
    [eqs, results],
  );

  // Where each linked window's animation is: a dot on each of its series at that moment.
  const linkedFrom = useMemo(
    () => [...new Set(eqs.flatMap((e) => (e.link?.key.startsWith("series:") ? [e.link.from] : [])))],
    [eqs],
  );
  const cursorSig = useFeed((s) =>
    linkedFrom.map((id) => s.cursor[id] ?? "").join(","),
  );
  const markers = useMemo<Layer[]>(() => {
    if (!cursorSig.replace(/,/g, "")) return [];
    const at = new Map(
      linkedFrom.map((id, i) => [id, cursorSig.split(",")[i]] as const),
    );
    return eqs.flatMap((e, i) => {
      const t = e.link && at.get(e.link.from);
      if (!t || !e.link?.key.startsWith("series:") || !e.visible || hiddenByFolder(e)) return [];
      const pt = e.kind === "table" ? tableAt(results[i]?.plots ?? [], Number(t)) : paramAt(results[i]?.plots ?? [], Number(t));
      if (!pt) return [];
      return [
        {
          id: `mark-${e.id}`,
          plots: [{ type: "point", x: pt[0], y: pt[1] } as Plot],
          style: { color: e.color, width: 2, dash: "solid", opacity: 1, fillOpacity: 0, point: "filled", coords: true },
        },
      ];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursorSig, eqs, results]);

  // ─── Rows ───
  const nextColor = () =>
    GRAPH_COLORS[eqs.filter(plottable).length % GRAPH_COLORS.length];
  const newEq = (patch: Partial<GraphEquation> = {}): GraphEquation => ({
    id: uid("eq"),
    text: "",
    color: nextColor(),
    visible: true,
    ...patch,
  });
  const patchEq = (
    id: string,
    patch: Partial<GraphEquation>,
    mergeKey?: string,
  ) =>
    commit(
      eqs.map((e) => (e.id === id ? { ...e, ...patch } : e)),
      mergeKey,
    );
  const focusRow = (id: string) => (pendingFocus.current = id);

  // Easter egg: Enter on a line that's just UJI makes that line draw the
  // letters, with the view framed on them. Editing the line puts it back.
  const hatchUji = (id: string) => {
    patchEq(id, { egg: true });
    setRanges(UJI_BOX.xmin, UJI_BOX.xmax, UJI_BOX.ymin, UJI_BOX.ymax, 0.08);
  };
  useEffect(() => {
    if (!pendingFocus.current) return;
    const f = fields.current.get(pendingFocus.current);
    if (f) {
      f.focus();
      pendingFocus.current = null;
    }
  });

  const insertAfter = (id: string | null, rows: GraphEquation[]) => {
    const at = id ? eqs.findIndex((e) => e.id === id) + 1 : eqs.length;
    const folder = id ? eqs.find((e) => e.id === id)?.folder : undefined;
    const placed = rows.map((r) => ({
      ...r,
      folder: r.folder ?? (r.kind === "folder" ? undefined : folder),
    }));
    commit([...eqs.slice(0, at), ...placed, ...eqs.slice(at)]);
  };

  const remove = (id: string) => {
    const idx = eqs.findIndex((e) => e.id === id);
    const prev = eqs
      .slice(0, idx)
      .reverse()
      .find((e) => (e.kind ?? "expr") === "expr");
    commit(
      eqs
        .filter((e) => e.id !== id)
        .map((e) => (e.folder === id ? { ...e, folder: undefined } : e)),
    );
    if (selected === id) setSelected(null);
    focusRow(prev?.id ?? ghostId.current);
  };

  const navRows = eqs.filter(
    (e) =>
      (e.kind ?? "expr") === "expr" &&
      !(e.folder && folders.get(e.folder)?.collapsed),
  );
  const nav = (id: string, dir: "up" | "down") => {
    const ids = [...navRows.map((e) => e.id), ghostId.current];
    const at = ids.indexOf(id);
    const to = ids[at + (dir === "up" ? -1 : 1)];
    if (to) fields.current.get(to)?.focus();
  };

  /** Names other lines define, so a new regression's unknowns don't collide with them. */
  const takenNames = () => {
    const taken = new Set<string>();
    eqs.forEach((e, i) => {
      const r = results[i];
      if (r?.defines) taken.add(r.defines);
      if (r?.slider) taken.add(r.slider.name);
      for (const p of r?.regression?.params ?? []) taken.add(p.name);
      for (const c of e.table?.cols ?? []) taken.add(c.name.replace(/\s+/g, ""));
    });
    return taken;
  };
  const fitTable = (id: string, model: RegModelId, x: string, y: string) => {
    const row = newEq({ text: regressionText(model, x, y, takenNames()) });
    insertAfter(id, [row]);
    setSelected(row.id);
  };

  const addSliders = (names: string[], beforeId: string) => {
    const at = eqs.findIndex((e) => e.id === beforeId);
    const rows = names.map((n) => newEq({ text: `${n} = 1` }));
    const i = at < 0 ? eqs.length : at;
    commit([...eqs.slice(0, i), ...rows, ...eqs.slice(i)]);
  };

  const setSliderText = (
    base: GraphEquation[],
    id: string,
    name: string,
    v: number,
  ) =>
    base.map((e) =>
      e.id === id
        ? { ...e, text: `${name} = ${sliderText(v, sliderRange(e, v).step)}` }
        : e,
    );

  const slide = (id: string, value: number, done: boolean) => {
    const r = resultOf.get(id);
    if (!r?.slider) return;
    const next = setSliderText(eqs, id, r.slider.name, value);
    if (done) commit(next);
    else setLive(next);
  };

  // Playing sliders sweep from low to high and around again; the store hears about it when they stop.
  const liveRef = useRef(eqs);
  liveRef.current = eqs;
  const resultsRef = useRef(resultOf);
  resultsRef.current = resultOf;
  useEffect(() => {
    if (!playing.size) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      let next = liveRef.current;
      for (const id of playing) {
        const e = next.find((q) => q.id === id);
        const r = resultsRef.current.get(id);
        if (!e || !r?.slider) continue;
        const { min, max } = sliderRange(e, r.slider.value);
        let v = r.slider.value + ((max - min) * dt) / 6;
        if (v > max) v = min;
        next = next.map((q) =>
          q.id === id
            ? { ...q, text: `${r.slider!.name} = ${+v.toFixed(3)}` }
            : q,
        );
      }
      setLive(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  const togglePlay = (id: string) => {
    const n = new Set(playing);
    if (n.has(id)) {
      n.delete(id);
      if (!n.size && live)
        commit(
          live.map((e) => (e.id === id ? { ...e, text: tidySlider(e) } : e)),
        );
    } else n.add(id);
    setPlaying(n);
  };
  const tidySlider = (e: GraphEquation) => {
    const r = resultOf.get(e.id);
    return r?.slider
      ? `${r.slider.name} = ${sliderText(r.slider.value, sliderRange(e, r.slider.value).step)}`
      : e.text;
  };

  // Dragging a point moves the sliders its coordinates come from.
  const dragPoint = (
    _layer: string,
    drag: { x?: string; y?: string },
    wx: number,
    wy: number,
    done: boolean,
  ) => {
    let next = eqs;
    for (const [axis, value] of [
      [drag.x, wx],
      [drag.y, wy],
    ] as [string | undefined, number][]) {
      if (!axis) continue;
      const row = eqs.find((e) => resultOf.get(e.id)?.slider?.name === axis);
      if (!row) continue;
      const step =
        Number(row.slider?.step) ||
        niceStep(axis === drag.x ? view.scale : sy(view), 6).step / 10;
      next = next.map((e) =>
        e.id === row.id
          ? { ...e, text: `${axis} = ${sliderText(value, step)}` }
          : e,
      );
    }
    if (done) commit(next);
    else setLive(next);
  };

  // ─── Reordering ───
  const startDrag = (id: string, e: React.PointerEvent) => {
    e.preventDefault();
    const rows = () =>
      [
        ...(listRef.current?.querySelectorAll<HTMLElement>("[data-row]") ?? []),
      ].filter((r) => r.dataset.row !== ghostId.current);
    const indexAt = (y: number) => {
      const rs = rows();
      for (let i = 0; i < rs.length; i++) {
        const b = rs[i].getBoundingClientRect();
        if (y < b.top + b.height / 2) return i;
      }
      return rs.length;
    };
    const move = (ev: PointerEvent) => setDrop({ id, at: indexAt(ev.clientY) });
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setDrop(null);
      const shown = rows().map((r) => r.dataset.row!);
      const at = indexAt(ev.clientY);
      reorder(id, shown, at);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const reorder = (id: string, shown: string[], at: number) => {
    const moving = eqs.find((e) => e.id === id);
    if (!moving) return;
    // A folder brings its lines along.
    const group =
      moving.kind === "folder"
        ? eqs.filter((e) => e.id === id || e.folder === id)
        : [moving];
    const groupIds = new Set(group.map((g) => g.id));
    const before =
      shown[at - 1] && !groupIds.has(shown[at - 1]) ? shown[at - 1] : null;
    const rest = eqs.filter((e) => !groupIds.has(e.id));
    const prev = before ? rest.find((e) => e.id === before) : null;
    // Dropped under a folder (or one of its lines): it joins that folder.
    const folder =
      moving.kind === "folder"
        ? undefined
        : prev?.kind === "folder"
          ? prev.collapsed
            ? undefined
            : prev.id
          : prev?.folder;
    let idx = prev ? rest.indexOf(prev) + 1 : 0;
    // Dropping right below a collapsed folder goes after its hidden lines.
    if (prev?.kind === "folder" && prev.collapsed)
      while (rest[idx]?.folder === prev.id) idx++;
    const placed = group.map((g) =>
      g.id === id && g.kind !== "folder" ? { ...g, folder } : g,
    );
    const next = [...rest.slice(0, idx), ...placed, ...rest.slice(idx)];
    if (next.some((e, i) => e !== eqs[i])) commit(next);
  };

  // ─── View ───
  // Panning and zooming aren't undo steps: Home and zoom-to-fit are the way back.
  const setView = (v: View) => update({ view: v }, { record: false });
  const size = () => canvas.current?.size() ?? { w: 400, h: 300 };
  const zoomBy = (k: number) => {
    const { w, h } = size();
    setView(zoomView(view, k, w / 2, h / 2, w, h));
  };
  const fit = () => {
    const { w, h } = size();
    const b = bounds({ w, h, view });
    const xs: number[] = [];
    const ys: number[] = [];
    for (const l of layers) {
      for (const p of l.plots) {
        if (p.type === "point") {
          xs.push(p.x);
          ys.push(p.y);
        } else if (p.type === "path") {
          xs.push(...p.pts.map((q) => q[0]));
          ys.push(...p.pts.map((q) => q[1]));
        } else if (p.type === "fx") {
          for (let k = 0; k <= 200; k++) {
            const x = b.xmin + ((b.xmax - b.xmin) * k) / 200;
            const y = p.f(x);
            if (Number.isFinite(y)) ys.push(y);
          }
          xs.push(b.xmin, b.xmax);
        }
      }
    }
    if (!xs.length || !ys.length) {
      setView(DEFAULT_VIEW);
      return;
    }
    // Ignore the wild tails near asymptotes.
    ys.sort((a, c) => a - c);
    const lo = ys[Math.floor(ys.length * 0.04)];
    const hi = ys[Math.ceil(ys.length * 0.96) - 1];
    const xmin = Math.min(...xs);
    const xmax = Math.max(...xs);
    setRanges(xmin, xmax, lo, hi, 0.12);
  };
  const setRanges = (
    xmin: number,
    xmax: number,
    ymin: number,
    ymax: number,
    pad = 0,
  ) => {
    const { w, h } = size();
    let dx = xmax - xmin || 2;
    let dy = ymax - ymin || 2;
    xmin -= dx * pad;
    xmax += dx * pad;
    ymin -= dy * pad;
    ymax += dy * pad;
    dx = xmax - xmin;
    dy = ymax - ymin;
    const scale = w / dx;
    const scaleY = h / dy;
    const next: View = { cx: (xmin + xmax) / 2, cy: (ymin + ymax) / 2, scale };
    if (Math.abs(scaleY / scale - 1) > 0.01) next.sy = scaleY;
    setView(next);
  };

  const goTo = (f: FitBox | LookAt) => {
    // New curves only move the paper when they can't be seen on it.
    const b = "look" in f ? boxFor(f, bounds({ ...size(), view })) : f;
    if (!b) return;
    if ("look" in f && f.square) {
      // A shape has to look like itself: the same scale both ways, with room to spare.
      const { w, h } = size();
      const per = Math.max((b.xmax - b.xmin) / w, (b.ymax - b.ymin) / h);
      const [cx, cy] = [(b.xmin + b.xmax) / 2, (b.ymin + b.ymax) / 2];
      setRanges(cx - (per * w) / 2, cx + (per * w) / 2, cy - (per * h) / 2, cy + (per * h) / 2, 0.12);
    } else setRanges(b.xmin, b.xmax, b.ymin, b.ymax, 0.08);
  };
  const fitRef = useRef(goTo);
  fitRef.current = goTo;
  // A linked window asked for a frame (it just graphed series over time).
  useEffect(() => {
    const f = data.fitTo;
    if (!f) return;
    // Rows may have just come or gone, resizing the paper: frame once it has settled.
    // A graph that just opened has no size at all for its first few frames, and one
    // behind another window on a phone has none until it's brought up: it waits.
    let was = "";
    let calm = 0;
    let left = 40;
    let frame = 0;
    const settle = () => {
      const { w, h } = size();
      const now = w > 60 && h > 60 ? `${Math.round(w)}x${Math.round(h)}` : "";
      calm = now && now === was ? calm + 1 : 0;
      was = now;
      left--;
      if (now && (calm >= 3 || left <= 0)) {
        update({ fitTo: null }, { record: false });
        fitRef.current(f);
      } else if (now || left > 0) frame = requestAnimationFrame(settle);
    };
    const wake = new ResizeObserver(() => {
      if (left > 0) return;
      left = 40;
      frame = requestAnimationFrame(settle);
    });
    const paper = canvas.current?.canvas();
    if (paper) wake.observe(paper);
    frame = requestAnimationFrame(settle);
    return () => {
      cancelAnimationFrame(frame);
      wake.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.fitTo]);

  const copyImage = async () => {
    const c = canvas.current?.canvas();
    if (!c) return;
    const blob = await new Promise<Blob | null>((res) =>
      c.toBlob(res, "image/png"),
    );
    if (!blob) return;
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": blob }),
      ]);
      toast("Graph copied as a picture.");
    } catch {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "graph.png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast("Saved the graph as a picture.");
    }
  };

  const setSetting = (patch: Partial<GraphSettings>, record = true) =>
    update({ settings: { ...data.settings, ...patch } }, { record });

  // ─── Explain ───
  const explanation = useMemo(() => {
    if (!cardFor) return null;
    const layer = layers.find((l) => l.id === cardFor);
    const plot =
      layer?.plots.find((p) => p.type !== "point") ?? layer?.plots[0];
    return plot ? explainPlot(plot) : null;
  }, [cardFor, layers]);
  const meets = useMemo(() => {
    if (!explanation?.linear) return [];
    return layers
      .filter(
        (l) =>
          l.id !== cardFor &&
          l.plots.length === 1 &&
          (l.plots[0].type === "fx" || l.plots[0].type === "fy"),
      )
      .map((l) => ({
        id: l.id,
        text: eqs.find((e) => e.id === l.id)?.text ?? "",
        linear: explainPlot(l.plots[0])?.linear,
      }))
      .filter(
        (m): m is { id: string; text: string; linear: string } => !!m.linear,
      );
  }, [explanation, layers]);
  // Its derivative, inverse and area, as lines the card can add.
  const calcExtras = useMemo(() => {
    const eq = eqs.find((e) => e.id === cardFor);
    const layer = layers.find((l) => l.id === cardFor);
    if (!eq || !layer || layer.plots.length !== 1) return [];
    const plot = layer.plots[0];
    const c = calculusFor(
      eq.text,
      findFunctionNames(eqs.map((e) => ((e.kind ?? "expr") === "expr" ? e.text : ""))),
      plot,
    );
    if (!c || plot.type !== "fx") return [];
    const add = (texts: string[], message: string) => {
      insertAfter(
        eq.id,
        texts.map((text) => newEq({ text, folder: eq.folder })),
      );
      toast(message);
    };
    return [
      {
        label: "Its derivative",
        title: `Adds ${c.derivative}: the slope of this curve at every x`,
        onClick: () => add([c.derivative], "Added its derivative: its height at each x is this curve's slope there."),
      },
      {
        label: "Its inverse",
        title: `Adds ${c.inverse}: this curve reflected in the line y = x`,
        onClick: () =>
          add(
            [c.inverse],
            c.oneToOne
              ? "Added its inverse, the curve reflected in y = x. It passes the horizontal line test, so the inverse is a function too."
              : "Added its inverse, the curve reflected in y = x. It fails the horizontal line test (some heights come from two x values), so the inverse isn't a function.",
          ),
      },
      {
        label: "Area under it",
        title: "Adds a definite integral with sliders for where it starts and ends",
        onClick: () => {
          const taken = takenNames();
          const pick = (want: string) => {
            const l = [want, "p", "q", "s", "u", "v", "w", "k", "h"].find((n) => !taken.has(n))!;
            taken.add(l);
            return l;
          };
          const a = pick("a");
          const b = pick("b");
          const [lo, hi] = areaBounds(plot.f);
          add([`${a} = ${lo}`, `${b} = ${hi}`, c.area(a, b)], `Drag ${a} and ${b} to change where the area starts and ends.`);
        },
      },
    ];
  }, [cardFor, eqs, layers, results]);

  const openSolver = (o: SolverOffer) =>
    useWorkspace
      .getState()
      .openWindow(o.type, {
        near: winId,
        data: { inputs: o.inputs, autoSolve: true },
      });

  const ghost: GraphEquation = {
    id: ghostId.current,
    text: "",
    color: nextColor(),
    visible: true,
  };
  const visibleRows = eqs.filter(
    (e) => !(e.folder && folders.get(e.folder)?.collapsed),
  );
  let n = 0;
  const label = `Graph of ${
    layers
      .map((l) => eqs.find((e) => e.id === l.id)?.text)
      .filter(Boolean)
      .join(", ") || "nothing yet"
  }`;

  return (
    <div className="gp">
      <div className="gp-side">
        <div className="gp-toolbar">
          <div className="gp-add-wrap">
            <button
              type="button"
              className="btn btn-sm btn-icon"
              onClick={() => setPanel(panel === "add" ? null : "add")}
              aria-label="Add"
              aria-expanded={panel === "add"}
              title="Add a line, note, table or folder"
            >
              <Plus size={15} />
            </button>
            {panel === "add" && (
              <div className="gp-popover gp-add-menu" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => (
                    setPanel(null),
                    focusRow(ghostId.current),
                    fields.current.get(ghostId.current)?.focus()
                  )}
                >
                  <Calculator size={14} /> Expression
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => (
                    setPanel(null),
                    insertAfter(null, [newEq({ kind: "note" })])
                  )}
                >
                  <StickyNote size={14} /> Note
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setPanel(null);
                    const k = eqs.filter((e) => e.kind === "table").length + 1;
                    insertAfter(null, [
                      newEq({
                        kind: "table",
                        table: {
                          cols: [
                            { name: `x_${k}`, cells: [] },
                            { name: `y_${k}`, cells: [] },
                          ],
                        },
                      }),
                    ]);
                  }}
                >
                  <Table2 size={14} /> Table
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => (
                    setPanel(null),
                    insertAfter(null, [
                      newEq({ kind: "folder", text: "Folder" }),
                    ])
                  )}
                >
                  <FolderPlus size={14} /> Folder
                </button>
              </div>
            )}
          </div>
          <button
            type="button"
            className="btn btn-quiet btn-sm btn-icon"
            onClick={undo}
            disabled={!canUndo}
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 size={14} />
          </button>
          <button
            type="button"
            className="btn btn-quiet btn-sm btn-icon"
            onClick={redo}
            disabled={!canRedo}
            aria-label="Redo"
            title="Redo (Ctrl+Y)"
          >
            <Redo2 size={14} />
          </button>
          <span className="gp-toolbar-gap" />
          <button
            type="button"
            className={`btn btn-quiet btn-sm btn-icon ${settings.keypad ? "is-on" : ""}`}
            onClick={() => setSetting({ keypad: !settings.keypad }, false)}
            aria-label="Math keypad"
            aria-pressed={settings.keypad}
            title="Math keypad"
          >
            <Keyboard size={15} />
          </button>
          {eqs.length > 0 && (
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              onClick={() => {
                commit([]);
                setSelected(null);
                const step = lastId();
                toast("Cleared the graph.", {
                  label: "Undo",
                  run: () => undoEntry(step),
                });
              }}
              title="Remove everything"
            >
              Clear
            </button>
          )}
        </div>

        <div className="gp-list" ref={listRef}>
          <LinkNote winId={winId} rows={eqs} />
          {/* The empty row at the end shares the list with the real rows and is keyed by the id its line will get, so typing into it keeps focus when it becomes a real row. */}
          {[
            ...visibleRows.map((e) => {
              const r = resultOf.get(e.id);
              if ((e.kind ?? "expr") !== "folder") n++;
              const idx = n;
              return (
                <div
                  key={e.id}
                  className={
                    drop &&
                    drop.at ===
                      visibleRows
                        .filter((x) => x.id !== ghostId.current)
                        .indexOf(e)
                      ? "gp-drop-before"
                      : ""
                  }
                >
                  <ExpressionRow
                    eq={e}
                    result={r}
                    linked={linkedNote(r)}
                    n={idx}
                    selected={selected === e.id}
                    inFolder={!!e.folder}
                    hiddenByFolder={hiddenByFolder(e)}
                    playing={playing.has(e.id)}
                    canExplain={!!r?.plots.length && !r.slider && !e.egg}
                    fieldRef={(api) =>
                      api
                        ? fields.current.set(e.id, api)
                        : fields.current.delete(e.id)
                    }
                    onText={(text) =>
                      patchEq(
                        e.id,
                        e.egg ? { text, egg: undefined } : { text },
                        `text-${e.id}`,
                      )
                    }
                    onPatch={(patch, key) => patchEq(e.id, patch, key)}
                    onRemove={() => remove(e.id)}
                    onDuplicate={() =>
                      insertAfter(e.id, [
                        { ...e, id: uid("eq"), color: nextColor() },
                      ])
                    }
                    onEnter={() => {
                      const at = eqs.indexOf(e);
                      if (isUjiEgg(e.text) && !e.egg) {
                        hatchUji(e.id);
                        if (at === eqs.length - 1)
                          fields.current.get(ghostId.current)?.focus();
                      } else if (at === eqs.length - 1)
                        fields.current.get(ghostId.current)?.focus();
                      else {
                        const row = newEq({ folder: e.folder });
                        commit([
                          ...eqs.slice(0, at + 1),
                          row,
                          ...eqs.slice(at + 1),
                        ]);
                        focusRow(row.id);
                      }
                    }}
                    onNav={(dir) => nav(e.id, dir)}
                    onFocus={() => {
                      if (selected !== e.id) {
                        setSelected(r?.plots.length ? e.id : null);
                        if (cardFor !== e.id) setCardFor(null);
                      }
                    }}
                    onEmptyBackspace={() => remove(e.id)}
                    onAddSliders={(names) => addSliders(names, e.id)}
                    onSlide={(v, done) => slide(e.id, v, done)}
                    onPlay={() => togglePlay(e.id)}
                    onExplain={() => {
                      setSelected(e.id);
                      setCardFor(cardFor === e.id ? null : e.id);
                    }}
                    onDragStart={(ev) => startDrag(e.id, ev)}
                    onAddLines={(texts) =>
                      insertAfter(
                        e.id,
                        texts.map((text) => newEq({ text })),
                      )
                    }
                    onFit={(model, x, y) => fitTable(e.id, model, x, y)}
                  />
                </div>
              );
            }),
            <div
              key={ghost.id}
              className={
                drop && drop.at >= visibleRows.length ? "gp-drop-before" : ""
              }
            >
              <ExpressionRow
                eq={ghost}
                ghost
                n={n + 1}
                selected={false}
                inFolder={false}
                hiddenByFolder={false}
                playing={false}
                canExplain={false}
                fieldRef={(api) =>
                  api
                    ? fields.current.set(ghost.id, api)
                    : fields.current.delete(ghost.id)
                }
                onText={(text) => {
                  if (!text) return;
                  const id = ghostId.current;
                  ghostId.current = uid("eq");
                  commit([...eqs, { ...ghost, id, text }], `text-${id}`);
                }}
                onPatch={() => {}}
                onRemove={() => {}}
                onDuplicate={() => {}}
                onEnter={() => {}}
                onNav={(dir) => nav(ghost.id, dir)}
                onFocus={() => {
                  setSelected(null);
                }}
                onEmptyBackspace={() => {
                  const last = navRows[navRows.length - 1];
                  if (last) fields.current.get(last.id)?.focus();
                }}
                onAddSliders={() => {}}
                onSlide={() => {}}
                onPlay={() => {}}
                onExplain={() => {}}
                onDragStart={() => {}}
                onAddLines={() => {}}
                onFit={() => {}}
              />
            </div>,
          ]}
        </div>
        {settings.keypad && <Keypad />}
      </div>

      <div className="gp-main">
        <GraphCanvas
          ref={canvas}
          view={view}
          onView={setView}
          layers={markers.length ? [...layers, ...markers] : layers}
          paper={{
            grid: settings.grid,
            minor: settings.minor,
            axes: settings.axes,
            labels: settings.labels,
            piLabels: settings.piLabels,
            polar: settings.polar,
          }}
          selected={selected}
          onSelect={(id) => {
            // A newly picked curve gets its card; pressing it again (to trace) leaves a closed card closed.
            if (id !== selected) setCardFor(id);
            setSelected(id);
          }}
          onDragPoint={dragPoint}
          onPinned={setPinned}
          label={label}
        >
          {data.axisTitles?.x && (
            <span className="gp-axis-title is-x">{data.axisTitles.x}</span>
          )}
          {data.axisTitles?.y && (
            <span className="gp-axis-title is-y">{data.axisTitles.y}</span>
          )}
          <div className="gp-zoom" onPointerDown={(e) => e.stopPropagation()}>
            <button
              type="button"
              className="btn btn-sm btn-icon"
              onClick={() => setPanel(panel === "settings" ? null : "settings")}
              aria-label="Graph settings"
              aria-expanded={panel === "settings"}
              title="Graph settings"
            >
              <Settings2 size={14} />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-icon"
              onClick={() => zoomBy(1.4)}
              aria-label="Zoom in"
              title="Zoom in"
            >
              <Plus size={14} />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-icon"
              onClick={() => zoomBy(1 / 1.4)}
              aria-label="Zoom out"
              title="Zoom out"
            >
              <Minus size={14} />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-icon"
              onClick={() => setView(DEFAULT_VIEW)}
              aria-label="Back to the origin"
              title="Back to the origin"
            >
              <Home size={13} />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-icon"
              onClick={fit}
              aria-label="Zoom to fit"
              title="Zoom to fit what's drawn"
            >
              <Scan size={13} />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-icon"
              onClick={copyImage}
              aria-label="Copy as a picture"
              title="Copy as a picture"
            >
              <ImageDown size={13} />
            </button>
          </div>
          {panel === "settings" && (
            <SettingsPanel
              settings={settings}
              view={view}
              size={size()}
              onSetting={setSetting}
              onRanges={setRanges}
              onSquare={() =>
                setView({ cx: view.cx, cy: view.cy, scale: view.scale })
              }
              onClose={() => setPanel(null)}
            />
          )}
          {explanation && cardFor && (
            <CurveCard
              exp={explanation}
              color={
                eqs.find((e) => e.id === cardFor)?.color ?? "var(--accent)"
              }
              meets={meets}
              paused={challenge}
              extras={calcExtras}
              onOpen={openSolver}
              onClose={() => setCardFor(null)}
            />
          )}
        </GraphCanvas>
      </div>
    </div>
  );
}

function SettingsPanel({
  settings,
  view,
  size,
  onSetting,
  onRanges,
  onSquare,
  onClose,
}: {
  settings: GraphSettings;
  view: View;
  size: { w: number; h: number };
  onSetting: (p: Partial<GraphSettings>) => void;
  onRanges: (xmin: number, xmax: number, ymin: number, ymax: number) => void;
  onSquare: () => void;
  onClose: () => void;
}) {
  const b = bounds({ w: size.w, h: size.h, view });
  const r = (v: number) => String(+v.toPrecision(4));
  const [rng, setRng] = useState({
    xmin: r(b.xmin),
    xmax: r(b.xmax),
    ymin: r(b.ymin),
    ymax: r(b.ymax),
  });
  const apply = () => {
    const v = Object.values(rng).map((s) => Number(s.replace("−", "-")));
    if (v.every(Number.isFinite) && v[1] > v[0] && v[3] > v[2])
      onRanges(v[0], v[1], v[2], v[3]);
  };
  const Toggle = ({ k, label }: { k: keyof GraphSettings; label: string }) => (
    <label className="gp-menu-check">
      <input
        type="checkbox"
        role="switch"
        checked={settings[k]}
        onChange={(e) => onSetting({ [k]: e.target.checked })}
      />
      {label}
    </label>
  );
  return (
    <div
      className="gp-popover gp-settings"
      role="dialog"
      aria-label="Graph settings"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="gp-settings-head">
        <strong>Graph settings</strong>
        <button
          type="button"
          className="btn btn-quiet btn-sm btn-icon"
          onClick={onClose}
          aria-label="Close settings"
        >
          <X size={13} />
        </button>
      </div>
      <Toggle k="grid" label="Grid" />
      <Toggle k="minor" label="Minor gridlines" />
      <Toggle k="axes" label="Axes" />
      <Toggle k="labels" label="Axis numbers" />
      <Toggle k="piLabels" label="x-axis in π (for trig)" />
      <Toggle k="polar" label="Polar grid" />
      <div className="gp-menu-row" role="radiogroup" aria-label="Angles">
        <button
          type="button"
          role="radio"
          aria-checked={!settings.deg}
          className={`gp-seg ${!settings.deg ? "is-on" : ""}`}
          onClick={() => onSetting({ deg: false })}
        >
          Radians
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={settings.deg}
          className={`gp-seg ${settings.deg ? "is-on" : ""}`}
          onClick={() => onSetting({ deg: true })}
        >
          Degrees
        </button>
      </div>
      <div className="gp-ranges">
        <input
          className="gp-mini-input"
          value={rng.xmin}
          onChange={(e) => setRng({ ...rng, xmin: e.target.value })}
          onBlur={apply}
          aria-label="Smallest x"
        />
        <span>
          ≤ <i>x</i> ≤
        </span>
        <input
          className="gp-mini-input"
          value={rng.xmax}
          onChange={(e) => setRng({ ...rng, xmax: e.target.value })}
          onBlur={apply}
          aria-label="Largest x"
        />
        <input
          className="gp-mini-input"
          value={rng.ymin}
          onChange={(e) => setRng({ ...rng, ymin: e.target.value })}
          onBlur={apply}
          aria-label="Smallest y"
        />
        <span>
          ≤ <i>y</i> ≤
        </span>
        <input
          className="gp-mini-input"
          value={rng.ymax}
          onChange={(e) => setRng({ ...rng, ymax: e.target.value })}
          onBlur={apply}
          aria-label="Largest y"
        />
      </div>
      {view.sy !== undefined && (
        <button type="button" className="btn btn-sm" onClick={onSquare}>
          Square up the axes
        </button>
      )}
    </div>
  );
}

/** Where a parametric (t, f(t)) row is at time t, held to its domain. */
function paramAt(plots: Plot[], t: number): [number, number] | null {
  const p = plots.find((pl) => pl.type === "param");
  if (!p || p.type !== "param") return null;
  const tt = Math.min(Math.max(t, p.range[0]), p.range[1]);
  const y = p.y(tt);
  return Number.isFinite(y) ? [p.x(tt), y] : null;
}

/** Where a table of (t, value) measurements is at time t, between its two nearest points. */
function tableAt(plots: Plot[], t: number): [number, number] | null {
  const pts = plots.flatMap((p) => (p.type === "point" ? [[p.x, p.y] as [number, number]] : []));
  if (!pts.length) return null;
  if (t <= pts[0][0]) return pts[0];
  for (let k = 1; k < pts.length; k++) {
    const [x0, y0] = pts[k - 1];
    const [x1, y1] = pts[k];
    if (t <= x1) return x1 > x0 ? [t, y0 + ((y1 - y0) * (t - x0)) / (x1 - x0)] : pts[k];
  }
  return pts[pts.length - 1];
}
