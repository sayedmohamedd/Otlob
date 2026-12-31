'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MenuAvailabilityItem } from '@dar/contracts';
import { fetchAvailability, setSoldOut } from '@/lib/order-api';

const UNDO_MS = 10_000;

/**
 * Stop a dish fast, and put it back just as fast (design 6.3). The kitchen is
 * the first to know a dish is finished, so the toggle is here: one tap, no
 * dialog, and ten seconds to take it back if the tap was wrong.
 */
export function SoldOutScreen({
  stationId,
  token,
}: {
  readonly stationId: string;
  readonly token: string;
}) {
  const [items, setItems] = useState<MenuAvailabilityItem[]>([]);
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<MenuAvailabilityItem | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    const result = await fetchAvailability(token);
    if (result.ok) {
      setItems(result.data.items);
      setError(null);
    } else {
      setError(result.code);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggle = async (item: MenuAvailabilityItem): Promise<void> => {
    const soldOut = !item.soldOut;
    setItems((current) =>
      current.map((candidate) =>
        candidate.id === item.id ? { ...candidate, soldOut, soldOutAt: null } : candidate,
      ),
    );

    const result = await setSoldOut(item.id, soldOut, token);
    if (!result.ok) {
      setItems((current) =>
        current.map((candidate) => (candidate.id === item.id ? item : candidate)),
      );
      setError(result.code);
      return;
    }
    setItems((current) =>
      current.map((candidate) => (candidate.id === item.id ? result.data : candidate)),
    );

    if (soldOut) {
      if (undoTimer.current) clearTimeout(undoTimer.current);
      setUndo(item);
      undoTimer.current = setTimeout(() => setUndo(null), UNDO_MS);
    } else {
      setUndo(null);
    }
  };

  useEffect(
    () => () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    },
    [],
  );

  const filtered = items.filter((item) => {
    const needle = query.trim();
    if (needle === '') return true;
    return (
      item.name.includes(needle) ||
      (item.nameAlt ?? '').toLowerCase().includes(needle.toLowerCase())
    );
  });
  const soldOutCount = items.filter((item) => item.soldOut).length;

  return (
    <main className="min-h-dvh bg-paper pb-28 text-ink">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-rule px-8 py-4">
        <div className="flex items-baseline gap-4">
          <Link
            href={`/kds/${stationId}`}
            className="text-[1.05rem] text-ink-2 underline underline-offset-4"
          >
            رجوع للتذاكر
          </Link>
          <h1 className="text-[1.9rem] font-bold leading-none">خلص من المنيو</h1>
        </div>
        <p className="text-[1.1rem] text-ink-2">
          متاح <span className="nums">{items.length - soldOutCount}</span> · خلص{' '}
          <span className="nums">{soldOutCount}</span>
        </p>
      </header>

      <div className="border-b border-rule px-8 py-4">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="دوّر على صنف"
          aria-label="دوّر على صنف"
          className="h-14 w-full max-w-[520px] rounded-md border border-ring bg-card px-4 text-[1.35rem] text-ink placeholder:text-ink-3"
        />
      </div>

      {error ? (
        <p className="border-b border-rule bg-brand-100 px-8 py-3 text-[1.05rem]">
          آخر تحديث فشل ({error}). جرّب تاني.
        </p>
      ) : null}

      <ul className="px-8 py-4">
        {filtered.map((item) => (
          <li key={item.id} className="border-b border-rule">
            <button
              type="button"
              onClick={() => void toggle(item)}
              className="flex w-full items-center gap-4 py-4 text-start"
            >
              <span className="min-w-0 flex-1">
                <span
                  className={`block text-[1.45rem] font-semibold leading-tight ${
                    item.soldOut ? 'text-ink-3' : 'text-ink'
                  }`}
                >
                  {item.name}
                </span>
                <span className="mt-1 block text-[1.05rem] leading-none text-ink-3">
                  {item.category}
                </span>
              </span>
              <span
                className={`flex-none rounded-sm px-4 py-2 text-[1.1rem] font-semibold leading-none ${
                  item.soldOut ? 'bg-black text-paper' : 'border border-ring text-ink-2'
                }`}
              >
                {item.soldOut ? 'خلص · رجّعه' : 'متاح'}
              </span>
            </button>
          </li>
        ))}
        {filtered.length === 0 ? (
          <li className="py-8 text-[1.3rem] text-ink-2">مفيش صنف بالاسم ده</li>
        ) : null}
      </ul>

      {undo ? (
        <div className="fixed inset-x-0 bottom-0 border-t border-rule bg-black px-8 py-4 text-paper">
          <div className="flex items-center justify-between gap-4">
            <p className="text-[1.2rem]">
              خلص: <span className="font-semibold">{undo.name}</span>
            </p>
            <button
              type="button"
              onClick={() => void toggle({ ...undo, soldOut: true })}
              className="h-12 flex-none rounded-md bg-paper px-5 text-[1.1rem] font-semibold text-black"
            >
              رجّعه
            </button>
          </div>
        </div>
      ) : null}
    </main>
  );
}
