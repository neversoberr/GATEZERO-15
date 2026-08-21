'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { QrCode, Search, Undo2, WifiOff, Camera, CameraOff, ScanLine, CheckCircle2, XCircle, RefreshCw } from 'lucide-react';
import jsQR from 'jsqr';
import { DashboardShell } from '@/components/dash/DashboardShell';
import { Window } from '@/components/ui/Window';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import { Badge, StatusChip } from '@/components/ui/Badge';
import { EmptyState, Stat } from '@/components/ui/misc';
import { useToast } from '@/components/ui/Toaster';
import { useSession } from '@/components/Providers';
import { formatEventTime } from '@/lib/utils';

// ============================================================
// Check-in application — camera QR scanner (jsQR), manual
// search, duplicate warnings, undo, live counts, offline queue
// with auto-sync on reconnect.
// ============================================================

type EventRow = { id: string; title: string; slug: string; startAt: string; endAt: string; venueName: string };
type LogRow = { id: string; at: string; action: string; source: string; offline: boolean; ticketNo: string; attendee: string; tier: string; staff: string };
type Stats = { total: number; used: number };
type TicketInfo = { id: string; ticketNo: string; status: string; attendee: string; tier: string; eventTitle: string; eventId: string; checkedInAt: string | null; email?: string | null; phone?: string | null };

const NAV = [
  { id: 'scan', label: 'Scanner' },
  { id: 'manual', label: 'Manual Search' },
  { id: 'log', label: 'Activity Log' },
];

export function CheckinApp() {
  const session = useSession();
  const { toast } = useToast();
  const [tab, setTab] = useState('scan');
  const [events, setEvents] = useState<EventRow[]>([]);
  const [eventId, setEventId] = useState('');
  const [stats, setStats] = useState<Stats | null>(null);
  const [log, setLog] = useState<LogRow[]>([]);
  const [online, setOnline] = useState(true);
  const [cameraOn, setCameraOn] = useState(false);
  const [camError, setCamError] = useState('');
  const [result, setResult] = useState<{ ok: boolean; title: string; body?: string; ticket?: TicketInfo; duplicate?: boolean } | null>(null);
  const [query, setQuery] = useState('');
  const [manualResults, setManualResults] = useState<TicketInfo[] | null>(null);
  const [busy, setBusy] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const scanningRef = useRef(false);
  const offlineQueue = useRef<{ token: string; at: string }[]>([]);
  const [queued, setQueued] = useState(0);

  const load = useCallback(async (evId?: string) => {
    const id = evId ?? eventId;
    const res = await fetch(`/api/checkin${id ? `?eventId=${id}` : ''}`);
    const data = await res.json();
    if (data.error) return;
    setEvents(data.events ?? []);
    setStats(data.stats ?? null);
    setLog(data.log ?? []);
    if (!evId && data.events?.length && !eventId) setEventId(data.events[0].id);
  }, [eventId]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // online/offline tracking
  useEffect(() => {
    const goOnline = () => {
      setOnline(true);
      if (offlineQueue.current.length) syncOffline();
    };
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopCamera = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCamError('');
    if (cameraOn) {
      stopCamera();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraOn(true);
      const tick = () => {
        scanFrame();
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      const e = err as { name?: string };
      setCamError(
        e?.name === 'NotAllowedError'
          ? 'Camera permission denied — use Manual Search or allow camera access.'
          : 'Camera unavailable in this browser — use Manual Search.',
      );
    }
  }, [cameraOn, stopCamera]);

  useEffect(() => () => stopCamera(), [stopCamera]);

  const handleVerify = useCallback(
    async (token: string, opts?: { offline?: boolean }) => {
      if (!eventId) return;
      const offline = opts?.offline ?? !navigator.onLine;
      if (offline) {
        offlineQueue.current.push({ token, at: new Date().toISOString() });
        setQueued(offlineQueue.current.length);
        toast({ tone: 'warn', title: 'OFFLINE — QUEUED FOR SYNC', body: `Entry queued. ${offlineQueue.current.length} pending sync.` });
        return;
      }
      if (busy) return;
      setBusy(true);
      try {
        const res = await fetch('/api/checkin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'verify', token, eventId }),
        });
        const data = await res.json();
        if (data.ok) {
          setResult({
            ok: true,
            title: `${data.ticket.attendee} — ${data.ticket.tier}`,
            body: `${data.ticket.ticketNo} · ${data.ticket.eventTitle}`,
            ticket: data.ticket,
          });
          // auto check-in when valid & event open
          if (data.ticket.status === 'VALID') {
            const ciRes = await fetch('/api/checkin', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ action: 'checkin', ticketId: data.ticket.id, eventId, source: 'QR' }),
            });
            const ci = await ciRes.json();
            if (ci.ok) {
              setResult({ ok: true, title: `[OK] CHECKED IN — ${data.ticket.attendee}`, body: `${data.ticket.tier} · ${data.ticket.ticketNo}`, ticket: data.ticket });
            } else if (ci.duplicate) {
              setResult({ ok: false, title: '[ERR] DUPLICATE TICKET', body: ci.error, duplicate: true });
            }
          } else if (data.ticket.status === 'USED') {
            setResult({ ok: false, title: '[WARN] ALREADY CHECKED IN', body: `${data.ticket.attendee} entered at ${data.ticket.checkedInAt ? new Date(data.ticket.checkedInAt).toLocaleTimeString('en-IN') : '?'}`, duplicate: true });
          } else {
            setResult({ ok: false, title: `[ERR] TICKET ${data.ticket.status}`, body: 'This ticket is not valid for entry.' });
          }
          load(eventId);
        } else {
          setResult({ ok: false, title: `[ERR] ${data.code ?? 'REJECTED'}`, body: data.error });
        }
      } finally {
        setBusy(false);
      }
    },
    [eventId, busy, load, toast],
  );

  const scanFrame = useCallback(() => {
    if (scanningRef.current) return;
    const video = videoRef.current;
    if (!video || video.readyState !== 4) return;
    const canvas = document.createElement('canvas');
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) return;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const img = ctx.getImageData(0, 0, w, h);
    const code = jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
    if (code?.data) {
      scanningRef.current = true;
      handleVerify(code.data).finally(() => {
        scanningRef.current = false;
      });
    }
  }, [handleVerify]);

  const manualSearch = async () => {
    if (!query.trim() || !eventId) return;
    setManualResults(null);
    const res = await fetch('/api/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'manual', query, eventId }),
    });
    const data = await res.json();
    setManualResults(data.tickets ?? []);
  };

  const doCheckin = async (ticketId: string) => {
    const res = await fetch('/api/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'checkin', ticketId, eventId, source: 'MANUAL' }),
    });
    const data = await res.json();
    if (data.ok) {
      toast({ tone: 'ok', title: `CHECKED IN — ${data.attendee}`, body: data.ticketNo });
    } else {
      toast({ tone: 'err', title: 'DUPLICATE', body: data.error });
    }
    manualSearch();
    load(eventId);
  };

  const undo = async (ticketId: string) => {
    const res = await fetch('/api/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'undo', ticketId }),
    });
    const data = await res.json();
    toast({ tone: data.ok ? 'ok' : 'err', title: data.ok ? 'CHECK-IN UNDONE' : 'UNDO FAILED', body: data.error });
    load(eventId);
  };

  const syncOffline = async () => {
    const entries = offlineQueue.current;
    if (!entries.length) return;
    const res = await fetch('/api/checkin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'sync', entries, eventId }),
    });
    const data = await res.json();
    const ok = (data.results ?? []).filter((r: { ok: boolean }) => r.ok).length;
    toast({ tone: 'ok', title: 'OFFLINE SYNC COMPLETE', body: `${ok}/${entries.length} entries checked in.` });
    offlineQueue.current = [];
    setQueued(0);
    load(eventId);
  };

  const event = events.find((e) => e.id === eventId);

  return (
    <DashboardShell
      title="CHECK-IN"
      userLabel={session?.name ?? 'staff'}
      nav={[
        ...NAV.map((n) => ({ id: n.id, label: n.label })),
        { id: 'events', label: `Event: ${event?.title ?? '—'}`, href: '#' },
      ]}
      active={tab}
      onSelect={setTab}
      accent="red"
    >
      <div className="grid gap-4">
        {/* event selector + status */}
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="ci-event" className="sr-only">Select event</label>
          <select id="ci-event" className="input w-auto" value={eventId} onChange={(e) => { setEventId(e.target.value); load(e.target.value); }}>
            {events.map((e) => (
              <option key={e.id} value={e.id}>{e.title} — {formatEventTime(new Date(e.startAt))}</option>
            ))}
          </select>
          <span className={online ? 'text-fg' : 'text-red'}>
            {online ? <WifiOff size={0} className="hidden" /> : <WifiOff size={14} />} {online ? '[ONLINE]' : '[OFFLINE — SCANS QUEUE LOCALLY]'}
          </span>
          {queued > 0 ? (
            <Button size="sm" variant="amber" onClick={syncOffline} disabled={!online}>
              <RefreshCw size={12} /> SYNC {queued} QUEUED
            </Button>
          ) : null}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="TICKETS ISSUED" value={stats?.total ?? '—'} tone="fg" />
          <Stat label="CHECKED IN" value={stats?.used ?? '—'} tone="amber" />
          <Stat label="REMAINING" value={stats ? stats.total - stats.used : '—'} tone="dim" />
        </div>

        {tab === 'scan' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Window title="QR SCANNER" statusTone={cameraOn ? 'ok' : 'dim'} status={cameraOn ? 'LIVE' : 'STANDBY'}>
              <div className="relative border border-muted bg-black" style={{ minHeight: 260 }}>
                <video ref={videoRef} playsInline muted className="h-full w-full object-cover" aria-label="Camera feed" />
                {!cameraOn ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
                    <ScanLine size={32} className="text-muted" />
                    <p className="text-xs text-fgdim">point the camera at a gatezero QR ticket</p>
                    {camError ? <p className="text-[11px] font-bold text-red">[ERR] {camError}</p> : null}
                  </div>
                ) : (
                  <div aria-hidden="true" className="pointer-events-none absolute inset-0 border-2 border-dashed border-fg/60" />
                )}
              </div>
              <div className="mt-3 flex gap-2">
                <Button size="sm" variant="primary" onClick={startCamera}>
                  {cameraOn ? <CameraOff size={13} /> : <Camera size={13} />}
                  {cameraOn ? 'STOP CAMERA' : 'START CAMERA'}
                </Button>
                <p className="self-center text-[10px] text-muted">tip: increase screen brightness for faster scans</p>
              </div>
            </Window>

            <Window title="SCAN RESULT" statusTone={result ? (result.ok ? 'ok' : 'err') : 'dim'} status={result ? 'RESULT' : 'AWAITING SCAN'}>
              {result ? (
                <div className={result.ok ? 'border border-fg bg-fg/5 p-4' : 'border border-red bg-red/5 p-4'}>
                  <p className={`text-sm font-black uppercase ${result.ok ? 'text-fg' : 'text-red'}`}>
                    {result.ok ? <CheckCircle2 size={16} className="mr-1 inline-block" /> : <XCircle size={16} className="mr-1 inline-block" />}
                    {result.title}
                  </p>
                  {result.body ? <p className="mt-2 text-xs text-fgdim">{result.body}</p> : null}
                  {result.ticket ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Badge tone="fg">{result.ticket.tier.toUpperCase()}</Badge>
                      <Badge tone="muted">{result.ticket.ticketNo}</Badge>
                      {result.ticket.status === 'USED' && result.ok ? (
                        <Button size="sm" variant="amber" onClick={() => undo(result.ticket!.id)}>
                          <Undo2 size={11} /> UNDO
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : (
                <EmptyState glyph="▤" title="NO SCAN YET" body="Results and duplicate warnings appear here." />
              )}
            </Window>
          </div>
        )}

        {tab === 'manual' && (
          <Window title="MANUAL SEARCH" statusTone="dim" status="NAME / EMAIL / PHONE / TICKET ID">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && manualSearch()}
                  placeholder="> search attendee…"
                  aria-label="Search attendees"
                  className="input pl-9"
                />
              </div>
              <Button variant="primary" onClick={manualSearch}>SEARCH</Button>
            </div>
            <div className="mt-3 grid gap-2">
              {manualResults === null ? null : manualResults.length === 0 ? (
                <EmptyState glyph="∅" title="NO MATCHES" body="Try a different name, email, phone or ticket ID." />
              ) : (
                manualResults.map((t) => (
                  <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 border border-muted p-3">
                    <div>
                      <p className="text-sm font-black uppercase text-fg">{t.attendee} <Badge tone="fg" className="ml-1">{t.tier.toUpperCase()}</Badge></p>
                      <p className="text-[10px] text-fgdim">{t.ticketNo} · {t.email ?? 'no email'} · {t.phone ?? 'no phone'}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusChip tone={t.status === 'VALID' ? 'fg' : t.status === 'USED' ? 'amber' : 'red'}>{t.status}</StatusChip>
                      {t.status === 'VALID' ? (
                        <Button size="sm" variant="primary" onClick={() => doCheckin(t.id)}>CHECK IN</Button>
                      ) : t.status === 'USED' ? (
                        <Button size="sm" variant="amber" onClick={() => undo(t.id)}><Undo2 size={11} /> UNDO</Button>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Window>
        )}

        {tab === 'log' && (
          <Window title="STAFF ACTIVITY LOG" statusTone="dim" status={`${log.length} RECENT`}>
            {log.length ? (
              <div className="grid gap-1">
                {log.map((l) => (
                  <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-muted pb-1.5 text-xs last:border-0">
                    <span className="text-muted">{new Date(l.at).toLocaleTimeString('en-IN')}</span>
                    <span className="min-w-0 flex-1 truncate font-bold text-fg">{l.attendee} <span className="font-normal text-fgdim">· {l.tier} · {l.ticketNo}</span></span>
                    <span className="flex items-center gap-2">
                      {l.offline ? <Badge tone="amber">OFFLINE</Badge> : null}
                      <StatusChip tone={l.action === 'CHECKIN' ? 'fg' : 'amber'}>{l.action}</StatusChip>
                      <span className="text-muted">{l.source} · {l.staff}</span>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState glyph="∅" title="NO ACTIVITY YET" />
            )}
          </Window>
        )}
      </div>
    </DashboardShell>
  );
}
