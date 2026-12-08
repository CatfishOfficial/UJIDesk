import { describe, expect, it } from 'vitest';
import { CARD_BACK, CARD_H, CARD_W, CHIP_STACK_H, CHIP_W, CT_H, CT_W, LAMPS, SPOTS, bannerRows, cardFace, chipCount, chipStack, paintTable } from './cardTable';
import { shuffledDeck } from './casino';
import { textWidth } from './casinoPixels';

const size = (rows: string[]) => ({ w: Math.max(...rows.map((r) => r.length)), h: rows.length, even: rows.every((r) => r.length === rows[0].length) });

describe('the card table’s art', () => {
  it('draws all 52 faces, and the back, at card size', () => {
    for (const card of shuffledDeck()) {
      const face = cardFace(card);
      expect(size(face.rows)).toEqual({ w: CARD_W, h: CARD_H, even: true });
      // The rank and suit are on it, in the suit's colour.
      expect(face.rows.join('')).toContain('i');
    }
    expect(size(CARD_BACK.rows)).toEqual({ w: CARD_W, h: CARD_H, even: true });
  });

  it('stacks chips up to six, always the same height', () => {
    expect(chipCount(1)).toBe(1);
    expect(chipCount(50)).toBe(4);
    expect(chipCount(1_000_000)).toBe(6);
    for (const n of [1, 3, 6, 9]) expect(size(chipStack(n))).toEqual({ w: CHIP_W, h: CHIP_STACK_H, even: true });
  });

  it('fits every banner on the table', () => {
    for (const word of ['HIGHER!', 'LOWER!', 'SAME!', 'PUSH', 'WRONG', '3 IN A ROW!']) {
      const rows = bannerRows(word);
      expect(size(rows).w).toBe(textWidth(word) + 8);
      expect(size(rows).w).toBeLessThan(CT_W - 20);
    }
  });

  it('keeps the cards and lamps on the felt, clear of each other', () => {
    const felt = { x0: 9, y0: 9, x1: CT_W - 10, y1: CT_H - 10 };
    const boxes = Object.values(SPOTS).map((s) => ({ x0: s.x, y0: s.y, x1: s.x + CARD_W - 1, y1: s.y + CARD_H - 1 }));
    for (const b of boxes) {
      expect(b.x0).toBeGreaterThanOrEqual(felt.x0);
      expect(b.y0).toBeGreaterThanOrEqual(felt.y0);
      expect(b.x1).toBeLessThanOrEqual(felt.x1);
      expect(b.y1).toBeLessThanOrEqual(felt.y1);
    }
    for (let i = 0; i < boxes.length; i++)
      for (let j = i + 1; j < boxes.length; j++) {
        const [a, b] = [boxes[i], boxes[j]];
        expect(a.x1 < b.x0 || b.x1 < a.x0 || a.y1 < b.y0 || b.y1 < a.y0).toBe(true);
      }
    for (const l of LAMPS) expect(boxes.some((b) => l.x >= b.x0 - 4 && l.x <= b.x1 + 4 && l.y >= b.y0 - 4 && l.y <= b.y1 + 4)).toBe(false);
    expect(paintTable().length).toBe(CT_W * CT_H * 4);
  });
});
