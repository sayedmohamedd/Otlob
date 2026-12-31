/**
 * Plain rows for the pricing pass. They are what the repository reads and what
 * the pure pricing function consumes, so pricing can be tested with no database.
 */

export interface OrderableOption {
  readonly id: string;
  readonly groupId: string;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly priceDeltaMinor: number;
  readonly isAvailable: boolean;
}

export interface OrderableGroup {
  readonly id: string;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly selectionType: 'SINGLE' | 'MULTI';
  readonly minSelect: number;
  readonly maxSelect: number;
  readonly isRequired: boolean;
  readonly options: readonly OrderableOption[];
}

export interface OrderableItem {
  readonly id: string;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly basePriceMinor: number;
  /** Branch override, or the catalogue price. */
  readonly priceMinor: number;
  readonly isAvailable: boolean;
  readonly soldOut: boolean;
  readonly prepSeconds: number;
  readonly stationId: string | null;
  readonly taxRateBps: number;
  readonly groups: readonly OrderableGroup[];
}

export interface PricedModifier {
  readonly optionId: string;
  readonly groupNameAr: string;
  readonly groupNameEn: string;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly priceDeltaMinor: number;
}

export interface PricedLine {
  readonly menuItemId: string;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly unitPriceMinor: number;
  readonly quantity: number;
  readonly lineSubtotalMinor: number;
  readonly modifiersTotalMinor: number;
  readonly lineTaxMinor: number;
  readonly note: string | null;
  readonly stationId: string | null;
  readonly targetPrepSeconds: number;
  readonly modifiers: readonly PricedModifier[];
}

export interface PricedRound {
  readonly lines: readonly PricedLine[];
  readonly subtotalMinor: number;
  readonly taxMinor: number;
  readonly totalMinor: number;
}

export interface SessionRow {
  readonly id: string;
  readonly tenantId: string;
  readonly branchId: string;
  readonly tableId: string;
  readonly tableLabel: string;
  readonly status: string;
  readonly timezone: string;
  readonly autoConfirmOrders: boolean;
  readonly firstOrderAt: Date | null;
}

export interface RoundLineResult {
  readonly id: string;
  readonly menuItemId: string;
  readonly nameAr: string;
  readonly nameEn: string;
  readonly quantity: number;
  readonly unitPriceMinor: number;
  readonly lineSubtotalMinor: number;
  readonly note: string | null;
  readonly modifiers: readonly {
    readonly optionId: string;
    readonly nameAr: string;
    readonly nameEn: string;
    readonly priceDeltaMinor: number;
  }[];
}

/**
 * What the write produced, in plain JSON. It is both the response and the stored
 * idempotent result, so a retried submit returns the first answer byte for byte.
 */
export interface RoundResult {
  readonly orderId: string;
  readonly sessionId: string;
  readonly tableLabel: string;
  readonly round: number;
  readonly status: string;
  readonly needsConfirmation: boolean;
  readonly placedAt: string;
  readonly lines: readonly RoundLineResult[];
  readonly totals: {
    readonly subtotalMinor: number;
    readonly taxMinor: number;
    readonly totalMinor: number;
  };
  readonly tickets: readonly {
    readonly id: string;
    readonly stationId: string;
    readonly stationName: string;
  }[];
}
