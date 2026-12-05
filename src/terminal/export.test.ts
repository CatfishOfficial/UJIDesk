import { describe, expect, it } from 'vitest';
import { rig, win } from './fakeEnv';
import { exportCommands, graphOutline } from './commands/export';
import { deskCommands } from './commands/desk';

const graph = win('g1', 'graph', {
  label: 'Graph',
  title: 'Graph',
  data: {
    equations: [
      { id: 'f', text: 'Lines', kind: 'folder', color: '#000', visible: true },
      { id: 'a', text: 'y = 2x + 1', folder: 'f', color: '#3a6fb0', visible: true },
      { id: 'b', text: 'm = 3', folder: 'f', color: '#c0546f', visible: true },
      { id: 't', text: '', kind: 'table', color: '#6f9a3a', visible: true, table: { cols: [{ name: 'x_1', cells: ['1', '2', '3'] }, { name: 'y_1', cells: ['2', '4', '6'] }] } },
      { id: 'r', text: 'y_1 ~ k x_1 + c', color: '#d08a2c', visible: false },
      { id: 'n', text: 'Notes on this graph', kind: 'note', color: '#000', visible: true },
    ],
    view: { cx: 1, cy: 2, scale: 40 },
    settings: { deg: false },
  },
});
const pad = win('p1', 'scratchpad', { label: 'Scratchpad: my work', title: 'Scratchpad', data: { text: 'x = 4', strokes: [{ id: 's1', pts: [1, 2, 3] }, { id: 's2', pts: [4, 5, 6] }], mode: 'type' } });
const setup = () => rig({ wins: [graph, pad, win('term', 'terminal')], selfId: () => 'term', windows: () => [graph, pad, win('term', 'terminal')] }, [...exportCommands, ...deskCommands]);

describe('export', () => {
  it('outlines a graph: folders, every line, and what each works out to', () => {
    const o = graphOutline(graph.data);
    expect(o.folders).toHaveLength(1);
    expect(o.folders[0]).toMatchObject({ name: 'Lines', lines: [{ number: 2, text: 'y = 2x + 1' }, { number: 3, text: 'm = 3', slider: 3, defines: 'm' }] });
    const reg = o.lines.find((l) => l.number === 5)!;
    expect(reg).toMatchObject({ hidden: true, regression: { params: { k: 2, c: 0 }, r2: 1 } });
    expect(o.lines.find((l) => l.number === 4)).toMatchObject({ kind: 'table', table: { cols: [{ name: 'x_1' }, { name: 'y_1' }] } });
    expect(o.lines.find((l) => l.number === 6)).toMatchObject({ kind: 'note', text: 'Notes on this graph' });
  });

  it('saves a window as a file with everything in it', async () => {
    const { eng, desk, out } = setup();
    expect(await eng.run('export graph')).toBe(0);
    const call = desk.calls.find((c) => c[0] === 'download')!;
    expect(call[1]).toMatch(/^uji-graph-\d{4}-\d{2}-\d{2}\.json$/);
    const json = JSON.parse(call[2] as string);
    expect(json).toMatchObject({ uji: 1, kind: 'window', window: { type: 'graph', id: 'g1' }, data: { view: { cx: 1, cy: 2, scale: 40 } } });
    expect(json.data.equations).toHaveLength(6);
    expect(json.summary.folders[0].lines).toHaveLength(2);
    expect(out()).toContain('Saved Graph as uji-graph-');
  });

  it('leaves pen strokes out unless asked', async () => {
    const { eng, desk } = setup();
    await eng.run('export 2 --copy');
    const copied = JSON.parse(desk.calls.find((c) => c[0] === 'copy')![1] as string);
    expect(copied.data).toEqual({ text: 'x = 4', mode: 'type' });
    expect(copied.inkLeftOut).toMatch(/2 pen strokes/);
    await eng.run('export 2 --copy --ink');
    const withInk = JSON.parse(desk.calls.filter((c) => c[0] === 'copy')[1][1] as string);
    expect(withInk.data.strokes).toHaveLength(2);
  });

  it('prints valid JSON, and exports the whole desk without the terminal', async () => {
    const { eng, desk, out } = setup();
    await eng.run('export graph --print');
    const printed = out().slice(out().indexOf('{'));
    expect(JSON.parse(printed).window.type).toBe('graph');
    await eng.run('export desk');
    const all = JSON.parse(desk.calls.find((c) => c[0] === 'download')![2] as string);
    expect(all.kind).toBe('desk');
    expect(all.windows.map((w: { window: { type: string } }) => w.window.type)).toEqual(['graph', 'scratchpad']);
  });

  it('saves the terminal’s own text with log, or export log', async () => {
    const { eng, desk } = setup();
    await eng.run('echo hello there');
    expect(await eng.run('export log')).toBe(0);
    expect(await eng.run('log')).toBe(0);
    const saved = desk.calls.filter((c) => c[0] === 'download');
    expect(saved).toHaveLength(2);
    expect(saved[0][1]).toBe('uji-terminal-log.txt');
    expect(saved[0][2]).toContain('hello there');
    expect(await eng.run('export log --copy')).toBe(1);
  });

  it('says what went wrong, and fails so && stops', async () => {
    const { eng, out } = setup();
    expect(await eng.run('export')).toBe(1);
    expect(out()).toContain('Which window?');
    expect(await eng.run('export #9')).toBe(1);
    expect(await eng.run('export graph --zip')).toBe(1);
    expect(out()).toContain("doesn't know --zip");
    expect(await eng.run('export graph --copy --print')).toBe(1);
    expect(await eng.run('export list')).toBe(0);
    expect(out()).toContain('Scratchpad: my work');
  });
});
