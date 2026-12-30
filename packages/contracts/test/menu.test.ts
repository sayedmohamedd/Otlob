import { describe, expect, it } from 'vitest';
import { menuResponseSchema } from '../src/menu';

const validPayload = {
  tenant: { name: 'مطعم الدار', currency: 'EGP' as const },
  branch: { id: 'b1', name: 'فرع المهندسين', timezone: 'Africa/Cairo' },
  table: { label: '12', seats: 4, zone: 'الصالة' },
  categories: [
    {
      id: 'c1',
      name: 'كشري',
      nameAlt: 'Koshari',
      items: [
        {
          id: 'i1',
          name: 'كشري باللحم',
          nameAlt: 'Koshari with beef',
          description: 'أرز وعدس ومكرونة وصلصة',
          price: { amount: 9500, currency: 'EGP' as const },
          isAvailable: true,
          soldOut: false,
          prepSeconds: 150,
          weightGrams: null,
          calories: null,
          heatLevel: null,
          modifierGroups: [
            {
              id: 'g1',
              name: 'الحجم',
              nameAlt: 'Size',
              selectionType: 'SINGLE',
              minSelect: 1,
              maxSelect: 1,
              isRequired: true,
              options: [
                {
                  id: 'o1',
                  name: 'وسط',
                  nameAlt: 'Medium',
                  priceDelta: { amount: 0, currency: 'EGP' as const },
                  isDefault: true,
                  isAvailable: true,
                },
              ],
            },
          ],
        },
      ],
    },
  ],
  meta: { menuVersion: 'v1', generatedAt: '2026-12-30T21:00:00.000Z' },
};

describe('menuResponseSchema', () => {
  it('accepts a menu with a table, a category and a modifier group', () => {
    const parsed = menuResponseSchema.parse(validPayload);
    expect(parsed.categories[0]?.items[0]?.modifierGroups[0]?.selectionType).toBe('SINGLE');
  });

  it('accepts a menu opened without a table', () => {
    expect(menuResponseSchema.parse({ ...validPayload, table: null }).table).toBeNull();
  });

  it('rejects a negative price', () => {
    const broken = structuredClone(validPayload);
    broken.categories[0]!.items[0]!.price.amount = -1;
    expect(menuResponseSchema.safeParse(broken).success).toBe(false);
  });

  it('rejects a required group that allows no selection', () => {
    const broken = structuredClone(validPayload);
    broken.categories[0]!.items[0]!.modifierGroups[0]!.minSelect = 0;
    expect(menuResponseSchema.safeParse(broken).success).toBe(false);
  });

  it('rejects maxSelect below minSelect', () => {
    const broken = structuredClone(validPayload);
    const group = broken.categories[0]!.items[0]!.modifierGroups[0]!;
    group.selectionType = 'MULTI';
    group.minSelect = 3;
    group.maxSelect = 2;
    expect(menuResponseSchema.safeParse(broken).success).toBe(false);
  });

  it('rejects a menu with no categories', () => {
    expect(menuResponseSchema.safeParse({ ...validPayload, categories: [] }).success).toBe(false);
  });
});
