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
    <div className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[430px] border-t border-rule bg-card px-4 py-3">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-meta text-ink-2">{countLabel(count)}</p>
          <p className="nums text-name font-semibold">
            {formatMoney({ amount: totalMinor, currency: 'EGP' })}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpen}
          className="h-11 flex-none rounded-sm bg-brand px-5 text-body font-semibold text-paper"
        >
          اعرض السلة
        </button>
      </div>
    </div>
  );
}
