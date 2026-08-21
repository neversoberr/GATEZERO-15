import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { CheckinApp } from '@/components/checkin/CheckinApp';

export const dynamic = 'force-dynamic';

export default async function CheckinPage() {
  const session = await getSessionUser();
  if (!session) redirect('/auth/login?next=/checkin');
  return <CheckinApp />;
}
