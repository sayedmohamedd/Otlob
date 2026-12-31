import { describe, expect, it } from 'vitest';
import type { PlaceOrderLine } from '@dar/contracts';
import { priceRound, taxWithin } from '../src/orders/order-pricing';
import { DomainError } from '../src/common/domain-error';
import type { OrderableItem } from '../src/orders/order.types';

const kofta: OrderableItem = {
  id: 'kofta',
  nameAr: 'كفتة مشوية',
  nameEn: 'Grilled kofta',
  basePriceMinor: 16000,
  priceMinor: 16000,
  isAvailable: true,
  soldOut: false,
  prepSeconds: 420,
  stationId: 'grill',
  taxRateBps: 1400,
  groups: [
    {
      id: 'bread',
      nameAr: 'العيش',
      nameEn: 'Bread',
      selectionType: 'SINGLE',
      minSelect: 1,
      maxSelect: 1,
      isRequired: true,
      options: [
        {
          id: 'baladi',
          groupId: 'bread',
          nameAr: 'عيش بلدي',
          nameEn: 'Baladi',
          priceDeltaMinor: 0,
          isAvailable: true,
        },
        {
          id: 'fino',
          groupId: 'bread',
          nameAr: 'عيش فينو',
          nameEn: 'Fino',
          priceDeltaMinor: 500,
          isAvailable: true,
        },
      ],
    },
    {
      id: 'extras',
      nameAr: 'إضافات',
      nameEn: 'Extras',
      selectionType: 'MULTI',
      minSelect: 0,
      maxSelect: 2,
      isRequired: false,
      options: [
        {
          id: 'cheese',
          groupId: 'extras',
          nameAr: 'جبنة',
          nameEn: 'Cheese',
          priceDeltaMinor: 1500,
          isAvailable: true,
        },
        {
          id: 'fries',
          groupId: 'extras',
          nameAr: 'بطاطس',
          nameEn: 'Fries',
          priceDeltaMinor: 1000,
          isAvailable: true,
        },
        {
          id: 'sauce',
          groupId: 'extras',
          nameAr: 'صوص',
          nameEn: 'Sauce',
          priceDeltaMinor: 500,
          isAvailable: false,
        },
      ],
    },
    {
      id: 'without',
      nameAr: 'بدون',
      nameEn: 'Without',
      selectionType: 'MULTI',
      minSelect: 2,
      maxSelect: 3,
      isRequired: false,
      options: [
        {
          id: 'onion',
          groupId: 'without',
          nameAr: 'بصل',
          nameEn: 'Onion',
          priceDeltaMinor: 0,
          isAvailable: true,
        },
        {
          id: 'tomato',
          groupId: 'without',
          nameAr: 'طماطم',
          nameEn: 'Tomato',
          priceDeltaMinor: 0,
          isAvailable: true,
        },
        {
          id: 'tahini',
          groupId: 'without',
          nameAr: 'طحينة',
          nameEn: 'Tahini',
          priceDeltaMinor: 0,
          isAvailable: true,
        },
      ],
    },
  ],
};

const soup: OrderableItem = {
  id: 'soup',
  nameAr: 'شوربة',
  nameEn: 'Soup',
  basePriceMinor: 4000,
  priceMinor: 4500,
  isAvailable: true,
  soldOut: false,
  prepSeconds: 120,
  stationId: 'fryer',
  taxRateBps: 1400,
  groups: [],
};

function line(overrides: Partial<PlaceOrderLine> = {}): PlaceOrderLine {
  return {
    menuItemId: 'kofta',
    quantity: 1,
    note: null,
    modifierOptionIds: ['baladi', 'onion', 'tomato'],
    ...overrides,
  };
}

function rejectionOf(run: () => void): { code: string; details?: unknown } {
  try {
    run();
  } catch (error) {
    if (!(error instanceof DomainError)) throw error;
    return error.getResponse() as { code: string; details?: unknown };
  }
  throw new Error('the round was expected to be rejected');
}

describe('priceRound', () => {
  it('prices a line from the menu: base plus modifiers, times quantity', () => {
    const round = priceRound(
      [kofta],
      [line({ quantity: 2, modifierOptionIds: ['fino', 'cheese', 'onion', 'tomato'] })],
    );

    expect(round.lines).toHaveLength(1);
    expect(round.lines[0]?.unitPriceMinor).toBe(18000);
    expect(round.lines[0]?.lineSubtotalMinor).toBe(36000);
    expect(round.lines[0]?.modifiersTotalMinor).toBe(4000);
    expect(round.subtotalMinor).toBe(36000);
  });

  it('takes the branch price override over the catalogue price', () => {
    const round = priceRound(
      [soup],
      [{ menuItemId: 'soup', quantity: 1, note: null, modifierOptionIds: [] }],
    );
    expect(round.lines[0]?.unitPriceMinor).toBe(4500);
  });

  it('treats the menu price as VAT inclusive, and records the tax inside it', () => {
    const round = priceRound([kofta], [line()]);
    expect(round.subtotalMinor).toBe(16000);
    expect(round.taxMinor).toBe(taxWithin(16000, 1400));
    expect(round.totalMinor).toBe(round.subtotalMinor);
    expect(round.taxMinor).toBeLessThan(round.subtotalMinor);
  });

  it('ignores a repeated option id instead of counting it twice', () => {
    const round = priceRound(
      [kofta],
      [line({ modifierOptionIds: ['cheese', 'cheese', 'baladi', 'onion', 'tomato'] })],
    );
    expect(round.lines[0]?.unitPriceMinor).toBe(17500);
  });

  it('rejects a dish that is not on this menu', () => {
    expect(rejectionOf(() => priceRound([kofta], [line({ menuItemId: 'pizza' })])).code).toBe(
      'ITEM_NOT_FOUND',
    );
  });

  it('rejects a dish that is sold out', () => {
    const soldOut: OrderableItem = { ...kofta, soldOut: true };
    expect(rejectionOf(() => priceRound([soldOut], [line()])).code).toBe('ITEM_UNAVAILABLE');
  });

  it('rejects a required group that was not chosen', () => {
    const rejection = rejectionOf(() =>
      priceRound([kofta], [line({ modifierOptionIds: ['onion', 'tomato'] })]),
    );
    expect(rejection.code).toBe('MODIFIER_REQUIRED');
    expect(rejection.details).toMatchObject({ groupId: 'bread', minSelect: 1 });
  });

  it('rejects a group chosen below its minimum', () => {
    const rejection = rejectionOf(() =>
      priceRound([kofta], [line({ modifierOptionIds: ['baladi', 'onion'] })]),
    );
    expect(rejection.code).toBe('MODIFIER_REQUIRED');
    expect(rejection.details).toMatchObject({ groupId: 'without', minSelect: 2 });
  });

  it('rejects more choices than the group allows', () => {
    const rejection = rejectionOf(() =>
      priceRound(
        [kofta],
        [line({ modifierOptionIds: ['baladi', 'cheese', 'fries', 'sauce', 'onion', 'tomato'] })],
      ),
    );
    expect(['MODIFIER_LIMIT', 'MODIFIER_UNAVAILABLE']).toContain(rejection.code);
  });

  it('rejects a second choice in a single-choice group', () => {
    const twoBreads: OrderableItem = {
      ...kofta,
      groups: kofta.groups.map((group) =>
        group.id === 'bread'
          ? {
              ...group,
              options: [
                ...group.options,
                {
                  id: 'none',
                  groupId: 'bread',
                  nameAr: 'بدون',
                  nameEn: 'No bread',
                  priceDeltaMinor: 0,
                  isAvailable: true,
                },
              ],
            }
          : group,
      ),
    };
    const rejection = rejectionOf(() =>
      priceRound([twoBreads], [line({ modifierOptionIds: ['baladi', 'fino', 'onion', 'tomato'] })]),
    );
    expect(rejection.code).toBe('MODIFIER_LIMIT');
  });

  it('rejects a modifier that belongs to another dish', () => {
    const rejection = rejectionOf(() =>
      priceRound(
        [kofta, soup],
        [line({ modifierOptionIds: ['baladi', 'onion', 'tomato', 'soup-spoon'] })],
      ),
    );
    expect(rejection.code).toBe('MODIFIER_FOREIGN');
  });

  it('rejects an option that is sold out', () => {
    const rejection = rejectionOf(() =>
      priceRound([kofta], [line({ modifierOptionIds: ['baladi', 'onion', 'tomato', 'sauce'] })]),
    );
    expect(rejection.code).toBe('MODIFIER_UNAVAILABLE');
  });

  it('keeps the names it priced, so the bill reads what the guest agreed to', () => {
    const round = priceRound([kofta], [line({ note: 'بدون سمسم' })]);
    expect(round.lines[0]?.nameAr).toBe('كفتة مشوية');
    expect(round.lines[0]?.nameEn).toBe('Grilled kofta');
    expect(round.lines[0]?.note).toBe('بدون سمسم');
    expect(round.lines[0]?.modifiers.map((modifier) => modifier.nameEn)).toEqual([
      'Baladi',
      'Onion',
      'Tomato',
    ]);
  });

  it('sums several lines and reports the first problem in the round', () => {
    const round = priceRound(
      [kofta, soup],
      [
        line({ quantity: 1, modifierOptionIds: ['baladi', 'onion', 'tomato'] }),
        { menuItemId: 'soup', quantity: 3, note: null, modifierOptionIds: [] },
      ],
    );
    expect(round.subtotalMinor).toBe(16000 + 13500);
    expect(
      rejectionOf(() => priceRound([kofta, soup], [line(), line({ modifierOptionIds: [] })])).code,
    ).toBe('MODIFIER_REQUIRED');
  });
});

describe('taxWithin', () => {
  it('returns the tax contained in a gross amount', () => {
    expect(taxWithin(11400, 1400)).toBe(1400);
    expect(taxWithin(0, 1400)).toBe(0);
    expect(taxWithin(5000, 0)).toBe(0);
  });
});
