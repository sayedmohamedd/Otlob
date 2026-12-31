import { SoldOutScreen } from '@/components/kds/SoldOutScreen';

interface PageProps {
  readonly params: Promise<{ station: string }>;
}

export default async function KitchenSoldOutPage({ params }: PageProps) {
  const { station } = await params;
  const token = process.env.KDS_DEVICE_TOKEN ?? 'dev-kds-token';
  return <SoldOutScreen stationId={station} token={token} />;
}
