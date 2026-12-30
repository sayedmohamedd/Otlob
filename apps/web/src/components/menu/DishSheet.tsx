'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { formatAmount, type MenuItem, type ModifierGroup } from '@dar/contracts';
import { buildLine, type CartLine, type CartOption } from '@/lib/cart';
import { DishMeta } from './DishMeta';

interface DishSheetProps {
  readonly item: MenuItem | null;
  readonly onClose: () => void;
  readonly onAdd: (line: CartLine) => void;
}

function defaultSelections(item: MenuItem): Record<string, string[]> {
  const selections: Record<string, string[]> = {};
  for (const group of item.modifierGroups) {
    const fallback = group.options.find((option) => option.isAvailable);
    const preselected = group.options.find((option) => option.isDefault && option.isAvailable);
    const chosen = preselected ?? (group.isRequired ? fallback : undefined);
    selections[group.id] = chosen ? [chosen.id] : [];
  }
  return selections;
}

function collectOptions(item: MenuItem, selections: Record<string, string[]>): CartOption[] {
  return item.modifierGroups.flatMap((group) =>
    (selections[group.id] ?? []).flatMap((optionId) => {
      const option = group.options.find((candidate) => candidate.id === optionId);
      return option
        ? [{ optionId: option.id, name: option.name, priceDeltaMinor: option.priceDelta.amount }]
        : [];
    }),
  );
}

function firstUnmetRule(
  groups: readonly ModifierGroup[],
  selections: Record<string, string[]>,
): string | null {
  for (const group of groups) {
    const chosen = selections[group.id]?.length ?? 0;
    if (group.isRequired && chosen < Math.max(1, group.minSelect)) return `اختار ${group.name}`;
    if (chosen < group.minSelect) return `اختار ${group.minSelect} من ${group.name}`;
  }
  return null;
}

export function DishSheet({ item, onClose, onAdd }: DishSheetProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [selections, setSelections] = useState<Record<string, string[]>>({});
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (item && !dialog.open) {
      dialog.showModal();
      document.body.style.overflow = 'hidden';
    }
    if (!item && dialog.open) dialog.close();
    if (!item) document.body.style.overflow = '';
  }, [item]);

  useEffect(() => {
    if (!item) return;
    setSelections(defaultSelections(item));
    setQuantity(1);
    setNote('');
  }, [item]);

  const options = useMemo(() => (item ? collectOptions(item, selections) : []), [item, selections]);
  const unitMinor =
    (item?.price.amount ?? 0) + options.reduce((total, o) => total + o.priceDeltaMinor, 0);
  const blocked = item ? firstUnmetRule(item.modifierGroups, selections) : null;

  const toggle = (group: ModifierGroup, optionId: string): void => {
    setSelections((current) => {
      const chosen = current[group.id] ?? [];
      if (group.selectionType === 'SINGLE') return { ...current, [group.id]: [optionId] };
      if (chosen.includes(optionId)) {
        return { ...current, [group.id]: chosen.filter((id) => id !== optionId) };
      }
      if (chosen.length >= group.maxSelect) return current;
      return { ...current, [group.id]: [...chosen, optionId] };
    });
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="dish-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="mx-auto mb-0 mt-auto max-h-[88dvh] w-full max-w-[430px] rounded-t-lg bg-card p-0 text-ink backdrop:bg-black/40 md:my-auto md:max-w-[560px] md:rounded-lg md:border md:border-ring"
    >
      {item ? (
        <div className="flex max-h-[88dvh] flex-col">
          <div className="flex-1 overflow-y-auto px-5 pb-5 pt-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 id="dish-title" className="text-title font-bold leading-tight">
                  {item.name}
                </h2>
                {item.nameAlt ? (
                  <p className="font-latin mt-1 text-meta text-ink-2">{item.nameAlt}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="اقفل"
                className="-me-1 flex h-11 w-11 flex-none items-center justify-center rounded-md text-[1.25rem] text-ink-2"
              >
                ✕
              </button>
            </div>

            {item.description ? (
              <p className="mt-2 text-desc leading-[1.6] text-ink-2">{item.description}</p>
            ) : null}

            <DishMeta item={item} className="mt-3" />

            {item.modifierGroups.map((group) => (
              <fieldset key={group.id} className="mt-5 border-t border-rule pt-3">
                <legend className="flex w-full items-baseline justify-between gap-2 pb-2 text-body font-semibold">
                  <span>{group.name}</span>
                  <span className="text-meta font-normal text-ink-2">
                    {group.isRequired ? 'مطلوب' : `لحد ${group.maxSelect}`}
                  </span>
                </legend>

                {group.selectionType === 'SINGLE' ? (
                  <div className="flex flex-wrap gap-2">
                    {group.options.map((option) => {
                      const selected = (selections[group.id] ?? []).includes(option.id);
                      return (
                        <button
                          key={option.id}
                          type="button"
                          aria-pressed={selected}
                          disabled={!option.isAvailable}
                          onClick={() => toggle(group, option.id)}
                          className={`min-h-11 flex-1 basis-28 rounded-md border px-3 py-2 text-body disabled:opacity-40 ${
                            selected
                              ? 'border-brand bg-brand text-paper'
                              : 'border-ring bg-card text-ink'
                          }`}
                        >
                          <span className="block">{option.name}</span>
                          {option.priceDelta.amount > 0 ? (
                            <span className="nums block text-meta opacity-80">
                              +{formatAmount(option.priceDelta.amount)}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <ul>
                    {group.options.map((option) => {
                      const selected = (selections[group.id] ?? []).includes(option.id);
                      return (
                        <li key={option.id}>
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={selected}
                            disabled={!option.isAvailable}
                            onClick={() => toggle(group, option.id)}
                            className="flex min-h-11 w-full items-center gap-3 text-start disabled:opacity-40"
                          >
                            <span
                              aria-hidden
                              className={`flex h-6 w-6 flex-none items-center justify-center rounded-xs border text-meta ${
                                selected
                                  ? 'border-brand bg-brand text-paper'
                                  : 'border-ring bg-card text-transparent'
                              }`}
                            >
                              ✓
                            </span>
                            <span className="flex-1 text-body">{option.name}</span>
                            {option.priceDelta.amount > 0 ? (
                              <span className="nums text-desc text-ink-2">
                                +{formatAmount(option.priceDelta.amount)}
                              </span>
                            ) : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </fieldset>
            ))}

            <label className="mt-5 block border-t border-rule pt-3">
              <span className="block pb-2 text-body font-semibold">ملاحظة للمطبخ</span>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={2}
                maxLength={200}
                placeholder="حساسية من السمسم، سكر زيادة، أي حاجة"
                className="w-full resize-none rounded-md border border-ring bg-card px-3 py-2 text-body placeholder:text-ink-3"
              />
            </label>
          </div>

          <div className="border-t border-rule bg-card px-5 py-3">
            <div className="flex items-center gap-3">
              <div className="flex items-center rounded-md border border-ring">
                <button
                  type="button"
                  aria-label="قلل الكمية"
                  onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                  className="h-11 w-11 text-[1.125rem] text-ink"
                >
                  −
                </button>
                <span className="nums w-8 text-center text-body font-semibold">{quantity}</span>
                <button
                  type="button"
                  aria-label="زود الكمية"
                  onClick={() => setQuantity((current) => Math.min(20, current + 1))}
                  className="h-11 w-11 text-[1.125rem] text-ink"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                disabled={blocked !== null}
                onClick={() => onAdd(buildLine(item, options, quantity, note.trim()))}
                className="h-11 flex-1 rounded-md bg-brand text-body font-semibold text-paper disabled:opacity-40"
              >
                أضف للسلة · <span className="nums">{formatAmount(unitMinor * quantity)}</span>
              </button>
            </div>
            {blocked ? <p className="mt-2 text-meta text-ink-2">{blocked}</p> : null}
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
