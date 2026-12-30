'use client';

import type { CSSProperties } from 'react';
import { formatAmount, type MenuItem } from '@dar/contracts';
import { DishMeta } from './DishMeta';

interface DishRowProps {
  readonly item: MenuItem;
  readonly index: number;
  readonly onSelect: (item: MenuItem) => void;
}

export function DishRow({ item, index, onSelect }: DishRowProps) {
  const riseStyle = { '--i': index } as CSSProperties;

  if (item.soldOut) {
    return (
      <li className="rise break-inside-avoid border-b border-rule" style={riseStyle}>
        <div className="px-4 py-3.5 md:px-0">
          <div className="flex items-baseline gap-2">
            <span className="text-name font-semibold leading-tight text-ink-3">{item.name}</span>
            <span className="leader" aria-hidden />
            <span className="nums w-15 shrink-0 text-end text-name text-ink-3">
              {formatAmount(item.price.amount)}
            </span>
          </div>
          <p className="mt-1.5 text-meta font-medium text-ink-2">خلص النهاردة</p>
        </div>
      </li>
    );
  }

  const hasChoices = item.modifierGroups.length > 0;

  return (
    <li className="rise break-inside-avoid border-b border-rule" style={riseStyle}>
      <button
        type="button"
        onClick={() => onSelect(item)}
        aria-label={hasChoices ? `اختار ${item.name}` : `أضف ${item.name}`}
        className="flex w-full items-start gap-3 px-4 py-3.5 text-start md:px-0"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="text-name font-semibold leading-tight">{item.name}</span>
            <span className="leader" aria-hidden />
            <span className="nums w-15 shrink-0 text-end text-name font-semibold text-brand">
              {formatAmount(item.price.amount)}
            </span>
          </span>
          {item.nameAlt ? (
            <span className="font-latin mt-0.5 block text-[0.75rem] leading-tight text-ink-2">
              {item.nameAlt}
            </span>
          ) : null}
          {item.description ? (
            <span className="mt-1 block text-desc leading-[1.6] text-ink-2">
              {item.description}
            </span>
          ) : null}
          <DishMeta item={item} className="mt-2" />
        </span>

        <span
          aria-hidden
          className="mt-0.5 flex h-10 w-10 flex-none items-center justify-center rounded-md border border-ring text-[1.15rem] leading-none text-brand"
        >
          +
        </span>
      </button>
    </li>
  );
}
