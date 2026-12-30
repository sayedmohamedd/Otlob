import { describe, expect, it } from 'vitest';
import type { MenuItem } from '@dar/contracts';
import { addLine, buildLine, cartTotals, removeLine, setQuantity } from '../src/lib/cart';

const koshari: MenuItem = {
  id: 'item-1',
  name: 'كشري باللحم',
  nameAlt: 'Koshari with beef',
  description: null,
  price: { amount: 9500, currency: 'EGP' },
  isAvailable: true,
  soldOut: false,
  prepSeconds: 150,
  weightGrams: null,
  calories: null,
  heatLevel: null,
  modifierGroups: [],
};

describe('cart', () => {
  it('prices a line as base price plus modifier deltas, times quantity', () => {
    const line = buildLine(
      koshari,
      [{ optionId: 'o1', name: 'كبير', priceDeltaMinor: 2500 }],
      2,
      '',
    );
    expect(cartTotals([line])).toEqual({ count: 2, totalMinor: 24000 });
  });

  it('merges an identical dish with the same options and note', () => {
    const first = buildLine(koshari, [], 1, '');
    const second = buildLine(koshari, [], 1, '');
    const merged = addLine([first], second);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.quantity).toBe(2);
  });

  it('keeps a different note as its own line', () => {
    const first = buildLine(koshari, [], 1, '');
    const second = buildLine(koshari, [], 1, 'بدون بصل');
    expect(addLine([first], second)).toHaveLength(2);
  });

  it('keeps different options as their own lines', () => {
    const plain = buildLine(koshari, [], 1, '');
    const large = buildLine(
      koshari,
      [{ optionId: 'o1', name: 'كبير', priceDeltaMinor: 2500 }],
      1,
      '',
    );
    expect(addLine([plain], large)).toHaveLength(2);
  });

  it('drops a line when its quantity reaches zero', () => {
    const line = buildLine(koshari, [], 1, '');
    expect(setQuantity([line], line.id, 0)).toHaveLength(0);
    expect(removeLine([line], line.id)).toHaveLength(0);
  });

  it('sums a mixed cart', () => {
    const a = buildLine(koshari, [], 2, '');
    const b = buildLine(
      { ...koshari, id: 'item-2', price: { amount: 1500, currency: 'EGP' } },
      [],
      3,
      '',
    );
    expect(cartTotals([a, b])).toEqual({ count: 5, totalMinor: 23500 });
  });
});
