'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { Modal } from '@/components/ui/Modal';
import { Textarea } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toaster';

export function ManageEventActions({ eventId, status, published, salesPaused }: { eventId: string; status: string; published: boolean; salesPaused: boolean }) {
  const router = useRouter();
  const { toast } = useToast();
  const [confirm, setConfirm] = useState<null | 'pause' | 'resume' | 'unpublish' | 'cancel'>(null);
  const [note, setNote] = useState('');

  const run = async (action: string, extra?: Record<string, unknown>) => {
    const res = await fetch('/api/org/events', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: eventId, action, ...extra }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ tone: 'err', title: 'ACTION FAILED', body: data.error });
      return false;
    }
    toast({ tone: 'ok', title: `ACTION: ${action.toUpperCase()} — OK` });
    router.refresh();
    return true;
  };

  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        {status === 'DRAFT' || status === 'REJECTED' ? (
          <Button size="sm" variant="primary" onClick={() => run('publish')}>SUBMIT FOR APPROVAL</Button>
        ) : null}
        {published && !salesPaused ? (
          <Button size="sm" variant="amber" onClick={() => setConfirm('pause')}>PAUSE SALES</Button>
        ) : null}
        {published && salesPaused ? (
          <Button size="sm" variant="primary" onClick={() => setConfirm('resume')}>RESUME SALES</Button>
        ) : null}
        {published ? (
          <Button size="sm" onClick={() => setConfirm('unpublish')}>UNPUBLISH</Button>
        ) : null}
        <Button size="sm" variant="danger" onClick={() => setConfirm('cancel')}>CANCEL EVENT</Button>
      </div>

      <ConfirmModal
        open={confirm === 'pause'}
        onClose={() => setConfirm(null)}
        onConfirm={() => run('pause').then((ok) => { if (ok) setConfirm(null); })}
        title="PAUSE SALES"
        message="Ticket sales stop immediately; already-sold tickets stay valid. You can resume anytime."
        confirmLabel="PAUSE"
      />
      <ConfirmModal
        open={confirm === 'resume'}
        onClose={() => setConfirm(null)}
        onConfirm={() => run('resume').then((ok) => { if (ok) setConfirm(null); })}
        title="RESUME SALES"
        message="The event goes back on sale with current inventory."
        confirmLabel="RESUME"
      />
      <ConfirmModal
        open={confirm === 'unpublish'}
        onClose={() => setConfirm(null)}
        onConfirm={() => run('unpublish').then((ok) => { if (ok) setConfirm(null); })}
        title="UNPUBLISH EVENT"
        message="The public page goes offline and the event moves back to draft. Sold tickets remain valid."
        confirmLabel="UNPUBLISH"
      />

      <Modal open={confirm === 'cancel'} onClose={() => setConfirm(null)} title="CANCEL EVENT">
        <p className="text-xs leading-relaxed text-fgdim">
          <span className="font-bold text-red">[!]</span> Cancelling automatically refunds <span className="text-fg">100% of every paid order</span>{' '}
          including fees, invalidates all QR tickets and notifies every buyer. This cannot be undone.
        </p>
        <div className="mt-3">
          <Textarea label="note to buyers (optional)" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why is the event cancelled?" />
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button size="sm" onClick={() => setConfirm(null)}>KEEP EVENT</Button>
          <Button size="sm" variant="danger" onClick={() => run('cancel').then((ok) => { if (ok) { setConfirm(null); setNote(''); } })}>
            CANCEL + REFUND ALL
          </Button>
        </div>
      </Modal>
    </>
  );
}
