import { redirect } from 'next/navigation';

/**
 * There is no public home page in this phase. The QR code on the table is the
 * way in, so the root sends a developer to the seeded demo table.
 */
export default function HomePage() {
  redirect('/t/devtable12');
}
