'use client';

import { useState } from 'react';
import { useToast } from '@/components/ui/Toaster';
import { EMAIL_REGEX } from '@/lib/constants';

export function NewsletterForm() {
  const { toast } = useToast();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!EMAIL_REGEX.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      if (!res.ok) throw new Error();
      setDone(true);
      toast({ tone: 'ok', title: 'SUBSCRIBED', body: 'The weekly event digest is headed your way.' });
    } catch {
      toast({ tone: 'err', title: 'SUBSCRIPTION FAILED', body: 'Try again in a moment.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-6">
      <h2 className="mb-2 text-xs font-bold uppercase tracking-widest text-amber">--newsletter</h2>
      {done ? (
        <p className="text-xs text-fg">
          [OK] subscribed as <span className="text-glow">{email}</span>
        </p>
      ) : (
        <form onSubmit={submit} className="flex gap-2">
          <label htmlFor="newsletter-email" className="sr-only">
            Email address
          </label>
          <input
            id="newsletter-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@city.dev"
            className="input flex-1 px-2 py-1.5 text-xs"
          />
          <button type="submit" disabled={busy} className="btn btn-sm shrink-0 px-2 py-1.5 text-[10px]">
            {busy ? '…' : '[JOIN]'}
          </button>
        </form>
      )}
      {error ? (
        <p role="alert" className="mt-1 text-[10px] text-red">
          [ERR] {error}
        </p>
      ) : null}
    </div>
  );
}
