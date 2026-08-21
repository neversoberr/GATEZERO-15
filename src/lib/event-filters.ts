import { Prisma } from '@/generated/prisma/client';
import { subMonths } from 'date-fns';

// ============================================================
// Discovery filter engine — parses URL search params into a
// Prisma query so filtered views are shareable and crawlable.
// ============================================================

export const SORTS = [
  { id: 'relevance', label: 'Relevance' },
  { id: 'popular', label: 'Most Popular' },
  { id: 'newest', label: 'Newest' },
  { id: 'date', label: 'Date' },
  { id: 'price', label: 'Price: Low → High' },
] as const;

export type SortId = (typeof SORTS)[number]['id'];

export type EventFilters = {
  q: string;
  city: string;
  category: string;
  date: string; // yyyy-mm-dd
  priceMin: number | null;
  priceMax: number | null;
  free: string; // 'free' | 'paid' | ''
  venueType: string; // 'indoor' | 'outdoor' | ''
  age: string; // '18' | '21' | ''
  format: string; // 'physical' | 'online' | 'hybrid' | ''
  verified: string; // '1' | ''
  available: string; // '1' | ''
  sort: SortId;
};

export function parseFilters(sp: URLSearchParams): EventFilters {
  const num = (v: string | null) => {
    const n = v ? Number(v) : NaN;
    return Number.isFinite(n) ? n : null;
  };
  const sort = SORTS.some((s) => s.id === sp.get('sort')) ? (sp.get('sort') as SortId) : 'relevance';
  return {
    q: sp.get('q')?.trim() ?? '',
    city: sp.get('city') ?? '',
    category: sp.get('category') ?? '',
    date: sp.get('date') ?? '',
    priceMin: num(sp.get('priceMin')),
    priceMax: num(sp.get('priceMax')),
    free: sp.get('free') ?? '',
    venueType: sp.get('venueType') ?? '',
    age: sp.get('age') ?? '',
    format: sp.get('format') ?? '',
    verified: sp.get('verified') ?? '',
    available: sp.get('available') ?? '',
    sort,
  };
}

export function filtersToSearchParams(f: EventFilters): URLSearchParams {
  const sp = new URLSearchParams();
  const set = (k: string, v: string | number | null | undefined) => {
    if (v !== '' && v != null && v !== undefined) sp.set(k, String(v));
  };
  set('q', f.q);
  set('city', f.city);
  set('category', f.category);
  set('date', f.date);
  set('priceMin', f.priceMin);
  set('priceMax', f.priceMax);
  set('free', f.free);
  set('venueType', f.venueType);
  set('age', f.age);
  set('format', f.format);
  set('verified', f.verified);
  set('available', f.available);
  if (f.sort !== 'relevance') set('sort', f.sort);
  return sp;
}

export function buildWhere(f: EventFilters): Prisma.EventWhereInput {
  const where: Prisma.EventWhereInput = {
    status: 'APPROVED',
    published: true,
  };
  const and: Prisma.EventWhereInput[] = [];

  if (f.q) {
    const q = f.q;
    and.push({
      OR: [
        { title: { contains: q } },
        { venueName: { contains: q } },
        { city: { contains: q } },
        { summary: { contains: q } },
        { organizer: { name: { contains: q } } },
      ],
    });
  }
  if (f.city) and.push({ city: f.city });
  if (f.category) and.push({ category: f.category });
  if (f.date) {
    const d = new Date(`${f.date}T00:00:00+05:30`);
    const next = new Date(d.getTime() + 86_400_000);
    and.push({ startAt: { gte: d, lt: next } });
  }
  if (f.priceMin != null || f.priceMax != null) {
    const price: Prisma.IntFilter = {};
    if (f.priceMin != null) price.gte = Math.round(f.priceMin * 100);
    if (f.priceMax != null) price.lte = Math.round(f.priceMax * 100);
    and.push({ ticketTypes: { some: { visible: true, currency: 'INR', price } } });
  }
  if (f.free === 'free') and.push({ ticketTypes: { some: { visible: true, price: 0 } } });
  if (f.free === 'paid') and.push({ ticketTypes: { some: { visible: true, price: { gt: 0 } } } });
  if (f.venueType) and.push({ venueType: f.venueType.toUpperCase() as never });
  if (f.age === '18') and.push({ minAge: { gte: 18 } });
  if (f.age === '21') and.push({ minAge: { gte: 21 } });
  if (f.format) and.push({ format: f.format.toUpperCase() as never });
  if (f.verified === '1') and.push({ organizer: { status: 'VERIFIED' } });
  if (f.available === '1') and.push({ ticketTypes: { some: { visible: true, remaining: { gt: 0 } } } });

  if (and.length) where.AND = and;

  // Never show events that ended more than 3 months ago in discovery
  where.startAt = { gte: subMonths(new Date(), 3) };
  return where;
}

export function buildOrderBy(f: EventFilters): Prisma.EventOrderByWithRelationInput[] {
  switch (f.sort) {
    case 'popular':
      return [{ views: 'desc' }, { startAt: 'asc' }];
    case 'newest':
      return [{ publishedAt: 'desc' }, { startAt: 'asc' }];
    case 'date':
      return [{ startAt: 'asc' }];
    case 'relevance':
    default:
      return [{ featured: 'desc' }, { views: 'desc' }, { startAt: 'asc' }];
  }
}
