import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MapPin, CalendarDays, Clock, Building2, ShieldAlert } from 'lucide-react';
import { getPublicEventBySlug, getSimilarEvents, toEventCard } from '@/lib/queries';
import { prisma } from '@/lib/prisma';
import { getFeeConfig } from '@/lib/fees';
import { categoryBySlug, ticketKindLabel, AGE_LABELS } from '@/lib/constants';
import { formatEventDate, formatEventTime, formatMoney, safeJson } from '@/lib/utils';
import { renderPoster, renderBigText, renderAsciiMap } from '@/lib/ascii';
import { Art, BigText } from '@/components/shared/Art';
import { Window } from '@/components/ui/Window';
import { Badge } from '@/components/ui/Badge';
import { EventCard } from '@/components/events/EventCard';
import { TicketPicker, type PickerTier } from '@/components/events/TicketPicker';
import { EventActionsBar } from '@/components/events/EventActionsBar';
import { availabilityInfo } from '@/lib/event-utils';

export const dynamic = 'force-dynamic';

type Lineup = { name: string; role?: string };
type ScheduleRow = { time: string; label: string };
type Faq = { q: string; a: string };

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const event = await getPublicEventBySlug(slug);
  if (!event) return { title: 'Event not found' };
  return {
    title: event.title,
    description: event.summary,
    openGraph: { title: `${event.title} // gatezero`, description: event.summary },
  };
}

export default async function EventDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const event = await getPublicEventBySlug(slug);
  if (!event) notFound();

  const now = new Date();
  const isPast = event.endAt < now;
  const cat = categoryBySlug(event.category);
  const lineup = safeJson<Lineup[]>(event.lineup, []);
  const schedule = safeJson<ScheduleRow[]>(event.schedule, []);
  const faqs = safeJson<Faq[]>(event.faqs, []);
  const fees = await getFeeConfig();

  const cardData = toEventCard(event);
  const availability = availabilityInfo(cardData);

  const tiers: PickerTier[] = event.ticketTypes.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    kind: t.kind,
    price: t.price,
    currency: t.currency,
    remaining: t.remaining,
    quantity: t.quantity,
    minOrder: t.minOrder,
    maxOrder: t.maxOrder,
    salesStart: t.salesStart?.toISOString() ?? null,
    salesEnd: t.salesEnd?.toISOString() ?? null,
    visible: t.visible,
    accessCode: t.accessCode,
    hiddenLink: t.hiddenLink,
    addon: t.addon,
    refundable: t.refundable,
    perUserLimit: t.perUserLimit,
  }));

  const mapLines = renderAsciiMap(
    { lat: event.venueLat, lng: event.venueLng },
    [{ lat: event.venueLat, lng: event.venueLng, label: event.venueName.slice(0, 14), highlighted: true }],
  );

  const heroArt = renderPoster(event.slug, {
    title: event.title,
    category: cat.name.toUpperCase(),
    city: event.city.toUpperCase(),
    minAge: event.minAge,
    priceLabel: cardData.fromPrice != null ? formatMoney(cardData.fromPrice, cardData.currency) : 'FREE',
    meta: formatEventDate(event.startAt, event.endAt).toUpperCase(),
    accent: event.featured ? 'amber' : 'green',
    cols: 52,
    rows: 13,
  });

  const similar = await getSimilarEvents(event);
  const stats = await prisma.order.aggregate({
    where: { eventId: event.id, status: { in: ['PAID', 'REFUNDED', 'PARTIAL_REFUNDED'] } },
    _count: { _all: true },
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      {/* breadcrumb */}
      <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-1.5 text-[10px] uppercase tracking-widest text-muted">
        <Link href="/" className="hover:text-fg">gatezero</Link>
        <span>/</span>
        <Link href="/events" className="hover:text-fg">events</Link>
        <span>/</span>
        <Link href={`/categories/${event.category}`} className="hover:text-fg">{cat.name}</Link>
        <span>/</span>
        <span className="text-fg">{event.title}</span>
      </nav>

      {/* hero */}
      <section className="window overflow-hidden">
        <div className="border-b border-muted bg-black px-3 py-2">
          <Art lines={heroArt} size="text-[10px] sm:text-xs" className="mx-auto w-fit" />
        </div>
        <div className="p-4 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="fg">{cat.glyph} {cat.name.toUpperCase()}</Badge>
            {event.featured ? <Badge tone="amber">★ FEATURED</Badge> : null}
            {availability ? (
              <Badge tone={availability.kind === 'soldout' ? 'red' : availability.kind === 'fast' ? 'amber' : 'fg'}>{availability.label}</Badge>
            ) : null}
            {event.format !== 'PHYSICAL' ? <Badge tone="muted">{event.format}</Badge> : null}
            {event.secretLocation ? <Badge tone="red">SECRET LOCATION</Badge> : null}
            {isPast ? <Badge tone="muted">ENDED</Badge> : null}
          </div>

          <h1 className="mt-3 text-2xl font-black leading-tight text-fg text-glow sm:text-4xl">{event.title}</h1>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-fgdim">{event.summary}</p>

          <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <p className="flex items-center gap-2 text-fgdim"><CalendarDays size={14} className="text-muted" /> {formatEventDate(event.startAt, event.endAt)}</p>
            <p className="flex items-center gap-2 text-fgdim"><Clock size={14} className="text-muted" /> {formatEventTime(event.startAt, event.endAt)} · {event.timezone.replace('Asia/', '')}</p>
            <p className="flex items-center gap-2 text-fgdim">
              <MapPin size={14} className="text-muted" />
              {event.secretLocation ? 'Disclosed after booking' : event.venueName}
              <span className="text-muted">·</span> {event.city}
            </p>
            <p className="flex items-center gap-2 text-fgdim"><Building2 size={14} className="text-muted" /> {AGE_LABELS[event.minAge] ?? `${event.minAge}+`}</p>
          </div>

          <div className="mt-4">
            <EventActionsBar
              event={{
                eventId: event.id,
                eventSlug: event.slug,
                title: event.title,
                startAt: event.startAt.toISOString(),
                endAt: event.endAt.toISOString(),
                venueName: event.secretLocation ? 'Disclosed after booking' : event.venueName,
                city: event.city,
              }}
            />
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_380px]">
        {/* main column */}
        <div className="min-w-0 space-y-6">
          {/* buy box (mobile-first placement) */}
          <Window title="TICKETS" status={event.salesPaused ? 'PAUSED' : isPast ? 'ENDED' : 'LIVE'} statusTone={event.salesPaused ? 'warn' : 'ok'} className="lg:hidden">
            <TicketPicker
              eventSlug={event.slug}
              tiers={tiers}
              salesPaused={event.salesPaused}
              minAge={event.minAge}
              platformFeePct={fees.platformFeePct}
              gstPct={fees.gstPct}
              isPast={isPast}
            />
          </Window>

          <Window title="ABOUT">
            <div className="whitespace-pre-line text-sm leading-relaxed text-fgdim">{event.description}</div>
          </Window>

          {lineup.length > 0 ? (
            <Window title="LINE-UP / SPEAKERS">
              <div className="grid gap-2 sm:grid-cols-2">
                {lineup.map((l, i) => (
                  <div key={i} className="flex items-center justify-between gap-3 border border-muted px-3 py-2">
                    <span className="truncate text-sm font-black text-fg">▸ {l.name}</span>
                    <span className="shrink-0 text-[10px] uppercase tracking-wider text-amber">{l.role}</span>
                  </div>
                ))}
              </div>
            </Window>
          ) : null}

          {schedule.length > 0 ? (
            <Window title="SCHEDULE">
              <div className="grid gap-1.5">
                {schedule.map((s, i) => (
                  <div key={i} className="flex gap-3 border-b border-dashed border-muted pb-1.5 text-sm last:border-0">
                    <span className="w-24 shrink-0 font-black text-amber">{s.time.toUpperCase()}</span>
                    <span className="text-fgdim">{s.label}</span>
                  </div>
                ))}
              </div>
            </Window>
          ) : null}

          <Window title="VENUE & MAP">
            <Art lines={mapLines} size="text-[10px] sm:text-[11px]" className="mx-auto w-fit" />
            <div className="mt-3 grid gap-2 border-t border-dashed border-muted pt-3 text-sm sm:grid-cols-2">
              <p className="text-fgdim"><span className="text-muted">address:</span> {event.secretLocation ? 'Disclosed 6h before doors' : event.venueAddress}</p>
              <p className="text-fgdim"><span className="text-muted">type:</span> {event.venueType === 'INDOOR' ? 'INDOOR' : 'OUTDOOR'}</p>
              <p className="text-fgdim"><span className="text-muted">gates open:</span> {event.doorsAt ? formatEventTime(event.doorsAt) : 'TBA'}</p>
              <p className="text-fgdim"><span className="text-muted">capacity:</span> {event.venue?.capacity ? `${event.venue.capacity.toLocaleString('en-IN')}` : '—'}</p>
            </div>
          </Window>

          {/* policies */}
          <div className="grid gap-3 sm:grid-cols-2">
            {event.dressCode ? <Window title="DRESS CODE" className="text-xs text-fgdim">{event.dressCode}</Window> : null}
            <Window title="ENTRY POLICY" className="text-xs text-fgdim">{event.entryPolicy}</Window>
            <Window title="PHONE / PHOTOGRAPHY" className="text-xs text-fgdim">{event.phonePolicy}</Window>
            {event.safety ? <Window title="SAFETY" className="text-xs text-fgdim">{event.safety}</Window> : null}
          </div>

          <Window title="REFUND & CANCELLATION POLICY" statusTone="warn" status="INFO">
            <p className="text-xs leading-relaxed text-fgdim">{event.refundPolicy}</p>
          </Window>

          {faqs.length > 0 ? (
            <Window title="FAQs">
              <div className="grid gap-3">
                {faqs.map((f, i) => (
                  <details key={i} className="border border-muted">
                    <summary className="cursor-pointer px-3 py-2 text-xs font-bold uppercase text-fg hover:bg-fg/10">
                      [?] {f.q}
                    </summary>
                    <p className="border-t border-muted px-3 py-2 text-xs leading-relaxed text-fgdim">{f.a}</p>
                  </details>
                ))}
              </div>
            </Window>
          ) : null}

          <Window title="TERMS">
            <p className="text-xs leading-relaxed text-fgdim">
              By purchasing you agree to gatezero’s{' '}
              <Link href="/legal/terms" className="text-fg underline underline-offset-2">Terms of Service</Link> and the organizer’s
              event policies above. Tickets are non-transferable where the organizer disables transfers; resale above face value is prohibited.
              {' '}<Link href="/legal/privacy" className="text-fg underline underline-offset-2">Privacy policy</Link>.
            </p>
          </Window>

          {similar.length > 0 ? (
            <section>
              <div className="mb-4 flex items-end justify-between border-b border-muted pb-2">
                <h2 className="text-xl font-black text-fg text-glow">+--- SIMILAR EVENTS ---+</h2>
                <Link href="/events" className="text-xs font-bold uppercase text-fgdim hover:bg-fg hover:text-black">all events →</Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {similar.slice(0, 3).map((e) => (
                  <EventCard key={e.id} event={toEventCard(e)} />
                ))}
              </div>
            </section>
          ) : null}
        </div>

        {/* sidebar */}
        <aside className="space-y-4">
          <Window title="TICKETS" status={event.salesPaused ? 'PAUSED' : isPast ? 'ENDED' : 'LIVE'} statusTone={event.salesPaused ? 'warn' : 'ok'} className="hidden lg:block">
            <TicketPicker
              eventSlug={event.slug}
              tiers={tiers}
              salesPaused={event.salesPaused}
              minAge={event.minAge}
              platformFeePct={fees.platformFeePct}
              gstPct={fees.gstPct}
              isPast={isPast}
            />
          </Window>

          <Window title="ORGANIZER">
            <Link href={`/organizer/${event.organizer.slug}`} className="group flex items-center gap-3">
              <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center border border-fg bg-black text-xl text-fg group-hover:bg-fg group-hover:text-black">
                {event.organizer.logoGlyph}
              </span>
              <span>
                <span className="block text-sm font-black uppercase text-fg group-hover:text-glow">{event.organizer.name}</span>
                <span className="block text-[10px] text-fgdim">
                  {event.organizer.status === 'VERIFIED' ? <span className="text-fg">[✓ VERIFIED]</span> : '[UNVERIFIED]'} · {event.organizer.followers.toLocaleString('en-IN')} followers
                </span>
              </span>
            </Link>
            <div className="mt-3 flex gap-2">
              <Link href={`/organizer/${event.organizer.slug}`} className="btn btn-sm flex-1 text-center">VIEW PROFILE</Link>
              <Link href={`/organizer/${event.organizer.slug}`} className="btn btn-sm flex-1 text-center">FOLLOW</Link>
            </div>
          </Window>

          <Window title="EVENT SIGNAL" statusTone="dim" status="DATA">
            <div className="grid gap-2 text-xs">
              <p className="flex justify-between"><span className="text-muted">page views</span><span className="font-bold text-fg">{event.views.toLocaleString('en-IN')}</span></p>
              <p className="flex justify-between"><span className="text-muted">checkouts started</span><span className="font-bold text-fg">{event.checkoutStarts.toLocaleString('en-IN')}</span></p>
              <p className="flex justify-between"><span className="text-muted">orders placed</span><span className="font-bold text-fg">{stats._count._all.toLocaleString('en-IN')}</span></p>
              <p className="flex justify-between"><span className="text-muted">conversion</span><span className="font-bold text-amber">
                {event.checkoutStarts > 0 ? `${((event.checkoutCompletes / event.checkoutStarts) * 100).toFixed(1)}%` : '—'}
              </span></p>
            </div>
          </Window>

          <Window title="TICKET TYPES INCLUDED" statusTone="dim" status="INFO">
            <ul className="grid gap-1 text-xs text-fgdim">
              {event.ticketTypes.filter((t) => !t.addon).map((t) => (
                <li key={t.id} className="flex justify-between border-b border-dashed border-muted pb-1 last:border-0">
                  <span>{t.name} <span className="text-muted">· {ticketKindLabel(t.kind)}</span></span>
                  <span className="font-bold text-fg">{t.price === 0 ? 'FREE' : formatMoney(t.price, t.currency)}</span>
                </li>
              ))}
            </ul>
          </Window>

          <div className="flex items-start gap-2 border border-dashed border-muted p-3 text-[11px] text-fgdim">
            <ShieldAlert size={14} className="mt-0.5 shrink-0 text-amber" />
            <p>
              Something off about this listing? Use the <span className="font-bold text-red">[REPORT]</span> button above — human
              moderators review every flag. <Link href="/support" className="text-fg underline underline-offset-2">Contact support</Link> for anything else.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
