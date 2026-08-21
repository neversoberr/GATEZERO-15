import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { EventWizard } from '@/components/org/EventWizard';

export const dynamic = 'force-dynamic';

export default async function NewEventPage() {
  const session = await getSessionUser();
  if (!session) redirect('/auth/login?next=/org/new');
  return <EventWizard />;
}
