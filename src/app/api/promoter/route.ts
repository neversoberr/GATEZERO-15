import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { audit } from '@/lib/audit';
import { notify } from '@/lib/notify';
import { toCsv } from '@/lib/utils';

// ============================================================
// Promoter API — apply, dashboard stats, links, payouts.
// ============================================================

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: 'Login required.' }, { status: 401 });
  const resource = req.nextUrl.searchParams.get('resource') ?? 'overview';

  if (resource === 'apply-info') {
    const events = await prisma.event.findMany({
      where: { status: 'APPROVED', published: true, startAt: { gte: new Date() } },
      select: { id: true, title: true, slug: true, organizer: { select: { name: true } } },
      orderBy: { startAt: 'asc' },
    });
    return NextResponse.json({ events });
  }

  const promoter = session.user.promoter;
  if (!promoter) return NextResponse.json({ error: 'No promoter profile. Apply first.' }, { status: 403 });

  const [commissions, payouts, links, attribution] = await Promise.all([
    prisma.commission.findMany({
      where: { promoterId: promoter.id },
      include: { event: { select: { title: true, slug: true } } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.payout.findMany({ where: { promoterId: promoter.id }, orderBy: { createdAt: 'desc' } }),
    prisma.promoCode.findMany({ where: { affiliateId: promoter.id }, include: { event: { select: { title: true, slug: true } } } }),
    prisma.trackingEvent.findMany({
      where: { promoterId: promoter.id },
      orderBy: { createdAt: 'desc' },
      take: 200,
    }),
  ]);

  const clicks = attribution.filter((t) => t.kind === 'CLICK').length;
  const purchases = attribution.filter((t) => t.kind === 'PURCHASE').length;
  const totalPending = commissions.filter((c) => c.status === 'PENDING').reduce((s, c) => s + c.amount, 0);

  return NextResponse.json({
    status: promoter.status,
    stats: {
      totalEarned: promoter.totalEarned,
      totalPaid: promoter.totalPaid,
      pending: totalPending,
      links: links.length,
      clicks,
      purchases,
      conversion: clicks > 0 ? ((purchases / clicks) * 100).toFixed(1) : '0',
    },
    commissions: commissions.map((c) => ({
      id: c.id, amount: c.amount, status: c.status, event: c.event?.title ?? '—', slug: c.event?.slug ?? null,
      createdAt: c.createdAt.toISOString(),
    })),
    payouts: payouts.map((p) => ({
      id: p.id, amount: p.amount, status: p.status, account: p.account, paidAt: p.paidAt?.toISOString() ?? null,
    })),
    links: links.map((l) => ({
      code: l.code,
      url: `/events?utm_source=affiliate&utm_campaign=${l.code}`,
      event: l.event?.title ?? '—',
      usedCount: l.usedCount,
      commission: l.commissionType === 'FIXED' ? `₹${l.commissionValue}` : `${l.commissionValue}%`,
    })),
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionUser();
  if (!session) return NextResponse.json({ error: 'Login required.' }, { status: 401 });
  const body = await req.json().catch(() => null);
  const action = String(body?.action ?? 'apply');

  if (action === 'apply') {
    const bio = String(body?.bio ?? '').trim();
    const payoutAccount = String(body?.payoutAccount ?? '').trim();
    if (bio.length < 20) return NextResponse.json({ error: 'Tell organizers about your reach (min 20 chars).' }, { status: 422 });
    if (!payoutAccount) return NextResponse.json({ error: 'Add a payout account (UPI ID or bank).' }, { status: 422 });
    await prisma.promoter.upsert({
      where: { userId: session.uid },
      update: { bio, payoutAccount, status: 'PENDING' },
      create: { userId: session.uid, bio, payoutAccount, status: 'PENDING' },
    });
    const admins = await prisma.user.findMany({ where: { role: { in: ['ADMIN', 'SUPERADMIN'] } }, select: { id: true } });
    for (const a of admins) {
      await notify({ userId: a.id, type: 'APPROVAL', title: 'New promoter application', body: `${session.user.name} applied to the promoter network.`, link: '/admin' });
    }
    await audit(session.uid, 'PROMOTER_APPLIED', 'Promoter', session.uid);
    return NextResponse.json({ ok: true, status: 'PENDING' });
  }

  if (action === 'report') {
    const promoter = session.user.promoter;
    if (!promoter) return NextResponse.json({ error: 'No promoter profile.' }, { status: 403 });
    const csv = toCsv(
      ['Event', 'Code', 'Clicks', 'Sales', 'Commission', 'Status', 'Date'],
      (
        await prisma.commission.findMany({
          where: { promoterId: promoter.id },
          include: { event: { select: { title: true } } },
          orderBy: { createdAt: 'desc' },
        })
      ).map((c) => [c.event?.title ?? '', '', 0, 0, c.amount, c.status, c.createdAt.toISOString()]),
    );
    return new NextResponse(csv, {
      headers: { 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="promoter-report.csv"' },
    });
  }

  return NextResponse.json({ error: 'Unknown action.' }, { status: 400 });
}
