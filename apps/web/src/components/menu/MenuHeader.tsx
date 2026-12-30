import type { MenuResponse } from '@dar/contracts';

export function MenuHeader({ menu }: { readonly menu: MenuResponse }) {
  const table = menu.table;

  return (
    <header className="flex items-center justify-between gap-4 px-4 pb-2.5 pt-3.5 md:px-0 md:pb-4 md:pt-6">
      <div className="min-w-0">
        <h1 className="truncate text-name font-semibold leading-tight md:text-title">
          {menu.tenant.name}
        </h1>
        <p className="mt-1 truncate text-meta leading-none text-ink-2">
          {menu.branch.name}
          {table?.zone ? ` · ${table.zone}` : ''}
        </p>
      </div>

      {table ? (
        <div className="flex flex-none items-center gap-2 rounded-sm bg-black px-3 py-2 text-paper">
          <span className="text-meta leading-none opacity-70">طاولة</span>
          <span className="nums text-table font-semibold leading-none">{table.label}</span>
        </div>
      ) : null}
    </header>
  );
}
