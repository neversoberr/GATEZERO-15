import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { Window } from '@/components/ui/Window';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const post = await prisma.blogPost.findUnique({ where: { slug } });
  if (!post) return { title: 'Post not found' };
  return { title: post.title, description: post.excerpt };
}

export default async function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await prisma.blogPost.findUnique({ where: { slug } });
  if (!post || !post.published) notFound();

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <p className="text-[10px] uppercase tracking-widest text-muted">
        <Link href="/blog" className="hover:text-fg">blog</Link> / <span className="text-fg">{post.category}</span>
      </p>
      <Window title={post.title} statusTone="dim" status={post.category.toUpperCase()} className="mt-3">
        <div className="space-y-4 text-sm leading-relaxed text-fgdim">
          {post.body.split('\n\n').map((para, i) => (
            <p key={i}>{para}</p>
          ))}
        </div>
      </Window>
      <p className="mt-4 text-center text-[10px] uppercase tracking-widest text-muted">
        <Link href="/events" className="text-fg hover:bg-fg hover:text-black">put it into practice → browse live events</Link>
      </p>
    </div>
  );
}
