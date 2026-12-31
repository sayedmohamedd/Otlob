import { describe, expect, it } from 'vitest';
import { orderErrorMessage, toOrderLines } from '../src/lib/order-request';
import type { CartLine } from '../src/lib/cart';

const line: CartLine = {
  id: 'l1',
  itemId: 'kofta',
  name: 'كفتة',
  nameAlt: 'Kofta',
  options: [
    { optionId: 'baladi', name: 'عيش بلدي', priceDeltaMinor: 0 },
    { optionId: 'cheese', name: 'جبنة', priceDeltaMinor: 1500 },
  ],
  note: 'بدون سمسم',
  unitPriceMinor: 17500,
  quantity: 2,
};

describe('toOrderLines', () => {
  it('sends what to cook and which options, and never a price', () => {
    const lines = toOrderLines([line]);
    expect(lines).toEqual([
      {
        menuItemId: 'kofta',
        quantity: 2,
        note: 'بدون سمسم',
        modifierOptionIds: ['baladi', 'cheese'],
      },
    ]);
    expect(JSON.stringify(lines)).not.toContain('17500');
  });

  it('sends an empty note as null rather than whitespace', () => {
    expect(toOrderLines([{ ...line, note: '   ' }])[0]?.note).toBeNull();
  });
});

describe('orderErrorMessage', () => {
  it("says which kind of problem it is, in the guest's words", () => {
    expect(orderErrorMessage('ITEM_UNAVAILABLE')).toContain('خلص');
    expect(orderErrorMessage('SESSION_LOCKED')).toContain('الفاتورة');
    expect(orderErrorMessage('NETWORK')).toContain('نوصل');
    expect(orderErrorMessage('SOMETHING_NEW')).toContain('جرّب تاني');
  });
});
