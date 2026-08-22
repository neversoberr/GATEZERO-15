import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { notify, broadcast } from '@/lib/notify';
import { toCsv, safeJson } from '@/lib/utils';
import { addDays } from 'date-fns';

// ============================================================
// Admin API — the platform control surface. Every mutation is
// audit-logged; settlements can be held; content is moderated.
// ============================================================

export const runtime = 'nodejs';

async function requireAdmin(superOnly = false) {
  const session = await getSessionUser();
  if (!session || (session.role !== 'ADMIN' && session.role !== 'SUPERADMIN')) {
    return { error: NextResponse.json({ error: 'Admin access required.' }, { status: 403 }) };
  }
  if (superOnly && session.role !== 'SUPERADMIN') {
    return { error: NextResponse.json({ error: 'Super admin required.' }, { status: 403 }) };
  }
  return { session };
}

export async function GET(req: NextRequest) {
  const auth = await requireAdmin();
  if ('error' in auth) return auth.error;
  const { session } = auth;
  const resource = req.nextUrl.searchParams.get('resource') ?? 'overview';

  if (resource === 'overview') {
    const now = new Date();
    const [users, organizers, activeEvents, pendingEvents, pendingOrgs, pendingPromoters, sales, revenue, refunds, failedPayments, disputes, settlements, supportOpen, checkins] = await Promise.all([
      prisma.user.count(),
      prisma.organizerProfile.count({ where: { status: 'APPROVED' } }),
      prisma.event.count({ where: { status: 'APPROVED', published: true, startAt: { gte: now } } }),
      prisma.event.count({ where: { status: 'PENDING' } }),
      prisma.organizerProfile.count({ where: { status: 'PENDING' } }),
      prisma.promoter.count({ where: { status: 'PENDING' } }),
      prisma.order.aggregate({ where: { status: 'PAID' }, _sum: { total: true } }),
      prisma.order.aggregate({ where: { status: 'PAID' }, _sum: { platformFee: true, paymentFee: true } }),
      prisma.refund.aggregate({ where: { status: 'PROCESSED' }, _sum: { amount: true } }),
      prisma.payment.count({ where: { status: 'FAILED' } }),
      prisma.supportTicket.count({ where: { status: 'OPEN', category: 'REPORT' } }),
      prisma.settlement.findMany({ where: { status: 'PENDING' }, include: { event: { select: { title: true } } }, orderBy: { scheduledFor: 'asc' }, take: 6 }),
      prisma.supportTicket.count({ where: { status: 'OPEN' } }),
      prisma.ticket.count({ where: { status: 'USED' } }),
    ]);
    const gross = sales._sum.total ?? 0;
    const refundsSum = refunds._sum.amount ?? 0;
    return NextResponse.json({
      stats: {
        users, organizers, activeEvents, pendingEvents, pendingOrgs, pendingPromoters,
        grossSales: gross,
        platformRevenue: (revenue._sum.platformFee ?? 0) + (revenue._sum.paymentFee ?? 0),
        refundRate: gross > 0 ? ((refundsSum / gross) * 100).toFixed(1) : '0',
        disputes: disputes,
        failedPayments: failedPayments,
        openSupport: supportOpen,
        checkins,
      },
      upcomingSettlements: settlements.map((s) => ({ id: s.id, title: s.event.title, net: s.net, scheduledFor: s.scheduledFor.toISOString() })),
      recentAudit: (await prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 8, include: { actor: { select: { name: true } } } })).map((a) => ({
        id: a.id, action: a.action, target: a.targetType, by: a.actor?.name ?? 'system', at: a.createdAt.toISOString(),
      })),
    });
  }

  if (resource === 'users') {
    const users = await prisma.user.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
    return NextResponse.json({
      users: users.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, status: u.status, verifiedAt: u.verifiedAt?.toISOString() ?? null, createdAt: u.createdAt.toISOString(), twoFactor: u.twoFactor })),
    });
  }

  if (resource === 'organizers') {
    const profiles = await prisma.organizerProfile.findMany({
      orderBy: [{ status: 'asc' }, { submittedAt: 'desc' }],
      include: { user: { select: { name: true, email: true } } },
      take: 60,
    });
    return NextResponse.json({
      organizers: profiles.map((p) => ({
        id: p.id, userId: p.userId, name: p.user.name, email: p.user.email, type: p.type, legalName: p.legalName,
        pan: p.pan, gstin: p.gstin, bankName: p.bankName, bankAccount: p.bankAccount, city: p.city, status: p.status,
        submittedAt: p.submittedAt?.toISOString() ?? null, agreementAt: p.agreementAt?.toISOString() ?? null,
      })),
    });
  }

  if (resource === 'companies') {
    const companies = await prisma.company.findMany({ orderBy: { createdAt: 'desc' }, take: 60 });
    return NextResponse.json({
      companies: companies.map((c) => ({ id: c.id, slug: c.slug, name: c.name, city: c.city, status: c.status, followers: c.followers, verifiedAt: c.verifiedAt?.toISOString() ?? null })),
    });
  }

  if (resource === 'events') {
    const events = await prisma.event.findMany({
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: { organizer: { select: { name: true, status: true } } },
      take: 80,
    });
    return NextResponse.json({
      events: events.map((e) => ({
        id: e.id, slug: e.slug, title: e.title, status: e.status, published: e.published, featured: e.featured,
        city: e.city, startAt: e.startAt.toISOString(), organizer: e.organizer.name, orgStatus: e.organizer.status,
        views: e.views, salesPaused: e.salesPaused,
      })),
    });
  }

  if (resource === 'orders') {
    const orders = await prisma.order.findMany({
      orderBy: { createdAt: 'desc' },
      include: { event: { select: { title: true } } },
      take: 100,
    });
    return NextResponse.json({
      orders: orders.map((o) => ({
        id: o.id, orderNo: o.orderNo, title: o.event.title, guestName: o.guestName, guestEmail: o.guestEmail,
        status: o.status, total: o.total, currency: o.currency, promoCode: o.promoCode, createdAt: o.createdAt.toISOString(),
      })),
    });
  }

  if (resource === 'payments') {
    const payments = await prisma.payment.findMany({
      orderBy: { createdAt: 'desc' },
      include: { order: { select: { orderNo: true } } },
      take: 100,
    });
    return NextResponse.json({
      payments: payments.map((p) => ({
        id: p.id, orderNo: p.order.orderNo, method: p.method, gateway: p.gateway, status: p.status, amount: p.amount,
        failureReason: p.failureReason, createdAt: p.createdAt.toISOString(),
      })),
    });
  }

  if (resource === 'refunds') {
    const refunds = await prisma.refund.findMany({
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: { order: { select: { orderNo: true, guestEmail: true } } },
      take: 60,
    });
    return NextResponse.json({
      refunds: refunds.map((r) => ({
        id: r.id, orderNo: r.order.orderNo, email: r.order.guestEmail, amount: r.amount, reason: r.reason,
        status: r.status, createdAt: r.createdAt.toISOString(),
      })),
    });
  }

  if (resource === 'settlements') {
    const settlements = await prisma.settlement.findMany({
      orderBy: [{ status: 'asc' }, { scheduledFor: 'asc' }],
      include: { event: { select: { title: true } }, organizer: { select: { name: true } } },
      take: 60,
    });
    return NextResponse.json({
      settlements: settlements.map((s) => ({
        id: s.id, title: s.event.title, organizer: s.organizer.name, gross: s.gross, net: s.net, status: s.status,
        holdReason: s.holdReason, scheduledFor: s.scheduledFor.toISOString(), paidAt: s.paidAt?.toISOString() ?? null,
        bankAccount: s.bankAccount,
      })),
    });
  }

  if (resource === 'ads') {
    const ads = await prisma.ad.findMany({
      orderBy: { createdAt: 'desc' },
      include: { event: { select: { title: true, slug: true } }, organizer: { select: { name: true } } },
    });
    return NextResponse.json({
      ads: ads.map((a) => ({
        id: a.id, kind: a.kind, title: a.title, subtitle: a.subtitle, active: a.active, priority: a.priority,
        impressions: a.impressions, clicks: a.clicks, eventSlug: a.event?.slug ?? null, organizerName: a.organizer?.name ?? null,
      })),
    });
  }

  if (resource === 'support') {
    const tickets = await prisma.supportTicket.findMany({ orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], take: 60 });
    return NextResponse.json({
      tickets: tickets.map((t) => ({
        id: t.id, ticketNo: t.ticketNo, email: t.email, subject: t.subject, category: t.category, status: t.status,
        priority: t.priority, createdAt: t.createdAt.toISOString(), replies: t.replies, body: t.body,
      })),
    });
  }

  if (resource === 'audit') {
    const logs = await prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 60, include: { actor: { select: { name: true } } } });
    return NextResponse.json({
      logs: logs.map((l) => ({ id: l.id, action: l.action, targetType: l.targetType, targetId: l.targetId, meta: l.meta, by: l.actor?.name ?? 'system', at: l.createdAt.toISOString() })),
    });
  }

  if (resource === 'settings') {
    const [fees, platform] = await Promise.all([
      prisma.setting.findUnique({ where: { key: 'fees' } }),
      prisma.setting.findUnique({ where: { key: 'platform' } }),
    ]);
    return NextResponse.json({
      fees: safeJson(fees?.value, { platformFeePct: 5, paymentFeePct: 2, gstPct: 18, minimumFee: 2000 }),
      platform: safeJson(platform?.value, { supportEmail: 'support@gatezero.dev', currency: 'INR', holdPeriodDays: 7 }),
    });
  }

  if (resource === 'promoters') {
    const promoters = await prisma.promoter.findMany({ orderBy: [{ status: 'asc' }, { createdAt: 'desc' }], include: { user: { select: { name: true, email: true } } }, take: 40 });
    return NextResponse.json({
      promoters: promoters.map((p) => ({
        id: p.id, name: p.user.name, email: p.user.email, status: p.status, bio: p.bio, payoutAccount: p.payoutAccount,
        totalEarned: p.totalEarned, totalPaid: p.totalPaid,
      })),
    });
  }

  if (resource === 'blog') {
    const posts = await prisma.blogPost.findMany({ orderBy: { createdAt: 'desc' } });
    return NextResponse.json({ posts: posts.map((p) => ({ id: p.id, slug: p.slug, title: p.title, category: p.category, published: p.published, excerpt: p.excerpt })) });
  }

  if (resource === 'export') {
    const kind = req.nextUrl.searchParams.get('kind') ?? 'orders';
    let csv = '';
    if (kind === 'orders') {
      const orders = await prisma.order.findMany({ where: { status: { in: ['PAID', 'REFUNDED', 'PARTIAL_REFUNDED'] } }, include: { event: { select: { title: true } } }, orderBy: { createdAt: 'desc' } });
      csv = toCsv(['OrderNo', 'Event', 'Buyer', 'Email', 'Status', 'Subtotal', 'PlatformFee', 'PaymentFee', 'GST', 'Total', 'Created'], orders.map((o) => [o.orderNo, o.event.title, o.guestName, o.guestEmail, o.status, o.subtotal, o.platformFee, o.paymentFee, o.gst, o.total, o.createdAt.toISOString()]));
    } else if (kind === 'revenue') {
      const byDate = await prisma.order.groupBy({ by: ['createdAt'], where: { status: 'PAID' }, _sum: { total: true, platformFee: true, paymentFee: true, gst: true } });
      csv = toCsv(['Date', 'Gross', 'Fees', 'GST', 'Net'], byDate.map((d) => [d.createdAt.toISOString().slice(0, 10), d._sum.total ?? 0, (d._sum.platformFee ?? 0) + (d._sum.paymentFee ?? 0), d._sum.gst ?? 0, (d._sum.total ?? 0) - (d._sum.platformFee ?? 0) - (d._sum.paymentFee ?? 0) - (d._sum.gst ?? 0)]));
    } else {
      const users = await prisma.user.findMany({ orderBy: { createdAt: 'desc' } });
      csv = toCsv(['Name', 'Email', 'Role', 'Status', 'Created'], users.map((u) => [u.name, u.email, u.role, u.status, u.createdAt.toISOString()]));
    }
    return new NextResponse(csv, { headers: { 'Content-Type': 'text/csv', 'Content-Disposition': `attachment; filename="gatezero-${kind}.csv"` } });
  }

  return NextResponse.json({ error: 'Unknown resource.' }, { status: 404 });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if ('error' in auth) return auth.error;
  const { session } = auth;
  const body = await req.json().catch(() => null);
  const resource = String(body?.resource ?? '');

  if (resource === 'announcement') {
    const title = String(body?.title ?? '').trim();
    const message = String(body?.message ?? '').trim();
    if (!title || !message) return NextResponse.json({ error: 'Title and message required.' }, { status: 422 });
    const role = String(body?.role ?? '');
    const count = await broadcast({ type: 'SYSTEM', title: `[ADMIN] ${title}`, body: message, link: body?.link || undefined, role: role || undefined });
    await audit(session.uid, 'ANNOUNCEMENT_SENT', 'Notification', null, { title, count });
    return NextResponse.json({ ok: true, count });
  }

  if (resource === 'ads') {
    const kind = String(body?.kind ?? 'BANNER');
    const title = String(body?.title ?? '').trim();
    if (!title) return NextResponse.json({ error: 'Title required.' }, { status: 422 });
    const ad = await prisma.ad.create({
      data: {
        kind: kind as never,
        title,
        subtitle: String(body?.subtitle ?? '') || null,
        eventId: String(body?.eventId ?? '') || null,
        city: String(body?.city ?? '') || null,
        priority: Number(body?.priority ?? 0) || 0,
        active: true,
        startsAt: body?.startsAt ? new Date(String(body.startsAt)) : new Date(),
        endsAt: body?.endsAt ? new Date(String(body.endsAt)) : addDays(new Date(), 30),
      },
    });
    await audit(session.uid, 'AD_CREATED', 'Ad', ad.id, { title });
    return NextResponse.json({ ok: true, id: ad.id });
  }

  if (resource === 'blog') {
    const title = String(body?.title ?? '').trim();
    const bodyText = String(body?.body ?? '').trim();
    if (!title || !bodyText) return NextResponse.json({ error: 'Title and body required.' }, { status: 422 });
    const slug = String(body?.slug ?? '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-') || title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60);
    const post = await prisma.blogPost.upsert({
      where: { slug },
      update: { title, body: bodyText, excerpt: String(body?.excerpt ?? '').slice(0, 200) || bodyText.slice(0, 160), category: String(body?.category ?? 'guides'), published: Boolean(body?.published) },
      create: { slug, title, body: bodyText, excerpt: String(body?.excerpt ?? '').slice(0, 200) || bodyText.slice(0, 160), category: String(body?.category ?? 'guides'), published: Boolean(body?.published) },
    });
    await audit(session.uid, 'BLOG_SAVED', 'BlogPost', post.id, { title });
    return NextResponse.json({ ok: true, slug: post.slug });
  }

  if (resource === 'coupon') {
    const code = String(body?.code ?? '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{3,24}$/.test(code)) return NextResponse.json({ error: 'Invalid code format.' }, { status: 422 });
    if (await prisma.promoCode.findUnique({ where: { code } })) return NextResponse.json({ error: 'Code exists.' }, { status: 409 });
    await prisma.promoCode.create({
      data: {
        code,
        type: String(body?.type ?? 'PERCENT') as never,
        value: Math.max(1, Number(body?.value ?? 10) || 1),
        scope: 'PLATFORM',
        maxUses: body?.maxUses ? Number(body.maxUses) : null,
        expiresAt: body?.expiresAt ? new Date(String(body.expiresAt)) : addDays(new Date(), 60),
        active: true,
      },
    });
    await audit(session.uid, 'PLATFORM_COUPON_CREATED', 'PromoCode', code);
    return NextResponse.json({ ok: true });
  }

  if (resource === 'settings') {
    await prisma.setting.upsert({
      where: { key: 'fees' },
      update: { value: JSON.stringify({ platformFeePct: Number(body?.platformFeePct ?? 5), paymentFeePct: Number(body?.paymentFeePct ?? 2), gstPct: Number(body?.gstPct ?? 18), minimumFee: Number(body?.minimumFee ?? 2000) }) },
      create: { key: 'fees', value: JSON.stringify({ platformFeePct: 5, paymentFeePct: 2, gstPct: 18, minimumFee: 2000 }) },
    });
    await prisma.setting.upsert({
      where: { key: 'platform' },
      update: { value: JSON.stringify({ supportEmail: String(body?.supportEmail ?? 'support@gatezero.dev'), currency: 'INR', holdPeriodDays: Number(body?.holdPeriodDays ?? 7) }) },
      create: { key: 'platform', value: JSON.stringify({ supportEmail: 'support@gatezero.dev', currency: 'INR', holdPeriodDays: 7 }) },
    });
    await audit(session.uid, 'SETTINGS_UPDATED', 'Setting', 'fees');
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unknown resource.' }, { status: 404 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin();
  if ('error' in auth) return auth.error;
  const { session } = auth;
  const body = await req.json().catch(() => null);
  const resource = String(body?.resource ?? '');
  const id = String(body?.id ?? '');
  const action = String(body?.action ?? '');

  if (!id) return NextResponse.json({ error: 'id required.' }, { status: 422 });

  if (resource === 'organizer') {
    const profile = await prisma.organizerProfile.findUnique({ where: { id }, include: { user: true } });
    if (!profile) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    if (action === 'approve') {
      await prisma.organizerProfile.update({ where: { id }, data: { status: 'APPROVED', verifiedAt: new Date(), rejectReason: null } });
      const ownedCompany = await prisma.company.findUnique({ where: { ownerId: profile.userId } });
      if (ownedCompany) await prisma.company.update({ where: { id: ownedCompany.id }, data: { status: 'VERIFIED', verifiedAt: new Date() } });
      await notify({ userId: profile.userId, type: 'APPROVAL', title: 'Organizer verified', body: 'Your verification was approved — you can publish events and receive payouts.', link: '/org' });
    } else if (action === 'reject') {
      await prisma.organizerProfile.update({ where: { id }, data: { status: 'REJECTED', rejectReason: String(body?.reason ?? 'Documents could not be verified.') } });
      await notify({ userId: profile.userId, type: 'APPROVAL', title: 'Verification needs attention', body: String(body?.reason ?? 'Your verification was rejected. Update your documents and resubmit.'), link: '/org/onboarding' });
    } else if (action === 'suspend') {
      await prisma.organizerProfile.update({ where: { id }, data: { status: 'SUSPENDED' } });
      await prisma.user.update({ where: { id: profile.userId }, data: { status: 'SUSPENDED' } });
    } else if (action === 'activate') {
      await prisma.organizerProfile.update({ where: { id }, data: { status: 'APPROVED' } });
      await prisma.user.update({ where: { id: profile.userId }, data: { status: 'ACTIVE' } });
    } else {
      return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
    }
    await audit(session.uid, `ORGANIZER_${action.toUpperCase()}`, 'OrganizerProfile', id);
    return NextResponse.json({ ok: true });
  }

  if (resource === 'company') {
    const company = await prisma.company.findUnique({ where: { id } });
    if (!company) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    if (action === 'verify') {
      await prisma.company.update({ where: { id }, data: { status: 'VERIFIED', verifiedAt: new Date() } });
    } else if (action === 'suspend') {
      await prisma.company.update({ where: { id }, data: { status: 'SUSPENDED' } });
      await prisma.event.updateMany({ where: { organizerId: id, status: 'APPROVED' }, data: { published: false } });
    } else if (action === 'restore') {
      await prisma.company.update({ where: { id }, data: { status: 'VERIFIED' } });
    } else {
      return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
    }
    await audit(session.uid, `COMPANY_${action.toUpperCase()}`, 'Company', id);
    return NextResponse.json({ ok: true });
  }

  if (resource === 'event') {
    const event = await prisma.event.findUnique({ where: { id }, include: { organizer: true } });
    if (!event) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    if (action === 'approve') {
      await prisma.event.update({ where: { id }, data: { status: 'APPROVED', published: true, publishedAt: new Date() } });
      const owner = await prisma.user.findUnique({ where: { id: event.organizerUserId } });
      if (owner) await notify({ userId: owner.id, type: 'APPROVAL', title: 'Event approved', body: `${event.title} is live — share it far and wide.`, link: `/event/${event.slug}` });
    } else if (action === 'reject') {
      await prisma.event.update({ where: { id }, data: { status: 'REJECTED', published: false } });
      const owner = await prisma.user.findUnique({ where: { id: event.organizerUserId } });
      if (owner) await notify({ userId: owner.id, type: 'APPROVAL', title: 'Event needs changes', body: `${event.title} was not approved: ${String(body?.reason ?? 'review the content policy.')}`, link: '/org' });
    } else if (action === 'suspend') {
      await prisma.event.update({ where: { id }, data: { published: false, salesPaused: true } });
    } else if (action === 'feature') {
      await prisma.event.update({ where: { id }, data: { featured: true, featuredCity: event.city } });
    } else if (action === 'unfeature') {
      await prisma.event.update({ where: { id }, data: { featured: false } });
    } else if (action === 'request-changes') {
      const owner = await prisma.user.findUnique({ where: { id: event.organizerUserId } });
      if (owner) await notify({ userId: owner.id, type: 'APPROVAL', title: 'Changes requested', body: `${event.title}: ${String(body?.reason ?? 'please review the listing.')}`, link: '/org' });
    } else {
      return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
    }
    await audit(session.uid, `EVENT_${action.toUpperCase()}`, 'Event', id, { reason: body?.reason });
    return NextResponse.json({ ok: true });
  }

  if (resource === 'user') {
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    if (action === 'suspend') {
      await prisma.user.update({ where: { id }, data: { status: 'SUSPENDED' } });
    } else if (action === 'activate') {
      await prisma.user.update({ where: { id }, data: { status: 'ACTIVE' } });
    } else if (action === 'role') {
      const role = String(body?.role ?? 'CUSTOMER');
      await prisma.user.update({ where: { id }, data: { role: role as never } });
    } else {
      return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
    }
    await audit(session.uid, `USER_${action.toUpperCase()}`, 'User', id);
    return NextResponse.json({ ok: true });
  }

  if (resource === 'refund') {
    const refund = await prisma.refund.findUnique({ where: { id }, include: { order: true } });
    if (!refund) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    if (action === 'process') {
      await prisma.refund.update({ where: { id }, data: { status: 'PROCESSED', processedBy: session.uid, processedAt: new Date() } });
      await prisma.order.update({ where: { id: refund.orderId }, data: { status: refund.amount >= refund.order.total ? 'REFUNDED' : 'PARTIAL_REFUNDED' } });
      await prisma.ticket.updateMany({ where: { orderId: refund.orderId, status: 'VALID' }, data: { status: 'REFUNDED' } });
      await prisma.payment.updateMany({ where: { orderId: refund.orderId, status: 'SUCCESS' }, data: { status: 'REFUNDED' } });
      if (refund.order.userId) {
        await notify({ userId: refund.order.userId, type: 'REFUND', title: 'Refund processed', body: `Your refund of ${(refund.amount / 100).toFixed(2)} has been processed.`, channels: ['EMAIL'] });
      }
    } else if (action === 'reject') {
      await prisma.refund.update({ where: { id }, data: { status: 'REJECTED', processedBy: session.uid, processedAt: new Date(), notes: String(body?.reason ?? '') } });
    } else {
      return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
    }
    await audit(session.uid, `REFUND_${action.toUpperCase()}`, 'Refund', id);
    return NextResponse.json({ ok: true });
  }

  if (resource === 'settlement') {
    const settlement = await prisma.settlement.findUnique({ where: { id }, include: { event: { include: { organizer: { include: { owner: true } } } } } });
    if (!settlement) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    if (action === 'hold') {
      await prisma.settlement.update({ where: { id }, data: { status: 'HELD', holdReason: String(body?.reason ?? 'Under review') } });
      await notify({ userId: settlement.event.organizer.ownerId, type: 'SETTLEMENT', title: 'Settlement on hold', body: `Your payout for ${settlement.event.title} is under review: ${String(body?.reason ?? '')}` });
    } else if (action === 'release') {
      await prisma.settlement.update({ where: { id }, data: { status: 'PENDING', holdReason: null } });
    } else if (action === 'pay') {
      await prisma.settlement.update({ where: { id }, data: { status: 'PAID', paidAt: new Date(), invoiceNo: `GZ-INV-${Date.now().toString(36).toUpperCase()}` } });
      await notify({ userId: settlement.event.organizer.ownerId, type: 'SETTLEMENT', title: 'Settlement paid', body: `${format(settlement.net)} settled to your bank account.` });
    } else {
      return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
    }
    await audit(session.uid, `SETTLEMENT_${action.toUpperCase()}`, 'Settlement', id);
    return NextResponse.json({ ok: true });
  }

  if (resource === 'promoter') {
    const promoter = await prisma.promoter.findUnique({ where: { id } });
    if (!promoter) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    if (action === 'approve') {
      await prisma.promoter.update({ where: { id }, data: { status: 'APPROVED' } });
      await notify({ userId: promoter.userId, type: 'APPROVAL', title: 'Promoter approved', body: 'You are live in the promoter network. Organizers can now issue you tracked codes.', link: '/promoter' });
    } else if (action === 'reject') {
      await prisma.promoter.update({ where: { id }, data: { status: 'REJECTED' } });
      await notify({ userId: promoter.userId, type: 'APPROVAL', title: 'Promoter application declined', body: String(body?.reason ?? 'Your application needs more detail — apply again.') });
    } else if (action === 'suspend') {
      await prisma.promoter.update({ where: { id }, data: { status: 'SUSPENDED' } });
    } else {
      return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
    }
    await audit(session.uid, `PROMOTER_${action.toUpperCase()}`, 'Promoter', id);
    return NextResponse.json({ ok: true });
  }

  if (resource === 'support') {
    const ticket = await prisma.supportTicket.findUnique({ where: { id } });
    if (!ticket) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    if (action === 'reply') {
      const replyBody = String(body?.reply ?? '').trim();
      if (!replyBody) return NextResponse.json({ error: 'Reply required.' }, { status: 422 });
      const replies = safeJson<{ from: string; body: string; at: string }[]>(ticket.replies, []);
      replies.push({ from: 'staff', body: replyBody, at: new Date().toISOString() });
      await prisma.supportTicket.update({ where: { id }, data: { replies: JSON.stringify(replies), status: 'IN_PROGRESS' } });
    } else if (action === 'close') {
      await prisma.supportTicket.update({ where: { id }, data: { status: 'RESOLVED' } });
    } else if (action === 'reopen') {
      await prisma.supportTicket.update({ where: { id }, data: { status: 'OPEN' } });
    } else {
      return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
    }
    await audit(session.uid, `SUPPORT_${action.toUpperCase()}`, 'SupportTicket', id);
    return NextResponse.json({ ok: true });
  }

  if (resource === 'ad') {
    const ad = await prisma.ad.findUnique({ where: { id } });
    if (!ad) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    await prisma.ad.update({ where: { id }, data: action === 'toggle' ? { active: !ad.active } : { active: false } });
    await audit(session.uid, `AD_${action.toUpperCase()}`, 'Ad', id);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unknown resource.' }, { status: 404 });
}

function format(paise: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(paise / 100);
}
