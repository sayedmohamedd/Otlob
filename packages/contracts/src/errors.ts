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
