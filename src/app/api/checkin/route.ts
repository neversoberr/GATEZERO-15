import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { verifyTicketToken } from '@/lib/tickets';
import { audit } from '@/lib/audit';
import { notify } from '@/lib/notify';

// ============================================================
// Check-in API — QR verification, manual search, check-in/undo,
// offline batch sync. Ticket QR tokens are HMAC-verified, and
// check-in is atomic (single UPDATE ... WHERE status = VALID).
// ============================================================

export const runtime = 'nodejs';

function canAccess(session: NonNullable<Awaited<ReturnType<typeof getSessionUser>>>, organizerId: string): boolean {
  if (session.role === 'ADMIN' || session.role === 'SUPERADMIN' || session.role === 'CHECKIN') return true;
  const company = session.user.company ?? session.user.memberships?.[0]?.company;
  return Boolean(company && company.id === organizerId);
}

export async function GET(req: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: 'Login required.' }, { status: 401 });
  const company = session.user.company ?? session.user.memberships?.[0]?.company;

  const where = session.role === 'CHECKIN' || session.role === 'ADMIN' || session.role === 'SUPERADMIN'
    ? { status: 'APPROVED' as const, published: true }
    : { organizerId: company?.id, status: 'APPROVED' as const, published: true };

  const events = await prisma.event.findMany({
    where: { ...where, OR: [{ endAt: { gte: new Date(Date.now() - 24 * 3_600_000) } }, { startAt: { lte: new Date() } }] },
    select: { id: true, title: true, slug: true, startAt: true, endAt: true, venueName: true },
    orderBy: { startAt: 'asc' },
  });

  const eventId = req.nextUrl.searchParams.get('eventId');
  let stats = null;
  let log: unknown[] = [];
  if (eventId) {
    const event = await prisma.event.findUnique({ where: { id: eventId } });
    if (!event || !canAccess(session, event.organizerId)) {
      return NextResponse.json({ error: 'Not authorized for this event.' }, { status: 403 });
    }
    const [tickets, used, logRows] = await Promise.all([
      prisma.ticket.count({ where: { eventId, status: { in: ['VALID', 'USED'] } } }),
      prisma.ticket.count({ where: { eventId, status: 'USED' } }),
      prisma.checkIn.findMany({
        where: { eventId },
        include: { ticket: { include: { attendee: { select: { name: true } }, ticketType: { select: { name: true } } } }, staff: { select: { name: true } } },
        orderBy: { at: 'desc' },
        take: 40,
      }),
    ]);
    stats = { total: tickets, used };
    log = logRows.map((c) => ({
      id: c.id,
      at: c.at.toISOString(),
      action: c.action,
      source: c.source,
      offline: c.offline,
      ticketNo: c.ticket.ticketNo,
      attendee: c.ticket.attendee.name,
      tier: c.ticket.ticketType.name,
      staff: c.staff?.name ?? '—',
    }));
  }

  return NextResponse.json({ events, stats, log });
}

export async function POST(req: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: 'Login required.' }, { status: 401 });
  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? 'verify');

  if (action === 'verify') {
    // QR scan: body.token — verify signature first
    const token = String(body?.token ?? '');
    const ticketId = verifyTicketToken(token);
    if (!ticketId) return NextResponse.json({ ok: false, error: 'Invalid or forged QR code.', code: 'INVALID_QR' });

    const ticket = await prisma.ticket.findUnique({
      where: { id: ticketId },
      include: { event: true, attendee: true, ticketType: true },
    });
    if (!ticket) return NextResponse.json({ ok: false, error: 'Ticket not found in the system.', code: 'NOT_FOUND' });

    const eventId = String(body?.eventId ?? '');
    if (eventId && ticket.eventId !== eventId) {
      return NextResponse.json({ ok: false, error: `This ticket is for ${ticket.event.title} — not this event.`, code: 'WRONG_EVENT' });
    }
    if (!canAccess(session, ticket.event.organizerId)) {
      return NextResponse.json({ ok: false, error: 'Not authorized for this event.', code: 'FORBIDDEN' });
    }

    const now = new Date();
    const early = now.getTime() < new Date(ticket.event.startAt).getTime() - 6 * 3_600_000;
    const late = now.getTime() > new Date(ticket.event.endAt).getTime() + 6 * 3_600_000;

    return NextResponse.json({
      ok: true,
      ticket: {
        id: ticket.id,
        ticketNo: ticket.ticketNo,
        status: ticket.status,
        attendee: ticket.attendee.name,
        tier: ticket.ticketType.name,
        eventTitle: ticket.event.title,
        eventId: ticket.eventId,
        checkedInAt: ticket.checkedInAt?.toISOString() ?? null,
      },
      timing: { early, late },
      eventStarted: now >= new Date(ticket.event.startAt),
    });
  }

  if (action === 'manual') {
    const query = String(body?.query ?? '').trim().toLowerCase();
    const eventId = String(body?.eventId ?? '');
    if (!query || !eventId) return NextResponse.json({ error: 'Query and event required.' }, { status: 422 });
    const event = await prisma.event.findUnique({ where: { id: eventId } });
    if (!event || !canAccess(session, event.organizerId)) {
      return NextResponse.json({ error: 'Not authorized for this event.' }, { status: 403 });
    }
    const tickets = await prisma.ticket.findMany({
      where: {
        eventId,
        OR: [
          { ticketNo: { contains: query.toUpperCase() } },
          { attendee: { name: { contains: query } } },
          { attendee: { email: { contains: query } } },
          { attendee: { phone: { contains: query } } },
        ],
      },
      include: { attendee: true, ticketType: true },
      take: 10,
    });
    return NextResponse.json({
      tickets: tickets.map((t) => ({
        id: t.id,
        ticketNo: t.ticketNo,
        status: t.status,
        attendee: t.attendee.name,
        email: t.attendee.email,
        phone: t.attendee.phone,
        tier: t.ticketType.name,
        checkedInAt: t.checkedInAt?.toISOString() ?? null,
      })),
    });
  }

  if (action === 'checkin') {
    const ticketId = String(body?.ticketId ?? '');
    const eventId = String(body?.eventId ?? '');
    const source = String(body?.source ?? 'QR');
    const offline = Boolean(body?.offline);
    const at = body?.at ? new Date(String(body.at)) : new Date();
    const ticket = await prisma.ticket.findUnique({ where: { id: ticketId }, include: { event: true, attendee: true, ticketType: true } });
    if (!ticket) return NextResponse.json({ ok: false, error: 'Ticket not found.', code: 'NOT_FOUND' });
    if (ticket.eventId !== eventId) return NextResponse.json({ ok: false, error: 'Wrong event for this ticket.', code: 'WRONG_EVENT' });
    if (!canAccess(session, ticket.event.organizerId)) return NextResponse.json({ ok: false, error: 'Not authorized.', code: 'FORBIDDEN' });

    // atomic duplicate prevention: only a VALID ticket can become USED
    try {
      await prisma.$transaction([
        prisma.ticket.updateMany({
          where: { id: ticketId, status: 'VALID' },
          data: { status: 'USED', checkedInAt: at, checkedInBy: session.uid },
        }),
        prisma.checkIn.create({
          data: { ticketId, eventId, staffId: session.uid, action: 'CHECKIN', source, offline, at },
        }),
      ]);
    } catch {
      /* fallthrough to re-read */
    }
    const fresh = await prisma.ticket.findUnique({ where: { id: ticketId } });
    if (fresh?.status === 'USED' && fresh.checkedInAt?.getTime() === at.getTime()) {
      await audit(session.uid, 'CHECKIN', 'Ticket', ticketId, { source, offline });
      return NextResponse.json({ ok: true, checkedIn: true, attendee: ticket.attendee.name, tier: ticket.ticketType.name, ticketNo: ticket.ticketNo });
    }
    return NextResponse.json({
      ok: false,
      checkedIn: false,
      duplicate: true,
      code: 'ALREADY_USED',
      error: `DUPLICATE — ${ticket.attendee.name} already checked in at ${fresh?.checkedInAt ? new Date(fresh.checkedInAt).toLocaleTimeString('en-IN') : 'unknown time'}.`,
      ticket: { id: ticket.id, ticketNo: ticket.ticketNo, attendee: ticket.attendee.name, tier: ticket.ticketType.name, status: fresh?.status },
    });
  }

  if (action === 'undo') {
    const ticketId = String(body?.ticketId ?? '');
    const ticket = await prisma.ticket.findUnique({ where: { id: ticketId }, include: { event: true } });
    if (!ticket) return NextResponse.json({ ok: false, error: 'Ticket not found.' });
    if (!canAccess(session, ticket.event.organizerId)) return NextResponse.json({ ok: false, error: 'Not authorized.' });
    await prisma.$transaction([
      prisma.ticket.updateMany({ where: { id: ticketId, status: 'USED' }, data: { status: 'VALID', checkedInAt: null, checkedInBy: null } }),
      prisma.checkIn.create({ data: { ticketId, eventId: ticket.eventId, staffId: session.uid, action: 'UNDO', source: 'MANUAL' } }),
    ]);
    await audit(session.uid, 'CHECKIN_UNDO', 'Ticket', ticketId);
    return NextResponse.json({ ok: true });
  }

  if (action === 'sync') {
    // offline queue flush — accept a batch of (token, at) entries
    const entries = Array.isArray(body?.entries) ? body.entries.slice(0, 200) : [];
    const eventId = String(body?.eventId ?? '');
    const results: { ok: boolean; error?: string }[] = [];
    for (const entry of entries) {
      const token = String(entry?.token ?? '');
      const ticketId = verifyTicketToken(token);
      if (!ticketId) {
        results.push({ ok: false, error: 'invalid token' });
        continue;
      }
      const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
      if (!ticket) {
        results.push({ ok: false, error: 'not found' });
        continue;
      }
      if (eventId && ticket.eventId !== eventId) {
        results.push({ ok: false, error: 'wrong event' });
        continue;
      }
      const updated = await prisma.ticket.updateMany({
        where: { id: ticketId, status: 'VALID' },
        data: { status: 'USED', checkedInAt: new Date(String(entry.at)), checkedInBy: session.uid },
      });
      if (updated.count === 0) {
        results.push({ ok: false, error: 'already used' });
        continue;
      }
      await prisma.checkIn.create({
        data: { ticketId, eventId: ticket.eventId, staffId: session.uid, action: 'CHECKIN', source: 'QR', offline: true, at: new Date(String(entry.at)) },
      });
      results.push({ ok: true });
    }
    return NextResponse.json({ ok: true, results });
  }

  return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
}
