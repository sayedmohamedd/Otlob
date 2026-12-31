'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { KitchenTicket, TableRow } from '@dar/contracts';
import { API_BASE_URL, fetchTables, fetchTickets } from '@/lib/order-api';

export type LinkState = 'connecting' | 'live' | 'polling';

const POLL_MS = 5_000;
const SAFETY_REFRESH_MS = 20_000;

/**
 * The board's data. A socket tells the screen that something changed; the ticket
 * list is still read from the API, so a duplicated or dropped event can never
 * leave a ticket on screen that does not exist (design 5.4). When the stream is
 * down the same refresh runs on a timer, and the screen says so instead of
 * pretending to be live.
 */
export function useKitchenBoard(
  stationId: string,
  token: string,
): {
  tickets: KitchenTicket[];
  tables: TableRow[];
  link: LinkState;
  offsetMs: number;
  error: string | null;
  refresh: () => void;
} {
  const [tickets, setTickets] = useState<KitchenTicket[]>([]);
  const [tables, setTables] = useState<TableRow[]>([]);
  const [link, setLink] = useState<LinkState>('connecting');
  const [offsetMs, setOffsetMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const lastEventId = useRef<string | null>(null);
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    const [ticketResult, tableResult] = await Promise.all([
      fetchTickets(stationId, token),
      fetchTables(token),
    ]);
    if (ticketResult.ok) {
      setTickets(ticketResult.data.tickets);
      setOffsetMs(Date.now() - Date.parse(ticketResult.data.serverTime));
      setError(null);
    } else {
      setError(ticketResult.code);
    }
    if (tableResult.ok) setTables(tableResult.data);
  }, [stationId, token]);

  const refreshSoon = useCallback(() => {
    if (pending.current) clearTimeout(pending.current);
    pending.current = setTimeout(() => {
      pending.current = null;
      void refresh();
    }, 80);
  }, [refresh]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => void refresh(), SAFETY_REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  useEffect(() => {
    const query = new URLSearchParams({ station: stationId, token });
    if (lastEventId.current) query.set('lastEventId', lastEventId.current);
    const source = new EventSource(`${API_BASE_URL}/v1/kitchen/stream?${query.toString()}`);

    source.onopen = () => setLink('live');
    source.addEventListener('ticket', (event) => {
      const message = event as MessageEvent<string>;
      if (message.lastEventId) lastEventId.current = message.lastEventId;
      refreshSoon();
    });
    source.onerror = () => setLink('polling');

    return () => source.close();
  }, [stationId, token, refreshSoon]);

  useEffect(() => {
    if (link === 'live') return;
    const timer = setInterval(() => void refresh(), POLL_MS);
    return () => clearInterval(timer);
  }, [link, refresh]);

  useEffect(
    () => () => {
      if (pending.current) clearTimeout(pending.current);
    },
    [],
  );

  return { tickets, tables, link, offsetMs, error, refresh: () => void refresh() };
}
