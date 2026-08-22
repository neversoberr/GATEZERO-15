import Link from 'next/link';
import { ShieldCheck, QrCode, BadgeCheck, Undo2, Headphones, Zap, Users, BarChart3, Megaphone, Landmark } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { toEventCard } from '@/lib/queries';
import { EventCard } from '@/components/events/EventCard';
import { Window } from '@/components/ui/Window';
import { ButtonLink } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { CATEGORIES, CITIES } from '@/lib/constants';
import { NearbySection } from './NearbySection';
import { SectionHeader } from './SectionHeader';
import { formatMoney } from '@/lib/utils';

export async function TrendingEvents() {
  const events = await prisma.event.findMany({
    where: {
      status: 'APPROVED',
      published: true,
      startAt: { gte: new Date() },
      ticketTypes: { some: { visible: true, remaining: { gt: 0 } } },
    },
    include: { organizer: true, ticketTypes: { orderBy: { sortOrder: 'asc' } }, venue: true },
    orderBy: [{ featured: 'desc' }, { views: 'desc' }],
    take: 8,
  });
  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <SectionHeader
        title="TRENDING NOW"
        sub="> sorted by live momentum — views, velocity and inventory"
        href="/events?sort=popular"
        linkLabel="all events"
      />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {events.map((e) => (
          <EventCard key={e.id} event={toEventCard(e)} />
        ))}
      </div>
    </section>
  );
}

export async function CategoryGrid() {
  const counts = await prisma.event.groupBy({ by: ['category'], _count: { _all: true }, where: { status: 'APPROVED', published: true, startAt: { gte: new Date() } } });
  const countMap = new Map(counts.map((c) => [c.category, c._count._all]));
  return (
    <section className="border-y border-muted bg-panel">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <SectionHeader title="BROWSE BY CATEGORY" sub="> pick a lane — every genre, every vibe" href="/categories" linkLabel="all categories" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
          {CATEGORIES.map((c) => (
            <Link
              key={c.slug}
              href={`/categories/${c.slug}`}
              className="window group p-3 transition-all hover:-translate-y-0.5 hover:border-fg"
            >
              <span aria-hidden="true" className="text-2xl text-fg transition-transform group-hover:scale-110">
                {c.glyph}
              </span>
              <p className="mt-2 text-sm font-black uppercase text-fg group-hover:text-glow">{c.name}</p>
              <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-fgdim">{c.blurb}</p>
              <p className="mt-2 text-[10px] font-bold text-muted">
                [{(countMap.get(c.slug) ?? 0).toString().padStart(2, '0')} EVENTS]
              </p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export async function FeaturedOrganizers() {
  const companies = await prisma.company.findMany({
    where: { status: 'VERIFIED' },
    orderBy: [{ followers: 'desc' }],
    take: 4,
    include: { _count: { select: { events: true } } },
  });
  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <SectionHeader title="FEATURED ORGANIZERS" sub="> verified companies and collectives worth following" href="/organizer" linkLabel="browse all" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {companies.map((c) => (
          <Link key={c.id} href={`/organizer/${c.slug}`} className="window group p-4 transition-all hover:-translate-y-0.5 hover:border-fg">
            <div className="flex items-start justify-between">
              <span aria-hidden="true" className="flex h-10 w-10 items-center justify-center border border-fg bg-black text-xl text-fg group-hover:bg-fg group-hover:text-black">
                {c.logoGlyph}
              </span>
              <Badge tone="fg">✓ VERIFIED</Badge>
            </div>
            <h3 className="mt-3 truncate text-sm font-black uppercase text-fg">{c.name}</h3>
            <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-fgdim">{c.tagline}</p>
            <p className="mt-3 flex items-center justify-between border-t border-dashed border-muted pt-2 text-[10px] text-muted">
              <span>{c.followers.toLocaleString('en-IN')} FOLLOWERS</span>
              <span>{c._count.events} EVENTS</span>
              <span className="text-fg">[FOLLOW]</span>
            </p>
          </Link>
        ))}
      </div>
    </section>
  );
}

export async function PopularCities() {
  const counts = await prisma.event.groupBy({ by: ['city'], _count: { _all: true }, where: { status: 'APPROVED', published: true, startAt: { gte: new Date() } } });
  const countMap = new Map(counts.map((c) => [c.city, c._count._all]));
  const cityRows = CITIES.map((c) => ({ ...c, count: countMap.get(c.slug) ?? 0 })).sort((a, b) => b.count - a.count);
  return (
    <section className="border-y border-muted bg-panel">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <SectionHeader title="POPULAR CITIES" sub="> from maximum city to the desert stage" href="/cities" linkLabel="all cities" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {cityRows.map((c) => (
            <Link key={c.slug} href={`/cities/${c.slug}`} className="window group p-3 text-center transition-all hover:-translate-y-0.5 hover:border-fg">
              <p className="text-lg font-black uppercase text-fg group-hover:text-glow">{c.name}</p>
              <p className="mt-1 text-[10px] text-fgdim">{c.blurb}</p>
              <p className="mt-2 border-t border-dashed border-muted pt-1 text-[10px] font-bold text-muted">
                [{c.count.toString().padStart(2, '0')} EVENTS] {c.international ? '🌐' : ''}
              </p>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export function NearbyEvents() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <NearbySection />
    </section>
  );
}

export function OrganizerSection() {
  const features = [
    { icon: Zap, title: 'LIST EVENTS', body: 'An 8-step builder takes you from idea to live in minutes — drafts, approvals and scheduled publishing.' },
    { icon: Landmark, title: 'SELL TICKETS', body: '20+ ticket types, phased pricing, access codes, promo codes and inventory that updates in real time.' },
    { icon: Users, title: 'BUILD A COMMUNITY', body: 'A verified public profile, follower counts, reviews and every attendee saved to your audience.' },
    { icon: QrCode, title: 'MANAGE ATTENDEES', body: 'Check-in app with QR scanning, manual search, offline mode and live entry counts.' },
    { icon: Megaphone, title: 'RUN PROMOTIONS', body: 'Featured placements, sponsored results, affiliate links and promo codes with full ROI tracking.' },
    { icon: BarChart3, title: 'TRACK SALES', body: 'Gross vs net, conversion, traffic sources and attendee demographics — raw numbers, no fluff.' },
  ];
  return (
    <section id="for-organizers" className="border-y border-muted bg-panel">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <SectionHeader title="FOR ORGANIZERS" sub="> one terminal for your whole operation" />
        <div className="grid gap-4 lg:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="window p-4 transition-colors hover:border-fg">
              <f.icon size={18} strokeWidth={2} className="text-fg" aria-hidden="true" />
              <h3 className="mt-3 text-sm font-black uppercase text-fg">{f.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-fgdim">{f.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-6 flex flex-col items-start gap-3 border border-dashed border-muted p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-fgdim">
            <span className="text-fg">$ gatezero onboard</span> — create an account, verify once, sell everywhere. settlements
            land <span className="text-amber">7 days</span> after your event.
          </p>
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/auth/signup?role=organizer" variant="primary">
              Start Selling
            </ButtonLink>
            <ButtonLink href="/auth/login">Organizer Login</ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}

export function TrustSection() {
  const items = [
    { icon: ShieldCheck, title: 'SECURE PAYMENTS', body: 'UPI, cards, wallets and net banking via sandboxed gateways. We never store card details.' },
    { icon: BadgeCheck, title: 'VERIFIED ORGANIZERS', body: 'Every company passes KYC, PAN/GST and identity checks before they can sell.' },
    { icon: QrCode, title: 'INSTANT DIGITAL TICKETS', body: 'Signed QR codes delivered the second payment clears — unforgeable, scan-fast.' },
    { icon: Undo2, title: 'TRANSPARENT REFUNDS', body: 'Clear per-event rules. Cancelled events are refunded 100%, including fees.' },
    { icon: Headphones, title: 'HUMAN SUPPORT', body: 'Real humans on email and chat, 10:00–22:00 IST, with SLAs on refund queries.' },
  ];
  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <SectionHeader title="WHY GATEZERO" sub="> built to be trustworthy — and to prove it" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {items.map((i) => (
          <div key={i.title} className="window p-3 text-center transition-colors hover:border-fg">
            <i.icon size={20} strokeWidth={2} className="mx-auto text-fg" aria-hidden="true" />
            <h3 className="mt-2 text-xs font-black uppercase text-fg">{i.title}</h3>
            <p className="mt-1 text-[10px] leading-relaxed text-fgdim">{i.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function StatsStrip() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <Window title="LIVE PLATFORM STATS" status="OK" className="max-w-3xl">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            ['EVENTS LIVE', '38'],
            ['TICKETS SCANNED', '1.4K'],
            ['VERIFIED ORGS', '9'],
            ['AVG REFUND RATE', '1.2%'],
          ].map(([label, value]) => (
            <div key={label} className="text-center">
              <p className="text-2xl font-black text-fg text-glow">{value}</p>
              <p className="mt-1 text-[10px] uppercase tracking-widest text-muted">{label}</p>
            </div>
          ))}
        </div>
      </Window>
    </section>
  );
}

export async function HomeBanner() {
  const ads = await prisma.ad.findMany({ where: { active: true, kind: 'BANNER' }, orderBy: { priority: 'desc' }, take: 2, include: { event: { select: { slug: true, title: true, startAt: true, city: true } } } });
  if (!ads.length) return null;
  const ad = ads[0];
  return (
    <section className="mx-auto max-w-7xl px-4 pt-10 sm:px-6">
      <Link
        href={ad.event ? `/event/${ad.event.slug}` : '/events'}
        className="window group flex items-center justify-between gap-3 border-amber/70 bg-black p-3 transition-colors hover:border-amber"
      >
        <p className="text-xs font-black uppercase tracking-wider text-amber text-glow-amber sm:text-sm">
          ★ SPONSORED — {ad.title}
        </p>
        <p className="hidden truncate text-xs text-fgdim sm:block">{ad.subtitle}</p>
        <span className="shrink-0 text-xs font-bold text-fg group-hover:bg-fg group-hover:text-black">[OPEN]</span>
      </Link>
    </section>
  );
}
