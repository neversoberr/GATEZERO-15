import Link from 'next/link';
import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { Window } from '@/components/ui/Window';
import { Badge } from '@/components/ui/Badge';
import { ButtonLink } from '@/components/ui/Button';
import { SectionHeader } from '@/components/home/SectionHeader';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Organizers & Companies' };

export default async function OrganizersPage() {
  const companies = await prisma.company.findMany({
    orderBy: [{ status: 'desc' }, { followers: 'desc' }],
    include: { _count: { select: { events: true } } },
  });

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <SectionHeader title="ORGANIZERS & COMPANIES" sub="> every verified crew on the platform — collectives, promoters, producers" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {companies.map((c) => (
          <Link key={c.id} href={`/organizer/${c.slug}`} className="window group p-4 transition-all hover:-translate-y-0.5 hover:border-fg">
            <div className="flex items-start justify-between">
              <span aria-hidden="true" className="flex h-12 w-12 items-center justify-center border border-fg bg-black text-2xl text-fg group-hover:bg-fg group-hover:text-black">
                {c.logoGlyph}
              </span>
              {c.status === 'VERIFIED' ? <Badge tone="fg">✓ VERIFIED</Badge> : <Badge tone="amber">PENDING</Badge>}
            </div>
            <h2 className="mt-3 truncate text-base font-black uppercase text-fg group-hover:text-glow">{c.name}</h2>
            <p className="mt-1 line-clamp-2 text-xs leading-snug text-fgdim">{c.tagline}</p>
            <p className="mt-3 flex justify-between border-t border-dashed border-muted pt-2 text-[10px] uppercase tracking-wider text-muted">
              <span>{c.followers.toLocaleString('en-IN')} followers</span>
              <span>{c._count.events} events</span>
              <span className="text-fg">{c.city}</span>
            </p>
          </Link>
        ))}
      </div>

      <Window title="RUN AN EVENT COMPANY?" statusTone="warn" status="OPEN" className="mt-10 max-w-3xl">
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-fgdim">
            Get verified, publish events and sell tickets — settlements land 7 days after your event.
          </p>
          <div className="flex gap-2">
            <ButtonLink href="/auth/signup?role=organizer" variant="primary">CREATE ORGANIZER ACCOUNT</ButtonLink>
            <ButtonLink href="/org/onboarding">SEE ONBOARDING</ButtonLink>
          </div>
        </div>
      </Window>
    </div>
  );
}
