import { Cancelled, type Command, type CommandContext } from '../types';
import { pickWindows } from './desk';
import type { PyIO, PyJob } from '../../python/runtime';
import type { PyStatus } from '../../python/protocol';

/**
 * Python in the Terminal: py (or python) on its own is the >>> REPL, py -c runs a
 * line of code, py pad runs a scratchpad's code, and py <name> runs a saved
 * script. Output streams in as it's printed; input() asks on the same line,
 * like any terminal; Ctrl+C stops the program.
 */

/** Program output goes to the terminal; input() prompts stay on their line, with the answer after them. */
const termIO = (ctx: CommandContext): PyIO => ({
  stdout: (t) => ctx.write(t),
  stderr: (t) => ctx.write(t, 'stderr'),
  readLine: () => ctx.readLine({ prompt: ctx.takePartial() }),
});

/** Waits for a job, stopping it if the student presses Ctrl+C. */
async function finish(ctx: CommandContext, job: PyJob): Promise<PyStatus> {
  const stop = () => job.stop();
  ctx.signal.addEventListener('abort', stop, { once: true });
  try {
    return await job.done;
  } finally {
    ctx.signal.removeEventListener('abort', stop);
  }
}

function explain(ctx: CommandContext, status: PyStatus): number {
  if (status === 'busy') {
    ctx.print(`Python is busy in the ${ctx.env.python.busyWith() ?? 'other window'}. Stop that program first.`, 'warn');
    return 1;
  }
  if (status === 'failed') {
    ctx.print(`Python couldn't start: ${ctx.env.python.getState().error || 'unknown problem'}`, 'err');
    return 1;
  }
  if (status === 'stopped') {
    // Stopped at input(), Python is still loaded; stopped mid-computation, it had to start over.
    ctx.print(ctx.env.python.getState().phase === 'off' ? 'Python stopped. (Starting it again cleared its variables.)' : 'KeyboardInterrupt', 'dim');
    throw new Cancelled();
  }
  return status === 'ok' ? 0 : 1;
}

/** Says Python is starting (and shows it's loading, per config glitter) until it's ready. */
const startingNote = (ctx: CommandContext) => {
  const { phase: p, warm } = ctx.env.python.getState();
  if (p === 'off' || p === 'failed') ctx.print(warm ? 'Restarting Python…' : 'Starting Python… (the first time downloads about 10 MB)', 'dim');
  if (p === 'off' || p === 'failed' || p === 'loading') {
    const done = ctx.loading('STARTING PYTHON...');
    ctx.env.python.ensure().then(done, done);
  }
};

/** Runs a whole program; `prefilled` lines go to input() before it asks. */
async function runProgram(ctx: CommandContext, code: string, filename: string, prefilled: string[] = []): Promise<number> {
  if (!code.trim()) {
    ctx.print('There’s no code to run.', 'dim');
    return 1;
  }
  startingNote(ctx);
  const status = await finish(ctx, ctx.env.python.run(code, termIO(ctx), { owner: 'Terminal', filename, prefilled }));
  return explain(ctx, status);
}

/** `--input "Ada\n15"` at the start: answers for input(), split at \n (typed as two characters) or real line breaks. */
export function takeInput(rest: string): { lines: string[] | null; rest: string } {
  const m = /^\s*--input(?:=|\s+)("((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+))\s*/.exec(rest);
  if (!m) return { lines: null, rest };
  const raw = m[2] ?? m[3] ?? m[4] ?? '';
  const text = raw.replace(/\\"/g, '"');
  const lines = text.split(/\\n|\n/);
  if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  return { lines, rest: rest.slice(m[0].length) };
}

/** The >>> prompt, until exit(), quit() or Ctrl+D. */
async function repl(ctx: CommandContext): Promise<number> {
  startingNote(ctx);
  try {
    await ctx.env.python.ensure();
  } catch {
    return explain(ctx, 'failed');
  }
  const st = ctx.env.python.getState();
  ctx.print(`Python ${st.python} (Pyodide ${__PYODIDE_VERSION__}) in UJI. exit() or Ctrl+D to leave.`, 'dim');
  if (!st.jspi) ctx.print('(input() can’t wait for typing in this browser; it works in Chrome and Edge.)', 'dim');
  let more = false;
  for (;;) {
    const line = await ctx.readLine({ prompt: more ? '... ' : '>>> ' });
    if (line === null) break;
    if (!more && /^\s*(exit|quit)\s*$/.test(line)) {
      ctx.print('Use exit() or Ctrl+D to leave.', 'dim');
      continue;
    }
    const status = await finish(ctx, ctx.env.python.repl(line, termIO(ctx), { owner: 'Terminal' }));
    if (status === 'exit') break;
    if (status === 'busy' || status === 'failed' || status === 'stopped') return explain(ctx, status);
    more = status === 'more';
  }
  return 0;
}

/** The code in a scratchpad: one named, or the last one worked in, or the front-most with code. */
function padCode(ctx: CommandContext, ref: string | undefined): { code: string; name: string; stdin: string[] } | null {
  const env = ctx.env;
  let id: string | undefined;
  if (ref) {
    const ids = pickWindows(ctx, ref);
    if (!ids) return null;
    id = ids[0];
  } else {
    const pads = env.windows().filter((w) => w.type === 'scratchpad');
    const thisPad = pads.find((w) => w.id === env.thisId());
    id = (thisPad ?? [...pads].filter((w) => typeof w.data.code === 'string' && (w.data.code as string).trim()).sort((a, b) => b.z - a.z)[0])?.id;
  }
  const w = env.windows().find((x) => x.id === id);
  if (!w || w.type !== 'scratchpad') {
    ctx.print(ref ? 'That isn’t a scratchpad.' : 'No scratchpad has code in it. "pad code" opens one in Code mode.', 'err');
    return null;
  }
  // The pad's own Input box, as the scratchpad's Run would use it.
  const stdin = typeof w.data.stdin === 'string' ? w.data.stdin.replace(/\r/g, '').split('\n') : [];
  if (stdin[stdin.length - 1] === '') stdin.pop();
  return { code: typeof w.data.code === 'string' ? w.data.code : '', name: `${w.label || 'scratchpad'}.py`, stdin };
}

/** "unquote" a -c snippet given in quotes: py -c "print('hi')". */
const unquote = (s: string) => {
  const t = s.trim();
  return t.length >= 2 && (t[0] === '"' || t[0] === "'") && t[t.length - 1] === t[0] ? t.slice(1, -1) : t;
};

export const pythonCommands: Command[] = [
  {
    name: 'py',
    aliases: ['python', 'python3'],
    group: 'tools',
    usage: 'py [--input "a\\nb"] [-c code | pad | <script> | restart | --version]',
    summary: 'Python: a >>> prompt, or run code',
    details: [
      'py                 the >>> prompt (exit() or Ctrl+D to leave)',
      'py -c "print(2**100)"   run one line',
      'py pad             run the code in a scratchpad (Code mode)',
      'py hello           run a saved script named hello',
      'py restart         start Python over (clears every variable)',
      'py --input "Ada\\n15" hello   answers for input() typed in advance (\\n between them)',
      'Ctrl+C stops a program. Only Python’s standard library is here for now.',
    ],
    raw: 'line',
    complete: (i, _a, env) => (i === 0 ? ['-c', 'pad', 'restart', '--version', ...env.notes().filter((n) => n.code).map((n) => n.name)] : []),
    async run(ctx) {
      // Answers for input() typed in advance come first: py --input "Ada\n15" -c "…".
      const given = takeInput(ctx.rest);
      const rest = given.rest;
      const argv = given.lines ? rest.trim().split(/\s+/).filter(Boolean) : ctx.argv;
      const first = argv[0];
      if (!first) {
        if (given.lines) {
          ctx.print('--input goes with something to run: py --input "…" -c "code", py --input "…" pad, or a script.', 'err');
          return 1;
        }
        return repl(ctx);
      }
      const lines = given.lines ?? [];
      if (first === '-c') return runProgram(ctx, unquote(rest.replace(/^\s*-c\s*/, '')), '<string>', lines);
      if (first === '--version' || first === '-V') {
        const st = ctx.env.python.getState();
        return void ctx.print(`Pyodide ${__PYODIDE_VERSION__}${st.python ? `, Python ${st.python}` : ' (Python 3.13; starts on first use)'}`);
      }
      if (first === 'restart') {
        ctx.env.python.restart();
        return void ctx.print('✓ Python will start fresh next time.', 'ok');
      }
      if (first === 'pad') {
        const p = padCode(ctx, argv.slice(1).join(' ') || undefined);
        return p ? runProgram(ctx, p.code, p.name, given.lines ?? p.stdin) : 1;
      }
      const name = argv.join(' ').replace(/\.py$/i, '').toLowerCase();
      const note = ctx.env.notes().find((n) => n.code && n.name.toLowerCase().replace(/\.py$/i, '') === name);
      if (!note) {
        ctx.print(`No saved script called "${argv.join(' ')}". Save a scratchpad's code as a note to run it here.`, 'err');
        return 1;
      }
      return runProgram(ctx, note.code ?? '', `${note.name.replace(/\.py$/i, '')}.py`, lines);
    },
  },
  {
    name: 'run',
    group: 'tools',
    usage: 'run [scratchpad]',
    summary: 'Run a scratchpad’s Python code here',
    run(ctx) {
      const p = padCode(ctx, ctx.argv.join(' ') || undefined);
      return p ? runProgram(ctx, p.code, p.name, p.stdin) : 1;
    },
  },
];
