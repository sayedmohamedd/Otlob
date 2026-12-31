import { describe, expect, it, vi } from 'vitest';
import type { PlaceOrderLine } from '@dar/contracts';
import { OrderService } from '../src/orders/order.service';
import type { OrderRepository, WriteRoundInput } from '../src/orders/order.repository';
import type { OutboxPublisher } from '../src/events/outbox.publisher';
import type { OrderableItem, RoundResult, SessionRow } from '../src/orders/order.types';

const session: SessionRow = {
  id: 'session-1',
  tenantId: 'tenant-1',
  branchId: 'branch-1',
  tableId: 'table-1',
  tableLabel: '12',
  status: 'OPEN',
  timezone: 'Africa/Cairo',
  autoConfirmOrders: true,
  firstOrderAt: null,
};

const item: OrderableItem = {
  id: 'kofta',
  nameAr: 'كفتة مشوية',
  nameEn: 'Grilled kofta',
  basePriceMinor: 16000,
  priceMinor: 16000,
  isAvailable: true,
  soldOut: false,
  prepSeconds: 420,
  stationId: 'grill',
  taxRateBps: 1400,
  groups: [
    {
      id: 'bread',
      nameAr: 'العيش',
      nameEn: 'Bread',
      selectionType: 'SINGLE',
      minSelect: 1,
      maxSelect: 1,
      isRequired: true,
      options: [
        {
          id: 'baladi',
          groupId: 'bread',
          nameAr: 'عيش بلدي',
          nameEn: 'Baladi',
          priceDeltaMinor: 0,
          isAvailable: true,
        },
      ],
    },
  ],
};

const lines: PlaceOrderLine[] = [
  { menuItemId: 'kofta', quantity: 2, note: null, modifierOptionIds: ['baladi'] },
];

function result(overrides: Partial<RoundResult> = {}): RoundResult {
  return {
    orderId: 'order-1',
    sessionId: 'session-1',
    tableLabel: '12',
    round: 1,
    status: 'OPEN',
    needsConfirmation: false,
    placedAt: '2026-12-31T09:00:00.000Z',
    lines: [
      {
        id: 'line-1',
        menuItemId: 'kofta',
        nameAr: 'كفتة مشوية',
        nameEn: 'Grilled kofta',
        quantity: 2,
        unitPriceMinor: 16000,
        lineSubtotalMinor: 32000,
        note: null,
        modifiers: [],
      },
    ],
    totals: { subtotalMinor: 32000, taxMinor: 3930, totalMinor: 32000 },
    tickets: [{ id: 'ticket-1', stationId: 'grill', stationName: 'مشويات' }],
    ...overrides,
  };
}

function harness(
  overrides: {
    session?: SessionRow | null;
    stored?: RoundResult | null;
    written?: RoundResult;
    failWrite?: Error;
  } = {},
) {
  const repository = {
    findIdempotent: vi.fn(async () => overrides.stored ?? null),
    findSession: vi.fn(async () => (overrides.session === undefined ? session : overrides.session)),
    loadOrderableItems: vi.fn(async () => [item]),
    writeRound: vi.fn(async (input: WriteRoundInput) => {
      void input;
      if (overrides.failWrite) throw overrides.failWrite;
      return overrides.written ?? result();
    }),
  };
  const outbox = { publishPending: vi.fn(async () => 1) };
  const service = new OrderService(
    repository as unknown as OrderRepository,
    outbox as unknown as OutboxPublisher,
  );
  return { service, repository, outbox };
}

const base = {
  sessionId: 'session-1',
  lines,
  idempotencyKey: 'key-1',
  placedBy: 'CUSTOMER' as const,
  placedByUserId: null,
  ip: null,
};

describe('OrderService', () => {
  it('prices the round from the menu, writes it and publishes the outbox', async () => {
    const { service, repository, outbox } = harness();

    const order = await service.placeRound(base);

    expect(repository.writeRound).toHaveBeenCalledTimes(1);
    const input = repository.writeRound.mock.calls[0]?.[0];
    expect(input?.lines[0]?.unitPriceMinor).toBe(16000);
    expect(input?.idempotency).toEqual({ scope: 'session:session-1:orders', key: 'key-1' });
    expect(outbox.publishPending).toHaveBeenCalled();
    expect(order.totals.total).toEqual({ amount: 32000, currency: 'EGP' });
    expect(order.tickets).toHaveLength(1);
  });

  it('returns the stored answer for a repeated key without writing again', async () => {
    const stored = result({ orderId: 'order-first' });
    const { service, repository, outbox } = harness({ stored });

    const order = await service.placeRound(base);

    expect(order.id).toBe('order-first');
    expect(repository.writeRound).not.toHaveBeenCalled();
    expect(repository.findSession).not.toHaveBeenCalled();
    expect(outbox.publishPending).not.toHaveBeenCalled();
  });

  it('answers with the first result when a concurrent duplicate rolled back', async () => {
    const stored = result({ orderId: 'order-winner' });
    const repository = {
      findIdempotent: vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(stored),
      findSession: vi.fn(async () => session),
      loadOrderableItems: vi.fn(async () => [item]),
      writeRound: vi.fn(async (input: WriteRoundInput) => {
        void input;
        throw new Error('unique constraint');
      }),
    };
    const service = new OrderService(
      repository as unknown as OrderRepository,
      { publishPending: vi.fn() } as unknown as OutboxPublisher,
    );

    const order = await service.placeRound(base);
    expect(order.id).toBe('order-winner');
  });

  it('refuses a session whose bill is closed', async () => {
    const { service, repository } = harness({ session: { ...session, status: 'BILL_REQUESTED' } });

    await expect(service.placeRound(base)).rejects.toMatchObject({
      response: { code: 'SESSION_LOCKED' },
    });
    expect(repository.writeRound).not.toHaveBeenCalled();
  });

  it('refuses a session that does not exist', async () => {
    const { service } = harness({ session: null });
    await expect(service.placeRound(base)).rejects.toMatchObject({
      response: { code: 'SESSION_NOT_FOUND' },
    });
  });

  it('reports a round that is waiting for staff confirmation', async () => {
    const { service } = harness({ written: result({ needsConfirmation: true, tickets: [] }) });
    const order = await service.placeRound(base);
    expect(order.needsConfirmation).toBe(true);
    expect(order.tickets).toEqual([]);
  });
});
