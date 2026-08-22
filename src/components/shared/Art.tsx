import { type CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import type { ArtLine } from '@/lib/ascii';

// ============================================================
// Art — renders ArtLine[] (arrays of {ch, tone}) as colored
// preformatted text. The heart of the terminal look.
// ============================================================

const toneColor: Record<string, string> = {
  dim: 'text-muted',
  fg: 'text-fg',
  amber: 'text-amber',
  red: 'text-red',
};

export function Art({ lines, className, size = 'text-[11px] sm:text-xs' }: { lines: ArtLine[]; className?: string; size?: string }) {
  return (
    <pre aria-hidden="true" className={cn('ascii no-scrollbar overflow-x-auto', size, className)}>
      {lines.map((line, i) => (
        <div key={i} className="flex">
          {line.map((cell, j) => (
            <span key={j} className={cell.tone ? toneColor[cell.tone] : 'text-fgdim/60'}>
              {cell.ch === ' ' ? '\u00A0' : cell.ch}
            </span>
          ))}
        </div>
      ))}
    </pre>
  );
}

export function BigText({ text, className }: { text: string; className?: string }) {
  return (
    <pre
      aria-hidden="true"
      className={cn('ascii text-glow no-scrollbar overflow-x-auto text-fg', className)}
      style={{ fontSize: 'clamp(5px, 1.4vw, 11px)', lineHeight: 1.15 }}
    >
      {text}
    </pre>
  );
}

export function AsciiMap({ lines, className }: { lines: ArtLine[]; className?: string }) {
  return (
    <pre aria-label="Map of venues" className={cn('ascii no-scrollbar overflow-x-auto text-[10px] sm:text-[11px]', className)}>
      {lines.map((line, i) => (
        <div key={i} className="flex">
          {line.map((cell, j) => (
            <span key={j} className={cell.tone ? toneColor[cell.tone] : 'text-fgdim/60'}>
              {cell.ch === ' ' ? '\u00A0' : cell.ch}
            </span>
          ))}
        </div>
      ))}
    </pre>
  );
}

/** The blinking block cursor — the heartbeat of the interface. */
export function Cursor({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn('inline-block animate-blink bg-fg', className)} style={{ width: '0.6em', height: '1em' }} />;
}

export function ScanlineOverlay({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn('crt-scanlines pointer-events-none fixed inset-0 z-[95] opacity-[0.05]', className)} />
  );
}

/** Scan bar drifting down the screen — very subtle. */
export function ScanSweep() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[94] overflow-hidden">
      <div
        className="animate-scan absolute left-0 h-24 w-full bg-gradient-to-b from-transparent via-fg/[0.03] to-transparent"
        style={{ animationDuration: '9s' } as CSSProperties}
      />
    </div>
  );
}
