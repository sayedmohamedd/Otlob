import { z } from 'zod';

/**
 * One error shape for the whole API, with stable codes the client can branch on
 * (system design 4.1). A code is never reworded; a message is.
 */
export const ERROR_CODES = [
  'VALIDATION_FAILED',
  'TABLE_NOT_FOUND',
  'MENU_NOT_FOUND',
  'BRANCH_NOT_FOUND',
  'RATE_LIMITED',
  'INTERNAL',
  // Ordering
  'SESSION_NOT_FOUND',
  'SESSION_LOCKED',
  'ITEM_NOT_FOUND',
  'ITEM_UNAVAILABLE',
  'MODIFIER_REQUIRED',
  'MODIFIER_LIMIT',
  'MODIFIER_FOREIGN',
  'MODIFIER_UNAVAILABLE',
  'IDEMPOTENCY_KEY_REQUIRED',
  // Kitchen and staff
  'TICKET_NOT_FOUND',
  'TICKET_STATE_INVALID',
  'PRINTER_ID_REQUIRED',
  'PRINTER_MISMATCH',
  'STATION_NOT_FOUND',
  'UNAUTHORIZED',
  'FORBIDDEN',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export const apiErrorSchema = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES),
    message: z.string().min(1),
    details: z.unknown().optional(),
    requestId: z.string().min(1),
  }),
});

export type ApiError = z.infer<typeof apiErrorSchema>;
