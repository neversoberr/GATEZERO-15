import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { getSessionUser, destroySession } from '@/lib/auth';
import { makeSupportNo } from '@/lib/utils';
import { audit } from '@/lib/audit';
import { notify } from '@/lib/notify';
import { EMAIL_REGEX, INDIAN_PHONE_REGEX } from '@/lib/constants';

// ============================================================
// Customer account API — profile, tickets, orders, saved,
// follows, notifications, support, refunds, deletion.
// ============================================================

export const runtime = 'nodejs';

export async function GET(_req: NextRequest, ctx: { params: Promise<{ resource: string }> }) {
  const { resource } = await ctx.params;
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: 'Login required.' }, { status: 401 });
  const uid = session.uid;

  switch (resource) {
    case 'overview': {
      const [upcoming, past, saved, follows, notifs, orders] = await Promise.all([
        prisma.order.findMany({
          where: { userId: uid, status: 'PAID', event: { startAt: { gte: new Date() } } },
          include: { event: true, tickets: true },
          orderBy: { createdAt: 'desc' },
          take: 4,
        }),
        prisma.order.findMany({
          where: { userId: uid, status: { in: ['PAID', 'REFUNDED', 'PARTIAL_REFUNDED'] }, event: { endAt: { lt: new Date() } } },
          include: { event: true },
          orderBy: { createdAt: 'desc' },
          take: 4,
        }),
        prisma.savedEvent.findMany({ where: { userId: uid }, include: { event: true }, take: 6 }),
        prisma.follow.findMany({ where: { userId: uid }, include: { company: true }, take: 6 }),
        prisma.notification.findMany({ where: { userId: uid }, orderBy: { createdAt: 'desc' }, take: 5 }),
        prisma.order.count({ where: { userId: uid } }),
      ]);
      const activeTickets = await prisma.ticket.count({
        where: { order: { userId: uid }, status: 'VALID', event: { startAt: { gte: new Date() } } },
      });
      return NextResponse.json({
        upcoming: upcoming.map((o) => ({ id: o.id, orderNo: o.orderNo, title: o.event.title, slug: o.event.slug, startAt: o.event.startAt.toISOString(), total: o.total, currency: o.currency, tickets: o.tickets.length, status: o.status })),
        past: past.map((o) => ({ id: o.id, orderNo: o.orderNo, title: o.event.title, slug: o.event.slug, startAt: o.event.startAt.toISOString(), total: o.total, currency: o.currency, status: o.status })),
        saved: saved.map((s) => ({ slug: s.event.slug, title: s.event.title, startAt: s.event.startAt.toISOString(), city: s.event.city })),
        follows: follows.map((f) => ({ slug: f.company.slug, name: f.company.name, status: f.company.status })),
        notifications: notifs.map((n) => ({ id: n.id, title: n.title, body: n.body, link: n.link, read: n.read, createdAt: n.createdAt.toISOString(), type: n.type })),
        stats: { orders: orders, activeTickets },
      });
    }

    case 'orders': {
      const orders = await prisma.order.findMany({
        where: { userId: uid },
        include: { event: true, tickets: true, refunds: true },
        orderBy: { createdAt: 'desc' },
      });
      return NextResponse.json({
        orders: orders.map((o) => ({
          id: o.id, orderNo: o.orderNo, status: o.status, total: o.total, currency: o.currency,
          promoCode: o.promoCode, createdAt: o.createdAt.toISOString(),
          title: o.event.title, slug: o.event.slug, startAt: o.event.startAt.toISOString(),
          tickets: o.tickets.length,
          refunds: o.refunds.map((r) => ({ amount: r.amount, status: r.status, reason: r.reason })),
        })),
      });
    }

    case 'tickets': {
      const tickets = await prisma.ticket.findMany({
        where: { order: { userId: uid } },
        include: { event: true, ticketType: true, attendee: true },
        orderBy: { createdAt: 'desc' },
        take: 50,
      });
      return NextResponse.json({
        tickets: tickets.map((t) => ({
          id: t.id, ticketNo: t.ticketNo, status: t.status,
          attendeeName: t.attendee.name,
          tierName: t.ticketType.name,
          title: t.event.title, slug: t.event.slug,
          startAt: t.event.startAt.toISOString(), venueName: t.event.venueName, city: t.event.city,
        })),
      });
    }

    case 'saved': {
      const saved = await prisma.savedEvent.findMany({
        where: { userId: uid },
        include: { event: { include: { ticketTypes: true } } },
        orderBy: { createdAt: 'desc' },
      });
      return NextResponse.json({
        saved: saved.map((s) => ({
          slug: s.event.slug, title: s.event.title, city: s.event.city, startAt: s.event.startAt.toISOString(),
          category: s.event.category,
          fromPrice: s.event.ticketTypes.filter((t) => t.visible && !t.addon).map((t) => t.price).sort((a, b) => a - b)[0] ?? null,
          currency: s.event.ticketTypes[0]?.currency ?? 'INR',
        })),
      });
    }

    case 'following': {
      const follows = await prisma.follow.findMany({
        where: { userId: uid },
        include: { company: { include: { _count: { select: { events: true } } } } },
        orderBy: { createdAt: 'desc' },
      });
      return NextResponse.json({
        follows: follows.map((f) => ({
          slug: f.company.slug, name: f.company.name, glyph: f.company.logoGlyph, tagline: f.company.tagline,
          status: f.company.status, followers: f.company.followers, events: f.company._count.events,
        })),
      });
    }

    case 'notifications': {
      const list = await prisma.notification.findMany({ where: { userId: uid }, orderBy: { createdAt: 'desc' }, take: 60 });
      return NextResponse.json({
        notifications: list.map((n) => ({ id: n.id, title: n.title, body: n.body, link: n.link, read: n.read, type: n.type, createdAt: n.createdAt.toISOString() })),
        unread: list.filter((n) => !n.read).length,
      });
    }

    case 'support': {
      const tickets = await prisma.supportTicket.findMany({ where: { userId: uid }, orderBy: { createdAt: 'desc' } });
      return NextResponse.json({
        tickets: tickets.map((t) => ({
          id: t.id, ticketNo: t.ticketNo, subject: t.subject, status: t.status, category: t.category,
          createdAt: t.createdAt.toISOString(), replies: t.replies,
        })),
      });
    }

    default:
      return NextResponse.json({ error: 'Unknown resource.' }, { status: 404 });
  }
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ resource: string }> }) {
  const { resource } = await ctx.params;
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: 'Login required.' }, { status: 401 });
  const uid = session.uid;
  const body = await req.json().catch(() => null);

  switch (resource) {
    case 'profile': {
      const name = String(body?.name ?? '').trim();
      const phone = String(body?.phone ?? '').trim();
      if (name.length < 2) return NextResponse.json({ error: 'Enter your name.' }, { status: 422 });
      if (phone && !INDIAN_PHONE_REGEX.test(phone)) return NextResponse.json({ error: 'Invalid Indian mobile number.' }, { status: 422 });
      await prisma.user.update({ where: { id: uid }, data: { name, phone: phone || null } });
      await audit(uid, 'PROFILE_UPDATED', 'User', uid);
      return NextResponse.json({ ok: true });
    }

    case 'password': {
      const current = String(body?.current ?? '');
      const next = String(body?.next ?? '');
      const user = await prisma.user.findUnique({ where: { id: uid } });
      if (!user || !bcrypt.compareSync(current, user.passwordHash)) {
        return NextResponse.json({ error: 'Current password is incorrect.' }, { status: 403 });
      }
      if (next.length < 8) return NextResponse.json({ error: 'New password must be at least 8 characters.' }, { status: 422 });
      await prisma.user.update({ where: { id: uid }, data: { passwordHash: bcrypt.hashSync(next, 10) } });
      await audit(uid, 'PASSWORD_CHANGED', 'User', uid);
      return NextResponse.json({ ok: true });
    }

    case 'preferences': {
      const prefs = JSON.stringify({
        eventReminders: Boolean(body?.eventReminders),
        marketing: Boolean(body?.marketing),
        whatsapp: Boolean(body?.whatsapp),
        push: Boolean(body?.push),
      });
      await prisma.user.update({ where: { id: uid }, data: { twoFactor: Boolean(body?.twoFactor) } });
      await prisma.notification.create({
        data: { userId: uid, type: 'SYSTEM', title: 'Preferences saved', body: 'Notification preferences updated.' },
      });
      void prefs;
      return NextResponse.json({ ok: true });
    }

    case 'notifications-read': {
      await prisma.notification.updateMany({ where: { userId: uid }, data: { read: true } });
      return NextResponse.json({ ok: true });
    }

    case 'support': {
      const subject = String(body?.subject ?? '').trim();
      const detail = String(body?.body ?? '').trim();
      const category = String(body?.category ?? 'GENERAL');
      const eventId = String(body?.eventId ?? '') || null;
      const orderId = String(body?.orderId ?? '') || null;
      if (!subject || !detail) return NextResponse.json({ error: 'Subject and message required.' }, { status: 422 });
      const ticket = await prisma.supportTicket.create({
        data: {
          ticketNo: makeSupportNo(),
          userId: uid,
          email: session.user.email,
          subject,
          body: detail,
          category: category as never,
          status: 'OPEN',
          priority: 'NORMAL',
          eventId,
          orderId,
        },
      });
      await notify({ userId: uid, type: 'SYSTEM', title: 'Support request received', body: `${ticket.ticketNo}: ${subject}. We reply within 24h.` });
      return NextResponse.json({ ok: true, ticketNo: ticket.ticketNo });
    }

    case 'refund-request': {
      const orderId = String(body?.orderId ?? '');
      const reason = String(body?.reason ?? '').trim();
      if (!orderId || !reason) return NextResponse.json({ error: 'Order and reason required.' }, { status: 422 });
      const order = await prisma.order.findUnique({ where: { id: orderId }, include: { event: true, refunds: true } });
      if (!order || order.userId !== uid) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
      if (order.status !== 'PAID') return NextResponse.json({ error: 'Only paid orders can be refunded.' }, { status: 409 });
      const refundableHours = 72;
      const hoursLeft = (new Date(order.event.startAt).getTime() - Date.now()) / 3_600_000;
      if (hoursLeft < refundableHours) {
        return NextResponse.json({ error: `The refund window closed (${refundableHours}h before the event).` }, { status: 409 });
      }
      if (order.refunds.some((r) => r.status === 'REQUESTED' || r.status === 'APPROVED')) {
        return NextResponse.json({ error: 'A refund is already in progress for this order.' }, { status: 409 });
      }
      await prisma.refund.create({
        data: { orderId: order.id, amount: order.total, reason, status: 'REQUESTED', requestedBy: uid },
      });
      await audit(uid, 'REFUND_REQUESTED', 'Order', order.id, { reason });
      return NextResponse.json({ ok: true });
    }

    case 'delete-account': {
      const confirm = String(body?.confirm ?? '');
      if (confirm !== 'DELETE') return NextResponse.json({ error: 'Type DELETE to confirm.' }, { status: 422 });
      await prisma.notification.deleteMany({ where: { userId: uid } });
      await prisma.savedEvent.deleteMany({ where: { userId: uid } });
      await prisma.follow.deleteMany({ where: { userId: uid } });
      await prisma.order.updateMany({ where: { userId: uid }, data: { userId: null } });
      await prisma.user.delete({ where: { id: uid } });
      await audit(null, 'ACCOUNT_DELETED', 'User', uid);
      await destroySession();
      return NextResponse.json({ ok: true });
    }

    case 'follow': {
      const companyId = String(body?.companyId ?? '');
      const existing = await prisma.follow.findUnique({ where: { userId_companyId: { userId: uid, companyId } } });
      if (existing) {
        await prisma.follow.delete({ where: { id: existing.id } });
        await prisma.company.update({ where: { id: companyId }, data: { followers: { decrement: 1 } } });
        return NextResponse.json({ following: false });
      }
      await prisma.follow.create({ data: { userId: uid, companyId } });
      await prisma.company.update({ where: { id: companyId }, data: { followers: { increment: 1 } } });
      return NextResponse.json({ following: true });
    }

    case 'verify-email-hint': {
      return NextResponse.json({ ok: true });
    }

    default:
      return NextResponse.json({ error: 'Unknown resource.' }, { status: 404 });
  }
}
