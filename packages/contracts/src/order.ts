import { z } from 'zod';
import { moneySchema } from './menu';

/**
 * A round of items posted from the guest's phone or taken by a waiter. The
 * client sends what it wants and nothing about money: the server reads the
 * menu, applies the modifier rules and computes every price itself (system
 * design decision 6).
 */
export const placeOrderLineSchema = z.object({
  menuItemId: z.string().min(1),
  quantity: z.number().int().min(1).max(20),
  note: z.string().trim().max(200).nullish(),
  modifierOptionIds: z.array(z.string().min(1)).max(12).default([]),
});

export const placeOrderRequestSchema = z.object({
  items: z.array(placeOrderLineSchema).min(1).max(40),
});

export const orderLineModifierSchema = z.object({
  optionId: z.string().min(1),
  name: z.string().min(1),
  priceDelta: moneySchema,
});

export const orderLineSchema = z.object({
  id: z.string().min(1),
  menuItemId: z.string().min(1),
  name: z.string().min(1),
  nameAlt: z.string().nullable(),
  quantity: z.number().int().min(1),
  unitPrice: moneySchema,
  lineTotal: moneySchema,
  modifiers: z.array(orderLineModifierSchema),
  note: z.string().nullable(),
});

/**
 * Menu prices are what the guest pays, VAT included, which is what Egyptian
 * consumer pricing expects. `taxIncluded` is the VAT part of the subtotal, for
 * the books, and is not added on top of the total.
 */
export const orderTotalsSchema = z.object({
  subtotal: moneySchema,
  taxIncluded: moneySchema,
  total: moneySchema,
});

export const placedOrderSchema = z.object({
  id: z.string().min(1),
  sessionId: z.string().min(1),
  tableLabel: z.string().min(1),
  round: z.number().int().min(1),
  status: z.enum(['OPEN', 'LOCKED', 'SETTLED', 'CLOSED', 'VOIDED']),
  /** True when the round is written but waiting for staff confirmation to fire. */
  needsConfirmation: z.boolean(),
  placedAt: z.string().datetime(),
  lines: z.array(orderLineSchema).min(1),
  totals: orderTotalsSchema,
  tickets: z.array(
    z.object({
      id: z.string().min(1),
      stationId: z.string().min(1),
      stationName: z.string().min(1),
    }),
  ),
});

export type PlaceOrderLine = z.infer<typeof placeOrderLineSchema>;
export type PlaceOrderRequest = z.infer<typeof placeOrderRequestSchema>;
export type OrderLine = z.infer<typeof orderLineSchema>;
export type OrderTotals = z.infer<typeof orderTotalsSchema>;
export type PlacedOrder = z.infer<typeof placedOrderSchema>;
