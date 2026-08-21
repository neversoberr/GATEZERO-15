'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Window } from '@/components/ui/Window';
import { Button } from '@/components/ui/Button';
import { Input, Field, Textarea, Select } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toaster';
import { CITIES, CATEGORIES, INDIAN_PHONE_REGEX } from '@/lib/constants';
import { cn } from '@/lib/utils';

// ============================================================
// Organizer onboarding — account type → legal details → PAN/GST
// → bank → verification → public profile → agreement → review.
// Every step explains WHY the data is required (KYC/payouts).
// ============================================================

const STEPS = [
  { id: 'type', label: 'ACCOUNT TYPE' },
  { id: 'legal', label: 'LEGAL DETAILS' },
  { id: 'tax', label: 'PAN & GST' },
  { id: 'bank', label: 'BANK ACCOUNT' },
  { id: 'verification', label: 'VERIFICATION' },
  { id: 'profile', label: 'PUBLIC PROFILE' },
  { id: 'agreement', label: 'AGREEMENT' },
  { id: 'review', label: 'REVIEW & SUBMIT' },
];

type FormState = {
  type: 'INDIVIDUAL' | 'COMPANY';
  legalName: string;
  companyName: string;
  address: string;
  city: string;
  pan: string;
  gstin: string;
  bankName: string;
  bankAccount: string;
  bankIfsc: string;
  idDocType: string;
  idDocNumber: string;
  logoGlyph: string;
  tagline: string;
  description: string;
  categories: string[];
  website: string;
  agree: boolean;
};

export function OnboardingWizard({ initialCity = 'mumbai' }: { initialCity?: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState<FormState>({
    type: 'COMPANY',
    legalName: '',
    companyName: '',
    address: '',
    city: initialCity,
    pan: '',
    gstin: '',
    bankName: '',
    bankAccount: '',
    bankIfsc: '',
    idDocType: 'PAN_CARD',
    idDocNumber: '',
    logoGlyph: '◆',
    tagline: '',
    description: '',
    categories: ['music'],
    website: '',
    agree: false,
  });

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (step === 0) {
      /* type always valid */
    }
    if (step === 1) {
      if (!form.legalName.trim()) e.legalName = 'Legal name is required for invoicing.';
      if (!form.address.trim()) e.address = 'Registered address is required.';
      if (!form.city) e.city = 'Pick a base city.';
    }
    if (step === 2) {
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(form.pan.toUpperCase())) e.pan = 'PAN format: ABCDE1234F.';
      if (form.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(form.gstin.toUpperCase())) e.gstin = 'GSTIN format: 27AABCS1234A1Z5 (leave blank if not registered).';
    }
    if (step === 3) {
      if (!form.bankName.trim()) e.bankName = 'Bank name is required.';
      if (form.bankAccount.replace(/\D/g, '').length < 9) e.bankAccount = 'Enter a valid account number.';
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(form.bankIfsc.toUpperCase())) e.bankIfsc = 'IFSC format: HDFC0000123.';
    }
    if (step === 4) {
      if (!form.idDocNumber.trim()) e.idDocNumber = 'Document number is required for verification.';
    }
    if (step === 5) {
      if (!form.companyName.trim()) e.companyName = 'Your public name is required.';
      if (!form.tagline.trim()) e.tagline = 'A one-line tagline helps fans find you.';
    }
    if (step === 6) {
      if (!form.agree) e.agree = 'You must accept the organizer agreement.';
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const next = () => {
    if (!validate()) return;
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const submit = async () => {
    if (!validate()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/org/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          companySlug: form.companyName,
          agreement: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Submission failed.');
      toast({ tone: 'ok', title: 'ONBOARDING SUBMITTED', body: 'Our team reviews documents within 48h. You can draft events meanwhile.' });
      router.push('/org');
    } catch (err) {
      toast({ tone: 'err', title: 'SUBMISSION FAILED', body: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  const progress = Math.round(((step + 1) / STEPS.length) * 100);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-black text-fg text-glow sm:text-3xl">
        <span className="text-muted">$</span> gatezero onboard
        <span aria-hidden="true" className="ml-2 inline-block h-5 w-2.5 animate-blink bg-fg" />
      </h1>
      <p className="mt-1 text-xs text-fgdim">// get verified once, sell everywhere. approval typically within 48h.</p>

      {/* progress */}
      <div className="mt-5">
        <p className="text-[10px] font-bold uppercase tracking-widest text-muted">
          progress [{('█'.repeat(Math.round(progress / 10))).padEnd(10, '·')}] {progress}%
        </p>
        <ol className="no-scrollbar mt-2 flex gap-1 overflow-x-auto">
          {STEPS.map((s, i) => (
            <li key={s.id} className={cn('shrink-0 border px-2 py-1 text-[9px] font-bold uppercase tracking-wider', i === step ? 'border-fg bg-fg/10 text-fg' : i < step ? 'border-muted text-fg' : 'border-muted text-muted')}>
              {i < step ? '✓' : `${i + 1}`} {s.label}
            </li>
          ))}
        </ol>
      </div>

      <Window title={`STEP ${step + 1}/8 — ${STEPS[step].label}`} statusTone="dim" status="WIZARD" className="mt-4">
        <div className="grid gap-4">
          {step === 0 && (
            <>
              <div className="grid gap-2 sm:grid-cols-2">
                {([
                  ['INDIVIDUAL', '▤', 'Solo artist, promoter or independent organizer'],
                  ['COMPANY', '▣', 'Event company, collective, agency or venue'],
                ] as const).map(([id, glyph, desc]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => set('type', id)}
                    className={cn('border p-4 text-left', form.type === id ? 'border-fg bg-fg/10' : 'border-muted hover:border-fg/60')}
                  >
                    <span className="text-xl text-fg">{glyph}</span>
                    <p className="mt-1 text-xs font-black uppercase text-fg">{id}</p>
                    <p className="mt-1 text-[11px] text-fgdim">{desc}</p>
                  </button>
                ))}
              </div>
              <p className="border border-dashed border-muted p-3 text-[11px] text-fgdim">
                <span className="text-amber">[WHY]</span> the account type decides how payouts are made (personal bank vs
                company account) and which KYC documents we verify.
              </p>
            </>
          )}

          {step === 1 && (
            <>
              <Input label="legal / registered name" value={form.legalName} onChange={(e) => set('legalName', e.target.value)} error={errors.legalName} placeholder={form.type === 'COMPANY' ? 'SubZero Collective Pvt Ltd' : 'Your full legal name'} />
              <Textarea label="registered address" value={form.address} onChange={(e) => set('address', e.target.value)} error={errors.address} placeholder="Street, locality, city, PIN" />
              <Field label="base city" error={errors.city}>
                <select className="input" value={form.city} onChange={(e) => set('city', e.target.value)}>
                  {CITIES.map((c) => (
                    <option key={c.slug} value={c.slug}>{c.name}</option>
                  ))}
                </select>
              </Field>
              <p className="border border-dashed border-muted p-3 text-[11px] text-fgdim">
                <span className="text-amber">[WHY]</span> this is the name on your GST invoices and settlement statements.
              </p>
            </>
          )}

          {step === 2 && (
            <>
              <Input label="PAN" value={form.pan} onChange={(e) => set('pan', e.target.value.toUpperCase())} error={errors.pan} placeholder="ABCDE1234F" />
              <Input label="GSTIN (optional)" value={form.gstin} onChange={(e) => set('gstin', e.target.value.toUpperCase())} error={errors.gstin} optional placeholder="27AABCS1234A1Z5" />
              <p className="border border-dashed border-muted p-3 text-[11px] text-fgdim">
                <span className="text-amber">[WHY]</span> PAN is mandatory for payouts and TDS. GSTIN enables GST invoices and
                input-credit-compliant settlements. Both are encrypted at rest.
              </p>
            </>
          )}

          {step === 3 && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="bank name">
                  <select className="input" value={form.bankName} onChange={(e) => set('bankName', e.target.value)}>
                    <option value="">-- select</option>
                    {['HDFC Bank', 'ICICI Bank', 'State Bank of India', 'Axis Bank', 'Kotak Mahindra', 'Yes Bank', 'Other'].map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                  {errors.bankName ? <p className="mt-1 text-[11px] font-bold text-red">[ERR] {errors.bankName}</p> : null}
                </Field>
                <Input label="account number" inputMode="numeric" value={form.bankAccount} onChange={(e) => set('bankAccount', e.target.value.replace(/[^\d]/g, ''))} error={errors.bankAccount} placeholder="000123456789" />
                <Input label="IFSC" value={form.bankIfsc} onChange={(e) => set('bankIfsc', e.target.value.toUpperCase())} error={errors.bankIfsc} placeholder="HDFC0000123" />
              </div>
              <p className="border border-dashed border-muted p-3 text-[11px] text-fgdim">
                <span className="text-amber">[WHY]</span> settlements are paid by NEFT to this account 7 days after each event.
                Only the last 4 digits are ever displayed publicly.
              </p>
            </>
          )}

          {step === 4 && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="document type">
                  <select className="input" value={form.idDocType} onChange={(e) => set('idDocType', e.target.value)}>
                    <option value="PAN_CARD">PAN card</option>
                    <option value="AADHAAR">Aadhaar</option>
                    <option value="PASSPORT">Passport</option>
                    <option value="GST_CERT">GST registration certificate</option>
                  </select>
                </Field>
                <Input label="document number" value={form.idDocNumber} onChange={(e) => set('idDocNumber', e.target.value.toUpperCase())} error={errors.idDocNumber} placeholder="Document ID" />
              </div>
              <div className="border border-dashed border-amber/70 bg-amber/5 p-3 text-[11px] text-fgdim">
                <span className="text-amber">[WHY]</span> we verify identity to keep ticket buyers safe. In production this step
                uploads the document to encrypted storage and runs a KYC check. (Demo: the number is recorded, review is manual.)
              </div>
            </>
          )}

          {step === 5 && (
            <>
              <div className="grid gap-3 sm:grid-cols-[80px_1fr]">
                <Field label="logo glyph">
                  <select className="input" value={form.logoGlyph} onChange={(e) => set('logoGlyph', e.target.value)}>
                    {['◆', '▲', '✦', '◐', '⌂', '⚒', '◉', '▣', '❖', '☀', '➤', '⌘'].map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </Field>
                <Input label="public company name" value={form.companyName} onChange={(e) => set('companyName', e.target.value)} error={errors.companyName} placeholder="SubZero Collective" />
              </div>
              <Input label="tagline" value={form.tagline} onChange={(e) => set('tagline', e.target.value)} error={errors.tagline} placeholder="Raw warehouse techno. Mumbai underground." />
              <Textarea label="description" value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="Tell fans who you are…" />
              <Field label="event categories">
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.slug}
                      type="button"
                      onClick={() =>
                        set('categories', form.categories.includes(c.slug) ? form.categories.filter((x) => x !== c.slug) : [...form.categories, c.slug].slice(0, 6))
                      }
                      className={cn('badge', form.categories.includes(c.slug) ? 'badge-fg' : 'badge-muted')}
                      aria-pressed={form.categories.includes(c.slug)}
                    >
                      {c.glyph} {c.name}
                    </button>
                  ))}
                </div>
              </Field>
            </>
          )}

          {step === 6 && (
            <div className="border border-muted p-4 text-xs leading-relaxed text-fgdim">
              <p className="font-black uppercase text-fg">ORGANIZER AGREEMENT</p>
              <ol className="mt-2 list-decimal space-y-1.5 pl-4">
                <li>You hold the rights to sell tickets for the events you list.</li>
                <li>Event details are accurate; changes are communicated to buyers via gatezero.</li>
                <li>Refunds follow your published policy; cancellations refund 100% including fees.</li>
                <li>You comply with local laws — fire, safety, licensing and age restrictions.</li>
                <li>You will not resell attendee data or use it outside this event's communications.</li>
                <li>Settlements are paid 7 days post-event, net of platform and payment fees.</li>
                <li>Violations lead to suspension and, where required, reporting to authorities.</li>
              </ol>
              <label className="mt-3 flex items-start gap-2">
                <input type="checkbox" className="mt-0.5 accent-[#33ff00]" checked={form.agree} onChange={(e) => set('agree', e.target.checked)} />
                <span>I accept the organizer agreement.</span>
              </label>
              {errors.agree ? <p className="mt-1 text-[11px] font-bold text-red">[ERR] {errors.agree}</p> : null}
            </div>
          )}

          {step === 7 && (
            <div className="grid gap-2 text-xs">
              {([
                ['account type', form.type],
                ['legal name', form.legalName],
                ['city', form.city.toUpperCase()],
                ['PAN', form.pan || '—'],
                ['GSTIN', form.gstin || 'NOT REGISTERED'],
                ['bank', `${form.bankName} ••••${form.bankAccount.slice(-4)}`],
                ['verification', `${form.idDocType}: ${form.idDocNumber}`],
                ['public name', form.companyName],
                ['categories', form.categories.map((c) => c.toUpperCase()).join(', ')],
              ] as const).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-dashed border-muted pb-1">
                  <span className="text-muted uppercase">{k}</span>
                  <span className="text-right font-bold text-fg">{v}</span>
                </div>
              ))}
              <p className="mt-2 border border-dashed border-fg/50 p-3 text-[11px] text-fgdim">
                <span className="text-fg">[OK]</span> submission starts the review queue. You can draft events immediately; publishing
                and payouts unlock on approval.
              </p>
            </div>
          )}

          <div className="flex justify-between border-t border-muted pt-4">
            <Button size="sm" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>← BACK</Button>
            {step < STEPS.length - 1 ? (
              <Button variant="primary" size="lg" onClick={next}>CONTINUE →</Button>
            ) : (
              <Button variant="primary" size="lg" onClick={submit} disabled={busy}>
                {busy ? 'SUBMITTING…' : 'SUBMIT FOR VERIFICATION'}
              </Button>
            )}
          </div>
        </div>
      </Window>
    </div>
  );
}
