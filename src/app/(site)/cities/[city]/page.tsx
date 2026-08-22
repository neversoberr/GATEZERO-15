import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { toEventCard } from '@/lib/queries';
import { publicEventInclude } from '@/lib/queries';
import { EventCard } from '@/components/events/EventCard';
import { SectionHeader } from '@/components/home/SectionHeader';
import { ButtonLink } from '@/components/ui/Button';
import { cityBySlug } from '@/lib/constants';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ city: string }> }): Promise<Metadata> {
  const { city } = await params;
  return { title: `${cityBySlug(city).name} Events`, description: `Live events in ${cityBySlug(city).name} — concerts, comedy, workshops, nightlife and more on gatezero.` };
}

export default async function CityPage({ params }: { params: Promise<{ city: string }> }) {
  const { city } = await params;
  const def = cityBySlug(city);
  if (!def) notFound();

  const events = await prisma.event.findMany({
    where: { city, status: 'APPROVED', published: true, startAt: { gte: new Date() } },
    include: publicEventInclude,
    orderBy: [{ featured: 'desc' }, { startAt: 'asc' }],
  });

  const organizers = await prisma.company.count({ where: { city } });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <SectionHeader
        title={`EVENTS IN ${def.name.toUpperCase()}`}
        sub={`> ${def.blurb} · ${events.length} live events · ${organizers} organizers based here`}
        href="/cities"
        linkLabel="all cities"
      />
      {events.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {events.map((e) => (
            <EventCard key={e.id} event={toEventCard(e)} />
          ))}
        </div>
      ) : (
        <div className="border border-dashed border-muted p-10 text-center">
          <p className="text-sm font-bold text-fg">// nothing live in {def.name} right now</p>
          <p className="mt-1 text-xs text-fgdim">check back soon — new events drop daily.</p>
          <div className="mt-4">
            <ButtonLink href="/events">EXPLORE ALL EVENTS</ButtonLink>
          </div>
        </div>
      )}
      <p className="mt-6 text-center text-[10px] uppercase tracking-widest text-muted">
        <Link href={`/events?city=${city}`} className="text-fg hover:bg-fg hover:text-black">open the {def.name} filter view →</Link>
      </p>
    </div>
  );
}
