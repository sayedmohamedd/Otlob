import { z } from 'zod';

/**
 * Availability is a branch fact, not a catalogue fact (design 2.2): the same
 * dish can be off at one branch and on at another. The kitchen screen is where
 * it is decided, one tap, because the kitchen is the first to know.
 */
export const menuAvailabilityItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  nameAlt: z.string().nullable(),
  category: z.string().min(1),
  soldOut: z.boolean(),
  soldOutAt: z.string().datetime().nullable(),
});

export const menuAvailabilitySchema = z.object({
  serverTime: z.string().datetime(),
  /** Changes on every availability write, so a client can tell it is current. */
  menuVersion: z.string().min(1),
  items: z.array(menuAvailabilityItemSchema),
});

export const soldOutRequestSchema = z.object({
  soldOut: z.boolean(),
});

export type MenuAvailabilityItem = z.infer<typeof menuAvailabilityItemSchema>;
export type MenuAvailability = z.infer<typeof menuAvailabilitySchema>;
export type SoldOutRequest = z.infer<typeof soldOutRequestSchema>;
