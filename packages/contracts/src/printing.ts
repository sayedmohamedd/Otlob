import { z } from 'zod';

/**
 * A kitchen ticket as the printer needs it: what to cook, for which table, in
 * which round. No prices, ever — a kitchen ticket is a work order, not a bill
 * (design 7.1).
 */
export const kitchenTicketPrintPayloadSchema = z.object({
  ticketId: z.string().min(1),
  station: z.string().min(1),
  tableLabel: z.string().min(1),
  round: z.number().int().min(1),
  placedAt: z.string().datetime(),
  /** The branch's timezone: a ticket shows the time the kitchen is living in. */
  timezone: z.string().min(1),
  items: z
    .array(
      z.object({
        quantity: z.number().int().min(1),
        name: z.string().min(1),
        /** The same dish in the other language, for printers that cannot shape Arabic. */
        nameAlt: z.string().min(1),
        note: z.string().nullable(),
      }),
    )
    .min(1),
});

export const PRINT_JOB_STATUSES = ['QUEUED', 'CLAIMED', 'PRINTED', 'FAILED', 'CANCELLED'] as const;

export const printJobSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['KITCHEN_TICKET', 'RECEIPT', 'REPORT']),
  status: z.enum(PRINT_JOB_STATUSES),
  attempts: z.number().int().min(0),
  printerId: z.string().nullable(),
  createdAt: z.string().datetime(),
  claimedAt: z.string().datetime().nullable(),
  printedAt: z.string().datetime().nullable(),
  lastError: z.string().nullable(),
  payload: kitchenTicketPrintPayloadSchema,
});

export const printJobsSchema = z.object({
  serverTime: z.string().datetime(),
  jobs: z.array(printJobSchema),
});

export const printFailureSchema = z.object({
  error: z.string().min(1).max(400),
});

/** Three attempts, then the job is done trying (design 3.7). */
export const PRINT_MAX_ATTEMPTS = 3;

export type KitchenTicketPrintPayload = z.infer<typeof kitchenTicketPrintPayloadSchema>;
export type PrintJob = z.infer<typeof printJobSchema>;
export type PrintJobs = z.infer<typeof printJobsSchema>;
