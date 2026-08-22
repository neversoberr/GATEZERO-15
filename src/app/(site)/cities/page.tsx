import Link from 'next/link';
import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { CITIES } from '@/lib/constants';
import { SectionHeader } from '@/components/home/SectionHeader';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Events by City' };

export default async function CitiesPage() {
  const counts = await prisma.event.groupBy({ by: ['city'], _count: { _all: true }, where: { status: 'APPROVED', published: true, startAt: { gte: new Date() } } });
  const countMap = new Map(counts.map((c) => [c.city, c._count._all]));
  const cities = CITIES.map((c) => ({ ...c, count: countMap.get(c.slug) ?? 0 })).sort((a, b) => b.count - a.count);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <SectionHeader title="EVENTS BY CITY" sub="> from maximum city to the desert stage — pick your circuit" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cities.map((c) => (
          <Link key={c.slug} href={`/cities/${c.slug}`} className="window group p-4 transition-all hover:-translate-y-0.5 hover:border-fg">
            <p className="text-xl font-black uppercase text-fg group-hover:text-glow">{c.name} {c.international ? '🌐' : ''}</p>
            <p className="mt-1 text-xs text-fgdim">{c.blurb}</p>
            <p className="mt-3 flex justify-between border-t border-dashed border-muted pt-2 text-[10px] uppercase tracking-wider text-muted">
              <span>[{c.count.toString().padStart(2, '0')} LIVE EVENTS]</span>
              <span className="text-fg">open →</span>
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
