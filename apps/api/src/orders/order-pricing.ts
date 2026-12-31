import type { PlaceOrderLine } from '@dar/contracts';
import { invalid, conflict } from '../common/domain-error';
import type {
  OrderableGroup,
  OrderableItem,
  PricedLine,
  PricedModifier,
  PricedRound,
} from './order.types';

/**
 * Prices and validates one round against the menu, with no database in sight
 * (design decision 6: the server owns prices; the client never sends money).
 *
 * Everything here is a rule the design lists as a server-side invariant:
 *   - the item must exist at this branch and be available (invariant 4)
 *   - required groups must be satisfied, min and max honoured (invariant 5)
 *   - a modifier that belongs to another dish is rejected, not ignored
 *   - prices are copied from the menu at submit time (invariant 2)
 */
export function priceRound(
  items: readonly OrderableItem[],
  lines: readonly PlaceOrderLine[],
): PricedRound {
  const byId = new Map(items.map((item) => [item.id, item]));
  const priced: PricedLine[] = [];

  for (const [index, line] of lines.entries()) {
    const item = byId.get(line.menuItemId);
    if (!item) {
      throw invalid('ITEM_NOT_FOUND', 'One of the dishes is not on this menu', {
        path: `items.${index}.menuItemId`,
        menuItemId: line.menuItemId,
      });
    }
    if (item.soldOut || !item.isAvailable) {
      throw conflict('ITEM_UNAVAILABLE', `${item.nameEn} is not available right now`, {
        path: `items.${index}.menuItemId`,
        menuItemId: item.id,
      });
    }

    const chosen = uniqueIds(line.modifierOptionIds);
    const modifiers = chosen.map((optionId) => resolveOption(item, optionId, index));
    assertGroupsSatisfied(item, chosen, index);

    const deltas = modifiers.reduce((total, modifier) => total + modifier.priceDeltaMinor, 0);
    const unitPriceMinor = item.priceMinor + deltas;
    const lineSubtotalMinor = unitPriceMinor * line.quantity;

    priced.push({
      menuItemId: item.id,
      nameAr: item.nameAr,
      nameEn: item.nameEn,
      unitPriceMinor,
      quantity: line.quantity,
      lineSubtotalMinor,
      modifiersTotalMinor: deltas * line.quantity,
      lineTaxMinor: taxWithin(lineSubtotalMinor, item.taxRateBps),
      note: line.note ?? null,
      stationId: item.stationId,
      targetPrepSeconds: item.prepSeconds,
      modifiers,
    });
  }

  const subtotalMinor = priced.reduce((total, line) => total + line.lineSubtotalMinor, 0);
  const taxMinor = priced.reduce((total, line) => total + line.lineTaxMinor, 0);
  return { lines: priced, subtotalMinor, taxMinor, totalMinor: subtotalMinor };
}

function uniqueIds(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

function resolveOption(item: OrderableItem, optionId: string, index: number): PricedModifier {
  for (const group of item.groups) {
    const option = group.options.find((candidate) => candidate.id === optionId);
    if (!option) continue;
    if (!option.isAvailable) {
      throw conflict('MODIFIER_UNAVAILABLE', `${option.nameEn} is sold out`, {
        path: `items.${index}.modifierOptionIds`,
        optionId,
      });
    }
    return {
      optionId,
      groupNameAr: group.nameAr,
      groupNameEn: group.nameEn,
      nameAr: option.nameAr,
      nameEn: option.nameEn,
      priceDeltaMinor: option.priceDeltaMinor,
    };
  }
  throw invalid('MODIFIER_FOREIGN', 'One of the chosen options does not belong to this dish', {
    path: `items.${index}.modifierOptionIds`,
    optionId,
  });
}

function assertGroupsSatisfied(
  item: OrderableItem,
  chosen: readonly string[],
  index: number,
): void {
  for (const group of item.groups) {
    const count = chosen.filter((optionId) =>
      group.options.some((option) => option.id === optionId),
    ).length;
    const minimum = minimumFor(group);
    if (count < minimum) {
      throw invalid(
        'MODIFIER_REQUIRED',
        `${group.nameEn} needs ${minimum === 1 ? 'one choice' : `${minimum} choices`}`,
        {
          path: `items.${index}.modifierOptionIds`,
          groupId: group.id,
          minSelect: minimum,
          chosen: count,
        },
      );
    }
    const maximum = group.selectionType === 'SINGLE' ? 1 : group.maxSelect;
    if (count > maximum) {
      throw invalid('MODIFIER_LIMIT', `${group.nameEn} takes at most ${maximum}`, {
        path: `items.${index}.modifierOptionIds`,
        groupId: group.id,
        maxSelect: maximum,
        chosen: count,
      });
    }
  }
}

/** A required group is a group with a floor of at least one, whatever minSelect says. */
function minimumFor(group: OrderableGroup): number {
  return group.isRequired ? Math.max(1, group.minSelect) : group.minSelect;
}

/**
 * Menu prices include VAT, which is how a Cairo menu is printed. This returns
 * the tax contained in the amount rather than adding a second charge on top.
 */
export function taxWithin(amountMinor: number, rateBps: number): number {
  if (rateBps <= 0) return 0;
  return Math.round((amountMinor * rateBps) / (10_000 + rateBps));
}
