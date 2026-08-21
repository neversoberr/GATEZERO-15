import Link from 'next/link';
import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { CATEGORIES } from '@/lib/constants';
import { SectionHeader } from '@/components/home/SectionHeader';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Event Categories' };

export default async function CategoriesPage() {
  const counts = await prisma.event.groupBy({ by: ['category'], _count: { _all: true }, where: { status: 'APPROVED', published: true, startAt: { gte: new Date() } } });
  const countMap = new Map(counts.map((c) => [c.category, c._count._all]));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <SectionHeader title="BROWSE BY CATEGORY" sub="> every genre, every vibe — 14 lanes of live events" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {CATEGORIES.map((c) => (
          <Link key={c.slug} href={`/categories/${c.slug}`} className="window group p-4 transition-all hover:-translate-y-0.5 hover:border-fg">
            <span aria-hidden="true" className="text-3xl text-fg">{c.glyph}</span>
            <p className="mt-2 text-lg font-black uppercase text-fg group-hover:text-glow">{c.name}</p>
            <p className="mt-1 text-xs text-fgdim">{c.blurb}</p>
            <p className="mt-3 border-t border-dashed border-muted pt-2 text-[10px] font-bold uppercase tracking-wider text-muted">
              [{(countMap.get(c.slug) ?? 0).toString().padStart(2, '0')} LIVE EVENTS]
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
