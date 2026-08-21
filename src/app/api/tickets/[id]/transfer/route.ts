import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { signTicketToken } from '@/lib/tickets';
import { EMAIL_REGEX } from '@/lib/constants';
import { audit } from '@/lib/audit';

// Transfer a VALID ticket: invalidate the old QR, mint a new one.
export const runtime = 'nodejs';

export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: 'Login required.' }, { status: 401 });

  const body = await req.json().catch(() => null);
  const email = String(body?.email ?? '').trim().toLowerCase();
  if (!EMAIL_REGEX.test(email)) return NextResponse.json({ error: 'Enter a valid recipient email.' }, { status: 422 });

  const ticket = await prisma.ticket.findUnique({ where: { id }, include: { order: true, attendee: true, event: true } });
  if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 });

  const isOwner = ticket.order.userId === session.uid || ticket.order.guestEmail.toLowerCase() === session.user.email.toLowerCase();
  if (!isOwner) return NextResponse.json({ error: 'Not your ticket.' }, { status: 403 });
  if (ticket.status !== 'VALID') return NextResponse.json({ error: 'Only unused tickets can be transferred.' }, { status: 409 });

  // mint a new token for the recipient (old one invalidates)
  const newToken = signTicketToken(ticket.id);
  await prisma.$transaction([
    prisma.ticket.update({ where: { id: ticket.id }, data: { status: 'TRANSFERRED', transferredTo: email, qrToken: newToken } }),
    prisma.attendee.update({ where: { id: ticket.attendeeId }, data: { email } }),
  ]);

  await audit(session.uid, 'TICKET_TRANSFERRED', 'Ticket', ticket.id, { to: email });
  return NextResponse.json({ ok: true });
}
