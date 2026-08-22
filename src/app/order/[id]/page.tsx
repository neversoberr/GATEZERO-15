import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { renderQr } from '@/lib/tickets';
import { OrderView, type OrderData } from '@/components/orders/OrderView';
import { OrderVerify } from '@/components/orders/OrderVerify';

export const dynamic = 'force-dynamic';

export default async function OrderPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ email?: string }> }) {
  const { id } = await params;
  const { email } = await searchParams;
  const session = await getSessionUser();

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      event: { include: { organizer: true } },
      attendees: true,
      tickets: { include: { ticketType: true } },
      items: { include: { ticketType: true } },
      refunds: true,
    },
  });
  if (!order) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <p className="text-xl font-black text-red">[ERR] ORDER NOT FOUND</p>
        <p className="mt-2 text-xs text-fgdim">Check the link or look under your account orders.</p>
      </div>
    );
  }

  const authorized =
    (session && (order.userId === session.uid || order.guestEmail.toLowerCase() === session.user.email.toLowerCase())) ||
    email?.toLowerCase() === order.guestEmail.toLowerCase();

  if (!authorized) {
    return <OrderVerify orderId={order.id} hintEmail={order.guestEmail.split('@')[0].slice(0, 2) + '•••@' + order.guestEmail.split('@')[1]} />;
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

  const data: OrderData = {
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
  };

  return <OrderView data={data} />;
}
