'use client';

import { useCallback, useEffect, useState } from 'react';
import { addLine, cartTotals, removeLine, setQuantity, type CartLine } from '@/lib/cart';

const STORAGE_PREFIX = 'dar.cart.';

/**
 * The cart lives in the browser until ordering lands, and it survives a locked
 * phone because it is in localStorage (system design 5.3).
 */
export function useCart(qr: string): {
  lines: CartLine[];
  totals: { count: number; totalMinor: number };
  add: (line: CartLine) => void;
  changeQuantity: (lineId: string, quantity: number) => void;
  remove: (lineId: string) => void;
  clear: () => void;
} {
  const storageKey = `${STORAGE_PREFIX}${qr}`;
  const [lines, setLines] = useState<CartLine[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) setLines(JSON.parse(raw) as CartLine[]);
    } catch {
      // A corrupt cart is worth less than a working screen.
    }
    setLoaded(true);
  }, [storageKey]);

  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(lines));
    } catch {
      // Private mode with no storage: the cart still works for this visit.
    }
  }, [lines, loaded, storageKey]);

  const add = useCallback((line: CartLine) => setLines((current) => addLine(current, line)), []);
  const changeQuantity = useCallback(
    (lineId: string, quantity: number) =>
      setLines((current) => setQuantity(current, lineId, quantity)),
    [],
  );
  const remove = useCallback(
    (lineId: string) => setLines((current) => removeLine(current, lineId)),
    [],
  );

  const clear = useCallback(() => setLines([]), []);

  return { lines, totals: cartTotals(lines), add, changeQuantity, remove, clear };
}
