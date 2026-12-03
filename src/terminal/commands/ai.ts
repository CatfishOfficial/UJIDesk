import { Cancelled, type Command } from '../types';
import { ASK_MAX_CHARS, ASK_MODEL } from '../../data/ai';

/** ai <question>: asks a small GPT (always gpt-5-nano) and streams its answer. */
export const aiCommands: Command[] = [
  {
    name: 'ai',
    aliases: ['ask'],
    group: 'tools',
    usage: 'ai <question>',
    summary: 'Ask the AI anything',
    details: [`ai why is the sky blue?`, `Answers come from ${ASK_MODEL}, a small, quick model: check anything important.`, 'Ctrl+C stops an answer. Paused during practice sets.'],
    raw: 'line',
    practice: 'block',
    async run(ctx) {
      const prompt = ctx.rest.trim();
      if (!prompt) {
        ctx.print('Usage: ai <question>   (for example: ai what is a derivative?)', 'dim');
        return 1;
      }
      if (prompt.length > ASK_MAX_CHARS) {
        ctx.print(`That's too long: keep it under ${ASK_MAX_CHARS} characters.`, 'err');
        return 1;
      }
      ctx.write('…', 'dim');
      let started = false;
      // Until the first words arrive.
      const thinking = ctx.loading('THINKING...');
      try {
        const result = await ctx.env.ask(prompt, {
          signal: ctx.signal,
          onText: (t) => {
            if (!started) {
              started = true;
              thinking();
              ctx.takePartial();
              t = t.replace(/^\s+/, '');
            }
            ctx.write(t);
          },
        });
        if (!started) ctx.takePartial();
        else ctx.write('\n');
        if (!result.ok) {
          ctx.print(result.error, 'err');
          return 1;
        }
        if (result.cut) ctx.print('[answer cut off: ask for less, or ask it to continue]', 'dim');
        return 0;
      } catch (e) {
        if (ctx.signal.aborted) {
          if (started) ctx.write('\n');
          else ctx.takePartial();
          throw new Cancelled();
        }
        throw e;
      }
    },
  },
];
