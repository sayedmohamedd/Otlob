import { describe, expect, it } from 'vitest';
import { addMoney, formatAmount, formatMoney, money, multiplyMoney, sumMoney } from '../src/money';

describe('money', () => {
  it('refuses a fractional amount', () => {
    expect(() => money(12.5)).toThrow(RangeError);
  });

  it('adds two amounts in the same currency', () => {
    expect(addMoney(money(1250), money(375))).toEqual({ amount: 1625, currency: 'EGP' });
  });

  it('refuses to add different currencies', () => {
    expect(() => addMoney(money(100), { amount: 100, currency: 'USD' as never })).toThrow();
  });

  it('multiplies by a whole quantity without float drift', () => {
    expect(multiplyMoney(money(3333), 3)).toEqual({ amount: 9999, currency: 'EGP' });
  });

  it('refuses a fractional quantity', () => {
    expect(() => multiplyMoney(money(100), 1.5)).toThrow(RangeError);
  });

  it('sums a list, and an empty list is zero', () => {
    expect(sumMoney([money(9500), money(1500), money(2500)]).amount).toBe(13500);
    expect(sumMoney([]).amount).toBe(0);
  });

  it('formats piastres as pounds with Latin digits and grouping', () => {
    expect(formatAmount(14500)).toBe('145');
    expect(formatAmount(14550)).toBe('145.5');
    expect(formatAmount(123456789)).toBe('1,234,567.89');
  });

  it('appends the Egyptian pound label unless asked not to', () => {
    expect(formatMoney(money(14500))).toBe('145 ج.م');
    expect(formatMoney(money(14500), { withLabel: false })).toBe('145');
  });
});
