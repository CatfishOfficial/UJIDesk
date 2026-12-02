import { detectProblem } from '../../math/detect';
import { TOOLS } from '../../data/tools';
import type { Command } from '../types';

export const problemCommands: Command[] = [
  {
    name: 'solve',
    group: 'problems',
    usage: 'solve <problem>',
    summary: 'Open the right tool and solve: solve x^2 - 5x + 6 = 0',
    details: ['Anything the backpack\'s "type a problem" box understands: solve 2x + 3y = 12, x - y = 1   solve mean of 3, 7, 9', 'Paused while a practice set is going.'],
    raw: true,
    practice: 'block',
    run(ctx) {
      const text = ctx.rest.trim();
      if (!text) {
        ctx.print('Usage: solve <problem>, e.g. solve x^2 - 5x + 6 = 0', 'err');
        return 1;
      }
      const d = detectProblem(text);
      if (!d) {
        ctx.print("Couldn't tell which tool that's for. Try \"open <tool>\" and type it there.", 'err');
        return 1;
      }
      ctx.env.launchProblem(d.type, d.inputs);
      ctx.print(`✓ Solving it in ${TOOLS[d.type].title}.`, 'ok');
    },
  },
  {
    name: 'detect',
    group: 'problems',
    usage: 'detect <problem>',
    summary: 'Which tool a problem is for (without opening it)',
    raw: true,
    run(ctx) {
      const d = detectProblem(ctx.rest.trim());
      if (!d) {
        ctx.print('No tool recognizes that one.', 'dim');
        return 1;
      }
      ctx.printSpans([{ text: TOOLS[d.type].title, style: 'hl' }, { text: `  (${d.type})`, style: 'dim' }]);
      const filled = Object.entries(d.inputs).filter(([, v]) => v);
      if (filled.length) ctx.table(filled, { styles: ['dim'] });
    },
  },
  {
    name: 'mode',
    group: 'problems',
    usage: 'mode <cheat|lesson>',
    summary: 'Answers straight away, or walk through it as a lesson',
    complete: () => ['cheat', 'lesson'],
    run(ctx) {
      const m = ctx.argv[0]?.toLowerCase();
      if (m !== 'cheat' && m !== 'lesson') return void ctx.print(`mode is ${ctx.env.mode()}  (mode cheat | mode lesson)`);
      ctx.env.setMode(m);
      ctx.print(`✓ ${m === 'lesson' ? 'Lesson mode: one step at a time.' : 'Cheat mode: answers and steps right away.'}`, 'ok');
    },
  },
];
