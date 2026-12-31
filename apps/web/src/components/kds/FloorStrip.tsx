'use client';

import type { TableDisplayStatus, TableRow } from '@dar/contracts';

const LABEL: Record<TableDisplayStatus, string> = {
  FREE: 'فاضية',
  SEATED: 'قاعدين',
  ORDERED: 'اتطلب',
  EATING: 'بيأكلوا',
  BILL: 'الحساب',
  CLEANING: 'تنضيف',
  OUT_OF_SERVICE: 'مقفولة',
};

/** The floor in one line: which tables are working and how far along they are. */
export function FloorStrip({ tables }: { readonly tables: readonly TableRow[] }) {
  const busy = tables.filter(
    (table) => table.status !== 'FREE' && table.status !== 'OUT_OF_SERVICE',
  );

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-rule bg-paper px-8 py-2">
      <span className="text-[1.05rem] text-ink-2">الصالة</span>
      {busy.length === 0 ? (
        <span className="text-[1.05rem] text-ink-2">مفيش طاولات مفتوحة</span>
      ) : (
        busy.map((table) => (
          <span
            key={table.id}
            className={`flex items-center gap-2 rounded-sm border px-3 py-1.5 text-[1.05rem] leading-none ${
              table.status === 'BILL'
                ? 'border-black bg-black text-paper'
                : 'border-ring bg-card text-ink'
            }`}
          >
            <span className="nums font-semibold">{table.label}</span>
            <span className="opacity-70">{LABEL[table.status]}</span>
          </span>
        ))
      )}
    </div>
  );
}
