import { describe, expect, it, vi } from 'vitest';
import { AvailabilityService } from '../src/availability/availability.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import type { OutboxPublisher } from '../src/events/outbox.publisher';

const scope = { tenantId: 'tenant-1', branchId: 'branch-1' };

interface UpsertArgs {
  readonly where: unknown;
  readonly create: unknown;
  readonly update: { soldOutAt: Date | null; soldOutBy: string | null };
}

function harness(options: { item?: { id: string; nameAr: string; nameEn: string } | null } = {}) {
  const item =
    options.item === undefined ? { id: 'item-1', nameAr: 'طحينة', nameEn: 'Tahini' } : options.item;
  const prisma = {
    menuItem: {
      findMany: vi.fn(async () => [
        {
          id: 'item-1',
          nameAr: 'طحينة',
          nameEn: 'Tahini',
          category: { nameAr: 'مقبلات', nameEn: 'Sides' },
          branchOverrides: [{ soldOutAt: null }],
        },
        {
          id: 'item-2',
          nameAr: 'حمام محشي',
          nameEn: 'Stuffed pigeon',
          category: { nameAr: 'مشاوي', nameEn: 'Grill' },
          branchOverrides: [{ soldOutAt: new Date('2026-12-31T09:00:00.000Z') }],
        },
      ]),
      findFirst: vi.fn(async () =>
        item === null ? null : { ...item, category: { nameAr: 'مقبلات' } },
      ),
    },
    branchMenuItem: { upsert: vi.fn(async (args: UpsertArgs) => args) },
    auditEvent: { create: vi.fn(async () => ({})) },
    outboxEvent: { create: vi.fn(async () => ({})) },
    $transaction: vi.fn(async (operations: Promise<unknown>[]) => Promise.all(operations)),
  };
  const outbox = { publishPending: vi.fn(async () => 1) };
  const service = new AvailabilityService(
    prisma as unknown as PrismaService,
    outbox as unknown as OutboxPublisher,
  );
  return { service, prisma, outbox };
}

describe('AvailabilityService', () => {
  it('reports each dish with the branch override applied', async () => {
    const { service } = harness();
    const availability = await service.list(scope);

    expect(availability.items.map((item) => [item.name, item.soldOut])).toEqual([
      ['طحينة', false],
      ['حمام محشي', true],
    ]);
    expect(availability.menuVersion).toBe(String(Date.parse('2026-12-31T09:00:00.000Z')));
  });

  it('marks a dish sold out, records who did it and tells the branch', async () => {
    const { service, prisma, outbox } = harness();

    const item = await service.setSoldOut(scope, 'item-1', true, null);

    expect(item.soldOut).toBe(true);
    const upsert = prisma.branchMenuItem.upsert.mock.calls[0]?.[0];
    expect(upsert?.where).toEqual({
      branchId_menuItemId: { branchId: 'branch-1', menuItemId: 'item-1' },
    });
    expect(upsert?.update.soldOutAt).toBeInstanceOf(Date);
    expect(prisma.auditEvent.create).toHaveBeenCalledTimes(1);
    expect(prisma.outboxEvent.create).toHaveBeenCalledTimes(1);
    expect(outbox.publishPending).toHaveBeenCalled();
  });

  it('puts a dish back on the menu', async () => {
    const { service, prisma } = harness();

    const item = await service.setSoldOut(scope, 'item-1', false, null);

    expect(item.soldOut).toBe(false);
    expect(item.soldOutAt).toBeNull();
    const upsert = prisma.branchMenuItem.upsert.mock.calls[0]?.[0];
    expect(upsert?.update.soldOutAt).toBeNull();
    expect(upsert?.update.soldOutBy).toBeNull();
  });

  it('refuses a dish that is not on this menu', async () => {
    const { service, prisma } = harness({ item: null });

    await expect(service.setSoldOut(scope, 'nope', true, null)).rejects.toMatchObject({
      response: { code: 'ITEM_NOT_FOUND' },
    });
    expect(prisma.branchMenuItem.upsert).not.toHaveBeenCalled();
  });
});
