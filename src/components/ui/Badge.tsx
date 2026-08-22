import { type ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Tone = 'fg' | 'amber' | 'red' | 'muted' | 'dim';

export function Badge({ tone = 'fg', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn('badge', `badge-${tone}`, className)}>{children}</span>;
}

/** Small square status chip like [OK] / [ERR] used in lists. */
export function StatusChip({ tone = 'fg', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={cn('text-[10px] font-bold', toneClass[tone])}>[{children}]</span>;
}

const toneClass: Record<Tone, string> = {
  fg: 'text-fg',
  amber: 'text-amber',
  red: 'text-red',
  muted: 'text-muted',
  dim: 'text-fgdim',
};
