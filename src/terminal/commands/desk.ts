import { resolveTool, resolveWindows } from '../address';
import type { Command, CommandContext } from '../types';
import type { ThemeChoice } from '../../state/types';
import type { BagView } from '../../state/ui';

/** The windows a reference means, or null after saying why not. */
export function pickWindows(ctx: CommandContext, ref: string | undefined, opts: { allowAll?: boolean; fallback?: 'this' } = {}): string[] | null {
  const env = ctx.env;
  const r = ref ?? (opts.fallback === 'this' ? 'this' : '');
  const m = resolveWindows(r, env.windows(), { selfId: env.selfId(), thisId: env.thisId(), openables: env.openables(), allowAll: opts.allowAll });
  if (m.ok) return m.ids;
  ctx.print(m.error, 'err');
  for (const o of m.options ?? []) ctx.print(`  ${o}`, 'dim');
  return null;
}

/** Window references, for Tab: numbers, the kinds that are open, and the special words. */
const windowRefs = (env: CommandContext['env'], all = false) => {
  const wins = env.windows();
  const kinds = [...new Set(wins.map((w) => w.type))].flatMap((t) => env.openables().filter((o) => o.type === t && !o.data).map((o) => o.names[0]));
  return [...wins.map((_, i) => `#${i + 1}`), ...kinds, 'this', 'last', 'top', ...(all ? ['all'] : [])];
};

const toolNames = (env: CommandContext['env']) => [...new Set(env.openables().map((o) => o.names[0]))];

const BAG_VIEWS: BagView[] = ['home', 'catalog', 'desks', 'notes', 'arcade', 'stuff', 'settings', 'stickers'];

/** Gated the way the bag gates them: solvers pause during practice. */
function practiceBlocks(ctx: CommandContext, type: Parameters<CommandContext['env']['isSolver']>[0]): boolean {
  if (ctx.env.isSolver(type) && ctx.env.practiceLocked()) {
    ctx.print('Solvers are paused while a practice set is going. Calc, graph, scratch paper and Python still work.', 'warn');
    return true;
  }
  return false;
}

export const deskCommands: Command[] = [
  {
    name: 'ls',
    aliases: ['windows'],
    group: 'windows',
    summary: 'The windows on the desk, numbered',
    run(ctx) {
      const env = ctx.env;
      const wins = env.windows();
      if (!wins.length) return void ctx.print('The desk is empty.', 'dim');
      const top = Math.max(...wins.map((w) => w.z));
      ctx.table(
        [
          ['#', 'window', 'kind', ''],
          ...wins.map((w, i) => [
            `#${i + 1}`,
            w.label,
            w.title === w.label ? '' : w.title,
            [w.id === env.selfId() ? 'this terminal' : '', w.id === env.thisId() ? 'this' : '', w.z === top ? 'front' : '', w.minimized ? 'tucked away' : '', w.maximized ? 'maximized' : ''].filter(Boolean).join(', '),
          ]),
        ],
        { head: true, styles: ['hl', undefined, 'dim', 'dim'] },
      );
    },
  },
  {
    name: 'tools',
    group: 'windows',
    summary: 'Everything open can open',
    run(ctx) {
      const seen = new Set<string>();
      const rows: string[][] = [];
      for (const o of ctx.env.openables()) {
        if (seen.has(o.label)) continue;
        seen.add(o.label);
        rows.push([o.names[0], o.label]);
      }
      ctx.table(rows.sort((a, b) => a[0].localeCompare(b[0])), { styles: ['hl', 'dim'] });
    },
  },
  {
    name: 'open',
    group: 'windows',
    usage: 'open <tool> [--bg]',
    summary: 'Open a tool (--bg keeps you typing here)',
    details: ['open graph     open quadratic     open scientific     open timer --bg', 'Tools that already allow just one window are brought forward instead.'],
    complete: (i, _a, env) => (i === 0 ? toolNames(env) : ['--bg']),
    run(ctx) {
      const bg = ctx.argv.includes('--bg');
      const name = ctx.argv.filter((a) => a !== '--bg').join(' ');
      const m = resolveTool(name, ctx.env.openables());
      if (!m.ok) {
        ctx.print(m.error, 'err');
        for (const o of m.options ?? []) ctx.print(`  ${o}`, 'dim');
        return 1;
      }
      if (practiceBlocks(ctx, m.tool.type)) return 1;
      ctx.env.openWindow(m.tool.type, { data: m.tool.data, focus: !bg });
      ctx.print(`✓ Opened ${m.tool.label}.`, 'ok');
    },
  },
  {
    name: 'close',
    group: 'windows',
    usage: 'close <window|all>',
    summary: 'Close windows (Ctrl+Z brings them back)',
    complete: (i, _a, env) => (i === 0 ? windowRefs(env, true) : []),
    run(ctx) {
      // UJI Core's nudge for people looking for "exit".
      if (!ctx.argv.length) return void ctx.print('its exit (or close <window>)');
      const ids = pickWindows(ctx, ctx.argv.join(' '), { allowAll: true });
      if (!ids) return 1;
      for (const id of ids) ctx.env.closeWindow(id);
      ctx.print(`✓ Closed ${ids.length === 1 ? '1 window' : `${ids.length} windows`}. "undo desk" or "reopen" brings ${ids.length === 1 ? 'it' : 'them'} back.`, 'ok');
    },
  },
  {
    name: 'reopen',
    group: 'windows',
    usage: 'reopen [n]',
    summary: 'Recently closed windows, or reopen one',
    run(ctx) {
      const closed = ctx.env.closed();
      if (!closed.length) return void ctx.print('Nothing closed recently.', 'dim');
      if (!ctx.argv.length) {
        ctx.print('Recently closed ("reopen 1" brings back the newest):', 'dim');
        closed.forEach((w, i) => ctx.printSpans([{ text: `  ${i + 1}  `, style: 'dim' }, { text: w.label, run: `reopen ${i + 1}` }]));
        return;
      }
      const w = closed[Number(ctx.argv[0]) - 1];
      if (!w) {
        ctx.print(`There's no closed window ${ctx.argv[0]}.`, 'err');
        return 1;
      }
      if (practiceBlocks(ctx, w.type)) return 1;
      ctx.env.reopenClosed(w.id);
      ctx.print(`✓ Reopened ${w.label}.`, 'ok');
    },
  },
  ...(
    [
      ['focus', 'Bring a window to the front', (ctx: CommandContext, id: string) => { ctx.env.restore(id); ctx.env.focus(id); ctx.env.pulse(id); }],
      ['min', 'Tuck a window away', (ctx: CommandContext, id: string) => ctx.env.minimize(id)],
      ['restore', 'Bring back a tucked-away window', (ctx: CommandContext, id: string) => ctx.env.restore(id)],
      ['max', 'Maximize a window, or put it back', (ctx: CommandContext, id: string) => ctx.env.toggleMaximize(id)],
      ['where', 'Make a window wiggle so you can find it', (ctx: CommandContext, id: string) => { ctx.env.restore(id); ctx.env.pulse(id); }],
    ] as const
  ).map(
    ([name, summary, act]): Command => ({
      name,
      group: 'windows',
      usage: `${name} <window${name === 'min' || name === 'restore' ? '|all' : ''}>`,
      summary,
      complete: (i, _a, env) => (i === 0 ? windowRefs(env, name === 'min' || name === 'restore') : []),
      run(ctx) {
        const ids = pickWindows(ctx, ctx.argv.join(' ') || undefined, { allowAll: name === 'min' || name === 'restore', fallback: 'this' });
        if (!ids) return 1;
        for (const id of ids) {
          const w = ctx.env.windows().find((x) => x.id === id);
          if (w && (name === 'focus' || name === 'restore') && practiceBlocks(ctx, w.type)) return 1;
          act(ctx, id);
        }
      },
    }),
  ),
  {
    name: 'move',
    group: 'windows',
    usage: 'move <window> <x> <y>',
    summary: 'Move a window to a spot on the desk (pixels)',
    complete: (i, _a, env) => (i === 0 ? windowRefs(env) : []),
    run(ctx) {
      const [ref, xs, ys] = ctx.argv;
      const ids = pickWindows(ctx, ref);
      if (!ids) return 1;
      const [x, y] = [Number(xs), Number(ys)];
      if (!Number.isFinite(x) || !Number.isFinite(y)) { ctx.print('Usage: move <window> <x> <y>', 'err'); return 1; }
      ctx.env.setRect(ids[0], { x, y });
    },
  },
  {
    name: 'size',
    group: 'windows',
    usage: 'size <window> <width> <height>',
    summary: 'Resize a window (pixels)',
    complete: (i, _a, env) => (i === 0 ? windowRefs(env) : []),
    run(ctx) {
      const [ref, ws, hs] = ctx.argv;
      const ids = pickWindows(ctx, ref);
      if (!ids) return 1;
      const [w, h] = [Number(ws), Number(hs)];
      if (!(w > 0) || !(h > 0)) { ctx.print('Usage: size <window> <width> <height>', 'err'); return 1; }
      ctx.env.setRect(ids[0], { w, h });
    },
  },
  { name: 'tidy', group: 'windows', summary: 'Line every window up, no overlaps (Ctrl+Z undoes it)', run: (ctx) => ctx.env.tidy() },
  {
    name: 'info',
    group: 'windows',
    usage: 'info <window>',
    summary: 'Details about a window',
    complete: (i, _a, env) => (i === 0 ? windowRefs(env) : []),
    run(ctx) {
      const ids = pickWindows(ctx, ctx.argv.join(' ') || undefined, { fallback: 'this' });
      if (!ids) return 1;
      const w = ctx.env.windows().find((x) => x.id === ids[0])!;
      ctx.table(
        [
          ['window', w.label],
          ['kind', `${w.title} (${w.type})`],
          ['place', `x ${Math.round(w.x)}, y ${Math.round(w.y)}, ${Math.round(w.w)} × ${Math.round(w.h)}`],
          ['state', [w.minimized ? 'tucked away' : 'on the desk', w.maximized ? 'maximized' : ''].filter(Boolean).join(', ')],
        ],
        { styles: ['dim'] },
      );
    },
  },
  {
    name: 'undo',
    group: 'windows',
    usage: 'undo [window|desk]',
    summary: 'Undo the last change (in a window, or on the desk)',
    complete: (i, _a, env) => (i === 0 ? [...windowRefs(env), 'desk'] : []),
    run: (ctx) => undoCmd(ctx, 'undo'),
  },
  {
    name: 'redo',
    group: 'windows',
    usage: 'redo [window|desk]',
    summary: 'Redo what undo undid',
    complete: (i, _a, env) => (i === 0 ? [...windowRefs(env), 'desk'] : []),
    run: (ctx) => undoCmd(ctx, 'redo'),
  },
  {
    name: 'theme',
    group: 'settings',
    usage: 'theme <light|dark|dynamic>',
    summary: 'Light, dark, or following the clock',
    complete: () => ['light', 'dark', 'dynamic'],
    run(ctx) {
      const t = ctx.argv[0]?.toLowerCase();
      if (!t) return void ctx.print(`theme is ${ctx.env.settings().theme}`);
      if (!['light', 'dark', 'dynamic'].includes(t)) {
        ctx.print('Usage: theme light | dark | dynamic', 'err');
        return 1;
      }
      ctx.env.setSettings({ theme: t as ThemeChoice });
      ctx.print(`✓ theme set to ${t}.`, 'ok');
    },
  },
  {
    name: 'grid',
    group: 'settings',
    usage: 'grid <on|off>',
    summary: 'The dot grid on the whiteboard',
    complete: () => ['on', 'off'],
    run(ctx) {
      const v = ctx.argv[0]?.toLowerCase();
      if (v !== 'on' && v !== 'off') return void ctx.print(`grid is ${ctx.env.settings().grid ? 'on' : 'off'}`);
      ctx.env.setSettings({ grid: v === 'on' });
      ctx.print(`✓ grid ${v}.`, 'ok');
    },
  },
  {
    name: 'bag',
    group: 'settings',
    usage: `bag [${BAG_VIEWS.join('|')}]`,
    summary: 'Open the backpack (on a page, if you like)',
    complete: () => [...BAG_VIEWS, 'close'],
    run(ctx) {
      const v = ctx.argv[0]?.toLowerCase();
      if (v === 'close') return void ctx.env.setBackpack(false);
      if (v && !BAG_VIEWS.includes(v as BagView)) {
        ctx.print(`The bag's pages: ${BAG_VIEWS.join(', ')}`, 'err');
        return 1;
      }
      ctx.env.setBackpack(true, (v as BagView) || 'home');
    },
  },
  {
    name: 'snap',
    group: 'settings',
    usage: 'snap [grid|windows|guides] <on|off> | snap size <12|24|48>',
    summary: 'How windows line up when you drag them',
    complete: (i) => (i === 0 ? ['grid', 'windows', 'guides', 'size', 'on', 'off'] : i === 1 ? ['on', 'off', '12', '24', '48'] : []),
    run(ctx) {
      const a = ctx.env.settings().arrange;
      const [what, value] = ctx.argv.map((x) => x.toLowerCase());
      const show = () => ctx.print(`snap grid ${a.grid ? 'on' : 'off'} (size ${a.gridSize}), windows ${a.windows ? 'on' : 'off'}, guides ${a.guides ? 'on' : 'off'}`);
      if (!what) return void show();
      if (what === 'size') {
        const n = Number(value);
        if (n !== 12 && n !== 24 && n !== 48) { ctx.print('Usage: snap size 12 | 24 | 48', 'err'); return 1; }
        ctx.env.setSettings({ arrange: { ...a, gridSize: n } });
        return void ctx.print(`✓ Grid size ${n}.`, 'ok');
      }
      // "snap on" / "snap off" switches all three.
      if (what === 'on' || what === 'off') {
        const on = what === 'on';
        ctx.env.setSettings({ arrange: { ...a, grid: on, windows: on, guides: on } });
        return void ctx.print(`✓ Snapping ${what}.`, 'ok');
      }
      if (!['grid', 'windows', 'guides'].includes(what) || (value !== 'on' && value !== 'off')) {
        ctx.print('Usage: snap grid|windows|guides on|off, or snap size 12|24|48', 'err');
        return 1;
      }
      ctx.env.setSettings({ arrange: { ...a, [what]: value === 'on' } });
      ctx.print(`✓ snap ${what} ${value}.`, 'ok');
    },
  },
  {
    name: 'scale',
    group: 'settings',
    usage: 'scale <small|normal|big|giant|80%–150%>',
    summary: 'Make everything bigger or smaller',
    complete: (i) => (i === 0 ? ['small', 'normal', 'big', 'giant', '90%', '110%'] : []),
    run(ctx) {
      const v = ctx.argv[0]?.toLowerCase();
      const now = ctx.env.settings().uiScale ?? 1;
      if (!v) return void ctx.print(`scale is ${Math.round(now * 100)}%`);
      const named: Record<string, number> = { small: 0.85, normal: 1, big: 1.25, giant: 1.5 };
      const pct = Number(v.replace(/%$/, ''));
      const next = named[v] ?? (Number.isFinite(pct) ? (pct > 10 ? pct / 100 : pct) : NaN);
      if (!(next >= 0.8 && next <= 1.5)) {
        ctx.print('Usage: scale small | normal | big | giant, or a size from 80% to 150%', 'err');
        ctx.print('(Some sizes only answer to sudo.)', 'dim');
        return 1;
      }
      ctx.env.setSettings({ uiScale: Math.round(next * 100) / 100 });
      ctx.print(`✓ scale ${Math.round(next * 100)}%.`, 'ok');
    },
  },
  {
    name: 'motion',
    group: 'settings',
    usage: 'motion <system|reduced|full>',
    summary: 'Turn animations down, force them on, or follow your device',
    complete: () => ['system', 'reduced', 'full'],
    run(ctx) {
      const v = ctx.argv[0]?.toLowerCase();
      if (v !== 'system' && v !== 'reduced' && v !== 'full') {
        if (v) {
          ctx.print('Usage: motion system | reduced | full', 'err');
          return 1;
        }
        const now = ctx.env.settings().motion;
        const device = !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        ctx.print(`motion is ${now}${now === 'system' ? ` (this device asks for ${device ? 'reduced' : 'full'} motion)` : ''}`);
        return;
      }
      ctx.env.setSettings({ motion: v });
      const note = { system: 'following this device', reduced: 'animations held still', full: "animating even if this device asks for reduced motion" }[v];
      ctx.print(`✓ motion ${v}: ${note}.`, 'ok');
    },
  },
  {
    name: 'tips',
    group: 'settings',
    usage: 'tips <on|off>',
    summary: 'A tip at the bottom of the screen when UJI opens',
    complete: () => ['on', 'off'],
    run(ctx) {
      const v = ctx.argv[0]?.toLowerCase();
      if (v !== 'on' && v !== 'off') return void ctx.print(`tips are ${ctx.env.settings().tips === false ? 'off' : 'on'}`);
      ctx.env.setSettings({ tips: v === 'on' });
      ctx.print(`✓ tips ${v}.`, 'ok');
    },
  },
];

function undoCmd(ctx: CommandContext, dir: 'undo' | 'redo') {
  const ref = ctx.argv.join(' ');
  let win: string | null;
  if (ref.toLowerCase() === 'desk') win = null;
  else if (ref) {
    const ids = pickWindows(ctx, ref);
    if (!ids) return 1;
    win = ids[0];
  } else win = ctx.env.thisId();
  const label = ctx.env.undo(dir, win);
  if (!label) {
    ctx.print(dir === 'undo' ? 'Nothing to undo there.' : 'Nothing to redo there.', 'dim');
    return 1;
  }
  ctx.print(`✓ ${dir === 'undo' ? 'Undone' : 'Redone'}: ${label.charAt(0).toLowerCase()}${label.slice(1)}.`, 'ok');
}
