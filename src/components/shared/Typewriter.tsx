'use client';

import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';

// ============================================================
// Typewriter — reveals text character by character, ending with
// a blinking block cursor. Full text stays available to screen
// readers.
// ============================================================

export function Typewriter({
  text,
  className,
  speed = 28,
  startDelay = 200,
  cursor = true,
  onDone,
}: {
  text: string;
  className?: string;
  speed?: number;
  startDelay?: number;
  cursor?: boolean;
  onDone?: () => void;
}) {
  const [count, setCount] = useState(0);
  const doneRef = useRef(false);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    const timeout = setTimeout(() => {
      interval = setInterval(() => {
        setCount((c) => {
          if (c >= text.length) {
            if (interval) clearInterval(interval);
            if (!doneRef.current) {
              doneRef.current = true;
              onDone?.();
            }
            return c;
          }
          return c + 1;
        });
      }, speed);
    }, startDelay);
    return () => {
      clearTimeout(timeout);
      if (interval) clearInterval(interval);
    };
  }, [text, speed, startDelay, onDone]);

  return (
    <span className={cn('relative', className)}>
      <span aria-hidden="true">{text.slice(0, count)}</span>
      <span className="sr-only">{text}</span>
      {cursor ? (
        <span aria-hidden="true" className="ml-0.5 inline-block animate-blink bg-fg align-middle" style={{ width: '0.55em', height: '1em' }} />
      ) : null}
    </span>
  );
}
