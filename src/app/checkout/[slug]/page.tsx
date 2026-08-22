import { notFound } from 'next/navigation';
import { getPublicEventBySlug } from '@/lib/queries';
import { getFeeConfig } from '@/lib/fees';
import { safeJson } from '@/lib/utils';
import { CheckoutFlow, type CheckoutTier, type CheckoutEvent } from '@/components/checkout/CheckoutFlow';

export const dynamic = 'force-dynamic';

type Question = { key: string; label: string; type: string; required: boolean; options?: string[] };
type Consent = { key: string; label: string; required: boolean };

export default async function CheckoutPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await getPublicEventBySlug(slug);
  if (!event || event.status !== 'APPROVED' || !event.published) notFound();
  if (new Date(event.endAt) < new Date()) notFound();

  const fees = await getFeeConfig();
  const questions = safeJson<Question[]>(event.customFields, []);
  const consents = safeJson<Consent[]>(event.consentFields, []);

  const tiers: CheckoutTier[] = event.ticketTypes
    .filter((t) => {
      const start = t.salesStart ? new Date(t.salesStart) : new Date(0);
      const end = t.salesEnd ? new Date(t.salesEnd) : event.endAt;
      return new Date() >= start && new Date() <= end;
    })
    .map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      kind: t.kind,
      price: t.price,
      currency: t.currency,
      remaining: t.remaining,
      minOrder: t.minOrder,
      maxOrder: t.maxOrder,
      addon: t.addon,
      accessCode: t.accessCode,
      hiddenLink: t.hiddenLink,
      perUserLimit: t.perUserLimit,
    }));

  const checkoutEvent: CheckoutEvent = {
    id: event.id,
    slug: event.slug,
    title: event.title,
    startAt: event.startAt.toISOString(),
    venueName: event.secretLocation ? 'Disclosed after booking' : event.venueName,
    city: event.city,
    minAge: event.minAge,
    salesPaused: event.salesPaused,
  };

  return (
    <CheckoutFlow
      event={checkoutEvent}
      tiers={tiers}
      questions={questions}
      consents={consents}
      feePct={fees.platformFeePct}
      paymentPct={fees.paymentFeePct}
      gstPct={fees.gstPct}
    />
  );
}
