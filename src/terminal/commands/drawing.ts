import type { Command } from '../types';
import type { DrawTool } from '../env';
import { wordTable } from '../../state/wordTable';

/** The whiteboard's pen, from the terminal: the same tools and inks as the drawing bar. */

const TOOLS: DrawTool[] = ['pen', 'highlighter', 'line', 'rect', 'ellipse', 'eraser'];
const TOOL_WORDS = wordTable<DrawTool>({ rectangle: 'rect', box: 'rect', circle: 'ellipse', oval: 'ellipse', marker: 'highlighter', highlight: 'highlighter', erase: 'eraser' });
const INKS = ['graphite', 'periwinkle', 'green', 'coral'];
const INK_WORDS = wordTable<string>({ black: 'graphite', grey: 'graphite', gray: 'graphite', pencil: 'graphite', blue: 'periwinkle', purple: 'periwinkle', red: 'coral', orange: 'coral' });

export const drawingCommands: Command[] = [
  {
    name: 'draw',
    group: 'drawing',
    usage: `draw [on|off|${TOOLS.join('|')}]`,
    summary: 'Draw on the whiteboard (or pick a tool)',
    complete: (i) => (i === 0 ? ['on', 'off', ...TOOLS] : []),
    run(ctx) {
      const w = ctx.argv[0]?.toLowerCase();
      const d = ctx.env.draw();
      if (!w) {
        ctx.env.setDraw({ on: !d.on });
        return void ctx.print(d.on ? '✓ Drawing off.' : `✓ Drawing on: ${d.tool}, ${d.color}. ("draw off" or Esc stops)`, 'ok');
      }
      if (w === 'on' || w === 'off') {
        ctx.env.setDraw({ on: w === 'on' });
        return void ctx.print(`✓ Drawing ${w}.`, 'ok');
      }
      const tool = (TOOLS as string[]).includes(w) ? (w as DrawTool) : TOOL_WORDS[w];
      if (!tool) {
        ctx.print(`Tools: ${TOOLS.join(', ')}`, 'err');
        return 1;
      }
      ctx.env.setDraw({ tool, on: true });
      ctx.print(`✓ Drawing with the ${tool}.`, 'ok');
    },
  },
  {
    name: 'ink',
    group: 'drawing',
    usage: `ink <${INKS.join('|')}> | ink clear`,
    summary: 'Pick the pen’s ink, or clear the whiteboard',
    complete: (i) => (i === 0 ? [...INKS, 'clear'] : []),
    async run(ctx) {
      const w = ctx.argv[0]?.toLowerCase();
      if (!w) return void ctx.print(`ink is ${ctx.env.draw().color}`);
      if (w === 'clear') {
        const n = ctx.env.draw().strokes;
        if (!n) return void ctx.print('There’s nothing drawn on the board.', 'dim');
        if (!(await ctx.confirm(1, `This clears all ${n} stroke${n === 1 ? '' : 's'} drawn on the whiteboard.`))) return 1;
        ctx.env.clearInk();
        return void ctx.print('✓ Cleared. (The toast has Undo, or type "undo desk".)', 'ok');
      }
      const color = INKS.includes(w) ? w : INK_WORDS[w];
      if (!color) {
        ctx.print(`Inks: ${INKS.join(', ')}`, 'err');
        return 1;
      }
      ctx.env.setDraw({ color });
      ctx.print(`✓ Ink: ${color}.`, 'ok');
    },
  },
  {
    name: 'shapes',
    group: 'drawing',
    usage: 'shapes <on|off>',
    summary: 'Shape assist: wobbly circles and boxes come out neat',
    complete: (i) => (i === 0 ? ['on', 'off'] : []),
    run(ctx) {
      const w = ctx.argv[0]?.toLowerCase();
      if (w !== 'on' && w !== 'off') return void ctx.print(`shapes is ${ctx.env.draw().shapes ? 'on' : 'off'}`);
      ctx.env.setDraw({ shapes: w === 'on' });
      ctx.print(`✓ Shape assist ${w}.`, 'ok');
    },
  },
];
