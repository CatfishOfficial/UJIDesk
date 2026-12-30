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
  ['functions', { mode: 'eval', f: 'x^2 - 3x + 2', a: '-4' }, 'f(−4) = 30'],
  ['functions', { mode: 'eval', f: '1/(x-2)', a: '2' }, /undefined/],
  ['functions', { mode: 'compose', f: 'x^2 + 1', g: '2x - 3', c_order: 'fg' }, 'f(g(x)) = 4x² − 12x + 10'],
  ['functions', { mode: 'compose', f: 'x^2 + 1', g: '2x - 3', c_order: 'gf' }, 'g(f(x)) = 2x² − 1'],
  ['functions', { mode: 'inverse', f: '2x - 5' }, /f⁻¹\(x\) = (\(x \+ 5\)\/2|1\/2x \+ 5\/2)/],
  ['functions', { mode: 'inverse', f: '(x + 3)/(x - 2)' }, /f⁻¹\(x\) = \(2x \+ 3\)\/\(x − 1\)/],
  ['functions', { mode: 'inverse', f: 'sqrt(x - 1) + 2' }, /f⁻¹\(x\) = \(x − 2\)² \+ 1/],
  ['functions', { mode: 'domain', f: 'sqrt(x - 3)/(x - 5)' }, '3 ≤ x < 5 or x > 5'],
  ['functions', { mode: 'domain', f: '1/(x^2 - 9)' }, /x < −3 or −3 < x < 3 or x > 3/],
  ['functions', { mode: 'domain', f: 'sqrt(16 - x^2)' }, '−4 ≤ x ≤ 4'],
  ['functions', { mode: 'domain', f: 'ln(2x + 6)' }, 'x > −3'],
  ['functions', { mode: 'test', pts: '(1,2),(2,5),(1,3)' }, 'Not a function'],
  ['functions', { mode: 'test', pts: '(1,2),(2,2)' }, 'Yes, a function'],
  ['logs', { mode: 'eval', b: '2', v: '8' }, 'log₂(8) = 3'],
  ['logs', { mode: 'eval', b: '9', v: '27' }, 'log₉(27) = 3/2'],
  ['logs', { mode: 'eval', b: '10', v: '0.001' }, /= −3$/],
  ['logs', { mode: 'eval', b: '5', v: '40' }, /≈ 2\.292$/],
  ['logs', { mode: 'power', eq: '3*2^x + 5 = 53' }, 'x = 4'],
  ['logs', { mode: 'power', eq: '5^x = 40' }, /^x = ln\(40\)\/ln\(5\)$/],
  ['logs', { mode: 'power', eq: '4^(x+1) = 8^(x-1)' }, 'x = 5'],
  ['logs', { mode: 'power', eq: 'e^(2x) - 5e^x + 6 = 0' }, 'x = ln(2) or x = ln(3)'],
  ['logs', { mode: 'power', eq: '2^x = -4' }, 'No solution'],
  ['logs', { mode: 'inlog', leq: 'log_2(x) + log_2(x - 2) = 3' }, 'x = 4'],
  ['logs', { mode: 'inlog', leq: 'log(x + 3) = log(2x - 5)' }, 'x = 8'],
  ['logs', { mode: 'inlog', leq: 'log_3(x + 6) - log_3(x - 2) = 2' }, 'x = 3'],
  ['logs', { mode: 'inlog', leq: 'log(x) = log(x - 1) + 0 ' }, /error|No solution/],
  ['logs', { mode: 'rules', c_dir: 'expand', ex: 'log_2(8x^3/y)' }, '3 + 3 log₂(x) − log₂(y)'],
  ['logs', { mode: 'rules', c_dir: 'condense', ex: '2log(x) + 3log(y) - log(z)' }, 'log(x²y³/z)'],
  ['logs', { mode: 'rules', c_dir: 'condense', ex: 'log(4) + log(25)' }, '2'],
  ['transforms', { mode: 'graph', c_parent: 'sq', a: '2', h: '3', k: '1' }, 'y = 2(x − 3)² + 1'],
  ['transforms', { mode: 'graph', c_parent: 'abs', a: '-1', h: '-2', k: '4' }, 'y = −|x + 2| + 4'],
  ['transforms', { mode: 'grid', c_move: 'rotate', c_turn: '90', pts: '(1,2)' }, 'A′(−2, 1)'],
  ['transforms', { mode: 'grid', c_move: 'reflect', c_line: 'd', pts: '(1,2), (3,5)' }, 'A′(2, 1), B′(5, 3)'],
  ['matrices', { mode: 'ops', c_op: '*', c_a: '2x2', c_b: '2x2', A: '1 2; 3 4', B: '5 6; 7 8' }, '[19 22; 43 50]'],
  ['matrices', { mode: 'ops', c_op: '*', c_a: '2x3', c_b: '3x2', A: '1 0 2; -1 3 1', B: '3 1; 2 1; 1 0' }, '[5 1; 4 2]'],
  ['matrices', { mode: 'det', c_n: '3x3', A: '6 1 1; 4 -2 5; 2 8 7' }, 'det = −306'],
  ['matrices', { mode: 'inv', c_n: '2x2', A: '4 7; 2 6' }, '[3/5 −7/10; −1/5 2/5]'],
  ['matrices', { mode: 'inv', c_n: '3x3', A: '1 2 3; 0 1 4; 5 6 0' }, '[−24 18 5; 20 −15 −4; −5 4 1]'],
  ['matrices', { mode: 'inv', c_n: '2x2', A: '1 2; 2 4' }, 'No inverse'],
  ['matrices', { mode: 'solve', c_n: '3x3', A: '1 1 1; 0 2 5; 2 5 -1', V: '6; -4; 27' }, 'x = 5, y = 3, z = −2'],
  ['matrices', { mode: 'solve', c_n: '2x2', A: '1 2; 2 4', V: '3; 6' }, 'Infinitely many solutions'],
  ['matrices', { mode: 'solve', c_n: '2x2', A: '1 2; 2 4', V: '3; 7' }, 'No solution'],
  ['unitCircle', { mode: 'at', ang: '150' }, '(−√3/2, 1/2)'],
  ['unitCircle', { mode: 'at', ang: '5pi/4' }, '(−√2/2, −√2/2)'],
  ['unitCircle', { mode: 'at', ang: '-60' }, '(1/2, −√3/2)'],
  ['unitCircle', { mode: 'at', ang: '270' }, '(0, −1)'],
  ['unitCircle', { mode: 'conv', c_way: 'rad', from: '150' }, '150° = 5π/6'],
  ['unitCircle', { mode: 'conv', c_way: 'deg', from: '7pi/12' }, '7π/12 = 105°'],
  ['unitCircle', { mode: 'solve', c_fn: 'cos', k: '-√2/2' }, 'θ = 135°, 225°'],
  ['unitCircle', { mode: 'solve', c_fn: 'tan', k: '-1' }, 'θ = 135°, 315°'],
];

describe('worked by hand', () => {
  it.each(CASES)('%s %o → %s', async (type, inputs, want) => {
    const got = await answer(type, inputs);
    if (typeof want === 'string') expect(got).toBe(want);
    else expect(got).toMatch(want);
  });
});
