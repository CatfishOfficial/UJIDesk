import { describe, expect, it } from 'vitest';
import kit from './numbers';
import { runKit } from '../kit';
import { quickRoute } from '../../state/quickAnswer';

const go = (v: string, f: number, t: number) => { const r = runKit(kit, { mode: 'bases', v, c_in: String(f), c_out: String(t) }); return r.ok ? r.answerPlain : `! ${r.error}`; };

describe('binary, octal and hex', () => {
  it.each([
    ['25', 10, 2, '11001'], ['1011', 2, 10, '11'], ['2F', 16, 10, '47'], ['0x1f', 16, 2, '11111'], ['10110110', 2, 16, 'B6'], ['0', 10, 2, '0'],
    ['777', 8, 2, '111111111'], ['1,000', 10, 16, '3E8'], ['1111 0000', 2, 8, '360'], ['FFFFFFFFFFFFFFFF', 16, 10, '18446744073709551615'],
    ['102', 2, 10, '! Binary only uses 0 and 1'], ['19', 8, 10, '! Octal only'], ['G1', 16, 10, '! Hex uses'], ['−5', 10, 2, '! Whole numbers only'], ['2.5', 10, 2, '! Whole numbers only'], ['5', 10, 10, '! That’s already decimal'], ['1'.repeat(80), 2, 10, '! That’s longer'],
  ])('%s: %i to %i', (v, f, t, out) => { if (out.startsWith('!')) expect(go(v, f, t)).toContain(out); else expect(go(v, f, t)).toBe(out); });

  it('agrees with the computer in every direction', () => {
    for (let n = 0; n < 3000; n += 7) for (const f of [2, 8, 10, 16]) for (const t of [2, 8, 10, 16]) if (f !== t) expect(go(n.toString(f), f, t)).toBe(n.toString(t).toUpperCase());
  });

  it.each([
    ['convert 25 to binary', '25', '10', '2'], ['25 in binary', '25', '10', '2'], ['binary 1011 to decimal', '1011', '2', '10'], ['1011 binary to decimal', '1011', '2', '10'], ['what is 0x1F in decimal', '1F', '16', '10'],
    ['convert 1011 from binary to hex', '1011', '2', '16'], ['3e8 hex to decimal', '3E8', '16', '10'], ['1101 base 2 to base 10', '1101', '2', '10'], ['1011 to decimal', '1011', '2', '10'], ['convert 255 to hexadecimal', '255', '10', '16'], ['FF to binary', 'FF', '16', '2'],
  ])('reads “%s”', (q, v, f, t) => { const r = quickRoute(q); expect(r?.kind === 'tool' && r.detected).toMatchObject({ type: 'numbers', inputs: { mode: 'bases', v, c_in: f, c_out: t } }); });

  it('leaves other decimals alone', () => {
    for (const q of ['3/8 to decimal', '45% to decimal', 'convert 2/3 to a decimal', '25 to decimal']) { const r = quickRoute(q); expect(r?.kind === 'tool' && r.detected.inputs?.mode === 'bases', q).toBe(false); }
  });
});
