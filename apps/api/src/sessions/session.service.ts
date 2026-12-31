import { createHash, randomInt } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { TableSessionView } from '@dar/contracts';
import { notFound } from '../common/domain-error';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { PrismaService } from '../prisma/prisma.service';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { SessionTokenService } from '../auth/session-token.service';

const OPEN_STATUSES = ['OPEN', 'ACTIVE', 'BILL_REQUESTED', 'SETTLED'] as const;

@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: SessionTokenService,
  ) {}

  /**
   * A scanned QR code resolves to the table's open session, or opens one when
   * the table is free (design 3.1). A guest who scans a table that is already
   * seated joins that bill instead of starting a second one.
   */
  async resolve(qrToken: string): Promise<TableSessionView> {
    const table = await this.prisma.restaurantTable.findFirst({
      where: { qrTokenHash: hashToken(qrToken), status: 'ACTIVE', branch: { isActive: true } },
      include: { branch: true },
    });
    if (!table) throw notFound('TABLE_NOT_FOUND', 'That table code is not valid at this branch');

    const existing = await this.prisma.tableSession.findFirst({
      where: { tableId: table.id, status: { in: [...OPEN_STATUSES] } },
      orderBy: { openedAt: 'desc' },
    });

    const session =
      existing ??
      (await this.prisma.tableSession.create({
        data: {
          tenantId: table.tenantId,
          branchId: table.branchId,
          tableId: table.id,
          code: String(randomInt(1000, 9999)),
          openedBy: 'CUSTOMER',
          status: 'OPEN',
        },
      }));

    return {
      id: session.id,
      tableId: table.id,
      tableLabel: table.label,
      status: session.status,
      code: session.code,
      guestCount: session.guestCount,
      openedAt: session.openedAt.toISOString(),
      needsConfirmation: !table.branch.autoConfirmOrders,
      token: this.tokens.issue(session.id),
    };
  }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
