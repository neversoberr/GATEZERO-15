'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AuthShell } from '@/components/auth/AuthShell';
import { Input } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toaster';
import { useSession } from '@/components/Providers';

const DEMO_ACCOUNTS = [
  { label: 'CUSTOMER', email: 'customer@gatezero.dev', desc: 'orders, tickets, saved events' },
  { label: 'ORGANIZER', email: 'organizer@gatezero.dev', desc: 'SubZero Collective' },
  { label: 'TEAM', email: 'team@gatezero.dev', desc: 'company staff member' },
  { label: 'PROMOTER', email: 'promoter@gatezero.dev', desc: 'affiliate dashboard' },
  { label: 'CHECK-IN', email: 'checkin@gatezero.dev', desc: 'gate scanner' },
  { label: 'ADMIN', email: 'admin@gatezero.dev', desc: 'platform control' },
];

function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const { toast } = useToast();
  const session = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpKey, setOtpKey] = useState('');
  const [demoOtp, setDemoOtp] = useState('');
  const [needsOtp, setNeedsOtp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const next = search.get('next') ?? '/';
  const denied = search.get('denied');

  useEffect(() => {
    if (session) router.replace(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  const finish = (path: string) => {
    toast({ tone: 'ok', title: 'ACCESS GRANTED', body: 'Session established.' });
    router.replace(path);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, otp }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Login failed.');
      if (data.needsOtp) {
        setNeedsOtp(true);
        setOtpKey(data.key);
        setDemoOtp(data.demoOtp ?? '');
        setOtp('');
        toast({ tone: 'info', title: 'OTP REQUIRED', body: data.demoOtp ? `Sandbox OTP: ${data.demoOtp}` : 'Check your registered phone/email.' });
        return;
      }
      finish(data.role === 'ADMIN' || data.role === 'SUPERADMIN' ? '/admin' : data.role === 'ORGANIZER' || data.role === 'TEAM' ? '/org' : data.role === 'PROMOTER' ? '/promoter' : data.role === 'CHECKIN' ? '/checkin' : next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setBusy(false);
    }
  };

  const demoLogin = async (demoEmail: string) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: demoEmail, password: 'gatezero123' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Demo login failed.');
      if (data.needsOtp) {
        // demo accounts are pre-verified; re-verify via the returned OTP
        const otpRes = await fetch('/api/auth/otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: data.key, code: data.demoOtp, email: demoEmail, purpose: 'signup' }),
        });
        await otpRes.json();
        const retry = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: demoEmail, password: 'gatezero123' }),
        });
        const retryData = await retry.json();
        if (!retry.ok) throw new Error(retryData.error ?? 'Demo login failed.');
        finish(retryData.role === 'ADMIN' || retryData.role === 'SUPERADMIN' ? '/admin' : retryData.role === 'ORGANIZER' || retryData.role === 'TEAM' ? '/org' : retryData.role === 'PROMOTER' ? '/promoter' : retryData.role === 'CHECKIN' ? '/checkin' : next);
        return;
      }
      finish(data.role === 'ADMIN' || data.role === 'SUPERADMIN' ? '/admin' : data.role === 'ORGANIZER' || data.role === 'TEAM' ? '/org' : data.role === 'PROMOTER' ? '/promoter' : data.role === 'CHECKIN' ? '/checkin' : next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell title="LOGIN" sub="$ gatezero login — authenticate to continue">
      {denied ? (
        <p role="alert" className="mb-4 border border-red bg-red/10 px-3 py-2 text-xs font-bold text-red">
          [ERR] {denied} requires a higher access level. Sign in with an authorized account.
        </p>
      ) : null}
      <form onSubmit={submit} className="grid gap-4">
        {!needsOtp ? (
          <>
            <Input label="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@city.dev" required />
            <Input label="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required />
          </>
        ) : (
          <Input label="verification code" inputMode="numeric" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value)} placeholder={demoOtp ? `sandbox OTP: ${demoOtp}` : '000000'} required hint="Enter the one-time password sent to your phone/email." />
        )}
        {error ? (
          <p role="alert" className="text-xs font-bold text-red">
            [ERR] {error}
          </p>
        ) : null}
        <Button type="submit" variant="primary" disabled={busy} size="lg" className="w-full">
          {busy ? 'AUTHENTICATING…' : needsOtp ? 'VERIFY OTP' : 'LOGIN'}
        </Button>
      </form>
      <p className="mt-4 text-xs text-fgdim">
        new here?{' '}
        <Link href="/auth/signup" className="font-bold text-fg hover:bg-fg hover:text-black">
          create an account →
        </Link>
      </p>
      <div className="mt-6 border-t border-dashed border-muted pt-4">
        <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-amber">--demo accounts (password: gatezero123)</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {DEMO_ACCOUNTS.map((a) => (
            <button key={a.email} type="button" disabled={busy} onClick={() => demoLogin(a.email)} className="btn btn-sm flex-col items-start !gap-0 text-left" title={a.email}>
              <span className="text-[10px] font-black">{a.label}</span>
              <span className="text-[9px] normal-case text-fgdim">{a.desc}</span>
            </button>
          ))}
        </div>
      </div>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
