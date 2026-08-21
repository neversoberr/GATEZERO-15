'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Minus, Plus, Lock, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Window } from '@/components/ui/Window';
import { Input, Field } from '@/components/ui/Field';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toaster';
import { useSession } from '@/components/Providers';
import { ticketKindLabel, UPI_REGEX, EMAIL_REGEX, INDIAN_PHONE_REGEX } from '@/lib/constants';
import { formatMoney, formatEventDate, formatEventTime, cn } from '@/lib/utils';

// ============================================================
// CheckoutFlow — distraction-free 3-step checkout:
// 1) tickets  2) attendee details  3) payment.
// ============================================================

export type CheckoutTier = {
  id: string;
  name: string;
  description: string | null;
  kind: string;
  price: number;
  currency: string;
  remaining: number;
  minOrder: number;
  maxOrder: number;
  addon: boolean;
  accessCode: string | null;
  hiddenLink: boolean;
  perUserLimit: number;
};
export type CheckoutEvent = {
  id: string;
  slug: string;
  title: string;
  startAt: string;
  venueName: string;
  city: string;
  minAge: number;
  salesPaused: boolean;
};
type Question = { key: string; label: string; type: string; required: boolean; options?: string[] };
type Consent = { key: string; label: string; required: boolean };

type CartLine = { tierId: string; qty: number; unlock: boolean };

type Props = {
  event: CheckoutEvent;
  tiers: CheckoutTier[];
  questions: Question[];
  consents: Consent[];
  feePct: number;
  paymentPct: number;
  gstPct: number;
};

const METHODS = [
  { id: 'UPI', label: 'UPI', glyph: '⚡', desc: 'GPay / PhonePe / Paytm & any UPI app' },
  { id: 'CARD', label: 'CREDIT / DEBIT CARD', glyph: '▤', desc: 'Visa, Mastercard, RuPay, Amex' },
  { id: 'WALLET', label: 'WALLET', glyph: '◈', desc: 'Paytm, PhonePe, Amazon Pay' },
  { id: 'NETBANKING', label: 'NET BANKING', glyph: '⌘', desc: 'All major Indian banks' },
];

const WALLETS = ['Paytm', 'PhonePe', 'Amazon Pay', 'Mobikwik'];
const BANKS = ['HDFC Bank', 'ICICI Bank', 'State Bank of India', 'Axis Bank', 'Kotak Mahindra', 'Yes Bank', 'Punjab National Bank'];

export function CheckoutFlow({ event, tiers, questions, consents, feePct, paymentPct, gstPct }: Props) {
  const router = useRouter();
  const search = useSearchParams();
  const session = useSession();
  const { toast } = useToast();

  const preTier = search.get('tier') ?? '';
  const preQty = Math.max(1, Number(search.get('qty') ?? 1) || 1);

  const baseTiers = tiers.filter((t) => !t.addon);
  const addons = tiers.filter((t) => t.addon);
  const initialLine: CartLine = { tierId: preTier || baseTiers[0]?.id || '', qty: preQty, unlock: false };
  const [cart, setCart] = useState<CartLine[]>(initialLine.tierId ? [initialLine] : []);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [lockedIds, setLockedIds] = useState<string[]>([]);
  const [unlockInputs, setUnlockInputs] = useState<Record<string, string>>({});
  const [unlockErrors, setUnlockErrors] = useState<Record<string, string>>({});

  // attendee state
  const [lead, setLead] = useState({ name: session?.name ?? '', email: session?.email ?? '', phone: '' });
  const [extraAttendees, setExtraAttendees] = useState<{ name: string; email: string; phone: string }[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [accept, setAccept] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // payment state
  const [promo, setPromo] = useState('');
  const [promoState, setPromoState] = useState<{ ok: boolean; message?: string; discount?: number } | null>(null);
  const [method, setMethod] = useState('UPI');
  const [upiId, setUpiId] = useState('');
  const [card, setCard] = useState({ number: '', expiry: '', cvv: '', name: '' });
  const [wallet, setWallet] = useState(WALLETS[0]);
  const [bank, setBank] = useState(BANKS[0]);
  const [simulateFail, setSimulateFail] = useState(false);
  const [payState, setPayState] = useState<'idle' | 'creating' | 'processing' | 'failed'>('idle');
  const [payError, setPayError] = useState('');
  const [orderRef, setOrderRef] = useState<{ orderId: string; paymentIntentId: string } | null>(null);

  const totalQty = cart.reduce((s, l) => s + l.qty, 0);
  const currency = tiers.find((t) => t.id === cart[0]?.tierId)?.currency ?? 'INR';

  const subtotal = useMemo(
    () => cart.reduce((s, l) => s + (tiers.find((t) => t.id === l.tierId)?.price ?? 0) * l.qty, 0),
    [cart, tiers],
  );
  const discount = promoState?.discount ?? 0;
  const platformFee = subtotal - discount > 0 ? Math.max(2000, Math.round(((subtotal - discount) * feePct) / 100)) : 0;
  const payFee = Math.round(((subtotal - discount) * paymentPct) / 100);
  const gst = currency === 'INR' ? Math.round(((platformFee + payFee) * gstPct) / 100) : 0;
  const total = subtotal - discount + platformFee + payFee + gst;

  const setQty = (tierId: string, qty: number) => {
    setCart((c) => {
      const tier = tiers.find((t) => t.id === tierId);
      if (!tier) return c;
      const max = Math.min(tier.maxOrder, Math.max(0, tier.remaining), tier.perUserLimit);
      const q = Math.max(0, Math.min(qty, max));
      const next = c.map((l) => (l.tierId === tierId ? { ...l, qty: q } : l));
      return q === 0 ? next.filter((l) => l.tierId !== tierId) : next;
    });
  };

  const addTier = (tierId: string) => {
    setCart((c) => (c.some((l) => l.tierId === tierId) ? c : [...c, { tierId, qty: 1, unlock: false }]));
  };

  const tryUnlock = (tierId: string) => {
    const tier = tiers.find((t) => t.id === tierId);
    if (tier?.accessCode && unlockInputs[tierId]?.trim().toUpperCase() === tier.accessCode.toUpperCase()) {
      setLockedIds((s) => [...s, tierId]);
      setUnlockErrors((s) => ({ ...s, [tierId]: '' }));
      toast({ tone: 'ok', title: 'TIER UNLOCKED', body: tier.name });
    } else {
      setUnlockErrors((s) => ({ ...s, [tierId]: 'Invalid access code.' }));
    }
  };

  const validateStep2 = (): boolean => {
    const errs: Record<string, string> = {};
    if (!lead.name.trim()) errs.leadName = 'Lead booker name is required.';
    if (!EMAIL_REGEX.test(lead.email)) errs.leadEmail = 'Valid email required — tickets are sent here.';
    if (lead.phone && !INDIAN_PHONE_REGEX.test(lead.phone)) errs.leadPhone = 'Invalid Indian mobile number.';
    if (extraAttendees.length > 0) {
      extraAttendees.forEach((a, i) => {
        if (!a.name.trim()) errs[`extra${i}`] = `Attendee ${i + 2}: name required.`;
        if (a.email && !EMAIL_REGEX.test(a.email)) errs[`extra${i}`] = `Attendee ${i + 2}: invalid email.`;
      });
    }
    for (const q of questions) {
      if (q.required && !String(answers[q.key] ?? '').trim()) errs[q.key] = `Answer required: ${q.label}`;
    }
    for (const c of consents) {
      if (c.required && answers[c.key] !== 'yes') errs[c.key] = `Consent required: ${c.label}`;
    }
    if (!accept) errs.accept = 'Accept the event terms and refund policy to continue.';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const validatePromo = async () => {
    if (!promo.trim()) return;
    setPromoState(null);
    try {
      const res = await fetch('/api/promo/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: promo.trim(), eventId: event.id, subtotal }),
      });
      const data = await res.json();
      if (!res.ok) setPromoState({ ok: false, message: data.error ?? 'Invalid code.' });
      else setPromoState({ ok: true, discount: data.discount, message: data.message });
    } catch {
      setPromoState({ ok: false, message: 'Could not verify code.' });
    }
  };

  const validatePayment = (): string | null => {
    if (method === 'UPI' && !UPI_REGEX.test(upiId.trim())) return 'Enter a valid UPI ID (e.g. name@bank).';
    if (method === 'CARD') {
      if (!/^\d{16}$/.test(card.number.replace(/\s/g, ''))) return 'Enter a 16-digit card number.';
      if (!/^\d{2}\/\d{2}$/.test(card.expiry)) return 'Expiry must be MM/YY.';
      if (!/^\d{3}$/.test(card.cvv)) return 'CVV must be 3 digits.';
      if (!card.name.trim()) return 'Enter the name on the card.';
    }
    return null;
  };

  const pay = async () => {
    if (payState === 'processing' || payState === 'creating') return;
    const paymentError = validatePayment();
    if (paymentError) {
      setPayError(paymentError);
      return;
    }
    setPayError('');
    setPayState('creating');
    try {
      let ref = orderRef;
      if (!ref) {
        const attendees = [
          { name: lead.name, email: lead.email, phone: lead.phone || undefined, answers: { ...answers, ...consents.reduce<Record<string, string>>((acc, c) => ({ ...acc, [c.key]: answers[c.key] === 'yes' ? 'yes' : '' }), {}) } },
          ...extraAttendees.map((a) => ({ name: a.name, email: a.email || undefined, phone: a.phone || undefined, answers: {} })),
        ];
        const res = await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            eventId: event.id,
            items: cart.map((l) => ({ ticketTypeId: l.tierId, qty: l.qty })),
            attendees,
            promoCode: promo.trim() || undefined,
            guestName: lead.name,
            guestEmail: lead.email,
            guestPhone: lead.phone || undefined,
            idempotencyKey: `ck-${event.id}-${Date.now()}`,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? 'Could not create order.');
        ref = { orderId: data.orderId, paymentIntentId: data.paymentIntentId };
        setOrderRef(ref);
      }
      setPayState('processing');
      const payRes = await fetch('/api/payments/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: ref.orderId,
          paymentIntentId: ref.paymentIntentId,
          method,
          upiId: method === 'UPI' ? upiId.trim() : undefined,
          simulate: simulateFail ? 'fail' : undefined,
        }),
      });
      const payData = await payRes.json();
      if (payRes.ok && payData.status === 'paid') {
        toast({ tone: 'ok', title: 'PAYMENT CONFIRMED', body: 'Minting your QR tickets…' });
        router.push(`/order/${ref.orderId}`);
        return;
      }
      if (payRes.status === 410) {
        setOrderRef(null);
        throw new Error(payData.error ?? 'Session expired.');
      }
      throw new Error(payData.reason ?? payData.error ?? 'Payment failed.');
    } catch (err) {
      setPayState('failed');
      setPayError(err instanceof Error ? err.message : 'Payment failed.');
    }
  };

  const attendeeQty = Math.min(totalQty, 6);
  const extraCount = Math.max(0, attendeeQty - 1 - extraAttendees.length);

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <p className="text-[10px] uppercase tracking-widest text-muted">
        <Link href="/events" className="hover:text-fg">events</Link> / <Link href={`/event/${event.slug}`} className="hover:text-fg">{event.slug}</Link> / checkout
      </p>
      <h1 className="mt-1 text-2xl font-black text-fg text-glow sm:text-3xl">
        <span className="text-muted">$</span> gatezero checkout
        <span aria-hidden="true" className="ml-2 inline-block h-5 w-2.5 animate-blink bg-fg" />
      </h1>

      {/* stepper */}
      <ol className="mt-4 flex flex-wrap gap-2 text-[10px] font-bold uppercase tracking-widest">
        {([
          [1, 'TICKETS'],
          [2, 'ATTENDEE DETAILS'],
          [3, 'REVIEW & PAY'],
        ] as [number, string][]).map(([n, label]) => (
          <li key={n} className={cn('flex items-center gap-2 border px-2 py-1', step === n ? 'border-fg bg-fg/10 text-fg' : step > n ? 'border-muted text-fg' : 'border-muted text-muted')}>
            <span>{step > n ? '✓' : `0${n}`}</span> {label}
          </li>
        ))}
      </ol>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0">
          {step === 1 && (
            <Window title="SELECT TICKETS" status="STEP 1/3" statusTone="dim">
              {baseTiers.map((t) => {
                const line = cart.find((l) => l.tierId === t.id);
                const locked = Boolean(t.accessCode || t.hiddenLink);
                const unlocked = lockedIds.includes(t.id);
                const soldOut = t.remaining <= 0;
                return (
                  <div key={t.id} className={cn('mb-2 border p-3', line ? 'border-fg bg-fg/5' : 'border-muted')}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-xs font-black uppercase text-fg">
                          {t.name}
                          {locked ? <Lock size={11} className="text-amber" /> : null}
                          {t.addon ? <Badge tone="muted">ADD-ON</Badge> : null}
                        </p>
                        <p className="text-[10px] text-fgdim">
                          {ticketKindLabel(t.kind)} · {t.description ?? 'standard entry'} · {t.remaining} left
                        </p>
                      </div>
                      <p className="text-sm font-black text-fg">{t.price === 0 ? 'FREE' : formatMoney(t.price, t.currency)}</p>
                    </div>

                    {locked && !unlocked ? (
                      <div className="mt-2 flex gap-2">
                        <label htmlFor={`unlock-${t.id}`} className="sr-only">Access code for {t.name}</label>
                        <input
                          id={`unlock-${t.id}`}
                          value={unlockInputs[t.id] ?? ''}
                          onChange={(e) => setUnlockInputs((s) => ({ ...s, [t.id]: e.target.value }))}
                          placeholder={t.accessCode ? '> access code required' : '> private link — continue'}
                          className="input flex-1"
                        />
                        <Button size="sm" variant="amber" onClick={() => tryUnlock(t.id)} disabled={!t.accessCode}>UNLOCK</Button>
                      </div>
                    ) : null}
                    {unlockErrors[t.id] ? <p className="mt-1 text-[11px] font-bold text-red">[ERR] {unlockErrors[t.id]}</p> : null}

                    {(!locked || unlocked) && !soldOut ? (
                      line ? (
                        <div className="mt-2 flex items-center gap-2">
                          <button type="button" aria-label={`Remove ${t.name}`} className="flex h-7 w-7 items-center justify-center border border-muted text-fg hover:bg-fg hover:text-black" onClick={() => setQty(t.id, line.qty - 1)}>
                            <Minus size={12} />
                          </button>
                          <span className="w-8 text-center text-sm font-black text-fg">{line.qty}</span>
                          <button type="button" aria-label={`Add ${t.name}`} className="flex h-7 w-7 items-center justify-center border border-muted text-fg hover:bg-fg hover:text-black" onClick={() => setQty(t.id, line.qty + 1)}>
                            <Plus size={12} />
                          </button>
                          <span className="ml-auto text-[10px] text-muted">max {Math.min(t.maxOrder, t.remaining)}</span>
                        </div>
                      ) : (
                        <Button size="sm" className="mt-2" onClick={() => addTier(t.id)}>+ ADD</Button>
                      )
                    ) : soldOut ? (
                      <p className="mt-2 text-[11px] font-bold text-red">[SOLD OUT]</p>
                    ) : null}
                  </div>
                );
              })}

              {addons.length > 0 ? (
                <div className="mt-4">
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-amber">--add-ons</p>
                  {addons.map((t) => {
                    const line = cart.find((l) => l.tierId === t.id);
                    return (
                      <div key={t.id} className={cn('mb-2 flex items-center justify-between border p-3', line ? 'border-fg bg-fg/5' : 'border-muted')}>
                        <div>
                          <p className="text-xs font-black uppercase text-fg">{t.name}</p>
                          <p className="text-[10px] text-fgdim">{t.description}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-black text-fg">{formatMoney(t.price, t.currency)}</p>
                          {line ? (
                            <div className="flex items-center gap-1">
                              <button type="button" aria-label="Remove add-on" className="flex h-6 w-6 items-center justify-center border border-muted text-fg hover:bg-fg hover:text-black" onClick={() => setQty(t.id, line.qty - 1)}><Minus size={10} /></button>
                              <span className="w-5 text-center text-xs font-black text-fg">{line.qty}</span>
                              <button type="button" aria-label="Add add-on" className="flex h-6 w-6 items-center justify-center border border-muted text-fg hover:bg-fg hover:text-black" onClick={() => setQty(t.id, line.qty + 1)}><Plus size={10} /></button>
                            </div>
                          ) : (
                            <Button size="sm" onClick={() => addTier(t.id)}>+ ADD</Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}

              <div className="mt-4 flex justify-end">
                <Button variant="primary" size="lg" disabled={cart.length === 0} onClick={() => setStep(2)}>
                  CONTINUE → {cart.length ? `${totalQty} TICKET${totalQty > 1 ? 'S' : ''}` : ''}
                </Button>
              </div>
            </Window>
          )}

          {step === 2 && (
            <Window title="ATTENDEE DETAILS" status="STEP 2/3" statusTone="dim">
              <div className="grid gap-4">
                <div className="border border-muted p-3">
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-amber">--lead booker (tickets go here)</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input label="full name" value={lead.name} onChange={(e) => setLead((s) => ({ ...s, name: e.target.value }))} error={errors.leadName} placeholder="Kabir Shah" />
                    <Input label="email" type="email" value={lead.email} onChange={(e) => setLead((s) => ({ ...s, email: e.target.value }))} error={errors.leadEmail} placeholder="you@city.dev" />
                    <Input label="phone (optional)" type="tel" value={lead.phone} onChange={(e) => setLead((s) => ({ ...s, phone: e.target.value }))} error={errors.leadPhone} placeholder="+91 98765 43210" optional />
                  </div>
                </div>

                {totalQty > 1 ? (
                  <div className="border border-muted p-3">
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-amber">
                      --other attendees ({(Math.max(0, totalQty - 1)).toString().padStart(2, '0')} ticket{totalQty > 2 ? 's' : ''})
                    </p>
                    {extraAttendees.map((a, i) => (
                      <div key={i} className="mb-3 grid gap-3 border-b border-dashed border-muted pb-3 sm:grid-cols-3">
                        <Input label={`attendee ${i + 2} name`} value={a.name} onChange={(e) => setExtraAttendees((s) => s.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} error={errors[`extra${i}`]} />
                        <Input label="email (optional)" type="email" value={a.email} onChange={(e) => setExtraAttendees((s) => s.map((x, j) => (j === i ? { ...x, email: e.target.value } : x)))} optional />
                        <Input label="phone (optional)" type="tel" value={a.phone} onChange={(e) => setExtraAttendees((s) => s.map((x, j) => (j === i ? { ...x, phone: e.target.value } : x)))} optional />
                      </div>
                    ))}
                    {extraCount > 0 ? (
                      <Button size="sm" onClick={() => setExtraAttendees((s) => [...s, { name: '', email: '', phone: '' }])}>
                        + ADD ATTENDEE ({extraCount} LEFT)
                      </Button>
                    ) : (
                      <p className="text-[10px] text-muted">remaining tickets will be assigned to the lead booker.</p>
                    )}
                  </div>
                ) : null}

                {questions.length > 0 ? (
                  <div className="border border-muted p-3">
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-amber">--organizer questions</p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {questions.map((q) => (
                        <Field key={q.key} label={q.label} optional={!q.required} error={errors[q.key]}>
                          {q.type === 'SELECT' && q.options ? (
                            <select className="input" value={answers[q.key] ?? ''} onChange={(e) => setAnswers((s) => ({ ...s, [q.key]: e.target.value }))}>
                              <option value="">-- select</option>
                              {q.options.map((o) => (
                                <option key={o} value={o}>{o}</option>
                              ))}
                            </select>
                          ) : q.type === 'TEXTAREA' ? (
                            <textarea className="input min-h-20" value={answers[q.key] ?? ''} onChange={(e) => setAnswers((s) => ({ ...s, [q.key]: e.target.value }))} />
                          ) : (
                            <input className="input" value={answers[q.key] ?? ''} onChange={(e) => setAnswers((s) => ({ ...s, [q.key]: e.target.value }))} />
                          )}
                        </Field>
                      ))}
                    </div>
                  </div>
                ) : null}

                {consents.length > 0 ? (
                  <div className="grid gap-2">
                    {consents.map((c) => (
                      <label key={c.key} className="flex items-start gap-2 border border-muted p-3 text-xs text-fgdim">
                        <input type="checkbox" className="mt-0.5 accent-[#33ff00]" checked={answers[c.key] === 'yes'} onChange={(e) => setAnswers((s) => ({ ...s, [c.key]: e.target.checked ? 'yes' : '' }))} />
                        <span>{c.label}{c.required ? <span className="text-red"> *</span> : null}</span>
                      </label>
                    ))}
                    {errors[consents[0]?.key] ? <p className="text-[11px] font-bold text-red">[ERR] {errors[consents[0].key]}</p> : null}
                  </div>
                ) : null}

                <label className="flex items-start gap-2 text-xs text-fgdim">
                  <input type="checkbox" className="mt-0.5 accent-[#33ff00]" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
                  <span>
                    I accept the event terms and the{' '}
                    <Link href={`/event/${event.slug}`} className="text-fg underline underline-offset-2">refund &amp; cancellation policy</Link>.
                  </span>
                </label>
                {errors.accept ? <p className="text-[11px] font-bold text-red">[ERR] {errors.accept}</p> : null}

                <div className="flex justify-between">
                  <Button size="sm" onClick={() => setStep(1)}>← TICKETS</Button>
                  <Button variant="primary" size="lg" onClick={() => validateStep2() && setStep(3)}>REVIEW & PAY →</Button>
                </div>
              </div>
            </Window>
          )}

          {step === 3 && (
            <Window title="REVIEW & PAY" status="STEP 3/3" statusTone="dim">
              {/* event summary */}
              <div className="mb-4 border border-muted p-3 text-xs">
                <p className="font-black text-fg">{event.title}</p>
                <p className="mt-1 text-fgdim">
                  {formatEventDate(new Date(event.startAt))} · {formatEventTime(new Date(event.startAt))} · {event.venueName}, {event.city}
                </p>
                <p className="mt-1 text-fgdim">
                  {cart.map((l) => {
                    const t = tiers.find((x) => x.id === l.tierId);
                    return t ? <span key={l.tierId} className="mr-3">{l.qty} × {t.name}</span> : null;
                  })}
                  {promoState?.ok ? <Badge tone="amber" className="ml-1">{promo.toUpperCase()} APPLIED</Badge> : null}
                </p>
              </div>

              {/* promo */}
              <div className="mb-4 flex gap-2">
                <label htmlFor="promo" className="sr-only">Promo code</label>
                <input id="promo" value={promo} onChange={(e) => setPromo(e.target.value)} placeholder="> promo / affiliate code" className="input flex-1 uppercase" />
                <Button size="sm" onClick={validatePromo} disabled={!promo.trim()}>APPLY</Button>
              </div>
              {promoState?.message ? (
                <p className={cn('mb-3 text-[11px] font-bold', promoState.ok ? 'text-fg' : 'text-red')}>
                  [{promoState.ok ? 'OK' : 'ERR'}] {promoState.message}
                </p>
              ) : null}

              {/* methods */}
              <div role="radiogroup" aria-label="Payment method" className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {METHODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={method === m.id}
                    onClick={() => setMethod(m.id)}
                    className={cn('border p-2 text-left', method === m.id ? 'border-fg bg-fg/10' : 'border-muted hover:border-fg/60')}
                  >
                    <span className="block text-sm text-fg">{m.glyph} {m.label}</span>
                    <span className="block text-[9px] leading-tight text-fgdim">{m.desc}</span>
                  </button>
                ))}
              </div>

              {method === 'UPI' && (
                <Input label="upi id" value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="yourname@okhdfcbank" hint="Hint: an ID containing “fail” simulates a failed payment." />
              )}
              {method === 'CARD' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input label="card number" inputMode="numeric" value={card.number} onChange={(e) => setCard((s) => ({ ...s, number: e.target.value.replace(/[^\d]/g, '').slice(0, 16) }))} placeholder="4111 1111 1111 1111" />
                  <Input label="expiry (mm/yy)" value={card.expiry} onChange={(e) => setCard((s) => ({ ...s, expiry: e.target.value.replace(/[^\d/]/g, '').slice(0, 5) }))} placeholder="09/28" />
                  <Input label="cvv" type="password" inputMode="numeric" value={card.cvv} onChange={(e) => setCard((s) => ({ ...s, cvv: e.target.value.replace(/[^\d]/g, '').slice(0, 3) }))} placeholder="•••" />
                  <Input label="name on card" value={card.name} onChange={(e) => setCard((s) => ({ ...s, name: e.target.value }))} placeholder="KABIR SHAH" />
                </div>
              )}
              {method === 'WALLET' && (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {WALLETS.map((w) => (
                    <button key={w} type="button" onClick={() => setWallet(w)} className={cn('border p-2 text-xs font-bold uppercase', wallet === w ? 'border-fg bg-fg/10 text-fg' : 'border-muted text-fgdim')}>
                      {w}
                    </button>
                  ))}
                </div>
              )}
              {method === 'NETBANKING' && (
                <select className="input" value={bank} onChange={(e) => setBank(e.target.value)} aria-label="Select bank">
                  {BANKS.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
              )}

              {/* test toggle */}
              <label className="mt-4 flex items-center gap-2 text-xs text-fgdim">
                <input type="checkbox" className="accent-[#ffb000]" checked={simulateFail} onChange={(e) => setSimulateFail(e.target.checked)} />
                <span className="text-amber">[TEST] simulate payment failure (to demo recovery flow)</span>
              </label>

              {/* breakdown */}
              <div className="mt-4 border border-muted p-3 text-sm">
                <div className="flex justify-between text-fgdim"><span>ticket price</span><span>{formatMoney(subtotal, currency)}</span></div>
                {discount > 0 ? <div className="flex justify-between text-fg"><span>discount ({promo.toUpperCase()})</span><span>-{formatMoney(discount, currency)}</span></div> : null}
                <div className="flex justify-between text-fgdim"><span>platform fee ({feePct}%)</span><span>{formatMoney(platformFee, currency)}</span></div>
                <div className="flex justify-between text-fgdim"><span>payment fee ({paymentPct}%)</span><span>{formatMoney(payFee, currency)}</span></div>
                <div className="flex justify-between text-fgdim"><span>gst ({gstPct}% on fees)</span><span>{formatMoney(gst, currency)}</span></div>
                <div className="mt-2 flex justify-between border-t border-muted pt-2 text-base font-black text-fg">
                  <span>FINAL AMOUNT</span>
                  <span className="text-glow">{formatMoney(total, currency)}</span>
                </div>
              </div>

              {payError ? (
                <p role="alert" className="mt-3 border border-red bg-red/10 px-3 py-2 text-xs font-bold text-red">
                  [ERR] {payError} {payState === 'failed' ? '— your tickets were not charged. Try again or choose another method.' : ''}
                </p>
              ) : null}

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={() => setStep(2)} disabled={payState === 'processing'}>← DETAILS</Button>
                <Button variant="primary" size="lg" className="flex-1" onClick={pay} disabled={payState === 'processing' || payState === 'creating' || event.salesPaused}>
                  {payState === 'processing' ? (
                    <>
                      <Loader2 size={14} className="animate-spin" /> PROCESSING {method}…
                    </>
                  ) : payState === 'failed' ? (
                    'RETRY PAYMENT'
                  ) : (
                    <>PAY {formatMoney(total, currency)}</>
                  )}
                </Button>
              </div>
              <p className="mt-3 flex items-center justify-center gap-1 text-[10px] text-muted">
                <ShieldCheck size={11} /> 256-bit encrypted sandbox · card details are never stored
              </p>
            </Window>
          )}
        </div>

        {/* order summary rail */}
        <aside className="space-y-4">
          <Window title="ORDER SUMMARY" statusTone="dim" status="LIVE">
            <div className="grid gap-2 text-xs">
              <p className="flex justify-between"><span className="text-muted">event</span><span className="max-w-[180px] truncate text-right font-bold text-fg">{event.title}</span></p>
              <p className="flex justify-between"><span className="text-muted">when</span><span className="font-bold text-fg">{formatEventDate(new Date(event.startAt))}</span></p>
              <p className="flex justify-between"><span className="text-muted">where</span><span className="max-w-[170px] truncate text-right font-bold text-fg">{event.venueName}</span></p>
              {cart.map((l) => {
                const t = tiers.find((x) => x.id === l.tierId);
                if (!t) return null;
                return (
                  <p key={l.tierId} className="flex justify-between border-t border-dashed border-muted pt-2">
                    <span className="text-muted">{l.qty} × {t.name}</span>
                    <span className="font-bold text-fg">{formatMoney(t.price * l.qty, t.currency)}</span>
                  </p>
                );
              })}
              <div className="flex justify-between border-t border-muted pt-2 text-sm font-black text-fg">
                <span>total</span>
                <span>{formatMoney(total, currency)}</span>
              </div>
            </div>
          </Window>
          <Window title="GOOD TO KNOW" statusTone="dim" status="INFO">
            <ul className="grid gap-2 text-[11px] leading-relaxed text-fgdim">
              <li><span className="text-fg">[✓]</span> instant QR tickets after payment — email + in-app</li>
              <li><span className="text-fg">[✓]</span> tickets held for you for 10 minutes while you pay</li>
              <li><span className="text-fg">[✓]</span> refunds per the organizer's policy if plans change</li>
              <li><span className="text-amber">[!]</span> {event.minAge > 0 ? `${event.minAge}+ event — ID checked at entry` : 'all ages welcome'}</li>
            </ul>
          </Window>
        </aside>
      </div>
    </div>
  );
}
