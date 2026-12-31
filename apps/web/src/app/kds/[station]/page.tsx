import { KdsBoard } from '@/components/kds/KdsBoard';
import { fetchStations } from '@/lib/order-api';

interface PageProps {
  readonly params: Promise<{ station: string }>;
}

/**
 * The kitchen display. A device token, not a person's login, so a screen can be
 * replaced without changing anyone's password (design 2.1).
 */
export default async function KitchenStationPage({ params }: PageProps) {
  const { station } = await params;
  const token = process.env.KDS_DEVICE_TOKEN ?? 'dev-kds-token';
  const result = await fetchStations(token);
  const name = result.ok
    ? (result.data.find((candidate) => candidate.id === station)?.name ?? 'شاشة')
    : 'شاشة';

  return <KdsBoard stationId={station} stationName={name} token={token} />;
}
