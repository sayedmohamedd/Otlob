'use client';

import { useEffect, useState } from 'react';
import type { TableSessionView } from '@dar/contracts';
import { resolveSession } from './order-api';

/**
 * The table's session, resolved once when the menu opens. It carries the token
 * this phone orders with, so the send button is only live once it is here.
 */
export function useSession(qr: string): {
  session: TableSessionView | null;
  error: string | null;
} {
  const [session, setSession] = useState<TableSessionView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void resolveSession(qr).then((result) => {
      if (cancelled) return;
      if (result.ok) setSession(result.data);
      else setError(result.code);
    });
    return () => {
      cancelled = true;
    };
  }, [qr]);

  return { session, error };
}
