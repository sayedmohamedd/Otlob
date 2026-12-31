'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { MenuItem, MenuResponse, PlacedOrder } from '@dar/contracts';
import { useCart } from '@/lib/use-cart';
import { useSession } from '@/lib/use-session';
import { buildLine } from '@/lib/cart';
import { submitOrder } from '@/lib/order-api';
import { orderErrorMessage } from '@/lib/order-request';
import { CartBar } from './CartBar';
import { CartSheet } from './CartSheet';
import { CategoryNav } from './CategoryNav';
import { DishRow } from './DishRow';
import { DishSheet } from './DishSheet';
import { MenuHeader } from './MenuHeader';
import { SectionHeader } from './SectionHeader';

const DESKTOP = '(min-width: 768px)';
const SWIPE_MIN_PX = 56;

export function MenuScreen({ menu, qr }: { readonly menu: MenuResponse; readonly qr: string }) {
  const { categories } = menu;
  const [activeId, setActiveId] = useState(categories.at(0)?.id ?? '');
  const [sheetItem, setSheetItem] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const cart = useCart(qr);
  const { session } = useSession(qr);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sent, setSent] = useState<PlacedOrder | null>(null);
  // One key per attempt: a retry after a dropped connection returns the round
  // that was already written instead of cooking it twice (design 4.1).
  const idempotencyKey = useRef<string | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const activeIndex = Math.max(
    0,
    categories.findIndex((category) => category.id === activeId),
  );

  /* Which category the guest is looking at, on the wide screen where all of them
     are on one page. On the phone the visible section is the active one already. */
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

  /* The breakpoint changes the interaction, not just the width: on a wide screen
     the pills jump down a single page, on a phone they swap the band. */
  const selectCategory = useCallback((id: string) => {
    setActiveId(id);
    if (window.matchMedia(DESKTOP).matches) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      document
        .getElementById(`cat-${id}`)
        ?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      return;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  /* A sideways thumb on the dish list moves one category. In RTL the next
     category sits to the left, so a rightward swipe is "next". */
  const onTouchStart = (event: React.TouchEvent): void => {
    const touch = event.touches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  };

  const onTouchEnd = (event: React.TouchEvent): void => {
    const start = touchStart.current;
    touchStart.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.4) return;

    const next = categories.at(activeIndex + (dx > 0 ? 1 : -1));
    if (!next) return;
    setActiveId(next.id);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const send = useCallback(async (): Promise<void> => {
    if (!session || sending || cart.lines.length === 0) return;
    const key = idempotencyKey.current ?? crypto.randomUUID();
    idempotencyKey.current = key;

    setSending(true);
    setSendError(null);
    const result = await submitOrder(session, cart.lines, key);
    setSending(false);

    if (result.ok) {
      setSent(result.data);
      cart.clear();
      idempotencyKey.current = null;
      return;
    }
    setSendError(orderErrorMessage(result.code, result.details));
  }, [cart, sending, session]);

  const closeCart = (): void => {
    setCartOpen(false);
    setSent(null);
    setSendError(null);
  };

  const selectItem = (item: MenuItem): void => {
    if (item.modifierGroups.length === 0) {
      cart.add(buildLine(item, [], 1, ''));
      return;
    }
    setSheetItem(item);
  };

  return (
    <main className="min-h-dvh bg-paper pb-28 md:pb-32">
      <div className="mx-auto w-full max-w-[1120px]">
        <div className="sticky top-0 z-30 border-b border-rule bg-paper">
          <MenuHeader menu={menu} />
          <CategoryNav categories={categories} activeId={activeId} onSelect={selectCategory} />
        </div>

        <div onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          {categories.map((category) => {
            const isActive = category.id === activeId;
            return (
              <section
                key={category.id}
                id={`cat-${category.id}`}
                className={`scroll-mt-[7.5rem] ${isActive ? 'block' : 'hidden md:block'}`}
              >
                <SectionHeader name={category.name} count={category.items.length} />
                <ul className="md:columns-2 md:gap-x-12">
                  {category.items.map((item, index) => (
                    <DishRow key={item.id} item={item} index={index} onSelect={selectItem} />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>

        <footer className="px-4 py-6 text-meta leading-[1.7] text-ink-3 md:px-0 md:py-10">
          الأسعار بالجنيه المصري. لو عندك حساسية من أي مكوّن قولها للجرسون قبل الأكل.
        </footer>
      </div>

      <CartBar
        count={cart.totals.count}
        totalMinor={cart.totals.totalMinor}
        onOpen={() => setCartOpen(true)}
      />

      <DishSheet
        item={sheetItem}
        onClose={() => setSheetItem(null)}
        onAdd={(line) => {
          cart.add(line);
          setSheetItem(null);
        }}
      />

      <CartSheet
        open={cartOpen}
        lines={cart.lines}
        totalMinor={cart.totals.totalMinor}
        session={session}
        sending={sending}
        error={sendError}
        sent={sent}
        onClose={closeCart}
        onChangeQuantity={cart.changeQuantity}
        onRemove={cart.remove}
        onSend={() => void send()}
      />
    </main>
  );
}
