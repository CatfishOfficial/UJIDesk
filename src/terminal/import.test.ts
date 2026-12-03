import { describe, expect, it } from 'vitest';
import { rig } from './fakeEnv';
import { problemCommands } from './commands/problems';

describe('import', () => {
  it('opens the photo reader, and nothing else', async () => {
    const { eng, desk, out } = rig({}, problemCommands);
    expect(await eng.run('import')).not.toBe(1);
    expect(desk.calls).toEqual([['openImport']]);
    expect(out()).toContain('Opened the photo reader');
  });

  it('pauses during a practice set, like solve', async () => {
    const { eng, desk, out } = rig({ locked: true }, problemCommands);
    await eng.run('import');
    expect(desk.calls.some((c) => c[0] === 'openImport')).toBe(false);
    expect(out()).toMatch(/paused/i);
  });
});
