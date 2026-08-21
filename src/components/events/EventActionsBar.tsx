'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Heart, Share2, CalendarPlus, Flag } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input, Textarea } from '@/components/ui/Field';
import { useToast } from '@/components/ui/Toaster';
import { useSession } from '@/components/Providers';

type Props = {
  eventId: string;
  eventSlug: string;
  title: string;
  startAt: string;
  endAt: string;
  venueName: string;
  city: string;
};

function buildIcs(p: Props): string {
  const fmt = (d: Date) =>
    d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//gatezero//events//EN',
    'BEGIN:VEVENT',
    `UID:gz-${p.eventId}@gatezero.dev`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(new Date(p.startAt))}`,
    `DTEND:${fmt(new Date(p.endAt))}`,
    `SUMMARY:${p.title.replace(/[;,]/g, ' ')}`,
    `LOCATION:${p.venueName}, ${p.city}`,
    `DESCRIPTION:Tickets via gatezero — https://gatezero.dev/event/${p.eventSlug}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.join('\r\n');
}

export function EventActionsBar({ event }: { event: Props }) {
  const session = useSession();
  const router = useRouter();
  const { toast } = useToast();
  const [saved, setSaved] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportSubject, setReportSubject] = useState('');
  const [reportBody, setReportBody] = useState('');
  const [busy, setBusy] = useState(false);

  const url = typeof window !== 'undefined' ? window.location.href : `https://gatezero.dev/event/${event.eventSlug}`;

  const toggleSave = async () => {
    if (!session) {
      router.push(`/auth/login?next=/event/${event.eventSlug}`);
      return;
    }
    const res = await fetch(`/api/events/${event.eventId}/save`, { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      setSaved(data.saved);
      toast({ tone: 'ok', title: data.saved ? 'EVENT SAVED' : 'REMOVED', link: data.saved ? '/account?saved=1' : undefined });
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast({ tone: 'ok', title: 'LINK COPIED' });
    } catch {
      toast({ tone: 'err', title: 'COPY FAILED' });
    }
  };

  const nativeShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: event.title, text: `${event.title} — tickets on gatezero`, url });
      } else {
        await copyLink();
      }
    } catch {
      /* user cancelled */
    }
  };

  const addCalendar = () => {
    const blob = new Blob([buildIcs(event)], { type: 'text/calendar' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${event.eventSlug}.ics`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast({ tone: 'ok', title: 'CALENDAR FILE DOWNLOADED', body: 'Open the .ics file — works with Google Calendar and Apple Calendar.' });
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch(`/api/events/${event.eventId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject: reportSubject, body: reportBody, email: session?.email ?? undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'failed');
      setReportOpen(false);
      setReportSubject('');
      setReportBody('');
      toast({ tone: 'ok', title: 'REPORT SUBMITTED', body: 'Our trust & safety team will review it.' });
    } catch (err) {
      toast({ tone: 'err', title: 'REPORT FAILED', body: err instanceof Error ? err.message : 'try again' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={toggleSave}>
          <Heart size={12} className={saved ? 'fill-current' : ''} /> {saved ? 'SAVED' : 'SAVE EVENT'}
        </Button>
        <Button size="sm" onClick={() => setShareOpen(true)}>
          <Share2 size={12} /> SHARE
        </Button>
        <Button size="sm" onClick={addCalendar}>
          <CalendarPlus size={12} /> ADD TO CALENDAR
        </Button>
        <Button size="sm" variant="danger" onClick={() => setReportOpen(true)}>
          <Flag size={12} /> REPORT
        </Button>
      </div>

      <Modal open={shareOpen} onClose={() => setShareOpen(false)} title="SHARE EVENT">
        <p className="mb-3 break-all border border-dashed border-muted p-2 text-xs text-fgdim">{url}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="primary" onClick={copyLink}>COPY LINK</Button>
          <Button size="sm" onClick={nativeShare}>NATIVE SHARE</Button>
          <Button
            size="sm"
            onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(`${event.title} — tickets: ${url}`)}`, '_blank')}
          >
            WHATSAPP
          </Button>
          <Button
            size="sm"
            onClick={() => window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(`${event.title} on gatezero`)}&url=${encodeURIComponent(url)}`, '_blank')}
          >
            X / TWITTER
          </Button>
        </div>
      </Modal>

      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="REPORT EVENT">
        <form onSubmit={submitReport} className="grid gap-3">
          <p className="text-xs text-fgdim">Reports go straight to our trust &amp; safety queue. You can report scams, misinformation, safety issues or policy violations.</p>
          <Input label="subject" value={reportSubject} onChange={(e) => setReportSubject(e.target.value)} placeholder="e.g. suspicious listing" required />
          <Textarea label="details" value={reportBody} onChange={(e) => setReportBody(e.target.value)} placeholder="Tell us what's wrong…" required />
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setReportOpen(false)}>CANCEL</Button>
            <Button size="sm" variant="danger" type="submit" disabled={busy}>{busy ? 'SUBMITTING…' : 'SUBMIT REPORT'}</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
