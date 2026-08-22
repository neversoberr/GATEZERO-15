import { type ReactNode } from 'react';
import { cn } from '@/lib/utils';

// ============================================================
// Small shared primitives: skeleton, empty state, stat bars,
// progress bars, tabs, kbd, dots.
// ============================================================

export function Skeleton({ className, lines = 3 }: { className?: string; lines?: number }) {
  return (
    <div className={cn('animate-pulse-bar space-y-2', className)} aria-hidden="true">
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="h-3 bg-muted/60" style={{ width: `${100 - i * 12 - (i % 3) * 8}%` }} />
      ))}
    </div>
  );
}

export function EmptyState({
  glyph = '∅',
  title,
  body,
  action,
  className,
}: {
  glyph?: string;
  title: string;
  body?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center gap-2 border border-dashed border-muted px-6 py-10 text-center', className)}>
      <span className="text-3xl text-muted" aria-hidden="true">
        {glyph}
      </span>
      <p className="text-sm font-bold uppercase tracking-wider text-fg">// {title}</p>
      {body ? <p className="max-w-md text-xs text-fgdim">{body}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/** Raw progress bar — `[||||||||......] 66%` */
export function ProgressBar({
  value,
  max = 100,
  label,
  tone = 'fg',
  showPct = true,
  className,
}: {
  value: number;
  max?: number;
  label?: string;
  tone?: 'fg' | 'amber' | 'red';
  showPct?: boolean;
  className?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const filled = Math.round((pct / 100) * 16);
  const color = tone === 'amber' ? 'text-amber' : tone === 'red' ? 'text-red' : 'text-fg';
  return (
    <div className={cn('font-mono text-xs', className)}>
      {label ? <span className="mr-2 text-fgdim">{label}</span> : null}
      <span className={color}>
        [{'|'.repeat(filled)}
        <span className="text-muted">{'.'.repeat(16 - filled)}</span>]
      </span>
      {showPct ? <span className={cn('ml-2', color)}>{Math.round(pct)}%</span> : null}
    </div>
  );
}

/** Labelled stat block for dashboards. */
export function Stat({
  label,
  value,
  sub,
  tone = 'fg',
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: string;
  tone?: 'fg' | 'amber' | 'red' | 'dim';
  className?: string;
}) {
  const color = tone === 'amber' ? 'text-amber' : tone === 'red' ? 'text-red' : tone === 'dim' ? 'text-fgdim' : 'text-fg';
  return (
    <div className={cn('window p-3', className)}>
      <p className="truncate text-[10px] font-bold uppercase tracking-widest text-muted">{label}</p>
      <p className={cn('mt-1 truncate text-xl font-bold', color)}>{value}</p>
      {sub ? <p className="mt-0.5 truncate text-[10px] text-fgdim">{sub}</p> : null}
    </div>
  );
}

export function Tabs({
  tabs,
  active,
  onChange,
  className,
}: {
  tabs: { id: string; label: string; count?: number }[];
  active: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label="Sections" className={cn('no-scrollbar flex gap-1 overflow-x-auto border-b border-muted', className)}>
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={active === t.id}
          onClick={() => onChange(t.id)}
          className={cn(
            'shrink-0 border border-b-0 px-3 py-2 text-xs font-bold uppercase tracking-wider transition-colors',
            active === t.id ? 'border-fg bg-fg/10 text-fg' : 'border-muted text-fgdim hover:text-fg',
          )}
        >
          {t.label}
          {t.count !== undefined ? <span className="ml-1 text-muted">({t.count})</span> : null}
        </button>
      ))}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="border border-muted bg-black px-1 text-[10px] text-fgdim">{children}</kbd>;
}

export function LoadingLine({ text = 'processing…' }: { text?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-fg" role="status">
      <span className="animate-blink">█</span>
      <span>{text}</span>
    </div>
  );
}
