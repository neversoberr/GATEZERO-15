import { Suspense } from 'react';
import { AccountDashboard } from '@/components/dash/AccountDashboard';
import { Skeleton } from '@/components/ui/misc';

export const dynamic = 'force-dynamic';

export default function AccountPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-6 py-10"><Skeleton lines={10} /></div>}>
      <AccountDashboard />
    </Suspense>
  );
}
