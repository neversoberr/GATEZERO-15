import { Skeleton } from '@/components/ui/misc';

export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6" role="status" aria-label="Loading">
      <div className="mb-6 flex items-center gap-2 text-fg">
        <span aria-hidden="true" className="inline-block h-4 w-2.5 animate-blink bg-fg" />
        <p className="text-xs font-bold uppercase tracking-widest">$ gatezero booting module…</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="window p-3">
            <Skeleton lines={5} />
          </div>
        ))}
      </div>
    </div>
  );
}
