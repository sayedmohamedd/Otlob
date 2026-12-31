import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/index.js';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { PrismaService } from '../prisma/prisma.service';
import type { OrderableItem, PricedLine, RoundResult, SessionRow } from './order.types';

export interface Scope {
  readonly tenantId: string;
  readonly branchId: string;
}

export interface WriteRoundInput {
  readonly session: SessionRow;
  readonly lines: readonly PricedLine[];
  readonly placedBy: 'CUSTOMER' | 'STAFF';
  readonly placedByUserId: string | null;
  readonly idempotency: { readonly scope: string; readonly key: string };
  readonly ip: string | null;
}

/**
 * The write is one transaction, and it has to hold: a partial write would put
 * food in the kitchen with no order, or an order with no ticket. The budget is
 * generous because the local development database is Postgres in WebAssembly and
 * a round of inserts there is slower than a real server by an order of magnitude.
 */
const TRANSACTION_OPTIONS = { maxWait: 15_000, timeout: 20_000 } as const;

@Injectable()
export class OrderRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findSession(sessionId: string): Promise<SessionRow | null> {
    const session = await this.prisma.tableSession.findUnique({
      where: { id: sessionId },
      include: { table: true, branch: true },
    });
    if (!session) return null;
    return {
      id: session.id,
      tenantId: session.tenantId,
      branchId: session.branchId,
      tableId: session.tableId,
      tableLabel: session.table.label,
      status: session.status,
      timezone: session.branch.timezone,
      autoConfirmOrders: session.branch.autoConfirmOrders,
      firstOrderAt: session.firstOrderAt,
    };
  }

  /** The menu rows the round is priced from, with branch overrides applied. */
  async loadOrderableItems(scope: Scope, ids: readonly string[]): Promise<OrderableItem[]> {
    const items = await this.prisma.menuItem.findMany({
      where: { id: { in: [...ids] }, tenantId: scope.tenantId, isActive: true },
      include: {
        taxRate: true,
        branchOverrides: { where: { branchId: scope.branchId } },
        modifierGroups: {
          orderBy: { sortOrder: 'asc' },
          include: {
            group: { include: { options: { orderBy: { sortOrder: 'asc' } } } },
          },
        },
      },
    });

    return items.map((item) => {
      const override = item.branchOverrides.at(0);
      return {
        id: item.id,
        nameAr: item.nameAr,
        nameEn: item.nameEn,
        basePriceMinor: item.basePriceMinor,
        priceMinor: override?.priceMinor ?? item.basePriceMinor,
        isAvailable: override?.isAvailable ?? true,
        soldOut: (override?.soldOutAt ?? null) !== null,
        prepSeconds: item.prepSeconds,
        stationId: item.stationId,
        taxRateBps: item.taxRate?.rateBps ?? 0,
        groups: item.modifierGroups.map((link) => ({
          id: link.group.id,
          nameAr: link.group.nameAr,
          nameEn: link.group.nameEn,
          selectionType: link.group.selectionType,
          minSelect: link.minSelectOverride ?? link.group.minSelect,
          maxSelect: link.maxSelectOverride ?? link.group.maxSelect,
          isRequired: link.isRequiredOverride ?? link.group.isRequired,
          options: link.group.options.map((option) => ({
            id: option.id,
            groupId: link.group.id,
            nameAr: option.nameAr,
            nameEn: option.nameEn,
            priceDeltaMinor: option.priceDeltaMinor,
            isAvailable: option.isAvailable,
          })),
        })),
      } satisfies OrderableItem;
    });
  }

  /**
   * A dish with no station still has to reach a screen, so it goes to the first
   * one. It takes the transaction client on purpose: asking the pool for a
   * second connection while a transaction holds the only one is a deadlock.
   */
  async fallbackStationId(tx: Prisma.TransactionClient, scope: Scope): Promise<string | null> {
    const station = await tx.station.findFirst({
      where: { tenantId: scope.tenantId, branchId: scope.branchId },
      orderBy: { sortOrder: 'asc' },
      select: { id: true },
    });
    return station?.id ?? null;
  }

  async findIdempotent(scope: string, key: string): Promise<RoundResult | null> {
    const row = await this.prisma.idempotencyKey.findUnique({
      where: { scope_key: { scope, key } },
    });
    return row ? (row.response as unknown as RoundResult) : null;
  }

  /**
   * One transaction writes the order, its lines and modifiers, the kitchen
   * tickets and the outbox rows (design 5.2). Either all of it lands or none of
   * it does, so the kitchen can never miss food that was ordered.
   */
  async writeRound(input: WriteRoundInput): Promise<RoundResult> {
    const { session } = input;

    return this.prisma.$transaction(async (tx) => {
      // One round at a time per session, even if the guest double taps.
      await tx.$queryRaw`SELECT id FROM table_session WHERE id = ${session.id}::uuid FOR UPDATE`;

      const openOrder = await tx.order.findFirst({
        where: { sessionId: session.id, status: 'OPEN' },
      });
      const order =
        openOrder ??
        (await tx.order.create({
          data: {
            tenantId: session.tenantId,
            branchId: session.branchId,
            sessionId: session.id,
            tableId: session.tableId,
            status: 'OPEN',
            currency: 'EGP',
          },
        }));

      const highest = await tx.orderItem.aggregate({
        where: { orderId: order.id },
        _max: { round: true },
      });
      const round = (highest._max.round ?? 0) + 1;

      const fire = session.autoConfirmOrders || session.firstOrderAt !== null;
      const now = new Date();
      const fallbackStationId = await this.fallbackStationId(tx, session);
      const created = [];

      for (const line of input.lines) {
        const row = await tx.orderItem.create({
          data: {
            tenantId: session.tenantId,
            orderId: order.id,
            menuItemId: line.menuItemId,
            nameSnapshotEn: line.nameEn,
            nameSnapshotAr: line.nameAr,
            unitPriceMinor: line.unitPriceMinor,
            quantity: line.quantity,
            lineSubtotalMinor: line.lineSubtotalMinor,
            lineTaxMinor: line.lineTaxMinor,
            modifiersTotalMinor: line.modifiersTotalMinor,
            note: line.note,
            stationId: line.stationId ?? fallbackStationId,
            round,
            status: fire ? 'FIRED' : 'PLACED',
            placedBy: input.placedBy,
            placedByUserId: input.placedByUserId,
            placedAt: now,
            targetPrepSeconds: line.targetPrepSeconds,
            ...(fire ? { firedAt: now } : {}),
            modifiers: {
              create: line.modifiers.map((modifier) => ({
                tenantId: session.tenantId,
                modifierOptionId: modifier.optionId,
                groupNameSnapshot: modifier.groupNameAr,
                optionNameSnapshotEn: modifier.nameEn,
                optionNameSnapshotAr: modifier.nameAr,
                priceDeltaMinor: modifier.priceDeltaMinor,
                quantity: 1,
              })),
            },
          },
        });
        created.push({ id: row.id, stationId: row.stationId, line });
      }

      const tickets: { id: string; stationId: string; stationName: string }[] = [];
      if (fire) {
        const byStation = new Map<string, typeof created>();
        for (const item of created) {
          const stationId = item.stationId ?? fallbackStationId;
          if (!stationId) continue;
          const bucket = byStation.get(stationId) ?? [];
          bucket.push(item);
          byStation.set(stationId, bucket);
        }

        for (const [stationId, items] of byStation) {
          const ticket = await tx.kitchenTicket.create({
            data: {
              tenantId: session.tenantId,
              branchId: session.branchId,
              stationId,
              orderId: order.id,
              tableLabel: session.tableLabel,
              round,
              status: 'OPEN',
              createdAt: now,
              items: {
                create: items.map((item) => ({
                  tenantId: session.tenantId,
                  orderItemId: item.id,
                  nameSnapshot: item.line.nameAr,
                  quantity: item.line.quantity,
                  note: item.line.note,
                  targetPrepSeconds: item.line.targetPrepSeconds,
                  status: 'PENDING',
                })),
              },
            },
            include: { station: { select: { name: true, printerId: true } } },
          });
          tickets.push({ id: ticket.id, stationId, stationName: ticket.station.name });
          // Paper is the safety net under the screen (design 7.1). The job is
          // queued in the same transaction as the ticket, so a printed ticket
          // can never describe food the kitchen was not told about.
          await tx.printJob.create({
            data: {
              tenantId: session.tenantId,
              branchId: session.branchId,
              printerId: ticket.station.printerId,
              kind: 'KITCHEN_TICKET',
              status: 'QUEUED',
              payload: {
                ticketId: ticket.id,
                station: ticket.station.name,
                tableLabel: session.tableLabel,
                round,
                placedAt: now.toISOString(),
                timezone: session.timezone,
                items: items.map((item) => ({
                  quantity: item.line.quantity,
                  name: item.line.nameAr,
                  nameAlt: item.line.nameEn,
                  note: item.line.note,
                  modifiers: item.line.modifiers.map((modifier) => ({
                    group: modifier.groupNameAr,
                    groupAlt: modifier.groupNameEn,
                    name: modifier.nameAr,
                    nameAlt: modifier.nameEn,
                  })),
                })),
              },
            },
          });
          await tx.outboxEvent.create({
            data: {
              tenantId: session.tenantId,
              branchId: session.branchId,
              topic: 'ticket.created',
              payload: { type: 'ticket.created', ticketId: ticket.id, stationId },
            },
          });
        }
      }

      await tx.order.update({
        where: { id: order.id },
        data: {
          subtotalMinor: {
            increment: input.lines.reduce((sum, line) => sum + line.lineSubtotalMinor, 0),
          },
          taxMinor: { increment: input.lines.reduce((sum, line) => sum + line.lineTaxMinor, 0) },
          totalMinor: {
            increment: input.lines.reduce((sum, line) => sum + line.lineSubtotalMinor, 0),
          },
          version: { increment: 1 },
        },
      });
      const totals = await tx.order.findUniqueOrThrow({ where: { id: order.id } });

      if (fire && session.status === 'OPEN') {
        await tx.tableSession.update({
          where: { id: session.id },
          data: { status: 'ACTIVE', firstOrderAt: now },
        });
      }

      await tx.outboxEvent.create({
        data: {
          tenantId: session.tenantId,
          branchId: session.branchId,
          topic: 'order.placed',
          payload: {
            type: 'order.placed',
            ticketId: null,
            stationId: null,
            orderId: order.id,
            round,
          },
        },
      });

      await tx.auditEvent.create({
        data: {
          tenantId: session.tenantId,
          branchId: session.branchId,
          actorType: input.placedBy === 'CUSTOMER' ? 'CUSTOMER' : 'USER',
          actorId: input.placedByUserId,
          action: fire ? 'order.round_fired' : 'order.round_placed',
          entityType: 'order',
          entityId: order.id,
          after: { round, subtotalMinor: totals.subtotalMinor, tickets: tickets.length },
          ip: input.ip,
        },
      });

      const result: RoundResult = {
        orderId: order.id,
        sessionId: session.id,
        tableLabel: session.tableLabel,
        round,
        status: totals.status,
        needsConfirmation: !fire,
        placedAt: now.toISOString(),
        lines: created.map((item) => ({
          id: item.id,
          menuItemId: item.line.menuItemId,
          nameAr: item.line.nameAr,
          nameEn: item.line.nameEn,
          quantity: item.line.quantity,
          unitPriceMinor: item.line.unitPriceMinor,
          lineSubtotalMinor: item.line.lineSubtotalMinor,
          note: item.line.note,
          modifiers: item.line.modifiers.map((modifier) => ({
            optionId: modifier.optionId,
            nameAr: modifier.nameAr,
            nameEn: modifier.nameEn,
            priceDeltaMinor: modifier.priceDeltaMinor,
          })),
        })),
        totals: {
          subtotalMinor: totals.subtotalMinor,
          taxMinor: totals.taxMinor,
          totalMinor: totals.totalMinor,
        },
        tickets,
      };

      // Written last and inside the same transaction: a retried submit rolls
      // back on this row and returns the answer the first one stored.
      await tx.idempotencyKey.create({
        data: {
          scope: input.idempotency.scope,
          key: input.idempotency.key,
          response: result as unknown as Prisma.InputJsonValue,
        },
      });

      return result;
    }, TRANSACTION_OPTIONS);
  }
}
