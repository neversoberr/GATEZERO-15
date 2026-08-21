import type { MetadataRoute } from 'next';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000';
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/events', '/event', '/organizer', '/cities', '/categories', '/blog', '/legal'],
        disallow: ['/account', '/org', '/admin', '/promoter', '/checkin', '/checkout', '/order', '/api', '/auth'],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
