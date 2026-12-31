import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * What the browser downloads before UJI shows anything: every file main.tsx reaches through plain
 * imports. Tools, solvers, the Terminal and practice sets are fetched when first opened (ui/later.tsx),
 * and one careless import is enough to pull them all back in.
 */
const SRC = join(__dirname, '..');

function find(from: string, to: string): string | undefined {
  if (!to.startsWith('.')) return undefined;
  const base = normalize(join(dirname(from), to.replace(/\.js$/, '')));
  return [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find(existsSync);
}

/** The files a file loads right away. `import type` and `import()` don't count. */
function loads(file: string): string[] {
  const out: string[] = [];
  for (const m of readFileSync(file, 'utf8').matchAll(/^(?:import|export)\s+(type\s+)?([^;'"]*?from\s+)?['"]([^'"]+)['"]/gm)) {
    const names = /\{([^}]*)\}/.exec(m[2] ?? '')?.[1];
    const onlyTypes = names && !/^\s*\w+\s*,/.test(m[2]) && names.split(',').every((n) => !n.trim() || n.trim().startsWith('type '));
    const to = m[1] || onlyTypes ? undefined : find(file, m[3]);
    if (to) out.push(to);
  }
  return out;
}

const cameFrom = new Map<string, string | null>([[join(SRC, 'main.tsx'), null]]);
for (const file of cameFrom.keys()) for (const to of loads(file)) if (!cameFrom.has(to)) cameFrom.set(to, file);

const path = (file: string) => {
  const steps: string[] = [];
  for (let f: string | null | undefined = join(SRC, file); f; f = cameFrom.get(f)) steps.push(f.slice(SRC.length + 1));
  return steps.join(' <- ');
};

describe('the first load', () => {
  it('finds the files it should', () => {
    expect(cameFrom.size).toBeGreaterThan(100);
    expect(cameFrom.has(join(SRC, 'state/store.ts'))).toBe(true);
  });

  it.each([
    'kits/kit.ts',
    'kits/KitTool.tsx',
    'math/challenge.ts',
    'math/challengeTopics.ts',
    'math/teaching.ts',
    'terminal/session.ts',
    'math/detect.ts',
    'kits/detect.ts',
    'state/quickAnswer.ts',
    'data/reader/route.ts',
    'components/tools/problem/ProblemShell.tsx',
    'components/tools/problem/RecognitionDialog.tsx',
    'components/tools/GraphTool.tsx',
    'components/tools/CustomizeTool.tsx',
    'components/tools/sandbox/Sandbox.tsx',
    'appearance/scenes/index.ts',
  ])('leaves %s for later', (file) => {
    expect(existsSync(join(SRC, file)), `${file} was moved: update this list`).toBe(true);
    expect(cameFrom.has(join(SRC, file)) ? path(file) : 'not loaded').toBe('not loaded');
  });
});
