import { redirect, notFound } from 'next/navigation';
import Link from 'next/link';
import { getSessionUser } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { Window } from '@/components/ui/Window';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Badge, StatusChip } from '@/components/ui/Badge';
import { Table } from '@/components/ui/Table';
import { ProgressBar, Stat } from '@/components/ui/misc';
import { formatMoney, formatEventDate, safeJson } from '@/lib/utils';
import { ticketKindLabel } from '@/lib/constants';
import { ManageEventActions } from '@/components/org/ManageEventActions';

export const dynamic = 'force-dynamic';

export default async function ManageEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSessionUser();
  if (!session) redirect('/auth/login?next=/org');
  const company = session.user.company ?? session.user.memberships?.[0]?.company;
  if (!company) redirect('/org/onboarding');

  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      ticketTypes: true,
      orders: { include: { attendees: true, tickets: true }, orderBy: { createdAt: 'desc' } },
      promoCodes: true,
      checkins: true,
    },
  });
  if (!event || event.organizerId !== company.id) notFound();

  const paidOrders = event.orders.filter((o) => o.status === 'PAID');
  const gross = paidOrders.reduce((s, o) => s + o.total, 0);
  const ticketsSold = event.ticketTypes.reduce((s, t) => s + t.quantity - t.remaining, 0);
  const capacity = event.ticketTypes.reduce((s, t) => s + t.quantity, 0);
  const checkedIn = await prisma.ticket.count({ where: { eventId: event.id, status: 'USED' } });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <p className="text-[10px] uppercase tracking-widest text-muted">
        <Link href="/org" className="hover:text-fg">dashboard</Link> / events / <span className="text-fg">{event.title}</span>
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-black uppercase text-fg text-glow sm:text-2xl">{event.title}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <StatusChip tone={event.status === 'APPROVED' && event.published ? 'fg' : event.status === 'PENDING' ? 'amber' : 'dim'}>
            {event.status === 'APPROVED' && event.published ? 'LIVE' : event.status}
          </StatusChip>
          {event.salesPaused ? <Badge tone="amber">SALES PAUSED</Badge> : null}
          {event.featured ? <Badge tone="amber">★ FEATURED</Badge> : null}
          <ManageEventActions eventId={event.id} status={event.status} published={event.published} salesPaused={event.salesPaused} />
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="GROSS SALES" value={formatMoney(gross)} tone="fg" />
        <Stat label="TICKETS SOLD" value={`${ticketsSold}/${capacity}`} tone="amber" />
        <Stat label="CHECKED IN" value={checkedIn} tone="dim" />
        <Stat label="PAGE VIEWS" value={event.views.toLocaleString('en-IN')} sub={`conversion ${event.checkoutStarts ? ((event.checkoutCompletes / event.checkoutStarts) * 100).toFixed(1) : 0}%`} tone="dim" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Window title="TICKET TIERS" statusTone="dim" status={`${event.ticketTypes.length} TIERS`}>
          <Table headers={['TIER', 'PRICE', 'SOLD', 'LEFT', '']}>
            {event.ticketTypes.map((t) => (
              <tr key={t.id}>
                <td className="text-fgdim">{t.name}<br /><span className="text-[10px] text-muted">{ticketKindLabel(t.kind)}{t.accessCode ? ` · code: ${t.accessCode}` : ''}</span></td>
                <td className="font-bold text-fg">{t.price === 0 ? 'FREE' : formatMoney(t.price, t.currency)}</td>
                <td className="text-fgdim">{t.quantity - t.remaining}</td>
                <td className="font-bold text-fg">{t.remaining}</td>
                <td><ProgressBar value={t.quantity - t.remaining} max={t.quantity || 1} showPct={false} /></td>
              </tr>
            ))}
          </Table>
        </Window>

        <Window title="RECENT ORDERS" statusTone="dim" status={`${event.orders.length} TOTAL`}>
          {event.orders.length ? (
            <Table headers={['ORDER', 'BUYER', 'TICKETS', 'TOTAL', 'STATUS']}>
              {event.orders.slice(0, 10).map((o) => (
                <tr key={o.id}>
                  <td className="font-mono text-xs text-fg">{o.orderNo}</td>
                  <td className="text-fgdim">{o.guestName}</td>
                  <td className="font-bold text-fg">{o.tickets.length}</td>
                  <td className="font-bold text-amber">{formatMoney(o.total, o.currency)}</td>
                  <td><StatusChip tone={o.status === 'PAID' ? 'fg' : 'amber'}>{o.status}</StatusChip></td>
                </tr>
              ))}
            </Table>
          ) : (
            <p className="text-xs text-fgdim">// no orders yet</p>
          )}
        </Window>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Window title="EVENT LINKS" statusTone="dim" status="SHARE">
          <div className="grid gap-2 text-xs">
            <p><span className="text-muted">public page:</span> <Link href={`/event/${event.slug}`} className="break-all text-fg underline underline-offset-2">/event/{event.slug}</Link></p>
            <p><span className="text-muted">checkout:</span> <Link href={`/checkout/${event.slug}`} className="break-all text-fg underline underline-offset-2">/checkout/{event.slug}</Link></p>
            <p><span className="text-muted">organizer:</span> <Link href={`/organizer/${company.slug}`} className="break-all text-fg underline underline-offset-2">/organizer/{company.slug}</Link></p>
          </div>
        </Window>
        <Window title="PROMO CODES" statusTone="dim" status={`${event.promoCodes.length} CODES`}>
          {event.promoCodes.length ? (
            <ul className="grid gap-1.5 text-xs">
              {event.promoCodes.map((p) => (
                <li key={p.id} className="flex justify-between border-b border-dashed border-muted pb-1">
                  <span className="font-mono font-black text-fg">{p.code}</span>
                  <span className="text-fgdim">{p.type === 'PERCENT' ? `${p.value}%` : formatMoney(p.value)} · {p.usedCount} used</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-fgdim">// no codes — create one in Promotions</p>
          )}
          <div className="mt-3 flex gap-2">
            <ButtonLink href={`/org?tab=promotions`} size="sm">PROMOTIONS</ButtonLink>
            <ButtonLink href={`/org?tab=attendees`} size="sm">ATTENDEES</ButtonLink>
          </div>
        </Window>
      </div>

      <Window title="EVENT DATA (EDITOR)" statusTone="dim" status="JSON" className="mt-6">
        <pre className="ascii max-h-64 overflow-auto text-[10px] text-fgdim">
          {JSON.stringify({
            title: event.title,
            category: event.category,
            city: event.city,
            startAt: event.startAt,
            endAt: event.endAt,
            venue: event.venueName,
            minAge: event.minAge,
            lineup: safeJson(event.lineup, []),
            schedule: safeJson(event.schedule, []),
            faqs: safeJson(event.faqs, []),
            customFields: safeJson(event.customFields, []),
          }, null, 2)}
        </pre>
        <p className="mt-2 text-[10px] text-muted">full editing happens in the event wizard — duplicate this event and edit the copy, or delete and recreate.</p>
      </Window>
    </div>
  );
}
