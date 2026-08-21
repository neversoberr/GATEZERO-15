'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, Heart } from 'lucide-react';
import { useSession } from '@/components/Providers';
import { useToast } from '@/components/ui/Toaster';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import type { EventCardData } from '@/lib/event-utils';

// ============================================================
// Card actions: quick-view modal + save toggle. Small client
// islands on an otherwise server-rendered card.
// ============================================================

export function EventCardActions({ event }: { event: EventCardData }) {
  const session = useSession();
  const { toast } = useToast();
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [quick, setQuick] = useState(false);

  const toggleSave = async () => {
    if (!session) {
      router.push(`/auth/login?next=/event/${event.slug}`);
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/events/${event.id}/save`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'failed');
      setSaved(data.saved);
      toast({
        tone: 'ok',
        title: data.saved ? 'EVENT SAVED' : 'REMOVED FROM SAVED',
        body: data.saved ? `${event.title} is in your saved events.` : undefined,
        link: data.saved ? '/account?saved=1' : undefined,
      });
    } catch {
      toast({ tone: 'err', title: 'SAVE FAILED' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="flex items-center justify-between border-t border-muted px-3 py-2">
        <button
          type="button"
          onClick={toggleSave}
          disabled={busy}
          className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-fgdim transition-colors hover:bg-fg hover:text-black disabled:opacity-50"
          aria-label={saved ? `Remove ${event.title} from saved events` : `Save ${event.title}`}
        >
          <Heart size={12} strokeWidth={2} className={saved ? 'fill-fg text-fg' : ''} />
          {saved ? 'SAVED' : 'SAVE'}
        </button>
        <button
          type="button"
          onClick={() => setQuick(true)}
          className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-fgdim transition-colors hover:bg-fg hover:text-black"
        >
          <Eye size={12} strokeWidth={2} /> QUICK VIEW
        </button>
      </div>

      <Modal open={quick} onClose={() => setQuick(false)} title={`${event.title} — QUICK VIEW`}>
        <dl className="grid gap-2 text-xs">
          {[
            ['city', event.city.toUpperCase()],
            ['venue', event.venueName],
            ['category', event.category.toUpperCase()],
            ['age', event.minAge > 0 ? `${event.minAge}+` : 'ALL AGES'],
            ['tickets left', `${event.totalRemaining}`],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 border-b border-dashed border-muted pb-1">
              <dt className="text-muted uppercase">{k}</dt>
              <dd className="text-right font-bold text-fg">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 flex justify-end gap-2">
          <Button size="sm" onClick={() => setQuick(false)}>
            CLOSE
          </Button>
          <Button size="sm" variant="primary" onClick={() => router.push(`/event/${event.slug}`)}>
            OPEN EVENT
          </Button>
        </div>
      </Modal>
    </>
  );
}
