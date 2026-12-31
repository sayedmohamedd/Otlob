'use client';

import {
  escalationOf,
  formatAge,
  modifierLabel,
  type KitchenTicket,
  type KitchenTicketItem,
} from '@dar/contracts';

interface TicketCardProps {
  readonly ticket: KitchenTicket;
  /** Server-corrected now, so the age is not the screen's own clock. */
  readonly nowMs: number;
  readonly busy: boolean;
  readonly onBump: (ticketId: string) => void;
  readonly onItem: (ticketId: string, item: KitchenTicketItem) => void;
}

const CARD: Record<string, string> = {
  fresh: 'border-ring bg-card text-ink',
  aging: 'border-brand-300 bg-brand-100 text-ink',
  late: 'border-black bg-black text-paper',
};

const ACTION: Record<string, string> = {
  fresh: 'bg-brand text-paper',
  aging: 'bg-brand text-paper',
  late: 'bg-paper text-black',
};

export function TicketCard({ ticket, nowMs, busy, onBump, onItem }: TicketCardProps) {
  const ageSeconds = Math.max(0, (nowMs - Date.parse(ticket.placedAt)) / 1000);
  const escalation = escalationOf(ageSeconds, ticket.targetPrepSeconds);

  return (
    <article className={`rounded-lg border-2 ${CARD[escalation]}`}>
      <header className="flex items-start justify-between gap-3 border-b border-current/15 px-5 pb-3 pt-4">
        <div>
          <p className="text-[0.95rem] leading-none opacity-70">طاولة</p>
          <p className="nums mt-1 text-[4.25rem] font-bold leading-none tracking-tight">
            {ticket.tableLabel}
          </p>
        </div>
        <div className="text-end">
          <p className="text-[0.95rem] leading-none opacity-70">دور</p>
          <p className="nums mt-1 text-[1.5rem] font-semibold leading-none">{ticket.round}</p>
          <p className="nums mt-3 text-[1.75rem] font-semibold leading-none">
            {formatAge(ageSeconds)}
          </p>
        </div>
      </header>

      <ul className="px-5 py-2">
        {ticket.items.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              disabled={busy}
              onClick={() => onItem(ticket.id, item)}
              className="flex w-full items-start gap-3 py-2 text-start disabled:opacity-60"
            >
              <span
                aria-hidden
                className={`mt-1 h-5 w-5 flex-none rounded-xs border-2 ${
                  item.status === 'READY'
                    ? 'border-current bg-current'
                    : item.status === 'STARTED'
                      ? 'border-current'
                      : 'border-current/40'
                }`}
              />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="nums text-[1.4rem] font-bold leading-none">
                    {item.quantity}×
                  </span>
                  <span className="text-[1.5rem] font-medium leading-tight">{item.name}</span>
                </span>
                {(item.modifiers ?? []).map((modifier, index) => (
                  <span
                    key={`${modifier.name}-${index}`}
                    className="mt-1 block text-[1.15rem] leading-snug opacity-80"
                  >
                    + {modifierLabel(modifier.group, modifier.name)}
                  </span>
                ))}
                {item.note ? (
                  <span className="mt-1 block text-[1.1rem] leading-snug opacity-80">
                    {item.note}
                  </span>
                ) : null}
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div className="px-5 pb-4 pt-1">
        <button
          type="button"
          disabled={busy}
          onClick={() => onBump(ticket.id)}
          className={`h-16 w-full rounded-md text-[1.35rem] font-bold disabled:opacity-60 ${ACTION[escalation]}`}
        >
          خلص · امسح التذكرة
        </button>
      </div>
    </article>
  );
}
