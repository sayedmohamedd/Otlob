import { Injectable } from '@nestjs/common';
import type { KitchenTicketPrintPayload, PrintJob } from '@dar/contracts';
import { PRINT_MAX_ATTEMPTS } from '@dar/contracts';
import { conflict, notFound } from '../common/domain-error';
// eslint-disable-next-line @typescript-eslint/consistent-type-imports -- injected at runtime
import { PrismaService } from '../prisma/prisma.service';

/** Retry backoff after the first, second and third failure (design 3.7). */
const BACKOFF_MS = [0, 5_000, 15_000, 45_000];

type JobRow = {
  id: string;
  kind: 'KITCHEN_TICKET' | 'RECEIPT' | 'REPORT';
  status: 'QUEUED' | 'CLAIMED' | 'PRINTED' | 'FAILED' | 'CANCELLED';
  attempts: number;
  printerId: string | null;
  createdAt: Date;
  claimedAt: Date | null;
  printedAt: Date | null;
  lastError: string | null;
  payload: unknown;
};

export interface PrintScope {
  readonly tenantId: string;
  readonly branchId: string;
}

/**
 * The print queue. Paper is the safety net under the kitchen screen (design
 * 7.1), so a failed print never blocks an order: the job retries three times
 * with backoff, then it is marked failed and stays visible.
 */
@Injectable()
export class PrintService {
  constructor(private readonly prisma: PrismaService) {}

  async list(scope: PrintScope, status: string, limit: number): Promise<PrintJob[]> {
    const rows = await this.prisma.printJob.findMany({
      where: {
        tenantId: scope.tenantId,
        branchId: scope.branchId,
        ...(status === 'all' ? {} : { status: status as JobRow['status'] }),
      },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });
    return rows.map(toJob);
  }

  /**
   * A job is claimable once its backoff has passed; the first attempt has none.
   * Only this printer's jobs are considered: a station's paper belongs to the
   * printer at that station.
   */
  async claimable(
    scope: PrintScope,
    printerId: string,
    now: Date = new Date(),
  ): Promise<PrintJob | null> {
    const rows = await this.prisma.printJob.findMany({
      where: {
        tenantId: scope.tenantId,
        branchId: scope.branchId,
        printerId,
        status: 'QUEUED',
      },
      orderBy: { createdAt: 'asc' },
      take: 20,
    });
    const ready = rows.find((row) => {
      const backoff = BACKOFF_MS[Math.min(row.attempts, BACKOFF_MS.length - 1)] ?? 0;
      const since = row.claimedAt ?? row.createdAt;
      return now.getTime() - since.getTime() >= backoff;
    });
    return ready ? toJob(ready) : null;
  }

  async claim(id: string, printerId: string, now: Date = new Date()): Promise<PrintJob> {
    const job = await this.prisma.printJob.findUnique({ where: { id } });
    if (!job) throw notFound('TICKET_NOT_FOUND', 'That print job does not exist');
    if (job.printerId !== printerId) {
      throw conflict('PRINTER_MISMATCH', 'That job belongs to another printer', {
        printerId: job.printerId,
      });
    }
    if (job.status !== 'QUEUED') {
      throw conflict('TICKET_STATE_INVALID', 'That job is not waiting to print', {
        status: job.status,
      });
    }
    const updated = await this.prisma.printJob.update({
      where: { id },
      data: { status: 'CLAIMED', claimedAt: now, attempts: { increment: 1 } },
    });
    return toJob(updated);
  }

  async markPrinted(id: string, now: Date = new Date()): Promise<PrintJob> {
    const updated = await this.prisma.printJob.update({
      where: { id },
      data: { status: 'PRINTED', printedAt: now, lastError: null },
    });
    return toJob(updated);
  }

  /** A failure either goes back in the queue or gives up, and says which. */
  async markFailed(id: string, error: string): Promise<PrintJob> {
    const job = await this.prisma.printJob.findUnique({ where: { id } });
    if (!job) throw notFound('TICKET_NOT_FOUND', 'That print job does not exist');

    const giveUp = job.attempts >= PRINT_MAX_ATTEMPTS;
    const updated = await this.prisma.printJob.update({
      where: { id },
      data: {
        status: giveUp ? 'FAILED' : 'QUEUED',
        lastError: error.slice(0, 400),
      },
    });
    return toJob(updated);
  }

  /** Paper can be re-run for any ticket, however many times (design 3.7). */
  async enqueueReprint(scope: PrintScope, ticketId: string): Promise<PrintJob> {
    const ticket = await this.prisma.kitchenTicket.findUnique({
      where: { id: ticketId },
      include: {
        station: { select: { name: true, printerId: true } },
        branch: { select: { timezone: true } },
        // The English name and the modifiers live on the order line, not on the
        // ticket item.
        items: {
          include: {
            orderItem: {
              select: {
                nameSnapshotEn: true,
                modifiers: {
                  select: {
                    groupNameSnapshot: true,
                    optionNameSnapshotAr: true,
                    optionNameSnapshotEn: true,
                    // The snapshot keeps the Arabic group; the English group
                    // still lives on the menu, for a printer without Arabic.
                    modifierOption: { select: { group: { select: { nameEn: true } } } },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!ticket) throw notFound('TICKET_NOT_FOUND', 'That ticket does not exist');

    const created = await this.prisma.printJob.create({
      data: {
        tenantId: scope.tenantId,
        branchId: scope.branchId,
        printerId: ticket.station.printerId,
        kind: 'KITCHEN_TICKET',
        payload: buildPayload(ticket, ticket.station.name, ticket.branch.timezone),
        status: 'QUEUED',
      },
    });
    return toJob(created);
  }
}

/** The ticket content a printer needs, built from the ticket itself. */
export function buildPayload(
  ticket: {
    id: string;
    tableLabel: string;
    round: number;
    createdAt: Date;
    items: {
      quantity: number;
      nameSnapshot: string;
      note: string | null;
      orderItem: {
        nameSnapshotEn: string;
        modifiers: {
          groupNameSnapshot: string;
          optionNameSnapshotAr: string;
          optionNameSnapshotEn: string;
          modifierOption: { group: { nameEn: string } };
        }[];
      };
    }[];
  },
  stationName: string,
  timezone: string,
): KitchenTicketPrintPayload {
  return {
    ticketId: ticket.id,
    station: stationName,
    tableLabel: ticket.tableLabel,
    round: ticket.round,
    placedAt: ticket.createdAt.toISOString(),
    timezone,
    items: ticket.items.map((item) => ({
      quantity: item.quantity,
      name: item.nameSnapshot,
      nameAlt: item.orderItem.nameSnapshotEn,
      note: item.note,
      modifiers: item.orderItem.modifiers.map((modifier) => ({
        group: modifier.groupNameSnapshot,
        groupAlt: modifier.modifierOption.group.nameEn,
        name: modifier.optionNameSnapshotAr,
        nameAlt: modifier.optionNameSnapshotEn,
      })),
    })),
  };
}

function toJob(row: JobRow): PrintJob {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    attempts: row.attempts,
    printerId: row.printerId,
    createdAt: row.createdAt.toISOString(),
    claimedAt: row.claimedAt?.toISOString() ?? null,
    printedAt: row.printedAt?.toISOString() ?? null,
    lastError: row.lastError,
    payload: row.payload as KitchenTicketPrintPayload,
  };
}
