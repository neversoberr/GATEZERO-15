import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { publicEventInclude, toEventCard } from '@/lib/queries';
import { buildOrderBy, buildWhere, parseFilters } from '@/lib/event-filters';

// ============================================================
// JSON event list — powers client islands (nearby section,
// trending carousels) with the same filter engine as /events.
// ============================================================

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const limit = Math.min(Number(sp.get('limit') ?? 12), 24);
  const upcomingOnly = sp.get('upcoming') === '1';

  // Reuse the discovery filter engine when present
  let where = buildWhere(parseFilters(sp));
  if (upcomingOnly) {
    where = { ...where, startAt: { gte: new Date() } };
  }
  const orderBy = buildOrderBy(parseFilters(sp));

  const rows = await prisma.event.findMany({ where, include: publicEventInclude, orderBy, take: limit });
  return NextResponse.json({ events: rows.map(toEventCard) });
}
