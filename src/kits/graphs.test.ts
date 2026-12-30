import { describe, expect, it } from 'vitest';
import { runProgram } from '../math/graph/program';
import { isTopicKit, kitEmpty, runKit } from './kit';
import { loadKit } from './load';
import { KITS } from './meta';
import { at, graphText, read } from './math/expr';

/** What a tool sends to a linked graph has to be something the graph can draw, through the points it marks. */
const kits = (await Promise.all(KITS.map(async (meta) => ({ type: meta.type, kit: await loadKit(meta.type) })))).flatMap(({ type, kit }) => (isTopicKit(kit) ? [] : [{ type, kit }]));

describe('curves for the graph', () => {
  it.each(kits)('$type', ({ kit }) => {
    const bad: string[] = [];
    for (const m of kit.modes)
      for (const e of m.examples) {
        const r = runKit(kit, { ...kitEmpty(kit), ...e, mode: m.id });
        if (!r.ok || !r.graph) continue;
        const lines = [r.graph.text, ...(r.graph.more ?? [])];
        const out = runProgram(lines.map((text, j) => ({ id: String(j), text })));
        out.forEach((o, k) => o.status !== 'ok' && bad.push(`${m.id} ${lines[k]}: ${o.error}`));
        for (const l of lines) if (/\d\.\d{12,}|--|\+ -|(?<![a-z])\([\d.]+\)|(?<![a-z])\([a-z]\)/.test(l)) bad.push(`${m.id} untidy: ${l}`);
        for (const [x, y] of r.graph.points ?? []) {
          const near = out.some((o) => o.plots.some((p) => (p.type === 'fx' ? Math.abs(p.f(x) - y) < 1e-4 * Math.max(1, Math.abs(y)) : p.type === 'implicit' ? Math.abs(p.g(x, y)) < 1e-6 * Math.max(1, x * x + y * y) : p.type === 'fy' ? Math.abs(p.f(y) - x) < 1e-5 : false)));
          if (!near && !(m.id === 'calib')) bad.push(`${m.id} (${x}, ${y}) isn’t on ${lines.join(' or ')}`);
        }
      }
    expect(bad.join('\n')).toBe('');
  });
});

describe('graphText', () => {
  it.each(['x^2 - 3x + 2', '-(x-1)^2', '(-x)^2', '2^(-x)', '(x^2)^3', 'x^(2^x)', '1/(x+1)', 'x/(2x)', 'x/2*3', '3 - (x - 2)', '3 - (-x)', '2e^x', 'x e^(2x)', '3sin(2x) - cos(x)^2', '-x^2', '2*(-x)', '(1/2)x^2', 'cbrt(x+1)', '4*5x', 'π x', 'x(x+1)(x-2)', '(x+1)/(x-1)/x', 'x/((x-1)/x)'])('%s means the same thing on the graph', (s) => {
    const node = read(s, 'f');
    const [line] = runProgram([{ id: 'a', text: `y = ${graphText(node)}` }]);
    expect(line.status, graphText(node)).toBe('ok');
    const p = line.plots[0];
    for (const v of [0.3, 1.7, 3.2]) expect(p.type === 'fx' ? p.f(v) : NaN, graphText(node)).toBeCloseTo(at(node, v), 8);
  });
  it('leaves out brackets nobody needs', () => {
    expect(graphText(read('x^2 - 3x + 2', 'f'))).toBe('x^2 - 3x + 2');
    expect(graphText(read('(x+1)/(2x)', 'f'))).toBe('(x + 1)/(2x)');
  });
});
