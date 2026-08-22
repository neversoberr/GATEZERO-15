import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { makeSupportNo } from '@/lib/utils';
import { audit } from '@/lib/audit';

// ============================================================
// Per-event actions: save/un-save toggle, report.
// ============================================================

export const runtime = 'nodejs';

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const action = req.nextUrl.searchParams.get('action') ?? 'save';
  const session = await getSessionUser();

  if (action === 'save') {
    if (!session) return NextResponse.json({ error: 'Login required.' }, { status: 401 });
    const existing = await prisma.savedEvent.findUnique({ where: { userId_eventId: { userId: session.uid, eventId: id } } });
    if (existing) {
      await prisma.savedEvent.delete({ where: { id: existing.id } });
      return NextResponse.json({ saved: false });
    }
    await prisma.savedEvent.create({ data: { userId: session.uid, eventId: id } });
    return NextResponse.json({ saved: true });
  }

  if (action === 'report') {
    const body = await req.json().catch(() => null);
    const subject = String(body?.subject ?? '').trim();
    const detail = String(body?.body ?? '').trim();
    if (!subject || !detail) return NextResponse.json({ error: 'Subject and details are required.' }, { status: 422 });
    const event = await prisma.event.findUnique({ where: { id } });
    if (!event) return NextResponse.json({ error: 'Event not found.' }, { status: 404 });
    await prisma.supportTicket.create({
      data: {
        ticketNo: makeSupportNo(),
        userId: session?.uid ?? null,
        email: session?.user.email ?? String(body?.email ?? 'anonymous@gatezero.dev'),
        subject: `[REPORT] ${subject}`,
        body: `${detail}\n\nEvent: ${event.title} (${event.slug})`,
        category: 'REPORT',
        status: 'OPEN',
        priority: 'HIGH',
        eventId: id,
      },
    });
    await audit(session?.uid ?? null, 'EVENT_REPORTED', 'Event', id, { subject });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
}
