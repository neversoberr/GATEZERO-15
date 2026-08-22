import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { renderQr } from '@/lib/tickets';

// ============================================================
// Order fetch — session owners get full data; guests verify
// with the email they booked with.
// ============================================================

export const runtime = 'nodejs';

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const session = await getSessionUser();
  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      event: { include: { organizer: true } },
      attendees: true,
      tickets: { include: { ticketType: true } },
      items: { include: { ticketType: true } },
      payments: true,
      refunds: true,
    },
  });
  if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });

  const authorized =
    (session && (order.userId === session.uid || order.guestEmail.toLowerCase() === session.user.email.toLowerCase())) ||
    req.nextUrl.searchParams.get('email')?.toLowerCase() === order.guestEmail.toLowerCase();

  if (!authorized) {
    return NextResponse.json({ error: 'Verify the email used at checkout.', needEmail: true }, { status: 403 });
  }

  const tickets = await Promise.all(
    order.tickets.map(async (t) => ({
      id: t.id,
      ticketNo: t.ticketNo,
      status: t.status,
      checkedInAt: t.checkedInAt?.toISOString() ?? null,
      attendeeName: order.attendees.find((a) => a.id === t.attendeeId)?.name ?? 'Guest',
      tierName: t.ticketType.name,
      qrDataUrl: await renderQr(t.qrToken),
    })),
  );

  return NextResponse.json({
    order: {
      id: order.id,
      orderNo: order.orderNo,
      status: order.status,
      currency: order.currency,
      subtotal: order.subtotal,
      discount: order.discount,
      platformFee: order.platformFee,
      paymentFee: order.paymentFee,
      gst: order.gst,
      total: order.total,
      promoCode: order.promoCode,
      createdAt: order.createdAt.toISOString(),
      paidAt: order.paidAt?.toISOString() ?? null,
      event: {
        title: order.event.title,
        slug: order.event.slug,
        startAt: order.event.startAt.toISOString(),
        endAt: order.event.endAt.toISOString(),
        venueName: order.event.venueName,
        venueAddress: order.event.venueAddress,
        city: order.event.city,
        organizerName: order.event.organizer.name,
      },
      guest: { name: order.guestName, email: order.guestEmail, phone: order.guestPhone },
      refunds: order.refunds.map((r) => ({ amount: r.amount, status: r.status, reason: r.reason, createdAt: r.createdAt.toISOString() })),
    },
    tickets,
  });
}
