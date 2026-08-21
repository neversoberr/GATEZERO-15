import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { toEventCard } from '@/lib/queries';
import { publicEventInclude } from '@/lib/queries';
import { EventCard } from '@/components/events/EventCard';
import { SectionHeader } from '@/components/home/SectionHeader';
import { categoryBySlug, CATEGORIES } from '@/lib/constants';
import { EmptyState } from '@/components/ui/misc';
import { ButtonLink } from '@/components/ui/Button';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  return { title: `${categoryBySlug(slug).name} Events`, description: categoryBySlug(slug).blurb };
}

export default async function CategoryPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const cat = CATEGORIES.find((c) => c.slug === slug);
  if (!cat) notFound();

  const events = await prisma.event.findMany({
    where: { category: slug, status: 'APPROVED', published: true, startAt: { gte: new Date() } },
    include: publicEventInclude,
    orderBy: [{ featured: 'desc' }, { startAt: 'asc' }],
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <SectionHeader
        title={`${cat.glyph} ${cat.name.toUpperCase()} EVENTS`}
        sub={`> ${cat.blurb} · ${events.length} live events`}
        href="/categories"
        linkLabel="all categories"
      />
      {events.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {events.map((e) => (
            <EventCard key={e.id} event={toEventCard(e)} />
          ))}
        </div>
      ) : (
        <EmptyState
          glyph={cat.glyph}
          title={`NO ${cat.name.toUpperCase()} EVENTS LIVE`}
          body="This lane is quiet right now — organizers list new events daily."
          action={<ButtonLink href="/events">EXPLORE ALL EVENTS</ButtonLink>}
        />
      )}
    </div>
  );
}
