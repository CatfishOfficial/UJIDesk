import type { KitDef } from '../kit';
import { AllSix } from '../triPicture';
import { TRI_FIELDS, TRI_KHAN, makeTriangle, solveTriangle } from './triangle';

/** The law of cosines: the side across from an angle, or an angle from all three sides. */
const kit: KitDef = {
  modes: [
    {
      id: 'side', label: 'Find a side', title: 'From two sides and the angle between them',
      fields: TRI_FIELDS,
      picture: (p) => <AllSix p={p} hint="Click the figure to type two sides and the angle between them." />,
      solve: (i) => solveTriangle(i, 'cosines'),
      make: (r, cur) => makeTriangle(r, ['SAS'], cur),
      examples: [{ a: '8', b: '11', cA: '37' }, { b: '6', c: '9', aA: '120' }, { a: '15', c: '10', bA: '64' }, { a: 'x', b: 'x + 2', c: 'x + 4', cA: '120' }],
    },
    {
      id: 'angle', label: 'Find angles', title: 'From all three sides',
      fields: TRI_FIELDS,
      picture: (p) => <AllSix p={p} hint="Click the figure to type all three sides." />,
      solve: (i) => solveTriangle(i, 'cosines'),
      make: (r, cur) => makeTriangle(r, ['SSS'], cur),
      examples: [{ a: '5', b: '7', c: '9' }, { a: '13', b: '8', c: '6' }, { a: '10', b: '10', c: '7' }],
    },
  ],
  khan: TRI_KHAN,
};
export default kit;
