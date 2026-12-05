import type { Command, CommandContext } from '../types';
import type { WinInfo } from '../env';
import { resolveWindows } from '../address';
import { runProgram, type LineSpec } from '../../math/graph/program';

/**
 * `export`: everything a window holds, as JSON, to save, copy or read. Hand
 * drawings are left out unless asked for (they're long lists of points).
 * A graph also gets an outline: its folders, every line in them, and what
 * each line works out to (slider values, regression results).
 */

/** Pen strokes, under whatever key a tool keeps them. */
const INK_KEYS = new Set(['strokes']);

/** A copy with nothing JSON can't hold, and (unless asked) no ink. */
function clean(data: Record<string, unknown>, ink: boolean): { data: Record<string, unknown>; inkLeftOut: number } {
  let inkLeftOut = 0;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (!ink && INK_KEYS.has(k) && Array.isArray(v)) {
      inkLeftOut += v.length;
      continue;
    }
    out[k] = v;
  }
  return { data: JSON.parse(JSON.stringify(out)) as Record<string, unknown>, inkLeftOut };
}

interface GraphLine {
  id: string;
  text?: string;
  kind?: string;
  folder?: string;
  visible?: boolean;
  [k: string]: unknown;
}

/** A graph as folders and lines, with what each line works out to. */
export function graphOutline(data: Record<string, unknown>) {
  const eqs = (Array.isArray(data.equations) ? data.equations : []) as GraphLine[];
  const settings = (data.settings ?? {}) as { deg?: boolean };
  const specs: LineSpec[] = eqs.map((e) => ({ id: e.id, text: e.text ?? '', kind: e.kind as LineSpec['kind'], table: e.table as LineSpec['table'], domain: e.domain as LineSpec['domain'] }));
  let results: ReturnType<typeof runProgram> = [];
  try {
    results = runProgram(specs, { deg: !!settings.deg });
  } catch {
    // An outline without results is still an outline.
  }
  const line = (e: GraphLine) => {
    const i = eqs.indexOf(e);
    const r = results[i];
    const kind = e.kind ?? 'expr';
    const out: Record<string, unknown> = { number: i + 1, kind };
    if (kind === 'table') out.table = e.table;
    else out.text = e.text ?? '';
    if (e.visible === false) out.hidden = true;
    if (r?.status === 'error') out.error = r.error;
    if (r?.value) out.value = r.value;
    if (r?.slider) out.slider = r.slider.value;
    if (r?.defines) out.defines = r.defines;
    if (r?.regression) {
      const g = r.regression;
      out.regression = { model: g.model, params: Object.fromEntries(g.params.map((p) => [p.name, p.value])), r2: g.r2, ...(g.r !== undefined ? { r: g.r } : {}), residuals: g.residuals };
    }
    return out;
  };
  const folders = eqs.filter((e) => e.kind === 'folder');
  return {
    folders: folders.map((f) => ({ name: f.text ?? 'Folder', ...(f.visible === false ? { hidden: true } : {}), lines: eqs.filter((e) => e.folder === f.id && e.kind !== 'folder').map(line) })),
    lines: eqs.filter((e) => e.kind !== 'folder' && (!e.folder || !folders.some((f) => f.id === e.folder))).map(line),
  };
}

/** The readable extra for tools where the raw data isn't the whole story. */
function summaryFor(w: WinInfo): Record<string, unknown> | undefined {
  if (w.type === 'graph') return graphOutline(w.data);
  return undefined;
}

export function exportWindow(w: WinInfo, now: number, ink = false) {
  const { data, inkLeftOut } = clean(w.data, ink);
  const summary = summaryFor(w);
  return {
    window: { type: w.type, title: w.title, label: w.label, id: w.id, x: w.x, y: w.y, w: w.w, h: w.h, ...(w.minimized ? { minimized: true } : {}), ...(w.maximized ? { maximized: true } : {}) },
    ...(summary ? { summary } : {}),
    data,
    ...(inkLeftOut ? { inkLeftOut: `${inkLeftOut} pen stroke${inkLeftOut === 1 ? '' : 's'} (add --ink to include them)` } : {}),
    exportedAt: new Date(now).toISOString(),
  };
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'window';
const day = (now: number) => new Date(now).toISOString().slice(0, 10);

async function deliver(ctx: CommandContext, json: string, file: string, how: 'file' | 'copy' | 'print', what: string): Promise<number> {
  if (how === 'print') {
    ctx.printSpans([{ text: json }], { pre: true });
    return 0;
  }
  if (how === 'copy') {
    try {
      await ctx.env.copy(json);
    } catch {
      ctx.print("Couldn't copy it: the browser said no. Try export … --print and copy from there.", 'err');
      return 1;
    }
    ctx.print(`Copied ${what} as JSON (${json.length.toLocaleString()} characters).`, 'ok');
    return 0;
  }
  ctx.env.download(file, json);
  ctx.print(`Saved ${what} as ${file}.`, 'ok');
  return 0;
}

export const exportCommands: Command[] = [
  {
    name: 'export',
    group: 'files',
    summary: 'Save everything in a window (or the whole desk) as a JSON file',
    usage: 'export <window|desk|list|log> [--copy | --print] [--ink]',
    details: [
      'export graph          saves the front graph: folders, every line, tables, sliders, the view',
      'export 2 --copy       copies window #2 (from "ls") instead of saving a file',
      'export this --print   shows it here',
      'export desk           every window on the desk, in one file',
      'export list           which windows there are to export',
      'export log            the terminal’s own text, as a .txt file (same as "log")',
      'Pen strokes are left out unless you add --ink.',
    ],
    complete: (i, _argv, env) => (i === 0 ? ['desk', 'list', 'log', 'this', 'last', ...new Set(env.windows().filter((w) => w.type !== 'terminal').map((w) => w.type))] : ['--copy', '--print', '--ink']),
    run: async (ctx) => {
      const flags = new Set(ctx.argv.filter((a) => a.startsWith('--')).map((a) => a.toLowerCase()));
      const unknown = [...flags].filter((f) => !['--copy', '--print', '--ink', '--file'].includes(f));
      if (unknown.length) {
        ctx.print(`export doesn't know ${unknown.join(', ')}. Try --copy, --print or --ink.`, 'err');
        return 1;
      }
      if (flags.has('--copy') && flags.has('--print')) {
        ctx.print('Pick one: --copy or --print.', 'err');
        return 1;
      }
      const how = flags.has('--copy') ? 'copy' : flags.has('--print') ? 'print' : 'file';
      const ink = flags.has('--ink');
      const ref = ctx.argv.filter((a) => !a.startsWith('--')).join(' ').trim();
      // The scrollback is text, not a window: the built-in log command saves it.
      if (ref.toLowerCase() === 'log') {
        if (flags.size) {
          ctx.print('export log only saves a .txt file, so it takes no --options.', 'err');
          return 1;
        }
        return ctx.run('log');
      }
      const { env } = ctx;
      const now = env.now();
      const wins = env.windows();
      const others = wins.filter((w) => w.id !== env.selfId());
      if (!ref || ref.toLowerCase() === 'list') {
        if (!others.length) {
          ctx.print('There are no windows to export. Open one first.', 'dim');
          return ref ? 0 : 1;
        }
        if (!ref) ctx.print('Which window? Give its number, a tool name, "this", "desk" for all of them, or "log" for the terminal’s text.', 'err');
        ctx.table(
          others.map((w) => [`#${wins.indexOf(w) + 1}`, w.label, `${Object.keys(w.data).length} thing${Object.keys(w.data).length === 1 ? '' : 's'} saved`]),
        );
        return ref ? 0 : 1;
      }
      if (ref.toLowerCase() === 'desk') {
        if (!others.length) {
          ctx.print('The desk is empty: nothing to export.', 'err');
          return 1;
        }
        const json = JSON.stringify({ uji: 1, kind: 'desk', exportedAt: new Date(now).toISOString(), windows: others.map((w) => exportWindow(w, now, ink)) }, null, 2);
        return deliver(ctx, json, `uji-desk-${day(now)}.json`, how, `${others.length} window${others.length === 1 ? '' : 's'}`);
      }
      const match = resolveWindows(ref, wins, { selfId: env.selfId(), thisId: env.thisId(), openables: env.openables() });
      if (!match.ok) {
        ctx.print(match.error, 'err');
        for (const o of match.options ?? []) ctx.print(`  ${o}`, 'dim');
        return 1;
      }
      const w = wins.find((x) => x.id === match.ids[0])!;
      const json = JSON.stringify({ uji: 1, kind: 'window', ...exportWindow(w, now, ink) }, null, 2);
      return deliver(ctx, json, `uji-${slug(w.label || w.title)}-${day(now)}.json`, how, w.label || w.title);
    },
  },
];
