'use client';

import { useState } from 'react';
import type { MenuItem, MenuResponse } from '@dar/contracts';
import { useCart } from '@/lib/use-cart';
import { buildLine } from '@/lib/cart';
import { CartBar } from './CartBar';
import { CartSheet } from './CartSheet';
import { CategoryStrip } from './CategoryStrip';
import { DishRow } from './DishRow';
import { DishSheet } from './DishSheet';
import { MenuHeader } from './MenuHeader';

export function MenuScreen({ menu, qr }: { readonly menu: MenuResponse; readonly qr: string }) {
  const [sheetItem, setSheetItem] = useState<MenuItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const cart = useCart(qr);

  const selectItem = (item: MenuItem): void => {
    if (item.modifierGroups.length === 0) {
      cart.add(buildLine(item, [], 1, ''));
      return;
    }
    setSheetItem(item);
  };

  return (
    <main className="mx-auto min-h-dvh max-w-[430px] bg-paper pb-24">
      <div className="sticky top-0 z-30 bg-paper">
        <MenuHeader menu={menu} />
        <CategoryStrip categories={menu.categories} />
      </div>

      {menu.categories.map((category) => (
        <section key={category.id} id={`cat-${category.id}`} className="scroll-mt-32">
          <h2 className="px-4 pb-1 pt-5 text-body font-semibold text-ink-2">{category.name}</h2>
          <ul>
            {category.items.map((item) => (
              <DishRow key={item.id} item={item} onSelect={selectItem} />
            ))}
          </ul>
        </section>
      ))}

      <footer className="px-4 py-6 text-meta leading-[1.7] text-ink-3">
        الأسعار بالجنيه المصري. لو عندك حساسية من أي مكوّن قولها للجرسون قبل الأكل.
      </footer>

      <CartBar count={cart.totals.count} totalMinor={cart.totals.totalMinor} onOpen={() => setCartOpen(true)} />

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
        onClose={() => setCartOpen(false)}
        onChangeQuantity={cart.changeQuantity}
        onRemove={cart.remove}
      />
    </main>
  );
}
