import { Body, Controller, Get, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { KitchenEvent, KitchenStation, KitchenTicket, KitchenTickets } from '@dar/contracts';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { DeviceGuard } from '../auth/device.guard';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { KitchenService } from './kitchen.service';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { OutboxPublisher } from '../events/outbox.publisher';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { PrintService } from '../printing/print.service';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { PrismaService } from '../prisma/prisma.service';
import { activeBranchScope } from '../common/scope';
import { z } from 'zod';

const stationQuerySchema = z.object({ station: z.string().uuid() });
const streamQuerySchema = z.object({
  station: z.string().uuid(),
  token: z.string().min(1).optional(),
  lastEventId: z.string().optional(),
});
const decideSchema = z.object({ status: z.enum(['STARTED', 'READY']) });

const HEARTBEAT_MS = 15_000;

@Controller('v1/kitchen')
@UseGuards(DeviceGuard)
export class KitchenController {
  constructor(
    private readonly kitchen: KitchenService,
    private readonly outbox: OutboxPublisher,
    private readonly printing: PrintService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('stations')
  async stations(): Promise<{ stations: KitchenStation[] }> {
    return { stations: await this.kitchen.stations() };
  }

  @Get('tickets')
  async tickets(
    @Query(new ZodValidationPipe(stationQuerySchema)) query: { station: string },
  ): Promise<KitchenTickets> {
    return this.kitchen.list(query.station);
  }

  @Post('tickets/:ticketId/start')
  async start(@Param('ticketId') ticketId: string): Promise<KitchenTicket> {
    return this.kitchen.startTicket(ticketId);
  }

  @Post('tickets/:ticketId/ready')
  async ready(@Param('ticketId') ticketId: string): Promise<KitchenTicket> {
    return this.kitchen.readyTicket(ticketId);
  }

  @Post('tickets/:ticketId/bump')
  async bump(@Param('ticketId') ticketId: string): Promise<KitchenTicket> {
    return this.kitchen.bumpTicket(ticketId, null);
  }

  /** Paper can be re-run for any ticket, however many times. */
  @Post('tickets/:ticketId/reprint')
  async reprint(@Param('ticketId') ticketId: string) {
    return this.printing.enqueueReprint(await activeBranchScope(this.prisma), ticketId);
  }

  @Post('tickets/:ticketId/items/:itemId')
  async item(
    @Param('ticketId') ticketId: string,
    @Param('itemId') itemId: string,
    @Body(new ZodValidationPipe(decideSchema)) body: { status: 'STARTED' | 'READY' },
  ): Promise<KitchenTicket> {
    return this.kitchen.setItem(ticketId, itemId, body.status);
  }

  /**
   * Server-sent events: the outbox worker's published rows, filtered to this
   * station. `Last-Event-ID` replays what the screen missed while it was
   * disconnected, so a dropped socket costs nothing (design 5.3).
   */
  @Get('stream')
  async stream(
    @Query(new ZodValidationPipe(streamQuerySchema))
    query: { station: string; token?: string; lastEventId?: string },
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const scope = await this.kitchen.stationBranch(query.station);
    const lastId = headerValue(request.headers['last-event-id']) ?? query.lastEventId ?? null;

    reply.hijack();
    const raw = reply.raw;
    raw.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
      'access-control-allow-origin': headerValue(request.headers.origin) ?? '*',
      vary: 'origin',
    });
    raw.write(': connected\n\n');

    const send = (event: KitchenEvent, id: string): void => {
      raw.write(`id: ${id}\nevent: ticket\ndata: ${JSON.stringify(event)}\n\n`);
    };

    for (const event of await this.outbox.replay(scope.branchId, lastId)) {
      const parsed = asKitchenEvent(event.payload);
      if (parsed && parsed.stationId === query.station) send(parsed, event.id);
    }

    const unsubscribe = this.outbox.subscribe((event) => {
      const parsed = asKitchenEvent(event.payload);
      if (!parsed || parsed.stationId !== query.station) return;
      send(parsed, event.id);
    });

    const heartbeat = setInterval(() => raw.write(': ping\n\n'), HEARTBEAT_MS);
    const close = (): void => {
      clearInterval(heartbeat);
      unsubscribe();
      raw.end();
    };
    request.raw.on('close', close);
    request.raw.on('error', close);
  }
}

function headerValue(value: string | string[] | undefined): string | null {
  if (typeof value === 'string' && value.length > 0) return value;
  return null;
}

export function asKitchenEvent(payload: Record<string, unknown>): KitchenEvent | null {
  const type = payload.type;
  if (type !== 'ticket.created' && type !== 'ticket.updated' && type !== 'order.placed')
    return null;
  const ticketId = typeof payload.ticketId === 'string' ? payload.ticketId : null;
  const stationId = typeof payload.stationId === 'string' ? payload.stationId : null;
  return { type, ticketId, stationId };
}
