'use client';

import { useEffect, useRef, useState } from 'react';
import type { MenuCategory } from '@dar/contracts';

export function CategoryStrip({ categories }: { categories: readonly MenuCategory[] }) {
  const [activeId, setActiveId] = useState(categories.at(0)?.id ?? '');
  const navRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const sections = categories
      .map((category) => document.getElementById(`cat-${category.id}`))
      .filter((section): section is HTMLElement => section !== null);
    if (sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((left, right) => left.boundingClientRect.top - right.boundingClientRect.top)
          .at(0);
        if (visible) setActiveId(visible.target.id.replace('cat-', ''));
      },
      { rootMargin: '-160px 0px -55% 0px', threshold: 0 },
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [categories]);

  useEffect(() => {
    const nav = navRef.current;
    const active = nav?.querySelector<HTMLElement>(`[data-cat="${activeId}"]`);
    active?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [activeId]);

  return (
    <nav
      ref={navRef}
      aria-label="أقسام المنيو"
      className="no-scrollbar flex gap-5 overflow-x-auto border-b border-rule px-4"
    >
      {categories.map((category) => {
        const isActive = category.id === activeId;
        return (
          <a
            key={category.id}
            data-cat={category.id}
            href={`#cat-${category.id}`}
            aria-current={isActive ? 'true' : undefined}
            className={`flex-none border-b-2 py-2.5 text-body font-medium ${
              isActive ? 'border-brand text-ink' : 'border-transparent text-ink-2'
            }`}
          >
            {category.name}
          </a>
        );
      })}
    </nav>
  );
}
