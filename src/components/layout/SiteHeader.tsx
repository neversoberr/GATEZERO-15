'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { Search, Menu, X, LogOut, LayoutGrid } from 'lucide-react';
import { useSession } from '@/components/Providers';
import { Button, ButtonLink } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import { dashboardFor } from '@/lib/permissions';
import { CITIES, CATEGORIES } from '@/lib/constants';

const NAV = [
  { href: '/events', label: 'Explore Events' },
  { href: '/categories', label: 'Categories' },
  { href: '/cities', label: 'Cities' },
  { href: '/blog', label: 'Guides' },
  { href: '/organizer#for-organizers', label: 'For Organizers' },
];

export function SiteHeader() {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMenuOpen(false), [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const query = q.trim();
    router.push(query ? `/events?q=${encodeURIComponent(query)}` : '/events');
    setMenuOpen(false);
  };

  const dash = session ? dashboardFor(session.role as never) : null;

  return (
    <header className="sticky top-0 z-[60] border-b border-muted bg-bg/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-3 py-2 sm:px-6">
        {/* logo */}
        <Link href="/" className="flex shrink-0 items-center gap-1 text-fg text-glow" aria-label="gatezero home">
          <span className="text-sm font-black tracking-tighter">[gatezero]</span>
          <span aria-hidden="true" className="ml-0.5 hidden h-3.5 w-2 animate-blink bg-fg sm:block" />
        </Link>

        {/* search */}
        <form onSubmit={submitSearch} className="relative ml-2 hidden min-w-0 flex-1 md:block" role="search">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="> search events, artists, venues, organizers…"
            aria-label="Search events, artists, venues or organizers"
            className="input border-muted/70 pl-9"
          />
        </form>

        {/* desktop nav */}
        <nav className="hidden items-center gap-4 lg:flex" aria-label="Primary">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                'whitespace-nowrap text-xs font-bold uppercase tracking-wider text-fgdim transition-colors hover:bg-fg hover:text-black',
                pathname === item.href && 'text-fg underline underline-offset-4',
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        {/* auth area */}
        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          {session ? (
            <>
              {dash ? (
                <ButtonLink href={dash} size="sm" variant="primary" className="hidden sm:inline-flex">
                  <LayoutGrid size={13} /> {dash === '/admin' ? 'Admin' : dash === '/checkin' ? 'Check-in' : dash === '/organizer' ? 'Dashboard' : dash === '/promoter' ? 'Promoter' : 'Account'}
                </ButtonLink>
              ) : (
                <ButtonLink href="/account" size="sm" variant="primary" className="hidden sm:inline-flex">
                  Account
                </ButtonLink>
              )}
              <Link
                href="/account"
                className="flex h-8 w-8 items-center justify-center border border-fg bg-fg/10 text-sm font-black text-fg hover:bg-fg hover:text-black"
                aria-label={`Signed in as ${session.name}`}
              >
                {session.avatar}
              </Link>
              <form action="/api/auth/logout" method="post" className="hidden sm:block">
                <Button size="sm" type="submit" aria-label="Log out" className="px-2">
                  <LogOut size={13} />
                </Button>
              </form>
            </>
          ) : (
            <>
              <ButtonLink href="/auth/login" size="sm" className="hidden sm:inline-flex">
                Login
              </ButtonLink>
              <ButtonLink href="/auth/signup" size="sm" variant="primary">
                Sign Up
              </ButtonLink>
            </>
          )}
          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center border border-muted text-fg lg:hidden"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
        </div>
      </div>

      {/* mobile menu */}
      {menuOpen ? (
        <div ref={menuRef} className="border-t border-muted bg-bg px-4 py-4 lg:hidden">
          <form onSubmit={submitSearch} className="relative mb-3" role="search">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="> search events, artists, venues…"
              aria-label="Search events"
              className="input pl-9"
            />
          </form>
          <nav className="grid gap-1" aria-label="Mobile">
            {NAV.map((item) => (
              <Link key={item.href} href={item.href} className="border border-transparent px-2 py-2 text-sm font-bold uppercase text-fgdim hover:border-fg hover:text-fg">
                &gt; {item.label}
              </Link>
            ))}
            <Link href="/events" className="border border-transparent px-2 py-2 text-sm font-bold uppercase text-fgdim hover:border-fg hover:text-fg">
              &gt; All Events
            </Link>
            {session ? (
              <>
                <Link href="/account" className="border border-transparent px-2 py-2 text-sm font-bold uppercase text-fg hover:border-fg">
                  &gt; My Account
                </Link>
                {dash ? (
                  <Link href={dash} className="border border-transparent px-2 py-2 text-sm font-bold uppercase text-amber hover:border-amber">
                    &gt; Open {dash === '/admin' ? 'Admin' : 'Dashboard'}
                  </Link>
                ) : null}
                <form action="/api/auth/logout" method="post" className="px-2 py-2">
                  <button type="submit" className="text-sm font-bold uppercase text-red">
                    &gt; Log Out
                  </button>
                </form>
              </>
            ) : (
              <div className="mt-2 flex gap-2">
                <ButtonLink href="/auth/login" size="sm" className="flex-1">
                  Login
                </ButtonLink>
                <ButtonLink href="/auth/signup" size="sm" variant="primary" className="flex-1">
                  Sign Up
                </ButtonLink>
              </div>
            )}
          </nav>
          <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto border-t border-dashed border-muted pt-3">
            {CITIES.slice(0, 6).map((c) => (
              <Link key={c.slug} href={`/cities/${c.slug}`} className="badge badge-muted shrink-0">
                {c.name}
              </Link>
            ))}
            {CATEGORIES.slice(0, 6).map((c) => (
              <Link key={c.slug} href={`/categories/${c.slug}`} className="badge badge-fg shrink-0">
                {c.name}
              </Link>
            ))}
          </div>
        </div>
      ) : null}
    </header>
  );
}
