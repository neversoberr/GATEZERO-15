'use client';

import { Button } from '@/components/ui/Button';
import { Window } from '@/components/ui/Window';

export default function ErrorBoundary({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-16">
      <Window title="SYSTEM FAULT" statusTone="err" status="ERR">
        <pre className="ascii whitespace-pre-wrap break-words text-xs text-red" aria-label="Error details">
          {`> segfault at 0x${(error.digest ?? '0').padStart(8, '0')}
> ${error.message}`}
        </pre>
        <div className="mt-4 flex gap-2">
          <Button variant="primary" onClick={reset}>RESTART MODULE</Button>
          <Button onClick={() => (window.location.href = '/')}>GO HOME</Button>
        </div>
      </Window>
    </div>
  );
}
