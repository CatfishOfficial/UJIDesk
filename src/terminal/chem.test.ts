import { describe, expect, it } from 'vitest';
import { rig } from './fakeEnv';
import { chemCommands } from './commands/chem';

describe('bond and molar', () => {
  it('bond explains a covalent molecule and opens the Bonding window', async () => {
    const { eng, desk, out } = rig({}, chemCommands);
    expect(await eng.run('bond H2O')).toBe(0);
    expect(out()).toContain('H₂O');
    expect(out()).toContain('Water');
    expect(out()).toMatch(/shape\s+bent/);
    expect(out()).toMatch(/polarity\s+polar/);
    expect(desk.calls).toContainEqual(['openWindow', 'bonding', { data: { input: 'H2O' } }]);
  });

  it('bond explains an ionic compound', async () => {
    const { eng, out } = rig({}, chemCommands);
    expect(await eng.run('bond MgCl2')).toBe(0);
    expect(out()).toContain('Magnesium chloride');
    expect(out()).toContain('gives away 2 electrons');
  });

  it('bond on elements suggests compounds and shows the likeliest', async () => {
    const { eng, out } = rig({}, chemCommands);
    expect(await eng.run('bond C, H')).toBe(0);
    expect(out()).toContain('Compounds of C, H: CH₄');
    expect(out()).toContain('Methane');
  });

  it('bond says what’s wrong', async () => {
    const { eng, out } = rig({}, chemCommands);
    expect(await eng.run('bond')).toBe(1);
    expect(await eng.run('bond co2')).toBe(1);
    expect(out()).toContain('capital letter');
  });

  it('molar adds up the masses', async () => {
    const { eng, out } = rig({}, chemCommands);
    expect(await eng.run('molar Ca(OH)2')).toBe(0);
    expect(out()).toContain('74.09 g/mol');
    expect(out()).toMatch(/Ca\s+1 × 40\.078/);
  });

  it('both pause during a practice set', async () => {
    const { eng } = rig({ locked: true }, chemCommands);
    expect(await eng.run('bond H2O')).toBe(1);
    expect(await eng.run('molar H2O')).toBe(1);
  });
});
