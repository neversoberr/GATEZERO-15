'use client';

import { type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { useSession } from '@/components/Providers';
import { cn } from '@/lib/utils';
import { ROLE_LABELS } from '@/lib/permissions';

export type NavItem = { id: string; label: string; href?: string; badge?: number };

export function DashboardShell({
  title,
  userLabel,
  nav,
  active,
  onSelect,
  children,
  accent = 'fg',
}: {
  title: string;
  userLabel: string;
  nav: NavItem[];
  active: string;
  onSelect?: (id: string) => void;
  children: ReactNode;
  accent?: 'fg' | 'amber' | 'red';
}) {
  const session = useSession();
  const pathname = usePathname();
  const router = useRouter();

  const accentBorder = accent === 'amber' ? 'border-amber' : accent === 'red' ? 'border-red' : 'border-fg';

  return (
    <div className="mx-auto max-w-7xl px-3 py-6 sm:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-muted pb-3">
        <div>
          <h1 className={`text-xl font-black sm:text-2xl ${accent === 'amber' ? 'text-amber' : accent === 'red' ? 'text-red' : 'text-fg text-glow'}`}>
            <span className="text-muted">+---</span> {title} <span className="text-muted">---+</span>
          </h1>
          <p className="mt-1 text-xs text-fgdim">
            $ whoami → <span className="text-fg">{userLabel}</span>
            {session ? (
              <span className="ml-2 text-muted">
                role: <span className={accent === 'amber' ? 'text-amber' : 'text-fg'}>{ROLE_LABELS[session.role] ?? session.role}</span>
              </span>
            ) : null}
          </p>
        </div>
        <form action="/api/auth/logout" method="post">
          <button type="submit" className="btn btn-sm btn-danger">
            <LogOut size={12} /> LOGOUT
          </button>
        </form>
      </div>

      <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
        <nav aria-label="Dashboard sections" className="no-scrollbar flex gap-1 overflow-x-auto lg:flex-col">
          {nav.map((item) => {
            const inner = (
              <span
                className={cn(
                  'flex items-center justify-between gap-2 whitespace-nowrap border px-3 py-2 text-xs font-bold uppercase tracking-wider transition-colors',
                  active === item.id
                    ? `${accentBorder} ${accent === 'amber' ? 'bg-amber/10 text-amber' : accent === 'red' ? 'bg-red/10 text-red' : 'bg-fg/10 text-fg'}`
                    : 'border-muted text-fgdim hover:border-fg/60 hover:text-fg',
                )}
              >
                &gt; {item.label}
                {item.badge ? <span className={accent === 'amber' ? 'text-amber' : 'text-fg'}>({item.badge})</span> : null}
              </span>
            );
            if (item.href) {
              return (
                <Link key={item.id} href={item.href} className={cn(pathname === item.href && 'opacity-60')}>
                  {inner}
                </Link>
              );
            }
            return (
              <button key={item.id} type="button" onClick={() => onSelect?.(item.id)} className="text-left">
                {inner}
              </button>
            );
          })}
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
