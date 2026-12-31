'use client';

import { useEffect, useRef } from 'react';
import { formatAmount, formatMoney, type PlacedOrder, type TableSessionView } from '@dar/contracts';
import { linePriceMinor, type CartLine } from '@/lib/cart';

interface CartSheetProps {
  readonly open: boolean;
  readonly lines: readonly CartLine[];
  readonly totalMinor: number;
  readonly session: TableSessionView | null;
  readonly sending: boolean;
  readonly error: string | null;
  readonly sent: PlacedOrder | null;
  readonly onClose: () => void;
  readonly onChangeQuantity: (lineId: string, quantity: number) => void;
  readonly onRemove: (lineId: string) => void;
  readonly onSend: () => void;
}

/**
 * What this round costs, added up from the lines the server priced. The order
 * total is the whole bill, which is not what the guest just agreed to pay.
 */
function roundTotalMinor(order: PlacedOrder): number {
  return order.lines.reduce((total, line) => total + line.lineTotal.amount, 0);
}

export function CartSheet({
  open,
  lines,
  totalMinor,
  session,
  sending,
  error,
  sent,
  onClose,
  onChangeQuantity,
  onRemove,
  onSend,
}: CartSheetProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      document.body.style.overflow = 'hidden';
    }
    if (!open && dialog.open) dialog.close();
    if (!open) document.body.style.overflow = '';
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
            {sent ? 'الطلب وصل' : 'السلة'}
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

        {sent ? (
          <div className="px-5 py-6">
            <p className="text-title font-bold leading-tight">المطبخ استلم طلبك</p>
            <p className="mt-2 text-body leading-[1.7] text-ink-2">
              طاولة <span className="nums">{sent.tableLabel}</span> · دور{' '}
              <span className="nums">{sent.round}</span>
            </p>
            <p className="nums mt-4 text-title font-semibold text-brand">
              {formatMoney({ amount: roundTotalMinor(sent), currency: 'EGP' })}
            </p>
            <p className="mt-1 text-meta leading-[1.6] text-ink-3">
              إجمالي الدور ده. الفاتورة كلها لحد دلوقتي{' '}
              <span className="nums">{formatAmount(sent.totals.total.amount)}</span> ج.م.
            </p>
            <p className="mt-2 text-desc leading-[1.7] text-ink-2">
              {sent.needsConfirmation
                ? 'الطلب متسجل، والجرسون لسه بيأكده قبل ما المطبخ يبدأ.'
                : 'لو عايز تزود حاجة، اختار من المنيو تاني.'}
            </p>
            <ul className="mt-4 border-t border-rule">
              {sent.lines.map((line) => (
                <li key={line.id} className="flex items-baseline gap-2 border-b border-rule py-2">
                  <span className="nums w-6 text-desc text-ink-2">{line.quantity}×</span>
                  <span className="text-body">{line.name}</span>
                  <span className="leader" aria-hidden />
                  <span className="nums text-body font-semibold text-brand">
                    {formatAmount(line.lineTotal.amount)}
                  </span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={onClose}
              className="mt-5 h-12 w-full rounded-md bg-brand text-body font-semibold text-paper"
            >
              تمام
            </button>
          </div>
        ) : (
          <>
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
                      {line.note ? (
                        <p className="mt-0.5 text-meta text-ink-2">{line.note}</p>
                      ) : null}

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
              <p className="mt-1 text-meta leading-[1.6] text-ink-3">
                الأسعار شاملة الضريبة. السيرفر هو اللي بيحسب الفاتورة.
              </p>

              <button
                type="button"
                disabled={lines.length === 0 || sending || session === null}
                onClick={onSend}
                className="mt-3 h-12 w-full rounded-md bg-brand text-body font-semibold text-paper disabled:opacity-40"
              >
                {sending ? 'بيتبعت…' : session === null ? 'بنجهز الطاولة…' : 'أرسل الطلب'}
              </button>

              {error ? (
                <p aria-live="polite" className="mt-2 text-meta leading-[1.6] text-brand">
                  {error}
                </p>
              ) : (
                <p className="mt-2 text-meta leading-[1.6] text-ink-2">
                  {session
                    ? `الطلب هيتسجل على طاولة ${session.tableLabel}.`
                    : 'بنأكد الطاولة قبل الإرسال.'}
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
