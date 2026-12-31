'use client';

import { useEffect, useState } from 'react';
import type { KitchenTicket } from '@dar/contracts';
import { escalationOf } from '@dar/contracts';
import { FloorStrip } from './FloorStrip';
import { TicketCard } from './TicketCard';
import { useLateAlarm } from './alarm';
import { useKitchenBoard, type LinkState } from './use-kitchen-board';
import { itemAction, ticketAction } from '@/lib/order-api';

const COLUMNS: { status: KitchenTicket['status']; title: string }[] = [
  { status: 'OPEN', title: 'جديد' },
  { status: 'IN_PROGRESS', title: 'على النار' },
  { status: 'READY', title: 'جاهز' },
];

/** Arabic counts: 1, 2, 3-10 and 11+ each take a different form of the noun. */
function ticketCountLabel(count: number): string {
  if (count === 1) return 'تذكرة واحدة على الشاشة';
  if (count === 2) return 'تذكرتين على الشاشة';
  if (count >= 3 && count <= 10) return `${count} تذاكر على الشاشة`;
  return `${count} تذكرة على الشاشة`;
}

const LINK_LABEL: Record<LinkState, string> = {
  connecting: 'بيوصل…',
  live: 'متصل',
  polling: 'بيحدّث كل ٥ ثواني',
};

export function KdsBoard({
  stationId,
  stationName,
  token,
}: {
  readonly stationId: string;
  readonly stationName: string;
  readonly token: string;
}) {
  const { tickets, tables, link, offsetMs, error, refresh } = useKitchenBoard(stationId, token);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);

  const serverNow = nowMs - offsetMs;
  const hasLate = tickets.some(
    (ticket) =>
      escalationOf(
        Math.max(0, (serverNow - Date.parse(ticket.placedAt)) / 1000),
        ticket.targetPrepSeconds,
      ) === 'late',
  );
  const alarm = useLateAlarm(hasLate);

  const bump = async (ticketId: string): Promise<void> => {
    setBusyId(ticketId);
    await ticketAction(ticketId, 'bump', token);
    setBusyId(null);
    refresh();
  };

  const setItem = async (ticketId: string, itemId: string, status: 'STARTED' | 'READY') => {
    setBusyId(ticketId);
    await itemAction(ticketId, itemId, status, token);
    setBusyId(null);
    refresh();
  };

  return (
    <main
      className="min-h-dvh bg-paper text-ink"
      data-audio={alarm.status}
      data-alarm-count={alarm.alarms}
    >
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-rule px-8 py-4">
        <div className="flex items-baseline gap-4">
          <h1 className="text-[1.9rem] font-bold leading-none">المطبخ</h1>
          <p className="text-[1.5rem] font-medium leading-none text-ink-2">{stationName}</p>
          <p className="nums text-[1.1rem] leading-none text-ink-3">
            {new Date(serverNow).toLocaleTimeString('en-GB', {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`rounded-sm border px-3 py-1.5 text-[0.95rem] leading-none ${
              link === 'live' ? 'border-green-700 text-green-700' : 'border-ring text-ink-2'
            }`}
          >
            {LINK_LABEL[link]}
          </span>

          <button
            type="button"
            onClick={alarm.status === 'blocked' ? alarm.enable : alarm.toggleMute}
            className={`h-11 rounded-md border px-4 text-[1rem] font-semibold ${
              alarm.status === 'armed'
                ? 'border-green-700 text-green-700'
                : alarm.status === 'muted'
                  ? 'border-ink bg-ink text-paper'
                  : 'border-brand text-brand'
            }`}
          >
            {alarm.status === 'armed'
              ? 'الصوت شغال'
              : alarm.status === 'muted'
                ? 'الصوت مقفول'
                : 'شغّل صوت التأخير'}
          </button>
        </div>
      </header>

      <FloorStrip tables={tables} />

      {error ? (
        <p className="border-b border-rule bg-brand-100 px-8 py-2 text-[1rem] text-ink">
          آخر تحديث فشل ({error}). الشاشة بتعرض آخر حالة معروفة.
        </p>
      ) : null}

      <div className="grid grid-cols-3 items-start gap-5 px-8 py-6">
        {COLUMNS.map((column) => {
          const inColumn = tickets.filter((ticket) => ticket.status === column.status);
          return (
            <section key={column.status} aria-label={column.title}>
              <div className="mb-3 flex items-baseline gap-3 border-b border-rule pb-2">
                <h2 className="text-[1.35rem] font-bold leading-none">{column.title}</h2>
                <span className="nums text-[1.1rem] leading-none text-ink-3">
                  {inColumn.length}
                </span>
              </div>
              <div className="flex flex-col gap-4">
                {inColumn.map((ticket) => (
                  <TicketCard
                    key={ticket.id}
                    ticket={ticket}
                    nowMs={serverNow}
                    busy={busyId === ticket.id}
                    onBump={(id) => void bump(id)}
                    onItem={(id, item) =>
                      void setItem(
                        id,
                        item.id,
                        item.status === 'PENDING'
                          ? 'STARTED'
                          : item.status === 'STARTED'
                            ? 'READY'
                            : 'READY',
                      )
                    }
                  />
                ))}
                {inColumn.length === 0 ? (
                  <p className="py-6 text-[1.05rem] text-ink-3">مفيش تذاكر</p>
                ) : null}
              </div>
            </section>
          );
        })}
      </div>

      <footer className="flex items-center justify-between border-t border-rule px-8 py-3 text-[0.95rem] text-ink-3">
        <span>التأخير بيتحسب من وقت الطلب: أحمر فاتح عند الوقت المستهدف، أسود عند مرة ونص.</span>
        <span className="nums">{ticketCountLabel(tickets.length)}</span>
      </footer>
    </main>
  );
}
