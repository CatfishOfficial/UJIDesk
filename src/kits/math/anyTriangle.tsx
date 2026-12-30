import type { KitDef } from '../kit';
import { AllSix } from '../triPicture';
import { TRI_FIELDS, TRI_KHAN, makeTriangle, solveTriangle } from './triangle';

/** Any three parts in, the rest out: UJI picks the law. */
const kit: KitDef = {
  modes: [
    {
      id: 'any', label: 'Any triangle', title: 'Three parts in, the rest out',
      fields: TRI_FIELDS,
      picture: (p) => <AllSix p={p} hint="Click the figure to type any three parts, with at least one side, or parts with x like x + 45. UJI picks the law that fits." />,
      solve: (i) => solveTriangle(i),
      make: (r, cur) => makeTriangle(r, ['SSS', 'SAS', 'ASA', 'SSA', 'SSA2'], cur),
      examples: [{ a: '8', b: '11', cA: '37' }, { a: '5', b: '7', c: '9' }, { aA: '40', bA: '75', c: '12' }, { a: '7', b: '10', aA: '35' }, { aA: 'x + 45', bA: '2x + 5', cA: 'x - 2', a: '16' }],
    },
  ],
  khan: TRI_KHAN,
};
export default kit;
