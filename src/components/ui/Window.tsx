import { type ReactNode } from 'react';
import { cn } from '@/lib/utils';

// ============================================================
// Window — the core "pane" primitive. A bordered box with a
// title bar, status code and content area, like a terminal window.
// ============================================================

type WindowProps = {
  title?: string;
  status?: string; // shown right-aligned in the title bar, e.g. [OK]
  statusTone?: 'ok' | 'warn' | 'err' | 'dim' | 'amber';
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  as?: 'div' | 'section' | 'article' | 'aside' | 'header' | 'footer';
  titleClassName?: string;
};

const toneClass: Record<NonNullable<WindowProps['statusTone']>, string> = {
  ok: 'text-fg',
  warn: 'text-amber',
  err: 'text-red',
  dim: 'text-muted',
  amber: 'text-amber',
};

export function Window({ title, status, statusTone = 'ok', children, className, bodyClassName, as: Tag = 'section', titleClassName }: WindowProps) {
  return (
    <Tag className={cn('window', className)}>
      {title ? (
        <div className="window-titlebar">
          <h2 className={cn('truncate text-xs font-bold', titleClassName)}>
            <span className="text-muted">+--- </span>
            {title}
            <span className="text-muted"> {' '}---</span>
            <span className="ml-1 hidden text-muted sm:inline">+</span>
          </h2>
          {status ? (
            <span className={cn('shrink-0 text-[10px] font-bold', toneClass[statusTone])}>[{status}]</span>
          ) : null}
        </div>
      ) : null}
      <div className={cn('p-3 sm:p-4', bodyClassName)}>{children}</div>
    </Tag>
  );
}
