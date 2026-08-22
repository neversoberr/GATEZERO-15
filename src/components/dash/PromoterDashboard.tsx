'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Copy, Download, Megaphone } from 'lucide-react';
import { DashboardShell } from './DashboardShell';
import { Window } from '@/components/ui/Window';
import { Button } from '@/components/ui/Button';
import { Badge, StatusChip } from '@/components/ui/Badge';
import { Table } from '@/components/ui/Table';
import { Input, Textarea } from '@/components/ui/Field';
import { EmptyState, Skeleton, Stat, ProgressBar } from '@/components/ui/misc';
import { useToast } from '@/components/ui/Toaster';
import { useSession } from '@/components/Providers';
import { formatMoney } from '@/lib/utils';

const NAV = [
  { id: 'overview', label: 'Overview' },
  { id: 'links', label: 'My Links' },
  { id: 'payouts', label: 'Payouts' },
  { id: 'apply', label: 'Apply / Profile' },
];

type DashData = {
  status: string;
  stats: { totalEarned: number; totalPaid: number; pending: number; links: number; clicks: number; purchases: number; conversion: string };
  commissions: { id: string; amount: number; status: string; event: string; slug: string | null; createdAt: string }[];
  payouts: { id: string; amount: number; status: string; account: string; paidAt: string | null }[];
  links: { code: string; url: string; event: string; usedCount: number; commission: string }[];
};

export function PromoterDashboard() {
  const session = useSession();
  const { toast } = useToast();
  const [tab, setTab] = useState('overview');
  const [data, setData] = useState<DashData | null>(null);
  const [applyInfo, setApplyInfo] = useState<{ events: { id: string; title: string; slug: string; organizer: { name: string } }[] } | null>(null);
  const [form, setForm] = useState({ bio: '', payoutAccount: '' });
  const [busy, setBusy] = useState(false);

  const load = () => {
    fetch('/api/promoter')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.error) setData({ status: 'PENDING', stats: { totalEarned: 0, totalPaid: 0, pending: 0, links: 0, clicks: 0, purchases: 0, conversion: '0' }, commissions: [], payouts: [], links: [] });
        else setData(d);
      })
      .catch(() => setData(null));
  };
  useEffect(load, []);

  useEffect(() => {
    if (tab === 'apply') {
      fetch('/api/promoter?resource=apply-info').then((r) => r.json()).then(setApplyInfo).catch(() => {});
    }
  }, [tab]);

  const apply = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/promoter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'apply', ...form }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      toast({ tone: 'ok', title: 'APPLICATION SUBMITTED', body: 'Organizers will see your profile in their affiliate tab.' });
      load();
    } catch (err) {
      toast({ tone: 'err', title: 'APPLY FAILED', body: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(typeof window !== 'undefined' ? `${window.location.origin}${text}` : text);
      toast({ tone: 'ok', title: 'LINK COPIED' });
    } catch {
      toast({ tone: 'err', title: 'COPY FAILED' });
    }
  };

  if (tab === 'apply') {
    return (
      <DashboardShell title="PROMOTER DASHBOARD" userLabel={session?.name ?? 'promoter'} nav={NAV} active={tab} onSelect={setTab} accent="amber">
        <div className="grid gap-4">
          <Window title="APPLY TO THE PROMOTER NETWORK" statusTone="amber" status={data?.status ?? 'PENDING'}>
            <p className="mb-3 text-xs leading-relaxed text-fgdim">
              Promoters earn fixed or percentage commissions on every ticket sold through their links. Organizers browse
              approved promoters when setting up affiliate codes.
            </p>
            <div className="grid gap-3">
              <Textarea label="your reach & experience" value={form.bio} onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))} placeholder="Event pages, reels and WhatsApp groups across Mumbai nightlife. 50k+ combined reach…" />
              <Input label="payout account" value={form.payoutAccount} onChange={(e) => setForm((f) => ({ ...f, payoutAccount: e.target.value }))} placeholder="UPI: yourname@bank" />
              <div className="flex justify-end">
                <Button variant="amber" onClick={apply} disabled={busy}>{busy ? 'SUBMITTING…' : 'SUBMIT APPLICATION'}</Button>
              </div>
            </div>
          </Window>
          <Window title="EVENTS OPEN TO PROMOTION" statusTone="dim" status="CATALOGUE">
            {applyInfo ? (
              applyInfo.events.length ? (
                <div className="grid gap-1.5">
                  {applyInfo.events.slice(0, 12).map((e) => (
                    <div key={e.id} className="flex items-center justify-between gap-2 border-b border-dashed border-muted pb-1.5 text-xs last:border-0">
                      <Link href={`/event/${e.slug}`} className="truncate text-fgdim hover:text-fg">▸ {e.title}</Link>
                      <span className="shrink-0 text-muted">{e.organizer.name}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-fgdim">// no open events right now</p>
              )
            ) : (
              <Skeleton lines={4} />
            )}
          </Window>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell title="PROMOTER DASHBOARD" userLabel={session?.name ?? 'promoter'} nav={NAV} active={tab} onSelect={setTab} accent="amber">
      {!data ? (
        <Skeleton lines={10} />
      ) : (
        <div className="grid gap-4">
          {tab === 'overview' && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="TOTAL EARNED" value={formatMoney(data.stats.totalEarned)} tone="amber" />
                <Stat label="PENDING PAYOUT" value={formatMoney(data.stats.pending)} tone="fg" />
                <Stat label="PAID OUT" value={formatMoney(data.stats.totalPaid)} tone="dim" />
                <Stat label="CONVERSION" value={`${data.stats.conversion}%`} sub={`${data.stats.clicks} clicks → ${data.stats.purchases} sales`} tone="dim" />
              </div>
              <Window title="RECENT COMMISSIONS" statusTone="amber" status="LEDGER">
                {data.commissions.length ? (
                  <Table headers={['EVENT', 'COMMISSION', 'STATUS', 'DATE']}>
                    {data.commissions.slice(0, 12).map((c) => (
                      <tr key={c.id}>
                        <td className="text-fgdim">{c.event}</td>
                        <td className="font-black text-amber">{formatMoney(c.amount)}</td>
                        <td><StatusChip tone={c.status === 'PAID' ? 'fg' : 'amber'}>{c.status}</StatusChip></td>
                        <td className="text-fgdim">{new Date(c.createdAt).toLocaleDateString('en-IN')}</td>
                      </tr>
                    ))}
                  </Table>
                ) : (
                  <EmptyState glyph="⌘" title="NO COMMISSIONS YET" body="Share your links — commissions land the moment a sale is attributed." />
                )}
              </Window>
            </>
          )}

          {tab === 'links' && (
            <Window title="MY TRACKING LINKS & CODES" statusTone="amber" status={`${data.links.length} ACTIVE`}>
              {data.links.length ? (
                <div className="grid gap-3">
                  {data.links.map((l) => (
                    <div key={l.code} className="border border-muted p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-black uppercase text-fg">{l.event} <Badge tone="amber" className="ml-1">{l.commission} COMMISSION</Badge></p>
                        <div className="flex gap-1">
                          <Button size="sm" onClick={() => copy(l.url)}><Copy size={11} /> COPY LINK</Button>
                          <Button size="sm" onClick={() => copy(`/checkout/${l.event.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`)}>COPY CODE: {l.code}</Button>
                        </div>
                      </div>
                      <p className="mt-2 border border-dashed border-muted p-2 font-mono text-[10px] text-fgdim">
                        {typeof window !== 'undefined' ? `${window.location.origin}${l.url}` : l.url}
                      </p>
                      <div className="mt-2">
                        <ProgressBar value={l.usedCount} max={Math.max(l.usedCount * 2, 10)} label={`${l.usedCount} attributed sales`} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState glyph="∅" title="NO LINKS YET" body="Organizers issue tracked codes to approved promoters — check back after approval." />
              )}
            </Window>
          )}

          {tab === 'payouts' && (
            <Window title="PAYOUTS" statusTone="amber" status={`${data.payouts.length} RECORDS`}>
              {data.payouts.length ? (
                <Table headers={['AMOUNT', 'STATUS', 'ACCOUNT', 'PAID ON']}>
                  {data.payouts.map((p) => (
                    <tr key={p.id}>
                      <td className="font-black text-amber">{formatMoney(p.amount)}</td>
                      <td><StatusChip tone={p.status === 'PAID' ? 'fg' : 'amber'}>{p.status}</StatusChip></td>
                      <td className="text-fgdim">{p.account}</td>
                      <td className="text-fgdim">{p.paidAt ? new Date(p.paidAt).toLocaleDateString('en-IN') : '—'}</td>
                    </tr>
                  ))}
                </Table>
              ) : (
                <EmptyState glyph="∅" title="NO PAYOUTS" body="Payouts are processed in weekly batches once commissions accrue." />
              )}
              <Button size="sm" className="mt-3" onClick={() => window.location.assign('/api/promoter?action=report')}>
                <Download size={12} /> DOWNLOAD PERFORMANCE REPORT
              </Button>
            </Window>
          )}
        </div>
      )}
    </DashboardShell>
  );
}
