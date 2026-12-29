import { describe, expect, it } from 'vitest';
import { EMPTY_SHEET, readSheet, runSheet, sheetFromProcedure, sheetKey, splitValue, type FormulaSheet } from './sheet';
import { LIBRARY, sheetFromDef, libraryDef } from './library';
import { canonicalName } from './parse';

const sheet = (patch: Partial<FormulaSheet>): FormulaSheet => ({ ...EMPTY_SHEET, ...patch });
const answer = (s: FormulaSheet, name: string) => runSheet(s).result?.values[name]?.text;

describe('reading a sheet', () => {
  it('lists the letters in the order the formulas use them', () => {
    expect(readSheet(sheet({ lines: 'v = sqrt(v_0^2 + 2ad)' })).variables).toEqual(['v', 'v_0', 'a', 'd']);
  });

  it('uses table values with their units, and the table’s unit for an answer', () => {
    const s = sheet({ lines: 'v = sqrt(v_0^2 + 2ad)', values: { v_0: { value: '5', unit: 'm/s' }, a: { value: '2', unit: 'm/s^2' }, d: { value: '10', unit: 'm' }, v: { value: '', unit: 'km/h' } }, find: ['v'] });
    expect(answer(s, 'v')).toBe('29.0 km/h');
  });

  it('lets lines give values too, and those win over the table', () => {
    const s = sheet({ lines: 'v_0 = 5 m/s\nv = v_0 + a t', values: { v_0: { value: '99', unit: 'm/s' }, a: { value: '2', unit: 'm/s^2' }, t: { value: '3', unit: 's' } } });
    const r = readSheet(s);
    expect(r.givenInLines).toEqual(['v_0']);
    expect(r.fromTable).toEqual(['a', 't']);
    expect(answer(s, 'v')).toBe('11 m/s');
  });

  it('pins a bad formula to its line, and a bad value to its row', () => {
    const bad = runSheet(sheet({ lines: 'a = 2\n\nv = (a +', values: {} }));
    expect(bad.problems[0]).toMatchObject({ line: 2, kind: 'syntax' });
    const unit = runSheet(sheet({ lines: 'v = d / t', values: { d: { value: '10', unit: 'furlongs' }, t: { value: '2', unit: 's' } } }));
    expect(unit.problems[0]).toMatchObject({ variable: 'd', kind: 'units' });
    const twoOnOne = runSheet(sheet({ lines: 'x = 1; y = (2', values: {} }));
    expect(twoOnOne.problems[0].line).toBe(0);
  });

  it('notices changes, and only changes', () => {
    const a = sheet({ lines: 'v = a t ', find: ['v', 'a'] });
    expect(sheetKey(a)).toBe(sheetKey({ ...a, lines: 'v = a t', find: ['a', 'v'] }));
    expect(sheetKey(a)).not.toBe(sheetKey({ ...a, sigFigs: 4 }));
  });

  it('never throws, even on lines it can’t read', () => {
    const long = Array.from({ length: 80 }, (_, i) => `x_${i} = ${i}`).join('\n');
    expect(runSheet(sheet({ lines: long })).problems[0].kind).toBe('limit');
    expect(runSheet(sheet({ lines: '' })).problems.length).toBe(1);
  });
});

describe('a procedure from the AI as a sheet', () => {
  it('splits values from units and keeps what to find', () => {
    expect(splitValue('3 × 10^8 m/s')).toEqual({ value: '3×10^8', unit: 'm/s' });
    expect(splitValue('-9.8 m/s^2')).toEqual({ value: '-9.8', unit: 'm/s^2' });
    const s = sheetFromProcedure({ given: [{ name: 'v0', value: '5 m/s' }], equations: ['v = v_0 + a t'], find: ['v'], units: { v: 'km/h' }, constraints: ['t >= 0'], options: { sigFigs: 4 } });
    expect(s.lines).toBe('v = v_0 + a t\nt >= 0');
    expect(s.values).toEqual({ v_0: { value: '5', unit: 'm/s' }, v: { value: '', unit: 'km/h' } });
    expect(s.find).toEqual(['v']);
    expect(s.sigFigs).toBe(4);
  });
});

describe('the built-in library', () => {
  it('names every letter its formulas use, and nothing else', () => {
    for (const def of LIBRARY) {
      const r = readSheet(sheetFromDef(def));
      expect(r.problem, def.id).toBeNull();
      expect(new Set(r.variables), def.id).toEqual(new Set(Object.keys(def.vars)));
      for (const k of Object.keys(def.vars)) expect(canonicalName(k), def.id).toBe(k);
    }
  });

  it('gets textbook answers (worked out by hand)', () => {
    const fill = (id: string, vals: Record<string, string>, find: string[]) => {
      const s = sheetFromDef(libraryDef(id)!);
      for (const [k, v] of Object.entries(vals)) s.values[k] = { ...s.values[k], value: v };
      return { ...s, find };
    };
    // Dropped from 20 m: t = √(2·20/9.8) = 2.020 s, v = 9.8 · 2.020 = 19.8 m/s.
    const fall = fill('fall-time', { h: '20' }, ['t', 'v']);
    expect(answer(fall, 't')).toBe('2.02 s');
    expect(answer(fall, 'v')).toBe('19.8 m/s');
    // 20 m/s at 30°: R = 400 · sin 60° / 9.8 = 35.35 m; H = 10² / 19.6 = 5.102 m; T = 2.041 s.
    const shot = fill('projectile-level', { v_0: '20', θ: '30' }, ['R', 'H', 'T']);
    expect(answer(shot, 'R')).toBe('35.3 m');
    expect(answer(shot, 'H')).toBe('5.10 m');
    expect(answer(shot, 'T')).toBe('2.04 s');
    // From 5 m/s, 2 m/s² over 10 m: v = √(25 + 40) = 8.06 m/s.
    expect(answer(fill('suvat-v-d', { v_0: '5', a: '2', d: '10' }, ['v']), 'v')).toBe('8.06 m/s');
    // Solving the other way: from rest to 8 m/s at 2 m/s² takes 16 m.
    expect(answer(fill('suvat-v-d', { v: '8', v_0: '0', a: '2' }, ['d']), 'd')).toBe('16 m');
    // 2 kg at 3 m/s: KE = 9 J. 9 J on 2 kg: v = 3 m/s.
    expect(answer(fill('kinetic-energy', { m: '2', v: '3' }, ['KE']), 'KE')).toBe('9 J');
    expect(answer(fill('kinetic-energy', { m: '2', KE: '9' }, ['v']), 'v')).toBe('3 m/s');
    // 12 V across 4 Ω: 3 A.
    expect(answer(fill('ohm', { V: '12', R: '4' }, ['I']), 'I')).toBe('3 A');
  });
});
