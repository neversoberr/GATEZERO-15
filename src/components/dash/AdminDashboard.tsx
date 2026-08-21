'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { DashboardShell } from './DashboardShell';
import { Window } from '@/components/ui/Window';
import { Button } from '@/components/ui/Button';
import { Badge, StatusChip } from '@/components/ui/Badge';
import { Table } from '@/components/ui/Table';
import { Input, Field, Textarea } from '@/components/ui/Field';
import { EmptyState, Skeleton, Stat } from '@/components/ui/misc';
import { Modal } from '@/components/ui/Modal';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useToast } from '@/components/ui/Toaster';
import { useSession } from '@/components/Providers';
import { formatMoney, safeJson } from '@/lib/utils';

const NAV = [
  { id: 'overview', label: 'Overview' },
  { id: 'events', label: 'Events' },
  { id: 'organizers', label: 'Organizers' },
  { id: 'companies', label: 'Companies' },
  { id: 'users', label: 'Users' },
  { id: 'orders', label: 'Orders' },
  { id: 'payments', label: 'Payments' },
  { id: 'refunds', label: 'Refunds' },
  { id: 'settlements', label: 'Settlements' },
  { id: 'promoters', label: 'Promoters' },
  { id: 'ads', label: 'Ads & Banners' },
  { id: 'support', label: 'Support' },
  { id: 'blog', label: 'Blog' },
  { id: 'audit', label: 'Audit Log' },
  { id: 'settings', label: 'Settings' },
];

async function aget<T = any>(resource: string): Promise<T> {
  const res = await fetch(`/api/admin?resource=${resource}`);
  if (!res.ok) throw new Error('failed');
  return res.json();
}

async function apatch(resource: string, body: Record<string, unknown>) {
  const res = await fetch('/api/admin', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resource, ...body }) });
  return res.json();
}

export function AdminDashboard() {
  const session = useSession();
  const { toast } = useToast();
  const [tab, setTab] = useState('overview');
  const [pending, setPending] = useState({ events: 0, organizers: 0, promoters: 0 });

  useEffect(() => {
    aget<{ stats: { pendingEvents: number; pendingOrgs: number; pendingPromoters: number } }>('overview').then((d) =>
      setPending({ events: d.stats.pendingEvents, organizers: d.stats.pendingOrgs, promoters: d.stats.pendingPromoters }),
    ).catch(() => {});
  }, []);

  const nav = NAV.map((n) => ({
    ...n,
    badge:
      n.id === 'events' ? pending.events
      : n.id === 'organizers' ? pending.organizers
      : n.id === 'promoters' ? pending.promoters
      : undefined,
  }));

  return (
    <DashboardShell title="ADMIN CONSOLE" userLabel={session?.name ?? 'admin'} nav={nav} active={tab} onSelect={setTab} accent="red">
      {tab === 'overview' && <OverviewTab />}
      {tab === 'events' && <EventsTab onDone={() => setTab('overview')} />}
      {tab === 'organizers' && <OrganizersTab />}
      {tab === 'companies' && <CompaniesTab />}
      {tab === 'users' && <UsersTab />}
      {tab === 'orders' && <OrdersTab />}
      {tab === 'payments' && <PaymentsTab />}
      {tab === 'refunds' && <RefundsTab />}
      {tab === 'settlements' && <SettlementsTab />}
      {tab === 'promoters' && <PromotersTab />}
      {tab === 'ads' && <AdsTab />}
      {tab === 'support' && <SupportTab />}
      {tab === 'blog' && <BlogTab />}
      {tab === 'audit' && <AuditTab />}
      {tab === 'settings' && <SettingsTab />}
    </DashboardShell>
  );
}

/* ---------- overview ---------- */

function OverviewTab() {
  const [data, setData] = useState<{
    stats: { users: number; organizers: number; activeEvents: number; pendingEvents: number; pendingOrgs: number; pendingPromoters: number; grossSales: number; platformRevenue: number; refundRate: string; disputes: number; failedPayments: number; openSupport: number; checkins: number };
    upcomingSettlements: { id: string; title: string; net: number; scheduledFor: string }[];
    recentAudit: { id: string; action: string; target: string; by: string; at: string }[];
  } | null>(null);

  useEffect(() => {
    aget('overview').then(setData).catch(() => {});
  }, []);

  if (!data) return <Skeleton lines={10} />;
  const s = data.stats;

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="TOTAL USERS" value={s.users} tone="fg" sub={`${s.organizers} organizers`} />
        <Stat label="GROSS SALES" value={formatMoney(s.grossSales)} tone="fg" />
        <Stat label="PLATFORM REVENUE" value={formatMoney(s.platformRevenue)} tone="amber" sub={`refund rate ${s.refundRate}%`} />
        <Stat label="ACTIVE EVENTS" value={s.activeEvents} tone="dim" sub={`${s.checkins} tickets scanned`} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="PENDING EVENTS" value={s.pendingEvents} tone="amber" />
        <Stat label="PENDING ORGANIZERS" value={s.pendingOrgs} tone="amber" />
        <Stat label="FAILED PAYMENTS" value={s.failedPayments} tone="red" />
        <Stat label="OPEN SUPPORT" value={s.openSupport} tone="dim" sub={`${s.disputes} reports`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Window title="UPCOMING SETTLEMENTS" statusTone="amber" status="QUEUE">
          {data.upcomingSettlements.length ? (
            <div className="grid gap-2">
              {data.upcomingSettlements.map((x) => (
                <div key={x.id} className="flex justify-between border-b border-dashed border-muted pb-1.5 text-xs last:border-0">
                  <span className="text-fgdim">{x.title}</span>
                  <span className="font-bold text-fg">{formatMoney(x.net)} · {new Date(x.scheduledFor).toLocaleDateString('en-IN')}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-fgdim">// queue clear</p>
          )}
        </Window>
        <Window title="RECENT AUDIT TRAIL" statusTone="dim" status="LOG">
          {data.recentAudit.length ? (
            <div className="grid gap-1.5">
              {data.recentAudit.map((a) => (
                <div key={a.id} className="flex justify-between gap-2 border-b border-dashed border-muted pb-1 text-xs last:border-0">
                  <span className="truncate text-fgdim"><span className="font-bold text-fg">{a.action}</span> {a.target}</span>
                  <span className="shrink-0 text-muted">{a.by} · {new Date(a.at).toLocaleTimeString('en-IN')}</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-fgdim">// no activity</p>
          )}
        </Window>
      </div>

      <Window title="QUICK ACTIONS" statusTone="dim" status="EXPORT">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => window.location.assign('/api/admin?resource=export&kind=orders')}>EXPORT ORDERS</Button>
          <Button size="sm" onClick={() => window.location.assign('/api/admin?resource=export&kind=revenue')}>EXPORT REVENUE</Button>
          <Button size="sm" onClick={() => window.location.assign('/api/admin?resource=export&kind=users')}>EXPORT USERS</Button>
        </div>
      </Window>
    </div>
  );
}

/* ---------- events ---------- */

type AdminEvent = { id: string; slug: string; title: string; status: string; published: boolean; featured: boolean; city: string; startAt: string; organizer: string; orgStatus: string; views: number; salesPaused: boolean };

function EventsTab({ onDone }: { onDone: () => void }) {
  const { toast } = useToast();
  const [rows, setRows] = useState<AdminEvent[] | null>(null);
  const [reason, setReason] = useState('');
  const [reasonFor, setReasonFor] = useState<{ id: string; action: string } | null>(null);

  const load = useCallback(() => {
    aget<{ events: AdminEvent[] }>('events').then((d) => setRows(d.events)).catch(() => setRows([]));
  }, []);
  useEffect(load, [load]);

  const act = async (id: string, action: string, extra?: Record<string, unknown>) => {
    const d = await apatch('event', { id, action, ...extra });
    if (d.error) return toast({ tone: 'err', title: 'ACTION FAILED', body: d.error });
    toast({ tone: 'ok', title: `${action.toUpperCase()} — OK` });
    load();
  };

  if (!rows) return <Skeleton lines={10} />;

  return (
    <Window title="EVENT MODERATION" statusTone={rows.some((e) => e.status === 'PENDING') ? 'warn' : 'ok'} status={`${rows.length} TOTAL`}>
      {rows.length ? (
        <Table headers={['EVENT', 'ORGANIZER', 'DATE', 'STATUS', 'ACTIONS']}>
          {rows.map((e) => (
            <tr key={e.id}>
              <td>
                <Link href={`/event/${e.slug}`} className="text-xs font-black uppercase text-fg hover:text-glow">{e.title}</Link>
                {e.featured ? <Badge tone="amber" className="ml-1">★</Badge> : null}
                <br /><span className="text-[10px] text-muted">{e.city} · {e.views.toLocaleString('en-IN')} views</span>
              </td>
              <td className="text-fgdim">{e.organizer}<br /><StatusChip tone={e.orgStatus === 'VERIFIED' ? 'fg' : 'amber'}>{e.orgStatus}</StatusChip></td>
              <td className="text-fgdim">{new Date(e.startAt).toLocaleDateString('en-IN')}</td>
              <td><StatusChip tone={e.status === 'APPROVED' && e.published ? 'fg' : e.status === 'PENDING' ? 'amber' : 'red'}>{e.status === 'APPROVED' && e.published ? 'LIVE' : e.status}</StatusChip></td>
              <td>
                <div className="flex flex-wrap gap-1">
                  {e.status === 'PENDING' ? (
                    <>
                      <Button size="sm" variant="primary" onClick={() => act(e.id, 'approve')}>APPROVE</Button>
                      <Button size="sm" variant="danger" onClick={() => { setReason(''); setReasonFor({ id: e.id, action: 'reject' }); }}>REJECT</Button>
                      <Button size="sm" onClick={() => { setReason(''); setReasonFor({ id: e.id, action: 'request-changes' }); }}>REQUEST CHANGES</Button>
                    </>
                  ) : null}
                  {e.status === 'APPROVED' && e.published ? (
                    <>
                      <Button size="sm" variant="amber" onClick={() => act(e.id, e.featured ? 'unfeature' : 'feature')}>{e.featured ? 'UNFEATURE' : '★ FEATURE'}</Button>
                      <Button size="sm" variant="danger" onClick={() => act(e.id, 'suspend')}>SUSPEND</Button>
                    </>
                  ) : null}
                  {e.status === 'REJECTED' ? <Button size="sm" onClick={() => act(e.id, 'approve')}>RE-APPROVE</Button> : null}
                </div>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <EmptyState glyph="∅" title="NO EVENTS" />
      )}

      <Modal open={Boolean(reasonFor)} onClose={() => setReasonFor(null)} title={`${reasonFor?.action.toUpperCase()} — MODERATION NOTE`}>
        <div className="grid gap-3">
          <Textarea label="note to organizer" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain the decision…" />
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setReasonFor(null)}>CANCEL</Button>
            <Button size="sm" variant={reasonFor?.action === 'reject' ? 'danger' : 'primary'} onClick={async () => {
              if (!reasonFor) return;
              await act(reasonFor.id, reasonFor.action, { reason });
              setReasonFor(null);
            }}>SEND</Button>
          </div>
        </div>
      </Modal>
    </Window>
  );
}

/* ---------- organizers ---------- */

function OrganizersTab() {
  const { toast } = useToast();
  const [rows, setRows] = useState<{ id: string; name: string; email: string; type: string; legalName: string; pan: string | null; gstin: string | null; bankName: string | null; bankAccount: string | null; city: string | null; status: string; submittedAt: string | null }[] | null>(null);
  const load = useCallback(() => {
    aget<{ organizers: typeof rows extends (infer T)[] | null ? T[] : never }>('organizers').then((d) => setRows(d.organizers as never)).catch(() => setRows([]));
  }, []);
  useEffect(load, [load]);

  if (!rows) return <Skeleton lines={8} />;
  return (
    <Window title="ORGANIZER VERIFICATION QUEUE" statusTone={rows.some((r) => r.status === 'PENDING') ? 'warn' : 'ok'} status={`${rows.length} PROFILES`}>
      {rows.length ? (
        <Table headers={['NAME', 'LEGAL / DOCS', 'KYC', 'STATUS', 'ACTIONS']}>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="font-bold text-fg">{r.name}<br /><span className="text-[10px] font-normal text-muted">{r.email} · {r.type}</span></td>
              <td className="text-fgdim">{r.legalName}<br /><span className="text-[10px] text-muted">{r.city ?? '—'}</span></td>
              <td className="text-fgdim">PAN: {r.pan ?? '—'}<br />GST: {r.gstin ?? '—'}<br /><span className="text-[10px]">{r.bankName} {r.bankAccount}</span></td>
              <td><StatusChip tone={r.status === 'APPROVED' ? 'fg' : r.status === 'PENDING' ? 'amber' : 'red'}>{r.status}</StatusChip></td>
              <td>
                <div className="flex flex-wrap gap-1">
                  {r.status === 'PENDING' || r.status === 'REJECTED' ? (
                    <Button size="sm" variant="primary" onClick={async () => { const d = await apatch('organizer', { id: r.id, action: 'approve' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'APPROVED', body: d.error }); load(); }}>APPROVE</Button>
                  ) : null}
                  {r.status === 'PENDING' ? (
                    <Button size="sm" variant="danger" onClick={async () => { const d = await apatch('organizer', { id: r.id, action: 'reject', reason: 'Documents could not be verified. Please resubmit.' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'REJECTED', body: d.error }); load(); }}>REJECT</Button>
                  ) : null}
                  {r.status === 'APPROVED' ? (
                    <Button size="sm" variant="danger" onClick={async () => { const d = await apatch('organizer', { id: r.id, action: 'suspend' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'SUSPENDED', body: d.error }); load(); }}>SUSPEND</Button>
                  ) : null}
                  {r.status === 'SUSPENDED' ? (
                    <Button size="sm" onClick={async () => { const d = await apatch('organizer', { id: r.id, action: 'activate' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'ACTIVATED', body: d.error }); load(); }}>ACTIVATE</Button>
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <EmptyState glyph="∅" title="NO ORGANIZER PROFILES" />
      )}
    </Window>
  );
}

/* ---------- companies ---------- */

function CompaniesTab() {
  const { toast } = useToast();
  const [rows, setRows] = useState<{ id: string; slug: string; name: string; city: string; status: string; followers: number }[] | null>(null);
  const load = useCallback(() => {
    aget<{ companies: typeof rows extends (infer T)[] | null ? T[] : never }>('companies').then((d) => setRows(d.companies as never)).catch(() => setRows([]));
  }, []);
  useEffect(load, [load]);
  if (!rows) return <Skeleton lines={8} />;
  return (
    <Window title="COMPANY PROFILES" statusTone="dim" status={`${rows.length} COMPANIES`}>
      <Table headers={['COMPANY', 'CITY', 'FOLLOWERS', 'STATUS', 'ACTIONS']}>
        {rows.map((c) => (
          <tr key={c.id}>
            <td><Link href={`/organizer/${c.slug}`} className="font-bold text-fg hover:text-glow">{c.name}</Link></td>
            <td className="text-fgdim">{c.city}</td>
            <td className="text-fgdim">{c.followers.toLocaleString('en-IN')}</td>
            <td><StatusChip tone={c.status === 'VERIFIED' ? 'fg' : c.status === 'SUSPENDED' ? 'red' : 'amber'}>{c.status}</StatusChip></td>
            <td>
              <div className="flex gap-1">
                {c.status !== 'VERIFIED' ? (
                  <Button size="sm" variant="primary" onClick={async () => { const d = await apatch('company', { id: c.id, action: 'verify' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'VERIFIED', body: d.error }); load(); }}>VERIFY</Button>
                ) : null}
                {c.status === 'VERIFIED' ? (
                  <Button size="sm" variant="danger" onClick={async () => { const d = await apatch('company', { id: c.id, action: 'suspend' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'SUSPENDED', body: d.error }); load(); }}>SUSPEND</Button>
                ) : null}
                {c.status === 'SUSPENDED' ? (
                  <Button size="sm" onClick={async () => { const d = await apatch('company', { id: c.id, action: 'restore' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'RESTORED', body: d.error }); load(); }}>RESTORE</Button>
                ) : null}
              </div>
            </td>
          </tr>
        ))}
      </Table>
    </Window>
  );
}

/* ---------- users ---------- */

function UsersTab() {
  const { toast } = useToast();
  const [rows, setRows] = useState<{ id: string; name: string; email: string; role: string; status: string; createdAt: string; twoFactor: boolean }[] | null>(null);
  const load = useCallback(() => {
    aget<{ users: typeof rows extends (infer T)[] | null ? T[] : never }>('users').then((d) => setRows(d.users as never)).catch(() => setRows([]));
  }, []);
  useEffect(load, [load]);
  if (!rows) return <Skeleton lines={8} />;
  return (
    <Window title="USER DIRECTORY" statusTone="dim" status={`${rows.length} USERS`}>
      <Table headers={['USER', 'ROLE', 'STATUS', '2FA', 'SIGNED UP', 'ACTIONS']}>
        {rows.map((u) => (
          <tr key={u.id}>
            <td className="font-bold text-fg">{u.name}<br /><span className="text-[10px] font-normal text-muted">{u.email}</span></td>
            <td><Badge tone="muted">{u.role}</Badge></td>
            <td><StatusChip tone={u.status === 'ACTIVE' ? 'fg' : 'red'}>{u.status}</StatusChip></td>
            <td className="text-fgdim">{u.twoFactor ? '[ON]' : '[OFF]'}</td>
            <td className="text-fgdim">{new Date(u.createdAt).toLocaleDateString('en-IN')}</td>
            <td>
              <div className="flex gap-1">
                {u.status === 'ACTIVE' ? (
                  <Button size="sm" variant="danger" onClick={async () => { const d = await apatch('user', { id: u.id, action: 'suspend' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'SUSPENDED', body: d.error }); load(); }}>SUSPEND</Button>
                ) : (
                  <Button size="sm" onClick={async () => { const d = await apatch('user', { id: u.id, action: 'activate' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'ACTIVATED', body: d.error }); load(); }}>ACTIVATE</Button>
                )}
              </div>
            </td>
          </tr>
        ))}
      </Table>
    </Window>
  );
}

/* ---------- orders / payments / refunds / settlements ---------- */

function OrdersTab() {
  const [rows, setRows] = useState<{ id: string; orderNo: string; title: string; guestName: string; guestEmail: string; status: string; total: number; currency: string; promoCode: string | null; createdAt: string }[] | null>(null);
  useEffect(() => {
    aget<{ orders: typeof rows extends (infer T)[] | null ? T[] : never }>('orders').then((d) => setRows(d.orders as never)).catch(() => setRows([]));
  }, []);
  if (!rows) return <Skeleton lines={8} />;
  return (
    <Window title="ALL ORDERS" statusTone="dim" status={`${rows.length} RECENT`}>
      <Table headers={['ORDER', 'EVENT', 'BUYER', 'TOTAL', 'STATUS']}>
        {rows.map((o) => (
          <tr key={o.id}>
            <td className="font-mono text-xs text-fg">{o.orderNo}<br /><span className="text-[10px] text-muted">{new Date(o.createdAt).toLocaleString('en-IN')}</span></td>
            <td className="text-fgdim">{o.title}</td>
            <td className="text-fgdim">{o.guestName}<br /><span className="text-[10px] text-muted">{o.guestEmail}</span></td>
            <td className="font-bold text-fg">{formatMoney(o.total, o.currency)}{o.promoCode ? <Badge tone="amber" className="ml-1">{o.promoCode}</Badge> : null}</td>
            <td><StatusChip tone={o.status === 'PAID' ? 'fg' : o.status === 'FAILED' || o.status === 'EXPIRED' ? 'red' : 'amber'}>{o.status}</StatusChip></td>
          </tr>
        ))}
      </Table>
    </Window>
  );
}

function PaymentsTab() {
  const [rows, setRows] = useState<{ id: string; orderNo: string; method: string; gateway: string; status: string; amount: number; failureReason: string | null; createdAt: string }[] | null>(null);
  useEffect(() => {
    aget<{ payments: typeof rows extends (infer T)[] | null ? T[] : never }>('payments').then((d) => setRows(d.payments as never)).catch(() => setRows([]));
  }, []);
  if (!rows) return <Skeleton lines={8} />;
  const failed = rows.filter((r) => r.status === 'FAILED').length;
  return (
    <Window title="PAYMENT LEDGER" statusTone={failed > 0 ? 'warn' : 'ok'} status={`${failed} FAILED`}>
      <Table headers={['ORDER', 'METHOD', 'GATEWAY', 'AMOUNT', 'STATUS', 'FAILURE']}>
        {rows.map((p) => (
          <tr key={p.id}>
            <td className="font-mono text-xs text-fg">{p.orderNo}</td>
            <td className="text-fgdim">{p.method}</td>
            <td className="text-fgdim">{p.gateway}</td>
            <td className="font-bold text-fg">{formatMoney(p.amount)}</td>
            <td><StatusChip tone={p.status === 'SUCCESS' ? 'fg' : p.status === 'FAILED' ? 'red' : 'amber'}>{p.status}</StatusChip></td>
            <td className="max-w-[220px] truncate text-[10px] text-red">{p.failureReason}</td>
          </tr>
        ))}
      </Table>
    </Window>
  );
}

function RefundsTab() {
  const { toast } = useToast();
  const [rows, setRows] = useState<{ id: string; orderNo: string; email: string; amount: number; reason: string; status: string; createdAt: string }[] | null>(null);
  const load = useCallback(() => {
    aget<{ refunds: typeof rows extends (infer T)[] | null ? T[] : never }>('refunds').then((d) => setRows(d.refunds as never)).catch(() => setRows([]));
  }, []);
  useEffect(load, [load]);
  if (!rows) return <Skeleton lines={8} />;
  return (
    <Window title="REFUND CENTER" statusTone="warn" status={`${rows.filter((r) => r.status === 'REQUESTED').length} REQUESTED`}>
      <Table headers={['ORDER', 'BUYER', 'AMOUNT', 'REASON', 'STATUS', 'ACTIONS']}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td className="font-mono text-xs text-fg">{r.orderNo}</td>
            <td className="text-fgdim">{r.email}</td>
            <td className="font-bold text-amber">{formatMoney(r.amount)}</td>
            <td className="max-w-[200px] truncate text-fgdim">{r.reason}</td>
            <td><StatusChip tone={r.status === 'PROCESSED' ? 'fg' : r.status === 'REJECTED' ? 'red' : 'amber'}>{r.status}</StatusChip></td>
            <td>
              <div className="flex gap-1">
                {r.status === 'REQUESTED' ? (
                  <>
                    <Button size="sm" variant="primary" onClick={async () => { const d = await apatch('refund', { id: r.id, action: 'process' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'REFUND PROCESSED', body: d.error }); load(); }}>PROCESS</Button>
                    <Button size="sm" variant="danger" onClick={async () => { const d = await apatch('refund', { id: r.id, action: 'reject' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'REJECTED', body: d.error }); load(); }}>REJECT</Button>
                  </>
                ) : null}
              </div>
            </td>
          </tr>
        ))}
      </Table>
    </Window>
  );
}

function SettlementsTab() {
  const { toast } = useToast();
  const [rows, setRows] = useState<{ id: string; title: string; organizer: string; gross: number; net: number; status: string; holdReason: string | null; scheduledFor: string; bankAccount: string | null }[] | null>(null);
  const load = useCallback(() => {
    aget<{ settlements: typeof rows extends (infer T)[] | null ? T[] : never }>('settlements').then((d) => setRows(d.settlements as never)).catch(() => setRows([]));
  }, []);
  useEffect(load, [load]);
  if (!rows) return <Skeleton lines={8} />;
  return (
    <Window title="SETTLEMENT CONTROL" statusTone="amber" status={`${rows.length} RECORDS`}>
      <Table headers={['EVENT', 'ORGANIZER', 'GROSS', 'NET', 'BANK', 'STATUS', 'ACTIONS']}>
        {rows.map((s) => (
          <tr key={s.id}>
            <td className="font-bold text-fg">{s.title}</td>
            <td className="text-fgdim">{s.organizer}</td>
            <td className="text-fgdim">{formatMoney(s.gross)}</td>
            <td className="font-black text-fg">{formatMoney(s.net)}</td>
            <td className="text-fgdim">{s.bankAccount ?? '—'}</td>
            <td>
              <StatusChip tone={s.status === 'PAID' ? 'fg' : s.status === 'HELD' ? 'red' : 'amber'}>{s.status}</StatusChip>
              {s.holdReason ? <p className="text-[10px] text-red">{s.holdReason}</p> : null}
            </td>
            <td>
              <div className="flex gap-1">
                {s.status === 'PENDING' ? (
                  <>
                    <Button size="sm" variant="danger" onClick={async () => { const d = await apatch('settlement', { id: s.id, action: 'hold', reason: 'Suspicious activity — under review' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'HELD', body: d.error }); load(); }}>HOLD</Button>
                    <Button size="sm" variant="primary" onClick={async () => { const d = await apatch('settlement', { id: s.id, action: 'pay' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'MARKED PAID', body: d.error }); load(); }}>MARK PAID</Button>
                  </>
                ) : null}
                {s.status === 'HELD' ? (
                  <Button size="sm" variant="primary" onClick={async () => { const d = await apatch('settlement', { id: s.id, action: 'release' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'RELEASED', body: d.error }); load(); }}>RELEASE HOLD</Button>
                ) : null}
              </div>
            </td>
          </tr>
        ))}
      </Table>
    </Window>
  );
}

/* ---------- promoters ---------- */

function PromotersTab() {
  const { toast } = useToast();
  const [rows, setRows] = useState<{ id: string; name: string; email: string; status: string; bio: string | null; payoutAccount: string | null; totalEarned: number; totalPaid: number }[] | null>(null);
  const load = useCallback(() => {
    aget<{ promoters: typeof rows extends (infer T)[] | null ? T[] : never }>('promoters').then((d) => setRows(d.promoters as never)).catch(() => setRows([]));
  }, []);
  useEffect(load, [load]);
  if (!rows) return <Skeleton lines={6} />;
  return (
    <Window title="PROMOTER NETWORK" statusTone="amber" status={`${rows.length} PROMOTERS`}>
      <Table headers={['PROMOTER', 'REACH', 'EARNED', 'PAID', 'STATUS', 'ACTIONS']}>
        {rows.map((p) => (
          <tr key={p.id}>
            <td className="font-bold text-fg">{p.name}<br /><span className="text-[10px] font-normal text-muted">{p.email}</span></td>
            <td className="max-w-[240px] truncate text-fgdim">{p.bio}</td>
            <td className="font-bold text-amber">{formatMoney(p.totalEarned)}</td>
            <td className="text-fgdim">{formatMoney(p.totalPaid)}</td>
            <td><StatusChip tone={p.status === 'APPROVED' ? 'fg' : p.status === 'PENDING' ? 'amber' : 'red'}>{p.status}</StatusChip></td>
            <td>
              <div className="flex gap-1">
                {p.status === 'PENDING' ? (
                  <>
                    <Button size="sm" variant="primary" onClick={async () => { const d = await apatch('promoter', { id: p.id, action: 'approve' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'APPROVED', body: d.error }); load(); }}>APPROVE</Button>
                    <Button size="sm" variant="danger" onClick={async () => { const d = await apatch('promoter', { id: p.id, action: 'reject' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'REJECTED', body: d.error }); load(); }}>REJECT</Button>
                  </>
                ) : null}
                {p.status === 'APPROVED' ? (
                  <Button size="sm" variant="danger" onClick={async () => { const d = await apatch('promoter', { id: p.id, action: 'suspend' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'SUSPENDED', body: d.error }); load(); }}>SUSPEND</Button>
                ) : null}
              </div>
            </td>
          </tr>
        ))}
      </Table>
    </Window>
  );
}

/* ---------- ads ---------- */

function AdsTab() {
  const { toast } = useToast();
  const [rows, setRows] = useState<{ id: string; kind: string; title: string; subtitle: string | null; active: boolean; priority: number; impressions: number; clicks: number; eventSlug: string | null }[] | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ kind: 'BANNER', title: '', subtitle: '', eventId: '', city: '', priority: 1 });
  const [events, setEvents] = useState<{ id: string; title: string }[]>([]);

  const load = useCallback(() => {
    aget<{ ads: typeof rows extends (infer T)[] | null ? T[] : never }>('ads').then((d) => setRows(d.ads as never)).catch(() => setRows([]));
    aget<{ events: { id: string; title: string; slug: string }[] }>('events').then((d) => setEvents(d.events.map((e) => ({ id: e.id, title: e.title })))).catch(() => {});
  }, []);
  useEffect(load, [load]);

  if (!rows) return <Skeleton lines={6} />;

  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-fgdim">// homepage banners & sponsored placements</p>
        <Button size="sm" variant="primary" onClick={() => setCreateOpen(true)}>+ NEW PLACEMENT</Button>
      </div>
      <Window title="AD INVENTORY" statusTone="dim" status={`${rows.length} PLACEMENTS`}>
        <Table headers={['TITLE', 'TYPE', 'PERFORMANCE', 'PRIORITY', 'STATUS', '']}>
          {rows.map((a) => (
            <tr key={a.id}>
              <td className="font-bold text-fg">{a.title}<br /><span className="text-[10px] font-normal text-muted">{a.subtitle}</span></td>
              <td><Badge tone="muted">{a.kind}</Badge></td>
              <td className="text-fgdim">{a.impressions.toLocaleString('en-IN')} imp<br /><span className="text-[10px]">{a.clicks.toLocaleString('en-IN')} clicks · {a.impressions ? ((a.clicks / a.impressions) * 100).toFixed(2) : 0}% CTR</span></td>
              <td className="text-fgdim">{a.priority}</td>
              <td><StatusChip tone={a.active ? 'fg' : 'dim'}>{a.active ? 'ACTIVE' : 'PAUSED'}</StatusChip></td>
              <td><Button size="sm" variant={a.active ? 'danger' : 'primary'} onClick={async () => { const d = await apatch('ad', { id: a.id, action: 'toggle' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : a.active ? 'PAUSED' : 'ACTIVATED', body: d.error }); load(); }}>{a.active ? 'PAUSE' : 'ACTIVATE'}</Button></td>
            </tr>
          ))}
        </Table>
      </Window>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="NEW AD PLACEMENT">
        <div className="grid gap-3">
          <Field label="type">
            <select className="input" value={form.kind} onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}>
              <option value="BANNER">homepage banner</option>
              <option value="FEATURED_EVENT">featured event</option>
              <option value="CATEGORY_SPOTLIGHT">category spotlight</option>
            </select>
          </Field>
          <Input label="title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} required />
          <Input label="subtitle" value={form.subtitle} onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))} />
          <Field label="linked event">
            <select className="input" value={form.eventId} onChange={(e) => setForm((f) => ({ ...f, eventId: e.target.value }))}>
              <option value="">none</option>
              {events.map((e) => (
                <option key={e.id} value={e.id}>{e.title}</option>
              ))}
            </select>
          </Field>
          <Input label="priority (higher = first)" type="number" value={form.priority} onChange={(e) => setForm((f) => ({ ...f, priority: Number(e.target.value) }))} />
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setCreateOpen(false)}>CANCEL</Button>
            <Button size="sm" variant="primary" onClick={async () => {
              const res = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resource: 'ads', ...form }) });
              const d = await res.json();
              if (d.error) return toast({ tone: 'err', title: 'FAILED', body: d.error });
              toast({ tone: 'ok', title: 'PLACEMENT LIVE' });
              setCreateOpen(false);
              setForm({ kind: 'BANNER', title: '', subtitle: '', eventId: '', city: '', priority: 1 });
              load();
            }}>CREATE</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* ---------- support ---------- */

function SupportTab() {
  const { toast } = useToast();
  const [rows, setRows] = useState<{ id: string; ticketNo: string; email: string; subject: string; category: string; status: string; priority: string; createdAt: string; replies: string; body: string }[] | null>(null);
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const load = useCallback(() => {
    aget<{ tickets: typeof rows extends (infer T)[] | null ? T[] : never }>('support').then((d) => setRows(d.tickets as never)).catch(() => setRows([]));
  }, []);
  useEffect(load, [load]);
  if (!rows) return <Skeleton lines={8} />;
  return (
    <Window title="SUPPORT QUEUE" statusTone="warn" status={`${rows.filter((r) => r.status === 'OPEN').length} OPEN`}>
      <Table headers={['TICKET', 'SUBJECT', 'CATEGORY', 'STATUS', 'ACTIONS']}>
        {rows.map((t) => (
          <tr key={t.id}>
            <td className="font-mono text-xs text-fg">{t.ticketNo}<br /><span className="text-[10px] text-muted">{t.email}</span></td>
            <td className="max-w-[260px]">
              <p className="truncate font-bold text-fg">{t.subject}</p>
              <p className="line-clamp-2 text-[10px] text-fgdim">{t.body}</p>
            </td>
            <td><Badge tone={t.category === 'REPORT' ? 'red' : 'muted'}>{t.category}</Badge></td>
            <td><StatusChip tone={t.status === 'OPEN' ? 'amber' : t.status === 'RESOLVED' ? 'fg' : 'dim'}>{t.status}</StatusChip></td>
            <td>
              <div className="flex gap-1">
                <Button size="sm" variant="primary" onClick={() => { setReplyFor(t.id); setReply(''); }}>REPLY</Button>
                {t.status !== 'RESOLVED' ? (
                  <Button size="sm" onClick={async () => { const d = await apatch('support', { id: t.id, action: 'close' }); toast({ tone: 'ok', title: d.error ? 'FAILED' : 'CLOSED', body: d.error }); load(); }}>CLOSE</Button>
                ) : null}
              </div>
            </td>
          </tr>
        ))}
      </Table>

      <Modal open={Boolean(replyFor)} onClose={() => setReplyFor(null)} title="REPLY TO TICKET">
        <div className="grid gap-3">
          {(() => {
            const t = rows.find((r) => r.id === replyFor);
            const replies = safeJson<{ from: string; body: string; at: string }[]>(t?.replies, []);
            return replies.length ? (
              <div className="grid gap-1.5 border border-dashed border-muted p-2 text-xs">
                {replies.map((r, i) => (
                  <p key={i} className="text-fgdim"><span className="font-bold text-fg">{r.from}:</span> {r.body}</p>
                ))}
              </div>
            ) : null;
          })()}
          <Textarea label="reply" value={reply} onChange={(e) => setReply(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setReplyFor(null)}>CANCEL</Button>
            <Button size="sm" variant="primary" onClick={async () => {
              const d = await apatch('support', { id: replyFor, action: 'reply', reply });
              if (d.error) return toast({ tone: 'err', title: 'FAILED', body: d.error });
              toast({ tone: 'ok', title: 'REPLY SENT' });
              setReplyFor(null);
              load();
            }}>SEND REPLY</Button>
          </div>
        </div>
      </Modal>
    </Window>
  );
}

/* ---------- blog ---------- */

function BlogTab() {
  const { toast } = useToast();
  const [rows, setRows] = useState<{ id: string; slug: string; title: string; category: string; published: boolean; excerpt: string }[] | null>(null);
  const [form, setForm] = useState({ title: '', slug: '', category: 'guides', excerpt: '', body: '', published: true });
  const load = useCallback(() => {
    aget<{ posts: typeof rows extends (infer T)[] | null ? T[] : never }>('blog').then((d) => setRows(d.posts as never)).catch(() => setRows([]));
  }, []);
  useEffect(load, [load]);
  if (!rows) return <Skeleton lines={6} />;
  return (
    <div className="grid gap-4">
      <Window title="BLOG & GUIDES" statusTone="dim" status={`${rows.length} POSTS`}>
        <Table headers={['TITLE', 'CATEGORY', 'STATUS', '']}>
          {rows.map((p) => (
            <tr key={p.id}>
              <td><Link href={`/blog/${p.slug}`} className="font-bold text-fg hover:text-glow">{p.title}</Link></td>
              <td><Badge tone="muted">{p.category}</Badge></td>
              <td><StatusChip tone={p.published ? 'fg' : 'dim'}>{p.published ? 'PUBLISHED' : 'DRAFT'}</StatusChip></td>
              <td><Button size="sm" onClick={() => window.location.assign(`/blog/${p.slug}`)}>VIEW</Button></td>
            </tr>
          ))}
        </Table>
      </Window>
      <Window title="NEW / EDIT POST" statusTone="dim" status="EDITOR">
        <div className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="title" value={form.title} onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))} />
            <Input label="slug (optional)" value={form.slug} onChange={(e) => setForm((f) => ({ ...f, slug: e.target.value }))} placeholder="auto-generated" optional />
          </div>
          <Input label="excerpt" value={form.excerpt} onChange={(e) => setForm((f) => ({ ...f, excerpt: e.target.value }))} />
          <Textarea label="body (paragraphs separated by blank lines)" value={form.body} onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))} className="min-h-40" />
          <label className="flex items-center gap-2 text-xs text-fgdim"><input type="checkbox" className="accent-[#33ff00]" checked={form.published} onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))} /> published</label>
          <div className="flex justify-end">
            <Button variant="primary" onClick={async () => {
              const res = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resource: 'blog', ...form }) });
              const d = await res.json();
              if (d.error) return toast({ tone: 'err', title: 'SAVE FAILED', body: d.error });
              toast({ tone: 'ok', title: 'POST SAVED' });
              setForm({ title: '', slug: '', category: 'guides', excerpt: '', body: '', published: true });
              load();
            }}>SAVE POST</Button>
          </div>
        </div>
      </Window>
    </div>
  );
}

/* ---------- audit ---------- */

function AuditTab() {
  const [rows, setRows] = useState<{ id: string; action: string; targetType: string; targetId: string | null; meta: string; by: string; at: string }[] | null>(null);
  useEffect(() => {
    aget<{ logs: typeof rows extends (infer T)[] | null ? T[] : never }>('audit').then((d) => setRows(d.logs as never)).catch(() => setRows([]));
  }, []);
  if (!rows) return <Skeleton lines={10} />;
  return (
    <Window title="AUDIT LOG" statusTone="dim" status={`${rows.length} ENTRIES`}>
      <Table headers={['WHEN', 'ACTOR', 'ACTION', 'TARGET', 'META']}>
        {rows.map((l) => (
          <tr key={l.id}>
            <td className="whitespace-nowrap text-fgdim">{new Date(l.at).toLocaleString('en-IN')}</td>
            <td className="text-fgdim">{l.by}</td>
            <td className="font-bold text-fg">{l.action}</td>
            <td className="text-fgdim">{l.targetType}{l.targetId ? `#${l.targetId.slice(0, 8)}` : ''}</td>
            <td className="max-w-[180px] truncate text-[10px] text-muted">{l.meta}</td>
          </tr>
        ))}
      </Table>
    </Window>
  );
}

/* ---------- settings ---------- */

function SettingsTab() {
  const { toast } = useToast();
  const [data, setData] = useState<{ fees: { platformFeePct: number; paymentFeePct: number; gstPct: number; minimumFee: number }; platform: { supportEmail: string; currency: string; holdPeriodDays: number } } | null>(null);
  const [announce, setAnnounce] = useState({ title: '', message: '', role: '' });
  const [coupon, setCoupon] = useState({ code: '', value: 10, type: 'PERCENT', maxUses: '' });

  useEffect(() => {
    aget<typeof data>('settings').then(setData).catch(() => {});
  }, []);

  if (!data) return <Skeleton lines={6} />;

  const saveFees = async () => {
    const res = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resource: 'settings', ...data.fees, ...data.platform }) });
    const d = await res.json();
    toast({ tone: d.error ? 'err' : 'ok', title: d.error ? 'SAVE FAILED' : 'SETTINGS SAVED', body: d.error });
  };

  return (
    <div className="grid gap-4">
      <Window title="COMMISSIONS & FEES" statusTone="dim" status="LIVE">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Input label="platform fee %" type="number" step="0.1" value={data.fees.platformFeePct} onChange={(e) => setData((d) => d && ({ ...d, fees: { ...d.fees, platformFeePct: Number(e.target.value) } }))} />
          <Input label="payment fee %" type="number" step="0.1" value={data.fees.paymentFeePct} onChange={(e) => setData((d) => d && ({ ...d, fees: { ...d.fees, paymentFeePct: Number(e.target.value) } }))} />
          <Input label="gst %" type="number" step="0.1" value={data.fees.gstPct} onChange={(e) => setData((d) => d && ({ ...d, fees: { ...d.fees, gstPct: Number(e.target.value) } }))} />
          <Input label="minimum fee (paise)" type="number" value={data.fees.minimumFee} onChange={(e) => setData((d) => d && ({ ...d, fees: { ...d.fees, minimumFee: Number(e.target.value) } }))} />
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Input label="support email" value={data.platform.supportEmail} onChange={(e) => setData((d) => d && ({ ...d, platform: { ...d.platform, supportEmail: e.target.value } }))} />
          <Input label="settlement hold period (days)" type="number" value={data.platform.holdPeriodDays} onChange={(e) => setData((d) => d && ({ ...d, platform: { ...d.platform, holdPeriodDays: Number(e.target.value) } }))} />
        </div>
        <div className="mt-3 flex justify-end"><Button variant="primary" onClick={saveFees}>SAVE SETTINGS</Button></div>
      </Window>

      <div className="grid gap-4 lg:grid-cols-2">
        <Window title="BROADCAST ANNOUNCEMENT" statusTone="amber" status="ALL USERS">
          <div className="grid gap-3">
            <Input label="title" value={announce.title} onChange={(e) => setAnnounce((a) => ({ ...a, title: e.target.value }))} placeholder="Scheduled maintenance" />
            <Textarea label="message" value={announce.message} onChange={(e) => setAnnounce((a) => ({ ...a, message: e.target.value }))} />
            <Field label="audience">
              <select className="input" value={announce.role} onChange={(e) => setAnnounce((a) => ({ ...a, role: e.target.value }))}>
                <option value="">everyone</option>
                <option value="CUSTOMER">customers</option>
                <option value="ORGANIZER">organizers</option>
                <option value="PROMOTER">promoters</option>
              </select>
            </Field>
            <div className="flex justify-end">
              <Button variant="amber" onClick={async () => {
                const res = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resource: 'announcement', ...announce }) });
                const d = await res.json();
                toast({ tone: d.error ? 'err' : 'ok', title: d.error ? 'FAILED' : `SENT TO ${d.count} USERS`, body: d.error });
              }}>SEND</Button>
            </div>
          </div>
        </Window>
        <Window title="PLATFORM COUPON" statusTone="dim" status="PROMO">
          <div className="grid gap-3">
            <div className="grid grid-cols-2 gap-2">
              <Input label="code" value={coupon.code} onChange={(e) => setCoupon((c) => ({ ...c, code: e.target.value.toUpperCase() }))} placeholder="FESTIVAL10" />
              <Input label="value" type="number" value={coupon.value} onChange={(e) => setCoupon((c) => ({ ...c, value: Number(e.target.value) }))} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="type">
                <select className="input" value={coupon.type} onChange={(e) => setCoupon((c) => ({ ...c, type: e.target.value }))}>
                  <option value="PERCENT">% off</option>
                  <option value="FIXED">₹ off</option>
                </select>
              </Field>
              <Input label="max uses (optional)" type="number" value={coupon.maxUses} onChange={(e) => setCoupon((c) => ({ ...c, maxUses: e.target.value }))} optional />
            </div>
            <div className="flex justify-end">
              <Button variant="primary" onClick={async () => {
                const res = await fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ resource: 'coupon', ...coupon }) });
                const d = await res.json();
                toast({ tone: d.error ? 'err' : 'ok', title: d.error ? 'FAILED' : `COUPON ${coupon.code} LIVE`, body: d.error });
              }}>CREATE COUPON</Button>
            </div>
          </div>
        </Window>
      </div>
    </div>
  );
}
