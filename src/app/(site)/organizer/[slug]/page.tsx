import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Globe, MapPin } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getSessionUser } from '@/lib/auth';
import { toEventCard } from '@/lib/queries';
import { publicEventInclude } from '@/lib/queries';
import { EventCard } from '@/components/events/EventCard';
import { Window } from '@/components/ui/Window';
import { Badge } from '@/components/ui/Badge';
import { safeJson } from '@/lib/utils';
import { categoryBySlug } from '@/lib/constants';
import { CompanyActions } from '@/components/companies/CompanyActions';
import { ProgressBar } from '@/components/ui/misc';

export const dynamic = 'force-dynamic';

type Socials = Record<string, string>;

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const company = await prisma.company.findUnique({ where: { slug } });
  if (!company) return { title: 'Organizer not found' };
  return { title: company.name, description: company.tagline ?? company.description?.slice(0, 150) };
}

export default async function CompanyPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const session = await getSessionUser();
  const company = await prisma.company.findUnique({ where: { slug } });
  if (!company) notFound();

  const [upcoming, past, reviews, categories] = await Promise.all([
    prisma.event.findMany({
      where: { organizerId: company.id, status: 'APPROVED', published: true, startAt: { gte: new Date() } },
      include: publicEventInclude,
      orderBy: { startAt: 'asc' },
    }),
    prisma.event.findMany({
      where: { organizerId: company.id, status: 'APPROVED', endAt: { lt: new Date() } },
      include: publicEventInclude,
      orderBy: { startAt: 'desc' },
      take: 4,
    }),
    prisma.review.findMany({ where: { companyId: company.id, status: 'PUBLISHED' }, orderBy: { createdAt: 'desc' }, take: 6, include: { user: { select: { name: true } } } }),
    safeJson<string[]>(company.categories, []),
  ]);

  const socials = safeJson<Socials>(company.socials, {});
  const following = session ? await prisma.follow.findUnique({ where: { userId_companyId: { userId: session.uid, companyId: company.id } } }) : null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <nav aria-label="Breadcrumb" className="mb-4 text-[10px] uppercase tracking-widest text-muted">
        <Link href="/" className="hover:text-fg">gatezero</Link> / <Link href="/organizer" className="hover:text-fg">organizers</Link> / <span className="text-fg">{company.name}</span>
      </nav>

      <section className="window overflow-hidden">
        <div className="h-28 bg-black sm:h-36">
          <pre aria-hidden="true" className="ascii p-3 text-[9px] text-muted sm:text-[11px]">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i}>{`${company.name.toUpperCase().slice(0, 14)} // ${company.city.toUpperCase()} // SIGNAL LOCKED`.padEnd(80, '·')}</div>
            ))}
          </pre>
        </div>
        <div className="relative border-t border-muted p-4 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <span aria-hidden="true" className="flex h-20 w-20 shrink-0 items-center justify-center border-2 border-fg bg-black text-4xl text-fg text-glow" style={{ marginTop: '-3.5rem' }}>
              {company.logoGlyph}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-black uppercase text-fg text-glow sm:text-3xl">{company.name}</h1>
                {company.status === 'VERIFIED' ? <Badge tone="fg">✓ VERIFIED ORGANIZER</Badge> : <Badge tone="amber">VERIFICATION PENDING</Badge>}
              </div>
              <p className="mt-1 text-sm text-fgdim">{company.tagline}</p>
              <p className="mt-2 flex flex-wrap gap-3 text-xs text-fgdim">
                <span><span className="text-muted">city:</span> <span className="text-fg">{company.city}</span></span>
                <span><span className="text-muted">followers:</span> <span className="text-fg">{company.followers.toLocaleString('en-IN')}</span></span>
                <span><span className="text-muted">events:</span> <span className="text-fg">{upcoming.length + past.length}</span></span>
                {company.website ? (
                  <a href={company.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-fg hover:bg-fg hover:text-black">
                    <Globe size={12} /> website
                  </a>
                ) : null}
                {Object.entries(socials).map(([k, v]) => (
                  <span key={k} className="text-muted">[{k}: {v}]</span>
                ))}
              </p>
            </div>
            <CompanyActions companyId={company.id} slug={company.slug} name={company.name} following={Boolean(following)} />
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {categories.map((c) => (
              <Link key={c} href={`/categories/${c}`} className="badge badge-muted">{categoryBySlug(c).glyph} {categoryBySlug(c).name}</Link>
            ))}
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          <Window title="ABOUT">
            <p className="whitespace-pre-line text-sm leading-relaxed text-fgdim">{company.description}</p>
          </Window>

          {company.ratingCount > 0 ? (
            <Window title="TRUST SIGNAL" statusTone="dim" status="DATA">
              <div className="grid gap-3 text-xs">
                <p className="flex items-center gap-2">
                  <span className="text-xl font-black text-fg">{company.rating.toFixed(1)}</span>
                  <span className="text-amber">★★★★★</span>
                  <span className="text-muted">from {company.ratingCount} verified reviews</span>
                </p>
                <ProgressBar value={company.rating * 20} max={100} label="rating" />
                {reviews.slice(0, 3).map((r) => (
                  <blockquote key={r.id} className="border-l-2 border-fg pl-3 text-fgdim">
                    “{r.body}”
                    <footer className="mt-1 text-[10px] text-muted">— {r.user.name} · {r.rating}/5</footer>
                  </blockquote>
                ))}
              </div>
            </Window>
          ) : null}

          <section>
            <h2 className="mb-3 text-xl font-black uppercase text-fg text-glow">+--- UPCOMING EVENTS ---+</h2>
            {upcoming.length ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {upcoming.map((e) => (
                  <EventCard key={e.id} event={toEventCard(e)} />
                ))}
              </div>
            ) : (
              <div className="border border-dashed border-muted p-8 text-center text-xs text-fgdim">// no upcoming events listed right now</div>
            )}
          </section>

          {past.length > 0 ? (
            <section>
              <h2 className="mb-3 text-xl font-black uppercase text-fg text-glow">+--- PAST EVENTS ---+</h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {past.map((e) => (
                  <EventCard key={e.id} event={toEventCard(e)} />
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="space-y-4">
          <Window title="CONTACT" statusTone="dim" status="INFO">
            <div className="grid gap-2 text-xs text-fgdim">
              <p className="flex gap-2"><MapPin size={13} className="mt-0.5 shrink-0 text-muted" /> {company.city} — {categories.length} categories served</p>
              {company.website ? <p><span className="text-muted">web:</span> <a href={company.website} target="_blank" rel="noopener noreferrer" className="break-all text-fg hover:bg-fg hover:text-black">{company.website.replace(/^https?:\/\//, '')}</a></p> : null}
              <p><span className="text-muted">support:</span> <Link href={`/support?company=${company.slug}`} className="text-fg hover:bg-fg hover:text-black">contact organizer →</Link></p>
            </div>
          </Window>
          <Window title="REVIEWS" statusTone="dim" status={`${company.ratingCount} TOTAL`}>
            {reviews.length ? (
              <div className="grid gap-2">
                {reviews.map((r) => (
                  <div key={r.id} className="border-b border-dashed border-muted pb-2 text-xs last:border-0">
                    <p className="text-amber">{'★'.repeat(r.rating)}<span className="text-muted">{'★'.repeat(5 - r.rating)}</span></p>
                    <p className="mt-1 text-fgdim">{r.body}</p>
                    <p className="mt-0.5 text-[10px] text-muted">— {r.user.name}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-fgdim">// no reviews yet</p>
            )}
          </Window>
        </aside>
      </div>
    </div>
  );
}
