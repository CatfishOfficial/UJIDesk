import { expect, it } from 'vitest';
import { feedbackText } from './lookFeedback';

const looks = ['Sand', 'Satin', 'Rain', 'Snow'].map((label) => ({ id: label.toLowerCase(), label }));

it('lists every look once, with its note', () => {
  const text = feedbackText(looks, { sand: { vote: 'yes', note: 'love it\nslower leaves' }, satin: { vote: 'no' }, rain: { note: 'too dark' }, snow: { note: '  ' } }, new Date(2026, 11, 31));
  expect(text).toBe(
    '# UJI look feedback, 2026-12-31\n\n## Yes, put it in (1)\n- Sand [sand]: love it / slower leaves\n\n## No, scrap it (1)\n- Satin [satin]\n\n## Note only, no yes or no yet (1)\n- Rain [rain]: too dark\n\n## Not answered (1)\n- Snow [snow]\n',
  );
});
