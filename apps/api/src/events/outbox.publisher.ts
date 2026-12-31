import { EventEmitter } from 'node:events';
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { PrismaService } from '../prisma/prisma.service';

export interface PublishedEvent {
  readonly id: string;
  readonly topic: string;
  readonly branchId: string | null;
  readonly payload: Record<string, unknown>;
}

const PUBLISH_INTERVAL_MS = 500;
const BATCH = 100;

/**
 * The outbox worker (design 5.2). The write that created the order also wrote an
 * outbox row in the same transaction, so a crash between the save and the
 * broadcast cannot lose a ticket. This worker publishes unpublished rows and
 * marks them, in order, at least once. Consumers are idempotent because an event
 * is an invalidation signal, not a state payload.
 */
@Injectable()
export class OutboxPublisher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxPublisher.name);
  private readonly emitter = new EventEmitter();
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly prisma: PrismaService) {
    this.emitter.setMaxListeners(64);
  }

  onModuleInit(): void {
    this.timer = setInterval(() => void this.publishPending(), PUBLISH_INTERVAL_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.emitter.removeAllListeners();
  }

  subscribe(listener: (event: PublishedEvent) => void): () => void {
    this.emitter.on('event', listener);
    return () => this.emitter.off('event', listener);
  }

  async publishPending(): Promise<number> {
    if (this.running) return 0;
    this.running = true;
    let published = 0;
    try {
      const rows = await this.prisma.outboxEvent.findMany({
        where: { publishedAt: null },
        orderBy: { id: 'asc' },
        take: BATCH,
      });

      for (const row of rows) {
        this.emitter.emit('event', {
          id: String(row.id),
          topic: row.topic,
          branchId: row.branchId,
          payload: (row.payload ?? {}) as Record<string, unknown>,
        } satisfies PublishedEvent);
        await this.prisma.outboxEvent.update({
          where: { id: row.id },
          data: { publishedAt: new Date() },
        });
        published += 1;
      }
    } catch (error) {
      this.logger.error(
        'Outbox publish failed; the rows stay queued and drain on the next tick',
        error,
      );
    } finally {
      this.running = false;
    }
    return published;
  }

  /** Rows after `afterId`, for a client that reconnected with a last event id. */
  async replay(branchId: string, afterId: string | null, limit = 200): Promise<PublishedEvent[]> {
    const rows = await this.prisma.outboxEvent.findMany({
      where: {
        branchId,
        ...(afterId === null || afterId === '' ? {} : { id: { gt: BigInt(afterId) } }),
      },
      orderBy: { id: 'asc' },
      take: limit,
    });
    return rows.map((row) => ({
      id: String(row.id),
      topic: row.topic,
      branchId: row.branchId,
      payload: (row.payload ?? {}) as Record<string, unknown>,
    }));
  }
}
