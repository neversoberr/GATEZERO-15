'use client';

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

// ============================================================
// Toaster — terminal-style toast lines: `[OK] …`, `[ERR] …`.
// ============================================================

type ToastTone = 'ok' | 'err' | 'warn' | 'info';
export type Toast = { id: number; tone: ToastTone; title: string; body?: string; link?: string };

const ToastContext = createContext<{ toast: (t: Omit<Toast, 'id'>) => void }>({ toast: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

const toneLabel: Record<ToastTone, string> = { ok: 'OK', err: 'ERR', warn: 'WARN', info: 'SYS' };
const toneColor: Record<ToastTone, string> = {
  ok: 'text-fg border-fg',
  err: 'text-red border-red',
  warn: 'text-amber border-amber',
  info: 'text-fgdim border-muted',
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const counter = useRef(1);

  const toast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = counter.current++;
    setToasts((prev) => [...prev.slice(-4), { ...t, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), t.tone === 'err' ? 7000 : 4500);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div aria-live="polite" className="no-print fixed bottom-4 right-4 z-[90] flex w-[min(92vw,380px)] flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn('window animate-slide-in-right border px-3 py-2 text-xs shadow-none', toneColor[t.tone])}
            role="status"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="font-bold">
                [{toneLabel[t.tone]}] {t.title}
              </p>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="text-muted hover:text-fg"
              >
                <X size={12} strokeWidth={2} />
              </button>
            </div>
            {t.body ? <p className="mt-1 text-fgdim">{t.body}</p> : null}
            {t.link ? (
              <a href={t.link} className="mt-1 inline-block text-fg underline underline-offset-2 hover:text-black hover:bg-fg">
                open →
              </a>
            ) : null}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
