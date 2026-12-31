import { z } from 'zod';

/**
 * Age escalation for a kitchen ticket (system design 3.6). It is computed, never
 * stored: a ticket is `aging` at 100% of its target prep time and `late` at
 * 150%. The thresholds live here, in one place, so the API and the screen cannot
 * disagree about when a ticket is late.
 */
export const AGING_RATIO = 1;
export const LATE_RATIO = 1.5;

export const ESCALATIONS = ['fresh', 'aging', 'late'] as const;
export type Escalation = (typeof ESCALATIONS)[number];

export function escalationOf(ageSeconds: number, targetPrepSeconds: number): Escalation {
  if (!Number.isFinite(ageSeconds) || targetPrepSeconds <= 0) return 'fresh';
  const ratio = Math.max(0, ageSeconds) / targetPrepSeconds;
  if (ratio >= LATE_RATIO) return 'late';
  if (ratio >= AGING_RATIO) return 'aging';
  return 'fresh';
}

/** mm:ss, or h:mm:ss past the hour. Latin digits, always. */
export function formatAge(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(rest).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * How a modifier reads, on paper and on the screen. The group carries the
 * meaning ("بدون" + "بصل"); when the option already repeats the group word
 * ("العيش" + "عيش بلدي") it is said once, because a cook reading at 3m does not
 * need the same word twice.
 */
export function modifierLabel(group: string, name: string): string {
  const bare = group.replace(/^ال/, '').toLowerCase();
  return name.toLowerCase().includes(bare) ? name : `${group} ${name}`;
}

export const ticketStatusSchema = z.enum(['OPEN', 'IN_PROGRESS', 'READY', 'BUMPED']);
export const ticketItemStatusSchema = z.enum(['PENDING', 'STARTED', 'READY', 'VOIDED']);

export const kitchenTicketItemSchema = z.object({
  id: z.string().min(1),
  orderItemId: z.string().min(1),
  name: z.string().min(1),
  quantity: z.number().int().min(1),
  note: z.string().nullable(),
  /** The same structured choices the paper carries, so screen and paper agree. */
  modifiers: z
    .array(
      z.object({
        group: z.string().min(1),
        groupAlt: z.string().min(1),
        name: z.string().min(1),
        nameAlt: z.string().min(1),
      }),
    )
    .optional(),
  status: ticketItemStatusSchema,
});

export const kitchenTicketSchema = z.object({
  id: z.string().min(1),
  stationId: z.string().min(1),
  stationName: z.string().min(1),
  tableLabel: z.string().min(1),
  round: z.number().int().min(1),
  status: ticketStatusSchema,
  /** When the round was placed. The age on the screen is now minus this. */
  placedAt: z.string().datetime(),
  /** The longest target prep time on the ticket: what "on time" means here. */
  targetPrepSeconds: z.number().int().min(0),
  items: z.array(kitchenTicketItemSchema).min(1),
});

export const kitchenTicketsSchema = z.object({
  serverTime: z.string().datetime(),
  tickets: z.array(kitchenTicketSchema),
});

export const kitchenStationSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  openTickets: z.number().int().min(0),
});

export const kitchenStationsSchema = z.object({
  stations: z.array(kitchenStationSchema),
});

/**
 * What travels over the realtime channel. An event is an invalidation signal,
 * not a state payload: it says which ticket changed, and the board refetches.
 * That way a dropped or duplicated event can never leave the screen showing a
 * ticket that does not exist.
 */
export const kitchenEventSchema = z.object({
  type: z.enum(['ticket.created', 'ticket.updated', 'order.placed']),
  ticketId: z.string().min(1).nullable(),
  stationId: z.string().min(1).nullable(),
});

export type KitchenTicketItem = z.infer<typeof kitchenTicketItemSchema>;
export type KitchenTicket = z.infer<typeof kitchenTicketSchema>;
export type KitchenTickets = z.infer<typeof kitchenTicketsSchema>;
export type KitchenStation = z.infer<typeof kitchenStationSchema>;
export type KitchenStations = z.infer<typeof kitchenStationsSchema>;
export type KitchenEvent = z.infer<typeof kitchenEventSchema>;
