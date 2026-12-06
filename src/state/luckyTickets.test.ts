import { describe, expect, it } from 'vitest';
import { OFF_HOURS_TICKET_PRICE, TICKET_PRICE } from '../game/ship';

// The store places windows in a viewport; a plain object is enough here.
(globalThis as { window?: unknown }).window ??= { innerWidth: 1280, innerHeight: 800, setTimeout, clearTimeout };
const { initialProgress, useWorkspace } = await import('./store');

describe('lucky tickets (bought at the other-time-of-day price)', () => {
  it('are marked when bought at the higher price, and used first', () => {
    useWorkspace.setState({ progress: { ...initialProgress, tokens: 500 } });
    const ws = useWorkspace.getState();
    ws.buyTicket('night', TICKET_PRICE);
    ws.buyTicket('night', OFF_HOURS_TICKET_PRICE);
    let p = useWorkspace.getState().progress;
    expect(p.tickets.night).toBe(2);
    expect(p.lucky.night).toBe(1);
    expect(p.tokens).toBe(500 - TICKET_PRICE - OFF_HOURS_TICKET_PRICE);
    expect(ws.redeemTicket('night')).toBe('lucky');
    expect(ws.redeemTicket('night')).toBe('plain');
    expect(ws.redeemTicket('night')).toBe(false);
    p = useWorkspace.getState().progress;
    expect(p.lucky.night).toBe(0);
    expect(p.trips).toBe(2);
  });

  it("can't be bought without the tokens", () => {
    useWorkspace.setState({ progress: { ...initialProgress, tokens: 60 } });
    expect(useWorkspace.getState().buyTicket('day', OFF_HOURS_TICKET_PRICE)).toBe(false);
    expect(useWorkspace.getState().progress.lucky.day).toBe(0);
  });
});
