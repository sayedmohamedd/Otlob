import { Injectable } from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { PrismaService } from '../prisma/prisma.service';
import type { CategoryRow, MenuSnapshot, ModifierGroupRow } from './menu.types';

export interface MenuScope {
  readonly tenantId: string;
  readonly branchId: string;
}

/**
 * Every query here is scoped by a tenant id that came from the server, never
 * from the request body (system design 1.5). The scope is a required argument,
 * so a query without one is a type error rather than a data leak.
 */
@Injectable()
export class MenuRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findBranchByQrToken(qrTokenHash: string): Promise<MenuSnapshot | null> {
    const table = await this.prisma.restaurantTable.findFirst({
      where: { qrTokenHash, status: 'ACTIVE', branch: { isActive: true } },
      include: { branch: { include: { tenant: true } } },
    });
    if (!table) return null;

    const scope: MenuScope = { tenantId: table.tenantId, branchId: table.branchId };
    const [categories, latestUpdate] = await Promise.all([
      this.loadCategories(scope),
      this.loadLatestUpdate(scope),
    ]);

    return {
      branch: {
        id: table.branch.id,
        name: table.branch.name,
        timezone: table.branch.timezone,
        tenantId: table.tenantId,
        tenantName: table.branch.tenant.name,
        currency: 'EGP',
      },
      table: { label: table.label, seats: table.seats, zone: table.zone },
      categories,
      latestUpdate,
    };
  }

  async findDefaultBranch(): Promise<MenuSnapshot | null> {
    const branch = await this.prisma.branch.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
      include: { tenant: true },
    });
    if (!branch) return null;

    const scope: MenuScope = { tenantId: branch.tenantId, branchId: branch.id };
    const [categories, latestUpdate] = await Promise.all([
      this.loadCategories(scope),
      this.loadLatestUpdate(scope),
    ]);

    return {
      branch: {
        id: branch.id,
        name: branch.name,
        timezone: branch.timezone,
        tenantId: branch.tenantId,
        tenantName: branch.tenant.name,
        currency: 'EGP',
      },
      table: null,
      categories,
      latestUpdate,
    };
  }

  private async loadCategories(scope: MenuScope): Promise<readonly CategoryRow[]> {
    const rows = await this.prisma.category.findMany({
      where: {
        tenantId: scope.tenantId,
        isActive: true,
        OR: [{ branchId: null }, { branchId: scope.branchId }],
      },
      orderBy: [{ sortOrder: 'asc' }, { nameAr: 'asc' }],
      include: {
        menuItems: {
          where: { isActive: true },
          orderBy: [{ sortOrder: 'asc' }, { nameAr: 'asc' }],
          include: {
            branchOverrides: { where: { branchId: scope.branchId } },
            modifierGroups: {
              orderBy: { sortOrder: 'asc' },
              include: {
                group: {
                  include: { options: { orderBy: { sortOrder: 'asc' } } },
                },
              },
            },
          },
        },
      },
    });

    return rows.map((category) => ({
      id: category.id,
      nameAr: category.nameAr,
      nameEn: category.nameEn,
      items: category.menuItems.map((item) => {
        const override = item.branchOverrides.at(0);
        const modifierGroups: ModifierGroupRow[] = item.modifierGroups.map((link) => ({
          id: link.group.id,
          nameAr: link.group.nameAr,
          nameEn: link.group.nameEn,
          selectionType: link.group.selectionType,
          minSelect: link.minSelectOverride ?? link.group.minSelect,
          maxSelect: link.maxSelectOverride ?? link.group.maxSelect,
          isRequired: link.isRequiredOverride ?? link.group.isRequired,
          options: link.group.options.map((option) => ({
            id: option.id,
            nameAr: option.nameAr,
            nameEn: option.nameEn,
            priceDeltaMinor: option.priceDeltaMinor,
            isDefault: option.isDefault,
            isAvailable: option.isAvailable,
          })),
        }));

        return {
          id: item.id,
          nameAr: item.nameAr,
          nameEn: item.nameEn,
          descriptionAr: item.descriptionAr,
          descriptionEn: item.descriptionEn,
          basePriceMinor: item.basePriceMinor,
          priceOverrideMinor: override?.priceMinor ?? null,
          prepSeconds: item.prepSeconds,
          weightGrams: item.weightGrams,
          calories: item.calories,
          heatLevel: item.heatLevel,
          isAvailable: override?.isAvailable ?? true,
          soldOutAt: override?.soldOutAt ?? null,
          modifierGroups,
        };
      }),
    }));
  }

  private async loadLatestUpdate(scope: MenuScope): Promise<Date> {
    const newest = await this.prisma.menuItem.findFirst({
      where: { tenantId: scope.tenantId },
      orderBy: { updatedAt: 'desc' },
      select: { updatedAt: true },
    });
    return newest?.updatedAt ?? new Date(0);
  }
}
