import { describe, expect, it } from 'vitest';
import { fakePython } from './fakeWorker';
import { OUTPUT_CAP, type PyIO } from './runtime';
import { pyodideIndexURL } from './protocol';

const tick = () => new Promise((r) => setTimeout(r, 0));

function io(answers: (string | null)[] = []) {
  const log = { out: '', err: '', asked: 0 };
  const sink: PyIO = {
    stdout: (t) => void (log.out += t),
    stderr: (t) => void (log.err += t),
    readLine: async () => {
      log.asked++;
      return answers.shift() ?? null;
    },
  };
  return { log, sink };
}

describe('the Python runtime', () => {
  it('starts once, runs programs, and streams their output', async () => {
    const { runtime, workers } = fakePython();
    const a = io();
    expect(await runtime.run('print hi\nerr oops', a.sink, { owner: 'Terminal' }).done).toBe('ok');
    expect(a.log).toMatchObject({ out: 'hi\n', err: 'oops\n' });
    expect(await runtime.run('print again', io().sink, { owner: 'Terminal' }).done).toBe('ok');
    expect(workers).toHaveLength(1);
    expect(workers[0].sent[0]).toEqual({ type: 'init', indexURL: 'http://test/pyodide/0.29.4/' });
    expect(runtime.getState()).toMatchObject({ phase: 'ready', owner: null, python: '3.13.2', jspi: true });
  });

  it('answers input() from the owner', async () => {
    const { runtime } = fakePython();
    const a = io(['Ada']);
    expect(await runtime.run('input name? \nprint done', a.sink, { owner: 'Terminal' }).done).toBe('ok');
    expect(a.log.out).toBe('name? got Ada\ndone\n');
    const b = io([null]);
    expect(await runtime.run('input x', b.sink, { owner: 'Terminal' }).done).toBe('error');
    expect(b.log.err).toContain('EOFError');
  });

  it('runs one program at a time, and says who has it', async () => {
    const { runtime } = fakePython();
    const job = runtime.run('hang', io().sink, { owner: 'Scratchpad' });
    await tick();
    expect(runtime.busyWith()).toBe('Scratchpad');
    expect(await runtime.run('print x', io().sink, { owner: 'Terminal' }).done).toBe('busy');
    job.stop();
    expect(await job.done).toBe('stopped');
    expect(runtime.busyWith()).toBeNull();
  });

  it('stopping ends the worker, and the next run starts a fresh one', async () => {
    const { runtime, workers } = fakePython();
    const job = runtime.run('hang', io().sink, { owner: 'Terminal' });
    await tick();
    job.stop();
    await job.done;
    expect(workers[0].terminated).toBe(true);
    expect(runtime.getState().phase).toBe('off');
    expect(await runtime.run('print back', io().sink, { owner: 'Terminal' }).done).toBe('ok');
    expect(workers).toHaveLength(2);
  });

  it('a REPL line can ask for more, or exit', async () => {
    const { runtime } = fakePython();
    expect(await runtime.repl('for i in range(3):', io().sink, { owner: 'Terminal' }).done).toBe('more');
    expect(await runtime.repl('exit()', io().sink, { owner: 'Terminal' }).done).toBe('exit');
  });

  it('a failed start is reported, and can be tried again', async () => {
    const { runtime, workers } = fakePython({ failInit: 'no wasm' });
    expect(await runtime.run('print x', io().sink, { owner: 'Terminal' }).done).toBe('failed');
    expect(runtime.getState()).toMatchObject({ phase: 'failed', error: 'no wasm' });
    await runtime.run('print x', io().sink, { owner: 'Terminal' }).done;
    expect(workers).toHaveLength(2);
  });

  it('cuts off a flood of output', async () => {
    const { runtime } = fakePython();
    const big = 'x'.repeat(OUTPUT_CAP / 4);
    const a = io();
    await runtime.run(Array(6).fill(`print ${big}`).join('\n'), a.sink, { owner: 'Terminal' }).done;
    expect(a.log.out.length).toBeLessThanOrEqual(OUTPUT_CAP);
    expect(a.log.err).toContain('output cut off');
  });

  it('finds its files on this site', () => {
    expect(pyodideIndexURL('https://uji.example', '0.29.4')).toBe('https://uji.example/pyodide/0.29.4/');
  });
});
