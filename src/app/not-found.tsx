import Link from 'next/link';
import { ButtonLink } from '@/components/ui/Button';
import { renderBigText } from '@/lib/ascii';
import { BigText } from '@/components/shared/Art';

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-2xl flex-col items-center px-4 py-20 text-center">
      <BigText text={renderBigText('404').join('\n')} className="text-amber" />
      <p className="mt-6 text-sm font-black uppercase text-fg">[ERR] PAGE NOT FOUND</p>
      <p className="mt-2 max-w-md text-xs leading-relaxed text-fgdim">
        $ cd /this/path → no such file or directory. the event may have ended, been unpublished, or never existed.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <ButtonLink href="/" variant="primary">RETURN HOME</ButtonLink>
        <ButtonLink href="/events">BROWSE EVENTS</ButtonLink>
        <Link href="/support" className="btn btn-sm">REPORT A BROKEN LINK</Link>
      </div>
    </div>
  );
}
