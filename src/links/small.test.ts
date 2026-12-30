import { describe, expect, it } from 'vitest';
import { fmtTime, lapTimes } from '../components/tools/timer';
import { lengthMarks } from '../components/tools/ruler';
import { toolCommands } from '../terminal/commands/tools';
import { rig } from '../terminal/fakeEnv';
import { asText } from './things';
import { linkedNames, typedNames, type NamedOffer } from './linkedNames';
import { canLink } from './ports';
import { listsFromNotes, quantitiesFromNotes } from './quantities';

const offer = (symbol: string, value: number, unit?: string): NamedOffer => ({ key: symbol, label: symbol, symbol, value, unit, from: 'k', title: 'Kinematics' });

describe('small tools link where it makes sense', () => {
  it('trades numbers with solvers, not with each other', () => {
    for (const t of ['timer', 'ruler', 'terminal'] as const) expect(canLink(t, 'kinematics') && canLink('scratchpad', t)).toBe(true);
    expect(canLink('terminal', 'graph')).toBe(true);
    expect(canLink('timer', 'graph')).toBe(false);
    expect(canLink('timer', 'ruler')).toBe(false);
    expect(canLink('ruler', 'periodicTable')).toBe(false);
  });
});

describe('the Timer', () => {
  it('reads to the hundredth, and rounds up into the next second', () => {
    expect(fmtTime(2.344, true)).toBe('0:02.34');
    expect(fmtTime(59.999, true)).toBe('1:00.00');
    expect(fmtTime(3661)).toBe('1:01:01');
  });
  it('times each lap by itself', () => expect(lapTimes([1.2, 3.5, 4.51])).toEqual([1.2, 2.3, 1.01]));
});

describe('the Ruler', () => {
  it('marks lengths at true size, and says what is too long', () => {
    const { marks, long } = lengthMarks([offer('a', 50, 'mm'), offer('b', 2, 'in'), offer('L', 3, 'm'), offer('t', 4, 's'), offer('n', 5), offer('θ', 30, '°')], 'cm', 12);
    expect(marks.map((m) => [m.name, Number(m.at.toFixed(3))])).toEqual([['a', 5], ['b', 5.08]]);
    expect(long).toEqual(['L = 3 m']);
  });
});

describe('lists on a Scratchpad', () => {
  it('reads a line of numbers, with a name or without', () => {
    const lists = listsFromNotes('Lab 3\ntimes: 2.1 2.3 2.2\n12, 15, 18\nx = 4');
    expect(lists.map((l) => [l.label, asText(l, 'list')[0]?.text])).toEqual([['times', '2.1, 2.3, 2.2'], ['List 2', '12, 15, 18']]);
  });
  it('leaves other writing alone', () => {
    expect(listsFromNotes('call 555 1234 9876\n2 4 6\nr = 5 cm\n1, 2\n3 + 4, 5, 6')).toEqual([]);
    expect(quantitiesFromNotes('x = 1, 2, 3')).toEqual([]);
    expect(quantitiesFromNotes('a = 5, b = 12, c = 13').map((q) => q.value)).toEqual([5, 12, 13]);
  });
});

describe('linked numbers in the Terminal', () => {
  const linked = [offer('v₀', 12, 'm/s'), offer('t', 2.5, 's'), offer('vₓ', 3, 'm/s')];
  it('reads names the way a keyboard types them', () => {
    const names = linkedNames(linked);
    expect(typedNames('v0*t + v_0 + vx + v01', names)).toBe('v₀*t + v₀ + vₓ + v01');
  });
  it('works them out in calc, says which it used, and shares the answer', async () => {
    const h = rig({ linked: () => linked }, toolCommands);
    const run = async (line: string) => {
      h.eng.submit(line);
      await new Promise((r) => setTimeout(r, 5));
    };
    await run('calc v0 * t');
    expect(h.out()).toMatch(/= 30\n\s+with v₀ = 12 m\/s \(Kinematics\), t = 2.5 s \(Kinematics\)/);
    expect(h.desk.calls).toContainEqual(['shareAnswer', 30]);
    await run('calc 5 m to cm');
    expect(h.out()).toMatch(/500 cm/);
    await run('linked');
    expect(h.out()).toMatch(/v₀ = 12 m\/s/);
  });
});
