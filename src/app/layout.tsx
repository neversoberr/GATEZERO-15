import type { Metadata, Viewport } from 'next';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource/jetbrains-mono/800.css';
import { Providers } from '@/components/Providers';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { SiteFooter } from '@/components/layout/SiteFooter';
import { ScanlineOverlay, ScanSweep } from '@/components/shared/Art';
import { getSessionUser } from '@/lib/auth';
import { SITE_NAME } from '@/lib/constants';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'),
  title: {
    default: `${SITE_NAME} — find your next experience`,
    template: `%s // ${SITE_NAME}`,
  },
  description:
    'The terminal for live events. Discover underground techno, festivals, comedy, workshops and more across India — and beyond. Secure tickets, instant QR entry.',
  keywords: ['events', 'tickets', 'concerts', 'festivals', 'mumbai', 'delhi', 'bangalore', 'india', 'gatezero'],
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    title: `${SITE_NAME} — find your next experience`,
    description: 'The terminal for live events. Discover, book, scan, repeat.',
  },
  twitter: { card: 'summary_large_image' },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: '#0a0a0a',
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const sessionUser = await getSessionUser();
  const session = sessionUser
    ? {
        uid: sessionUser.uid,
        name: sessionUser.user.name,
        email: sessionUser.user.email,
        role: sessionUser.role,
        avatar: sessionUser.user.name.charAt(0).toUpperCase(),
        orgName: sessionUser.user.company?.name ?? sessionUser.user.memberships?.[0]?.company?.name ?? null,
        promoterStatus: sessionUser.user.promoter?.status ?? null,
      }
    : null;

  return (
    <html lang="en">
      <body className="min-h-screen">
        <Providers session={session}>
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-[100] focus:bg-fg focus:px-3 focus:py-1 focus:text-black"
          >
            Skip to content
          </a>
          <ScanlineOverlay />
          <ScanSweep />
          <SiteHeader />
          <main id="main" className="min-h-[70vh]">
            {children}
          </main>
          <SiteFooter />
        </Providers>
      </body>
    </html>
  );
}
