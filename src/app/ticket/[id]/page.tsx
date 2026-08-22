import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { renderQr } from '@/lib/tickets';
import { Window } from '@/components/ui/Window';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { formatEventDate, formatEventTime } from '@/lib/utils';

export const dynamic = 'force-dynamic';

// Standalone printable ticket view (wallet-style).
export default async function TicketPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSessionUser();
  const ticket = await prisma.ticket.findUnique({
    where: { id },
    include: { event: { include: { organizer: true } }, attendee: true, ticketType: true, order: true },
  });
  if (!ticket) notFound();

  const isOwner = session && (ticket.order.userId === session.uid || ticket.order.guestEmail.toLowerCase() === session.user.email.toLowerCase());
  if (!isOwner) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <p className="text-lg font-black text-red">[ERR] ACCESS DENIED</p>
        <p className="mt-2 text-xs text-fgdim">
          This ticket belongs to an account. <Link href={`/order/${ticket.order.id}`} className="text-fg underline">Open the order</Link> and verify your email.
        </p>
      </div>
    );
  }

  const qr = await renderQr(ticket.qrToken, 400);
  const start = ticket.event.startAt;

  return (
    <div className="no-print mx-auto max-w-md px-4 py-10">
      <Window title={`GATEZERO TICKET — ${ticket.ticketNo}`} status={ticket.status} statusTone={ticket.status === 'VALID' ? 'ok' : 'warn'}>
        <div className="p-4 print-area">
          <p className="text-center text-lg font-black uppercase text-fg text-glow">{ticket.event.title}</p>
          <p className="mt-1 text-center text-xs text-fgdim">
            {formatEventDate(start, ticket.event.endAt)} · {formatEventTime(start, ticket.event.endAt)}
            <br />
            {ticket.event.venueName}, {ticket.event.city}
          </p>
          <div className="mt-4 border border-fg bg-black p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt={`QR code for ticket ${ticket.ticketNo}`} className="mx-auto w-64 max-w-full" />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
            <p><span className="text-muted">ticket:</span><br /><span className="font-mono font-black text-fg">{ticket.ticketNo}</span></p>
            <p><span className="text-muted">attendee:</span><br /><span className="font-black text-fg">{ticket.attendee.name}</span></p>
            <p><span className="text-muted">tier:</span><br /><span className="font-black text-fg">{ticket.ticketType.name}</span></p>
            <p><span className="text-muted">order:</span><br /><span className="font-mono text-fg">{ticket.order.orderNo}</span></p>
          </div>
          {ticket.status === 'VALID' ? <Badge tone="fg" className="mt-4">READY TO SCAN — SHOW AT ENTRY</Badge> : <Badge tone="amber" className="mt-4">{ticket.status}</Badge>}
          <p className="mt-3 text-[10px] text-muted">QR is signed and single-use. Screenshots of valid tickets are rejected at the gate.</p>
        </div>
      </Window>
      <div className="no-print mt-4 flex justify-center gap-2">
        <Button size="sm" onClick={() => window.print()}>PRINT / SAVE PDF</Button>
        <Link href={`/order/${ticket.order.id}`} className="btn btn-sm">BACK TO ORDER</Link>
      </div>
    </div>
  );
}
