import { describe, expect, it } from 'vitest';
import { loadKit } from './load';
import { isTopicKit, kitEmpty, runKit, type Inputs } from './kit';
import { solveTopic, topicEmpty } from '../physics/topic';
import { toPlain } from '../math/markup';
import type { KitType } from './meta';

/** Answers worked out by hand (or looked up), one line each: kit, inputs, what the answer has to be. */
async function answer(type: KitType, inputs: Inputs): Promise<string> {
  const kit = await loadKit(type);
  if (isTopicKit(kit)) {
    const r = solveTopic(kit.topic, { ...topicEmpty(kit.topic), ...inputs });
    return r.ok ? r.main.map((a) => toPlain(a.markup)).join(', ').replace(/-/g, '−') : `error: ${r.error}`;
  }
  const r = runKit(kit, { ...kitEmpty(kit), ...inputs });
  return r.ok ? r.answerPlain : `error: ${r.error}`;
}

const CASES: [KitType, Inputs, string | RegExp][] = [
  ['inequality', { ineq: '3x - 5 < 10' }, 'x < 5'],
  ['inequality', { ineq: '-2x + 3 >= 11' }, 'x ≤ −4'],
  ['inequality', { ineq: '-3 < 2x + 1 <= 7' }, '−2 < x ≤ 3'],
  ['inequality', { ineq: 'x + 2 < 0 or 3x > 9' }, 'x < −2 or x > 3'],
  ['inequality', { ineq: '2(x + 1) > 2x' }, /every|all|any/i],
  ['inequality', { mode: 'quad', quad: 'x^2 - 5x + 6 > 0' }, 'x < 2 or x > 3'],
  ['inequality', { mode: 'quad', quad: 'x^2 + 1 < 0' }, /no /i],
  ['absValue', { abs: '|2x - 1| = 7' }, /^x = (−3|4).*(4|−3)$/],
  ['absValue', { abs: '|x + 3| < 5' }, '−8 < x < 2'],
  ['absValue', { abs: '3|x - 2| + 1 >= 10' }, 'x ≤ −1 or x ≥ 5'],
  ['absValue', { abs: '|x| = -4' }, /no /i],
  ['absValue', { abs: '|x - 4| = 2x + 1' }, 'x = 1'],
  ['expModels', { mode: 'growth', find: 'y', a: '500', r: '6', t: '10' }, '895.42'],
  ['expModels', { mode: 'compound', find: 'A', P: '1000', r: '5', t: '3', c_n: '12' }, '1161.47'],
  ['expModels', { mode: 'compound', find: 'A', P: '1000', r: '5', t: '10', c_n: '1' }, '1628.89'],
  ['expModels', { mode: 'continuous', find: 'A', P: '1500', r: '4.2', t: '6' }, /^1929\.9/],
  ['expModels', { mode: 'half', find: 't', N0: '100', N: '12.5', h: '5730' }, /^1719\d|17,?190|1\.719/],
  ['expModels', { mode: 'half', find: 'N', N0: '80', h: '5', t: '15' }, /^10(\.0+)?$/],
  ['expModels', { mode: 'double', find: 'T', r: '7' }, /^10\.24/],
  ['complex', { mode: 'arith', c_op: '*', z: '3 + 2i', w: '1 - 4i' }, '11 − 10i'],
  ['complex', { mode: 'arith', c_op: '/', z: '5 + i', w: '2 - 3i' }, '7/13 + 17/13i'],
  ['complex', { mode: 'power', z: 'i', n: '27' }, '−i'],
  ['complex', { mode: 'power', z: '1 + 2i', n: '3' }, '−11 − 2i'],
  ['complex', { mode: 'polar', z: '-1 + i' }, /√2.*135°/],
  ['complex', { mode: 'roots', z: '-16', k: '4' }, /1\.414 \+ 1\.414i/],
];

describe('worked by hand', () => {
  it.each(CASES)('%s %o → %s', async (type, inputs, want) => {
    const got = await answer(type, inputs);
    if (typeof want === 'string') expect(got).toBe(want);
    else expect(got).toMatch(want);
  });
});
