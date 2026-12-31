import { z } from 'zod';
import { moneySchema } from './menu';

/**
 * The floor, as staff read it. The display status is derived from the session
 * and its items, never stored, so it cannot disagree with the bill (design 3.2).
 */
export const TABLE_DISPLAY_STATUSES = [
  'FREE',
  'SEATED',
  'ORDERED',
  'EATING',
  'BILL',
  'CLEANING',
  'OUT_OF_SERVICE',
] as const;

export const tableRowSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  zone: z.string().nullable(),
  seats: z.number().int().min(1),
  status: z.enum(TABLE_DISPLAY_STATUSES),
  guests: z.number().int().min(0),
  openTotal: moneySchema.nullable(),
  sessionId: z.string().min(1).nullable(),
});

export const tablesResponseSchema = z.object({
  tables: z.array(tableRowSchema),
});

export type TableDisplayStatus = (typeof TABLE_DISPLAY_STATUSES)[number];
export type TableRow = z.infer<typeof tableRowSchema>;
export type TablesResponse = z.infer<typeof tablesResponseSchema>;
