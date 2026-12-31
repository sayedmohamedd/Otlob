import {
  kitchenStationsSchema,
  menuAvailabilityItemSchema,
  menuAvailabilitySchema,
  kitchenTicketsSchema,
  placedOrderSchema,
  tableSessionSchema,
  tablesResponseSchema,
  type KitchenStation,
  type MenuAvailabilityItem,
  type KitchenTicket,
  type PlacedOrder,
  type TableRow,
  type TableSessionView,
} from '@dar/contracts';
import { toOrderLines } from './order-request';
import type { CartLine } from './cart';

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:3001';

export type Result<T> =
  | { readonly ok: true; readonly data: T }
  | {
      readonly ok: false;
      readonly code: string;
      readonly message: string;
      readonly details?: unknown;
    };

async function readError(
  response: Response,
): Promise<{ code: string; message: string; details?: unknown }> {
  const body: unknown = await response.json().catch(() => null);
  if (typeof body === 'object' && body !== null && 'error' in body) {
    const { error } = body as { error?: { code?: unknown; message?: unknown; details?: unknown } };
    if (typeof error?.code === 'string') {
      return {
        code: error.code,
        message: typeof error.message === 'string' ? error.message : '',
        details: error.details,
      };
    }
  }
  return { code: 'INTERNAL', message: '' };
}

/** Resolve the QR code on the table into a session this phone may order on. */
export async function resolveSession(qr: string): Promise<Result<TableSessionView>> {
  try {
    const response = await fetch(`${API_BASE_URL}/v1/sessions/resolve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ table: qr }),
    });
    if (!response.ok) {
      const error = await readError(response);
      return { ok: false, ...error };
    }
    const parsed = tableSessionSchema.safeParse(await response.json());
    return parsed.success
      ? { ok: true, data: parsed.data }
      : { ok: false, code: 'INTERNAL', message: '' };
  } catch {
    return { ok: false, code: 'NETWORK', message: '' };
  }
}

/**
 * Send a round. The idempotency key is generated once per attempt and reused if
 * the same send is retried, so a double tap or a flaky connection cooks the
 * round once (design 4.1).
 */
export async function submitOrder(
  session: { id: string; token: string },
  lines: readonly CartLine[],
  idempotencyKey: string,
): Promise<Result<PlacedOrder>> {
  try {
    const response = await fetch(`${API_BASE_URL}/v1/sessions/${session.id}/orders`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${session.token}`,
        'idempotency-key': idempotencyKey,
      },
      body: JSON.stringify({ items: toOrderLines(lines) }),
    });
    if (!response.ok) {
      const error = await readError(response);
      return { ok: false, ...error };
    }
    const parsed = placedOrderSchema.safeParse(await response.json());
    return parsed.success
      ? { ok: true, data: parsed.data }
      : { ok: false, code: 'INTERNAL', message: '' };
  } catch {
    return { ok: false, code: 'NETWORK', message: '' };
  }
}

function deviceHeaders(token: string): Record<string, string> {
  return { 'x-device-token': token };
}

export async function fetchStations(token: string): Promise<Result<KitchenStation[]>> {
  try {
    const response = await fetch(`${API_BASE_URL}/v1/kitchen/stations`, {
      headers: deviceHeaders(token),
      cache: 'no-store',
    });
    if (!response.ok) return { ok: false, ...(await readError(response)) };
    const parsed = kitchenStationsSchema.safeParse(await response.json());
    return parsed.success
      ? { ok: true, data: parsed.data.stations }
      : { ok: false, code: 'INTERNAL', message: '' };
  } catch {
    return { ok: false, code: 'NETWORK', message: '' };
  }
}

export async function fetchTickets(
  stationId: string,
  token: string,
): Promise<Result<{ serverTime: string; tickets: KitchenTicket[] }>> {
  try {
    const response = await fetch(
      `${API_BASE_URL}/v1/kitchen/tickets?station=${encodeURIComponent(stationId)}`,
      { headers: deviceHeaders(token), cache: 'no-store' },
    );
    if (!response.ok) return { ok: false, ...(await readError(response)) };
    const parsed = kitchenTicketsSchema.safeParse(await response.json());
    return parsed.success
      ? { ok: true, data: parsed.data }
      : { ok: false, code: 'INTERNAL', message: '' };
  } catch {
    return { ok: false, code: 'NETWORK', message: '' };
  }
}

export async function fetchTables(token: string): Promise<Result<TableRow[]>> {
  try {
    const response = await fetch(`${API_BASE_URL}/v1/tables`, {
      headers: deviceHeaders(token),
      cache: 'no-store',
    });
    if (!response.ok) return { ok: false, ...(await readError(response)) };
    const parsed = tablesResponseSchema.safeParse(await response.json());
    return parsed.success
      ? { ok: true, data: parsed.data.tables }
      : { ok: false, code: 'INTERNAL', message: '' };
  } catch {
    return { ok: false, code: 'NETWORK', message: '' };
  }
}

export async function fetchAvailability(
  token: string,
): Promise<Result<{ menuVersion: string; items: MenuAvailabilityItem[] }>> {
  try {
    const response = await fetch(`${API_BASE_URL}/v1/menu-items`, {
      headers: deviceHeaders(token),
      cache: 'no-store',
    });
    if (!response.ok) return { ok: false, ...(await readError(response)) };
    const parsed = menuAvailabilitySchema.safeParse(await response.json());
    return parsed.success
      ? { ok: true, data: { menuVersion: parsed.data.menuVersion, items: parsed.data.items } }
      : { ok: false, code: 'INTERNAL', message: '' };
  } catch {
    return { ok: false, code: 'NETWORK', message: '' };
  }
}

export async function setSoldOut(
  menuItemId: string,
  soldOut: boolean,
  token: string,
): Promise<Result<MenuAvailabilityItem>> {
  try {
    const response = await fetch(
      `${API_BASE_URL}/v1/menu-items/${menuItemId}/sold-out`,
      {
        method: 'POST',
        headers: { ...deviceHeaders(token), 'content-type': 'application/json' },
        body: JSON.stringify({ soldOut }),
      },
    );
    if (!response.ok) return { ok: false, ...(await readError(response)) };
    const parsed = menuAvailabilityItemSchema.safeParse(await response.json());
    return parsed.success
      ? { ok: true, data: parsed.data }
      : { ok: false, code: 'INTERNAL', message: '' };
  } catch {
    return { ok: false, code: 'NETWORK', message: '' };
  }
}

export type KitchenAction = 'start' | 'ready' | 'bump';

export async function ticketAction(
  ticketId: string,
  action: KitchenAction,
  token: string,
): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE_URL}/v1/kitchen/tickets/${ticketId}/${action}`, {
      method: 'POST',
      headers: deviceHeaders(token),
    });
    return response.ok;
  } catch {
    return false;
  }
}

export async function itemAction(
  ticketId: string,
  itemId: string,
  status: 'STARTED' | 'READY',
  token: string,
): Promise<boolean> {
  try {
    const response = await fetch(`${API_BASE_URL}/v1/kitchen/tickets/${ticketId}/items/${itemId}`, {
      method: 'POST',
      headers: { ...deviceHeaders(token), 'content-type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    return response.ok;
  } catch {
    return false;
  }
}
