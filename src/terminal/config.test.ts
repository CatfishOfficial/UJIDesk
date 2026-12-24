import { describe, expect, it } from 'vitest';
import { rig } from './fakeEnv';
import { deskCommands } from './commands/desk';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('config covers the desk’s settings too', () => {
  it('lists the terminal’s settings and the desk’s', async () => {
    const { eng, out } = rig();
    await eng.run('config');
    expect(out()).toContain('Terminal:');
    expect(out()).toContain('Desk (the same as Settings):');
    expect(out()).toMatch(/theme\s+\S+\s+\(light \| dark \| dynamic\)/);
    expect(out()).toMatch(/snapSize\s+\d+/);
  });

  it('sets a desk setting, and reads it back', async () => {
    const { eng, desk, out } = rig();
    expect(await eng.run('config theme dark')).toBe(0);
    expect(desk.calls).toContainEqual(['setSettings', { theme: 'dark' }]);
    await eng.run('config theme');
    expect(out()).toMatch(/theme = dark/);
    expect(await eng.run('config scale big')).toBe(0);
    expect(desk.settings().uiScale).toBe(1.25);
    expect(await eng.run('config snapgrid on')).toBe(0);
    expect(desk.settings().arrange.grid).toBe(true);
  });

  it('refuses a value that won’t do', async () => {
    const { eng, desk, out } = rig();
    expect(await eng.run('config theme purple')).toBe(1);
    expect(await eng.run('config scale 300%')).toBe(1);
    expect(await eng.run('config snapSize 20')).toBe(1);
    expect(out()).toContain('theme is light, dark or dynamic.');
    expect(desk.calls.some((c) => c[0] === 'setSettings')).toBe(false);
  });

  it('picks the main font, and reads it back', async () => {
    const { eng, desk, out } = rig();
    await eng.run('config font');
    expect(out()).toMatch(/font = dreamdrunk/);
    expect(await eng.run('config font Officebent')).toBe(0);
    expect(desk.settings().font).toBe('officebent');
    expect(await eng.run('config font comic-sans')).toBe(1);
    expect(out()).toContain('font is dreamdrunk, officebent, starfcked, display or classic.');
  });

  it('the terminal’s own keys still work as before', async () => {
    const { eng } = rig();
    expect(await eng.run('config color amber')).toBe(0);
    expect(eng.config('color')).toBe('amber');
  });

  it('purge config resets only the terminal’s settings', async () => {
    const { eng, desk, out } = rig();
    await eng.run('config theme dark');
    await eng.run('config color amber');
    const p = eng.run('purge config');
    await tick();
    eng.submit('yes');
    expect(await p).toBe(0);
    expect(eng.config('color')).toBe('uji');
    expect(desk.settings().theme).toBe('dark');
    expect(out()).toContain('The desk’s, like theme and scale, stay as they are.');
  });

  it('the old commands check values the same way', async () => {
    const { eng, desk } = rig({}, deskCommands);
    expect(await eng.run('theme dark')).toBe(0);
    expect(desk.settings().theme).toBe('dark');
    expect(await eng.run('theme purple')).toBe(1);
    expect(await eng.run('scale small')).toBe(0);
    expect(desk.settings().uiScale).toBe(0.85);
  });
});
