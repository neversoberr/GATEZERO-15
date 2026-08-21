'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

// ============================================================
// Modal — a centered terminal window with overlay.
// ============================================================

type ModalProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  widthClass?: string;
};

export function Modal({ open, onClose, title, children, footer, widthClass = 'max-w-md' }: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={dialogRef} tabIndex={-1} className={cn('window w-full animate-pop-in bg-panel outline-none', widthClass)}>
        <div className="window-titlebar">
          <span className="truncate">
            <span className="text-muted">+--- </span>
            {title}
            <span className="text-muted"> ---+</span>
          </span>
          <button type="button" onClick={onClose} aria-label="Close dialog" className="text-muted hover:text-fg">
            <span className="text-xs font-bold">[X]</span>
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto p-4">{children}</div>
        {footer ? <div className="flex justify-end gap-2 border-t border-muted p-3">{footer}</div> : null}
      </div>
    </div>
  );
}
