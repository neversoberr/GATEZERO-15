'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { LayoutGrid, List, Map as MapIcon, SlidersHorizontal, X, Search } from 'lucide-react';
import { EventCard } from '@/components/events/EventCard';
import { Art } from '@/components/shared/Art';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { EmptyState, Skeleton } from '@/components/ui/misc';
import { Modal } from '@/components/ui/Modal';
import { CATEGORIES, CITIES, cityBySlug } from '@/lib/constants';
import { renderAsciiMap } from '@/lib/ascii';
import { formatMoney } from '@/lib/utils';
import type { EventCardData } from '@/lib/event-utils';
import { SORTS, type EventFilters, filtersToSearchParams, parseFilters } from '@/lib/event-filters';
import { cn } from '@/lib/utils';

// ============================================================
// EventsExplorer — the interactive discovery shell. Filter state
// lives in the URL (shareable + server-rendered); view mode
// (grid / list / map) and the mobile drawer are client state.
// ============================================================

export type ExplorerEvent = EventCardData & {
  venueLat: number;
  venueLng: number;
  venueType: string;
  format: string;
  venueAddress: string;
};

type Props = {
  initialEvents: ExplorerEvent[];
  totalCount: number;
};

const PRICE_STEPS = [
  { id: '', label: 'any price' },
  { id: 'free', label: 'free only' },
  { id: 'paid', label: 'paid only' },
  { id: '500', label: 'under ₹500' },
  { id: '1000', label: 'under ₹1,000' },
  { id: '2500', label: 'under ₹2,500' },
  { id: '5000', label: 'under ₹5,000' },
];

export function EventsExplorer({ initialEvents, totalCount }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const filters = useMemo(() => parseFilters(new URLSearchParams(searchParams.toString())), [searchParams]);
  const [view, setView] = useState<'grid' | 'list' | 'map'>('grid');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const apply = (next: EventFilters) => {
    const qs = filtersToSearchParams(next).toString();
    startTransition(() => router.replace(`${pathname}${qs ? `?${qs}` : ''}`, { scroll: false }));
  };

  const set = <K extends keyof EventFilters>(key: K, value: EventFilters[K]) => apply({ ...filters, [key]: value });

  const clearAll = () => apply(parseFilters(new URLSearchParams()));

  const activeChips: { label: string; onRemove: () => void }[] = [];
  if (filters.q) activeChips.push({ label: `"${filters.q}"`, onRemove: () => set('q', '') });
  if (filters.city) activeChips.push({ label: cityBySlug(filters.city).name, onRemove: () => set('city', '') });
  if (filters.category) activeChips.push({ label: filters.category, onRemove: () => set('category', '') });
  if (filters.date) activeChips.push({ label: filters.date, onRemove: () => set('date', '') });
  if (filters.free) activeChips.push({ label: filters.free === 'free' ? 'FREE' : 'PAID', onRemove: () => set('free', '') });
  if (filters.venueType) activeChips.push({ label: filters.venueType.toUpperCase(), onRemove: () => set('venueType', '') });
  if (filters.age) activeChips.push({ label: `${filters.age}+`, onRemove: () => set('age', '') });
  if (filters.format) activeChips.push({ label: filters.format.toUpperCase(), onRemove: () => set('format', '') });
  if (filters.verified) activeChips.push({ label: 'VERIFIED ONLY', onRemove: () => set('verified', '') });
  if (filters.available) activeChips.push({ label: 'TICKETS LEFT', onRemove: () => set('available', '') });
  if (filters.priceMin != null || filters.priceMax != null)
    activeChips.push({ label: `₹${filters.priceMin ?? 0}–${filters.priceMax ?? '∞'}`, onRemove: () => apply({ ...filters, priceMin: null, priceMax: null }) });

  const mapArt = useMemo(() => {
    if (view !== 'map') return null;
    const rows = initialEvents.slice(0, 30);
    if (!rows.length) return null;
    const city = filters.city && CITIES.some((c) => c.slug === filters.city) ? cityBySlug(filters.city) : cityBySlug(rows[0].city);
    return renderAsciiMap(
      { lat: city.lat, lng: city.lng },
      rows
        .filter((e) => !filters.city || e.city === filters.city)
        .map((e) => ({ lat: e.venueLat, lng: e.venueLng, label: e.title.split(' ')[0].slice(0, 8), highlighted: e.featured })),
    );
  }, [view, initialEvents, filters.city]);

  const filterPanel = (
    <div className="grid gap-3">
      <div className="relative">
        <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={filters.q}
          onChange={(e) => set('q', e.target.value)}
          placeholder="> keyword search…"
          aria-label="Keyword search"
          className="input pl-9"
        />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="f-city" className="field-label">--city</label>
          <select id="f-city" value={filters.city} onChange={(e) => set('city', e.target.value)} className="input">
            <option value="">all cities</option>
            {CITIES.map((c) => (
              <option key={c.slug} value={c.slug}>{c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-category" className="field-label">--category</label>
          <select id="f-category" value={filters.category} onChange={(e) => set('category', e.target.value)} className="input">
            <option value="">all categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.slug} value={c.slug}>{c.glyph} {c.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-date" className="field-label">--date</label>
          <input id="f-date" type="date" value={filters.date} onChange={(e) => set('date', e.target.value)} className="input" />
        </div>
        <div>
          <label htmlFor="f-price" className="field-label">--price</label>
          <select
            id="f-price"
            className="input"
            value={filters.free === 'free' ? 'free' : filters.free === 'paid' ? 'paid' : filters.priceMax ? String(filters.priceMax) : ''}
            onChange={(e) => {
              const v = e.target.value;
              if (v === 'free' || v === 'paid') apply({ ...filters, free: v, priceMin: null, priceMax: null });
              else if (v === '') apply({ ...filters, free: '', priceMin: null, priceMax: null });
              else apply({ ...filters, free: '', priceMin: null, priceMax: Number(v) });
            }}
          >
            {PRICE_STEPS.map((p) => (
              <option key={p.id} value={p.id}>{p.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="f-venue" className="field-label">--indoor / outdoor</label>
          <select id="f-venue" value={filters.venueType} onChange={(e) => set('venueType', e.target.value)} className="input">
            <option value="">both</option>
            <option value="indoor">indoor</option>
            <option value="outdoor">outdoor</option>
          </select>
        </div>
        <div>
          <label htmlFor="f-age" className="field-label">--age restriction</label>
          <select id="f-age" value={filters.age} onChange={(e) => set('age', e.target.value)} className="input">
            <option value="">all ages</option>
            <option value="18">18+ only</option>
            <option value="21">21+ only</option>
          </select>
        </div>
        <div>
          <label htmlFor="f-format" className="field-label">--format</label>
          <select id="f-format" value={filters.format} onChange={(e) => set('format', e.target.value)} className="input">
            <option value="">all formats</option>
            <option value="physical">physical</option>
            <option value="online">online</option>
            <option value="hybrid">hybrid</option>
          </select>
        </div>
        <div>
          <label htmlFor="f-sort" className="field-label">--sort</label>
          <select id="f-sort" value={filters.sort} onChange={(e) => set('sort', e.target.value as EventFilters['sort'])} className="input">
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap gap-3 border-t border-dashed border-muted pt-3">
        <label className="flex items-center gap-2 text-xs text-fgdim">
          <input type="checkbox" className="accent-[#33ff00]" checked={filters.verified === '1'} onChange={(e) => set('verified', e.target.checked ? '1' : '')} />
          verified organizers only
        </label>
        <label className="flex items-center gap-2 text-xs text-fgdim">
          <input type="checkbox" className="accent-[#33ff00]" checked={filters.available === '1'} onChange={(e) => set('available', e.target.checked ? '1' : '')} />
          tickets available only
        </label>
        <button type="button" onClick={clearAll} className="ml-auto text-xs font-bold uppercase text-amber hover:bg-amber hover:text-black">
          [ CLEAR ALL ]
        </button>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-black text-fg text-glow sm:text-3xl">
          <span className="text-muted">+---</span> EXPLORE EVENTS <span className="text-muted">---+</span>
        </h1>
        <div className="flex items-center gap-2">
          <p className="mr-2 text-xs text-muted">
            [{String(totalCount).padStart(2, '0')} {totalCount === 1 ? 'EVENT' : 'EVENTS'}]
          </p>
          <div role="group" aria-label="View mode" className="flex border border-muted">
            {([
              ['grid', LayoutGrid, 'Grid view'],
              ['list', List, 'List view'],
              ['map', MapIcon, 'Map view'],
            ] as const).map(([mode, Icon, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setView(mode)}
                aria-label={label}
                aria-pressed={view === mode}
                className={cn('flex h-8 w-8 items-center justify-center border-r border-muted last:border-r-0', view === mode ? 'bg-fg text-black' : 'text-fgdim hover:text-fg')}
              >
                <Icon size={14} strokeWidth={2} />
              </button>
            ))}
          </div>
          <Button size="sm" onClick={() => setDrawerOpen(true)} className="lg:hidden">
            <SlidersHorizontal size={13} /> FILTERS
          </Button>
        </div>
      </div>

      {/* desktop filter bar */}
      <div className="window mt-4 hidden p-3 lg:block">{filterPanel}</div>

      {/* chips */}
      {activeChips.length > 0 ? (
        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-1">
          {activeChips.map((c) => (
            <button key={c.label} type="button" onClick={c.onRemove} className="badge badge-fg shrink-0 hover:bg-red/20 hover:text-red">
              {c.label.toUpperCase()} <X size={10} />
            </button>
          ))}
        </div>
      ) : null}

      {/* content */}
      <div className={cn('mt-4 transition-opacity', isPending && 'opacity-60')} aria-busy={isPending}>
        {view === 'grid' && (
          <>
            {isPending ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="window p-3"><Skeleton lines={5} /></div>
                ))}
              </div>
            ) : initialEvents.length ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {initialEvents.map((e) => (
                  <EventCard key={e.id} event={e} />
                ))}
              </div>
            ) : (
              <EmptyState title="NO EVENTS MATCH" body="Nothing matches those filters. Try clearing a few — the city is big, the list is bigger." action={<Button size="sm" onClick={clearAll}>CLEAR FILTERS</Button>} />
            )}
          </>
        )}

        {view === 'list' && (
          <div className="window">
            <div className="window-titlebar"><span>RESULTS</span><span className="text-fg">[LIST]</span></div>
            {isPending ? (
              <div className="space-y-2 p-3"><Skeleton lines={6} /></div>
            ) : initialEvents.length ? (
              <ul className="divide-y divide-muted">
                {initialEvents.map((e) => {
                  const d = new Date(e.startAt);
                  return (
                    <li key={e.id}>
                      <a
                        href={`/event/${e.slug}`}
                        className="flex flex-col gap-1 px-3 py-2.5 text-xs transition-colors hover:bg-fg/5 sm:flex-row sm:items-center sm:gap-4"
                      >
                        <span className="w-24 shrink-0 font-bold text-amber">{d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }).toUpperCase()}</span>
                        <span className="min-w-0 flex-1 truncate font-black text-fg">{e.title}</span>
                        <span className="shrink-0 text-fgdim">{e.venueName}</span>
                        <span className="shrink-0 text-muted">{e.city.toUpperCase()}</span>
                        {e.featured ? <Badge tone="amber">★</Badge> : null}
                        <span className="shrink-0 font-bold text-fg">{e.freeOnly ? 'FREE' : e.fromPrice != null ? formatMoney(e.fromPrice, e.currency) : '—'}</span>
                      </a>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <EmptyState title="NO EVENTS MATCH" body="Adjust or clear your filters to see results." action={<Button size="sm" onClick={clearAll}>CLEAR FILTERS</Button>} />
            )}
          </div>
        )}

        {view === 'map' && (
          <div className="window">
            <div className="window-titlebar"><span>VENUE MAP — {filters.city ? cityBySlug(filters.city).name.toUpperCase() : 'AUTO'}</span><span className="text-amber">[ASCII]</span></div>
            <div className="p-3">
              {mapArt ? (
                <>
                  <Art lines={mapArt} className="mx-auto w-fit" size="text-[10px] sm:text-[11px]" />
                  <p className="mt-2 text-center text-[10px] uppercase tracking-widest text-muted">
                    ◉ featured · ▪ venue · N↑ — swap in leaflet/mapbox for a tile map (see README)
                  </p>
                </>
              ) : (
                <EmptyState title="NO VENUES TO PLOT" body="Filter to a city with upcoming events to see the map." />
              )}
            </div>
          </div>
        )}
      </div>

      {/* mobile filter drawer */}
      <Modal open={drawerOpen} onClose={() => setDrawerOpen(false)} title="FILTERS" widthClass="max-w-lg">
        {filterPanel}
        <div className="mt-4 flex justify-end">
          <Button variant="primary" size="sm" onClick={() => setDrawerOpen(false)}>SHOW RESULTS</Button>
        </div>
      </Modal>
    </div>
  );
}
