/**
 * What the repository returns and the mapper consumes. These rows are plain
 * data on purpose: the mapper can be tested without a database.
 */

export interface ModifierOptionRow {
  readonly id: string;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly priceDeltaMinor: number;
  readonly isDefault: boolean;
  readonly isAvailable: boolean;
}

export interface ModifierGroupRow {
  readonly id: string;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly selectionType: 'SINGLE' | 'MULTI';
  readonly minSelect: number;
  readonly maxSelect: number;
  readonly isRequired: boolean;
  readonly options: readonly ModifierOptionRow[];
}

export interface MenuItemRow {
  readonly id: string;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly descriptionAr: string | null;
  readonly descriptionEn: string | null;
  readonly basePriceMinor: number;
  readonly priceOverrideMinor: number | null;
  readonly prepSeconds: number;
  readonly weightGrams: number | null;
  readonly calories: number | null;
  readonly heatLevel: number | null;
  readonly isAvailable: boolean;
  readonly soldOutAt: Date | null;
  readonly modifierGroups: readonly ModifierGroupRow[];
}

export interface CategoryRow {
  readonly id: string;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly items: readonly MenuItemRow[];
}

export interface BranchRow {
  readonly id: string;
  readonly name: string;
  readonly timezone: string;
  readonly tenantId: string;
  readonly tenantName: string;
  readonly currency: 'EGP';
}

export interface TableRow {
  readonly label: string;
  readonly seats: number;
  readonly zone: string | null;
}

export interface MenuSnapshot {
  readonly branch: BranchRow;
  readonly table: TableRow | null;
  readonly categories: readonly CategoryRow[];
  readonly latestUpdate: Date;
}
