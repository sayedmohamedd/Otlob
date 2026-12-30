'use client';

import { useEffect, useRef } from 'react';
import type { MenuCategory } from '@dar/contracts';

interface CategoryNavProps {
  readonly categories: readonly MenuCategory[];
  readonly activeId: string;
  readonly onSelect: (id: string) => void;
}

/**
 * The category band: one row of pills you can flick sideways with a thumb, with
 * the active category filled black. On a wide screen the same band is the
 * jump-to-section control for the single scrolling page.
 */
export function CategoryNav({ categories, activeId, onSelect }: CategoryNavProps) {
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>(`[data-cat="${activeId}"]`);
    active?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [activeId]);

  return (
    <nav
      ref={navRef}
      aria-label="أقسام المنيو"
      className="no-scrollbar flex gap-2 overflow-x-auto px-4 pb-3 md:px-0 md:pb-4"
    >
      {categories.map((category) => {
        const isActive = category.id === activeId;
        return (
          <a
            key={category.id}
            data-cat={category.id}
            href={`#cat-${category.id}`}
            aria-current={isActive ? 'true' : undefined}
            onClick={(event) => {
              event.preventDefault();
              onSelect(category.id);
            }}
            className={`flex-none rounded-pill border px-4 py-2 text-body leading-none ${
              isActive
                ? 'border-ink bg-ink font-medium text-paper'
                : 'border-ring bg-card text-ink-2'
            }`}
          >
            {category.name}
          </a>
        );
      })}
    </nav>
  );
}
