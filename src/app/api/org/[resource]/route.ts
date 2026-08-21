import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { notify } from '@/lib/notify';
import { slugify, makeTicketNo, toCsv, safeJson } from '@/lib/utils';
import { signTicketToken } from '@/lib/tickets';

// ============================================================
// Organizer API — dashboard stats, event lifecycle, attendees,
// refunds, promo codes, team, affiliates, comps, onboarding,
// exports and finance. All scoped to the user's company.
// ============================================================

export const runtime = 'nodejs';

async function requireCompany() {
  const session = await getSessionUser();
  if (!session) return { error: NextResponse.json({ error: 'Login required.' }, { status: 401 }) };
  const membership = session.user.memberships?.[0] ?? null;
  const company = session.user.company ?? membership?.company ?? null;
  if (!company) return { error: NextResponse.json({ error: 'No company profile found. Complete onboarding first.' }, { status: 403 }) };
  return { session, company };
}

export async function GET(req: NextRequest, ctx: { params: Promise<{ resource: string }> }) {
  const { resource } = await ctx.params;
  const auth = await requireCompany();
  if ('error' in auth) return auth.error;
  const { session, company } = auth;

  switch (resource) {
    case 'overview': {
      const now = new Date();
      const eventIds = (await prisma.event.findMany({ where: { organizerId: company.id }, select: { id: true } })).map((e) => e.id);
      const [events, orders, gross, pendingRefunds, upcomingSettlements, tickets, tracking, views] = await Promise.all([
        prisma.event.findMany({
          where: { organizerId: company.id },
          include: { ticketTypes: true },
          orderBy: { startAt: 'desc' },
        }),
        prisma.order.count({ where: { eventId: { in: eventIds }, status: 'PAID' } }),
        prisma.order.aggregate({ where: { eventId: { in: eventIds }, status: 'PAID' }, _sum: { subtotal: true, platformFee: true, paymentFee: true, gst: true } }),
        prisma.refund.findMany({
          where: { order: { eventId: { in: eventIds } }, status: { in: ['REQUESTED', 'APPROVED'] } },
          include: { order: { include: { event: true } } },
          orderBy: { createdAt: 'desc' },
        }),
        prisma.settlement.findMany({ where: { organizerId: company.id, status: { in: ['PENDING', 'HELD'] } }, include: { event: true }, orderBy: { scheduledFor: 'asc' } }),
        prisma.ticket.count({ where: { eventId: { in: eventIds } } }),
        prisma.trackingEvent.groupBy({ by: ['source'], where: { eventId: { in: eventIds } }, _count: { _all: true } }),
        prisma.event.aggregate({ where: { organizerId: company.id }, _sum: { views: true, checkoutStarts: true, checkoutCompletes: true } }),
      ]);
      const sold = await prisma.ticketType.aggregate({
        where: { eventId: { in: eventIds } },
        _sum: { quantity: true, remaining: true },
      });
      const byTier = await prisma.orderItem.groupBy({
        by: ['ticketTypeId'],
        where: { order: { eventId: { in: eventIds }, status: 'PAID' } },
        _sum: { qty: true, lineTotal: true },
      });
      const tiers = await prisma.ticketType.findMany({ where: { eventId: { in: eventIds } } });
      const byDate = await prisma.order.groupBy({
        by: ['createdAt'],
        where: { eventId: { in: eventIds }, status: 'PAID' },
        _sum: { total: true },
      });

      return NextResponse.json({
        stats: {
          gross: gross._sum.subtotal ?? 0,
          fees: (gross._sum.platformFee ?? 0) + (gross._sum.paymentFee ?? 0),
          gst: gross._sum.gst ?? 0,
          net: (gross._sum.subtotal ?? 0) - (gross._sum.platformFee ?? 0) - (gross._sum.paymentFee ?? 0) - (gross._sum.gst ?? 0),
          orders,
          ticketsSold: (sold._sum.quantity ?? 0) - (sold._sum.remaining ?? 0),
          remaining: sold._sum.remaining ?? 0,
          views: views._sum.views ?? 0,
          checkoutStarts: views._sum.checkoutStarts ?? 0,
          checkoutCompletes: views._sum.checkoutCompletes ?? 0,
        },
        events: events.map((e) => ({
          id: e.id, slug: e.slug, title: e.title, status: e.status, published: e.published, salesPaused: e.salesPaused,
          featured: e.featured, startAt: e.startAt.toISOString(), views: e.views,
          capacity: e.ticketTypes.reduce((s, t) => s + t.quantity, 0),
          remaining: e.ticketTypes.reduce((s, t) => s + t.remaining, 0),
          sold: e.ticketTypes.reduce((s, t) => s + t.quantity - t.remaining, 0),
        })),
        refunds: pendingRefunds.map((r) => ({
          id: r.id, orderNo: r.order.orderNo, title: r.order.event.title, amount: r.amount, currency: r.order.currency,
          status: r.status, reason: r.reason, createdAt: r.createdAt.toISOString(), orderId: r.orderId,
        })),
        settlements: upcomingSettlements.map((s) => ({
          id: s.id, title: s.event.title, net: s.net, status: s.status, scheduledFor: s.scheduledFor.toISOString(),
        })),
        traffic: tracking.map((t) => ({ source: t.source ?? 'unknown', count: t._count._all })),
        byTier: byTier.map((b) => {
          const t = tiers.find((x) => x.id === b.ticketTypeId);
          return { name: t?.name ?? '?', event: '', qty: b._sum.qty ?? 0, revenue: b._sum.lineTotal ?? 0 };
        }),
        byDate: byDate
          .map((d) => ({ date: d.createdAt.toISOString().slice(0, 10), total: d._sum.total ?? 0 }))
          .sort((a, b) => a.date.localeCompare(b.date))
          .slice(-30),
        totalTickets: tickets,
      });
    }

    case 'events': {
      const events = await prisma.event.findMany({
        where: { organizerId: company.id },
        include: { ticketTypes: true, _count: { select: { orders: true } } },
        orderBy: { createdAt: 'desc' },
      });
      return NextResponse.json({
        events: events.map((e) => ({
          id: e.id, slug: e.slug, title: e.title, status: e.status, published: e.published, salesPaused: e.salesPaused,
          startAt: e.startAt.toISOString(), city: e.city, category: e.category,
          capacity: e.ticketTypes.reduce((s, t) => s + t.quantity, 0),
          remaining: e.ticketTypes.reduce((s, t) => s + t.remaining, 0),
          orders: e._count.orders,
        })),
      });
    }

    case 'attendees': {
      const eventId = req.nextUrl.searchParams.get('eventId');
      if (!eventId) return NextResponse.json({ error: 'eventId required' }, { status: 422 });
      const event = await prisma.event.findUnique({ where: { id: eventId } });
      if (!event || event.organizerId !== company.id) return NextResponse.json({ error: 'Not your event.' }, { status: 403 });
      const [attendees, tierRows] = await Promise.all([
        prisma.attendee.findMany({
          where: { order: { eventId, status: { in: ['PAID', 'REFUNDED', 'PARTIAL_REFUNDED'] } } },
          include: { tickets: true, ticketType: true, order: { select: { orderNo: true, status: true } } },
          orderBy: { order: { createdAt: 'asc' } },
        }),
        prisma.ticketType.findMany({ where: { eventId }, select: { id: true, name: true }, orderBy: { sortOrder: 'asc' } }),
      ]);
      return NextResponse.json({
        tiers: tierRows,
        attendees: attendees.map((a) => ({
          id: a.id, name: a.name, email: a.email, phone: a.phone, qty: a.qty,
          tier: a.ticketType.name, orderNo: a.order.orderNo, answers: a.answers,
          checkedIn: a.tickets.filter((t) => t.status === 'USED').length,
          tickets: a.tickets.length,
        })),
      });
    }

    case 'promos': {
      const promos = await prisma.promoCode.findMany({
        where: { OR: [{ organizerId: company.id }, { scope: 'PLATFORM' }] },
        orderBy: { createdAt: 'desc' },
        include: { event: { select: { title: true } }, affiliate: { include: { user: { select: { name: true } } } } },
      });
      const usage = await prisma.order.groupBy({
        by: ['promoCodeId'],
        where: { promoCodeId: { not: null } },
        _sum: { discount: true, subtotal: true },
        _count: { _all: true },
      });
      return NextResponse.json({
        promos: promos.map((p) => {
          const u = usage.find((x) => x.promoCodeId === p.id);
          return {
            id: p.id, code: p.code, type: p.type, value: p.value, scope: p.scope, active: p.active,
            usedCount: p.usedCount, maxUses: p.maxUses, expiresAt: p.expiresAt?.toISOString() ?? null,
            eventTitle: p.event?.title ?? null, affiliateName: p.affiliate?.user.name ?? null,
            revenue: u?._sum.subtotal ?? 0, discounts: u?._sum.discount ?? 0, orders: u?._count._all ?? 0,
          };
        }),
      });
    }

    case 'team': {
      const members = await prisma.companyMember.findMany({ where: { companyId: company.id }, include: { user: true } });
      return NextResponse.json({
        members: members.map((m) => ({ id: m.id, name: m.user.name, email: m.user.email, role: m.role, createdAt: m.createdAt.toISOString() })),
      });
    }

    case 'affiliates': {
      const links = await prisma.promoCode.findMany({
        where: { organizerId: company.id, affiliateId: { not: null } },
        include: { affiliate: { include: { user: true } }, event: { select: { title: true } } },
        orderBy: { createdAt: 'desc' },
      });
      const commissions = await prisma.commission.findMany({
        where: { event: { organizerId: company.id } },
        include: { event: { select: { title: true } }, promoter: { include: { user: { select: { name: true } } } } },
        orderBy: { createdAt: 'desc' },
      });
      return NextResponse.json({
        links: links.map((l) => ({
          id: l.id, code: l.code, promoter: l.affiliate?.user.name ?? '?',
          eventTitle: l.event?.title ?? null,
          usedCount: l.usedCount, commission: `${l.commissionType === 'FIXED' ? '₹' : ''}${l.commissionValue}${l.commissionType === 'PERCENT' ? '%' : ''}`,
        })),
        commissions: commissions.map((c) => ({
          id: c.id, promoter: c.promoter?.user.name ?? '?', event: c.event?.title ?? '?',
          amount: c.amount, status: c.status, createdAt: c.createdAt.toISOString(),
        })),
      });
    }

    case 'finance': {
      const settlements = await prisma.settlement.findMany({
        where: { organizerId: company.id },
        include: { event: { select: { title: true, slug: true, startAt: true } } },
        orderBy: { scheduledFor: 'desc' },
      });
      const transactions = await prisma.order.findMany({
        where: { event: { organizerId: company.id }, status: { in: ['PAID', 'REFUNDED', 'PARTIAL_REFUNDED'] } },
        include: { event: { select: { title: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return NextResponse.json({
        settlements: settlements.map((s) => ({
          id: s.id, title: s.event.title, gross: s.gross, platformFee: s.platformFee, paymentFee: s.paymentFee,
          tax: s.tax, refunds: s.refunds, net: s.net, status: s.status, scheduledFor: s.scheduledFor.toISOString(),
          paidAt: s.paidAt?.toISOString() ?? null, invoiceNo: s.invoiceNo, bankAccount: s.bankAccount, eventSlug: s.event.slug,
        })),
        transactions: transactions.map((t) => ({
          orderNo: t.orderNo, title: t.event.title, gross: t.subtotal, fees: t.platformFee + t.paymentFee, gst: t.gst,
          refund: t.status === 'REFUNDED' ? t.total : 0, net: t.status === 'REFUNDED' ? 0 : t.subtotal - t.platformFee - t.paymentFee - t.gst,
          status: t.status, createdAt: t.createdAt.toISOString(), currency: t.currency,
        })),
      });
    }

    case 'export-attendees': {
      const eventId = req.nextUrl.searchParams.get('eventId');
      const event = eventId ? await prisma.event.findUnique({ where: { id: eventId } }) : null;
      if (!eventId || !event) return NextResponse.json({ error: 'eventId required' }, { status: 422 });
      const attendees = await prisma.attendee.findMany({
        where: { order: { eventId, status: { in: ['PAID', 'REFUNDED', 'PARTIAL_REFUNDED'] } } },
        include: { tickets: true, ticketType: true },
      });
      const csv = toCsv(
        ['Name', 'Email', 'Phone', 'Tier', 'Tickets', 'CheckedIn', 'Answers'],
        attendees.map((a) => [a.name, a.email ?? '', a.phone ?? '', a.ticketType.name, a.qty, a.tickets.filter((t) => t.status === 'USED').length, safeJson(a.answers, {}) as never]),
      );
      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="attendees-${event.slug}.csv"`,
        },
      });
    }

    case 'export-orders': {
      const orders = await prisma.order.findMany({
        where: { event: { organizerId: company.id }, status: { in: ['PAID', 'REFUNDED', 'PARTIAL_REFUNDED'] } },
        include: { event: { select: { title: true } } },
      });
      const csv = toCsv(
        ['OrderNo', 'Event', 'Buyer', 'Email', 'Status', 'Subtotal', 'Fees', 'GST', 'Total', 'Created'],
        orders.map((o) => [o.orderNo, o.event.title, o.guestName, o.guestEmail, o.status, o.subtotal, o.platformFee + o.paymentFee, o.gst, o.total, o.createdAt.toISOString()]),
      );
      return new NextResponse(csv, {
        headers: { 'Content-Type': 'text/csv', 'Content-Disposition': `attachment; filename="orders-${company.slug}.csv"` },
      });
    }

    default:
      return NextResponse.json({ error: 'Unknown resource.' }, { status: 404 });
  }
}

// ---------- mutations ----------

export async function POST(req: NextRequest, ctx: { params: Promise<{ resource: string }> }) {
  const { resource } = await ctx.params;
  const auth = await requireCompany();
  if ('error' in auth) return auth.error;
  const { session, company } = auth;
  const body = await req.json().catch(() => null);

  switch (resource) {
    case 'onboarding': {
      const profile = await prisma.organizerProfile.upsert({
        where: { userId: session.uid },
        update: {
          type: (body?.type ?? 'COMPANY') as never,
          legalName: String(body?.legalName ?? '').slice(0, 200),
          pan: String(body?.pan ?? '').toUpperCase().slice(0, 20) || null,
          gstin: String(body?.gstin ?? '').toUpperCase().slice(0, 20) || null,
          bankName: String(body?.bankName ?? '').slice(0, 100) || null,
          bankAccount: String(body?.bankAccount ?? '').slice(-4).padStart(4, '•') || null,
          bankIfsc: String(body?.bankIfsc ?? '').toUpperCase().slice(0, 20) || null,
          address: String(body?.address ?? '').slice(0, 300) || null,
          city: String(body?.city ?? '').toLowerCase().slice(0, 60) || null,
          status: 'PENDING',
          submittedAt: new Date(),
        },
        create: {
          userId: session.uid,
          type: (body?.type ?? 'COMPANY') as never,
          legalName: String(body?.legalName ?? '').slice(0, 200),
          pan: String(body?.pan ?? '').toUpperCase().slice(0, 20) || null,
          gstin: String(body?.gstin ?? '').toUpperCase().slice(0, 20) || null,
          bankName: String(body?.bankName ?? '').slice(0, 100) || null,
          bankAccount: String(body?.bankAccount ?? '').slice(-4).padStart(4, '•') || null,
          bankIfsc: String(body?.bankIfsc ?? '').toUpperCase().slice(0, 20) || null,
          address: String(body?.address ?? '').slice(0, 300) || null,
          city: String(body?.city ?? '').toLowerCase().slice(0, 60) || null,
          status: 'PENDING',
          submittedAt: new Date(),
        },
      });

      // create / update the public company profile
      const slug = body?.companySlug ? slugify(String(body.companySlug)) : company.slug;
      const uniqueSlug = slug || slugify(body?.companyName ?? body?.legalName ?? 'organizer');
      await prisma.company.upsert({
        where: { slug: uniqueSlug },
        update: {
          name: String(body?.companyName ?? body?.legalName ?? '').slice(0, 160),
          tagline: String(body?.tagline ?? '').slice(0, 200) || null,
          description: String(body?.description ?? '').slice(0, 2000) || null,
          city: String(body?.city ?? '').toLowerCase().slice(0, 60),
          categories: JSON.stringify(Array.isArray(body?.categories) ? body.categories : []),
          logoGlyph: String(body?.logoGlyph ?? '◆').slice(0, 4),
        },
        create: {
          slug: uniqueSlug,
          name: String(body?.companyName ?? body?.legalName ?? 'Organizer').slice(0, 160),
          tagline: String(body?.tagline ?? '').slice(0, 200) || null,
          description: String(body?.description ?? '').slice(0, 2000) || null,
          city: String(body?.city ?? '').toLowerCase().slice(0, 60),
          categories: JSON.stringify(Array.isArray(body?.categories) ? body.categories : []),
          logoGlyph: String(body?.logoGlyph ?? '◆').slice(0, 4),
          ownerId: session.uid,
          status: 'UNVERIFIED',
        },
      });

      if (body?.agreement) {
        await prisma.organizerProfile.update({ where: { id: profile.id }, data: { agreementAt: new Date() } });
      }

      await audit(session.uid, 'ONBOARDING_SUBMITTED', 'OrganizerProfile', profile.id);
      // notify admins
      const admins = await prisma.user.findMany({ where: { role: { in: ['ADMIN', 'SUPERADMIN'] } }, select: { id: true } });
      for (const a of admins) {
        await notify({
          userId: a.id,
          type: 'APPROVAL',
          title: 'New organizer verification pending',
          body: `${body?.legalName ?? body?.companyName ?? 'An organizer'} submitted KYC documents for review.`,
          link: '/admin',
        });
      }
      return NextResponse.json({ ok: true, status: profile.status, companySlug: uniqueSlug });
    }

    case 'events': {
      // create / update event
      const id = String(body?.id ?? '');
      const data = {
        title: String(body?.title ?? '').slice(0, 160),
        category: String(body?.category ?? 'music'),
        subcategory: String(body?.subcategory ?? '').slice(0, 60) || '',
        tags: JSON.stringify(Array.isArray(body?.tags) ? body.tags : []),
        summary: String(body?.summary ?? '').slice(0, 300),
        description: String(body?.description ?? ''),
        language: String(body?.language ?? 'en'),
        city: String(body?.city ?? '').toLowerCase(),
        venueName: String(body?.venueName ?? '').slice(0, 160),
        venueAddress: String(body?.venueAddress ?? '').slice(0, 300),
        venueLat: Number(body?.venueLat ?? 0) || 0,
        venueLng: Number(body?.venueLng ?? 0) || 0,
        format: (body?.format ?? 'PHYSICAL') as never,
        venueType: (body?.venueType ?? 'INDOOR') as never,
        secretLocation: Boolean(body?.secretLocation),
        startAt: new Date(String(body?.startAt ?? '')),
        endAt: new Date(String(body?.endAt ?? '')),
        doorsAt: body?.doorsAt ? new Date(String(body.doorsAt)) : null,
        minAge: Number(body?.minAge ?? 0) || 0,
        dressCode: String(body?.dressCode ?? ''),
        entryPolicy: String(body?.entryPolicy ?? ''),
        phonePolicy: String(body?.phonePolicy ?? ''),
        refundPolicy: String(body?.refundPolicy ?? ''),
        safety: String(body?.safety ?? ''),
        lineup: JSON.stringify(Array.isArray(body?.lineup) ? body.lineup : []),
        schedule: JSON.stringify(Array.isArray(body?.schedule) ? body.schedule : []),
        faqs: JSON.stringify(Array.isArray(body?.faqs) ? body.faqs : []),
        customFields: JSON.stringify(Array.isArray(body?.customFields) ? body.customFields : []),
        consentFields: JSON.stringify(Array.isArray(body?.consentFields) ? body.consentFields : []),
      };

      if (!data.title || !data.city || !data.venueName || !data.startAt || !data.endAt || isNaN(data.startAt.getTime()) || isNaN(data.endAt.getTime())) {
        return NextResponse.json({ error: 'Title, city, venue, start and end time are required.' }, { status: 422 });
      }
      if (data.startAt >= data.endAt) return NextResponse.json({ error: 'End time must be after start time.' }, { status: 422 });

      const tiers = Array.isArray(body?.tiers) ? body.tiers : [];
      if (tiers.length === 0) return NextResponse.json({ error: 'Add at least one ticket type.' }, { status: 422 });

      let event;
      if (id) {
        const existing = await prisma.event.findUnique({ where: { id } });
        if (!existing || existing.organizerId !== company.id) return NextResponse.json({ error: 'Event not found.' }, { status: 404 });
        event = await prisma.event.update({ where: { id }, data });
        // replace tiers only when explicitly provided with ids absent (re-create)
        await prisma.ticketType.deleteMany({ where: { eventId: id } });
      } else {
        let slug = slugify(data.title);
        const clash = await prisma.event.findUnique({ where: { slug } });
        if (clash) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
        const status = body?.publish === true ? 'PENDING' : 'DRAFT';
        event = await prisma.event.create({
          data: {
            ...data,
            slug,
            status: status as never,
            published: false,
            organizerId: company.id,
            organizerUserId: session.uid,
          },
        });
      }

      for (let i = 0; i < tiers.length; i++) {
        const t = tiers[i];
        const qty = Math.max(1, Number(t.quantity ?? 10) || 10);
        await prisma.ticketType.create({
          data: {
            eventId: event.id,
            name: String(t.name ?? `Tier ${i + 1}`).slice(0, 120),
            description: String(t.description ?? '').slice(0, 400) || null,
            kind: (t.kind ?? 'GENERAL') as never,
            price: Math.max(0, Math.round(Number(t.price ?? 0) * 100)),
            currency: String(t.currency ?? 'INR'),
            quantity: qty,
            remaining: qty,
            minOrder: Math.max(1, Number(t.minOrder ?? 1) || 1),
            maxOrder: Math.max(1, Number(t.maxOrder ?? 10) || 10),
            perUserLimit: Math.max(1, Number(t.perUserLimit ?? 10) || 10),
            visible: t.visible !== false,
            accessCode: String(t.accessCode ?? '').toUpperCase().slice(0, 20) || null,
            hiddenLink: Boolean(t.hiddenLink),
            refundable: t.refundable !== false,
            addon: Boolean(t.addon),
            sortOrder: i,
            salesStart: t.salesStart ? new Date(String(t.salesStart)) : null,
            salesEnd: t.salesEnd ? new Date(String(t.salesEnd)) : new Date(data.endAt),
          },
        });
      }

      if (body?.publish === true) {
        await prisma.event.update({ where: { id: event.id }, data: { status: 'PENDING' } });
        const admins = await prisma.user.findMany({ where: { role: { in: ['ADMIN', 'SUPERADMIN'] } }, select: { id: true } });
        for (const a of admins) {
          await notify({ userId: a.id, type: 'APPROVAL', title: 'Event pending approval', body: `${event.title} submitted by ${company.name}.`, link: '/admin' });
        }
      }

      await audit(session.uid, id ? 'EVENT_UPDATED' : 'EVENT_CREATED', 'Event', event.id, { title: event.title });
      return NextResponse.json({ ok: true, id: event.id, slug: event.slug });
    }

    case 'duplicate-event': {
      const id = String(body?.id ?? '');
      const src = await prisma.event.findUnique({ where: { id }, include: { ticketTypes: true } });
      if (!src || src.organizerId !== company.id) return NextResponse.json({ error: 'Event not found.' }, { status: 404 });
      let slug = `${src.slug}-copy`;
      if (await prisma.event.findUnique({ where: { slug } })) slug = `${slug}-${Math.random().toString(36).slice(2, 5)}`;
      const copy = await prisma.event.create({
        data: {
          slug, title: `${src.title} (Copy)`, category: src.category, subcategory: src.subcategory,
          tags: src.tags, summary: src.summary, description: src.description, language: src.language,
          city: src.city, venueName: src.venueName, venueAddress: src.venueAddress,
          venueLat: src.venueLat, venueLng: src.venueLng, format: src.format, venueType: src.venueType,
          minAge: src.minAge, dressCode: src.dressCode, entryPolicy: src.entryPolicy, phonePolicy: src.phonePolicy,
          refundPolicy: src.refundPolicy, safety: src.safety, lineup: src.lineup, schedule: src.schedule, faqs: src.faqs,
          customFields: src.customFields, consentFields: src.consentFields,
          startAt: src.startAt, endAt: src.endAt, status: 'DRAFT', published: false,
          organizerId: company.id, organizerUserId: session.uid,
        },
      });
      for (const t of src.ticketTypes) {
        await prisma.ticketType.create({
          data: {
            eventId: copy.id, name: t.name, description: t.description, kind: t.kind, price: t.price,
            currency: t.currency, quantity: t.quantity, remaining: t.quantity, minOrder: t.minOrder,
            maxOrder: t.maxOrder, perUserLimit: t.perUserLimit, visible: t.visible, accessCode: t.accessCode,
            hiddenLink: t.hiddenLink, refundable: t.refundable, addon: t.addon, sortOrder: t.sortOrder,
          },
        });
      }
      await audit(session.uid, 'EVENT_DUPLICATED', 'Event', copy.id);
      return NextResponse.json({ ok: true, id: copy.id });
    }

    case 'comps': {
      // issue complimentary tickets
      const eventId = String(body?.eventId ?? '');
      const tierId = String(body?.tierId ?? '');
      const qty = Math.min(50, Math.max(1, Number(body?.qty ?? 1) || 1));
      const names = Array.isArray(body?.names) ? body.names.map((n: unknown) => String(n).slice(0, 120)) : [];
      const event = await prisma.event.findUnique({ where: { id: eventId } });
      if (!event || event.organizerId !== company.id) return NextResponse.json({ error: 'Event not found.' }, { status: 404 });
      const tier = await prisma.ticketType.findUnique({ where: { id: tierId } });
      if (!tier || tier.eventId !== eventId) return NextResponse.json({ error: 'Tier not found.' }, { status: 404 });

      const order = await prisma.order.create({
        data: {
          orderNo: `GZ-COMP-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
          userId: null,
          guestEmail: 'comps@gatezero.dev',
          guestName: company.name,
          eventId,
          status: 'PAID',
          subtotal: 0, discount: 0, platformFee: 0, paymentFee: 0, gst: 0, total: 0,
          paidAt: new Date(),
          items: { create: [{ ticketTypeId: tierId, qty, unitPrice: 0, lineTotal: 0 }] },
        },
      });
      const attendee = await prisma.attendee.create({
        data: { orderId: order.id, ticketTypeId: tierId, name: names[0] ?? 'Complimentary Guest', qty, answers: '{}' },
      });
      const created: string[] = [];
      for (let i = 0; i < qty; i++) {
        const ticket = await prisma.ticket.create({
          data: {
            ticketNo: makeTicketNo(), orderId: order.id, eventId, attendeeId: attendee.id, ticketTypeId: tierId,
            qrToken: '', status: 'VALID',
          },
        });
        await prisma.ticket.update({ where: { id: ticket.id }, data: { qrToken: signTicketToken(ticket.id) } });
        created.push(ticket.ticketNo);
      }
      await audit(session.uid, 'COMP_TICKETS_ISSUED', 'Event', eventId, { qty });
      return NextResponse.json({ ok: true, tickets: created });
    }

    case 'promos': {
      const code = String(body?.code ?? '').trim().toUpperCase();
      const type = String(body?.type ?? 'PERCENT');
      const value = Math.max(0, Number(body?.value ?? 0) || 0);
      const eventId = String(body?.eventId ?? '') || null;
      const maxUses = body?.maxUses ? Math.max(1, Number(body.maxUses)) : null;
      const expiresAt = body?.expiresAt ? new Date(String(body.expiresAt)) : null;
      if (!/^[A-Z0-9-]{3,24}$/.test(code)) return NextResponse.json({ error: 'Code must be 3-24 chars (A-Z, 0-9, -).' }, { status: 422 });
      if (value <= 0) return NextResponse.json({ error: 'Value must be positive.' }, { status: 422 });
      if (type === 'PERCENT' && value > 90) return NextResponse.json({ error: 'Percent discounts cap at 90%.' }, { status: 422 });
      const exists = await prisma.promoCode.findUnique({ where: { code } });
      if (exists) return NextResponse.json({ error: 'Code already exists.' }, { status: 409 });
      await prisma.promoCode.create({
        data: {
          code, type: type as never, value, scope: eventId ? 'EVENT' : 'PLATFORM',
          eventId, organizerId: company.id, maxUses, expiresAt, active: true,
          commissionType: body?.commissionType ?? null, commissionValue: body?.commissionValue ?? null,
        },
      });
      await audit(session.uid, 'PROMO_CREATED', 'PromoCode', code);
      return NextResponse.json({ ok: true });
    }

    case 'team': {
      const email = String(body?.email ?? '').trim().toLowerCase();
      const role = String(body?.role ?? 'STAFF');
      const user = await prisma.user.findUnique({ where: { email } });
      if (!user) return NextResponse.json({ error: 'No account with that email. Ask them to sign up first.' }, { status: 404 });
      if (user.role === 'CUSTOMER') {
        await prisma.user.update({ where: { id: user.id }, data: { role: 'TEAM' } });
      }
      await prisma.companyMember.upsert({
        where: { companyId_userId: { companyId: company.id, userId: user.id } },
        update: { role: role as never },
        create: { companyId: company.id, userId: user.id, role: role as never },
      });
      await notify({ userId: user.id, type: 'SYSTEM', title: 'Added to company', body: `You are now a ${role.toLowerCase()} of ${company.name}.`, link: '/org' });
      await audit(session.uid, 'TEAM_MEMBER_ADDED', 'Company', company.id, { email, role });
      return NextResponse.json({ ok: true });
    }

    default:
      return NextResponse.json({ error: 'Unknown resource.' }, { status: 404 });
  }
}

export async function DELETE(req: NextRequest, ctx: { params: Promise<{ resource: string }> }) {
  const { resource } = await ctx.params;
  const auth = await requireCompany();
  if ('error' in auth) return auth.error;
  const { session, company } = auth;

  if (resource === 'promos' || resource === 'team' || resource === 'events') {
    const id = String(req.nextUrl.searchParams.get('id') ?? '');
    if (!id) return NextResponse.json({ error: 'id required' }, { status: 422 });
    if (resource === 'promos') {
      const promo = await prisma.promoCode.findUnique({ where: { id } });
      if (!promo || promo.organizerId !== company.id) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
      await prisma.promoCode.delete({ where: { id } });
    } else if (resource === 'team') {
      const member = await prisma.companyMember.findUnique({ where: { id } });
      if (!member || member.companyId !== company.id) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
      await prisma.companyMember.delete({ where: { id } });
    } else {
      const event = await prisma.event.findUnique({ where: { id } });
      if (!event || event.organizerId !== company.id) return NextResponse.json({ error: 'Not found.' }, { status: 404 });
      await prisma.event.delete({ where: { id } });
    }
    await audit(session.uid, `${resource.toUpperCase()}_DELETED`, 'id', id);
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json({ error: 'Unknown resource.' }, { status: 404 });
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ resource: string }> }) {
  const { resource } = await ctx.params;
  const auth = await requireCompany();
  if ('error' in auth) return auth.error;
  const { session, company } = auth;
  const body = await req.json().catch(() => null);

  if (resource === 'events') {
    const id = String(body?.id ?? '');
    const action = String(body?.action ?? '');
    const event = await prisma.event.findUnique({ where: { id } });
    if (!event || event.organizerId !== company.id) return NextResponse.json({ error: 'Event not found.' }, { status: 404 });

    if (action === 'publish') {
      await prisma.event.update({ where: { id }, data: { status: 'PENDING' } });
      const admins = await prisma.user.findMany({ where: { role: { in: ['ADMIN', 'SUPERADMIN'] } }, select: { id: true } });
      for (const a of admins) await notify({ userId: a.id, type: 'APPROVAL', title: 'Event pending approval', body: `${event.title} by ${company.name}.`, link: '/admin' });
    } else if (action === 'unpublish') {
      await prisma.event.update({ where: { id }, data: { published: false, status: 'DRAFT' } });
    } else if (action === 'pause') {
      await prisma.event.update({ where: { id }, data: { salesPaused: true } });
    } else if (action === 'resume') {
      await prisma.event.update({ where: { id }, data: { salesPaused: false } });
    } else if (action === 'cancel') {
      // auto-refund paid orders
      const orders = await prisma.order.findMany({ where: { eventId: id, status: 'PAID' } });
      for (const o of orders) {
        await prisma.refund.create({ data: { orderId: o.id, amount: o.total, reason: 'Event cancelled by organizer — automatic refund.', status: 'PROCESSED', requestedBy: session.uid, processedBy: session.uid, processedAt: new Date() } });
        await prisma.order.update({ where: { id: o.id }, data: { status: 'REFUNDED' } });
        await prisma.ticket.updateMany({ where: { orderId: o.id, status: 'VALID' }, data: { status: 'REFUNDED' } });
        if (o.userId) {
          await notify({ userId: o.userId, type: 'REFUND', title: 'Event cancelled — full refund', body: `${event.title} was cancelled. 100% of your payment including fees is refunded.`, channels: ['EMAIL'] });
        }
      }
      await prisma.event.update({ where: { id }, data: { status: 'CANCELLED', published: false, salesPaused: true } });
    } else if (action === 'refund') {
      const orderId = String(body?.orderId ?? '');
      const amount = Math.max(0, Number(body?.amount ?? 0) || 0);
      const reason = String(body?.reason ?? 'Refunded by organizer');
      const order = await prisma.order.findUnique({ where: { id: orderId } });
      if (!order || order.eventId !== id) return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
      if (!['PAID'].includes(order.status)) return NextResponse.json({ error: 'Order cannot be refunded.' }, { status: 409 });
      const refundAmount = amount > 0 ? Math.min(amount, order.total) : order.total;
      await prisma.refund.create({
        data: { orderId: order.id, amount: refundAmount, reason, status: 'PROCESSED', requestedBy: session.uid, processedBy: session.uid, processedAt: new Date() },
      });
      await prisma.order.update({ where: { id: order.id }, data: { status: refundAmount >= order.total ? 'REFUNDED' : 'PARTIAL_REFUNDED' } });
      await prisma.ticket.updateMany({ where: { orderId: order.id, status: 'VALID' }, data: { status: 'REFUNDED' } });
      if (order.userId) {
        await notify({ userId: order.userId, type: 'REFUND', title: 'Refund processed', body: `${formatTitle(event.title)} — your refund of ${refundAmount / 100} is on its way (5-7 business days).`, channels: ['EMAIL'] });
      }
    } else {
      return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
    }
    await audit(session.uid, `EVENT_${action.toUpperCase()}`, 'Event', id);
    return NextResponse.json({ ok: true });
  }

  if (resource === 'refunds') {
    const id = String(body?.id ?? '');
    const action = String(body?.action ?? 'approve');
    const refund = await prisma.refund.findUnique({ where: { id }, include: { order: { include: { event: true } } } });
    if (!refund) return NextResponse.json({ error: 'Refund not found.' }, { status: 404 });
    const event = await prisma.event.findUnique({ where: { id: refund.order.eventId } });
    if (!event || event.organizerId !== company.id) return NextResponse.json({ error: 'Not your event.' }, { status: 403 });
    if (action === 'approve') {
      await prisma.refund.update({ where: { id }, data: { status: 'PROCESSED', processedBy: session.uid, processedAt: new Date() } });
      await prisma.order.update({ where: { id: refund.order.id }, data: { status: refund.amount >= refund.order.total ? 'REFUNDED' : 'PARTIAL_REFUNDED' } });
      await prisma.ticket.updateMany({ where: { orderId: refund.order.id, status: 'VALID' }, data: { status: 'REFUNDED' } });
      if (refund.order.userId) {
        await notify({ userId: refund.order.userId, type: 'REFUND', title: 'Refund approved', body: `${refund.order.event.title} — refund approved and sent to your bank.`, channels: ['EMAIL'] });
      }
    } else {
      await prisma.refund.update({ where: { id }, data: { status: 'REJECTED', processedBy: session.uid, processedAt: new Date(), notes: String(body?.notes ?? '') || null } });
      if (refund.order.userId) {
        await notify({ userId: refund.order.userId, type: 'REFUND', title: 'Refund request declined', body: `${refund.order.event.title} — the organizer declined the refund request.` });
      }
    }
    await audit(session.uid, `REFUND_${action.toUpperCase()}`, 'Refund', id);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unknown resource.' }, { status: 404 });
}

function formatTitle(t: string) {
  return t.length > 40 ? t.slice(0, 40) + '…' : t;
}
