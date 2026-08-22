import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { PromoterDashboard } from '@/components/dash/PromoterDashboard';

export const dynamic = 'force-dynamic';

export default async function PromoterPage() {
  const session = await getSessionUser();
  if (!session) redirect('/auth/login?next=/promoter');
  return <PromoterDashboard />;
}
