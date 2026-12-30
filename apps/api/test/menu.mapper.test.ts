import { describe, expect, it } from 'vitest';
import { toMenuResponse } from '../src/menu/menu.mapper';
import type { MenuSnapshot } from '../src/menu/menu.types';

function snapshot(
  overrides: {
    priceOverrideMinor?: number | null;
    weightGrams?: number | null;
    calories?: number | null;
    heatLevel?: number | null;
  } = {},
): MenuSnapshot {
  return {
    branch: {
      id: 'b1',
      name: 'فرع المهندسين',
      timezone: 'Africa/Cairo',
      tenantId: 't1',
      tenantName: 'مطعم الدار',
      currency: 'EGP',
    },
    table: { label: '12', seats: 4, zone: 'التراس' },
    categories: [
      {
        id: 'c1',
        nameAr: 'كشري',
        nameEn: 'Koshari',
        items: [
          {
            id: 'i1',
            nameAr: 'كشري باللحم',
            nameEn: 'Koshari with beef',
            descriptionAr: 'أرز وعدس',
            descriptionEn: 'Rice and lentils',
            basePriceMinor: 9500,
            priceOverrideMinor: overrides.priceOverrideMinor ?? null,
            prepSeconds: 360,
            weightGrams: overrides.weightGrams ?? null,
            calories: overrides.calories ?? null,
            heatLevel: overrides.heatLevel ?? null,
            isAvailable: true,
            soldOutAt: null,
            modifierGroups: [],
          },
        ],
      },
    ],
    latestUpdate: new Date('2026-12-30T10:00:00.000Z'),
  };
}

describe('menu mapper', () => {
  it('passes the row facts through and keeps an unknown fact null', () => {
    const menu = toMenuResponse(snapshot({ weightGrams: 600, calories: null, heatLevel: 2 }), 'ar');
    const item = menu.categories[0]?.items[0];

    expect(item?.prepSeconds).toBe(360);
    expect(item?.weightGrams).toBe(600);
    expect(item?.calories).toBeNull();
    expect(item?.heatLevel).toBe(2);
  });

  it('does not turn a missing fact into zero', () => {
    const menu = toMenuResponse(snapshot(), 'ar');
    const item = menu.categories[0]?.items[0];

    expect(item?.weightGrams).toBeNull();
    expect(item?.calories).toBeNull();
    expect(item?.heatLevel).toBeNull();
  });

  it('quotes the branch override over the catalogue price', () => {
    const menu = toMenuResponse(snapshot({ priceOverrideMinor: 11000 }), 'ar');
    expect(menu.categories[0]?.items[0]?.price).toEqual({ amount: 11000, currency: 'EGP' });
  });

  it('localises the name and keeps the other language beside it', () => {
    const menu = toMenuResponse(snapshot(), 'en');
    expect(menu.categories[0]?.items[0]?.name).toBe('Koshari with beef');
    expect(menu.categories[0]?.items[0]?.nameAlt).toBe('كشري باللحم');
  });
});
