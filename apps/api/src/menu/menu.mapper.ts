import type { MenuCategory, MenuItem, MenuResponse, ModifierGroup } from '@dar/contracts';
import type { CategoryRow, MenuItemRow, MenuSnapshot, ModifierGroupRow } from './menu.types';

const isSoldOut = (item: MenuItemRow): boolean => item.soldOutAt !== null || !item.isAvailable;

/**
 * Price precedence: a branch override wins over the catalogue price. The guest
 * is quoted the price the branch charges, and the server is the only thing that
 * decides it (system design decision 6).
 */
const priceOf = (item: MenuItemRow) => item.priceOverrideMinor ?? item.basePriceMinor;

function toModifierGroup(group: ModifierGroupRow, locale: 'ar' | 'en'): ModifierGroup {
  return {
    id: group.id,
    name: locale === 'ar' ? group.nameAr : group.nameEn,
    nameAlt: locale === 'ar' ? group.nameEn : group.nameAr,
    selectionType: group.selectionType,
    minSelect: group.minSelect,
    maxSelect: group.maxSelect,
    isRequired: group.isRequired,
    options: group.options.map((option) => ({
      id: option.id,
      name: locale === 'ar' ? option.nameAr : option.nameEn,
      nameAlt: locale === 'ar' ? option.nameEn : option.nameAr,
      priceDelta: { amount: option.priceDeltaMinor, currency: 'EGP' as const },
      isDefault: option.isDefault,
      isAvailable: option.isAvailable,
    })),
  };
}

function toMenuItem(item: MenuItemRow, locale: 'ar' | 'en'): MenuItem {
  return {
    id: item.id,
    name: locale === 'ar' ? item.nameAr : item.nameEn,
    nameAlt: locale === 'ar' ? item.nameEn : item.nameAr,
    description: locale === 'ar' ? item.descriptionAr : item.descriptionEn,
    price: { amount: priceOf(item), currency: 'EGP' as const },
    isAvailable: item.isAvailable,
    soldOut: isSoldOut(item),
    prepSeconds: item.prepSeconds,
    weightGrams: item.weightGrams,
    calories: item.calories,
    heatLevel: item.heatLevel,
    modifierGroups: item.modifierGroups.map((group) => toModifierGroup(group, locale)),
  };
}

function toCategory(category: CategoryRow, locale: 'ar' | 'en'): MenuCategory {
  return {
    id: category.id,
    name: locale === 'ar' ? category.nameAr : category.nameEn,
    nameAlt: locale === 'ar' ? category.nameEn : category.nameAr,
    items: category.items.map((item) => toMenuItem(item, locale)),
  };
}

export function toMenuResponse(snapshot: MenuSnapshot, locale: 'ar' | 'en'): MenuResponse {
  return {
    tenant: { name: snapshot.branch.tenantName, currency: snapshot.branch.currency },
    branch: {
      id: snapshot.branch.id,
      name: snapshot.branch.name,
      timezone: snapshot.branch.timezone,
    },
    table: snapshot.table,
    categories: snapshot.categories
      .filter((category) => category.items.length > 0)
      .map((category) => toCategory(category, locale)),
    meta: {
      menuVersion: String(snapshot.latestUpdate.getTime()),
      generatedAt: new Date().toISOString(),
    },
  };
}
