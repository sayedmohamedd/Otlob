import { Injectable } from '@nestjs/common';
import type { KitchenStation, KitchenTicket } from '@dar/contracts';
import { conflict, notFound } from '../common/domain-error';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { OutboxPublisher } from '../events/outbox.publisher';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { PrismaService } from '../prisma/prisma.service';

const LIVE_STATUSES = ['OPEN', 'IN_PROGRESS', 'READY'] as const;

/** What a modifier looks like on the screen: the same pair the paper prints. */
const MODIFIER_SELECT = {
  groupNameSnapshot: true,
  optionNameSnapshotAr: true,
  optionNameSnapshotEn: true,
} as const;

type TicketRow = Awaited<ReturnType<KitchenService['loadTicket']>>;

@Injectable()
export class KitchenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxPublisher,
  ) {}

  async stations(): Promise<KitchenStation[]> {
    const stations = await this.prisma.station.findMany({
      orderBy: { sortOrder: 'asc' },
      include: { tickets: { where: { status: { in: [...LIVE_STATUSES] } }, select: { id: true } } },
    });
    return stations.map((station) => ({
      id: station.id,
      name: station.name,
      openTickets: station.tickets.length,
    }));
  }

  /** Every ticket still on the board for one station, oldest first. */
  async list(stationId: string): Promise<{ serverTime: string; tickets: KitchenTicket[] }> {
    const station = await this.requireStation(stationId);
    const tickets = await this.prisma.kitchenTicket.findMany({
      where: { stationId, status: { in: [...LIVE_STATUSES] } },
      orderBy: [{ createdAt: 'asc' }, { round: 'asc' }],
      include: {
        station: { select: { name: true } },
        items: {
          orderBy: { nameSnapshot: 'asc' },
          include: { orderItem: { select: { modifiers: { select: MODIFIER_SELECT } } } },
        },
      },
    });

    return {
      serverTime: new Date().toISOString(),
      tickets: tickets.map((ticket) => toView(ticket, station.name)),
    };
  }

  async stationBranch(stationId: string): Promise<{ tenantId: string; branchId: string }> {
    const station = await this.requireStation(stationId);
    return { tenantId: station.tenantId, branchId: station.branchId };
  }

  async startTicket(ticketId: string): Promise<KitchenTicket> {
    const ticket = await this.requireTicket(ticketId);
    if (ticket.status === 'BUMPED')
      throw conflict('TICKET_STATE_INVALID', 'That ticket is already bumped');
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.kitchenTicket.update({
        where: { id: ticketId },
        data: {
          status: ticket.status === 'READY' ? 'READY' : 'IN_PROGRESS',
          startedAt: ticket.startedAt ?? now,
        },
      }),
      this.prisma.kitchenTicketItem.updateMany({
        where: { ticketId, status: 'PENDING' },
        data: { status: 'STARTED', startedAt: now },
      }),
      this.prisma.orderItem.updateMany({
        where: { ticketItems: { some: { ticketId } }, status: 'FIRED' },
        data: { status: 'IN_PROGRESS' },
      }),
    ]);
    return this.after(ticketId);
  }

  async readyTicket(ticketId: string): Promise<KitchenTicket> {
    const ticket = await this.requireTicket(ticketId);
    if (ticket.status === 'BUMPED')
      throw conflict('TICKET_STATE_INVALID', 'That ticket is already bumped');
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.kitchenTicket.update({
        where: { id: ticketId },
        data: { status: 'READY', startedAt: ticket.startedAt ?? now, readyAt: now },
      }),
      this.prisma.kitchenTicketItem.updateMany({
        where: { ticketId, status: { in: ['PENDING', 'STARTED'] } },
        data: { status: 'READY', readyAt: now },
      }),
      this.prisma.orderItem.updateMany({
        where: { ticketItems: { some: { ticketId } }, status: { in: ['FIRED', 'IN_PROGRESS'] } },
        data: { status: 'READY', readyAt: now },
      }),
    ]);
    return this.after(ticketId);
  }

  /** Bump: clear the ticket from the board. The record stays, the screen forgets it. */
  async bumpTicket(ticketId: string, userId: string | null): Promise<KitchenTicket> {
    const ticket = await this.requireTicket(ticketId);
    if (ticket.status === 'BUMPED')
      throw conflict('TICKET_STATE_INVALID', 'That ticket is already bumped');
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.kitchenTicket.update({
        where: { id: ticketId },
        data: { status: 'BUMPED', bumpedAt: now, bumpedByUserId: userId },
      }),
      this.prisma.auditEvent.create({
        data: {
          tenantId: ticket.tenantId,
          branchId: ticket.branchId,
          actorType: 'DEVICE',
          actorId: null,
          action: 'ticket.bumped',
          entityType: 'kitchen_ticket',
          entityId: ticketId,
          after: { tableLabel: ticket.tableLabel, round: ticket.round, status: ticket.status },
        },
      }),
    ]);
    return this.after(ticketId);
  }

  async setItem(
    ticketId: string,
    itemId: string,
    status: 'STARTED' | 'READY',
  ): Promise<KitchenTicket> {
    const ticket = await this.requireTicket(ticketId);
    const item = ticket.items.find((candidate) => candidate.id === itemId);
    if (!item) throw notFound('TICKET_NOT_FOUND', 'That item is not on this ticket');

    const now = new Date();
    await this.prisma.kitchenTicketItem.update({
      where: { id: itemId },
      data:
        status === 'STARTED'
          ? { status: 'STARTED', startedAt: item.startedAt ?? now }
          : { status: 'READY', startedAt: item.startedAt ?? now, readyAt: now },
    });
    await this.prisma.orderItem.update({
      where: { id: item.orderItemId },
      data: status === 'STARTED' ? { status: 'IN_PROGRESS' } : { status: 'READY', readyAt: now },
    });

    const fresh = await this.requireTicket(ticketId);
    const allReady = fresh.items.every((candidate) => candidate.status === 'READY');
    if (status === 'STARTED' && fresh.status === 'OPEN') {
      await this.prisma.kitchenTicket.update({
        where: { id: ticketId },
        data: { status: 'IN_PROGRESS', startedAt: fresh.startedAt ?? now },
      });
    }
    if (allReady && fresh.status !== 'READY' && fresh.status !== 'BUMPED') {
      await this.prisma.kitchenTicket.update({
        where: { id: ticketId },
        data: { status: 'READY', readyAt: now },
      });
    }
    return this.after(ticketId);
  }

  private async after(ticketId: string): Promise<KitchenTicket> {
    const ticket = await this.requireTicket(ticketId);
    await this.prisma.outboxEvent.create({
      data: {
        tenantId: ticket.tenantId,
        branchId: ticket.branchId,
        topic: 'ticket.updated',
        payload: { type: 'ticket.updated', ticketId, stationId: ticket.stationId },
      },
    });
    await this.outbox.publishPending();
    return toView(ticket, ticket.station.name);
  }

  private async requireStation(stationId: string) {
    const station = await this.prisma.station.findUnique({ where: { id: stationId } });
    if (!station) throw notFound('STATION_NOT_FOUND', 'That station does not exist');
    return station;
  }

  private async requireTicket(ticketId: string) {
    const ticket = await this.loadTicket(ticketId);
    if (!ticket) throw notFound('TICKET_NOT_FOUND', 'That ticket does not exist');
    return ticket;
  }

  private loadTicket(ticketId: string) {
    return this.prisma.kitchenTicket.findUnique({
      where: { id: ticketId },
      include: {
        station: { select: { name: true } },
        items: {
          orderBy: { nameSnapshot: 'asc' },
          include: { orderItem: { select: { modifiers: { select: MODIFIER_SELECT } } } },
        },
      },
    });
  }
}

function toView(ticket: NonNullable<TicketRow>, stationName: string): KitchenTicket {
  return {
    id: ticket.id,
    stationId: ticket.stationId,
    stationName,
    tableLabel: ticket.tableLabel,
    round: ticket.round,
    status: ticket.status,
    placedAt: ticket.createdAt.toISOString(),
    targetPrepSeconds: ticket.items.reduce(
      (longest, item) => Math.max(longest, item.targetPrepSeconds),
      0,
    ),
    items: ticket.items.map((item) => ({
      id: item.id,
      orderItemId: item.orderItemId,
      name: item.nameSnapshot,
      quantity: item.quantity,
      note: item.note,
      modifiers: item.orderItem.modifiers.map((modifier) => ({
        group: modifier.groupNameSnapshot,
        groupAlt: modifier.groupNameSnapshot,
        name: modifier.optionNameSnapshotAr,
        nameAlt: modifier.optionNameSnapshotEn,
      })),
      status: item.status,
    })),
  };
}
