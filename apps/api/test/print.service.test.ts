import { describe, expect, it, vi } from 'vitest';
import { PrintService, buildPayload } from '../src/printing/print.service';
import type { PrismaService } from '../src/prisma/prisma.service';

const scope = { tenantId: 'tenant-1', branchId: 'branch-1' };
/** The printer the agent claims to be. The queue routes on it. */
const printer = 'printer-grill';

function job(overrides: Record<string, unknown> = {}) {
  return {
    id: 'job-1',
    kind: 'KITCHEN_TICKET',
    status: 'QUEUED',
    attempts: 0,
    printerId: printer,
    createdAt: new Date('2026-12-31T10:00:00.000Z'),
    claimedAt: null,
    printedAt: null,
    lastError: null,
    payload: {
      ticketId: 't1',
      station: 'مشويات',
      tableLabel: '12',
      round: 1,
      placedAt: '2026-12-31T10:00:00.000Z',
      items: [],
    },
    ...overrides,
  };
}

function harness(jobs: ReturnType<typeof job>[]) {
  const prisma = {
    printJob: {
      // The service filters by printer in the query; the fake honours it so a
      // test can prove one agent never sees another printer's work.
      findMany: vi.fn(async ({ where }: { where: { printerId?: string } } = { where: {} }) =>
        jobs.filter((candidate) => where.printerId === undefined || candidate.printerId === where.printerId),
      ),
      findUnique: vi.fn(
        async ({ where }: { where: { id: string } }) =>
          jobs.find((candidate) => candidate.id === where.id) ?? null,
      ),
      update: vi.fn(
        async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
          const current = jobs.find((candidate) => candidate.id === where.id);
          const increment = (data.attempts as { increment?: number } | undefined)?.increment ?? 0;
          return {
            ...(current ?? job()),
            ...data,
            attempts: (current?.attempts ?? 0) + increment,
          };
        },
      ),
      create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => ({ ...job(), ...data })),
    },
    kitchenTicket: {
      findUnique: vi.fn(async () => ({
        id: 't1',
        tableLabel: '12',
        round: 2,
        createdAt: new Date('2026-12-31T10:05:00.000Z'),
        station: { name: 'مشويات', printerId: printer },
        branch: { timezone: 'Africa/Cairo' },
        items: [
          {
            quantity: 2,
            nameSnapshot: 'كفتة',
            note: 'بدون سمسم',
            orderItem: {
              nameSnapshotEn: 'Grilled kofta',
              modifiers: [
                {
                  groupNameSnapshot: 'بدون',
                  optionNameSnapshotAr: 'سمسم',
                  optionNameSnapshotEn: 'Sesame',
                  modifierOption: { group: { nameEn: 'Without' } },
                },
              ],
            },
          },
        ],
      })),
    },
  };
  return { service: new PrintService(prisma as unknown as PrismaService), prisma };
}

describe('PrintService', () => {
  it('serves the oldest job whose backoff has passed', async () => {
    const { service } = harness([job()]);
    const next = await service.claimable(scope, printer, new Date('2026-12-31T10:00:30.000Z'));
    expect(next?.id).toBe('job-1');
  });

  it('holds a failed job back for its backoff window', async () => {
    const { service } = harness([
      job({ attempts: 1, claimedAt: new Date('2026-12-31T10:00:00.000Z') }),
    ]);
    const tooSoon = await service.claimable(scope, printer, new Date('2026-12-31T10:00:02.000Z'));
    expect(tooSoon).toBeNull();

    const due = await service.claimable(scope, printer, new Date('2026-12-31T10:00:06.000Z'));
    expect(due?.id).toBe('job-1');
  });

  it('counts the attempt when a job is claimed', async () => {
    const { service } = harness([job()]);
    const claimed = await service.claim('job-1', printer, new Date('2026-12-31T10:00:00.000Z'));
    expect(claimed.status).toBe('CLAIMED');
    expect(claimed.attempts).toBe(1);
  });

  it('puts a failed job back in the queue, then gives up after three attempts', async () => {
    const { service } = harness([job({ attempts: 1 })]);
    const retry = await service.markFailed('job-1', 'paper out');
    expect(retry.status).toBe('QUEUED');
    expect(retry.lastError).toBe('paper out');

    const second = harness([job({ attempts: 3 })]);
    const given = await second.service.markFailed('job-1', 'still out');
    expect(given.status).toBe('FAILED');
  });

  it('builds a ticket payload with no prices on it', async () => {
    const { service } = harness([]);
    const reprint = await service.enqueueReprint(scope, 't1');

    expect(reprint.status).toBe('QUEUED');
    expect(reprint.payload.tableLabel).toBe('12');
    expect(reprint.payload.items[0]).toEqual({
      quantity: 2,
      name: 'كفتة',
      nameAlt: 'Grilled kofta',
      note: 'بدون سمسم',
      modifiers: [
        { group: 'بدون', groupAlt: 'Without', name: 'سمسم', nameAlt: 'Sesame' },
      ],
    });
    expect(JSON.stringify(reprint.payload)).not.toContain('price');
  });

  it('never offers one printer the work queued for another', async () => {
    const { service } = harness([job({ printerId: 'printer-fryer' })]);
    const next = await service.claimable(scope, printer, new Date('2026-12-31T10:00:30.000Z'));
    expect(next).toBeNull();
  });

  it('refuses to let a printer claim another printer\'s job', async () => {
    const { service } = harness([job({ printerId: 'printer-fryer' })]);
    await expect(service.claim('job-1', printer)).rejects.toMatchObject({
      response: { code: 'PRINTER_MISMATCH' },
    });
  });

  it('refuses to claim a job that is not waiting', async () => {
    const { service } = harness([job({ status: 'PRINTED' })]);
    await expect(service.claim('job-1', printer)).rejects.toMatchObject({
      response: { code: 'TICKET_STATE_INVALID' },
    });
  });
});

describe('buildPayload', () => {
  it('keeps the note and the quantity, and nothing about money', () => {
    const payload = buildPayload(
      {
        id: 't1',
        tableLabel: '7',
        round: 3,
        createdAt: new Date('2026-12-31T10:00:00.000Z'),
        items: [
          {
            quantity: 1,
            nameSnapshot: 'شاي',
            note: null,
            orderItem: { nameSnapshotEn: 'Tea', modifiers: [] },
          },
        ],
      },
      'مشروبات',
      'Africa/Cairo',
    );
    expect(payload).toEqual({
      ticketId: 't1',
      station: 'مشروبات',
      tableLabel: '7',
      timezone: 'Africa/Cairo',
      round: 3,
      placedAt: '2026-12-31T10:00:00.000Z',
      items: [{ quantity: 1, name: 'شاي', nameAlt: 'Tea', note: null, modifiers: [] }],
    });
  });
});
