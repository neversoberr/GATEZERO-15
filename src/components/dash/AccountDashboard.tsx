'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Ticket, Receipt, Heart, Users, Bell, LifeBuoy, Settings2, LayoutDashboard, Download, QrCode } from 'lucide-react';
import { DashboardShell } from './DashboardShell';
import { Window } from '@/components/ui/Window';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Table } from '@/components/ui/Table';
import { Input, Textarea, Field } from '@/components/ui/Field';
import { EmptyState, Skeleton, Stat } from '@/components/ui/misc';
import { Modal } from '@/components/ui/Modal';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { useToast } from '@/components/ui/Toaster';
import { useSession } from '@/components/Providers';
import { formatMoney, formatEventDate, humanDay, timeAgo } from '@/lib/utils';
import { StatusChip } from '@/components/ui/Badge';

const NAV = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'tickets', label: 'My Tickets', icon: QrCode },
  { id: 'orders', label: 'Order History', icon: Receipt },
  { id: 'saved', label: 'Saved Events', icon: Heart },
  { id: 'following', label: 'Followed Orgs', icon: Users },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'support', label: 'Support', icon: LifeBuoy },
  { id: 'settings', label: 'Settings', icon: Settings2 },
];

async function getJson<T = any>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error('Request failed');
  return res.json();
}

export function AccountDashboard() {
  const session = useSession();
  const router = useRouter();
  const search = useSearchParams();
  const { toast } = useToast();
  const initialTab = search.get('saved') === '1' ? 'saved' : search.get('tab') ?? 'overview';
  const [tab, setTab] = useState(NAV.some((n) => n.id === initialTab) ? initialTab : 'overview');

  return (
    <DashboardShell
      title="MY ACCOUNT"
      userLabel={session?.name ?? 'customer'}
      nav={NAV.map((n) => ({ id: n.id, label: n.label }))}
      active={tab}
      onSelect={setTab}
    >
      {tab === 'overview' && <Overview onNavigate={setTab} />}
      {tab === 'tickets' && <TicketsTab />}
      {tab === 'orders' && <OrdersTab />}
      {tab === 'saved' && <SavedTab />}
      {tab === 'following' && <FollowingTab />}
      {tab === 'notifications' && <NotificationsTab />}
      {tab === 'support' && <SupportTab />}
      {tab === 'settings' && <SettingsTab />}
    </DashboardShell>
  );
}

/* ---------------- overview ---------------- */

type OverviewData = {
  upcoming: { id: string; title: string; slug: string; startAt: string; total: number; currency: string; tickets: number }[];
  past: { id: string; title: string; slug: string; startAt: string; total: number; currency: string; status: string }[];
  saved: { slug: string; title: string; startAt: string; city: string }[];
  follows: { slug: string; name: string; status: string }[];
  notifications: { id: string; title: string; body: string; link: string | null; read: boolean; createdAt: string }[];
  stats: { orders: number; activeTickets: number };
};

function Overview({ onNavigate }: { onNavigate: (t: string) => void }) {
  const [data, setData] = useState<OverviewData | null>(null);

  useEffect(() => {
    getJson<OverviewData>('/api/me/overview').then(setData).catch(() => setData({ upcoming: [], past: [], saved: [], follows: [], notifications: [], stats: { orders: 0, activeTickets: 0 } }));
  }, []);

  if (!data) return <Skeleton lines={8} />;

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="UPCOMING ORDERS" value={data.upcoming.length} tone="fg" />
        <Stat label="ACTIVE TICKETS" value={data.stats.activeTickets} tone="amber" />
        <Stat label="TOTAL ORDERS" value={data.stats.orders} tone="dim" />
        <Stat label="SAVED EVENTS" value={data.saved.length} tone="dim" />
      </div>

      <Window title="UPCOMING EVENTS" statusTone="ok" status="LIVE">
        {data.upcoming.length ? (
          <div className="grid gap-2">
            {data.upcoming.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 border border-muted p-3">
                <div className="min-w-0">
                  <Link href={`/event/${o.slug}`} className="text-sm font-black uppercase text-fg hover:text-glow">{o.title}</Link>
                  <p className="text-[11px] text-fgdim">{humanDay(new Date(o.startAt)).toUpperCase()} · {formatEventDate(new Date(o.startAt))} · {o.tickets} TICKET{o.tickets > 1 ? 'S' : ''}</p>
                </div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-black text-fg">{formatMoney(o.total, o.currency)}</p>
                  <Button size="sm" variant="primary" onClick={() => routerPush(`/order/${o.id}`)}>VIEW TICKETS</Button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState glyph="∅" title="NO UPCOMING EVENTS" body="Book something — the city is loud tonight." action={<Button size="sm" onClick={() => routerPush('/events')}>EXPLORE EVENTS</Button>} />
        )}
      </Window>

      <div className="grid gap-4 lg:grid-cols-2">
        <Window title="RECENT ACTIVITY" statusTone="dim" status="LOG">
          {data.notifications.length ? (
            <ul className="grid gap-1.5">
              {data.notifications.map((n) => (
                <li key={n.id} className="border-b border-dashed border-muted pb-1.5 text-xs last:border-0">
                  <p className={n.read ? 'text-fgdim' : 'font-bold text-fg'}>{n.read ? '' : '▸ '}{n.title}</p>
                  <p className="text-[10px] text-muted">{timeAgo(new Date(n.createdAt))}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-fgdim">// quiet feed. notifications appear here.</p>
          )}
        </Window>
        <Window title="PAST EVENTS" statusTone="dim" status="ARCHIVE">
          {data.past.length ? (
            <ul className="grid gap-1.5">
              {data.past.map((o) => (
                <li key={o.id} className="flex justify-between text-xs">
                  <Link href={`/event/${o.slug}`} className="truncate text-fgdim hover:text-fg">{o.title}</Link>
                  <span className="ml-2 shrink-0 text-muted">{formatEventDate(new Date(o.startAt))}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-fgdim">// no past events yet.</p>
          )}
        </Window>
      </div>

      {(data.saved.length > 0 || data.follows.length > 0) ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Window title="SAVED">
            <ul className="grid gap-1.5">
              {data.saved.slice(0, 3).map((s) => (
                <li key={s.slug}><Link href={`/event/${s.slug}`} className="text-xs text-fgdim hover:text-fg">▸ {s.title} <span className="text-muted">({s.city})</span></Link></li>
              ))}
            </ul>
            <button type="button" onClick={() => onNavigate('saved')} className="mt-2 text-[10px] font-bold uppercase text-fg hover:bg-fg hover:text-black">view all →</button>
          </Window>
          <Window title="FOLLOWING">
            <ul className="grid gap-1.5">
              {data.follows.slice(0, 3).map((f) => (
                <li key={f.slug}><Link href={`/organizer/${f.slug}`} className="text-xs text-fgdim hover:text-fg">▸ {f.name} {f.status === 'VERIFIED' ? <span className="text-fg">[✓]</span> : null}</Link></li>
              ))}
            </ul>
            <button type="button" onClick={() => onNavigate('following')} className="mt-2 text-[10px] font-bold uppercase text-fg hover:bg-fg hover:text-black">view all →</button>
          </Window>
        </div>
      ) : null}
    </div>
  );
}

function routerPush(path: string) {
  window.location.href = path;
}

/* ---------------- tickets ---------------- */

function TicketsTab() {
  const [tickets, setTickets] = useState<{ id: string; ticketNo: string; status: string; attendeeName: string; tierName: string; title: string; slug: string; startAt: string; venueName: string; city: string }[] | null>(null);
  useEffect(() => {
    getJson('/api/me/tickets').then((d) => setTickets(d.tickets)).catch(() => setTickets([]));
  }, []);

  if (!tickets) return <Skeleton lines={6} />;
  return (
    <Window title="MY TICKETS" statusTone="dim" status={`${tickets.length} TOTAL`}>
      {tickets.length ? (
        <Table headers={['TICKET', 'EVENT', 'WHEN', 'STATUS', '']} empty={<span>no tickets yet</span>}>
          {tickets.map((t) => (
            <tr key={t.id}>
              <td className="font-mono text-xs font-bold text-fg">{t.ticketNo}<br /><span className="text-[10px] text-muted">{t.attendeeName} · {t.tierName}</span></td>
              <td><Link href={`/event/${t.slug}`} className="text-fgdim hover:text-fg">{t.title}</Link><br /><span className="text-[10px] text-muted">{t.venueName}, {t.city}</span></td>
              <td className="text-fgdim">{formatEventDate(new Date(t.startAt))}</td>
              <td><StatusChip tone={t.status === 'VALID' ? 'fg' : t.status === 'USED' ? 'amber' : 'red'}>{t.status}</StatusChip></td>
              <td>
                {t.status === 'VALID' ? (
                  <Button size="sm" onClick={() => routerPush(`/ticket/${t.id}`)}>OPEN</Button>
                ) : null}
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <EmptyState glyph="▤" title="NO TICKETS" body="Your booked tickets appear here with their QR codes." action={<Button size="sm" onClick={() => routerPush('/events')}>FIND EVENTS</Button>} />
      )}
    </Window>
  );
}

/* ---------------- orders ---------------- */

function OrdersTab() {
  const [orders, setOrders] = useState<{ id: string; orderNo: string; status: string; total: number; currency: string; promoCode: string | null; createdAt: string; title: string; slug: string; startAt: string; tickets: number; refunds: { amount: number; status: string; reason: string }[] }[] | null>(null);
  const [refundFor, setRefundFor] = useState<{ id: string; orderNo: string } | null>(null);
  const [reason, setReason] = useState('');
  const { toast } = useToast();

  const load = useCallback(() => {
    getJson('/api/me/orders').then((d) => setOrders(d.orders)).catch(() => setOrders([]));
  }, []);
  useEffect(load, [load]);

  const requestRefund = async () => {
    if (!refundFor) return;
    const res = await fetch('/api/me/refund-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ orderId: refundFor.id, reason }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast({ tone: 'err', title: 'REFUND REQUEST FAILED', body: data.error });
      return;
    }
    toast({ tone: 'ok', title: 'REFUND REQUESTED', body: 'Track the status here — organizer approvals take up to 48h.' });
    setRefundFor(null);
    setReason('');
    load();
  };

  if (!orders) return <Skeleton lines={8} />;
  return (
    <Window title="ORDER HISTORY" statusTone="dim" status={`${orders.length} ORDERS`}>
      {orders.length ? (
        <Table headers={['ORDER', 'EVENT', 'DATE', 'TOTAL', 'STATUS', '']}>
          {orders.map((o) => (
            <tr key={o.id}>
              <td className="font-mono text-xs font-bold text-fg">{o.orderNo}<br /><span className="text-[10px] text-muted">{o.promoCode ? `code: ${o.promoCode}` : ''}</span></td>
              <td><Link href={`/event/${o.slug}`} className="text-fgdim hover:text-fg">{o.title}</Link></td>
              <td className="text-fgdim">{formatEventDate(new Date(o.startAt))}</td>
              <td className="font-bold text-fg">{formatMoney(o.total, o.currency)}</td>
              <td><StatusChip tone={o.status === 'PAID' ? 'fg' : o.status.includes('REFUND') ? 'amber' : 'red'}>{o.status}</StatusChip>{o.refunds.length ? <span className="ml-1 text-[10px] text-amber">({o.refunds.length} refund)</span> : null}</td>
              <td>
                <div className="flex gap-1">
                  <Button size="sm" onClick={() => routerPush(`/order/${o.id}`)}><Download size={11} /></Button>
                  {o.status === 'PAID' && new Date(o.startAt).getTime() - Date.now() > 72 * 3_600_000 ? (
                    <Button size="sm" variant="amber" onClick={() => setRefundFor({ id: o.id, orderNo: o.orderNo })}>REFUND</Button>
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
        </Table>
      ) : (
        <EmptyState glyph="∅" title="NO ORDERS YET" />
      )}

      <Modal open={Boolean(refundFor)} onClose={() => setRefundFor(null)} title={`REFUND ${refundFor?.orderNo ?? ''}`}>
        <p className="text-xs text-fgdim">Refunds follow the organizer's policy (72h before the event). Fees are deducted per policy.</p>
        <div className="mt-3">
          <Textarea label="reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why are you requesting a refund?" />
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button size="sm" onClick={() => setRefundFor(null)}>CANCEL</Button>
          <Button size="sm" variant="amber" onClick={requestRefund} disabled={!reason.trim()}>REQUEST REFUND</Button>
        </div>
      </Modal>
    </Window>
  );
}

/* ---------------- saved ---------------- */

function SavedTab() {
  const [saved, setSaved] = useState<{ slug: string; title: string; city: string; startAt: string; category: string; fromPrice: number | null; currency: string }[] | null>(null);
  useEffect(() => {
    getJson('/api/me/saved').then((d) => setSaved(d.saved)).catch(() => setSaved([]));
  }, []);
  if (!saved) return <Skeleton lines={6} />;
  return (
    <Window title="SAVED EVENTS" statusTone="dim" status={`${saved.length} SAVED`}>
      {saved.length ? (
        <div className="grid gap-2">
          {saved.map((s) => (
            <div key={s.slug} className="flex flex-wrap items-center justify-between gap-2 border border-muted p-3">
              <div>
                <Link href={`/event/${s.slug}`} className="text-sm font-black uppercase text-fg hover:text-glow">{s.title}</Link>
                <p className="text-[11px] text-fgdim">{s.city.toUpperCase()} · {humanDay(new Date(s.startAt)).toUpperCase()} · {s.category.toUpperCase()}</p>
              </div>
              <div className="flex items-center gap-2">
                {s.fromPrice != null ? <p className="text-sm font-black text-fg">{s.fromPrice === 0 ? 'FREE' : `FROM ${formatMoney(s.fromPrice, s.currency)}`}</p> : <p className="text-xs text-red">SOLD OUT</p>}
                <Button size="sm" variant="primary" onClick={() => routerPush(`/event/${s.slug}`)}>BOOK</Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState glyph="♡" title="NOTHING SAVED" body="Hit [SAVE] on any event card to build your shortlist." action={<Button size="sm" onClick={() => routerPush('/events')}>EXPLORE</Button>} />
      )}
    </Window>
  );
}

/* ---------------- following ---------------- */

function FollowingTab() {
  const [follows, setFollows] = useState<{ slug: string; name: string; glyph: string; tagline: string | null; status: string; followers: number; events: number }[] | null>(null);
  useEffect(() => {
    getJson('/api/me/following').then((d) => setFollows(d.follows)).catch(() => setFollows([]));
  }, []);
  if (!follows) return <Skeleton lines={6} />;
  return (
    <Window title="FOLLOWED ORGANIZERS" statusTone="dim" status={`${follows.length} FOLLOWED`}>
      {follows.length ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {follows.map((f) => (
            <div key={f.slug} className="flex items-center gap-3 border border-muted p-3">
              <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center border border-fg bg-black text-lg text-fg">{f.glyph}</span>
              <div className="min-w-0 flex-1">
                <Link href={`/organizer/${f.slug}`} className="block truncate text-sm font-black uppercase text-fg hover:text-glow">
                  {f.name} {f.status === 'VERIFIED' ? <span className="text-fg">[✓]</span> : null}
                </Link>
                <p className="truncate text-[10px] text-fgdim">{f.tagline}</p>
                <p className="text-[10px] text-muted">{f.followers.toLocaleString('en-IN')} followers · {f.events} events</p>
              </div>
              <Button size="sm" onClick={() => routerPush(`/organizer/${f.slug}`)}>OPEN</Button>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState glyph="⌘" title="NOT FOLLOWING ANYONE" body="Follow organizers to hear about drops first." />
      )}
    </Window>
  );
}

/* ---------------- notifications ---------------- */

function NotificationsTab() {
  const [data, setData] = useState<{ notifications: { id: string; title: string; body: string; link: string | null; read: boolean; type: string; createdAt: string }[] } | null>(null);
  const load = () => getJson('/api/me/notifications').then(setData).catch(() => setData({ notifications: [] }));
  useEffect(() => {
    load();
  }, []);

  if (!data) return <Skeleton lines={8} />;
  return (
    <Window title="NOTIFICATIONS" statusTone="dim" status={`${data.notifications.filter((n) => !n.read).length} UNREAD`}>
      {data.notifications.length ? (
        <div className="grid gap-2">
          {data.notifications.map((n) => (
            <div key={n.id} className={`border p-3 ${n.read ? 'border-muted opacity-70' : 'border-fg/50 bg-fg/5'}`}>
              <p className="text-xs font-black uppercase text-fg">[{n.type}] {n.title}</p>
              <p className="mt-1 text-xs text-fgdim">{n.body}</p>
              <p className="mt-1 text-[10px] text-muted">
                {timeAgo(new Date(n.createdAt))}
                {n.link ? <Link href={n.link} className="ml-2 text-fg underline underline-offset-2">open →</Link> : null}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <EmptyState glyph="∅" title="NO NOTIFICATIONS" />
      )}
      <Button size="sm" className="mt-3" onClick={async () => { await fetch('/api/me/notifications-read', { method: 'POST' }); load(); }}>MARK ALL READ</Button>
    </Window>
  );
}

/* ---------------- support ---------------- */

function SupportTab() {
  const { toast } = useToast();
  const [tickets, setTickets] = useState<{ id: string; ticketNo: string; subject: string; status: string; category: string; createdAt: string; replies: string }[] | null>(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('GENERAL');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    getJson('/api/me/support').then((d) => setTickets(d.tickets)).catch(() => setTickets([]));
  }, []);
  useEffect(load, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/me/support', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ subject, body, category }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Failed');
      toast({ tone: 'ok', title: 'TICKET CREATED', body: `${data.ticketNo} — we reply within 24h.` });
      setSubject('');
      setBody('');
      load();
    } catch (err) {
      toast({ tone: 'err', title: 'FAILED', body: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4">
      <Window title="NEW SUPPORT REQUEST" statusTone="dim" status="OPEN">
        <form onSubmit={submit} className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="What do you need?" required />
            <Field label="category">
              <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="GENERAL">general</option>
                <option value="REFUND">refund</option>
                <option value="EVENT_QUERY">event query</option>
                <option value="REPORT">report</option>
              </select>
            </Field>
          </div>
          <Textarea label="message" value={body} onChange={(e) => setBody(e.target.value)} placeholder="Describe the issue…" required />
          <div className="flex justify-end"><Button type="submit" variant="primary" disabled={busy}>{busy ? 'SUBMITTING…' : 'SUBMIT'}</Button></div>
        </form>
      </Window>
      <Window title="YOUR TICKETS" statusTone="dim" status={`${tickets?.length ?? 0} OPEN`}>
        {tickets && tickets.length ? (
          <div className="grid gap-2">
            {tickets.map((t) => (
              <div key={t.id} className="border border-muted p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-black uppercase text-fg">{t.ticketNo} — {t.subject}</p>
                  <StatusChip tone={t.status === 'OPEN' ? 'amber' : t.status === 'RESOLVED' ? 'fg' : 'dim'}>{t.status}</StatusChip>
                </div>
                <p className="mt-1 text-[10px] text-muted">{t.category} · opened {timeAgo(new Date(t.createdAt))}</p>
              </div>
            ))}
          </div>
        ) : tickets ? (
          <EmptyState glyph="∅" title="NO SUPPORT TICKETS" />
        ) : (
          <Skeleton lines={3} />
        )}
      </Window>
    </div>
  );
}

/* ---------------- settings ---------------- */

function SettingsTab() {
  const session = useSession();
  const { toast } = useToast();
  const router = useRouter();
  const [name, setName] = useState(session?.name ?? '');
  const [phone, setPhone] = useState('');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [prefs, setPrefs] = useState({ eventReminders: true, marketing: false, whatsapp: true, push: true });
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/me/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, phone }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast({ tone: 'ok', title: 'PROFILE SAVED' });
      window.location.reload();
    } catch (err) {
      toast({ tone: 'err', title: 'SAVE FAILED', body: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  const savePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/me/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current, next }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast({ tone: 'ok', title: 'PASSWORD CHANGED' });
      setCurrent('');
      setNext('');
    } catch (err) {
      toast({ tone: 'err', title: 'CHANGE FAILED', body: err instanceof Error ? err.message : undefined });
    } finally {
      setBusy(false);
    }
  };

  const savePrefs = async () => {
    await fetch('/api/me/preferences', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(prefs) });
    toast({ tone: 'ok', title: 'PREFERENCES SAVED' });
  };

  const deleteAccount = async () => {
    const res = await fetch('/api/me/delete-account', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirm: deleteConfirm }) });
    const data = await res.json();
    if (!res.ok) {
      toast({ tone: 'err', title: 'DELETE FAILED', body: data.error });
      return;
    }
    toast({ tone: 'ok', title: 'ACCOUNT DELETED', body: 'Goodbye. Your data has been removed.' });
    router.push('/');
  };

  return (
    <div className="grid gap-4">
      <Window title="PROFILE" statusTone="dim" status={session?.email}>
        <form onSubmit={saveProfile} className="grid gap-3 sm:grid-cols-2">
          <Input label="full name" value={name} onChange={(e) => setName(e.target.value)} required />
          <Input label="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" optional />
          <p className="text-[11px] text-fgdim sm:col-span-2">email: <span className="text-fg">{session?.email}</span> (contact support to change)</p>
          <div className="flex justify-end sm:col-span-2"><Button type="submit" variant="primary" disabled={busy}>SAVE PROFILE</Button></div>
        </form>
      </Window>

      <div className="grid gap-4 lg:grid-cols-2">
        <Window title="PASSWORD" statusTone="dim" status="2FA READY">
          <form onSubmit={savePassword} className="grid gap-3">
            <Input label="current password" type="password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
            <Input label="new password" type="password" value={next} onChange={(e) => setNext(e.target.value)} required hint="min 8 characters" />
            <div className="flex justify-end"><Button type="submit" disabled={busy}>CHANGE PASSWORD</Button></div>
          </form>
        </Window>
        <Window title="NOTIFICATION PREFERENCES" statusTone="dim" status="CHANNELS">
          <div className="grid gap-2">
            {([
              ['eventReminders', 'Event reminders (email)'],
              ['whatsapp', 'WhatsApp ticket delivery'],
              ['marketing', 'Weekly digest & marketing'],
              ['push', 'Push notifications'],
            ] as const).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2 border border-muted p-2.5 text-xs text-fgdim">
                <input type="checkbox" className="accent-[#33ff00]" checked={prefs[key]} onChange={(e) => setPrefs((p) => ({ ...p, [key]: e.target.checked }))} />
                {label}
              </label>
            ))}
            <div className="flex justify-end"><Button size="sm" onClick={savePrefs}>SAVE PREFERENCES</Button></div>
          </div>
        </Window>
      </div>

      <Window title="DANGER ZONE" statusTone="err" status="IRREVERSIBLE">
        <p className="text-xs text-fgdim">Deleting your account removes your profile, saved events and follows. Past orders are anonymized for the organizer's records.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Input label="type DELETE to confirm" value={deleteConfirm} onChange={(e) => setDeleteConfirm(e.target.value)} className="max-w-xs" placeholder="DELETE" />
          <Button size="sm" variant="danger" onClick={() => setDeleteOpen(true)} disabled={deleteConfirm !== 'DELETE'}>DELETE ACCOUNT</Button>
        </div>
      </Window>

      <ConfirmModal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={deleteAccount}
        title="DELETE ACCOUNT"
        message="This permanently deletes your account and anonymizes your orders. There is no undo."
        confirmLabel="DELETE FOREVER"
        danger
      />
    </div>
  );
}
