import type { Command, CommandContext } from '../types';
import type { Procedure } from '../../math/formula/procedure';
import { SCOPE_NOTE } from '../../math/formula/procedure';
import { namePlain } from '../../math/formula/format';
import { EMPTY_SHEET, runSheet, sheetFromProcedure, type FormulaSheet } from '../../math/formula/sheet';

/**
 * formula: the formula engine from the Terminal. `formula v = d/t; d = 10 m;
 * t = 2 s` works it out here; `formula` opens the Formula window; `formula
 * open` opens the last formulas worked out here (yours or the AI's) in one,
 * with every step.
 */

let last: FormulaSheet | null = null;

/** Remembers formulas for `formula open`. */
export function rememberFormulas(sheet: FormulaSheet) {
  last = sheet;
}

/** Works a sheet out and prints UJI's result: answers, problems, then the scope note. Returns whether it worked. */
export function printFormulaRun(ctx: Pick<CommandContext, 'print' | 'printSpans'>, sheet: FormulaSheet): boolean {
  rememberFormulas(sheet);
  const { result, problems } = runSheet(sheet);
  ctx.print('Worked out by UJI:', 'hl');
  for (const a of result?.answers ?? []) {
    const how = a.method === 'numerical' ? '  (found numerically)' : a.method === 'rearranged' ? '  (rearranged)' : '';
    const also = a.others?.length ? `  also ${a.others.join(', ')}` : '';
    ctx.printSpans([{ text: `  ${namePlain(a.name)} = ${a.text}`, style: 'ok' }, { text: `${how}${also}`, style: 'dim' }]);
  }
  for (const p of problems) ctx.print(`  ${p.line !== undefined ? `Line ${p.line + 1}: ` : p.variable ? `${namePlain(p.variable)}: ` : ''}${p.message}`, 'err');
  for (const w of result?.warnings ?? []) ctx.print(`  ${w}`, 'warn');
  ctx.print(`${SCOPE_NOTE} "formula open" shows every step.`, 'dim');
  return !problems.length && !!result?.answers.length;
}

/** The AI's procedure, run here (never trusting numbers it wrote itself). */
export const printProcedureRun = (ctx: Pick<CommandContext, 'print' | 'printSpans'>, proc: Procedure) => printFormulaRun(ctx, sheetFromProcedure(proc));

export const formulaCommands: Command[] = [
  {
    name: 'formula',
    group: 'tools',
    usage: 'formula [open | <formulas>]',
    summary: 'Work out formulas with units: formula v = d/t; d = 10 m; t = 2 s',
    details: [
      'formula                       open the Formula window',
      'formula v = d/t; d = 10 m; t = 2 s',
      'formula KE = 1/2 m v^2; m = 2 kg; v = 3 m/s; find KE in kJ',
      'formula open                  the last formulas worked out here, with every step',
      'Separate lines with ;. Write v_0 for v₀, ^ for powers, sqrt() for roots.',
    ],
    raw: 'line',
    run(ctx) {
      const text = ctx.rest.trim();
      if (!text) {
        ctx.env.openWindow('formula');
        ctx.print('✓ Opened the Formula window.', 'ok');
        return 0;
      }
      if (/^open$/i.test(text)) {
        if (!last) {
          ctx.print('Nothing worked out here yet. Try: formula v = d/t; d = 10 m; t = 2 s', 'dim');
          return 1;
        }
        ctx.env.openWindow('formula', { data: { ...last, ran: null, runOnOpen: true, showWork: true, formulaId: null } });
        ctx.print('✓ Opened it in the Formula window, with every step.', 'ok');
        return 0;
      }
      const sheet: FormulaSheet = { ...EMPTY_SHEET, lines: text.split(';').map((l) => l.trim()).filter(Boolean).join('\n') };
      return printFormulaRun(ctx, sheet) ? 0 : 1;
    },
  },
];
