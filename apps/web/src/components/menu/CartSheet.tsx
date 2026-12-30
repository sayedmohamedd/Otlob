'use client';

import { useEffect, useRef, useState } from 'react';
import { formatAmount, formatMoney } from '@dar/contracts';
import { linePriceMinor, type CartLine } from '@/lib/cart';

interface CartSheetProps {
  readonly open: boolean;
  readonly lines: readonly CartLine[];
  readonly totalMinor: number;
  readonly onClose: () => void;
  readonly onChangeQuantity: (lineId: string, quantity: number) => void;
  readonly onRemove: (lineId: string) => void;
}

export function CartSheet({
  open,
  lines,
  totalMinor,
  onClose,
  onChangeQuantity,
  onRemove,
}: CartSheetProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      document.body.style.overflow = 'hidden';
    }
    if (!open && dialog.open) dialog.close();
    if (!open) {
      document.body.style.overflow = '';
      setNotice(null);
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="cart-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="mx-auto mb-0 mt-auto max-h-[88dvh] w-full max-w-[430px] rounded-t-lg bg-card p-0 text-ink backdrop:bg-black/40 md:my-auto md:max-w-[560px] md:rounded-lg md:border md:border-ring"
    >
      <div className="flex max-h-[88dvh] flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-rule px-5 py-3">
          <h2 id="cart-title" className="text-title font-bold">
            السلة
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="اقفل"
            className="-me-1 flex h-11 w-11 items-center justify-center rounded-md text-[1.25rem] text-ink-2"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5">
          {lines.length === 0 ? (
            <p className="py-8 text-center text-body text-ink-2">
              السلة فاضية. اختار حاجة من المنيو.
            </p>
          ) : (
            <ul>
              {lines.map((line) => (
                <li key={line.id} className="border-b border-rule py-3">
                  <div className="flex items-baseline gap-2">
                    <span className="text-name font-semibold">{line.name}</span>
                    <span className="leader" aria-hidden />
                    <span className="nums w-15 shrink-0 text-end text-name font-semibold text-brand">
                      {formatAmount(linePriceMinor(line))}
                    </span>
                  </div>
                  {line.options.length > 0 ? (
                    <p className="mt-0.5 text-meta text-ink-2">
                      {line.options.map((option) => option.name).join('، ')}
                    </p>
                  ) : null}
                  {line.note ? <p className="mt-0.5 text-meta text-ink-2">{line.note}</p> : null}

                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center rounded-md border border-ring">
                      <button
                        type="button"
                        aria-label={`قلل ${line.name}`}
                        onClick={() => onChangeQuantity(line.id, line.quantity - 1)}
                        className="h-11 w-11 text-[1.125rem]"
                      >
                        −
                      </button>
                      <span className="nums w-8 text-center text-body font-semibold">
                        {line.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label={`زود ${line.name}`}
                        onClick={() => onChangeQuantity(line.id, line.quantity + 1)}
                        className="h-11 w-11 text-[1.125rem]"
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemove(line.id)}
                      className="text-desc font-medium text-ink-2 underline underline-offset-4"
                    >
                      امسح
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t border-rule px-5 py-3">
          <div className="flex items-baseline justify-between">
            <span className="text-body font-medium text-ink-2">الإجمالي</span>
            <span className="nums text-name font-semibold">
              {formatMoney({ amount: totalMinor, currency: 'EGP' })}
            </span>
          </div>

          <button
            type="button"
            disabled={lines.length === 0}
            onClick={() =>
              setNotice(
                'الإرسال للمطبخ مش متوصل في المرحلة دي. الطلب بيتسجل لما يخلص المطبخ والتذاكر.',
              )
            }
            className="mt-3 h-12 w-full rounded-md bg-brand text-body font-semibold text-paper disabled:opacity-40"
          >
            أرسل الطلب
          </button>

          {notice ? (
            <p aria-live="polite" className="mt-2 text-meta leading-[1.6] text-ink-2">
              {notice}
            </p>
          ) : null}
        </div>
      </div>
    </dialog>
  );
}
