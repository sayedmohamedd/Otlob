import { describe, expect, it, vi } from 'vitest';
import type { PrintJob } from '@dar/contracts';
import { runOnce } from '../src/agent';
import type { PrintQueueClient } from '../src/client';
import type { Printer } from '../src/printer';

const job: PrintJob = {
  id: 'job-1',
  kind: 'KITCHEN_TICKET',
  status: 'QUEUED',
  attempts: 0,
  printerId: null,
  createdAt: '2026-12-31T10:36:29.839Z',
  claimedAt: null,
  printedAt: null,
  lastError: null,
  payload: {
    ticketId: 'ticket-1',
    station: 'مشويات',
    tableLabel: '12',
    round: 3,
    placedAt: '2026-12-31T10:36:29.839Z',
    timezone: 'Africa/Cairo',
    items: [{ quantity: 2, name: 'كفتة', nameAlt: 'Grilled kofta', note: null }],
  },
};

function harness(options: { next?: PrintJob | null; printerError?: Error } = {}) {
  const due = options.next === undefined ? job : options.next;
  const client = {
    next: vi.fn(async () => due),
    claim: vi.fn(async () => (due === null ? job : { ...due, status: 'CLAIMED' as const, attempts: 1 })),
    printed: vi.fn(async () => ({ ...job, status: 'PRINTED' as const, attempts: 1 })),
    failed: vi.fn(async () => ({ ...job, status: 'QUEUED' as const, attempts: 1 })),
  };
  const printer = {
    describe: 'test printer',
    send: vi.fn(async (bytes: Buffer, name: string) => {
      void bytes;
      void name;
      if (options.printerError) throw options.printerError;
    }),
  };
  const log = vi.fn();
  return { client, printer, log };
}

describe('runOnce', () => {
  it('claims, prints and reports, in that order', async () => {
    const { client, printer, log } = harness();
    const result = await runOnce({
      client: client as unknown as PrintQueueClient,
      printer: printer as unknown as Printer,
      script: 'latin',
      widthDots: 576,
      log,
    });

    expect(result).toBe('printed');
    expect(client.claim).toHaveBeenCalledWith('job-1');
    expect(printer.send).toHaveBeenCalledTimes(1);
    const bytes = printer.send.mock.calls[0]?.[0] as Buffer;
    expect(bytes.toString('latin1')).toContain('TABLE 12');
    expect(client.printed).toHaveBeenCalledWith('job-1');
    expect(client.failed).not.toHaveBeenCalled();
  });

  it('reports the printer error and lets the queue retry', async () => {
    const { client, printer, log } = harness({ printerError: new Error('paper out') });
    const result = await runOnce({
      client: client as unknown as PrintQueueClient,
      printer: printer as unknown as Printer,
      script: 'latin',
      widthDots: 576,
      log,
    });

    expect(result).toBe('failed');
    expect(client.failed).toHaveBeenCalledWith('job-1', 'paper out');
    expect(client.printed).not.toHaveBeenCalled();
  });

  it('does nothing when the queue has no job due', async () => {
    const { client, printer, log } = harness({ next: null });
    const result = await runOnce({
      client: client as unknown as PrintQueueClient,
      printer: printer as unknown as Printer,
      script: 'latin',
      widthDots: 576,
      log,
    });

    expect(result).toBe('idle');
    expect(client.claim).not.toHaveBeenCalled();
    expect(printer.send).not.toHaveBeenCalled();
  });

  it('fails the job with a reason when Arabic meets a text-only printer', async () => {
    const arabic: PrintJob = {
      ...job,
      payload: {
        ...job.payload,
        items: [{ quantity: 1, name: 'كفتة', nameAlt: 'كفتة', note: null }],
      },
    };
    const { client, printer, log } = harness({ next: arabic });
    const result = await runOnce({
      client: client as unknown as PrintQueueClient,
      printer: printer as unknown as Printer,
      script: 'latin',
      widthDots: 576,
      log,
    });

    expect(result).toBe('failed');
    expect(client.failed).toHaveBeenCalledWith('job-1', expect.stringContaining('bitmap'));
    expect(printer.send).not.toHaveBeenCalled();
  });
});
