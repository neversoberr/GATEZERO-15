import { type ReactNode } from 'react';
import { BigText } from '@/components/shared/Art';
import { logoAscii } from '@/lib/ascii';

export function AuthShell({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:py-16">
      <div className="hidden lg:block">
        <BigText text={logoAscii().join('\n')} className="text-fg" />
        <p className="mt-6 text-sm font-black uppercase tracking-widest text-fg text-glow">
          &gt; access the terminal<span className="ml-1 inline-block h-3.5 w-2 animate-blink bg-fg" />
        </p>
        <ul className="mt-6 space-y-3 text-xs text-fgdim">
          <li><span className="text-fg">[OK]</span> OTP-verified Indian phone &amp; email authentication</li>
          <li><span className="text-fg">[OK]</span> 2FA available for organizers, promoters and admins</li>
          <li><span className="text-fg">[OK]</span> role-based dashboards — customer, organizer, promoter, staff, admin</li>
          <li><span className="text-amber">[WARN]</span> demo sandbox: payments and OTP run in simulation mode</li>
        </ul>
      </div>
      <div className="window">
        <div className="window-titlebar">
          <span className="truncate">{title}</span>
          <span className="text-fg">[AUTH]</span>
        </div>
        <div className="p-4 sm:p-6">
          <p className="mb-4 text-xs text-fgdim">
            <span className="text-muted">//</span> {sub}
          </p>
          {children}
        </div>
      </div>
    </div>
  );
}
