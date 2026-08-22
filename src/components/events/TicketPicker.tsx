'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Minus, Plus, Lock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toaster';
import { ticketKindLabel } from '@/lib/constants';
import { formatMoney } from '@/lib/utils';
import { cn } from '@/lib/utils';

export type PickerTier = {
  id: string;
  name: string;
  description: string | null;
  kind: string;
  price: number;
  currency: string;
  remaining: number;
  quantity: number;
  minOrder: number;
  maxOrder: number;
  salesStart: string | null;
  salesEnd: string | null;
  visible: boolean;
  accessCode: string | null;
  hiddenLink: boolean;
  addon: boolean;
  refundable: boolean;
  perUserLimit: number;
};

type Props = {
  eventSlug: string;
  tiers: PickerTier[];
  salesPaused: boolean;
  minAge: number;
  platformFeePct: number;
  gstPct: number;
  isPast: boolean;
};

export function TicketPicker({ eventSlug, tiers, salesPaused, minAge, platformFeePct, gstPct, isPast }: Props) {
  const router = useRouter();
  const { toast } = useToast();
  const now = Date.now();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [lockedTier, setLockedTier] = useState<PickerTier | null>(null);
  const [accessInput, setAccessInput] = useState('');
  const [accessError, setAccessError] = useState('');

  const bookable = tiers.filter((t) => {
    if (t.addon) return false; // add-ons shown separately at checkout
    const start = t.salesStart ? new Date(t.salesStart).getTime() : 0;
    const end = t.salesEnd ? new Date(t.salesEnd).getTime() : Infinity;
    return now >= start && now <= end;
  });

  const selected = useMemo(
    () => tiers.find((t) => t.id === selectedId) ?? bookable[0] ?? null,
    [tiers, selectedId, bookable],
  );
  const locked = Boolean(selected?.accessCode || selected?.hiddenLink);
  const effectiveMax = selected ? Math.min(selected.maxOrder, Math.max(1, Math.min(selected.remaining, selected.perUserLimit))) : 1;
  const q = selected ? Math.min(Math.max(qty, selected.minOrder), effectiveMax) : 1;

  const feePreview = useMemo(() => {
    if (!selected) return null;
    const subtotal = selected.price * q;
    const platformFee = subtotal > 0 ? Math.max(2000, Math.round((subtotal * platformFeePct) / 100)) : 0;
    const gst = Math.round(((platformFee) * gstPct) / 100);
    return { subtotal, platformFee, gst, total: subtotal + platformFee + gst };
  }, [selected, q, platformFeePct, gstPct]);

  const tryUnlock = () => {
    if (!selected) return;
    if (selected.accessCode && accessInput.trim().toUpperCase() !== selected.accessCode.toUpperCase()) {
      setAccessError('Invalid access code.');
      return;
    }
    setAccessError('');
    setLockedTier(selected);
  };

  const buy = () => {
    if (!selected || isPast) return;
    if (salesPaused) {
      toast({ tone: 'err', title: 'SALES PAUSED', body: 'The organizer has temporarily paused sales for this event.' });
      return;
    }
    if (selected.remaining <= 0) {
      toast({ tone: 'err', title: 'SOLD OUT', body: 'No tickets left in this tier.' });
      return;
    }
    if (locked && lockedTier?.id !== selected.id) return;
    router.push(`/checkout/${eventSlug}?tier=${selected.id}&qty=${q}`);
  };

  if (isPast) {
    return (
      <div className="border border-dashed border-muted p-4 text-center text-xs text-fgdim">
        [ENDED] this event has finished. check the organizer for future editions.
      </div>
    );
  }

  if (!bookable.length) {
    return (
      <div className="border border-dashed border-muted p-4 text-center text-xs text-fgdim">
        [SOLD OUT] no bookable tiers right now — check back if the organizer releases more.
      </div>
    );
  }

  return (
    <div>
      <p className="mb-2 text-[10px] font-bold uppercase tracking-widest text-muted">
        --ticket types <span className="text-fg">({bookable.length})</span>
      </p>
      <div className="grid gap-2" role="radiogroup" aria-label="Ticket types">
        {bookable.map((t) => {
          const isSel = selected?.id === t.id;
          const soldOut = t.remaining <= 0;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={isSel}
              disabled={soldOut}
              onClick={() => {
                setSelectedId(t.id);
                setQty(Math.max(1, t.minOrder));
              }}
              className={cn(
                'flex w-full items-center justify-between gap-2 border px-3 py-2 text-left transition-colors',
                soldOut ? 'cursor-not-allowed border-muted opacity-50' : isSel ? 'border-fg bg-fg/10' : 'border-muted hover:border-fg/60',
              )}
            >
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-xs font-black uppercase text-fg">
                  {t.name}
                  {t.accessCode || t.hiddenLink ? <Lock size={11} className="text-amber" aria-label="Access code required" /> : null}
                </span>
                <span className="block truncate text-[10px] text-fgdim">
                  {ticketKindLabel(t.kind)} · {t.description ?? 'standard entry'}
                  {t.refundable ? ' · refundable' : ' · non-refundable'}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-sm font-black text-fg">
                  {t.price === 0 ? 'FREE' : formatMoney(t.price, t.currency)}
                </span>
                <span className={cn('block text-[10px] font-bold', t.remaining <= t.quantity * 0.15 ? 'text-amber' : 'text-muted')}>
                  {soldOut ? 'SOLD OUT' : `${t.remaining} LEFT`}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {/* access code unlock */}
      {locked && (!lockedTier || lockedTier.id !== selected?.id) ? (
        <div className="mt-3 border border-amber/60 bg-amber/5 p-3">
          <p className="mb-2 text-xs font-bold text-amber">
            [LOCKED] this tier needs {selected?.accessCode ? 'an access code' : 'a hidden link'}.
          </p>
          {selected?.accessCode ? (
            <div className="flex gap-2">
              <label htmlFor="access-code" className="sr-only">Access code</label>
              <input
                id="access-code"
                value={accessInput}
                onChange={(e) => setAccessInput(e.target.value)}
                placeholder="> enter access code"
                className="input flex-1"
              />
              <Button size="sm" variant="amber" onClick={tryUnlock}>UNLOCK</Button>
            </div>
          ) : (
            <p className="text-[11px] text-fgdim">This tier is shared via a private link. You are here — enjoy.</p>
          )}
          {accessError ? <p role="alert" className="mt-1 text-[11px] font-bold text-red">[ERR] {accessError}</p> : null}
        </div>
      ) : null}

      {/* qty */}
      {selected && (!locked || lockedTier?.id === selected.id) && selected.remaining > 0 ? (
        <div className="mt-3 flex items-center justify-between border border-muted px-3 py-2">
          <span className="text-xs font-bold uppercase text-fgdim">quantity</span>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Decrease quantity" className="flex h-7 w-7 items-center justify-center border border-muted text-fg hover:bg-fg hover:text-black" onClick={() => setQty((v) => Math.max(selected.minOrder, v - 1))}>
              <Minus size={12} />
            </button>
            <span className="w-8 text-center text-sm font-black text-fg" aria-live="polite">{q}</span>
            <button type="button" aria-label="Increase quantity" className="flex h-7 w-7 items-center justify-center border border-muted text-fg hover:bg-fg hover:text-black" onClick={() => setQty((v) => Math.min(effectiveMax, v + 1))}>
              <Plus size={12} />
            </button>
          </div>
        </div>
      ) : null}

      {/* fee preview */}
      {feePreview && selected ? (
        <div className="mt-3 border border-dashed border-muted p-3 text-xs">
          <div className="flex justify-between text-fgdim"><span>tickets ({q} × {selected.price === 0 ? 'FREE' : formatMoney(selected.price, selected.currency)})</span><span>{formatMoney(feePreview.subtotal, selected.currency)}</span></div>
          <div className="flex justify-between text-fgdim"><span>platform fee ({platformFeePct}%)</span><span>{formatMoney(feePreview.platformFee, selected.currency)}</span></div>
          <div className="flex justify-between text-fgdim"><span>gst on fees ({gstPct}%)</span><span>{formatMoney(feePreview.gst, selected.currency)}</span></div>
          <div className="mt-1 flex justify-between border-t border-muted pt-1 font-black text-fg"><span>estimated total</span><span>{formatMoney(feePreview.total, selected.currency)}</span></div>
        </div>
      ) : null}

      <Button variant="primary" size="lg" className="mt-3 w-full" onClick={buy} disabled={!selected || salesPaused || selected.remaining <= 0}>
        {salesPaused ? 'SALES PAUSED' : selected?.price === 0 ? 'GET FREE TICKETS' : 'BUY TICKETS'}
      </Button>
      <p className="mt-2 text-center text-[10px] text-muted">
        {selected?.remaining ? `${selected.remaining} left in this tier · ` : ''}instant QR delivery · {minAge > 0 ? `${minAge}+` : 'all ages'}
      </p>
    </div>
  );
}
