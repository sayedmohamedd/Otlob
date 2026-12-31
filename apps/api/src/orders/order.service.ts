import { Injectable, Logger } from '@nestjs/common';
import { money, type PlaceOrderLine, type PlacedOrder } from '@dar/contracts';
import { conflict, notFound } from '../common/domain-error';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { OutboxPublisher } from '../events/outbox.publisher';
import { priceRound } from './order-pricing';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { OrderRepository } from './order.repository';
import type { RoundResult } from './order.types';

const OPEN_SESSION_STATUSES = new Set(['OPEN', 'ACTIVE']);

@Injectable()
export class OrderService {
  private readonly logger = new Logger(OrderService.name);

  constructor(
    private readonly repository: OrderRepository,
    private readonly outbox: OutboxPublisher,
  ) {}

  async placeRound(input: {
    sessionId: string;
    lines: readonly PlaceOrderLine[];
    idempotencyKey: string;
    placedBy: 'CUSTOMER' | 'STAFF';
    placedByUserId: string | null;
    ip: string | null;
  }): Promise<PlacedOrder> {
    const scope = `session:${input.sessionId}:orders`;

    const replayed = await this.repository.findIdempotent(scope, input.idempotencyKey);
    if (replayed) return toPlacedOrder(replayed);

    const session = await this.repository.findSession(input.sessionId);
    if (!session) throw notFound('SESSION_NOT_FOUND', 'That table session does not exist');
    if (!OPEN_SESSION_STATUSES.has(session.status)) {
      throw conflict('SESSION_LOCKED', 'The bill for this table is closed to new orders', {
        status: session.status,
      });
    }

    const items = await this.repository.loadOrderableItems(session, [
      ...new Set(input.lines.map((line) => line.menuItemId)),
    ]);
    const priced = priceRound(items, input.lines);

    try {
      const result = await this.repository.writeRound({
        session,
        lines: priced.lines,
        placedBy: input.placedBy,
        placedByUserId: input.placedByUserId,
        idempotency: { scope, key: input.idempotencyKey },
        ip: input.ip,
      });
      await this.outbox.publishPending();
      return toPlacedOrder(result);
    } catch (error) {
      // A concurrent duplicate rolled back on the idempotency row: answer with
      // the first result instead of cooking the round twice.
      const stored = await this.repository.findIdempotent(scope, input.idempotencyKey);
      if (stored) return toPlacedOrder(stored);
      this.logger.error('Order write failed', error);
      throw error;
    }
  }
}

export function toPlacedOrder(result: RoundResult): PlacedOrder {
  return {
    id: result.orderId,
    sessionId: result.sessionId,
    tableLabel: result.tableLabel,
    round: result.round,
    status: result.status as PlacedOrder['status'],
    needsConfirmation: result.needsConfirmation,
    placedAt: result.placedAt,
    lines: result.lines.map((line) => ({
      id: line.id,
      menuItemId: line.menuItemId,
      name: line.nameAr,
      nameAlt: line.nameEn,
      quantity: line.quantity,
      unitPrice: money(line.unitPriceMinor),
      lineTotal: money(line.lineSubtotalMinor),
      modifiers: line.modifiers.map((modifier) => ({
        optionId: modifier.optionId,
        name: modifier.nameAr,
        priceDelta: money(modifier.priceDeltaMinor),
      })),
      note: line.note,
    })),
    totals: {
      subtotal: money(result.totals.subtotalMinor),
      taxIncluded: money(result.totals.taxMinor),
      total: money(result.totals.totalMinor),
    },
    tickets: [...result.tickets],
  };
}
