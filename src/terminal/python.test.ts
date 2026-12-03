import { describe, expect, it } from 'vitest';
import { rig, win } from './fakeEnv';
import { pythonCommands, takeInput } from './commands/python';
import { fakePython } from '../python/fakeWorker';
import type { Command } from './types';

const tick = () => new Promise((r) => setTimeout(r, 0));
async function until(cond: () => boolean) {
  for (let i = 0; i < 200 && !cond(); i++) await tick();
  expect(cond()).toBe(true);
}

const py = (over = {}) => {
  const p = fakePython();
  return { ...rig({ python: p.runtime, ...over }, pythonCommands), workers: p.workers, runtime: p.runtime };
};

describe('streamed output', () => {
  it('write() builds lines as text arrives, and takePartial() hands back an unfinished one', async () => {
    const writer: Command = {
      name: 'w',
      group: 'shell',
      summary: 't',
      run(ctx) {
        ctx.write('ab');
        ctx.write('c\nde');
        ctx.write('f\n');
        ctx.write('prompt: ');
        ctx.print(`[${ctx.takePartial()}]`);
        ctx.print(`[${ctx.takePartial()}]`);
      },
    };
    const { eng, out } = rig({}, [writer]);
    await eng.run('w');
    expect(out()).toContain('abc\ndef\n[prompt: ]\n[]');
  });
});

describe('py', () => {
  it('runs one line with -c', async () => {
    const { eng, out } = py();
    expect(await eng.run('py -c "print hello there; still python"')).toBe(0);
    expect(out()).toContain('hello there; still python');
    expect(out()).toContain('Starting Python');
    expect(await eng.run('py -c fail')).toBe(1);
    expect(out()).toContain('ValueError: nope');
    expect(out().match(/Starting Python/g)).toHaveLength(1);
  });

  it('asks input() on the prompt’s own line', async () => {
    const { eng, out } = py();
    const done = eng.run('py -c "input Your name? "');
    await until(() => eng.getSnapshot().state.awaiting !== null);
    expect(eng.getSnapshot().state.awaiting).toMatchObject({ prompt: 'Your name? ' });
    eng.submit('Ada');
    expect(await done).toBe(0);
    expect(out()).toContain('Your name? Ada\ngot Ada');
  });

  it('the >>> prompt keeps going until exit(), with ... for more', async () => {
    const { eng, out } = py();
    const done = eng.run('python');
    const prompt = () => eng.getSnapshot().state.awaiting?.prompt;
    await until(() => prompt() === '>>> ');
    expect(out()).toContain('Python 3.13.2 (Pyodide 0.29.4)');
    eng.submit('for i in range(2):');
    await until(() => prompt() === '... ');
    eng.submit('print 0');
    await until(() => prompt() === '>>> ');
    eng.submit('exit');
    await until(() => out().includes('Use exit() or Ctrl+D'));
    eng.submit('exit()');
    expect(await done).toBe(0);
    expect(out()).toContain('>>> for i in range(2):\n... print 0\n0');
  });

  it('Ctrl+D leaves the >>> prompt; Ctrl+C stops a program and says variables are gone', async () => {
    const { eng, out, workers } = py();
    const a = eng.run('py');
    await until(() => eng.getSnapshot().state.awaiting !== null);
    eng.eof();
    expect(await a).toBe(0);

    const b = eng.run('py -c hang');
    await until(() => workers[0]?.sent.some((m) => m.type === 'run'));
    eng.interrupt();
    expect(await b).toBe(130);
    expect(workers[0].terminated).toBe(true);
    expect(out()).toContain('Python stopped');
  });

  it('waits for nobody: a busy Python says who has it', async () => {
    const { eng, out, runtime } = py();
    const job = runtime.run('hang', { stdout() {}, stderr() {}, readLine: async () => null }, { owner: 'Scratchpad' });
    expect(await eng.run('py -c "print x"')).toBe(1);
    expect(out()).toContain('Python is busy in the Scratchpad');
    job.stop();
  });

  it('runs a scratchpad’s code, and saved scripts by name', async () => {
    const pad = win('p1', 'scratchpad', { label: 'Primes', data: { code: 'print from the pad' } });
    const { eng, out } = py({
      wins: [pad],
      notes: () => [{ id: 'n1', name: 'Hello', text: '', code: 'print hi from a note' }],
    });
    expect(await eng.run('py pad')).toBe(0);
    expect(out()).toContain('from the pad');
    expect(await eng.run('run')).toBe(0);
    expect(await eng.run('py hello.py')).toBe(0);
    expect(out()).toContain('hi from a note');
    expect(await eng.run('py nope')).toBe(1);
    expect(out()).toContain('No saved script called "nope"');
  });

  it('knows its version, and restarts', async () => {
    const { eng, out, workers } = py();
    await eng.run('py --version');
    expect(out()).toContain('Pyodide 0.29.4');
    await eng.run('py -c "print 1"');
    await eng.run('py restart');
    expect(workers[0].terminated).toBe(true);
    expect(out()).toContain('Python will start fresh');
  });
});

describe('answers typed in advance', () => {
  it('reads --input in its spellings', () => {
    expect(takeInput('--input "Ada\\n15" -c "x"')).toEqual({ lines: ['Ada', '15'], rest: '-c "x"' });
    expect(takeInput("--input 'one' pad")).toEqual({ lines: ['one'], rest: 'pad' });
    expect(takeInput('--input=7 hello')).toEqual({ lines: ['7'], rest: 'hello' });
    expect(takeInput('-c "print(1)"')).toEqual({ lines: null, rest: '-c "print(1)"' });
  });

  it('sends the lines along with the program', async () => {
    const { eng, workers } = py();
    await eng.run('py --input "Ada\\n15" -c "print hi"');
    const run = workers[0].sent.find((m) => m.type === 'run');
    expect(run).toMatchObject({ code: 'print hi', prefilled: ['Ada', '15'] });
  });

  it("uses a scratchpad's Input box for py pad, unless --input says otherwise", async () => {
    const pad = win('p', 'scratchpad', { label: 'Pad', data: { code: 'print a', stdin: 'x\ny\n' } });
    const { eng, workers } = py({ wins: [pad], windows: () => [pad], thisId: () => 'p' });
    await eng.run('py pad');
    await eng.run('py --input "z" pad');
    const runs = workers[0].sent.filter((m) => m.type === 'run');
    expect(runs.map((r) => (r as { prefilled: string[] }).prefilled)).toEqual([['x', 'y'], ['z']]);
  });

  it('says --input needs something to run', async () => {
    const { eng, out } = py();
    expect(await eng.run('py --input "a"')).toBe(1);
    expect(out()).toContain('--input goes with something to run');
  });
});
