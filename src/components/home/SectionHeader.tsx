import Link from 'next/link';

// Client-safe section heading (no DB imports — used by client islands too).
export function SectionHeader({ title, sub, href, linkLabel }: { title: string; sub?: string; href?: string; linkLabel?: string }) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4 border-b border-muted pb-2">
      <div>
        <h2 className="text-xl font-black text-fg text-glow sm:text-2xl">
          <span className="text-muted">+---</span> {title} <span className="text-muted">---+</span>
        </h2>
        {sub ? <p className="mt-1 text-xs text-fgdim">{sub}</p> : null}
      </div>
      {href ? (
        <Link href={href} className="shrink-0 text-xs font-bold uppercase tracking-wider text-fgdim hover:bg-fg hover:text-black">
          {linkLabel ?? 'view all'} →
        </Link>
      ) : null}
    </div>
  );
}
