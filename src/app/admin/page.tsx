import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AdminDashboard } from '@/components/dash/AdminDashboard';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const session = await getSessionUser();
  if (!session || (session.role !== 'ADMIN' && session.role !== 'SUPERADMIN')) {
    redirect('/auth/login?next=/admin&denied=admin');
  }
  return <AdminDashboard />;
}
