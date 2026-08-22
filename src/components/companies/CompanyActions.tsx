'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/Toaster';
import { Button } from '@/components/ui/Button';
import { useSession } from '@/components/Providers';
import { Modal } from '@/components/ui/Modal';
import { Input, Textarea } from '@/components/ui/Field';

export function CompanyActions({ companyId, slug, name, following }: { companyId: string; slug: string; name: string; following: boolean }) {
  const session = useSession();
  const router = useRouter();
  const { toast } = useToast();
  const [isFollowing, setIsFollowing] = useState(following);
  const [reportOpen, setReportOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  const toggleFollow = async () => {
    if (!session) {
      router.push(`/auth/login?next=/organizer/${slug}`);
      return;
    }
    const res = await fetch('/api/me/follow', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ companyId }),
    });
    const data = await res.json();
    if (res.ok) {
      setIsFollowing(data.following);
      toast({ tone: 'ok', title: data.following ? `FOLLOWING ${name}` : 'UNFOLLOWED', body: data.following ? 'New drops land in your notifications first.' : undefined });
    }
  };

  const share = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : `https://gatezero.dev/organizer/${slug}`;
    if (navigator.share) {
      await navigator.share({ title: `${name} on gatezero`, url }).catch(() => {});
    } else {
      await navigator.clipboard.writeText(url);
      toast({ tone: 'ok', title: 'LINK COPIED' });
    }
  };

  const submitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/support', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subject: `[REPORT ORG] ${subject}`, body: `${body}\n\nOrganizer: ${name} (${slug})`, category: 'REPORT', companyId }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ tone: 'err', title: 'REPORT FAILED', body: data.error });
      return;
    }
    setReportOpen(false);
    toast({ tone: 'ok', title: 'REPORT SUBMITTED', body: 'Our trust & safety team will review this organizer.' });
  };

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="primary" onClick={toggleFollow}>{isFollowing ? 'FOLLOWING ✓' : 'FOLLOW'}</Button>
        <Button size="sm" onClick={share}>SHARE</Button>
        <Button size="sm" variant="danger" onClick={() => setReportOpen(true)}>REPORT</Button>
      </div>
      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="REPORT ORGANIZER">
        <form onSubmit={submitReport} className="grid gap-3">
          <Input label="subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="What's the issue?" required />
          <Textarea label="details" value={body} onChange={(e) => setBody(e.target.value)} required />
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setReportOpen(false)}>CANCEL</Button>
            <Button size="sm" variant="danger" type="submit">SUBMIT</Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
