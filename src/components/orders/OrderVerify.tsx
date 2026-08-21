'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Window } from '@/components/ui/Window';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toaster';
import { EMAIL_REGEX } from '@/lib/constants';

export function OrderVerify({ orderId, hintEmail }: { orderId: string; hintEmail: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!EMAIL_REGEX.test(email.trim())) {
      setError('Enter the email you used at checkout.');
      return;
    }
    router.replace(`/order/${orderId}?email=${encodeURIComponent(email.trim().toLowerCase())}`);
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <Window title="VERIFY TO VIEW ORDER" statusTone="warn" status="LOCKED">
        <p className="text-xs leading-relaxed text-fgdim">
          This order belongs to <span className="font-bold text-amber">{hintEmail}</span>. Enter that email to view the
          tickets, or <button type="button" onClick={() => router.push('/auth/login')} className="text-fg underline underline-offset-2">log in</button> if
          you booked from an account.
        </p>
        <form onSubmit={submit} className="mt-4 grid gap-3">
          <Input label="booking email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@city.dev" autoFocus />
          {error ? <p className="text-[11px] font-bold text-red">[ERR] {error}</p> : null}
          <Button type="submit" variant="primary">VERIFY</Button>
        </form>
      </Window>
    </div>
  );
}
