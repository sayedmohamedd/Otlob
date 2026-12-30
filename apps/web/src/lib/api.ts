import { menuResponseSchema, type MenuLocale, type MenuResponse } from '@dar/contracts';

const API_BASE_URL =
  process.env.API_BASE_URL ?? process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:3001';

export type MenuLoadResult =
  | { readonly ok: true; readonly menu: MenuResponse }
  | { readonly ok: false; readonly code: string; readonly message: string };

/**
 * The menu bootstrap for one table. `qr` is the token printed on the table; the
 * server hashes it and decides which branch and table it belongs to, so the
 * client never sends a tenant or a branch id.
 */
export async function loadMenu(qr: string, locale: MenuLocale): Promise<MenuLoadResult> {
  const url = `${API_BASE_URL}/v1/menu?table=${encodeURIComponent(qr)}&lang=${locale}`;

  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      const error = readError(body);
      return {
        ok: false,
        code: error?.code ?? 'INTERNAL',
        message: messageFor(error?.code),
      };
    }

    const parsed = menuResponseSchema.safeParse(await response.json());
    if (!parsed.success) {
      return { ok: false, code: 'INTERNAL', message: 'المنيو وصل من السيرفر بشكل غير متوقع.' };
    }
    return { ok: true, menu: parsed.data };
  } catch {
    return { ok: false, code: 'NETWORK', message: 'مش قادرين نوصل للمطعم دلوقتي.' };
  }
}

interface ErrorBody {
  readonly code: string;
  readonly message: string;
}

function readError(body: unknown): ErrorBody | null {
  if (typeof body !== 'object' || body === null || !('error' in body)) return null;
  const { error } = body as { error?: { code?: unknown; message?: unknown } };
  if (typeof error?.code !== 'string') return null;
  return { code: error.code, message: typeof error.message === 'string' ? error.message : '' };
}

function messageFor(code: string | undefined): string {
  switch (code) {
    case 'TABLE_NOT_FOUND':
      return 'الكود اللي على الطاولة مش شغال. اطلب من الجرسون كود جديد.';
    case 'BRANCH_NOT_FOUND':
      return 'الفرع مش متاح دلوقتي.';
    case 'NETWORK':
      return 'مش قادرين نوصل للمطعم دلوقتي.';
    default:
      return 'حصلت مشكلة وإحنا بنجيب المنيو.';
  }
}
