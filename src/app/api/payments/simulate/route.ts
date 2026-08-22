import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { signTicketToken } from '@/lib/tickets';
import { makeTicketNo, sleep } from '@/lib/utils';
import { notify } from '@/lib/notify';
import { audit } from '@/lib/audit';
import { UPI_REGEX } from '@/lib/constants';

// ============================================================
// Payment sandbox — simulates UPI / card / wallet / netbanking
// with realistic latency, failure recovery and duplicate-payment
// prevention. Swap for Razorpay/Stripe handlers in production
// (see README — the integration points are marked).
// ============================================================

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const orderId = String(body?.orderId ?? '');
  const paymentId = String(body?.paymentIntentId ?? '');
  const method = String(body?.method ?? 'UPI').toUpperCase();
  const fail = body?.simulate === 'fail' || (method === 'UPI' && /^fail/i.test(String(body?.upiId ?? '')));

  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { event: true, attendees: true, items: { include: { ticketType: true } } } });
  if (!order) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
  if (order.status === 'PAID') return NextResponse.json({ error: 'Order already paid.', status: 'PAID', duplicate: true }, { status: 409 });

  const payment = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!payment || payment.orderId !== order.id) return NextResponse.json({ error: 'Invalid payment intent.' }, { status: 404 });

  // payment-failure recovery — retry on the same order re-locks inventory
  if (order.status === 'FAILED' && payment.status === 'FAILED') {
    await prisma.$transaction([
      prisma.payment.update({ where: { id: payment.id }, data: { status: 'INITIATED', failureReason: null } }),
      prisma.order.update({ where: { id: order.id }, data: { status: 'PENDING', lockExpiresAt: new Date(Date.now() + 10 * 60_000) } }),
    ]);
    for (const item of order.items) {
      await prisma.ticketType.update({ where: { id: item.ticketTypeId }, data: { locked: { increment: item.qty } } });
    }
    order.status = 'PENDING';
    order.lockExpiresAt = new Date(Date.now() + 10 * 60_000);
  }

  // expired lock → release and reject
  if (order.lockExpiresAt && order.lockExpiresAt < new Date() && order.status === 'PENDING') {
    await releaseLock(order.id);
    await prisma.order.update({ where: { id: order.id }, data: { status: 'EXPIRED' } });
    return NextResponse.json({ error: 'Checkout session expired. Please try again.' }, { status: 410 });
  }

  await prisma.payment.update({
    where: { id: payment.id },
    data: { method: method as never, gatewayRef: `sandbox_${Date.now().toString(36)}` },
  });

  // sandbox latency — payment status verification happens after this
  await sleep(1500);

  if (fail) {
    const reason = method === 'UPI' ? 'UPI transaction timed out at the bank' : method === 'CARD' ? 'Card declined (insufficient funds)' : 'Bank rejected the transaction';
    await prisma.payment.update({ where: { id: payment.id }, data: { status: 'FAILED', failureReason: reason } });
    await releaseLock(order.id);
    await prisma.order.update({ where: { id: order.id }, data: { status: 'FAILED' } });
    await audit(order.userId, 'PAYMENT_FAILED', 'Order', order.id, { method, reason });
    if (order.userId) {
      await notify({
        userId: order.userId,
        type: 'PAYMENT',
        title: 'Payment failed',
        body: `${reason}. Your tickets were not charged — try again.`,
        link: `/checkout/${order.event.slug}`,
        channels: ['EMAIL'],
      });
    }
    return NextResponse.json({ status: 'failed', reason });
  }

  // success — single transaction: mark paid, mint tickets, settle inventory
  const result = await prisma.$transaction(async (tx) => {
    await tx.payment.update({ where: { id: payment.id }, data: { status: 'SUCCESS', paidAt: new Date() } });
    await tx.order.update({ where: { id: order.id }, data: { status: 'PAID', paidAt: new Date() } });

    for (const item of order.items) {
      await tx.ticketType.update({
        where: { id: item.ticketTypeId },
        data: { remaining: { decrement: item.qty }, locked: { decrement: item.qty } },
      });
    }

    // mint one signed QR ticket per unit purchased
    const tickets: { id: string; ticketNo: string; qrToken: string }[] = [];
    let unitCounter = 0;
    const perAttendeeUnits = order.attendees.map((a) => a.qty);
    for (let i = 0; i < order.attendees.length; i++) {
      const attendee = order.attendees[i];
      const units = Math.max(1, perAttendeeUnits[i] ?? 1);
      for (let u = 0; u < units; u++) {
        if (unitCounter >= order.items.reduce((s, it) => s + it.qty, 0)) break;
        const ticket = await tx.ticket.create({
          data: {
            ticketNo: makeTicketNo(),
            orderId: order.id,
            eventId: order.eventId,
            attendeeId: attendee.id,
            ticketTypeId: order.items[0].ticketTypeId,
            qrToken: '',
          },
        });
        const token = signTicketToken(ticket.id);
        await tx.ticket.update({ where: { id: ticket.id }, data: { qrToken: token } });
        tickets.push({ id: ticket.id, ticketNo: ticket.ticketNo, qrToken: token });
        unitCounter += 1;
      }
    }

    await tx.event.update({
      where: { id: order.eventId },
      data: { checkoutCompletes: { increment: 1 } },
    });

    if (order.promoCodeId) {
      await tx.promoCode.update({ where: { id: order.promoCodeId }, data: { usedCount: { increment: 1 } } });
    }

    // affiliate commission on attributed sales
    if (order.affiliateId) {
      const promo = order.promoCodeId ? await tx.promoCode.findUnique({ where: { id: order.promoCodeId } }) : null;
      const pct = promo?.commissionValue ?? 10;
      const commission = Math.floor(((order.subtotal - order.discount) * pct) / 100);
      if (commission > 0) {
        await tx.commission.create({
          data: { promoterId: order.affiliateId, orderId: order.id, eventId: order.eventId, amount: commission, status: 'PENDING' },
        });
        await tx.promoter.update({ where: { id: order.affiliateId }, data: { totalEarned: { increment: commission } } });
      }
    }

    await tx.trackingEvent.create({
      data: {
        kind: 'PURCHASE',
        eventId: order.eventId,
        promoterId: order.affiliateId ?? null,
        source: order.utmSource ?? 'direct',
        medium: order.utmMedium ?? null,
        campaign: order.utmCampaign ?? null,
      },
    });

    return tickets;
  });

  if (order.userId) {
    await notify({
      userId: order.userId,
      type: 'ORDER',
      title: 'Tickets confirmed',
      body: `${order.event.title} — ${result.length} ticket${result.length > 1 ? 's' : ''} ready. Show the QR at entry.`,
      link: `/order/${order.id}`,
      channels: ['EMAIL', 'SMS'],
    });
  }
  await audit(order.userId, 'PAYMENT_SUCCESS', 'Order', order.id, { amount: order.total });

  return NextResponse.json({ status: 'paid', orderId: order.id, orderNo: order.orderNo, tickets: result });
}

async function releaseLock(orderId: string) {
  const items = await prisma.orderItem.findMany({ where: { orderId } });
  for (const item of items) {
    await prisma.ticketType.update({
      where: { id: item.ticketTypeId },
      data: { locked: { decrement: Math.max(0, item.qty) } },
    });
  }
}
