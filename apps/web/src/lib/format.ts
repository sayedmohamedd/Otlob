import type { ItemFacts } from '@dar/contracts';

/**
 * The one line of facts under a dish name. Every label is built from a value the
 * API actually sent: a dish with no weight shows no weight, and nothing here
 * ever invents a number to make a row look full.
 *
 * Digits are Latin, as everywhere on this screen, so `value` is rendered in the
 * mono face and `label` in the Arabic face.
 */
export interface Fact {
  readonly key: 'weight' | 'calories' | 'prep' | 'heat';
  readonly value: string | null;
  readonly label: string;
}

export function prepFact(seconds: number): Fact | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  if (seconds < 60) return { key: 'prep', value: null, label: 'أقل من دقيقة' };
  const minutes = Math.round(seconds / 60);
  if (minutes <= 1) return { key: 'prep', value: null, label: 'دقيقة' };
  if (minutes === 2) return { key: 'prep', value: null, label: 'دقيقتين' };
  if (minutes <= 10) return { key: 'prep', value: String(minutes), label: 'دقايق' };
  return { key: 'prep', value: String(minutes), label: 'دقيقة' };
}

export function weightFact(grams: number | null): Fact | null {
  if (grams === null || grams <= 0) return null;
  return { key: 'weight', value: String(grams), label: 'جم' };
}

export function caloriesFact(calories: number | null): Fact | null {
  if (calories === null || calories <= 0) return null;
  return { key: 'calories', value: String(calories), label: 'سعرة' };
}

/** 0 is "not hot at all", which is the quiet default and is not printed. */
export function heatFact(level: number | null): Fact | null {
  if (level === null || level <= 0) return null;
  const label = level === 1 ? 'حار شوية' : level === 2 ? 'حار' : 'حار جدا';
  return { key: 'heat', value: null, label };
}

/** Weight and heat first, prep last: what the dish is, then how long it takes. */
export function dishFacts(item: ItemFacts): Fact[] {
  return [
    weightFact(item.weightGrams),
    caloriesFact(item.calories),
    heatFact(item.heatLevel),
    prepFact(item.prepSeconds),
  ].filter((fact): fact is Fact => fact !== null);
}

/** The count badge on a category header: "24 صنف". */
export function countFact(count: number): {
  readonly value: string | null;
  readonly label: string;
} {
  if (count === 1) return { value: null, label: 'صنف واحد' };
  if (count === 2) return { value: null, label: 'صنفين' };
  if (count >= 3 && count <= 10) return { value: String(count), label: 'أصناف' };
  return { value: String(count), label: 'صنف' };
}

/**
 * How many tickets are on a screen, in the form Arabic counts take: one, two,
 * three to ten, then the singular again. Latin digits, like every other number
 * in this product, so a screen and a bill never disagree about a digit.
 */
export function ticketCount(count: number): string {
  if (count === 1) return 'تذكرة واحدة على الشاشة';
  if (count === 2) return 'تذكرتين على الشاشة';
  if (count >= 3 && count <= 10) return `${count} تذاكر على الشاشة`;
  return `${count} تذكرة على الشاشة`;
}

/** The same forms without "على الشاشة", for a list row. */
export function ticketCountShort(count: number): string {
  if (count === 1) return 'تذكرة واحدة';
  if (count === 2) return 'تذكرتين';
  if (count >= 3 && count <= 10) return `${count} تذاكر`;
  return `${count} تذكرة`;
}
