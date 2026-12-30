import { countFact } from '@/lib/format';

/**
 * One band, one idea: the category name, how many dishes are in it, and a
 * hairline that runs to the end of the row. It replaces the tab strip as the
 * thing that says where you are.
 */
export function SectionHeader({ name, count }: { readonly name: string; readonly count: number }) {
  const badge = countFact(count);

  return (
    <div className="flex items-center gap-3 px-4 pb-2.5 pt-7 md:px-0 md:pb-3 md:pt-12">
      <h2 className="text-title font-bold leading-tight">{name}</h2>
      <span className="flex flex-none items-center gap-1 rounded-pill border border-ring px-2.5 py-1 text-meta leading-none text-ink-2">
        {badge.value ? <span className="nums">{badge.value}</span> : null}
        <span>{badge.label}</span>
      </span>
      <span aria-hidden className="h-px flex-1 bg-rule" />
    </div>
  );
}
