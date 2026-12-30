'use client';

import { formatMoney } from '@dar/contracts';

interface CartBarProps {
  readonly count: number;
  readonly totalMinor: number;
  readonly onOpen: () => void;
}

function countLabel(count: number): string {
  if (count === 1) return 'صنف واحد في السلة';
  if (count === 2) return 'صنفين في السلة';
  return `${count} أصناف في السلة`;
}

export function CartBar({ count, totalMinor, onOpen }: CartBarProps) {
  if (count === 0) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40">
      <div className="mx-auto w-full max-w-[1120px] md:px-8 md:pb-4">
        <div className="flex items-center justify-between gap-3 rounded-t-lg border-t border-ring bg-card px-4 py-3 md:rounded-lg md:border">
          <div className="min-w-0">
            <p className="text-meta leading-none text-ink-2">{countLabel(count)}</p>
            <p className="nums mt-1 text-name font-semibold">
              {formatMoney({ amount: totalMinor, currency: 'EGP' })}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpen}
            className="h-11 flex-none rounded-md bg-brand px-5 text-body font-semibold text-paper"
          >
            اعرض السلة
          </button>
        </div>
      </div>
    </div>
  );
}
