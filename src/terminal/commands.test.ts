import { describe, expect, it } from 'vitest';
import { OPENABLES, rig, win } from './fakeEnv';
import { resolveTool, resolveWindows } from './address';
import { deskCommands } from './commands/desk';
import { toolCommands } from './commands/tools';
import { problemCommands } from './commands/problems';
import { funCommands } from './commands/fun';

const ALL = [...deskCommands, ...toolCommands, ...problemCommands, ...funCommands];
const desk = (over = {}) => rig(over, ALL);

describe('naming tools and windows', () => {
  it('finds tools by short name, exact name, or a unique start', () => {
    expect(resolveTool('calc', OPENABLES)).toMatchObject({ ok: true, tool: { type: 'calculator' } });
    expect(resolveTool('scientific', OPENABLES)).toMatchObject({ ok: true, tool: { data: { model: 'scientific' } } });
    expect(resolveTool('quadratic formula', OPENABLES)).toMatchObject({ ok: true, tool: { type: 'quadratic' } });
    expect(resolveTool('seq', OPENABLES)).toMatchObject({ ok: true, tool: { type: 'sequences' } });
    expect(resolveTool('banana', OPENABLES).ok).toBe(false);
  });

  it('finds windows by number, kind, this / last / top / all', () => {
    const wins = [win('a', 'graph', { z: 3 }), win('term', 'terminal', { z: 9 }), win('b', 'graph', { z: 5, label: 'Graph two' }), win('c', 'timer', { z: 1 })];
    const ctx = { selfId: 'term', thisId: 'c', openables: OPENABLES };
    expect(resolveWindows('#1', wins, ctx)).toEqual({ ok: true, ids: ['a'] });
    expect(resolveWindows('3', wins, ctx)).toEqual({ ok: true, ids: ['b'] });
    expect(resolveWindows('graph', wins, ctx)).toEqual({ ok: true, ids: ['b'] }); // the front-most graph
    expect(resolveWindows('this', wins, ctx)).toEqual({ ok: true, ids: ['c'] });
    expect(resolveWindows('last', wins, ctx)).toEqual({ ok: true, ids: ['c'] });
    expect(resolveWindows('top', wins, ctx)).toEqual({ ok: true, ids: ['b'] });
    expect(resolveWindows('all', wins, { ...ctx, allowAll: true })).toEqual({ ok: true, ids: ['a', 'b', 'c'] }); // never the terminal itself
    expect(resolveWindows('all', wins, ctx).ok).toBe(false);
    expect(resolveWindows('#9', wins, ctx).ok).toBe(false);
    expect(resolveWindows('calc', wins, ctx)).toMatchObject({ ok: false, error: expect.stringMatching(/No Calculator is open/) });
  });
});

describe('typing without a command', () => {
  it('a tool’s name opens it, a problem gets solved, and a typo is still a typo', async () => {
    const { eng, desk: d, out } = desk();
    expect(await eng.run('moles')).toBe(0);
    expect(d.calls).toContainEqual(expect.arrayContaining(['openWindow', 'moles']));
    expect(await eng.run('x^2 - 5x + 6 = 0')).toBe(0);
    expect(d.calls).toContainEqual(['launchProblem', 'quadratic', { eq: 'x^2 - 5x + 6 = 0' }]);
    expect(await eng.run('moels')).toBe(127);
    expect(await eng.run('constructor')).toBe(127);
    expect(out()).toContain('Unknown command: "constructor"');
  });
});

describe('desk commands', () => {
  it('open finds the tool and opens it, with a model when asked', async () => {
    const { eng, desk: d } = desk();
    await eng.run('open graph');
    await eng.run('open scientific --bg');
    expect(d.calls).toContainEqual(['openWindow', 'graph', { data: undefined, focus: true }]);
    expect(d.calls).toContainEqual(['openWindow', 'calculator', { data: { model: 'scientific' }, focus: false }]);
  });

  it('solvers pause during practice, the way the bag pauses them', async () => {
    const { eng, desk: d, out } = desk();
    d.locked = true;
    expect(await eng.run('open quadratic')).toBe(1);
    expect(await eng.run('solve x^2 - 5x + 6 = 0')).toBe(1);
    expect(out()).toContain('paused while a practice set is going');
    // Calculators, graphs and pads are still fine.
    expect(await eng.run('open graph')).toBe(0);
    expect(await eng.run('calc 2+2')).toBe(0);
    expect(d.calls.filter((c) => c[0] === 'launchProblem')).toHaveLength(0);
  });

  it('solve opens the right tool with the problem in it', async () => {
    const { eng, desk: d, out } = desk();
    await eng.run('solve x^2 - 5x + 6 = 0');
    expect(d.calls).toContainEqual(['launchProblem', 'quadratic', { eq: 'x^2 - 5x + 6 = 0' }]);
    expect(out()).toContain('Solving it in Quadratic formula');
    expect(await eng.run('solve the meaning of life')).toBe(1);
  });

  it('close all leaves the terminal alone; close alone nudges toward exit', async () => {
    const { eng, desk: d, out } = desk();
    d.wins = [win('a', 'graph'), win('term', 'terminal'), win('b', 'timer')];
    await eng.run('close all');
    expect(d.calls.filter((c) => c[0] === 'closeWindow').map((c) => c[1])).toEqual(['a', 'b']);
    await eng.run('close');
    expect(out()).toContain('its exit');
  });

  it('undo goes to the window or desk named, never the terminal’s own focus', async () => {
    const { eng, desk: d } = desk();
    d.wins = [win('a', 'graph')];
    await eng.run('undo graph');
    await eng.run('redo desk');
    expect(d.calls).toContainEqual(['undo', 'undo', 'a']);
    expect(d.calls).toContainEqual(['undo', 'redo', null]);
  });

  it('settings commands change the desk’s settings', async () => {
    const { eng, desk: d } = desk();
    await eng.run('theme dark');
    await eng.run('grid off');
    expect(d.settings()).toMatchObject({ theme: 'dark', grid: false });
    expect(await eng.run('theme purple')).toBe(1);
  });
});

describe('tool commands', () => {
  it('calc answers like the calculator, exact when it can', async () => {
    const { eng, out } = desk();
    await eng.run('calc 1/3 + 1/6');
    expect(out()).toContain('= 0.5   (exactly 1/2)');
    await eng.run('calc sin(30)');
    expect(out()).toMatch(/= 0\.5   \(exactly 1\/2\)\s*$/m);
    await eng.run('calc ln(2)');
    expect(out()).toMatch(/= 0\.69314718056\s*$/m);
    expect(await eng.run('calc 2 +')).toBe(1);
  });

  it('graph keeps the bars in |x|', async () => {
    const { eng, desk: d } = desk();
    await eng.run('graph y = |x| - 2');
    expect(d.calls).toContainEqual(['sendToGraph', 'y = |x| - 2']);
  });

  it('timer starts a countdown the timer window understands', async () => {
    const { eng, desk: d } = desk();
    await eng.run('timer 5m');
    expect(d.calls).toContainEqual(['openWindow', 'timer', { data: { mode: 'countdown', duration: 300, remaining: 300, endAt: 1_000_000 + 300_000, startedAt: null, elapsed: 0, rang: false }, focus: false }]);
    expect(await eng.run('timer soon')).toBe(1);
  });

  it('timer pause / go work on the open timer', async () => {
    const { eng, desk: d } = desk();
    d.wins = [win('t', 'timer', { data: { mode: 'countdown', duration: 300, endAt: 1_000_000 + 60_000, remaining: 300 } })];
    await eng.run('timer pause');
    expect(d.calls).toContainEqual(['updateData', 't', { endAt: null, remaining: 60 }]);
  });

  it('sticky takes text and a colour', async () => {
    const { eng, desk: d } = desk();
    await eng.run('sticky "buy milk; then study" --rose');
    expect(d.calls).toContainEqual(['openWindow', 'sticky', { data: { text: 'buy milk; then study', color: 'rose' }, focus: false }]);
  });

  it('element looks things up, and keeps configurations for outside practice', async () => {
    const { eng, desk: d, out } = desk();
    await eng.run('element Fe');
    expect(out()).toMatch(/Fe\s+iron/i);
    expect(out()).toContain('26');
    await eng.run('element 8 config');
    expect(out()).toContain('2p⁴');
    d.locked = true;
    await eng.run('element 8 config');
    expect(out()).toContain('paused while a practice set is going');
  });

  it('the jokes still work', async () => {
    const { eng, out, desk: d } = desk();
    await eng.run('desmos');
    await eng.run('sudo');
    await eng.run('cowsay moo');
    expect(out()).toContain('nuh uh');
    expect(out()).toContain('superuser did');
    expect(out()).toContain('< moo >');
    await eng.run('settings');
    expect(out()).not.toContain('awwww');
    expect(d.calls).toContainEqual(['openSettings']);
  });
});
