import { z } from 'zod';

/**
 * The menu as the customer app receives it. The API localises names for the
 * requested language and puts the other language in `nameAlt`, so the client
 * never has to know which locale it asked for.
 */

export const MENU_LOCALES = ['ar', 'en'] as const;
export type MenuLocale = (typeof MENU_LOCALES)[number];

export const moneySchema = z.object({
  amount: z.number().int().min(0),
  currency: z.literal('EGP'),
});

export const modifierOptionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  nameAlt: z.string().nullable(),
  priceDelta: moneySchema,
  isDefault: z.boolean(),
  isAvailable: z.boolean(),
});

export const modifierGroupSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    nameAlt: z.string().nullable(),
    selectionType: z.enum(['SINGLE', 'MULTI']),
    minSelect: z.number().int().min(0),
    maxSelect: z.number().int().min(1),
    isRequired: z.boolean(),
    options: z.array(modifierOptionSchema).min(1),
  })
  .refine((group) => group.maxSelect >= group.minSelect, {
    message: 'maxSelect must be at least minSelect',
  })
  .refine((group) => !group.isRequired || group.minSelect >= 1, {
    message: 'a required group needs minSelect of at least 1',
  });

export const menuItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  nameAlt: z.string().nullable(),
  description: z.string().nullable(),
  price: moneySchema,
  isAvailable: z.boolean(),
  soldOut: z.boolean(),
  prepSeconds: z.number().int().min(0),
  /*
   * The facts a guest weighs before ordering. Each is nullable, and null means
   * "the kitchen has not told us": the row then says nothing rather than showing
   * a plausible number nobody checked. `heatLevel`: 0 not hot, 1 mild, 2 hot,
   * 3 very hot; null when it has not been set.
   */
  weightGrams: z.number().int().min(0).nullable(),
  calories: z.number().int().min(0).nullable(),
  heatLevel: z.number().int().min(0).max(3).nullable(),
  modifierGroups: z.array(modifierGroupSchema),
});

export const menuCategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  nameAlt: z.string().nullable(),
  items: z.array(menuItemSchema),
});

export const menuTableSchema = z.object({
  label: z.string().min(1),
  seats: z.number().int().min(1),
  zone: z.string().nullable(),
});

export const menuResponseSchema = z.object({
  tenant: z.object({
    name: z.string().min(1),
    currency: z.literal('EGP'),
  }),
  branch: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    timezone: z.string().min(1),
  }),
  table: menuTableSchema.nullable(),
  categories: z.array(menuCategorySchema).min(1),
  meta: z.object({
    menuVersion: z.string().min(1),
    generatedAt: z.string().datetime(),
  }),
});

export type MoneyPayload = z.infer<typeof moneySchema>;
export type ModifierOption = z.infer<typeof modifierOptionSchema>;
export type ModifierGroup = z.infer<typeof modifierGroupSchema>;
export type MenuItem = z.infer<typeof menuItemSchema>;
export type ItemFacts = Pick<MenuItem, 'prepSeconds' | 'weightGrams' | 'calories' | 'heatLevel'>;
export type MenuCategory = z.infer<typeof menuCategorySchema>;
export type MenuTable = z.infer<typeof menuTableSchema>;
export type MenuResponse = z.infer<typeof menuResponseSchema>;
