import type { PlaceOrderLine } from '@dar/contracts';
import type { CartLine } from './cart';

/**
 * The cart as the API wants it: what to cook, how many, and which options were
 * chosen. No prices, no totals. The server prices the round from the menu, and a
 * client that sent its own total would only be ignored (design decision 6).
 */
export function toOrderLines(lines: readonly CartLine[]): PlaceOrderLine[] {
  return lines.map((line) => ({
    menuItemId: line.itemId,
    quantity: line.quantity,
    note: line.note.trim() === '' ? null : line.note.trim(),
    modifierOptionIds: line.options.map((option) => option.optionId),
  }));
}

/** What the guest reads when the kitchen says no. Codes are stable; words are not. */
export function orderErrorMessage(code: string, details?: unknown): string {
  switch (code) {
    case 'ITEM_UNAVAILABLE':
      return 'صنف في السلة خلص. امسحه وجرب تاني.';
    case 'ITEM_NOT_FOUND':
      return 'صنف في السلة مش موجود في المنيو دلوقتي.';
    case 'MODIFIER_REQUIRED':
      return modifierMessage(details, 'في اختيار مطلوب ناقص في صنف بالسلة.');
    case 'MODIFIER_LIMIT':
      return modifierMessage(details, 'في صنف فيه اختيارات أكتر من المسموح.');
    case 'MODIFIER_FOREIGN':
      return 'في اختيار مش بتاع الصنف اللي في السلة. امسح الصنف وضيفه تاني.';
    case 'MODIFIER_UNAVAILABLE':
      return 'اختيار في السلة خلص. غيّره وجرب تاني.';
    case 'SESSION_LOCKED':
      return 'الفاتورة اتقفلت على الطاولة دي. كلم الجرسون لو عايز تزود حاجة.';
    case 'SESSION_NOT_FOUND':
      return 'الطاولة مش مفتوحة. اعمل سكان للكود تاني.';
    case 'NETWORK':
      return 'مش قادرين نوصل للمطبخ. جرّب تاني.';
    default:
      return 'الطلب مروحش للمطبخ. جرّب تاني.';
  }
}

function modifierMessage(details: unknown, fallback: string): string {
  if (typeof details !== 'object' || details === null) return fallback;
  const groupId = (details as { groupId?: unknown }).groupId;
  return typeof groupId === 'string' ? fallback : fallback;
}
