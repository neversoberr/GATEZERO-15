'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Plus, Pause, Play, Trash2, Copy, Download, Users, Megaphone, Landmark, Settings2, LayoutDashboard, CalendarRange, UserPlus } from 'lucide-react';
import { DashboardShell } from './DashboardShell';
import { Window } from '@/components/ui/Window';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Badge, StatusChip } from '@/components/ui/Badge';
import { Table } from '@/components/ui/Table';
import { Input, Field, Textarea } from '@/components/ui/Field';
import { EmptyState, Skeleton, Stat, ProgressBar } from '@/components/ui/misc';
import { Modal } from '@/components/ui/Modal';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useToast } from '@/components/ui/Toaster';
import { useSession } from '@/components/Providers';
import { formatMoney, formatEventDate, safeJson } from '@/lib/utils';

const NAV = [
  { id: 'overview', label: 'Overview' },
  { id: 'events', label: 'Events' },
  { id: 'attendees', label: 'Attendees' },
  { id: 'promotions', label: 'Promotions' },
  { id: 'finance', label: 'Finance' },
  { id: 'team', label: 'Team' },
  { id: 'affiliates', label: 'Affiliates' },
  { id: 'settings', label: 'Settings' },
];

async function jget<T = any>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

type OrgEvent = {
  id: string; slug: string; title: string; status: string; published: boolean; salesPaused: boolean;
  featured: boolean; startAt: string; views: number; capacity: number; remaining: number; sold: number;
};

export function OrgDashboard({ pendingApproval }: { pendingApproval: boolean }) {
  const session = useSession();
  const router = useRouter();
  const { toast } = useToast();
  const [tab, setTab] = useState('overview');

  return (
    <DashboardShell title="ORGANIZER DASHBOARD" userLabel={session?.orgName ?? session?.name ?? 'organizer'} nav={NAV} active={tab} onSelect={setTab}>
      {pendingApproval ? (
        <div className="window mb-4 border-amber p-4 text-xs">
          <p className="font-bold text-amber">[WARN] VERIFICATION IN PROGRESS</p>
          <p className="mt-1 text-fgdim">
            Your KYC documents are under review. You can draft events, but publishing and payouts unlock after approval
            (usually within 48h).
          </p>
        </div>
      ) : null}
      {tab === 'overview' && <OverviewTab />}
      {tab === 'events' && <EventsTab />}
      {tab === 'attendees' && <AttendeesTab />}
      {tab === 'promotions' && <PromotionsTab />}
      {tab === 'finance' && <FinanceTab />}
      {tab === 'team' && <TeamTab />}
      {tab === 'affiliates' && <AffiliatesTab />}
      {tab === 'settings' && <SettingsTab />}
    </DashboardShell>
  );
}

/* ---------------- overview ---------------- */

function OverviewTab() {
  const [data, setData] = useState<{
    stats: { gross: number; fees: number; gst: number; net: number; orders: number; ticketsSold: number; remaining: number; views: number; checkoutStarts: number; checkoutCompletes: number };
    events: OrgEvent[];
    refunds: { id: string; orderNo: string; title: string; amount: number; currency: string; status: string; reason: string }[];
    settlements: { id: string; title: string; net: number; status: string; scheduledFor: string }[];
    traffic: { source: string; count: number }[];
    byDate: { date: string; total: number }[];
    byTier: { name: string; qty: number; revenue: number }[];
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const { toast } = useToast();

  const load = useCallback(() => {
    jget('/api/org/overview').then(setData).catch(() => toast({ tone: 'err', title: 'LOAD FAILED' }));
  }, [toast]);
  useEffect(load, [load]);

  if (!data) return <Skeleton lines={10} />;
  const s = data.stats;
  const conversion = s.checkoutStarts > 0 ? ((s.checkoutCompletes / s.checkoutStarts) * 100).toFixed(1) : '0';

  const refundAction = async (id: string, action: 'approve' | 'reject') => {
    setBusy(true);
    try {
      const res = await fetch('/api/org/refunds', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, action }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? 'Failed');
      toast({ tone: 'ok', title: action === 'approve' ? 'REFUND APPROVED' : 'REFUND DECLINED' });
      load();
    } catch (e) {
      toast({ tone: 'err', title: 'ACTION FAILED', body: e instanceof Error ? e.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="GROSS SALES" value={formatMoney(s.gross)} tone="fg" />
        <Stat label="NET REVENUE" value={formatMoney(s.net)} tone="amber" sub={`fees ${formatMoney(s.fees)} · gst ${formatMoney(s.gst)}`} />
        <Stat label="TICKETS SOLD" value={s.ticketsSold} sub={`${s.remaining} remaining`} tone="dim" />
        <Stat label="PAGE VIEWS" value={s.views.toLocaleString('en-IN')} sub={`conversion ${conversion}%`} tone="dim" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Window title="SALES BY DAY (30D)" statusTone="dim" status="CHART" className="lg:col-span-2">
          {data.byDate.length ? (
            <pre aria-hidden="true" className="ascii overflow-x-auto text-[10px] text-fg">
              {(() => {
                const max = Math.max(...data.byDate.map((d) => d.total), 1);
                return data.byDate.slice(-18).map((d) => {
                  const bar = Math.max(1, Math.round((d.total / max) * 24));
                  return `${d.date.slice(5)} ${'█'.repeat(bar)}${'·'.repeat(Math.max(0, 24 - bar))} ${formatMoney(d.total, 'INR', true)}\n`;
                }).join('');
              })()}
            </pre>
          ) : (
            <p className="text-xs text-fgdim">// no sales yet</p>
          )}
        </Window>
        <Window title="TRAFFIC SOURCES" statusTone="dim" status="UTM">
          {data.traffic.length ? (
            <div className="grid gap-2">
              {data.traffic.slice(0, 6).map((t) => {
                const total = data.traffic.reduce((x, y) => x + y.count, 0) || 1;
                return (
                  <div key={t.source} className="text-xs">
                    <div className="flex justify-between"><span className="text-fgdim">{t.source}</span><span className="font-bold text-fg">{t.count}</span></div>
                    <ProgressBar value={t.count} max={total} showPct={false} />
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-fgdim">// no traffic recorded</p>
          )}
        </Window>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Window title="SALES BY TICKET TYPE" statusTone="dim" status="DATA">
          {data.byTier.length ? (
            <Table headers={['TIER', 'QTY', 'REVENUE']}>
              {data.byTier.map((t) => (
                <tr key={t.name}>
                  <td className="text-fgdim">{t.name}</td>
                  <td className="font-bold text-fg">{t.qty}</td>
                  <td className="font-bold text-amber">{formatMoney(t.revenue)}</td>
                </tr>
              ))}
            </Table>
          ) : (
            <p className="text-xs text-fgdim">// no tier sales</p>
          )}
        </Window>
        <Window title="REFUND REQUESTS" statusTone="warn" status={data.refunds.length ? `${data.refunds.length} OPEN` : 'CLEAR'}>
          {data.refunds.length ? (
            <div className="grid gap-2">
              {data.refunds.map((r) => (
                <div key={r.id} className="border border-amber/40 bg-amber/5 p-3">
                  <p className="text-xs font-black uppercase text-fg">{r.orderNo} — {r.title}</p>
                  <p className="mt-1 text-[11px] text-fgdim">{r.reason}</p>
                  <div className="mt-2 flex items-center justify-between">
                    <p className="text-sm font-black text-amber">{formatMoney(r.amount, r.currency)}</p>
                    <div className="flex gap-1">
                      <Button size="sm" variant="primary" disabled={busy} onClick={() => refundAction(r.id, 'approve')}>APPROVE</Button>
                      <Button size="sm" variant="danger" disabled={busy} onClick={() => refundAction(r.id, 'reject')}>DECLINE</Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-fgdim">// no pending refund requests</p>
          )}
        </Window>
      </div>

      {data.settlements.length ? (
        <Window title="UPCOMING SETTLEMENTS" statusTone="ok" status="QUEUED">
          <Table headers={['EVENT', 'NET', 'STATUS', 'PAYOUT DATE']}>
            {data.settlements.map((st) => (
              <tr key={st.id}>
                <td className="text-fgdim">{st.title}</td>
                <td className="font-bold text-fg">{formatMoney(st.net)}</td>
                <td><StatusChip tone={st.status === 'PENDING' ? 'fg' : 'amber'}>{st.status}</StatusChip></td>
                <td className="text-fgdim">{formatEventDate(new Date(st.scheduledFor))}</td>
              </tr>
            ))}
          </Table>
        </Window>
      ) : null}
    </div>
  );
}

/* ---------------- events ---------------- */

function EventsTab() {
  const { toast } = useToast();
  const [events, setEvents] = useState<OrgEvent[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<OrgEvent | null>(null);

  const load = useCallback(() => {
    jget('/api/org/events').then((d) => setEvents(d.events)).catch(() => setEvents([]));
  }, []);
  useEffect(load, [load]);

  const action = async (e: OrgEvent, act: string) => {
    setBusy(true);
    try {
      const res = await fetch('/api/org/events', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: e.id, action: act }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error ?? 'Failed');
      toast({ tone: 'ok', title: `ACTION: ${act.toUpperCase()} — OK` });
      load();
    } catch (err) {
      toast({ tone: 'err', title: 'FAILED', body: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  const duplicate = async (e: OrgEvent) => {
    const res = await fetch('/api/org/duplicate-event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: e.id }) });
    const d = await res.json();
    if (!res.ok) return toast({ tone: 'err', title: 'DUPLICATE FAILED', body: d.error });
    toast({ tone: 'ok', title: 'EVENT DUPLICATED', body: 'Draft created from this event.' });
    load();
  };

  if (!events) return <Skeleton lines={8} />;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-fgdim">// {events.length} event{events.length === 1 ? '' : 's'} total — drafts, live and past</p>
        <ButtonLink href="/org/new" variant="primary"><Plus size={13} /> CREATE EVENT</ButtonLink>
      </div>
      {events.length ? (
        <Table headers={['EVENT', 'DATE', 'SALES', 'STATUS', 'ACTIONS']}>
          {events.map((e) => (
            <tr key={e.id}>
              <td>
                <Link href={`/event/${e.slug}`} className="text-xs font-black uppercase text-fg hover:text-glow">{e.title}</Link>
                {e.featured ? <Badge tone="amber" className="ml-1">★</Badge> : null}
                <br /><span className="text-[10px] text-muted">{e.views.toLocaleString('en-IN')} views</span>
              </td>
              <td className="text-fgdim">{formatEventDate(new Date(e.startAt))}</td>
              <td>
                <span className="font-bold text-fg">{e.sold}</span>
                <span className="text-muted">/{e.capacity}</span>
                <ProgressBar value={e.sold} max={e.capacity || 1} showPct={false} />
              </td>
              <td>
                <StatusChip tone={e.status === 'APPROVED' && e.published ? 'fg' : e.status === 'PENDING' ? 'amber' : e.status === 'CANCELLED' ? 'red' : 'dim'}>
                  {e.status === 'APPROVED' && e.published ? 'LIVE' : e.status}
                </StatusChip>
                {e.salesPaused ? <Badge tone="amber" className="ml-1">PAUSED</Badge> : null}
              </td>
              <td>
                <div className="flex flex-wrap gap-1">
                  <Button size="sm" disabled={busy} onClick={() => window.location.assign(`/org/events/${e.id}`)}><Users size={11} /> MANAGE</Button>
                  {e.status === 'DRAFT' || e.status === 'REJECTED' ? <Button size="sm" variant="primary" disabled={busy} onClick={() => action(e, 'publish')}>SUBMIT</Button> : null}
                  {e.status === 'APPROVED' && e.published ? <Button size="sm" variant="amber" disabled={busy} onClick={() => action(e, e.salesPaused ? 'resume' : 'pause')}>{e.salesPaused ? <Play size={11} /> : <Pause size={11} />}{e.salesPaused ? 'RESUME' : 'PAUSE'}</Button> : null}
                  <Button size="sm" disabled={busy} onClick={() => duplicate(e)}><Copy size={11} /></Button>
                  <Button size="sm" variant="danger" disabled={busy} onClick={() => setDeleteTarget(e)}><Trash2 size={11} /></Button>
                </div>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <EmptyState glyph="∅" title="NO EVENTS YET" body="Create your first event — the builder takes about five minutes." action={<ButtonLink href="/org/new" variant="primary">CREATE EVENT</ButtonLink>} />
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          const res = await fetch(`/api/org/events?id=${deleteTarget.id}`, { method: 'DELETE' });
          if (res.ok) {
            toast({ tone: 'ok', title: 'EVENT DELETED' });
            setDeleteTarget(null);
            load();
          } else {
            toast({ tone: 'err', title: 'DELETE FAILED' });
          }
        }}
        title="DELETE EVENT"
        message={`Delete “${deleteTarget?.title}”? Orders and attendee records are kept for audit; the event becomes unreachable.`}
        confirmLabel="DELETE"
        danger
      />
    </div>
  );
}

/* ---------------- attendees ---------------- */

function AttendeesTab() {
  const { toast } = useToast();
  const [events, setEvents] = useState<OrgEvent[] | null>(null);
  const [eventId, setEventId] = useState('');
  const [tiers, setTiers] = useState<{ id: string; name: string }[]>([]);
  const [attendees, setAttendees] = useState<{ id: string; name: string; email: string | null; phone: string | null; qty: number; tier: string; orderNo: string; checkedIn: number; tickets: number; answers: string }[] | null>(null);
  const [compOpen, setCompOpen] = useState(false);
  const [compNames, setCompNames] = useState('');
  const [compQty, setCompQty] = useState(1);
  const [compTierId, setCompTierId] = useState('');

  useEffect(() => {
    jget('/api/org/events').then((d) => {
      setEvents(d.events);
      if (d.events[0]) {
        setEventId(d.events[0].id);
        jget(`/api/org/attendees?eventId=${d.events[0].id}&tiers=1`).then((x) => {
          const t = (x as { tiers?: { id: string; name: string }[] }).tiers;
          if (t) setTiers(t);
        }).catch(() => {});
      }
    }).catch(() => setEvents([]));
  }, []);

  const loadAttendees = useCallback((id: string) => {
    setAttendees(null);
    jget(`/api/org/attendees?eventId=${id}`).then((d) => setAttendees(d.attendees)).catch(() => setAttendees([]));
  }, []);
  useEffect(() => {
    if (eventId) loadAttendees(eventId);
  }, [eventId, loadAttendees]);

  const issueComps = async () => {
    const res = await fetch('/api/org/comps', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ eventId, tierId: compTierId, qty: compQty, names: compNames.split(',').map((s) => s.trim()).filter(Boolean) }),
    });
    const d = await res.json();
    if (!res.ok) return toast({ tone: 'err', title: 'COMP ISSUE FAILED', body: d.error });
    toast({ tone: 'ok', title: `${compQty} COMP TICKET${compQty > 1 ? 'S' : ''} ISSUED`, body: d.tickets.join(', ') });
    setCompOpen(false);
    loadAttendees(eventId);
  };

  const event = events?.find((e) => e.id === eventId);

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Field label="event">
          <select className="input w-auto" value={eventId} onChange={(e) => setEventId(e.target.value)}>
            {events?.map((e) => (
              <option key={e.id} value={e.id}>{e.title}</option>
            ))}
          </select>
        </Field>
        <div className="ml-auto flex gap-2">
          {eventId ? (
            <Button size="sm" onClick={() => window.location.assign(`/api/org/export-attendees?eventId=${eventId}`)}><Download size={12} /> EXPORT CSV</Button>
          ) : null}
          <Button size="sm" variant="amber" onClick={() => setCompOpen(true)}>ISSUE COMPS</Button>
        </div>
      </div>

      {attendees ? (
        attendees.length ? (
          <Window title="ATTENDEE LIST" statusTone="dim" status={`${attendees.length} GROUPS`}>
            <Table headers={['ATTENDEE', 'CONTACT', 'TIER', 'TICKETS', 'CHECK-IN', 'ANSWERS']}>
              {attendees.map((a) => (
                <tr key={a.id}>
                  <td className="font-bold text-fg">{a.name}<br /><span className="text-[10px] font-normal text-muted">{a.orderNo}</span></td>
                  <td className="text-fgdim">{a.email}<br /><span className="text-[10px] text-muted">{a.phone}</span></td>
                  <td className="text-fgdim">{a.tier}</td>
                  <td className="font-bold text-fg">{a.tickets}</td>
                  <td><StatusChip tone={a.checkedIn > 0 ? 'fg' : 'dim'}>{a.checkedIn}/{a.tickets}</StatusChip></td>
                  <td className="max-w-[180px] truncate text-[10px] text-muted">{safeJson<Record<string, string>>(a.answers, {}) && Object.entries(safeJson<Record<string, string>>(a.answers, {})).map(([k, v]) => `${k}: ${v}`).join(' · ')}</td>
                </tr>
              ))}
            </Table>
          </Window>
        ) : (
          <EmptyState glyph="∅" title="NO ATTENDEES YET" body="Sales will appear here the moment someone books." />
        )
      ) : (
        <Skeleton lines={6} />
      )}

      <Modal open={compOpen} onClose={() => setCompOpen(false)} title="ISSUE COMPLIMENTARY TICKETS">
        <div className="grid gap-3">
          <Field label="ticket tier">
            <select className="input" value={compTierId} onChange={(e) => setCompTierId(e.target.value)}>
              <option value="">-- select tier</option>
              {tiers.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </Field>
          <Input label="quantity" type="number" min={1} max={50} value={compQty} onChange={(e) => setCompQty(Number(e.target.value))} />
          <Input label="guest names (comma separated)" value={compNames} onChange={(e) => setCompNames(e.target.value)} placeholder="VIP Guest 1, VIP Guest 2" />
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setCompOpen(false)}>CANCEL</Button>
            <Button size="sm" variant="amber" onClick={issueComps} disabled={!compTierId}>ISSUE</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* ---------------- promotions ---------------- */

function PromotionsTab() {
  const { toast } = useToast();
  const [promos, setPromos] = useState<{ id: string; code: string; type: string; value: number; scope: string; active: boolean; usedCount: number; maxUses: number | null; expiresAt: string | null; eventTitle: string | null; affiliateName: string | null; revenue: number; discounts: number; orders: number }[] | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ code: '', type: 'PERCENT', value: 10, eventId: '', maxUses: '', expiresAt: '' });
  const [events, setEvents] = useState<{ id: string; title: string }[]>([]);

  const load = useCallback(() => {
    jget('/api/org/promos').then((d) => setPromos(d.promos)).catch(() => setPromos([]));
    jget('/api/org/events').then((d) => setEvents(d.events.map((e: OrgEvent) => ({ id: e.id, title: e.title })))).catch(() => {});
  }, []);
  useEffect(load, [load]);

  const create = async () => {
    const res = await fetch('/api/org/promos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...form, maxUses: form.maxUses ? Number(form.maxUses) : undefined }),
    });
    const d = await res.json();
    if (!res.ok) return toast({ tone: 'err', title: 'CREATE FAILED', body: d.error });
    toast({ tone: 'ok', title: 'PROMO LIVE', body: `${form.code.toUpperCase()} is active.` });
    setCreateOpen(false);
    setForm({ code: '', type: 'PERCENT', value: 10, eventId: '', maxUses: '', expiresAt: '' });
    load();
  };

  if (!promos) return <Skeleton lines={6} />;

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-fgdim">// promo codes, referral codes and affiliate-linked discounts</p>
        <Button size="sm" variant="primary" onClick={() => setCreateOpen(true)}><Plus size={13} /> NEW PROMO CODE</Button>
      </div>

      <Window title="PROMO PERFORMANCE" statusTone="dim" status={`${promos.length} CODES`}>
        {promos.length ? (
          <Table headers={['CODE', 'SCOPE', 'DISCOUNT', 'USED', 'ORDERS', 'REVENUE', 'STATUS', '']}>
            {promos.map((p) => (
              <tr key={p.id}>
                <td className="font-mono font-black text-fg">{p.code}</td>
                <td className="text-fgdim">{p.scope === 'EVENT' ? p.eventTitle ?? 'event' : 'PLATFORM'}{p.affiliateName ? <Badge tone="amber" className="ml-1">AFF: {p.affiliateName}</Badge> : null}</td>
                <td className="text-fgdim">{p.type === 'PERCENT' ? `${p.value}%` : formatMoney(p.value)}</td>
                <td className="font-bold text-fg">{p.usedCount}{p.maxUses ? `/${p.maxUses}` : ''}</td>
                <td className="text-fgdim">{p.orders}</td>
                <td className="font-bold text-amber">{formatMoney(p.revenue)}</td>
                <td><StatusChip tone={p.active ? 'fg' : 'dim'}>{p.active ? 'ACTIVE' : 'OFF'}</StatusChip></td>
                <td>
                  <Button size="sm" variant="danger" onClick={async () => {
                    const res = await fetch(`/api/org/promos?id=${p.id}`, { method: 'DELETE' });
                    if (res.ok) { toast({ tone: 'ok', title: 'PROMO DELETED' }); load(); }
                  }}><Trash2 size={11} /></Button>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <EmptyState glyph="∅" title="NO PROMO CODES" body="Create a code to drive urgency — track every order it brings." />
        )}
      </Window>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="NEW PROMO CODE">
        <div className="grid gap-3">
          <Input label="code" value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))} placeholder="EARLYBIRD20" />
          <div className="grid grid-cols-2 gap-2">
            <Field label="type">
              <select className="input" value={form.type} onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}>
                <option value="PERCENT">% off</option>
                <option value="FIXED">₹ off</option>
              </select>
            </Field>
            <Input label="value" type="number" value={form.value} onChange={(e) => setForm((f) => ({ ...f, value: Number(e.target.value) }))} />
          </div>
          <Field label="applies to">
            <select className="input" value={form.eventId} onChange={(e) => setForm((f) => ({ ...f, eventId: e.target.value }))}>
              <option value="">all my events</option>
              {events.map((e) => (
                <option key={e.id} value={e.id}>{e.title}</option>
              ))}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <Input label="max uses (optional)" type="number" value={form.maxUses} onChange={(e) => setForm((f) => ({ ...f, maxUses: e.target.value }))} />
            <Input label="expires (optional)" type="date" value={form.expiresAt} onChange={(e) => setForm((f) => ({ ...f, expiresAt: e.target.value }))} />
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" onClick={() => setCreateOpen(false)}>CANCEL</Button>
            <Button size="sm" variant="primary" onClick={create} disabled={form.code.length < 3 || form.value <= 0}>CREATE</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* ---------------- finance ---------------- */

function FinanceTab() {
  const [data, setData] = useState<{
    settlements: { id: string; title: string; gross: number; platformFee: number; paymentFee: number; tax: number; refunds: number; net: number; status: string; scheduledFor: string; paidAt: string | null; invoiceNo: string | null; bankAccount: string | null; eventSlug: string }[];
    transactions: { orderNo: string; title: string; gross: number; fees: number; gst: number; refund: number; net: number; status: string; createdAt: string; currency: string }[];
  } | null>(null);

  useEffect(() => {
    jget('/api/org/finance').then(setData).catch(() => setData({ settlements: [], transactions: [] }));
  }, []);

  if (!data) return <Skeleton lines={8} />;

  return (
    <div className="grid gap-4">
      <Window title="SETTLEMENTS" statusTone="ok" status={`${data.settlements.length} RECORDS`}>
        {data.settlements.length ? (
          <Table headers={['EVENT', 'GROSS', 'FEES+TAX', 'REFUNDS', 'NET', 'STATUS', 'PAYOUT', 'INVOICE']}>
            {data.settlements.map((s) => (
              <tr key={s.id}>
                <td className="text-fgdim">{s.title}</td>
                <td className="text-fgdim">{formatMoney(s.gross)}</td>
                <td className="text-fgdim">{formatMoney(s.platformFee + s.paymentFee + s.tax)}</td>
                <td className="text-red">{formatMoney(s.refunds)}</td>
                <td className="font-black text-fg">{formatMoney(s.net)}</td>
                <td><StatusChip tone={s.status === 'PAID' ? 'fg' : s.status === 'HELD' ? 'red' : 'amber'}>{s.status}</StatusChip></td>
                <td className="text-fgdim">{s.paidAt ? formatEventDate(new Date(s.paidAt)) : formatEventDate(new Date(s.scheduledFor))}</td>
                <td>
                  {s.status === 'PAID' ? (
                    <Button size="sm" onClick={() => window.print()}><Download size={11} /> {s.invoiceNo ?? 'GST INV'}</Button>
                  ) : (
                    <span className="text-[10px] text-muted">on payout</span>
                  )}
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <EmptyState glyph="∅" title="NO SETTLEMENTS" body="Payouts are computed 7 days after each event ends." />
        )}
      </Window>

      <Window title="TRANSACTION STATEMENT" statusTone="dim" status="LEDGER">
        {data.transactions.length ? (
          <Table headers={['ORDER', 'EVENT', 'GROSS', 'FEES', 'GST', 'REFUND', 'NET', 'STATUS']}>
            {data.transactions.slice(0, 25).map((t) => (
              <tr key={t.orderNo}>
                <td className="font-mono text-xs text-fg">{t.orderNo}</td>
                <td className="text-fgdim">{t.title}</td>
                <td className="text-fgdim">{formatMoney(t.gross, t.currency)}</td>
                <td className="text-fgdim">{formatMoney(t.fees, t.currency)}</td>
                <td className="text-fgdim">{formatMoney(t.gst, t.currency)}</td>
                <td className="text-red">{formatMoney(t.refund, t.currency)}</td>
                <td className="font-bold text-fg">{formatMoney(t.net, t.currency)}</td>
                <td><StatusChip tone={t.status === 'PAID' ? 'fg' : 'amber'}>{t.status}</StatusChip></td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="text-xs text-fgdim">// no transactions</p>
        )}
        <Button size="sm" className="mt-3" onClick={() => window.location.assign('/api/org/export-orders')}><Download size={12} /> DOWNLOAD FULL STATEMENT (CSV)</Button>
      </Window>
    </div>
  );
}

/* ---------------- team ---------------- */

function TeamTab() {
  const { toast } = useToast();
  const [members, setMembers] = useState<{ id: string; name: string; email: string; role: string; createdAt: string }[] | null>(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('STAFF');

  const load = useCallback(() => {
    jget('/api/org/team').then((d) => setMembers(d.members)).catch(() => setMembers([]));
  }, []);
  useEffect(load, [load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/org/team', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, role }) });
    const d = await res.json();
    if (!res.ok) return toast({ tone: 'err', title: 'ADD FAILED', body: d.error });
    toast({ tone: 'ok', title: 'TEAM MEMBER ADDED' });
    setEmail('');
    load();
  };

  return (
    <div className="grid gap-4">
      <Window title="ADD TEAM MEMBER" statusTone="dim" status="PERMISSIONS">
        <form onSubmit={add} className="flex flex-wrap items-end gap-2">
          <Input label="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="colleague@city.dev" required />
          <Field label="role">
            <select className="input w-auto" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="STAFF">staff — attendees & check-in</option>
              <option value="MANAGER">manager — events & promos</option>
              <option value="ADMIN">admin — finance & team</option>
              <option value="OWNER">owner — everything</option>
            </select>
          </Field>
          <Button type="submit" variant="primary">ADD</Button>
        </form>
        <p className="mt-2 text-[10px] text-muted">roles: staff → attendees/check-in · manager → + events/promos · admin → + finance/team · owner → all</p>
      </Window>
      <Window title="TEAM" statusTone="dim" status={`${members?.length ?? 0} MEMBERS`}>
        {members ? (
          members.length ? (
            <Table headers={['NAME', 'EMAIL', 'ROLE', '']}>
              {members.map((m) => (
                <tr key={m.id}>
                  <td className="font-bold text-fg">{m.name}</td>
                  <td className="text-fgdim">{m.email}</td>
                  <td><StatusChip tone={m.role === 'OWNER' ? 'amber' : 'fg'}>{m.role}</StatusChip></td>
                  <td>
                    {m.role !== 'OWNER' ? (
                      <Button size="sm" variant="danger" onClick={async () => {
                        const res = await fetch(`/api/org/team?id=${m.id}`, { method: 'DELETE' });
                        if (res.ok) { toast({ tone: 'ok', title: 'MEMBER REMOVED' }); load(); }
                      }}><Trash2 size={11} /></Button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </Table>
          ) : (
            <EmptyState glyph="∅" title="NO TEAM MEMBERS" body="Add teammates to run events together with role-scoped permissions." />
          )
        ) : (
          <Skeleton lines={4} />
        )}
      </Window>
    </div>
  );
}

/* ---------------- affiliates ---------------- */

function AffiliatesTab() {
  const [data, setData] = useState<{
    links: { id: string; code: string; promoter: string; eventTitle: string | null; usedCount: number; commission: string }[];
    commissions: { id: string; promoter: string; event: string; amount: number; status: string; createdAt: string }[];
  } | null>(null);

  useEffect(() => {
    jget('/api/org/affiliates').then(setData).catch(() => setData({ links: [], commissions: [] }));
  }, []);

  if (!data) return <Skeleton lines={6} />;

  return (
    <div className="grid gap-4">
      <Window title="AFFILIATE LINKS & PROMO CODES" statusTone="dim" status="TRACKED">
        {data.links.length ? (
          <Table headers={['CODE', 'PROMOTER', 'EVENT', 'SALES', 'COMMISSION']}>
            {data.links.map((l) => (
              <tr key={l.id}>
                <td className="font-mono font-black text-fg">{l.code}</td>
                <td className="text-fgdim">{l.promoter}</td>
                <td className="text-fgdim">{l.eventTitle ?? '—'}</td>
                <td className="font-bold text-fg">{l.usedCount}</td>
                <td className="text-amber">{l.commission}</td>
              </tr>
            ))}
          </Table>
        ) : (
          <EmptyState glyph="⌘" title="NO AFFILIATE LINKS" body="Promoters apply to your events; approved promoters get tracked codes automatically." />
        )}
      </Window>
      <Window title="COMMISSION LEDGER" statusTone="dim" status={`${data.commissions.length} ENTRIES`}>
        {data.commissions.length ? (
          <Table headers={['PROMOTER', 'EVENT', 'COMMISSION', 'STATUS']}>
            {data.commissions.slice(0, 15).map((c) => (
              <tr key={c.id}>
                <td className="text-fgdim">{c.promoter}</td>
                <td className="text-fgdim">{c.event}</td>
                <td className="font-bold text-amber">{formatMoney(c.amount)}</td>
                <td><StatusChip tone={c.status === 'PAID' ? 'fg' : 'amber'}>{c.status}</StatusChip></td>
              </tr>
            ))}
          </Table>
        ) : (
          <p className="text-xs text-fgdim">// no commissions accrued yet</p>
        )}
      </Window>
    </div>
  );
}

/* ---------------- settings ---------------- */

function SettingsTab() {
  const session = useSession();
  const [tfa, setTfa] = useState(false);
  const { toast } = useToast();

  return (
    <div className="grid gap-4">
      <Window title="ORGANIZER SETTINGS" statusTone="dim" status="PROFILE">
        <div className="grid gap-3 text-xs">
          <p className="flex justify-between"><span className="text-muted">company</span><span className="font-bold text-fg">{session?.orgName ?? '—'}</span></p>
          <p className="flex justify-between"><span className="text-muted">account</span><span className="font-bold text-fg">{session?.email}</span></p>
          <label className="flex items-center justify-between border border-muted p-3">
            <span className="text-fgdim">two-factor authentication (OTP at login)</span>
            <input type="checkbox" className="accent-[#33ff00]" checked={tfa} onChange={(e) => setTfa(e.target.checked)} />
          </label>
          <div className="flex justify-end">
            <Button size="sm" onClick={async () => {
              await fetch('/api/me/preferences', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ twoFactor: tfa }) });
              toast({ tone: 'ok', title: 'SETTINGS SAVED', body: tfa ? 'OTP will be required at login.' : '2FA disabled.' });
            }}>SAVE</Button>
          </div>
        </div>
      </Window>
      <Window title="SHORTCUTS" statusTone="dim" status="QUICK">
        <div className="flex flex-wrap gap-2">
          <ButtonLink href="/org/new" variant="primary">NEW EVENT</ButtonLink>
          <ButtonLink href="/org">OVERVIEW</ButtonLink>
          <ButtonLink href="/checkin">OPEN CHECK-IN APP</ButtonLink>
          <ButtonLink href="/organizer">VIEW PUBLIC PROFILE</ButtonLink>
        </div>
      </Window>
    </div>
  );
}
