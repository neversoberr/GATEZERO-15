import type { MetadataRoute } from 'next';
import { prisma } from '@/lib/prisma';
import { CITIES, CATEGORIES } from '@/lib/constants';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  const [events, companies, posts] = await Promise.all([
    prisma.event.findMany({ where: { status: 'APPROVED', published: true }, select: { slug: true, updatedAt: true } }),
    prisma.company.findMany({ select: { slug: true, updatedAt: true } }),
    prisma.blogPost.findMany({ where: { published: true }, select: { slug: true, createdAt: true } }),
  ]);

  const staticPages: MetadataRoute.Sitemap = [
    { url: base, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/events`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${base}/categories`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${base}/cities`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${base}/organizer`, changeFrequency: 'daily', priority: 0.7 },
    { url: `${base}/blog`, changeFrequency: 'weekly', priority: 0.5 },
    ...CITIES.map((c) => ({ url: `${base}/cities/${c.slug}`, changeFrequency: 'daily' as const, priority: 0.7 })),
    ...CATEGORIES.map((c) => ({ url: `${base}/categories/${c.slug}`, changeFrequency: 'daily' as const, priority: 0.7 })),
  ];

  return [
    ...staticPages,
    ...events.map((e) => ({ url: `${base}/event/${e.slug}`, lastModified: e.updatedAt, changeFrequency: 'daily' as const, priority: 0.8 })),
    ...companies.map((c) => ({ url: `${base}/organizer/${c.slug}`, lastModified: c.updatedAt, changeFrequency: 'weekly' as const, priority: 0.6 })),
    ...posts.map((p) => ({ url: `${base}/blog/${p.slug}`, lastModified: p.createdAt, changeFrequency: 'monthly' as const, priority: 0.4 })),
  ];
}
