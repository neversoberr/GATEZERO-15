import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { OnboardingWizard } from '@/components/dash/OnboardingWizard';

export const dynamic = 'force-dynamic';

export default async function OnboardingPage() {
  const session = await getSessionUser();
  if (!session) redirect('/auth/login?next=/org/onboarding');
  const profile = session.user.organizerProfile;
  return <OnboardingWizard initialCity={profile?.city ?? 'mumbai'} />;
}
