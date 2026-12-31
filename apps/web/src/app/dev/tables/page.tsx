import { createHash } from 'node:crypto';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import QRCode from 'qrcode';
import { getApiServices } from '@dar/api/serverless';

export const dynamic = 'force-dynamic';

/**
 * Development tool: the floor's QR codes, for trying the customer flow from a
 * phone. Off unless ALLOW_DEV_TOOLS=1, so it cannot appear on a deployment that
 * did not ask for it, and nothing in the customer flow links to it.
 *
 * The table token is not stored: the table keeps a sha256 of it. This page takes
 * the dev convention (`devtable<label>`), hashes it and only prints a code when
 * the hash matches the row, so a rotated or real token is never guessed at.
 */
const DEV_TOKEN_PREFIX = 'devtable';

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export default async function DevTablesPage() {
  if (process.env.ALLOW_DEV_TOOLS !== '1') notFound();

  const { prisma } = await getApiServices();
  const branch = await prisma.branch.findFirst({
    where: { isActive: true },
    orderBy: { createdAt: 'asc' },
  });
  if (!branch) {
    return (
      <main className="min-h-dvh bg-paper px-6 py-10 text-ink">
        <p className="text-brand">No active branch is configured.</p>
      </main>
    );
  }

  const tables = await prisma.restaurantTable.findMany({
    where: { tenantId: branch.tenantId, branchId: branch.id },
    orderBy: [{ sortOrder: 'asc' }],
  });

  const headerList = await headers();
  const host = headerList.get('host') ?? 'otlob-one.vercel.app';
  const proto = headerList.get('x-forwarded-proto') ?? 'https';
  const origin = `${proto}://${host}`;

  const rows = await Promise.all(
    tables.map(async (table) => {
      const token = `${DEV_TOKEN_PREFIX}${table.label}`;
      const matches = hashToken(token) === table.qrTokenHash;
      const url = `${origin}/t/${token}`;
      const svg = matches
        ? await QRCode.toString(url, { type: 'svg', margin: 1, width: 168, errorCorrectionLevel: 'M' })
        : null;
      return {
        id: table.id,
        label: table.label,
        zone: table.zone,
        seats: table.seats,
        token: matches ? token : null,
        url,
        svg,
      };
    }),
  );

  return (
    <main className="min-h-dvh bg-paper px-6 py-10 text-ink">
      <div className="mx-auto flex max-w-[1100px] flex-col gap-8">
        <header className="flex flex-col gap-3 border-b border-ring pb-6">
          <p className="w-fit rounded-md bg-brand px-3 py-1 text-[0.85rem] font-bold text-white">
            DEV ONLY — not part of the customer flow
          </p>
          <h1 className="text-[2rem] font-bold">طاولات التطوير · Dev tables</h1>
          <p className="text-[1.05rem] text-ink-2">
            {branch.name} · scan a code with a phone to open that table&apos;s menu and order against{' '}
            {origin}. The code encodes the table&apos;s real token, checked against its stored hash.
          </p>
        </header>

        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map((row) => (
            <li key={row.id} className="flex gap-4 rounded-md border border-ring bg-card p-4">
              <div className="flex h-[168px] w-[168px] shrink-0 items-center justify-center rounded-sm bg-white p-1">
                {row.svg ? (
                  <div
                    className="h-full w-full [&>svg]:h-full [&>svg]:w-full"
                    // Generated here from the token, never from stored markup.
                    dangerouslySetInnerHTML={{ __html: row.svg }}
                  />
                ) : (
                  <span className="px-2 text-center text-[0.85rem] text-ink-3">
                    No dev token for this table
                  </span>
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <p className="text-[1.5rem] font-bold leading-none">طاولة {row.label}</p>
                <p className="text-[0.9rem] text-ink-3">
                  {row.zone ?? '—'} · {row.seats} seats
                </p>
                <p className="mt-2 break-all font-mono text-[0.8rem] text-ink-2">{row.token ?? '—'}</p>
                <p className="break-all text-[0.75rem] text-ink-3">{row.url}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
