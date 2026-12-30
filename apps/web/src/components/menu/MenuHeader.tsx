import type { MenuResponse } from '@dar/contracts';

export function MenuHeader({ menu }: { menu: MenuResponse }) {
  const table = menu.table;

  return (
    <header className="flex items-start justify-between gap-3 border-b border-rule px-4 pb-2.5 pt-3">
      <div className="min-w-0">
        <h1 className="text-name font-semibold leading-tight">{menu.tenant.name}</h1>
        <p className="mt-0.5 text-meta text-ink-2">
          {menu.branch.name}
          {table?.zone ? ` · ${table.zone}` : ''}
        </p>
      </div>

      {table ? (
        <div className="flex-none rounded-md bg-black px-2.5 py-1.5 text-center text-paper">
          <span className="block text-[0.625rem] leading-none opacity-75">طاولة</span>
          <span className="nums mt-0.5 block text-table font-semibold leading-none">
            {table.label}
          </span>
        </div>
      ) : null}
    </header>
  );
}
