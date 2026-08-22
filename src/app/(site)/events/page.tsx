import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { buildOrderBy, buildWhere, parseFilters } from '@/lib/event-filters';
import { publicEventInclude } from '@/lib/queries';
import { EventsExplorer, type ExplorerEvent } from '@/components/events/EventsExplorer';
import { categoryBySlug, cityBySlug } from '@/lib/constants';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const sp = new URLSearchParams();
  const raw = await searchParams;
  for (const [k, v] of Object.entries(raw)) if (typeof v === 'string') sp.set(k, v);
  const f = parseFilters(sp);
  const parts = [
    f.city ? `${cityBySlug(f.city).name} events` : 'events',
    f.category ? categoryBySlug(f.category).name : null,
    f.q ? `"${f.q}"` : null,
  ].filter(Boolean);
  return { title: `${parts.join(' — ')}`, description: 'Browse and filter live events — by city, category, date, price and more.' };
}

export default async function EventsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = new URLSearchParams();
  const raw = await searchParams;
  for (const [k, v] of Object.entries(raw)) if (typeof v === 'string') sp.set(k, v);
  const filters = parseFilters(sp);

  const where = buildWhere(filters);
  const [totalCount, rows] = await Promise.all([
    prisma.event.count({ where }),
    prisma.event.findMany({ where, include: publicEventInclude, orderBy: buildOrderBy(filters), take: 60 }),
  ]);

  let events: ExplorerEvent[] = rows.map((e) => {
    const visibleTiers = e.ticketTypes.filter((t) => t.visible && !t.addon && new Date(t.salesEnd ?? e.endAt) >= new Date());
    const prices = visibleTiers.map((t) => t.price);
    const remaining = visibleTiers.reduce((s, t) => s + Math.max(0, t.remaining), 0);
    const capacity = visibleTiers.reduce((s, t) => s + t.quantity, 0);
    return {
      id: e.id,
      slug: e.slug,
      title: e.title,
      category: e.category,
      city: e.city,
      startAt: e.startAt.toISOString(),
      endAt: e.endAt.toISOString(),
      venueName: e.venueName,
      minAge: e.minAge,
      views: e.views,
      featured: e.featured,
      fromPrice: prices.length ? Math.min(...prices) : null,
      currency: visibleTiers[0]?.currency ?? 'INR',
      totalRemaining: remaining,
      totalCapacity: capacity,
      freeOnly: prices.length > 0 && prices.every((p) => p === 0),
      status: e.status,
      organizer: { slug: e.organizer.slug, name: e.organizer.name, status: e.organizer.status },
      venueLat: e.venueLat,
      venueLng: e.venueLng,
      venueType: e.venueType,
      format: e.format,
      venueAddress: e.venueAddress,
    };
  });

  // price sort is computed client-side-free: fetch then sort in JS (small catalogue)
  if (filters.sort === 'price') {
    events = events.sort((a, b) => (a.fromPrice ?? Infinity) - (b.fromPrice ?? Infinity));
  }

  return <EventsExplorer initialEvents={events} totalCount={totalCount} />;
}
