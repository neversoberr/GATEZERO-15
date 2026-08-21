'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { AuthShell } from '@/components/auth/AuthShell';
import { Input } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toaster';

const ROLES = [
  { id: 'CUSTOMER', label: 'CUSTOMER', glyph: '▤', desc: 'book tickets, save events' },
  { id: 'ORGANIZER', label: 'ORGANIZER', glyph: '▲', desc: 'create & sell events' },
  { id: 'PROMOTER', label: 'PROMOTER', glyph: '⌘', desc: 'earn on referrals' },
];

function SignupForm() {
  const router = useRouter();
  const search = useSearchParams();
  const { toast } = useToast();
  const initialRole = (search.get('role') ?? 'CUSTOMER').toUpperCase();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState(ROLES.some((r) => r.id === initialRole) ? initialRole : 'CUSTOMER');
  const [agree, setAgree] = useState(false);
  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [otp, setOtp] = useState('');
  const [otpKey, setOtpKey] = useState('');
  const [demoOtp, setDemoOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submitDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!agree) {
      setError('Accept the Terms of Service and Privacy Policy to continue.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, phone, password, role }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Signup failed.');
      setOtpKey(data.key);
      setDemoOtp(data.demoOtp ?? '');
      setStep('otp');
      toast({ tone: 'info', title: 'OTP SENT', body: data.demoOtp ? `Sandbox OTP: ${data.demoOtp}` : 'Check your phone/email for the code.' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed.');
    } finally {
      setBusy(false);
    }
  };

  const submitOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: otpKey, code: otp, email, purpose: 'signup' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Verification failed.');
      toast({ tone: 'ok', title: 'ACCOUNT VERIFIED', body: 'Signing you in…' });
      router.push(role === 'ORGANIZER' ? '/org/onboarding' : role === 'PROMOTER' ? '/promoter' : '/account');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="CREATE ACCOUNT"
      sub={step === 'details' ? '$ gatezero signup — step 1/2' : '$ gatezero signup — step 2/2 (otp verification)'}
    >
      {step === 'details' ? (
        <form onSubmit={submitDetails} className="grid gap-4">
          <Input label="full name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Kabir Shah" required />
          <Input label="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@city.dev" required />
          <Input label="phone (indian mobile)" type="tel" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" optional hint="Used for OTP, tickets and event reminders." />
          <Input label="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="min 8 characters" required />

          <fieldset>
            <legend className="field-label">--account type</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {ROLES.map((r) => (
                <label key={r.id} className={`window flex cursor-pointer flex-col items-start gap-1 p-3 transition-colors ${role === r.id ? 'border-fg bg-fg/10' : 'hover:border-fg/60'}`}>
                  <input type="radio" name="role" value={r.id} checked={role === r.id} onChange={() => setRole(r.id)} className="sr-only" />
                  <span className="text-lg text-fg">{r.glyph}</span>
                  <span className="text-xs font-black text-fg">{r.label}</span>
                  <span className="text-[10px] leading-tight text-fgdim">{r.desc}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <label className="flex items-start gap-2 text-xs text-fgdim">
            <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 accent-[#33ff00]" />
            <span>
              I accept the{' '}
              <Link href="/legal/terms" className="text-fg underline underline-offset-2">Terms of Service</Link> and{' '}
              <Link href="/legal/privacy" className="text-fg underline underline-offset-2">Privacy Policy</Link>, and consent to OTP verification.
            </span>
          </label>

          {error ? (
            <p role="alert" className="text-xs font-bold text-red">
              [ERR] {error}
            </p>
          ) : null}
          <Button type="submit" variant="primary" size="lg" disabled={busy} className="w-full">
            {busy ? 'CREATING…' : 'SEND OTP'}
          </Button>
        </form>
      ) : (
        <form onSubmit={submitOtp} className="grid gap-4">
          <p className="text-xs text-fgdim">
            A 6-digit code was sent to <span className="text-fg">{email}</span>
            {phone ? <> and <span className="text-fg">{phone}</span></> : null}. In this sandbox the code is shown below.
          </p>
          <Input label="verification code" inputMode="numeric" maxLength={6} value={otp} onChange={(e) => setOtp(e.target.value)} placeholder={demoOtp ? `sandbox OTP: ${demoOtp}` : '000000'} required autoFocus />
          {error ? (
            <p role="alert" className="text-xs font-bold text-red">
              [ERR] {error}
            </p>
          ) : null}
          <div className="flex gap-2">
            <Button type="button" onClick={() => setStep('details')} disabled={busy}>
              BACK
            </Button>
            <Button type="submit" variant="primary" disabled={busy} className="flex-1">
              {busy ? 'VERIFYING…' : 'VERIFY & CONTINUE'}
            </Button>
          </div>
        </form>
      )}
      <p className="mt-4 text-xs text-fgdim">
        already registered?{' '}
        <Link href="/auth/login" className="font-bold text-fg hover:bg-fg hover:text-black">
          login →
        </Link>
      </p>
    </AuthShell>
  );
}

export default function SignupPage() {
  return (
    <Suspense>
      <SignupForm />
    </Suspense>
  );
}
