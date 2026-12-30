import type { ItemFacts } from '@dar/contracts';
import { dishFacts } from '@/lib/format';

/**
 * The small facts line under a dish: weight, calories, heat, prep time, in that
 * order, separated by a hairline dot. It renders only what the API sent, so a
 * dish whose spec is not written down shows fewer facts, not made-up ones.
 */
export function DishMeta({
  item,
  className = '',
}: {
  readonly item: ItemFacts;
  readonly className?: string;
}) {
  const facts = dishFacts(item);
  if (facts.length === 0) return null;

  return (
    <span
      className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-meta leading-none text-ink-3 ${className}`}
    >
      {facts.map((fact, index) => (
        <span key={fact.key} className="flex items-center gap-2">
          {index > 0 ? (
            <span aria-hidden className="h-1 w-1 flex-none rounded-pill bg-rule-2" />
          ) : null}
          <span className="whitespace-nowrap">
            {fact.value ? (
              <>
                <span className="nums">{fact.value}</span> {fact.label}
              </>
            ) : (
              fact.label
            )}
          </span>
        </span>
      ))}
    </span>
  );
}
