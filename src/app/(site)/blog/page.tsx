import Link from 'next/link';
import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { SectionHeader } from '@/components/home/SectionHeader';
import { Badge } from '@/components/ui/Badge';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Blog & Event Guides' };

export default async function BlogPage() {
  const posts = await prisma.blogPost.findMany({ where: { published: true }, orderBy: { createdAt: 'desc' } });
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <SectionHeader title="BLOG & EVENT GUIDES" sub="> scene reports, organizer playbooks and city guides" />
      <div className="grid gap-4">
        {posts.map((p) => (
          <Link key={p.id} href={`/blog/${p.slug}`} className="window group p-4 transition-all hover:-translate-y-0.5 hover:border-fg">
            <div className="flex items-center gap-2">
              <Badge tone="muted">{p.category}</Badge>
              <span className="text-[10px] text-muted">{new Date(p.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</span>
            </div>
            <h2 className="mt-2 text-lg font-black uppercase text-fg group-hover:text-glow">{p.title}</h2>
            <p className="mt-1 text-xs leading-relaxed text-fgdim">{p.excerpt}</p>
            <p className="mt-2 text-[10px] font-bold uppercase tracking-widest text-fg">read →</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
