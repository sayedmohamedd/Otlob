import type { Metadata } from 'next';
import { MENU_LOCALES, type MenuLocale } from '@dar/contracts';
import { MenuError } from '@/components/menu/MenuError';
import { MenuScreen } from '@/components/menu/MenuScreen';
import { loadMenu } from '@/lib/api';

interface PageProps {
  readonly params: Promise<{ qr: string }>;
  readonly searchParams: Promise<{ lang?: string }>;
}

function readLocale(value: string | undefined): MenuLocale {
  return MENU_LOCALES.find((locale) => locale === value) ?? 'ar';
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { qr } = await params;
  return { title: `منيو المطعم · ${qr}` };
}

export default async function TableMenuPage({ params, searchParams }: PageProps) {
  const { qr } = await params;
  const { lang } = await searchParams;
  const result = await loadMenu(qr, readLocale(lang));

  if (!result.ok) return <MenuError message={result.message} code={result.code} />;
  return <MenuScreen menu={result.menu} qr={qr} />;
}
