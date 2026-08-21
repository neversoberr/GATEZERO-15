import { prisma } from './prisma';
import { Prisma } from '@/generated/prisma/client';
import type { EventCardData } from './event-utils';

// ============================================================
// Server-only query helpers — event listing, detail, related.
// Import from '@/lib/event-utils' for client-safe types.
// ============================================================

export type { EventCardData };

export const publicEventInclude = {
  organizer: true,
  ticketTypes: { orderBy: { sortOrder: 'asc' as const } },
  venue: true,
} satisfies Prisma.EventInclude;

export type PublicEvent = Prisma.EventGetPayload<{ include: typeof publicEventInclude }>;

export function toEventCard(e: PublicEvent): EventCardData {
  const now = new Date();
  const visibleTiers = e.ticketTypes.filter(
    (t) => t.visible && !t.addon && new Date(t.salesEnd ?? e.endAt) >= now && new Date(t.salesStart ?? e.startAt) <= now,
  );
  const prices = visibleTiers.map((t) => t.price);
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
    totalRemaining: visibleTiers.reduce((s, t) => s + (t.remaining > 0 ? t.remaining : 0), 0),
    totalCapacity: visibleTiers.reduce((s, t) => s + t.quantity, 0),
    freeOnly: prices.length > 0 && prices.every((p) => p === 0),
    status: e.status,
    organizer: { slug: e.organizer.slug, name: e.organizer.name, status: e.organizer.status },
  };
}

export function listPublicEvents(where: Prisma.EventWhereInput, take = 24) {
  return prisma.event.findMany({
    where,
    include: publicEventInclude,
    orderBy: [{ startAt: 'asc' }],
    take,
  });
}

export async function getPublicEventBySlug(slug: string) {
  return prisma.event.findUnique({
    where: { slug },
    include: publicEventInclude,
  });
}

export async function getSimilarEvents(event: { id: string; category: string; city: string }) {
  const rows = await prisma.event.findMany({
    where: {
      id: { not: event.id },
      status: 'APPROVED',
      published: true,
      startAt: { gte: new Date() },
      OR: [{ category: event.category }, { city: event.city }],
    },
    include: publicEventInclude,
    take: 6,
  });
  return rows;
}
