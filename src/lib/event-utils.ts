// ============================================================
// Pure, client-safe event helpers (no database imports). Both
// server components and client components may import this file.
// ============================================================

export type EventCardData = {
  id: string;
  slug: string;
  title: string;
  category: string;
  city: string;
  startAt: string;
  endAt: string | null;
  venueName: string;
  minAge: number;
  views: number;
  featured: boolean;
  fromPrice: number | null; // paise of cheapest visible tier, null = no bookable tier
  currency: string;
  totalRemaining: number;
  totalCapacity: number;
  freeOnly: boolean;
  status: string;
  organizer: { slug: string; name: string; status: string };
};

/** Availability badge logic shared by cards and detail pages. */
export function availabilityInfo(card: Pick<EventCardData, 'totalRemaining' | 'totalCapacity' | 'freeOnly'>): {
  kind: 'soldout' | 'almost' | 'fast' | 'available' | 'free';
  label: string;
} | null {
  if (card.totalCapacity === 0) return card.freeOnly ? { kind: 'free', label: 'FREE' } : null;
  const ratio = card.totalRemaining / card.totalCapacity;
  if (card.totalRemaining <= 0) return { kind: 'soldout', label: 'SOLD OUT' };
  if (ratio <= 0.08) return { kind: 'almost', label: 'ALMOST SOLD OUT' };
  if (ratio <= 0.25) return { kind: 'fast', label: 'SELLING FAST' };
  if (card.freeOnly) return { kind: 'free', label: 'FREE RSVP' };
  return null;
}
