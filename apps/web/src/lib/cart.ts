import type { MenuItem } from '@dar/contracts';

export interface CartOption {
  readonly optionId: string;
  readonly name: string;
  readonly priceDeltaMinor: number;
}

export interface CartLine {
  readonly id: string;
  readonly itemId: string;
  readonly name: string;
  readonly nameAlt: string | null;
  readonly options: readonly CartOption[];
  readonly note: string;
  readonly unitPriceMinor: number;
  readonly quantity: number;
}

export function linePriceMinor(line: CartLine): number {
  return line.unitPriceMinor * line.quantity;
}

export function cartTotals(lines: readonly CartLine[]): { count: number; totalMinor: number } {
  return lines.reduce(
    (totals, line) => ({
      count: totals.count + line.quantity,
      totalMinor: totals.totalMinor + linePriceMinor(line),
    }),
    { count: 0, totalMinor: 0 },
  );
}

/**
 * Adding the same dish with the same options and the same note bumps the
 * quantity instead of stacking a second identical line.
 */
export function addLine(lines: readonly CartLine[], line: CartLine): CartLine[] {
  const existing = lines.find(
    (candidate) =>
      candidate.itemId === line.itemId &&
      candidate.note.trim() === line.note.trim() &&
      sameOptions(candidate.options, line.options),
  );

  if (!existing) return [...lines, line];

  return lines.map((candidate) =>
    candidate.id === existing.id
      ? { ...candidate, quantity: candidate.quantity + line.quantity }
      : candidate,
  );
}

export function setQuantity(
  lines: readonly CartLine[],
  lineId: string,
  quantity: number,
): CartLine[] {
  if (quantity <= 0) return removeLine(lines, lineId);
  return lines.map((line) => (line.id === lineId ? { ...line, quantity } : line));
}

export function removeLine(lines: readonly CartLine[], lineId: string): CartLine[] {
  return lines.filter((line) => line.id !== lineId);
}

export function buildLine(
  item: MenuItem,
  options: readonly CartOption[],
  quantity: number,
  note: string,
): CartLine {
  const modifiersMinor = options.reduce((total, option) => total + option.priceDeltaMinor, 0);
  return {
    id: `${item.id}-${Date.now()}-${Math.round(Math.random() * 1e6)}`,
    itemId: item.id,
    name: item.name,
    nameAlt: item.nameAlt,
    options,
    note,
    unitPriceMinor: item.price.amount + modifiersMinor,
    quantity,
  };
}

function sameOptions(left: readonly CartOption[], right: readonly CartOption[]): boolean {
  if (left.length !== right.length) return false;
  const leftIds = left.map((option) => option.optionId).sort();
  const rightIds = right.map((option) => option.optionId).sort();
  return leftIds.every((id, index) => id === rightIds[index]);
}
