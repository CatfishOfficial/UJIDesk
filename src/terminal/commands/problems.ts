import { detectProblem, type ProblemType } from '../../math/detect';
import { similarProblem } from '../../math/similar';
import { ALL_TOPICS, TOPIC_LABEL, type ChallengeTopic, type Difficulty } from '../../math/challenge';
import { TOOLS } from '../../data/tools';
import { pickWindows } from './desk';
import type { Command, CommandContext } from '../types';

const PAUSED = 'That’s paused while a practice set is going. Calc, graph, scratch paper and Python still work.';
const DIFFICULTIES: Difficulty[] = ['gentle', 'regular', 'spicy'];
/** Other words students use for the three levels. */
const DIFFICULTY_WORDS: Record<string, Difficulty> = { easy: 'gentle', normal: 'regular', medium: 'regular', hard: 'spicy' };
/** Ways to ask for a set that keeps going. */
const UNLIMITED_WORDS = ['unlimited', 'endless', 'infinite', '∞'];
const difficultyOf =(w: string): Difficulty | undefined => (DIFFICULTIES.includes(w.toLowerCase() as Difficulty) ? (w.toLowerCase() as Difficulty) : DIFFICULTY_WORDS[w.toLowerCase()]);

/** A practice topic by its id or name: "quadratic", "quadratics", "pythag", "standard form". */
function topicFrom(words: string[]): ChallengeTopic | null {
  const q = words.join(' ').toLowerCase().replace(/[^a-z ]/g, '').trim();
  if (!q) return null;
  return (
    ALL_TOPICS.find((t) => t.toLowerCase() === q.replace(/ /g, '') || TOPIC_LABEL[t].toLowerCase() === q) ??
    ALL_TOPICS.find((t) => TOPIC_LABEL[t].toLowerCase().startsWith(q) || t.toLowerCase().startsWith(q.replace(/ /g, ''))) ??
    null
  );
}

function reopenRecent(ctx: CommandContext, n: number): number {
  const env = ctx.env;
  const r = env.recent()[n - 1];
  if (!r) {
    ctx.print(`There's no recent problem #${n}.`, 'err');
    return 1;
  }
  if (env.practiceLocked()) {
    ctx.print(PAUSED, 'warn');
    return 1;
  }
  if (env.windows().some((w) => w.id === r.windowId)) {
    env.restore(r.windowId);
    env.focus(r.windowId);
    env.pulse(r.windowId);
  } else if (env.closed().some((w) => w.id === r.windowId)) env.reopenClosed(r.windowId);
  else env.openWindow(r.type, { data: { inputs: r.input, solved: r.input } });
  ctx.print(`✓ Back to ${r.label}.`, 'ok');
  return 0;
}

export const problemCommands: Command[] = [
  {
    name: 'import',
    group: 'problems',
    summary: 'Bring in a problem from a photo (camera, a file, or paste)',
    details: ['Opens the photo reader in the backpack: take a picture, pick a file, paste one with Ctrl+V, or type the problem.', 'Paused while a practice set is going.'],
    practice: 'block',
    run(ctx) {
      ctx.env.openImport();
      ctx.print('✓ Opened the photo reader in the backpack. Take a picture, pick a file, or paste one.', 'ok');
    },
  },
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
  {
    name: 'recent',
    group: 'problems',
    usage: 'recent [n]',
    summary: 'Problems you solved lately; recent 2 goes back to one',
    run(ctx) {
      const n = ctx.argv[0];
      if (n) {
        if (!/^\d+$/.test(n)) { ctx.print('Usage: recent [n]', 'err'); return 1; }
        return reopenRecent(ctx, Number(n));
      }
      const list = ctx.env.recent();
      if (!list.length) return void ctx.print('Nothing solved yet. "solve <problem>" starts one.', 'dim');
      ctx.table(
        list.map((r, i) => [`#${i + 1}`, r.label, TOOLS[r.type]?.title ?? r.type]),
        { styles: ['dim', 'hl', 'dim'] },
      );
    },
  },
  {
    name: 'similar',
    group: 'problems',
    usage: 'similar [window]',
    summary: 'Another problem like the one in a solver, solved',
    practice: 'block',
    run(ctx) {
      const env = ctx.env;
      let id: string | undefined;
      if (ctx.argv.length) {
        const ids = pickWindows(ctx, ctx.argv.join(' '));
        if (!ids) return 1;
        id = ids[0];
      } else {
        const solvers = env.windows().filter((w) => env.isSolver(w.type));
        id = (solvers.find((w) => w.id === env.thisId()) ?? [...solvers].sort((a, b) => b.z - a.z)[0])?.id;
      }
      const w = env.windows().find((x) => x.id === id);
      if (!w || !env.isSolver(w.type)) {
        ctx.print(ctx.argv.length ? 'That isn’t a problem tool.' : 'No problem tool is open. "solve <problem>" opens one.', 'err');
        return 1;
      }
      const d = w.data as { inputs?: Record<string, string>; solved?: Record<string, string> };
      const next = similarProblem(w.type as ProblemType, d.solved ?? d.inputs ?? {});
      if (!next) {
        ctx.print(`${w.title} can't make another one like that.`, 'err');
        return 1;
      }
      env.updateData(w.id, { inputs: next, autoSolve: true });
      env.restore(w.id);
      env.focus(w.id);
      ctx.print(`✓ A new one in ${w.title}.`, 'ok');
    },
  },
  {
    name: 'practice',
    group: 'problems',
    usage: `practice [topic] [${DIFFICULTIES.join('|')}] [5|10|unlimited]`,
    summary: 'Set up a practice set: practice quadratics spicy 10',
    details: [`Topics: ${ALL_TOPICS.map((t) => TOPIC_LABEL[t].toLowerCase()).join(', ')}`, 'An unlimited set keeps going until you press End set.', 'A set that’s already going is brought forward, not changed.'],
    complete: (i) => (i === 0 ? ALL_TOPICS : i === 1 ? DIFFICULTIES : i === 2 ? ['5', '10', 'unlimited'] : []),
    run(ctx) {
      const env = ctx.env;
      const words = [...ctx.argv];
      const patch: Record<string, unknown> = { phase: 'setup' };
      const di = words.findIndex((w) => difficultyOf(w));
      if (di >= 0) patch.difficulty = difficultyOf(words.splice(di, 1)[0]);
      const ui = words.findIndex((w) => UNLIMITED_WORDS.includes(w.toLowerCase()));
      if (ui >= 0) {
        words.splice(ui, 1);
        patch.count = 'unlimited';
      }
      const ci = words.findIndex((w) => /^\d+$/.test(w));
      if (ci >= 0) {
        const count = Number(words.splice(ci, 1)[0]);
        if (count !== 5 && count !== 10) { ctx.print('A set is 5 or 10 problems, or unlimited.', 'err'); return 1; }
        patch.count = count;
      }
      if (words.length) {
        const t = topicFrom(words);
        if (!t) {
          ctx.print(`No practice topic "${words.join(' ')}". Topics: ${ALL_TOPICS.map((x) => TOPIC_LABEL[x].toLowerCase()).join(', ')}`, 'err');
          return 1;
        }
        patch.mix = t;
      }
      const open = env.windows().find((w) => w.type === 'challenge');
      if (open && open.data.phase === 'playing') {
        env.restore(open.id);
        env.focus(open.id);
        return void ctx.print('A set is already going: brought it forward.', 'dim');
      }
      if (open) {
        env.updateData(open.id, patch);
        env.restore(open.id);
        env.focus(open.id);
      } else env.openWindow('challenge', { data: patch });
      const t = (patch.mix as ChallengeTopic | undefined) ?? (open?.data.mix as ChallengeTopic | undefined);
      ctx.print(`✓ Practice${t ? `: ${TOPIC_LABEL[t] ?? t}` : ''}. Press Start when you're ready.`, 'ok');
    },
  },
];
