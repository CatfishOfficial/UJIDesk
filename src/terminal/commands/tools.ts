import { compute } from '../../math/calcCompute';
import { linkedNames, splitLinked, substituteLinked, typedNames } from '../../links/linkedNames';
import { shownValue } from '../../links/shown';
import { toPlain } from '../../math/markup';
import { elementByZ, findElement, CATEGORY_LABEL } from '../../science/elements';
import { formatSubs, groundState } from '../../science/electrons';
import { parseDuration } from '../parse';
import { convert, parseConversion } from '../units';
import { formatNumber } from '../../math/expression';
import { pickWindows } from './desk';
import type { Command, CommandContext } from '../types';

const STICKY_COLORS = ['sun', 'rose', 'mint', 'lilac'];
const CALC_MODELS = ['basic', 'scientific'];

const fmtSeconds = (s: number) => {
  const m = Math.floor(s / 60);
  const r = Math.round(s % 60);
  return m ? `${m}:${String(r).padStart(2, '0')}` : `${r}s`;
};

/** The timer windows a command means: a named one, or the front-most. */
function timers(ctx: CommandContext, ref: string | undefined): string[] | null {
  if (ref) return pickWindows(ctx, ref);
  const t = ctx.env.windows().filter((w) => w.type === 'timer').sort((a, b) => b.z - a.z)[0];
  if (!t) {
    ctx.print('No timer is open. "timer 5m" starts one.', 'err');
    return null;
  }
  return [t.id];
}

export const toolCommands: Command[] = [
  {
    name: 'calc',
    group: 'tools',
    usage: 'calc <expression>',
    summary: 'Work something out: calc 2^10, calc sin(30), calc 1/3 + 1/6',
    raw: true,
    details: [
      'Arithmetic:  +  -  *  /  %  ^ (power)  ! (factorial)   e.g. calc (2+3)*4',
      'Functions:  sqrt cbrt abs sin cos tan asin acos atan ln log floor   e.g. calc sqrt(16)',
      'Constants:  pi  e          Angles in degrees ("config angle rad" for radians)',
      'Units:  calc 5 km to mi   calc 98.6 f to c   calc 2 cups in ml   calc 60 mph to km/h',
      'Linked windows:  use their letters, e.g. calc v0 * t   ("linked" lists them)',
      'calc open [basic|scientific] opens a calculator window.',
    ],
    complete: (i) => (i === 0 ? ['open'] : i === 1 ? CALC_MODELS : []),
    run(ctx) {
      const expr = ctx.rest.trim();
      if (!expr) {
        ctx.print('Usage: calc <expression>, e.g. calc sqrt(16) or calc 1/3 + 1/6', 'err');
        return 1;
      }
      if (ctx.argv[0]?.toLowerCase() === 'open') {
        const model = ctx.argv[1]?.toLowerCase();
        if (model && !CALC_MODELS.includes(model)) { ctx.print(`Models: ${CALC_MODELS.join(', ')}`, 'err'); return 1; }
        ctx.env.openWindow('calculator', { data: model ? { model } : undefined });
        return void ctx.print(`✓ Opened the ${model ?? 'basic'} calculator.`, 'ok');
      }
      const angle = ctx.config('angle') === 'rad' ? 'rad' : 'deg';
      const names = linkedNames(ctx.env.linked());
      const conv = parseConversion(expr);
      if (conv) {
        const amount = compute(substituteLinked(typedNames(conv.amount, names), names, angle), angle);
        if ('error' in amount) {
          ctx.print(amount.error, 'err');
          return 1;
        }
        const c = convert(Number(amount.value.replace(/−/g, '-').replace(/,/g, '')), conv.from, conv.to);
        if (!c.ok) {
          ctx.print(c.error, 'err');
          return 1;
        }
        return void ctx.printSpans([{ text: `${amount.value} ${c.from} = `, style: 'dim' }, { text: `${formatNumber(c.value)} ${c.to}`, style: 'ok' }]);
      }
      const typed = typedNames(expr, names);
      const r = compute(substituteLinked(typed, names, angle), angle);
      if ('error' in r) {
        ctx.print(r.error, 'err');
        return 1;
      }
      ctx.printSpans([{ text: '= ', style: 'dim' }, { text: r.value, style: 'ok' }, ...(r.exact ? [{ text: `   (exactly ${toPlain(r.exact)})`, style: 'dim' as const }] : [])]);
      const used = [...new Set(splitLinked(typed, names).flatMap((p) => p.offer ?? []))];
      if (used.length) ctx.print(`  with ${used.map((o) => `${o.symbol} = ${shownValue(o)} (${o.title})`).join(', ')}`, 'dim');
      const value = Number(r.value.replace(/−/g, '-').replace(/,/g, ''));
      if (Number.isFinite(value)) ctx.env.shareAnswer(value);
    },
  },
  {
    name: 'linked',
    group: 'tools',
    usage: 'linked',
    summary: 'List the values from linked windows, to use in calc',
    run(ctx) {
      const offers = ctx.env.linked();
      if (!offers.length) return void ctx.print('Nothing is linked. Drag the chain at the top of this window onto another one.', 'dim');
      const names = linkedNames(offers);
      for (const o of offers) {
        const name = o.symbol && names.get(o.symbol) === o ? o.symbol : null;
        ctx.printSpans([{ text: name ? `  ${name} = ` : `  ${o.label} = `, style: name ? 'hl' : 'dim' }, { text: shownValue(o) }, { text: `   ${name ? `${o.label}, ` : ''}${o.title}`, style: 'dim' }]);
      }
    },
  },
  {
    name: 'graph',
    group: 'tools',
    usage: 'graph <equation> | graph ls | graph clear',
    summary: 'Put an equation on the graph: graph y = x^2 - 3',
    raw: true,
    async run(ctx) {
      const eq = ctx.rest.trim();
      const word = eq.toLowerCase();
      if (word === 'ls' || word === 'clear') {
        const g = ctx.env.windows().filter((w) => w.type === 'graph').sort((a, b) => b.z - a.z)[0];
        if (!g) return void ctx.print('No graph is open. "graph y = x^2" opens one.', 'dim');
        const eqs = ((g.data.equations as { text?: string; kind?: string; visible?: boolean }[] | undefined) ?? []).filter((e) => (e.kind ?? 'expr') === 'expr' && e.text?.trim());
        if (word === 'ls') {
          if (!eqs.length) return void ctx.print('The graph is empty.', 'dim');
          return void eqs.forEach((e, i) => ctx.printSpans([{ text: `${i + 1}  `, style: 'dim' }, { text: e.text!, style: e.visible === false ? 'dim' : undefined }, ...(e.visible === false ? [{ text: '  (hidden)', style: 'dim' as const }] : [])]));
        }
        if (!(g.data.equations as unknown[] | undefined)?.length) return void ctx.print('The graph is already empty.', 'dim');
        if (!(await ctx.confirm(1, 'This clears everything on the graph.'))) return 1;
        ctx.env.updateData(g.id, { equations: [] });
        return void ctx.print('✓ Cleared the graph. ("undo graph" brings it back.)', 'ok');
      }
      if (!eq) {
        ctx.env.openWindow('graph');
        return void ctx.print('✓ Opened the graph.', 'ok');
      }
      ctx.env.sendToGraph(eq);
      ctx.print(`✓ Graphing ${eq}`, 'ok');
    },
  },
  { name: 'desmos', group: 'tools', hidden: true, summary: 'no', run: (ctx) => ctx.print('nuh uh') },
  {
    name: 'timer',
    group: 'tools',
    usage: 'timer <5m|90s|1:30> | timer pause|go|reset',
    summary: 'Start a countdown, or control the timer',
    complete: (i) => (i === 0 ? ['pause', 'go', 'reset', '1m', '5m', '10m'] : []),
    run(ctx) {
      const env = ctx.env;
      const now = env.now();
      const word = ctx.argv[0]?.toLowerCase();
      if (word === 'pause' || word === 'go' || word === 'reset') {
        const ids = timers(ctx, ctx.argv[1]);
        if (!ids) return 1;
        const w = env.windows().find((x) => x.id === ids[0])!;
        const d = w.data as { mode?: string; duration?: number; endAt?: number | null; remaining?: number; startedAt?: number | null; elapsed?: number };
        if (word === 'reset') env.updateData(w.id, d.mode === 'stopwatch' ? { startedAt: null, elapsed: 0 } : { endAt: null, remaining: d.duration ?? 300, rang: false });
        else if (word === 'pause') {
          if (d.mode === 'stopwatch') env.updateData(w.id, d.startedAt != null ? { startedAt: null, elapsed: (d.elapsed ?? 0) + (now - d.startedAt) / 1000 } : {});
          else if (d.endAt != null) env.updateData(w.id, { endAt: null, remaining: Math.max(0, (d.endAt - now) / 1000) });
        } else if (d.mode === 'stopwatch') {
          if (d.startedAt == null) env.updateData(w.id, { startedAt: now });
        } else if (d.endAt == null) {
          const left = (d.remaining ?? 0) > 0 ? d.remaining! : (d.duration ?? 300);
          env.updateData(w.id, { endAt: now + left * 1000, remaining: left, rang: false });
        }
        return void ctx.print(`✓ ${word === 'go' ? 'Going' : word === 'pause' ? 'Paused' : 'Reset'}.`, 'ok');
      }
      const ms = parseDuration(ctx.argv.join(''), 's');
      if (!Number.isFinite(ms) || ms < 1000 || ms > 24 * 3_600_000) {
        ctx.print('Usage: timer 5m, timer 90s or timer 1:30 (then timer pause / go / reset)', 'err');
        return 1;
      }
      const s = Math.round(ms / 1000);
      env.openWindow('timer', { data: { mode: 'countdown', duration: s, remaining: s, endAt: now + s * 1000, startedAt: null, elapsed: 0, rang: false }, focus: false });
      ctx.print(`✓ Timer running: ${fmtSeconds(s)}.`, 'ok');
    },
  },
  {
    name: 'stopwatch',
    group: 'tools',
    summary: 'Start a stopwatch',
    run(ctx) {
      ctx.env.openWindow('timer', { data: { mode: 'stopwatch', duration: 300, remaining: 300, endAt: null, startedAt: ctx.env.now(), elapsed: 0 }, focus: false });
      ctx.print('✓ Stopwatch running ("timer pause" stops it).', 'ok');
    },
  },
  {
    name: 'sticky',
    group: 'tools',
    usage: 'sticky <text> [--sun|--rose|--mint|--lilac]',
    summary: 'Put a sticky note on the desk',
    raw: true,
    run(ctx) {
      // Words as a shell reads them, so "quotes ; keep" a semicolon in the note.
      const flag = ctx.argv.find((a) => /^--(sun|rose|mint|lilac)$/i.test(a));
      const color = flag ? flag.slice(2).toLowerCase() : 'sun';
      const text = ctx.argv.filter((a) => a !== flag).join(' ');
      ctx.env.openWindow('sticky', { data: { text: text.replace(/\\n/g, '\n'), color: STICKY_COLORS.includes(color) ? color : 'sun' }, focus: false });
      ctx.print('✓ Stuck it on the desk.', 'ok');
    },
  },
  {
    name: 'pad',
    group: 'tools',
    usage: 'pad [text] | pad code | pad append <window> <text>',
    summary: 'Open a fresh scratchpad (with some text in it)',
    details: ['pad code opens one ready for Python ("run" runs it)', 'pad append 3 x = 4 adds a line to scratchpad #3 (or "this")'],
    raw: true,
    complete: (i) => (i === 0 ? ['code', 'append'] : []),
    run(ctx) {
      const first = ctx.argv[0]?.toLowerCase();
      if (first === 'code' && ctx.argv.length === 1) {
        ctx.env.openWindow('scratchpad', { data: { mode: 'code', code: '' } });
        return void ctx.print('✓ Opened a scratchpad in Code mode.', 'ok');
      }
      if (first === 'append') {
        const more = ctx.argv.slice(2).join(' ').replace(/\\n/g, '\n');
        if (!ctx.argv[1] || !more) {
          ctx.print('Usage: pad append <window> <text>   (e.g. pad append this x = 4)', 'err');
          return 1;
        }
        const ids = pickWindows(ctx, ctx.argv[1]);
        if (!ids) return 1;
        const w = ctx.env.windows().find((x) => x.id === ids[0])!;
        if (w.type !== 'scratchpad') {
          ctx.print('That isn’t a scratchpad.', 'err');
          return 1;
        }
        const text = typeof w.data.text === 'string' ? w.data.text : '';
        ctx.env.updateData(w.id, { text: text && !text.endsWith('\n') ? `${text}\n${more}` : text + more });
        ctx.env.pulse(w.id);
        return void ctx.print('✓ Added.', 'ok');
      }
      const text = ctx.argv.join(' ').replace(/\\n/g, '\n');
      ctx.env.openWindow('scratchpad', { data: text ? { text } : undefined });
      ctx.print('✓ Opened a scratchpad.', 'ok');
    },
  },
  {
    name: 'element',
    group: 'tools',
    usage: 'element <symbol|name|number> [config]',
    summary: 'Facts about an element: element Fe, element 26 config',
    run(ctx) {
      const q = ctx.argv.filter((a) => a.toLowerCase() !== 'config').join(' ');
      if (!q) { ctx.print('Usage: element Fe   (or a name, or an atomic number)', 'err'); return 1; }
      const el = /^\d+$/.test(q) ? elementByZ(Number(q)) : findElement(q);
      if (!el) {
        ctx.print(`No element called "${q}".`, 'err');
        return 1;
      }
      ctx.printSpans([{ text: el.symbol, style: 'gold' }, { text: `  ${el.name}`, style: 'bold' }]);
      ctx.table(
        [
          ['atomic number', String(el.z)],
          ['mass', el.stable ? String(el.mass) : `[${el.mass}]  (longest-lived isotope)`],
          ['kind', CATEGORY_LABEL[el.category]],
          ['period / group', `${el.period} / ${el.group ?? 'f-block'}`],
        ],
        { styles: ['dim'] },
      );
      if (ctx.argv.some((a) => a.toLowerCase() === 'config')) {
        // The configuration is the electron-config solver's answer, so it pauses during practice too.
        if (ctx.env.practiceLocked()) return void ctx.print('Electron configurations are paused while a practice set is going.', 'warn');
        ctx.printSpans([{ text: 'electrons  ', style: 'dim' }, { text: formatSubs(groundState(el.z), true), style: 'ok' }]);
      }
    },
  },
  ...(
    [
      ['periodic', 'periodicTable', 'Open the periodic table'],
      ['clock', 'clock', 'Put a clock on the desk'],
      ['ruler', 'ruler', 'Get the ruler out'],
      ['formulas', 'reference', 'Open the formula sheet'],
    ] as const
  ).map(
    ([name, type, summary]): Command => ({
      name,
      group: 'tools',
      summary,
      run(ctx) {
        ctx.env.openWindow(type);
        ctx.print(`✓ ${summary.replace(/^(Open|Put|Get)/, (w) => ({ Open: 'Opened', Put: 'Put', Get: 'Got' })[w] ?? w)}.`, 'ok');
      },
    }),
  ),
];
