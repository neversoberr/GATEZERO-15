import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { OrgDashboard } from '@/components/dash/OrgDashboard';

export const dynamic = 'force-dynamic';

export default async function OrgPage() {
  const session = await getSessionUser();
  if (!session) redirect('/auth/login?next=/org');

  const company = session.user.company ?? session.user.memberships?.[0]?.company ?? null;
  const profile = session.user.organizerProfile;

  if (!company || !profile) redirect('/org/onboarding');
  if (profile.status === 'PENDING' && !profile.submittedAt) redirect('/org/onboarding');

  return <OrgDashboard pendingApproval={profile.status !== 'APPROVED'} />;
}
