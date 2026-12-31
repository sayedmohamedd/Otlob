import { Injectable } from '@nestjs/common';
import type { TableDisplayStatus, TableRow } from '@dar/contracts';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { PrismaService } from '../prisma/prisma.service';

const OPEN_SESSION_STATUSES = ['OPEN', 'ACTIVE', 'BILL_REQUESTED', 'SETTLED'] as const;

@Injectable()
export class TablesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The floor. The status is derived from the session and its items, never
   * stored, so it cannot disagree with the bill (design 3.2).
   */
  async list(): Promise<TableRow[]> {
    const branch = await this.prisma.branch.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!branch) return [];

    const tables = await this.prisma.restaurantTable.findMany({
      where: { tenantId: branch.tenantId, branchId: branch.id },
      orderBy: [{ sortOrder: 'asc' }],
      include: {
        sessions: {
          where: { status: { in: [...OPEN_SESSION_STATUSES] } },
          orderBy: { openedAt: 'desc' },
          take: 1,
          include: { orders: { include: { items: true } } },
        },
      },
    });

    return tables.map((table) => {
      const session = table.sessions.at(0) ?? null;
      const order = session?.orders.at(0) ?? null;
      const items = order?.items ?? [];
      return {
        id: table.id,
        label: table.label,
        zone: table.zone,
        seats: table.seats,
        status: displayStatus(table.status, session?.status ?? null, items),
        guests: session?.guestCount ?? 0,
        openTotal: order ? { amount: order.totalMinor, currency: 'EGP' as const } : null,
        sessionId: session?.id ?? null,
      };
    });
  }
}

function displayStatus(
  tableStatus: string,
  sessionStatus: string | null,
  items: readonly { status: string }[],
): TableDisplayStatus {
  if (tableStatus === 'OUT_OF_SERVICE') return 'OUT_OF_SERVICE';
  if (!sessionStatus) return 'FREE';
  if (sessionStatus === 'CLOSED' || sessionStatus === 'EXPIRED') return 'CLEANING';
  if (sessionStatus === 'BILL_REQUESTED' || sessionStatus === 'SETTLED') return 'BILL';
  const fired = items.filter((item) =>
    ['FIRED', 'IN_PROGRESS', 'READY', 'SERVED'].includes(item.status),
  );
  if (fired.length === 0) return 'SEATED';
  return fired.every((item) => item.status === 'READY' || item.status === 'SERVED')
    ? 'EATING'
    : 'ORDERED';
}
