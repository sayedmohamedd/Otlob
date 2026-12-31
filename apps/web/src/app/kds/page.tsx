import Link from 'next/link';
import { fetchStations } from '@/lib/order-api';
import { ticketCountShort } from '@/lib/format';

export const dynamic = 'force-dynamic';

/** Pick a station. In a kitchen this page is bookmarked once, per screen. */
export default async function KitchenHomePage() {
  const token = process.env.KDS_DEVICE_TOKEN ?? 'dev-kds-token';
  const result = await fetchStations(token);

  return (
    <main className="min-h-dvh bg-paper px-8 py-10 text-ink">
      <h1 className="text-[2rem] font-bold">شاشة المطبخ</h1>
      <p className="mt-2 text-[1.05rem] text-ink-2">اختار المحطة اللي الشاشة دي بتعرضها.</p>

      {!result.ok ? (
        <p className="mt-6 text-[1.05rem] text-brand">
          مش قادرين نوصل للسيرفر ({result.code}). اتأكد إن الـ API شغال.
        </p>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {result.data.map((station) => (
            <li key={station.id}>
              <Link
                href={`/kds/${station.id}`}
                className="flex items-center justify-between rounded-md border border-ring bg-card px-5 py-4 text-[1.25rem] font-semibold"
              >
                <span>{station.name}</span>
                <span className="text-[1rem] text-ink-3">
                  {ticketCountShort(station.openTickets)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
