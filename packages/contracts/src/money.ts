/**
 * Money is an integer count of minor units. There is no float anywhere in this
 * repository, because a restaurant's bill has to add up to the piastre.
 */

const MINOR_UNIT_DIGITS = { EGP: 2 } as const;

export type CurrencyCode = keyof typeof MINOR_UNIT_DIGITS;

export interface Money {
  readonly amount: number;
  readonly currency: CurrencyCode;
}

const CURRENCY_LABEL: Record<CurrencyCode, string> = { EGP: 'ج.م' };

const AMOUNT_FORMAT = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
  useGrouping: true,
});

export function money(amount: number, currency: CurrencyCode = 'EGP'): Money {
  if (!Number.isInteger(amount)) {
    throw new RangeError(`Money is an integer number of minor units, received ${amount}`);
  }
  return { amount, currency };
}

export function addMoney(left: Money, right: Money): Money {
  if (left.currency !== right.currency) {
    throw new Error(`Cannot add ${right.currency} to ${left.currency}`);
  }
  return money(left.amount + right.amount, left.currency);
}

export function multiplyMoney(value: Money, quantity: number): Money {
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new RangeError(`Quantity must be a non-negative integer, received ${quantity}`);
  }
  return money(value.amount * quantity, value.currency);
}

export function sumMoney(amounts: readonly Money[], currency: CurrencyCode = 'EGP'): Money {
  return amounts.reduce<Money>((total, next) => addMoney(total, next), money(0, currency));
}

/**
 * Latin digits with grouping, never Arabic-Indic: the guest and the waiter read
 * the same bill on different screens (system design 7.4).
 */
export function formatAmount(amount: number, currency: CurrencyCode = 'EGP'): string {
  const major = amount / 10 ** MINOR_UNIT_DIGITS[currency];
  return AMOUNT_FORMAT.format(major);
}

export function formatMoney(value: Money, options: { withLabel?: boolean } = {}): string {
  const label = options.withLabel === false ? '' : ` ${CURRENCY_LABEL[value.currency]}`;
  return `${formatAmount(value.amount, value.currency)}${label}`;
}
