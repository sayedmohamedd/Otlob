import { Injectable } from '@nestjs/common';
import type { MenuAvailability, MenuAvailabilityItem } from '@dar/contracts';
import { notFound } from '../common/domain-error';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { OutboxPublisher } from '../events/outbox.publisher';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { PrismaService } from '../prisma/prisma.service';

export interface Scope {
  readonly tenantId: string;
  readonly branchId: string;
}

/**
 * Sold out, and back on again. The write is one row in `branch_menu_item` plus
 * an audit row and an outbox row, because a dish going off the menu is a
 * decision someone made and the guest's phone should hear about it.
 */
@Injectable()
export class AvailabilityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxPublisher,
  ) {}

  async list(scope: Scope): Promise<MenuAvailability> {
    const items = await this.prisma.menuItem.findMany({
      where: { tenantId: scope.tenantId, isActive: true },
      orderBy: [{ category: { sortOrder: 'asc' } }, { sortOrder: 'asc' }],
      include: {
        category: { select: { nameAr: true, nameEn: true } },
        branchOverrides: { where: { branchId: scope.branchId } },
      },
    });

    return {
      serverTime: new Date().toISOString(),
      menuVersion: versionOf(items),
      items: items.map((item) => {
        const override = item.branchOverrides.at(0);
        return {
          id: item.id,
          name: item.nameAr,
          nameAlt: item.nameEn,
          category: item.category.nameAr,
          soldOut: (override?.soldOutAt ?? null) !== null,
          soldOutAt: override?.soldOutAt?.toISOString() ?? null,
        } satisfies MenuAvailabilityItem;
      }),
    };
  }

  async setSoldOut(
    scope: Scope,
    menuItemId: string,
    soldOut: boolean,
    actorUserId: string | null,
  ): Promise<MenuAvailabilityItem> {
    const item = await this.prisma.menuItem.findFirst({
      where: { id: menuItemId, tenantId: scope.tenantId },
      include: { category: { select: { nameAr: true } } },
    });
    if (!item) throw notFound('ITEM_NOT_FOUND', 'That dish is not on this menu');

    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.branchMenuItem.upsert({
        where: { branchId_menuItemId: { branchId: scope.branchId, menuItemId } },
        create: {
          tenantId: scope.tenantId,
          branchId: scope.branchId,
          menuItemId,
          isAvailable: true,
          soldOutAt: soldOut ? now : null,
          soldOutBy: soldOut ? actorUserId : null,
        },
        update: {
          soldOutAt: soldOut ? now : null,
          soldOutBy: soldOut ? actorUserId : null,
        },
      }),
      this.prisma.auditEvent.create({
        data: {
          tenantId: scope.tenantId,
          branchId: scope.branchId,
          actorType: actorUserId === null ? 'DEVICE' : 'USER',
          actorId: actorUserId,
          action: soldOut ? 'menu_item.sold_out' : 'menu_item.back_on',
          entityType: 'menu_item',
          entityId: menuItemId,
          before: { soldOut: !soldOut },
          after: { soldOut },
        },
      }),
      this.prisma.outboxEvent.create({
        data: {
          tenantId: scope.tenantId,
          branchId: scope.branchId,
          topic: 'availability.updated',
          payload: { type: 'availability.updated', menuItemId, soldOut },
        },
      }),
    ]);

    await this.outbox.publishPending();

    return {
      id: item.id,
      name: item.nameAr,
      nameAlt: item.nameEn,
      category: item.category.nameAr,
      soldOut,
      soldOutAt: soldOut ? now.toISOString() : null,
    };
  }
}

/** The newest availability change on this branch, as a cache-busting version. */
function versionOf(
  items: readonly { branchOverrides: readonly { soldOutAt: Date | null }[] }[],
): string {
  let newest = 0;
  for (const item of items) {
    for (const override of item.branchOverrides) {
      const at = override.soldOutAt?.getTime() ?? 0;
      if (at > newest) newest = at;
    }
  }
  return String(newest);
}
