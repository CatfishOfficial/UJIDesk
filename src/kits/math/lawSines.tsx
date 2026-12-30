import type { KitDef } from '../kit';
import { AllSix } from '../triPicture';
import { TRI_FIELDS, TRI_KHAN, makeTriangle, solveTriangle } from './triangle';

/** The law of sines: for a side, or for an angle (which can have two answers). */
const kit: KitDef = {
  modes: [
    {
      id: 'side', label: 'Find sides', title: 'From two angles and a side',
      fields: TRI_FIELDS,
      picture: (p) => <AllSix p={p} hint="Click the figure to type two angles and one side. Each side is across from the corner with its letter." />,
      solve: (i) => solveTriangle(i, 'sines'),
      make: (r, cur) => makeTriangle(r, ['ASA', 'AAS'], cur),
      examples: [{ aA: '40', bA: '75', a: '12' }, { aA: '62', bA: '51', c: '20' }, { bA: '105', cA: '30', b: '18' }, { aA: '48', bA: '75', a: 'x + 3', b: '2x - 1' }],
    },
    {
      id: 'angle', label: 'Find angles', title: 'From two sides and an angle across from one of them',
      fields: TRI_FIELDS,
      picture: (p) => <AllSix p={p} hint="Click the figure to type two sides and an angle across from one of them. Sometimes two triangles fit, and UJI finds both." />,
      solve: (i) => solveTriangle(i, 'sines'),
      make: (r, cur) => makeTriangle(r, ['SSA', 'SSA2'], cur),
      examples: [{ a: '14', b: '9', aA: '50' }, { a: '7', b: '10', aA: '35' }, { b: '16', c: '11', bA: '112' }],
    },
  ],
  khan: TRI_KHAN,
};
export default kit;
