import { describe, expect, it } from 'vitest';
import { rig, win } from './fakeEnv';
import { TIER_PHRASES } from './engine';
import { deskCommands } from './commands/desk';
import { toolCommands } from './commands/tools';
import { problemCommands } from './commands/problems';
import { fileCommands } from './commands/files';
import { drawingCommands } from './commands/drawing';
import { accountCommands } from './commands/account';
import { convert, parseConversion } from './units';
import type { FakeDesk } from './fakeEnv';
import type { RecentInfo } from './env';

const ALL = [...deskCommands, ...toolCommands, ...problemCommands, ...fileCommands, ...drawingCommands, ...accountCommands];
const desk = (over: Partial<FakeDesk> = {}) => rig(over, ALL);
const tick = () => new Promise((r) => setTimeout(r, 0));

/** Runs a command that asks to confirm, answering with `answer`. */
async function confirmRun(eng: ReturnType<typeof desk>['eng'], line: string, answer: string) {
  const p = eng.run(line);
  for (let i = 0; i < 50 && eng.getSnapshot().state.awaiting?.kind !== 'confirm'; i++) await tick();
  eng.submit(answer);
  return p;
}

const called = (d: FakeDesk, name: string) => d.calls.filter((c) => c[0] === name);

describe('unit conversion', () => {
  it('converts within a kind, temperature too', () => {
    expect(convert(5, 'km', 'mi')).toMatchObject({ ok: true, from: 'km', to: 'mi' });
    expect((convert(5, 'km', 'mi') as { value: number }).value).toBeCloseTo(3.10686, 4);
    expect((convert(212, 'f', 'c') as { value: number }).value).toBeCloseTo(100, 9);
    expect((convert(-40, '°C', 'F') as { value: number }).value).toBeCloseTo(-40, 9);
    expect((convert(1, 'cup', 'mL') as { value: number }).value).toBeCloseTo(236.588, 2);
    expect((convert(60, 'mph', 'km/h') as { value: number }).value).toBeCloseTo(96.56, 2);
    expect((convert(1, 'kcal', 'cal') as { value: number }).value).toBeCloseTo(1000, 6);
    expect(convert(1, 'kg', 'm')).toMatchObject({ ok: false, error: expect.stringMatching(/Can't turn mass/) });
    expect(convert(-500, 'c', 'k')).toMatchObject({ ok: false });
  });

  it('only reads a line as a conversion when it names a unit', () => {
    expect(parseConversion('5 km to mi')).toEqual({ amount: '5', from: 'km', to: 'mi' });
    expect(parseConversion('2.5kg in lb')).toEqual({ amount: '2.5', from: 'kg', to: 'lb' });
    expect(parseConversion('1/3 cup to ml')).toEqual({ amount: '1/3', from: 'cup', to: 'ml' });
    expect(parseConversion('3 square feet to m2')).toEqual({ amount: '3', from: 'square feet', to: 'm2' });
    expect(parseConversion('ft to m')).toEqual({ amount: '1', from: 'ft', to: 'm' });
    expect(parseConversion('2 + 3')).toBeNull();
    expect(parseConversion('sqrt(16)')).toBeNull();
  });

  it('calc does conversions', async () => {
    const { eng, out } = desk();
    expect(await eng.run('calc 5 km to mi')).toBe(0);
    expect(out()).toContain('5 km = 3.10685596119 mi');
    await eng.run('calc -40 f to c');
    expect(out()).toContain('= −40 °C');
    expect(await eng.run('calc 3 kg to ft')).toBe(1);
    expect(out()).toContain("Can't turn mass (kg) into length (ft).");
    await eng.run('calc 2^10');
    expect(out()).toContain('1024');
  });
});

describe('desks', () => {
  const desks = [
    { id: 'd1', name: 'Algebra', updatedAt: 999_000, windows: 3, current: true },
    { id: 'd2', name: 'Bio notes', updatedAt: 500_000, windows: 1, current: false },
    { id: 'd3', name: 'Biology', updatedAt: 400_000, windows: 0, current: false },
  ];

  it('lists them, marking the one you’re on', async () => {
    const { eng, out } = desk({ deskList: desks });
    await eng.run('desks');
    expect(out()).toMatch(/\*#1\s+Algebra\s+3 windows\s+just now/);
    expect(out()).toMatch(/ #2\s+Bio notes\s+1 window /);
  });

  it('saves, opens by number or name, and reopens the terminal after a switch', async () => {
    const { eng, desk: d, out } = desk({ deskList: desks });
    await eng.run('desk save Week 3');
    expect(out()).toContain('✓ Saved as Week 3.');
    await eng.run('desk open 2');
    expect(called(d, 'desk.open')).toEqual([['desk.open', 'd2']]);
    expect(called(d, 'reopenTerminal')).toHaveLength(1);
    await eng.run('desk open biology');
    expect(called(d, 'desk.open')[1]).toEqual(['desk.open', 'd3']);
    expect(await eng.run('desk open bio')).toBe(1);
    expect(out()).toContain('"bio" could be:');
    await eng.run('desk open 1');
    expect(out()).toContain("You're already on Algebra.");
    await eng.run('desk new');
    expect(called(d, 'desk.create')).toHaveLength(1);
    expect(called(d, 'reopenTerminal')).toHaveLength(3);
  });

  it('renames, copies, and deletes only after the tier-2 phrase', async () => {
    const { eng, desk: d } = desk({ deskList: desks });
    await eng.run('desk rename 2 "Biology 101"');
    expect(called(d, 'desk.rename')).toEqual([['desk.rename', 'd2', 'Biology 101']]);
    await eng.run('desk dup algebra');
    expect(called(d, 'desk.duplicate')).toEqual([['desk.duplicate', 'd1']]);
    expect(await confirmRun(eng, 'desk rm 3', 'yes')).toBe(1);
    expect(called(d, 'desk.remove')).toHaveLength(0);
    expect(await confirmRun(eng, 'desk rm 3', TIER_PHRASES[2])).toBe(0);
    expect(called(d, 'desk.remove')).toEqual([['desk.remove', 'd3']]);
  });
});

describe('purge desks', () => {
  it('deletes every saved desk, only after the tier-3 phrase', async () => {
    const desks = [
      { id: 'd1', name: 'Algebra', updatedAt: 1, windows: 2, current: true },
      { id: 'd2', name: 'Bio', updatedAt: 0, windows: 1, current: false },
    ];
    const { eng, desk: d, out } = desk({ deskList: desks });
    expect(await confirmRun(eng, 'purge desks', TIER_PHRASES[2])).toBe(1);
    expect(called(d, 'desk.removeAll')).toHaveLength(0);
    expect(await confirmRun(eng, 'purge desks', TIER_PHRASES[3])).toBe(0);
    expect(called(d, 'desk.removeAll')).toHaveLength(1);
    expect(out()).toContain('all 2 saved desks (Algebra, Bio)');
    expect(out()).toContain('✓ Deleted 2 saved desks.');
    d.deskList = [];
    await eng.run('purge desks');
    expect(out()).toContain('There are no saved desks.');
  });
});

describe('notes', () => {
  const notes = [
    { id: 'n1', name: 'Primes', text: '', code: '# Primes\nfor n in range(10):\n    print(n)' },
    { id: 'n2', name: 'Trig practice', text: 'SOH CAH TOA\nangle 35' },
  ];

  it('lists notes and scripts, and searches', async () => {
    const { eng, out } = desk({ noteList: notes });
    await eng.run('notes');
    expect(out()).toMatch(/#1\s+Primes\s+3 lines of Python/);
    expect(out()).toMatch(/#2\s+Trig practice\s+2 lines/);
    await eng.run('scripts');
    expect(out().split('scripts')[1]).not.toContain('Trig');
    await eng.run('notes cah');
    expect(out().split('notes cah')[1]).toContain('Trig practice');
  });

  it('cat prints a note; edit and note open open it', async () => {
    const { eng, desk: d, out } = desk({ noteList: notes });
    await eng.run('cat primes');
    expect(out()).toContain('for n in range(10):\n    print(n)');
    await eng.run('edit 2');
    await eng.run('note open trig');
    expect(called(d, 'note.open')).toEqual([
      ['note.open', 'n2'],
      ['note.open', 'n2'],
    ]);
  });

  it('renames, copies, and deletes after a yes', async () => {
    const { eng, desk: d } = desk({ noteList: notes });
    await eng.run('note rename 1 Prime finder');
    expect(called(d, 'note.rename')).toEqual([['note.rename', 'n1', 'Prime finder']]);
    await eng.run('note dup 2');
    expect(called(d, 'note.duplicate')).toEqual([['note.duplicate', 'n2']]);
    expect(await confirmRun(eng, 'note rm 2', 'no')).toBe(1);
    expect(await confirmRun(eng, 'note rm 2', 'yes')).toBe(0);
    expect(called(d, 'note.remove')).toEqual([['note.remove', 'n2']]);
  });
});

describe('drawing', () => {
  it('turns drawing on and off, picks tools and inks', async () => {
    const { eng, desk: d, out } = desk();
    await eng.run('draw');
    expect(d.drawState.on).toBe(true);
    await eng.run('draw circle');
    expect(d.drawState).toMatchObject({ on: true, tool: 'ellipse' });
    await eng.run('ink red');
    expect(d.drawState.color).toBe('coral');
    expect(await eng.run('ink rainbow')).toBe(1);
    await eng.run('shapes on');
    expect(d.drawState.shapes).toBe(true);
    await eng.run('draw off');
    expect(d.drawState.on).toBe(false);
    expect(out()).toContain('✓ Drawing with the ellipse.');
  });

  it('ink clear asks first, and says when there’s nothing to clear', async () => {
    const { eng, desk: d, out } = desk();
    await eng.run('ink clear');
    expect(out()).toContain('nothing drawn');
    d.drawState.strokes = 12;
    expect(await confirmRun(eng, 'ink clear', 'yes')).toBe(0);
    expect(called(d, 'clearInk')).toHaveLength(1);
  });
});

describe('account and feedback', () => {
  it('whoami, login opening the account window, sync', async () => {
    const { eng, desk: d, out } = desk();
    await eng.run('whoami');
    expect(out()).toContain('guest');
    await eng.run('login');
    expect(called(d, 'openAuth')).toEqual([['openAuth', 'signIn']]);
    await eng.run('sync');
    expect(out()).toContain('Sign in first');
    d.acct = { status: 'signedIn', email: 'student@example.com', sync: 'saved' };
    await eng.run('whoami');
    expect(out()).toContain('student@example.com');
    expect(await eng.run('sync')).toBe(0);
    expect(called(d, 'syncNow')).toHaveLength(1);
    await eng.run('signup');
    expect(out()).toContain("You're already signed in");
  });

  it('logout needs the tier-2 phrase', async () => {
    const { eng, desk: d } = desk({ acct: { status: 'signedIn', email: 'a@b.c', sync: 'saved' } });
    d.signOut = async () => {
      d.calls.push(['signOut']);
      d.acct = { ...d.acct, status: 'signedOut' };
    };
    expect(await confirmRun(eng, 'logout', 'yes')).toBe(1);
    expect(called(d, 'signOut')).toHaveLength(0);
    expect(await confirmRun(eng, 'logout', TIER_PHRASES[2])).toBe(0);
    expect(called(d, 'signOut')).toHaveLength(1);
  });

  it('says when accounts are off', async () => {
    const { eng, out } = desk({ acct: { status: 'off', email: null, sync: 'idle' } });
    expect(await eng.run('login')).toBe(1);
    expect(out()).toContain('Accounts aren’t set up');
  });

  it('feedback sends a message (semicolons and all), lists, and opens the window', async () => {
    const { eng, desk: d, out } = desk();
    await eng.run('feedback the timer is great; the graph is slow');
    expect(called(d, 'feedback.send')).toEqual([['feedback.send', 'the timer is great; the graph is slow']]);
    expect(out()).toContain('✓ Sent. Thanks!');
    await eng.run('feedback ls');
    expect(out()).toContain('  Love the fish');
    await eng.run('feedback');
    expect(called(d, 'openWindow')).toEqual([['openWindow', 'feedback']]);
  });
});

describe('recent, similar, practice', () => {
  const recents: RecentInfo[] = [
    { windowId: 'q1', type: 'quadratic', label: 'x^2 - 5x + 6 = 0', input: { eq: 'x^2 - 5x + 6 = 0' }, ts: 1 },
    { windowId: 'gone', type: 'sequences', label: '2, 4, 8, …', input: { terms: '2, 4, 8' }, ts: 0 },
  ];

  it('lists recent problems and goes back to one', async () => {
    const { eng, desk: d, out } = desk({ recents, wins: [win('q1', 'quadratic')] });
    await eng.run('recent');
    expect(out()).toMatch(/#1\s+x\^2 - 5x \+ 6 = 0/);
    await eng.run('recent 1');
    expect(called(d, 'focus')).toEqual([['focus', 'q1']]);
    await eng.run('recent 2');
    expect(called(d, 'openWindow')).toEqual([['openWindow', 'sequences', { data: { inputs: { terms: '2, 4, 8' }, solved: { terms: '2, 4, 8' } } }]]);
    d.locked = true;
    expect(await eng.run('recent 1')).toBe(1);
    await eng.run('recent');
    expect(out()).toContain('#2');
  });

  it('similar puts a fresh problem in the solver and solves it', async () => {
    const q = win('q1', 'quadratic', { title: 'Quadratic formula', data: { inputs: { eq: 'x^2 - 5x + 6 = 0' }, solved: { eq: 'x^2 - 5x + 6 = 0' } } });
    const { eng, desk: d } = desk({ wins: [q] });
    expect(await eng.run('similar')).toBe(0);
    const [, id, patch] = called(d, 'updateData')[0] as [string, string, { inputs: { eq: string }; autoSolve: boolean }];
    expect(id).toBe('q1');
    expect(patch.autoSolve).toBe(true);
    expect(patch.inputs.eq).not.toBe('x^2 - 5x + 6 = 0');
    d.locked = true;
    expect(await eng.run('similar')).toBe(1);
  });

  it('practice sets up a set, and leaves a running one alone', async () => {
    const { eng, desk: d, out } = desk();
    await eng.run('practice quadratics spicy 10');
    expect(called(d, 'openWindow')).toEqual([['openWindow', 'challenge', { data: { phase: 'setup', mix: 'quadratic', difficulty: 'spicy', count: 10 } }]]);
    expect(await eng.run('practice 7')).toBe(1);
    await eng.run('practice trig unlimited');
    expect(called(d, 'openWindow')[1]).toEqual(['openWindow', 'challenge', { data: { phase: 'setup', mix: 'trig', count: 'unlimited' } }]);
    expect(await eng.run('practice basket weaving')).toBe(1);
    d.wins = [win('c1', 'challenge', { data: { phase: 'playing', mix: 'slope' } })];
    await eng.run('practice trig');
    expect(called(d, 'updateData')).toHaveLength(0);
    expect(out()).toContain('A set is already going');
    d.wins = [win('c1', 'challenge', { data: { phase: 'summary', mix: 'slope' } })];
    await eng.run('practice standard form easy');
    expect(called(d, 'updateData')).toEqual([['updateData', 'c1', { phase: 'setup', difficulty: 'gentle', mix: 'standard' }]]);
  });
});

describe('settings and more tools', () => {
  it('snap, scale, motion, tips', async () => {
    const { eng, desk: d, out } = desk();
    await eng.run('snap grid on');
    expect(d.settings().arrange).toMatchObject({ grid: true, windows: false });
    await eng.run('snap size 48');
    expect(d.settings().arrange.gridSize).toBe(48);
    await eng.run('snap on');
    expect(d.settings().arrange).toMatchObject({ grid: true, windows: true, guides: true });
    await eng.run('scale big');
    expect(d.settings().uiScale).toBe(1.25);
    await eng.run('scale 90%');
    expect(d.settings().uiScale).toBe(0.9);
    await eng.run('scale small');
    expect(d.settings().uiScale).toBe(0.85);
    expect(await eng.run('scale 300%')).toBe(1);
    await eng.run('motion reduced');
    expect(d.settings().motion).toBe('reduced');
    await eng.run('motion full');
    expect(d.settings().motion).toBe('full');
    expect(await eng.run('motion fast')).toBe(1);
    expect(d.settings().motion).toBe('full');
    await eng.run('tips off');
    expect(d.settings().tips).toBe(false);
    await eng.run('snap');
    expect(out()).toContain('snap grid on (size 48), windows on, guides on');
  });

  it('graph ls lists equations; graph clear asks first', async () => {
    const g = win('g1', 'graph', { data: { equations: [{ text: 'y = x^2', kind: 'expr' }, { text: 'y = 2x', visible: false }, { text: 'a note', kind: 'note' }] } });
    const { eng, desk: d, out } = desk({ wins: [g] });
    await eng.run('graph ls');
    expect(out()).toContain('1  y = x^2');
    expect(out()).toContain('2  y = 2x  (hidden)');
    expect(out()).not.toContain('a note');
    expect(await confirmRun(eng, 'graph clear', 'yes')).toBe(0);
    expect(called(d, 'updateData')).toEqual([['updateData', 'g1', { equations: [] }]]);
  });

  it('pad code opens Code mode; pad append adds a line', async () => {
    const p = win('p1', 'scratchpad', { data: { text: 'x + 2 = 5' } });
    const { eng, desk: d } = desk({ wins: [p] });
    await eng.run('pad code');
    expect(called(d, 'openWindow')).toEqual([['openWindow', 'scratchpad', { data: { mode: 'code', code: '' } }]]);
    await eng.run('pad append #1 x = 3');
    expect(called(d, 'updateData')).toEqual([['updateData', 'p1', { text: 'x + 2 = 5\nx = 3' }]]);
    expect(await eng.run('pad append #1')).toBe(1);
  });

  it('help shows the new groups', async () => {
    const { eng, out } = desk();
    await eng.run('help');
    for (const g of ['DESKS & NOTES', 'DRAWING', 'ACCOUNT']) expect(out()).toContain(g);
  });
});
