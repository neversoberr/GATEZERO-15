import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { getFeeConfig, computeBreakdown } from '@/lib/fees';
import { makeOrderNo, safeJson } from '@/lib/utils';
import { EMAIL_REGEX } from '@/lib/constants';

// ============================================================
// Create order — validates stock, promo and attendee fields,
// locks inventory for 10 minutes, computes the full price
// breakdown (platform fee, payment fee, GST) and opens a
// payment intent. Idempotent via idempotencyKey.
// ============================================================

export const runtime = 'nodejs';

type AttendeeInput = { name: string; email?: string; phone?: string; answers?: Record<string, string> };
type ItemInput = { ticketTypeId: string; qty: number };

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 });

  const eventId = String(body.eventId ?? '');
  const items: ItemInput[] = Array.isArray(body.items) ? body.items : [];
  const attendees: AttendeeInput[] = Array.isArray(body.attendees) ? body.attendees : [];
  const promoCode = String(body.promoCode ?? '').trim().toUpperCase() || null;
  const idempotencyKey = String(body.idempotencyKey ?? '').slice(0, 64) || null;

  if (!eventId || !items.length) return NextResponse.json({ error: 'No tickets selected.' }, { status: 422 });

  // idempotency — duplicate-payment prevention
  if (idempotencyKey) {
    const dup = await prisma.order.findFirst({ where: { idempotencyKey, eventId } });
    if (dup) {
      return NextResponse.json({ orderId: dup.id, orderNo: dup.orderNo, duplicate: true, status: dup.status });
    }
  }

  const event = await prisma.event.findUnique({
    where: { id: eventId },
    include: { ticketTypes: true, organizer: true },
  });
  if (!event || event.status !== 'APPROVED' || !event.published) {
    return NextResponse.json({ error: 'Event not found or not open for sales.' }, { status: 404 });
  }
  if (event.salesPaused) return NextResponse.json({ error: 'Sales are paused for this event.' }, { status: 409 });
  if (new Date(event.endAt) < new Date()) return NextResponse.json({ error: 'This event has already ended.' }, { status: 409 });

  const session = await getSessionUser();

  // resolve items
  const lines: { tier: (typeof event.ticketTypes)[number]; qty: number }[] = [];
  let currency: string | null = null;
  for (const item of items) {
    const tier = event.ticketTypes.find((t) => t.id === item.ticketTypeId);
    if (!tier) return NextResponse.json({ error: 'A selected ticket type no longer exists.' }, { status: 422 });
    const qty = Math.max(1, Math.min(Number(item.qty) || 1, 20));
    const start = tier.salesStart ? new Date(tier.salesStart) : new Date(0);
    const end = tier.salesEnd ? new Date(tier.salesEnd) : event.endAt;
    if (new Date() < start || new Date() > end) return NextResponse.json({ error: `${tier.name} is not on sale right now.` }, { status: 409 });
    if (!tier.visible && !tier.accessCode && !tier.hiddenLink) return NextResponse.json({ error: `${tier.name} is not available.` }, { status: 409 });
    if (qty < tier.minOrder) return NextResponse.json({ error: `${tier.name}: minimum order is ${tier.minOrder}.` }, { status: 422 });
    if (qty > tier.maxOrder) return NextResponse.json({ error: `${tier.name}: maximum order is ${tier.maxOrder}.` }, { status: 422 });
    if (tier.remaining - tier.locked < qty) {
      return NextResponse.json({ error: `Not enough ${tier.name} tickets left (${Math.max(0, tier.remaining - tier.locked)} available).` }, { status: 409 });
    }
    if (currency && tier.currency !== currency) return NextResponse.json({ error: 'Cart items must use one currency.' }, { status: 422 });
    currency = tier.currency;
    lines.push({ tier, qty });
  }
  const totalQty = lines.reduce((s, l) => s + l.qty, 0);

  // per-user purchase limit
  const buyerEmail = session?.user.email ?? String(body.guestEmail ?? '').toLowerCase();
  if (buyerEmail && !EMAIL_REGEX.test(buyerEmail)) {
    return NextResponse.json({ error: 'Enter a valid email for your tickets.' }, { status: 422 });
  }
  const customFields = safeJson<{ key: string; label: string; required: boolean }[]>(event.customFields, []);
  const consentFields = safeJson<{ key: string; label: string; required: boolean }[]>(event.consentFields, []);

  // attendees validation
  if (!attendees.length || attendees.length > 10) {
    return NextResponse.json({ error: 'Add attendee details (max 10 groups).' }, { status: 422 });
  }
  let attendeeCount = 0;
  for (const a of attendees) {
    if (!String(a.name ?? '').trim().length) return NextResponse.json({ error: 'Every attendee needs a name.' }, { status: 422 });
    if (a.email && !EMAIL_REGEX.test(a.email)) return NextResponse.json({ error: `Invalid email for ${a.name}.` }, { status: 422 });
    for (const f of customFields) {
      if (f.required && !String(a.answers?.[f.key] ?? '').trim()) {
        return NextResponse.json({ error: `Answer the organizer question: "${f.label}".` }, { status: 422 });
      }
    }
    for (const f of consentFields) {
      if (f.required && a.answers?.[f.key] !== 'yes') {
        return NextResponse.json({ error: `Consent required: "${f.label}".` }, { status: 422 });
      }
    }
    attendeeCount += 1;
  }
  if (attendeeCount < Math.min(totalQty, attendees.length) && attendeeCount === 0) {
    return NextResponse.json({ error: 'Add at least one attendee.' }, { status: 422 });
  }

  // promo code
  let discount = 0;
  let promoCodeId: string | null = null;
  let affiliateId: string | null = null;
  let subtotal = 0;
  for (const l of lines) subtotal += l.tier.price * l.qty;

  if (promoCode) {
    const promo = await prisma.promoCode.findUnique({ where: { code: promoCode } });
    if (!promo || !promo.active) return NextResponse.json({ error: 'This promo code is not valid.' }, { status: 422 });
    if (promo.expiresAt && promo.expiresAt < new Date()) return NextResponse.json({ error: 'This promo code has expired.' }, { status: 422 });
    if (promo.maxUses != null && promo.usedCount >= promo.maxUses) return NextResponse.json({ error: 'This promo code has reached its usage limit.' }, { status: 422 });
    if (promo.scope === 'EVENT' && promo.eventId !== event.id) return NextResponse.json({ error: 'This promo code is not valid for this event.' }, { status: 422 });
    if (promo.minOrder > 0 && subtotal < promo.minOrder) return NextResponse.json({ error: `This code needs a minimum order value.` }, { status: 422 });
    discount = promo.type === 'PERCENT' ? Math.floor((subtotal * promo.value) / 100) : Math.min(subtotal, promo.value);
    if (promo.maxDiscount != null) discount = Math.min(discount, promo.maxDiscount);
    promoCodeId = promo.id;
    affiliateId = promo.affiliateId;
  }

  const cfg = await getFeeConfig();
  const breakdown = computeBreakdown(subtotal, discount, cfg, currency ?? 'INR');

  // inventory lock — transactional
  // distribute ticket units across attendee groups (lead booker takes the remainder)
  const attendeeUnits = attendees.map(() => 1);
  let remainingUnits = totalQty - attendees.length;
  for (let i = 0; i < attendees.length && remainingUnits > 0; i++) {
    const extra = Math.min(9, remainingUnits);
    attendeeUnits[i] += extra;
    remainingUnits -= extra;
  }

  const order = await prisma.$transaction(async (tx) => {
    for (const l of lines) {
      await tx.ticketType.update({
        where: { id: l.tier.id },
        data: { locked: { increment: l.qty } },
      });
    }
    return tx.order.create({
      data: {
        orderNo: makeOrderNo(),
        userId: session?.uid ?? null,
        guestEmail: buyerEmail || 'guest@gatezero.dev',
        guestName: String(body.guestName ?? attendees[0]?.name ?? 'Guest').slice(0, 120),
        guestPhone: String(body.guestPhone ?? attendees[0]?.phone ?? '').slice(0, 20) || null,
        eventId: event.id,
        status: 'PENDING',
        subtotal: breakdown.subtotal,
        discount: breakdown.discount,
        platformFee: breakdown.platformFee,
        paymentFee: breakdown.paymentFee,
        gst: breakdown.gst,
        total: breakdown.total,
        currency: currency ?? 'INR',
        promoCode,
        promoCodeId,
        affiliateId,
        utmSource: String(body.utmSource ?? '').slice(0, 40) || null,
        utmMedium: String(body.utmMedium ?? '').slice(0, 40) || null,
        utmCampaign: String(body.utmCampaign ?? '').slice(0, 80) || null,
        idempotencyKey,
        lockExpiresAt: new Date(Date.now() + 10 * 60_000),
        items: {
          create: lines.map((l) => ({
            ticketTypeId: l.tier.id,
            qty: l.qty,
            unitPrice: l.tier.price,
            lineTotal: l.tier.price * l.qty,
          })),
        },
        attendees: {
          create: attendees.map((a, i) => ({
            ticketTypeId: lines[0].tier.id,
            name: String(a.name).slice(0, 120),
            email: a.email ? String(a.email).slice(0, 160) : null,
            phone: a.phone ? String(a.phone).slice(0, 20) : null,
            qty: Math.max(1, attendeeUnits[i] ?? 1),
            answers: JSON.stringify(a.answers ?? {}),
          })),
        },
      },
    });
  });

  // payment intent (gateway hook — sandbox simulator by default)
  const intent = await prisma.payment.create({
    data: { orderId: order.id, method: 'UPI', status: 'INITIATED', amount: breakdown.total, gateway: process.env.PAYMENT_GATEWAY ?? 'sandbox' },
  });

  await prisma.event.update({ where: { id: event.id }, data: { checkoutStarts: { increment: 1 } } });

  return NextResponse.json({
    orderId: order.id,
    orderNo: order.orderNo,
    paymentIntentId: intent.id,
    breakdown,
    currency: currency ?? 'INR',
    expiresAt: order.lockExpiresAt,
  });
}
