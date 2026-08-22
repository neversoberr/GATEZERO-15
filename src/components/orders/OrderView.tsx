'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Download, Send, CalendarPlus, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';
import { Window } from '@/components/ui/Window';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toaster';
import { formatMoney, formatEventDate, formatEventTime } from '@/lib/utils';

export type OrderData = {
  order: {
    id: string;
    orderNo: string;
    status: string;
    currency: string;
    subtotal: number;
    discount: number;
    platformFee: number;
    paymentFee: number;
    gst: number;
    total: number;
    promoCode: string | null;
    createdAt: string;
    paidAt: string | null;
    event: {
      title: string;
      slug: string;
      startAt: string;
      endAt: string;
      venueName: string;
      venueAddress: string;
      city: string;
      organizerName: string;
    };
    guest: { name: string; email: string; phone: string | null };
    refunds: { amount: number; status: string; reason: string; createdAt: string }[];
  };
  tickets: {
    id: string;
    ticketNo: string;
    status: string;
    checkedInAt: string | null;
    attendeeName: string;
    tierName: string;
    qrDataUrl: string;
  }[];
};

function icsFor(data: OrderData): string {
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//gatezero//tickets//EN', 'BEGIN:VEVENT',
    `UID:gz-order-${data.order.id}@gatezero.dev`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(new Date(data.order.event.startAt))}`,
    `DTEND:${fmt(new Date(data.order.event.endAt))}`,
    `SUMMARY:${data.order.event.title.replace(/[;,]/g, ' ')}`,
    `LOCATION:${data.order.event.venueName}, ${data.order.event.city}`,
    `DESCRIPTION:Order ${data.order.orderNo} — ${data.tickets.length} ticket(s) via gatezero`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}

export function OrderView({ data }: { data: OrderData }) {
  const { toast } = useToast();
  const [transferTicket, setTransferTicket] = useState<{ id: string; no: string } | null>(null);
  const [transferEmail, setTransferEmail] = useState('');
  const [busy, setBusy] = useState(false);

  const o = data.order;
  const isPaid = o.status === 'PAID';
  const start = new Date(o.event.startAt);

  const downloadPdf = () => {
    toast({ tone: 'info', title: 'PREPARING PDF', body: 'Use “Save as PDF” in the print dialog for the ticket file.' });
    window.print();
  };

  const addCalendar = () => {
    const blob = new Blob([icsFor(data)], { type: 'text/calendar' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${o.event.slug}-order.ics`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast({ tone: 'ok', title: 'CALENDAR FILE DOWNLOADED' });
  };

  const doTransfer = async () => {
    if (!transferTicket) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(transferEmail.trim())) {
      toast({ tone: 'err', title: 'INVALID EMAIL' });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/tickets/${transferTicket.id}/transfer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: transferEmail.trim() }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? 'Transfer failed.');
      toast({ tone: 'ok', title: 'TICKET TRANSFERRED', body: `The old QR for ${transferTicket.no} is now invalid.` });
      setTransferTicket(null);
      setTransferEmail('');
      setTimeout(() => window.location.reload(), 1200);
    } catch (err) {
      toast({ tone: 'err', title: 'TRANSFER FAILED', body: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      {isPaid ? (
        <div className="window mb-6 border-fg p-4 text-center">
          <p className="text-lg font-black uppercase text-fg text-glow sm:text-xl">
            <CheckCircle2 size={18} className="mr-1 inline-block" /> [OK] PAYMENT CONFIRMED
          </p>
          <p className="mt-1 text-xs text-fgdim">
            order <span className="font-bold text-fg">{o.orderNo}</span> · {data.tickets.length} ticket{data.tickets.length > 1 ? 's' : ''} minted · QR sent to {o.guest.email}
          </p>
        </div>
      ) : (
        <div className="window mb-6 border-amber p-4 text-center">
          <p className="text-sm font-black uppercase text-amber"><AlertTriangle size={16} className="mr-1 inline-block" /> [WARN] ORDER {o.status}</p>
          <p className="mt-1 text-xs text-fgdim">This order was not completed. {o.status === 'FAILED' ? 'Your payment was declined — no charge was made.' : 'The checkout session expired.'}</p>
          <Link href={`/checkout/${o.event.slug}`} className="btn btn-sm mt-3"><RefreshCw size={12} /> TRY AGAIN</Link>
        </div>
      )}

      {/* event + order summary */}
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="space-y-4">
          <Window title="EVENT">
            <Link href={`/event/${o.event.slug}`} className="text-lg font-black uppercase text-fg hover:text-glow">
              {o.event.title}
            </Link>
            <p className="mt-2 text-xs text-fgdim">
              {formatEventDate(start, new Date(o.event.endAt))} · {formatEventTime(start, new Date(o.event.endAt))}
            </p>
            <p className="text-xs text-fgdim">{o.event.venueName} · {o.event.city}</p>
            <p className="mt-1 text-xs text-fgdim">organizer: <Link href={`/organizer/${o.event.organizerName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} className="text-fg">{o.event.organizerName}</Link></p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={downloadPdf}><Download size={12} /> DOWNLOAD PDF</Button>
              <Button size="sm" onClick={addCalendar}><CalendarPlus size={12} /> ADD TO CALENDAR</Button>
            </div>
          </Window>

          {/* tickets */}
          {isPaid && data.tickets.length > 0 ? (
            <section aria-label="Your tickets">
              <h2 className="mb-3 text-lg font-black uppercase text-fg text-glow">+--- YOUR TICKETS ---+</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {data.tickets.map((t) => (
                  <article key={t.id} className={`window print-area ${t.status === 'USED' ? 'opacity-60' : ''}`}>
                    <div className="window-titlebar">
                      <span>{t.tierName.toUpperCase()}</span>
                      <span className={t.status === 'VALID' ? 'text-fg' : 'text-amber'}>[{t.status}]</span>
                    </div>
                    <div className="flex gap-4 p-4">
                      <div className="shrink-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={t.qrDataUrl} alt={`QR code for ticket ${t.ticketNo}`} className="h-36 w-36 border border-fg bg-black p-1" />
                        <p className="mt-1 text-center font-mono text-[10px] font-black text-fg">{t.ticketNo}</p>
                      </div>
                      <div className="min-w-0 flex-1 border-l border-dashed border-muted pl-4">
                        <p className="text-xs font-black uppercase text-fg">{t.attendeeName}</p>
                        <p className="mt-1 text-[10px] leading-relaxed text-fgdim">
                          {o.event.title}<br />
                          {formatEventDate(start, new Date(o.event.endAt))}<br />
                          {o.event.venueName}, {o.event.city}
                        </p>
                        <div className="mt-2">
                          {t.status === 'VALID' ? <Badge tone="fg">READY TO SCAN</Badge> : t.status === 'USED' ? <Badge tone="amber">CHECKED IN {t.checkedInAt ? new Date(t.checkedInAt).toLocaleString('en-IN') : ''}</Badge> : <Badge tone="red">{t.status}</Badge>}
                        </div>
                        {t.status === 'VALID' ? (
                          <button
                            type="button"
                            className="mt-2 flex items-center gap-1 text-[10px] font-bold uppercase text-fgdim hover:bg-fg hover:text-black"
                            onClick={() => setTransferTicket({ id: t.id, no: t.ticketNo })}
                          >
                            <Send size={10} /> TRANSFER
                          </button>
                        ) : null}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
              <p className="mt-2 text-[10px] text-muted">each QR is cryptographically signed — duplicates are rejected at the gate.</p>
            </section>
          ) : null}
        </div>

        {/* payment breakdown */}
        <aside className="space-y-4">
          <Window title="PAYMENT BREAKDOWN" statusTone="dim" status={o.status}>
            <div className="grid gap-1.5 text-xs">
              <p className="flex justify-between text-fgdim"><span>ticket price</span><span>{formatMoney(o.subtotal, o.currency)}</span></p>
              {o.discount > 0 ? (
                <p className="flex justify-between text-fg"><span>discount {o.promoCode ? `(${o.promoCode})` : ''}</span><span>-{formatMoney(o.discount, o.currency)}</span></p>
              ) : null}
              <p className="flex justify-between text-fgdim"><span>platform fee</span><span>{formatMoney(o.platformFee, o.currency)}</span></p>
              <p className="flex justify-between text-fgdim"><span>payment fee</span><span>{formatMoney(o.paymentFee, o.currency)}</span></p>
              <p className="flex justify-between text-fgdim"><span>gst</span><span>{formatMoney(o.gst, o.currency)}</span></p>
              <div className="flex justify-between border-t border-muted pt-2 font-black text-fg"><span>PAID</span><span>{formatMoney(o.total, o.currency)}</span></div>
            </div>
            <p className="mt-3 border-t border-dashed border-muted pt-2 text-[10px] text-muted">
              receipt sent to {o.guest.email} · <Link href="/account" className="text-fg underline">view in account</Link>
            </p>
          </Window>

          {o.refunds.length > 0 ? (
            <Window title="REFUNDS" statusTone="warn" status="TRACKED">
              {o.refunds.map((r, i) => (
                <div key={i} className="border-b border-dashed border-muted pb-2 text-xs last:border-0">
                  <p className="flex justify-between"><span className="text-muted">amount</span><span className="font-bold text-amber">{formatMoney(r.amount, o.currency)}</span></p>
                  <p className="flex justify-between"><span className="text-muted">status</span><span className="font-bold text-fg">{r.status}</span></p>
                  <p className="mt-1 text-[10px] text-fgdim">{r.reason}</p>
                </div>
              ))}
            </Window>
          ) : null}
        </aside>
      </div>

      <Modal open={Boolean(transferTicket)} onClose={() => setTransferTicket(null)} title={`TRANSFER ${transferTicket?.no ?? ''}`}>
        <p className="text-xs text-fgdim">Transferring invalidates this QR and mints a fresh one for the recipient. You cannot undo a transfer.</p>
        <div className="mt-3">
          <Input label="recipient email" type="email" value={transferEmail} onChange={(e) => setTransferEmail(e.target.value)} placeholder="friend@city.dev" />
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button size="sm" onClick={() => setTransferTicket(null)}>CANCEL</Button>
          <Button size="sm" variant="primary" onClick={doTransfer} disabled={busy}>{busy ? 'TRANSFERRING…' : 'TRANSFER'}</Button>
        </div>
      </Modal>
    </div>
  );
}
