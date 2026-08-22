'use client';

import { Suspense, useState } from 'react';
import { Window } from '@/components/ui/Window';
import { Button } from '@/components/ui/Button';
import { Input, Textarea, Field } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toaster';
import { EMAIL_REGEX } from '@/lib/constants';

function SupportForm() {
  const { toast } = useToast();
  const [form, setForm] = useState({ name: '', email: '', subject: '', body: '', category: 'GENERAL' });
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed');
      toast({ tone: 'ok', title: 'MESSAGE RECEIVED', body: `${data.ticketNo} — we reply within 24 hours.` });
      setForm({ name: '', email: '', subject: '', body: '', category: 'GENERAL' });
    } catch (err) {
      toast({ tone: 'err', title: 'SEND FAILED', body: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <Window title="HELP & SUPPORT" statusTone="dim" status="10:00–22:00 IST">
        <p className="mb-4 text-xs text-fgdim">
          // ticket issues, refund queries, organizer onboarding, trust &amp; safety — real humans read everything.
        </p>
        <form onSubmit={submit} className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="your name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
            <Input label="email" type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="subject" value={form.subject} onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))} required />
            <Field label="category">
              <select className="input" value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}>
                <option value="GENERAL">general</option>
                <option value="REFUND">refund</option>
                <option value="EVENT_QUERY">event query</option>
                <option value="REPORT">report</option>
              </select>
            </Field>
          </div>
          <Textarea label="message" value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} required className="min-h-32" />
          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={busy || !EMAIL_REGEX.test(form.email)}>{busy ? 'SENDING…' : 'SEND MESSAGE'}</Button>
          </div>
        </form>
      </Window>
    </div>
  );
}

export default function SupportPage() {
  return (
    <Suspense>
      <SupportForm />
    </Suspense>
  );
}
