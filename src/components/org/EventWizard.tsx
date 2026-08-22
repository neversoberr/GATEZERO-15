'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Window } from '@/components/ui/Window';
import { Button } from '@/components/ui/Button';
import { Input, Field, Textarea } from '@/components/ui/Field';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toaster';
import { CATEGORIES, CITIES, TICKET_KINDS, cityBySlug } from '@/lib/constants';
import { formatMoney, cn } from '@/lib/utils';
import { renderPoster } from '@/lib/ascii';
import { Art } from '@/components/shared/Art';

// ============================================================
// Event creation wizard — 8 steps: basic info, date & location,
// creative, tickets, event info, attendee info, promotion,
// preview & publish.
// ============================================================

const STEPS = ['BASIC INFO', 'DATE & LOCATION', 'CREATIVE', 'TICKETS', 'EVENT INFO', 'ATTENDEE INFO', 'PROMOTION', 'PREVIEW & PUBLISH'];

type TierDraft = {
  name: string;
  kind: string;
  price: number;
  quantity: number;
  description: string;
  minOrder: number;
  maxOrder: number;
  accessCode: string;
  hiddenLink: boolean;
  visible: boolean;
  refundable: boolean;
  salesStart: string;
  salesEnd: string;
};

type FieldDraft = { key: string; label: string; type: string; required: boolean; options?: string[] };

export function EventWizard() {
  const router = useRouter();
  const { toast } = useToast();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // step 1
  const [basic, setBasic] = useState({
    title: '',
    category: 'music',
    subcategory: '',
    tags: '',
    summary: '',
    description: '',
    language: 'en',
  });
  // step 2
  const [when, setWhen] = useState({
    startDate: '',
    startTime: '19:00',
    endDate: '',
    endTime: '23:00',
    doorsTime: '',
    format: 'PHYSICAL',
    venueType: 'INDOOR',
    city: 'mumbai',
    venueName: '',
    venueAddress: '',
    secretLocation: false,
  });
  // step 3
  const [creative, setCreative] = useState({ posterPreview: true, videoUrl: '', accent: 'green' });
  // step 4
  const [tiers, setTiers] = useState<TierDraft[]>([{ name: 'General Admission', kind: 'GENERAL', price: 499, quantity: 100, description: '', minOrder: 1, maxOrder: 10, accessCode: '', hiddenLink: false, visible: true, refundable: true, salesStart: '', salesEnd: '' }]);
  // step 5
  const [info, setInfo] = useState({
    minAge: '18',
    dressCode: '',
    entryPolicy: 'Carry a valid government photo ID matching the name on your ticket.',
    phonePolicy: 'Personal photography allowed; no professional cameras.',
    refundPolicy: 'Refundable up to 72 hours before the event, minus fees. Full refund if the event is cancelled.',
    safety: '',
    lineup: '',
    schedule: '',
    faqs: '',
    accessibility: '',
    parking: '',
    food: '',
  });
  // step 6
  const [fields, setFields] = useState<FieldDraft[]>([]);
  const [consent, setConsent] = useState('I agree to receive event updates from the organizer.');
  const [marketingOptIn, setMarketingOptIn] = useState(true);
  // step 7
  const [promo, setPromo] = useState({ promoCode: '', promoValue: '10', featured: false, utm: '' });

  const setBasicK = (k: keyof typeof basic, v: string) => setBasic((s) => ({ ...s, [k]: v }));
  const setWhenK = (k: keyof typeof when, v: string | boolean) => setWhen((s) => ({ ...s, [k]: v }));
  const setInfoK = (k: keyof typeof info, v: string) => setInfo((s) => ({ ...s, [k]: v }));

  const previewPoster = useMemo(() => {
    if (!basic.title) return null;
    return renderPoster(`preview-${basic.title}`, {
      title: basic.title,
      category: CATEGORIES.find((c) => c.slug === basic.category)?.name.toUpperCase(),
      city: when.city.toUpperCase(),
      minAge: Number(info.minAge) || 0,
      priceLabel: tiers[0] ? formatMoney(Math.round(tiers[0].price * 100)) : 'TBA',
      accent: creative.accent === 'amber' ? 'amber' : 'green',
    });
  }, [basic.title, basic.category, when.city, info.minAge, tiers, creative.accent]);

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (step === 0) {
      if (basic.title.length < 5) e.title = 'Give your event a real title (min 5 chars).';
      if (basic.summary.length < 20) e.summary = 'Short summary — at least 20 characters.';
      if (basic.description.length < 40) e.description = 'Full description — at least 40 characters.';
    }
    if (step === 1) {
      if (!when.startDate) e.startDate = 'Start date required.';
      if (!when.endDate) e.endDate = 'End date required.';
      if (!when.venueName.trim()) e.venueName = 'Venue name required.';
      if (when.format !== 'ONLINE' && !when.venueAddress.trim()) e.venueAddress = 'Venue address required.';
      const start = new Date(`${when.startDate}T${when.startTime}`);
      const end = new Date(`${when.endDate}T${when.endTime}`);
      if (isNaN(start.getTime()) || isNaN(end.getTime()) || start >= end) e.endDate = 'End must be after start.';
      if (!when.secretLocation && start < new Date()) e.startDate = 'Start date must be in the future.';
    }
    if (step === 3) {
      if (tiers.length === 0) e.tiers = 'Add at least one ticket type.';
      for (const t of tiers) {
        if (!t.name.trim()) e.tiers = 'Every tier needs a name.';
        if (t.price < 0 || t.quantity < 1) e.tiers = 'Price ≥ 0 and quantity ≥ 1.';
      }
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async (publish: boolean) => {
    if (!validate()) return;
    setBusy(true);
    try {
      const startAt = new Date(`${when.startDate}T${when.startTime}+05:30`).toISOString();
      const endAt = new Date(`${when.endDate}T${when.endTime}+05:30`).toISOString();
      const city = cityBySlug(when.city);
      const payload = {
        publish,
        title: basic.title,
        category: basic.category,
        subcategory: basic.subcategory,
        tags: basic.tags.split(',').map((t) => t.trim()).filter(Boolean),
        summary: basic.summary,
        description: basic.description,
        language: basic.language,
        city: when.city,
        venueName: when.secretLocation ? 'Disclosed after booking' : when.venueName,
        venueAddress: when.secretLocation ? 'Disclosed before doors' : when.venueAddress,
        venueLat: city.lat,
        venueLng: city.lng,
        format: when.format,
        venueType: when.venueType,
        secretLocation: when.secretLocation,
        startAt,
        endAt,
        doorsAt: when.doorsTime ? new Date(`${when.startDate}T${when.doorsTime}+05:30`).toISOString() : null,
        minAge: Number(info.minAge) || 0,
        dressCode: info.dressCode,
        entryPolicy: info.entryPolicy,
        phonePolicy: info.phonePolicy,
        refundPolicy: info.refundPolicy,
        safety: info.safety,
        lineup: info.lineup.split('\n').filter(Boolean).map((l) => ({ name: l.split('—')[0]?.trim() ?? l.trim(), role: l.split('—')[1]?.trim() ?? '' })),
        schedule: info.schedule.split('\n').filter(Boolean).map((l) => ({ time: l.split('—')[0]?.trim() ?? '', label: l.split('—')[1]?.trim() ?? l.trim() })),
        faqs: info.faqs.split('\n').filter(Boolean).map((l) => ({ q: l.split('|')[0]?.trim() ?? l, a: l.split('|')[1]?.trim() ?? '' })),
        customFields: fields,
        consentFields: consent.trim() ? [{ key: 'event_consent', label: consent.trim(), required: false }] : [],
        tiers: tiers.map((t) => ({
          name: t.name,
          kind: t.kind,
          price: t.price,
          quantity: t.quantity,
          description: t.description,
          minOrder: t.minOrder,
          maxOrder: t.maxOrder,
          accessCode: t.accessCode || undefined,
          hiddenLink: t.hiddenLink,
          visible: t.visible,
          refundable: t.refundable,
          salesStart: t.salesStart ? new Date(`${t.salesStart}T00:00+05:30`).toISOString() : null,
          salesEnd: t.salesEnd ? new Date(`${t.salesEnd}T23:59+05:30`).toISOString() : null,
        })),
      };
      const res = await fetch('/api/org/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Save failed.');
      toast({
        tone: 'ok',
        title: publish ? 'SUBMITTED FOR APPROVAL' : 'DRAFT SAVED',
        body: publish ? 'Admins review events within 48h; you will be notified.' : 'Your draft is saved in the events list.',
      });
      router.push('/org?tab=events');
    } catch (err) {
      toast({ tone: 'err', title: 'SAVE FAILED', body: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  const stepHeader = (title: string, hint: string) => (
    <>
      <p className="text-xs font-black uppercase text-fg">{title}</p>
      <p className="mb-3 mt-0.5 text-[10px] text-fgdim">{hint}</p>
    </>
  );

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-black text-fg text-glow sm:text-3xl">
        <span className="text-muted">$</span> gatezero create --event
        <span aria-hidden="true" className="ml-2 inline-block h-5 w-2.5 animate-blink bg-fg" />
      </h1>

      <ol className="no-scrollbar mt-4 flex gap-1 overflow-x-auto">
        {STEPS.map((s, i) => (
          <li key={s} className={cn('shrink-0 border px-2 py-1 text-[9px] font-bold uppercase tracking-wider', i === step ? 'border-fg bg-fg/10 text-fg' : i < step ? 'border-muted text-fg' : 'border-muted text-muted')}>
            {i < step ? '✓' : i + 1} {s}
          </li>
        ))}
      </ol>

      <Window title={`STEP ${step + 1}/8 — ${STEPS[step]}`} statusTone="dim" status="BUILDER" className="mt-4">
        <div className="grid gap-4">
          {step === 0 && (
            <>
              {stepHeader('BASIC INFORMATION', 'what is this event called, and what is it?')}
              <Input label="event title" value={basic.title} onChange={(e) => setBasicK('title', e.target.value)} error={errors.title} placeholder="SUBZERO // Warehouse Techno" />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="category">
                  <select className="input" value={basic.category} onChange={(e) => setBasicK('category', e.target.value)}>
                    {CATEGORIES.map((c) => (
                      <option key={c.slug} value={c.slug}>{c.glyph} {c.name}</option>
                    ))}
                  </select>
                </Field>
                <Input label="subcategory (optional)" value={basic.subcategory} onChange={(e) => setBasicK('subcategory', e.target.value)} placeholder="techno, stand-up, 10K run…" optional />
              </div>
              <Input label="tags (comma separated)" value={basic.tags} onChange={(e) => setBasicK('tags', e.target.value)} placeholder="techno, warehouse, mumbai" optional />
              <Textarea label="short summary (shown on cards)" value={basic.summary} onChange={(e) => setBasicK('summary', e.target.value)} error={errors.summary} placeholder="One or two punchy sentences." />
              <Textarea label="full description" value={basic.description} onChange={(e) => setBasicK('description', e.target.value)} error={errors.description} placeholder="Line-up, vibe, logistics — everything fans should know." className="min-h-32" />
              <Field label="language">
                <select className="input w-auto" value={basic.language} onChange={(e) => setBasicK('language', e.target.value)}>
                  <option value="en">English</option>
                  <option value="hi">हिन्दी (Hindi)</option>
                  <option value="mixed">English + regional</option>
                </select>
              </Field>
            </>
          )}

          {step === 1 && (
            <>
              {stepHeader('DATE & LOCATION', 'when, where, and how people attend')}
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="start date" type="date" value={when.startDate} onChange={(e) => setWhenK('startDate', e.target.value)} error={errors.startDate} />
                <Input label="start time" type="time" value={when.startTime} onChange={(e) => setWhenK('startTime', e.target.value)} />
                <Input label="end date" type="date" value={when.endDate} onChange={(e) => setWhenK('endDate', e.target.value)} error={errors.endDate} />
                <Input label="end time" type="time" value={when.endTime} onChange={(e) => setWhenK('endTime', e.target.value)} />
                <Input label="doors open (optional)" type="time" value={when.doorsTime} onChange={(e) => setWhenK('doorsTime', e.target.value)} optional />
                <Field label="format">
                  <select className="input" value={when.format} onChange={(e) => setWhenK('format', e.target.value)}>
                    <option value="PHYSICAL">physical</option>
                    <option value="ONLINE">online</option>
                    <option value="HYBRID">hybrid</option>
                  </select>
                </Field>
              </div>
              {when.format !== 'ONLINE' ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="city">
                      <select className="input" value={when.city} onChange={(e) => setWhenK('city', e.target.value)}>
                        {CITIES.map((c) => (
                          <option key={c.slug} value={c.slug}>{c.name}</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="indoor / outdoor">
                      <select className="input" value={when.venueType} onChange={(e) => setWhenK('venueType', e.target.value)}>
                        <option value="INDOOR">indoor</option>
                        <option value="OUTDOOR">outdoor</option>
                      </select>
                    </Field>
                  </div>
                  <Input label="venue name" value={when.venueName} onChange={(e) => setWhenK('venueName', e.target.value)} error={errors.venueName} placeholder="The Underground Vault" />
                  <Input label="venue address" value={when.venueAddress} onChange={(e) => setWhenK('venueAddress', e.target.value)} error={errors.venueAddress} placeholder="Unit 7, Kamala Mills, Lower Parel" />
                  <label className="flex items-center gap-2 border border-amber/50 bg-amber/5 p-3 text-xs text-fgdim">
                    <input type="checkbox" className="accent-[#ffb000]" checked={when.secretLocation} onChange={(e) => setWhenK('secretLocation', e.target.checked)} />
                    <span><span className="font-bold text-amber">[SECRET LOCATION]</span> address is revealed only to confirmed ticket holders</span>
                  </label>
                </>
              ) : (
                <p className="border border-dashed border-muted p-3 text-[11px] text-fgdim">[ONLINE] share the stream link with attendees after booking (via attendee messaging).</p>
              )}
            </>
          )}

          {step === 2 && (
            <>
              {stepHeader('CREATIVE ASSETS', 'the ASCII poster is generated from your title — live preview')}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  {previewPoster ? (
                    <div className="border border-muted bg-black p-2">
                      <Art lines={previewPoster} size="text-[9px]" />
                    </div>
                  ) : (
                    <div className="flex h-40 items-center justify-center border border-dashed border-muted text-xs text-fgdim">// set a title in step 1 for the preview</div>
                  )}
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" onClick={() => setCreative((c) => ({ ...c, accent: 'green' }))} className={creative.accent === 'green' ? 'btn-primary' : ''}>GREEN</Button>
                    <Button size="sm" variant="amber" onClick={() => setCreative((c) => ({ ...c, accent: 'amber' }))} className={creative.accent === 'amber' ? 'btn-primary' : ''}>AMBER</Button>
                  </div>
                </div>
                <div className="grid gap-3">
                  <Input label="promo video url (optional)" value={creative.videoUrl} onChange={(e) => setCreative((c) => ({ ...c, videoUrl: e.target.value }))} placeholder="https://youtube.com/watch?v=…" optional />
                  <div className="border border-dashed border-muted p-3 text-[11px] leading-relaxed text-fgdim">
                    <span className="text-amber">[UPLOADS]</span> in production this step accepts cover images, galleries and
                    artist photos (recommended: 1200×630 cover, 16:9 video) — files go to your cloud storage bucket.
                    gatezero’s default identity is the generated ASCII poster, so no assets are required.
                  </div>
                </div>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              {stepHeader('TICKETS', 'tiers, pricing, limits and access rules')}
              <p className="text-[11px] font-bold text-red">{errors.tiers}</p>
              {tiers.map((t, i) => (
                <div key={i} className="border border-muted p-3">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-black uppercase text-fg">tier {i + 1}</p>
                    {tiers.length > 1 ? (
                      <button type="button" className="text-[10px] font-bold text-red hover:bg-red hover:text-black" onClick={() => setTiers((ts) => ts.filter((_, j) => j !== i))}>
                        [REMOVE]
                      </button>
                    ) : null}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Input label="name" value={t.name} onChange={(e) => setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Early Bird" />
                    <Field label="type">
                      <select className="input" value={t.kind} onChange={(e) => setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, kind: e.target.value } : x)))}>
                        {TICKET_KINDS.map((k) => (
                          <option key={k.kind} value={k.kind}>{k.glyph} {k.label}</option>
                        ))}
                      </select>
                    </Field>
                    <Input label="price (₹)" type="number" min={0} value={t.price} onChange={(e) => setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, price: Number(e.target.value) } : x)))} />
                    <Input label="quantity" type="number" min={1} value={t.quantity} onChange={(e) => setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, quantity: Number(e.target.value) } : x)))} />
                    <div className="grid grid-cols-2 gap-2">
                      <Input label="min order" type="number" min={1} value={t.minOrder} onChange={(e) => setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, minOrder: Number(e.target.value) } : x)))} />
                      <Input label="max order" type="number" min={1} value={t.maxOrder} onChange={(e) => setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, maxOrder: Number(e.target.value) } : x)))} />
                    </div>
                    <Input label="description (optional)" value={t.description} onChange={(e) => setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} optional />
                    <div className="grid grid-cols-2 gap-2">
                      <Input label="sales start (optional)" type="date" value={t.salesStart} onChange={(e) => setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, salesStart: e.target.value } : x)))} optional />
                      <Input label="sales end (optional)" type="date" value={t.salesEnd} onChange={(e) => setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, salesEnd: e.target.value } : x)))} optional />
                    </div>
                    <Input label="access code (locks the tier)" value={t.accessCode} onChange={(e) => setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, accessCode: e.target.value.toUpperCase() } : x)))} placeholder="VAULT22" optional />
                  </div>
                  <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-fgdim">
                    <label className="flex items-center gap-1"><input type="checkbox" className="accent-[#33ff00]" checked={t.visible} onChange={(e) => setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, visible: e.target.checked } : x)))} /> visible</label>
                    <label className="flex items-center gap-1"><input type="checkbox" className="accent-[#33ff00]" checked={t.hiddenLink} onChange={(e) => setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, hiddenLink: e.target.checked } : x)))} /> hidden link</label>
                    <label className="flex items-center gap-1"><input type="checkbox" className="accent-[#33ff00]" checked={t.refundable} onChange={(e) => setTiers((ts) => ts.map((x, j) => (j === i ? { ...x, refundable: e.target.checked } : x)))} /> refundable</label>
                  </div>
                </div>
              ))}
              <Button size="sm" onClick={() => setTiers((ts) => [...ts, { name: '', kind: 'GENERAL', price: 0, quantity: 50, description: '', minOrder: 1, maxOrder: 10, accessCode: '', hiddenLink: false, visible: true, refundable: true, salesStart: '', salesEnd: '' }])}>
                + ADD TIER
              </Button>
              <p className="text-[10px] text-muted">tip: 3 phases (early bird → phase 1 → phase 2) converts better than one price.</p>
            </>
          )}

          {step === 4 && (
            <>
              {stepHeader('EVENT INFORMATION', 'everything attendees need to know')}
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="age limit">
                  <select className="input" value={info.minAge} onChange={(e) => setInfoK('minAge', e.target.value)}>
                    <option value="0">all ages</option>
                    <option value="16">16+</option>
                    <option value="18">18+</option>
                    <option value="21">21+</option>
                    <option value="25">25+</option>
                  </select>
                </Field>
                <Input label="dress code (optional)" value={info.dressCode} onChange={(e) => setInfoK('dressCode', e.target.value)} optional placeholder="All black encouraged" />
              </div>
              <Textarea label="entry policy" value={info.entryPolicy} onChange={(e) => setInfoK('entryPolicy', e.target.value)} />
              <Textarea label="phone / photography policy" value={info.phonePolicy} onChange={(e) => setInfoK('phonePolicy', e.target.value)} />
              <Textarea label="refund & cancellation policy" value={info.refundPolicy} onChange={(e) => setInfoK('refundPolicy', e.target.value)} />
              <Textarea label="safety & accessibility (optional)" value={info.safety} onChange={(e) => setInfoK('safety', e.target.value)} optional placeholder="Security, medical, accessibility notes…" />
              <Textarea label="line-up (one per line: name — role)" value={info.lineup} onChange={(e) => setInfoK('lineup', e.target.value)} placeholder={'MARROW (DE) — Headliner\nSINEW — Live set'} optional />
              <Textarea label="schedule (one per line: time — label)" value={info.schedule} onChange={(e) => setInfoK('schedule', e.target.value)} placeholder={'20:30 — Doors\n21:30 — DJ VIRA'} optional />
              <Textarea label="faqs (one per line: question | answer)" value={info.faqs} onChange={(e) => setInfoK('faqs', e.target.value)} placeholder={'Is parking available? | Limited parking near the venue.'} optional />
            </>
          )}

          {step === 5 && (
            <>
              {stepHeader('ATTENDEE INFORMATION', 'what you ask at checkout')}
              <p className="text-[11px] text-fgdim">standard fields (name, email, phone) are always collected.</p>
              {fields.map((f, i) => (
                <div key={i} className="grid gap-2 border border-muted p-3 sm:grid-cols-[1fr_120px_auto_auto]">
                  <Input label="question" value={f.label} onChange={(e) => setFields((fs) => fs.map((x, j) => (j === i ? { ...x, label: e.target.value, key: `q_${i}_${x.label.replace(/\W/g, '').toLowerCase()}` } : x)))} />
                  <Field label="type">
                    <select className="input" value={f.type} onChange={(e) => setFields((fs) => fs.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)))}>
                      <option value="TEXT">text</option>
                      <option value="SELECT">select</option>
                      <option value="TEXTAREA">long text</option>
                    </select>
                  </Field>
                  <label className="flex items-end gap-1 pb-2 text-[11px] text-fgdim"><input type="checkbox" className="accent-[#33ff00]" checked={f.required} onChange={(e) => setFields((fs) => fs.map((x, j) => (j === i ? { ...x, required: e.target.checked } : x)))} /> required</label>
                  <button type="button" className="pb-2 text-[10px] font-bold text-red hover:bg-red hover:text-black" onClick={() => setFields((fs) => fs.filter((_, j) => j !== i))}>[REMOVE]</button>
                </div>
              ))}
              <Button size="sm" onClick={() => setFields((fs) => [...fs, { key: `q_${fs.length}`, label: '', type: 'TEXT', required: false }])}>+ ADD QUESTION</Button>
              <Input label="consent checkbox text" value={consent} onChange={(e) => setConsent(e.target.value)} placeholder="I agree to receive event updates…" />
              <label className="flex items-center gap-2 text-xs text-fgdim">
                <input type="checkbox" className="accent-[#33ff00]" checked={marketingOptIn} onChange={(e) => setMarketingOptIn(e.target.checked)} />
                allow marketing opt-in for future events by this organizer
              </label>
            </>
          )}

          {step === 6 && (
            <>
              {stepHeader('PROMOTION', 'discounts, tracking and placements')}
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="launch promo code (optional)" value={promo.promoCode} onChange={(e) => setPromo((p) => ({ ...p, promoCode: e.target.value.toUpperCase() }))} placeholder="EARLYBIRD20" optional />
                <Input label="discount %" type="number" value={promo.promoValue} onChange={(e) => setPromo((p) => ({ ...p, promoValue: e.target.value }))} />
              </div>
              <Input label="utm campaign (optional)" value={promo.utm} onChange={(e) => setPromo((p) => ({ ...p, utm: e.target.value }))} optional placeholder="ig-launch-week" />
              <div className="border border-dashed border-muted p-3 text-[11px] leading-relaxed text-fgdim">
                <span className="text-amber">[PLACEMENTS]</span> featured homepage, city and category placements, sponsored search
                and banners are purchasable after publishing — see the promotions tab. Affiliate and influencer tracking links
                are generated automatically when a promoter applies. Meta Pixel / GA4 / Conversion API wiring lives in env vars
                (see README).
              </div>
              <label className="flex items-center gap-2 border border-amber/50 bg-amber/5 p-3 text-xs text-fgdim">
                <input type="checkbox" className="accent-[#ffb000]" checked={promo.featured} onChange={(e) => setPromo((p) => ({ ...p, featured: e.target.checked }))} />
                <span className="text-amber">[FEATURED] request homepage placement (subject to admin approval)</span>
              </label>
            </>
          )}

          {step === 7 && (
            <>
              {stepHeader('PREVIEW & PUBLISH', 'validation checklist before the event goes live')}
              <div className="grid gap-4 lg:grid-cols-2">
                <div>
                  <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-muted">--mobile preview</p>
                  <div className="mx-auto w-64 border border-muted bg-black p-2">
                    {previewPoster ? <Art lines={previewPoster} size="text-[8px]" /> : null}
                    <p className="mt-2 truncate text-xs font-black uppercase text-fg">{basic.title || '[untitled]'}</p>
                    <p className="text-[9px] text-fgdim">{when.startDate || 'date'} · {when.venueName || 'venue'} · {when.city}</p>
                    <p className="mt-1 text-[10px] font-bold text-fg">{tiers[0] ? `FROM ${formatMoney(Math.round(tiers[0].price * 100))}` : 'TBA'}</p>
                  </div>
                </div>
                <div className="grid gap-1.5 text-xs">
                  {([
                    ['title', basic.title.length >= 5, basic.title || '—'],
                    ['summary', basic.summary.length >= 20, basic.summary || '—'],
                    ['date & venue', Boolean(when.startDate && when.venueName), when.startDate ? `${when.startDate} @ ${when.venueName}` : '—'],
                    ['ticket tiers', tiers.length > 0 && tiers.every((t) => t.name.trim()), `${tiers.length} tier(s)`],
                    ['refund policy', Boolean(info.refundPolicy.trim()), 'set'],
                    ['age limit', true, `${info.minAge}+`],
                  ] as const).map(([label, ok, value]) => (
                    <div key={label} className="flex items-center justify-between gap-2 border-b border-dashed border-muted pb-1">
                      <span className="text-muted uppercase">{label}</span>
                      <span className={ok ? 'font-bold text-fg' : 'font-bold text-red'}>{ok ? `[OK] ${value}` : '[MISSING]'}</span>
                    </div>
                  ))}
                  {promo.promoCode ? (
                    <div className="flex items-center justify-between gap-2 border-b border-dashed border-muted pb-1">
                      <span className="text-muted uppercase">promo code</span>
                      <span className="font-bold text-amber">[OK] {promo.promoCode} ({promo.promoValue}%)</span>
                    </div>
                  ) : null}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap justify-between gap-2 border-t border-muted pt-4">
                <Button size="sm" onClick={() => save(false)} disabled={busy}>{busy ? 'SAVING…' : 'SAVE AS DRAFT'}</Button>
                <Button variant="primary" size="lg" onClick={() => save(true)} disabled={busy}>
                  {busy ? 'SUBMITTING…' : 'SUBMIT FOR APPROVAL'}
                </Button>
              </div>
            </>
          )}

          {step < STEPS.length - 1 ? (
            <div className="flex justify-between border-t border-muted pt-4">
              <Button size="sm" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>← BACK</Button>
              <Button variant="primary" onClick={() => validate() && setStep((s) => s + 1)}>CONTINUE →</Button>
            </div>
          ) : null}
        </div>
      </Window>
    </div>
  );
}
