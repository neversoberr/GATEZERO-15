import Link from 'next/link';
import { MapPin, CalendarDays } from 'lucide-react';
import { renderPoster } from '@/lib/ascii';
import { Art } from '@/components/shared/Art';
import { Badge } from '@/components/ui/Badge';
import { categoryBySlug, CURRENCY } from '@/lib/constants';
import { formatMoney, formatEventDate, formatEventTime, humanDay } from '@/lib/utils';
import { availabilityInfo, type EventCardData } from '@/lib/event-utils';
import { EventCardActions } from './EventCardActions';
import { cn } from '@/lib/utils';

// ============================================================
// EventCard — ASCII-art poster + terminal meta. Server-rendered
// (zero client JS except the save/quick-view actions).
// ============================================================

export function EventCard({ event, className }: { event: EventCardData; className?: string }) {
  const cat = categoryBySlug(event.category);
  const availability = availabilityInfo(event);
  const priceLabel = event.fromPrice != null ? formatMoney(event.fromPrice, event.currency) : null;
  const date = new Date(event.startAt);
  const end = event.endAt ? new Date(event.endAt) : null;

  const art = renderPoster(event.slug, {
    title: event.title,
    category: cat.name.toUpperCase(),
    city: event.city.toUpperCase(),
    minAge: event.minAge,
    priceLabel: priceLabel ?? 'FREE',
    meta: formatEventDate(date, end).toUpperCase(),
    accent: event.featured ? 'amber' : 'green',
  });

  return (
    <article
      className={cn(
        'window group relative flex flex-col overflow-hidden transition-all duration-200 hover:-translate-y-0.5',
        event.featured ? 'border-amber/60' : 'hover:border-fg',
        className,
      )}
    >
      <Link href={`/event/${event.slug}`} className="block focus:outline-none" aria-label={`${event.title} — view details`}>
        <div className="relative border-b border-muted bg-black px-2 pb-1 pt-1">
          <Art lines={art} size="text-[8px] sm:text-[9px]" className="transition-opacity group-hover:opacity-95" />
          {/* badges */}
          <div className="absolute right-1 top-1 flex flex-col items-end gap-1">
            {event.featured ? <Badge tone="amber">★ FEATURED</Badge> : null}
            {availability ? (
              <Badge tone={availability.kind === 'soldout' ? 'red' : availability.kind === 'fast' ? 'amber' : 'fg'}>
                {availability.label}
              </Badge>
            ) : null}
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-1.5 p-3">
          <div className="flex items-center gap-2 text-[10px] uppercase tracking-widest text-muted">
            <span className="text-fg">{cat.glyph} {cat.name}</span>
            <span aria-hidden="true" className="text-muted">|</span>
            <span className="truncate text-amber">{humanDay(date).toUpperCase()}</span>
          </div>

          <h3 className="text-base font-black leading-tight text-fg transition-all group-hover:animate-glitch group-hover:text-glow-strong sm:text-lg">
            {event.title}
          </h3>

          <p className="flex items-center gap-1 text-xs text-fgdim">
            <MapPin size={12} strokeWidth={2} className="shrink-0 text-muted" />
            <span className="truncate">{event.venueName}</span>
            <span className="text-muted">·</span>
            <span className="shrink-0">{event.city}</span>
          </p>
          <p className="flex items-center gap-1 text-xs text-fgdim">
            <CalendarDays size={12} strokeWidth={2} className="shrink-0 text-muted" />
            {formatEventTime(date, end)}
            {event.minAge > 0 ? <span className="badge badge-muted ml-1">{event.minAge}+</span> : null}
          </p>

          <div className="mt-auto flex items-end justify-between pt-2">
            <div>
              {priceLabel ? (
                <p className="text-sm font-black text-fg text-glow">
                  {event.freeOnly ? 'FREE' : priceLabel}
                  {!event.freeOnly && event.fromPrice != null && event.fromPrice > 0 ? (
                    <span className="ml-1 text-[10px] font-bold text-muted">ONWARDS</span>
                  ) : null}
                </p>
              ) : (
                <p className="text-xs font-bold text-red">SOLD OUT</p>
              )}
              {event.organizer.status === 'VERIFIED' ? (
                <p className="mt-0.5 text-[10px] text-muted">
                  by <span className="text-fg">{event.organizer.name}</span> <span className="text-fg">[✓]</span>
                </p>
              ) : null}
            </div>
            <span aria-hidden="true" className="text-xs text-muted transition-colors group-hover:text-fg">
              {'>'} open
            </span>
          </div>
        </div>
      </Link>

      <EventCardActions event={event} />
    </article>
  );
}
