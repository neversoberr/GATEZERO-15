import Link from 'next/link';
import { CITIES, CATEGORIES, SITE_NAME } from '@/lib/constants';
import { NewsletterForm } from './NewsletterForm';
import { logoAscii } from '@/lib/ascii';

const COMPANY_LINKS = [
  { href: '/blog', label: 'Blog & Guides' },
  { href: '/organizer#for-organizers', label: 'List Your Event' },
  { href: '/organizer#for-organizers', label: 'Pricing & Fees' },
  { href: '/organizer#for-organizers', label: 'Promoter Network' },
  { href: '/auth/signup?role=organizer', label: 'Create Organizer Account' },
  { href: '/auth/signup?role=promoter', label: 'Become a Promoter' },
  { href: '/support', label: 'Help & Support' },
];

const POLICIES = [
  { href: '/legal/terms', label: 'Terms of Service' },
  { href: '/legal/privacy', label: 'Privacy Policy' },
  { href: '/legal/refund-policy', label: 'Refund Policy' },
  { href: '/legal/safety', label: 'Trust & Safety' },
  { href: '/legal/community', label: 'Community Guidelines' },
];

export function SiteFooter() {
  return (
    <footer className="mt-12 border-t border-muted bg-panel">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-5">
          {/* brand */}
          <div className="lg:col-span-2">
            <pre aria-hidden="true" className="ascii hidden text-fg text-glow sm:block" style={{ fontSize: 7, lineHeight: 1.2 }}>
              {logoAscii().join('\n')}
            </pre>
            <p className="mt-1 text-sm font-black tracking-tighter text-fg">
              [gatezero]<span aria-hidden="true" className="ml-0.5 inline-block h-3 w-1.5 animate-blink bg-fg" />
            </p>
            <p className="mt-3 max-w-md text-xs leading-relaxed text-fgdim">
              The terminal for live events. Discover underground gigs, festivals, comedy, workshops and conferences across
              India — and beyond. Secure payments, instant QR tickets, verified organizers.
            </p>
            <p className="mt-4 text-[10px] uppercase tracking-widest text-muted">
              $ whoami <span className="text-fg">→ event ticketing, done properly</span>
            </p>
          </div>

          {/* categories */}
          <nav aria-label="Categories">
            <h2 className="mb-3 text-xs font-bold uppercase tracking-widest text-amber">--categories</h2>
            <ul className="grid gap-1.5">
              {CATEGORIES.slice(0, 8).map((c) => (
                <li key={c.slug}>
                  <Link href={`/categories/${c.slug}`} className="text-xs text-fgdim hover:bg-fg hover:text-black">
                    {c.glyph} {c.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/categories" className="text-xs font-bold text-fg hover:bg-fg hover:text-black">
                  + all categories
                </Link>
              </li>
            </ul>
          </nav>

          {/* cities */}
          <nav aria-label="Cities">
            <h2 className="mb-3 text-xs font-bold uppercase tracking-widest text-amber">--cities</h2>
            <ul className="grid gap-1.5">
              {CITIES.map((c) => (
                <li key={c.slug}>
                  <Link href={`/cities/${c.slug}`} className="text-xs text-fgdim hover:bg-fg hover:text-black">
                    {c.name} {c.international ? '🌐' : ''}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* company + policies */}
          <div className="grid gap-6 sm:grid-cols-2 lg:col-span-2 lg:grid-cols-1 xl:grid-cols-2">
            <nav aria-label="Organizer resources">
              <h2 className="mb-3 text-xs font-bold uppercase tracking-widest text-amber">--organizers</h2>
              <ul className="grid gap-1.5">
                {COMPANY_LINKS.map((l) => (
                  <li key={l.label}>
                    <Link href={l.href} className="text-xs text-fgdim hover:bg-fg hover:text-black">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <div>
              <nav aria-label="Policies">
                <h2 className="mb-3 text-xs font-bold uppercase tracking-widest text-amber">--policies</h2>
                <ul className="grid gap-1.5">
                  {POLICIES.map((l) => (
                    <li key={l.label}>
                      <Link href={l.href} className="text-xs text-fgdim hover:bg-fg hover:text-black">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
              <NewsletterForm />
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-dashed border-muted pt-4 text-[10px] uppercase tracking-widest text-muted sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()} {SITE_NAME}. all systems operational.
          </p>
          <p className="flex gap-3">
            <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" className="hover:bg-fg hover:text-black">[instagram]</a>
            <a href="https://x.com" target="_blank" rel="noopener noreferrer" className="hover:bg-fg hover:text-black">[x]</a>
            <a href="https://youtube.com" target="_blank" rel="noopener noreferrer" className="hover:bg-fg hover:text-black">[youtube]</a>
            <span className="text-fg">status: <span className="animate-pulse-bar">▮▮▮</span></span>
          </p>
        </div>
      </div>
    </footer>
  );
}
