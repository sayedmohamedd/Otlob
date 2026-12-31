import { describe, expect, it } from 'vitest';
import { escalationOf, formatAge, kitchenTicketsSchema, placedOrderSchema } from '../src/index';

describe('escalationOf', () => {
  it('is fresh below the target time', () => {
    expect(escalationOf(299, 300)).toBe('fresh');
  });

  it('is aging at exactly the target time', () => {
    expect(escalationOf(300, 300)).toBe('aging');
    expect(escalationOf(449, 300)).toBe('aging');
  });

  it('is late at one and a half times the target', () => {
    expect(escalationOf(450, 300)).toBe('late');
    expect(escalationOf(9000, 300)).toBe('late');
  });

  it('never escalates a ticket with no target', () => {
    expect(escalationOf(9999, 0)).toBe('fresh');
  });
});

describe('formatAge', () => {
  it('reads as minutes and seconds', () => {
    expect(formatAge(0)).toBe('00:00');
    expect(formatAge(9)).toBe('00:09');
    expect(formatAge(75)).toBe('01:15');
    expect(formatAge(600)).toBe('10:00');
  });

  it('adds the hour when there is one, and never shows a negative age', () => {
    expect(formatAge(3661)).toBe('1:01:01');
    expect(formatAge(-30)).toBe('00:00');
  });
});

describe('kitchen ticket contract', () => {
  it('accepts a ticket the API can produce', () => {
    const parsed = kitchenTicketsSchema.safeParse({
      serverTime: new Date().toISOString(),
      tickets: [
        {
          id: 't1',
          stationId: 's1',
          stationName: 'مشويات',
          tableLabel: '12',
          round: 2,
          status: 'OPEN',
          placedAt: new Date().toISOString(),
          targetPrepSeconds: 420,
          items: [
            {
              id: 'i1',
              orderItemId: 'o1',
              name: 'كفتة',
              quantity: 2,
              note: null,
              status: 'PENDING',
            },
          ],
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  it('rejects a ticket with no items, because an empty ticket is not work', () => {
    const parsed = kitchenTicketsSchema.safeParse({
      serverTime: new Date().toISOString(),
      tickets: [
        {
          id: 't1',
          stationId: 's1',
          stationName: 'مشويات',
          tableLabel: '12',
          round: 1,
          status: 'OPEN',
          placedAt: new Date().toISOString(),
          targetPrepSeconds: 0,
          items: [],
        },
      ],
    });
    expect(parsed.success).toBe(false);
  });
});

describe('placed order contract', () => {
  it('accepts a priced round', () => {
    const parsed = placedOrderSchema.safeParse({
      id: 'o1',
      sessionId: 's1',
      tableLabel: '12',
      round: 1,
      status: 'OPEN',
      needsConfirmation: false,
      placedAt: new Date().toISOString(),
      lines: [
        {
          id: 'l1',
          menuItemId: 'm1',
          name: 'كفتة',
          nameAlt: 'Kofta',
          quantity: 2,
          unitPrice: { amount: 16000, currency: 'EGP' },
          lineTotal: { amount: 32000, currency: 'EGP' },
          modifiers: [],
          note: null,
        },
      ],
      totals: {
        subtotal: { amount: 32000, currency: 'EGP' },
        taxIncluded: { amount: 3930, currency: 'EGP' },
        total: { amount: 32000, currency: 'EGP' },
      },
      tickets: [{ id: 't1', stationId: 's1', stationName: 'مشويات' }],
    });
    expect(parsed.success).toBe(true);
  });
});
