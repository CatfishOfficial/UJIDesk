import { Cancelled, type Command } from '../types';
import { ASK_MAX_CHARS, ASK_MODEL } from '../../data/ai';
import { TOOLS } from '../../data/tools';
import { toPlain } from '../../math/markup';
import { EMPTY_SHEET } from '../../math/formula/sheet';
import { routeQuestion } from '../aiRoute';
import { printFormulaRun, printProcedureRun } from './formula';

const NO_AI = 'No AI needed: UJI worked this out itself. "ai --ask …" asks the AI anyway.';

/**
 * ai <question>: answers in code first when UJI can (arithmetic, a problem a
 * tool solves, formulas written out), and otherwise asks a small GPT (always
 * ASK_MODEL), streaming its words. When the AI hands UJI formulas to work out,
 * the Terminal runs them here itself and prints that result as UJI's, apart
 * from the AI's words.
 */
export const aiCommands: Command[] = [
  {
    name: 'ai',
    aliases: ['ask'],
    group: 'tools',
    usage: 'ai [--ask] <question>',
    summary: 'Ask the AI anything',
    details: [
      `ai why is the sky blue?`,
      'Math UJI can do itself (2^10, solve x^2 - 5x + 6 = 0, formulas like v = d/t; d = 10 m; t = 2 s) is worked out here, no AI needed.',
      'ai --ask <question> always asks the AI.',
      `Answers come from ${ASK_MODEL}, a small, quick model: check anything important. Numbers marked "Worked out by UJI" were computed by UJI, not the AI.`,
      'Ctrl+C stops an answer. Paused during practice sets.',
    ],
    raw: 'line',
    practice: 'block',
    async run(ctx) {
      let prompt = ctx.rest.trim();
      const force = /^--ask(\s|$)/i.test(prompt);
      if (force) prompt = prompt.replace(/^--ask\s*/i, '');
      if (!prompt) {
        ctx.print('Usage: ai <question>   (for example: ai what is a derivative?)', 'dim');
        return 1;
      }
      if (prompt.length > ASK_MAX_CHARS) {
        ctx.print(`That's too long: keep it under ${ASK_MAX_CHARS} characters.`, 'err');
        return 1;
      }

      const route = routeQuestion(prompt, { force, angle: ctx.config('angle') === 'rad' ? 'rad' : 'deg' });
      if (route.kind === 'calc') {
        ctx.printSpans([{ text: '= ', style: 'dim' }, { text: route.value, style: 'ok' }, ...(route.exact ? [{ text: `   (exactly ${toPlain(route.exact)})`, style: 'dim' as const }] : [])]);
        ctx.print(NO_AI, 'dim');
        return 0;
      }
      if (route.kind === 'problem') {
        ctx.env.launchProblem(route.problem.type, route.problem.inputs);
        ctx.print(`✓ Opened ${TOOLS[route.problem.type].title} with it. UJI solves this kind itself, step by step.`, 'ok');
        ctx.print(NO_AI, 'dim');
        return 0;
      }
      if (route.kind === 'formula') {
        const ok = printFormulaRun(ctx, { ...EMPTY_SHEET, lines: route.text.split(/;|\n/).map((l) => l.trim()).filter(Boolean).join('\n') });
        ctx.print(NO_AI, 'dim');
        return ok ? 0 : 1;
      }

      ctx.write('…', 'dim');
      let started = false;
      // Whether the cursor is mid-line in the AI's words, so UJI's block starts on its own line.
      let midLine = false;
      let usedUji = false;
      // Until the first words arrive.
      const thinking = ctx.loading('THINKING...');
      const begin = () => {
        if (started) return;
        started = true;
        thinking();
        ctx.takePartial();
      };
      try {
        const result = await ctx.env.ask(route.prompt, {
          signal: ctx.signal,
          onText: (t) => {
            if (!started || !midLine) t = t.replace(/^\s+/, '');
            if (!t) return;
            begin();
            ctx.write(t);
            midLine = !t.endsWith('\n');
          },
          onLine: (l) => {
            begin();
            if (midLine) ctx.write('\n');
            midLine = false;
            usedUji = true;
            if (l.type === 'formula') printProcedureRun(ctx, l.procedure);
            else if (TOOLS[l.tool]) {
              const inputs = Object.fromEntries(Object.entries(l.inputs ?? {}).filter(([, v]) => typeof v === 'string'));
              ctx.env.launchProblem(l.tool, inputs);
              ctx.print(`✓ Opened ${TOOLS[l.tool].title} with it: UJI solves it there, step by step.`, 'ok');
            }
          },
        });
        if (!started) ctx.takePartial();
        else if (midLine) ctx.write('\n');
        if (!result.ok) {
          ctx.print(result.error, 'err');
          return 1;
        }
        if (result.cut) ctx.print('[answer cut off: ask for less, or ask it to continue]', 'dim');
        if (usedUji) ctx.print(`The words above are the AI's (${ASK_MODEL}); the results marked "Worked out by UJI" are UJI's own.`, 'dim');
        return 0;
      } catch (e) {
        if (ctx.signal.aborted) {
          if (started && midLine) ctx.write('\n');
          else if (!started) ctx.takePartial();
          throw new Cancelled();
        }
        throw e;
      }
    },
  },
];
