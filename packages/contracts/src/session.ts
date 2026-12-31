import { z } from 'zod';

/**
 * A table session is the unit that ties guests, rounds and the bill to one
 * table visit (system design 2.3). Scanning the QR code resolves it: an existing
 * open session is joined, a free table gets a new one.
 */
export const SESSION_STATUSES = [
  'OPEN',
  'ACTIVE',
  'BILL_REQUESTED',
  'SETTLED',
  'CLOSED',
  'EXPIRED',
] as const;

export const sessionResolveRequestSchema = z.object({
  table: z.string().min(1).max(200),
});

export const tableSessionSchema = z.object({
  id: z.string().min(1),
  tableId: z.string().min(1),
  tableLabel: z.string().min(1),
  status: z.enum(SESSION_STATUSES),
  /** The four digit code a second guest types to join this table's bill. */
  code: z.string().length(4),
  guestCount: z.number().int().min(1),
  openedAt: z.string().datetime(),
  /**
   * True when the branch still asks staff to confirm a QR session's first
   * round. The phone says so instead of promising food that is not cooking yet.
   */
  needsConfirmation: z.boolean(),
  /** Scoped to this session and this session only. */
  token: z.string().min(1),
});

export type TableSessionView = z.infer<typeof tableSessionSchema>;
export type SessionResolveRequest = z.infer<typeof sessionResolveRequestSchema>;
